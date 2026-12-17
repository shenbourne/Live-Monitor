import asyncio
import json
import re
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Literal
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import httpx
from pydantic import BaseModel

from ..models import FetchOutcome, Platform

InputMode = Literal["auto", "room_id", "uid", "douyin_id"]

ERROR_MESSAGES = {
    FetchOutcome.AUTH_REQUIRED: "平台要求登录或安全验证，请检查 Cookie 设置",
    FetchOutcome.RATE_LIMITED: "平台请求受限，已启用退避",
    FetchOutcome.NOT_FOUND: "未找到直播间",
    FetchOutcome.NETWORK_ERROR: "平台请求失败，请稍后重试",
    FetchOutcome.PARSE_ERROR: "平台响应缺少可确认的直播状态",
}


@dataclass(frozen=True)
class PlatformRuntimeConfig:
    cookie: str | None = field(default=None, repr=False)
    user_agent: str | None = None
    request_timeout: int = 10

    def headers(self, referer):
        headers = {
            "User-Agent": self.user_agent or (
                "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
                "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
            ),
            "Accept-Language": "zh-CN,zh;q=0.9",
            "Referer": referer,
        }
        if self.cookie:
            headers["Cookie"] = self.cookie
        return headers


class ResolvedStreamer(BaseModel):
    platform: Platform
    room_id: str
    room_url: str
    nickname: str | None = None


class FetchResult(BaseModel):
    outcome: FetchOutcome
    is_live: bool | None = None
    streamer_name: str | None = None
    title: str | None = None
    category: str | None = None
    cover_url: str | None = None
    avatar_url: str | None = None
    room_url: str | None = None
    live_started_at: datetime | None = None
    viewer_count: int | None = None
    error_message: str | None = None


def failure(outcome):
    return FetchResult(outcome=outcome, error_message=ERROR_MESSAGES[outcome])


def split_target(raw):
    if not raw or re.search(r"[\s\\\x00-\x1f\x7f]", raw):
        raise ValueError("请输入有效的直播链接或房号")
    try:
        parts = urlsplit(raw if "://" in raw else f"https://{raw}")
        target_port = parts.port
    except ValueError:
        raise ValueError("直播链接格式无效") from None
    if (
        parts.scheme not in {"http", "https"} or not parts.hostname
        or parts.username is not None or parts.password is not None or target_port is not None
        or parts.netloc.lower() != parts.hostname
    ):
        raise ValueError("直播链接格式无效")
    return parts


def valid_media_url(value):
    if not isinstance(value, str):
        return None
    value = f"https:{value}" if value.startswith("//") else value
    try:
        parts = urlsplit(value)
        if parts.scheme in {"https", "http"} and parts.hostname and parts.username is None:
            return value
    except ValueError:
        pass
    return None


def first_image(value):
    if isinstance(value, dict):
        urls = value.get("url_list") or []
        value = next(iter(urls), None) if isinstance(urls, list) else None
    return valid_media_url(value)


def as_int(value):
    try:
        return int(value)
    except (TypeError, ValueError, OverflowError):
        return None


def started_at(value):
    try:
        if isinstance(value, str) and not value.isdecimal():
            parsed = datetime.fromisoformat(value)
            if parsed.year < 2000:
                return None
            if not parsed.tzinfo:
                parsed = parsed.replace(tzinfo=ZoneInfo("Asia/Shanghai"))
            return parsed.astimezone(UTC)
        timestamp = as_int(value)
        if timestamp and timestamp > 946684800:
            return datetime.fromtimestamp(timestamp, UTC)
    except (ValueError, OSError, OverflowError, ZoneInfoNotFoundError):
        pass
    return None


def js_object(text, name):
    match = re.search(rf"\b{re.escape(name)}\s*=\s*(\{{)", text)
    if match:
        try:
            return json.JSONDecoder().raw_decode(text[match.start(1):])[0]
        except ValueError:
            pass
    return {}


class PlatformAdapter(ABC):
    platform: Platform
    host: str
    room_pattern = r"[0-9]{1,32}"

    def __init__(self, client: httpx.AsyncClient | None = None):
        self.client = client

    def can_handle(self, raw_input: str) -> bool:
        try:
            return split_target(raw_input.strip()).hostname == self.host
        except ValueError:
            return False

    def room_url(self, room_id):
        return f"https://{self.host}/{room_id}"

    def validated_room(self, room_id):
        if not re.fullmatch(self.room_pattern, room_id):
            raise ValueError("房号格式无效")
        return room_id

    def extract_room(self, parts):
        return parts.path.removeprefix("/").removesuffix("/")

    async def parse_target(self, raw_input, client, *, input_mode: InputMode = "auto", config=None):
        if input_mode not in {"auto", "room_id"}:
            raise ValueError("所选平台不支持该输入方式")
        if re.fullmatch(self.room_pattern, raw_input):
            room_id = raw_input
        else:
            parts = split_target(raw_input)
            if parts.hostname != self.host:
                raise ValueError("链接与选择的平台不匹配")
            room_id = self.extract_room(parts)
        room_id = self.validated_room(room_id)
        return ResolvedStreamer(platform=self.platform, room_id=room_id, room_url=self.room_url(room_id))

    async def resolve_target(self, raw_input, config, client=None, *, input_mode: InputMode = "auto"):
        target = await self.parse_target(raw_input.strip(), client or self.client, input_mode=input_mode, config=config)
        if target.nickname is not None:
            return target
        result = await self.fetch_status(target.model_dump(), config, client)
        if result.outcome == FetchOutcome.OK:
            if result.room_url:
                room_id = self.validated_room(self.extract_room(split_target(result.room_url)))
                target.room_id, target.room_url = room_id, self.room_url(room_id)
            target.nickname = result.streamer_name
        return target

    async def fetch_status(self, streamer, config, client=None):
        try:
            room_id = self.validated_room(str(streamer["room_id"]))
            return await asyncio.wait_for(
                self.fetch(room_id, config, client or self.client), timeout=config.request_timeout,
            )
        except (TimeoutError, httpx.RequestError):
            return failure(FetchOutcome.NETWORK_ERROR)
        except (ValueError, TypeError, KeyError, AttributeError):
            return failure(FetchOutcome.PARSE_ERROR)

    @abstractmethod
    async def fetch(self, room_id, config, client): ...

    @staticmethod
    def check_response(response):
        match response.status_code:
            case 401 | 403:
                return failure(FetchOutcome.AUTH_REQUIRED)
            case 429 | 412:
                return failure(FetchOutcome.RATE_LIMITED)
            case 404 | 410:
                return failure(FetchOutcome.NOT_FOUND)
        if not response.is_success:
            return failure(FetchOutcome.NETWORK_ERROR)
        return None
