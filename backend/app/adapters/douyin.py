import asyncio
import json
import re
from hashlib import sha256
from urllib.parse import quote, urljoin

import httpx

from ..models import FetchOutcome, Platform
from .base import (
    FetchResult, InputMode, PlatformAdapter, PlatformRuntimeConfig, ResolvedStreamer,
    as_int, failure, first_image, split_target, started_at,
)

DOUYIN_ID_ERROR = "未找到对应抖音号，请核对拼写或改用直播间链接"
DOUYIN_CONTROL_ERROR = (
    "抖音风控限制，请检查系统设置中的抖音 Cookie 是否有效，或稍后重试"
)
DOUYIN_REQUEST_ERROR = "抖音用户查询暂时无法完成，请稍后重试或使用直播间链接"
DOUYIN_ROOM_ERROR = "该抖音用户未提供可用直播间号，请粘贴直播间链接"
CONTROL_MARKERS = re.compile(r"captcha|login|登录|验证码|安全验证|verify", re.IGNORECASE)
CONTROL_PAGE_TITLE = re.compile(r"<title\b[^>]*>[^<]*(?:captcha|验证码|安全验证|请登录)", re.IGNORECASE)
FLIGHT_CHUNK = re.compile(r'self\.__pace_f\.push\s*\(\s*\[\s*1\s*,\s*(?=")')
ROOM_INFO_KEY = re.compile(r'"roomInfo"\s*:\s*')
LIVE_PAGE_MARKERS = re.compile(r'\\?"roomInfo\\?"\s*:\s*\{|<title\b[^>]*>[^<]*抖音直播', re.IGNORECASE)
WEB_PARAMS = {"device_platform": "webapp", "aid": "6383", "channel": "channel_pc_web"}
USER_SEARCH = "https://www.douyin.com/aweme/v1/web/discover/search/"
USER_PROFILE = "https://www.douyin.com/aweme/v1/web/user/profile/other/"
USER_HOMEPAGE = "https://www.douyin.com/user/{sec_uid}"
SEC_UID_PATTERN = r"[A-Za-z0-9_-]{1,256}"


def as_dict(value):
    return value if isinstance(value, dict) else {}


def extract_room_info(html: str) -> dict | None:
    decoder = json.JSONDecoder()
    chunks = []
    for match in FLIGHT_CHUNK.finditer(html):
        try:
            chunk, _ = decoder.raw_decode(html, match.end())
        except ValueError:
            continue
        chunks.append(chunk)

    for text in ("".join(chunks), html):
        for match in ROOM_INFO_KEY.finditer(text):
            try:
                info, _ = decoder.raw_decode(text, match.end())
            except ValueError:
                continue
            if isinstance(info, dict) and (as_dict(info.get("room")) or as_dict(info.get("anchor"))):
                return info
    return None


class DouyinAdapter(PlatformAdapter):
    platform = Platform.DOUYIN
    host = "live.douyin.com"
    short_host = "v.douyin.com"
    user_host = "www.douyin.com"
    room_pattern = r"(?!\.{1,2}$)[A-Za-z0-9_.]{1,64}"

    def __init__(self, client=None):
        super().__init__(client)
        self.cookie_lock = asyncio.Lock()
        self.cookie_reset = asyncio.Event()
        self.cookie_fingerprint = None
        self.live_cookies = httpx.Cookies()

    def reset_session(self):
        self.cookie_reset.set()

    def can_handle(self, raw_input):
        try:
            return split_target(raw_input.strip()).hostname in {self.host, self.short_host, self.user_host}
        except ValueError:
            return False

    async def parse_target(self, raw_input, client, *, input_mode: InputMode = "auto", config=None):
        cleaned = raw_input.strip()
        if input_mode not in {"auto", "room_id", "douyin_id"}:
            raise ValueError("抖音支持抖音号或直播间号/链接")
        try:
            parts = split_target(cleaned)
        except ValueError:
            parts = None
        config = config or PlatformRuntimeConfig()
        if parts and parts.hostname == self.user_host:
            match = re.fullmatch(rf"/user/({SEC_UID_PATTERN})/?", parts.path)
            if not match:
                raise ValueError("抖音用户主页链接格式无效")
            return await self.resolve_profile(match.group(1), config, client)
        if parts and parts.hostname == self.short_host:
            parts = await self._follow_short_link(parts, client)
        if parts and parts.hostname == self.host:
            account = self.validated_room(self.extract_room(parts))
            return await self.resolve_douyin_id(account, config, client)
        account = cleaned.removeprefix("@").strip()
        is_account = re.fullmatch(self.room_pattern, account)
        if input_mode == "douyin_id" or (input_mode == "auto" and is_account and not cleaned.isdecimal()):
            if not is_account:
                raise ValueError(DOUYIN_ID_ERROR)
            return await self.resolve_douyin_id(account, config, client)
        if input_mode == "room_id" and not re.fullmatch(self.room_pattern, cleaned):
            raise ValueError("请输入抖音直播间号（支持字母、数字、下划线和点）或有效的抖音链接")
        return await super().parse_target(cleaned, client, input_mode=input_mode)

    async def resolve_douyin_id(self, account, config, client):
        account = self.validated_room(account)
        info, outcome = await self.room_page(account, config, client)
        if info is not None:
            room_id = str(info.get("web_rid") or account)
            if not re.fullmatch(self.room_pattern, room_id):
                room_id = account
            nickname = as_dict(info.get("anchor")).get("nickname")
            return ResolvedStreamer(
                platform=self.platform, room_id=room_id, room_url=self.room_url(room_id),
                nickname=nickname if isinstance(nickname, str) else None,
            )
        if outcome in {FetchOutcome.AUTH_REQUIRED, FetchOutcome.RATE_LIMITED}:
            raise ValueError(DOUYIN_CONTROL_ERROR)
        if outcome != FetchOutcome.NOT_FOUND:
            raise ValueError(DOUYIN_REQUEST_ERROR)

        query = {
            **WEB_PARAMS, "search_channel": "aweme_user_search", "keyword": account,
            "offset": "0", "count": "20", "search_source": "normal_search", "is_filter_search": "0",
        }
        headers = config.headers(f"https://{self.user_host}/search/{quote(account, safe='')}?type=user")
        payload = await self.user_api(client, USER_SEARCH, query, headers)
        users = payload.get("user_list")
        if users is None:
            data = payload.get("data")
            users = data.get("user_list") if isinstance(data, dict) else data
        for item in users if isinstance(users, list) else []:
            if not isinstance(item, dict):
                continue
            user = item.get("user_info") or item.get("user") or item
            if not isinstance(user, dict) or str(user.get("unique_id") or "").casefold() != account.casefold():
                continue
            target = self.profile_target(user)
            if target is not None:
                return target
            sec_uid = user.get("sec_uid") or user.get("secUid")
            if not isinstance(sec_uid, str) or not re.fullmatch(SEC_UID_PATTERN, sec_uid):
                raise ValueError(DOUYIN_ROOM_ERROR)
            return await self.resolve_profile(sec_uid, config, client, nickname=user.get("nickname"))
        raise ValueError(DOUYIN_ID_ERROR)

    async def resolve_profile(self, sec_uid, config, client, nickname=None):
        headers = config.headers(USER_HOMEPAGE.format(sec_uid=sec_uid))
        payload = await self.user_api(client, USER_PROFILE, {**WEB_PARAMS, "sec_user_id": sec_uid}, headers)
        user = payload.get("user")
        if isinstance(user, dict) and (user.get("sec_uid") or sec_uid) == sec_uid:
            target = self.profile_target(user, nickname)
            if target is not None:
                return target
        raise ValueError(DOUYIN_ROOM_ERROR)

    def profile_target(self, user, nickname=None):
        room_id = user.get("web_rid")
        room = user.get("room_data")
        if not room_id and isinstance(room, str):
            try:
                room = json.loads(room)
            except ValueError:
                room = None
        if not room_id and isinstance(room, dict):
            owner = room.get("owner")
            if isinstance(owner, dict):
                owner_id = owner.get("sec_uid") or owner.get("sec_uid_str")
                if owner_id and user.get("sec_uid") and owner_id != user["sec_uid"]:
                    return None
                room_id = owner.get("web_rid")
            room_id = room_id or room.get("web_rid")
        room_id = str(room_id or "")
        if not re.fullmatch(self.room_pattern, room_id) or not room_id.strip("0"):
            return None
        name = user.get("nickname") or nickname
        return ResolvedStreamer(
            platform=self.platform, room_id=room_id, room_url=self.room_url(room_id),
            nickname=name if isinstance(name, str) else None,
        )

    @staticmethod
    async def user_api(client, url, params, headers):
        try:
            response = await DouyinAdapter.get(client, url, params=params, headers=headers)
        except httpx.RequestError:
            raise ValueError(DOUYIN_REQUEST_ERROR) from None
        blocked_codes = {401, 403, 412, 429, 20003}
        if response.status_code in blocked_codes or response.is_redirect:
            raise ValueError(DOUYIN_CONTROL_ERROR)
        if not response.is_success:
            raise ValueError(DOUYIN_REQUEST_ERROR)
        if not response.content.strip():
            raise ValueError(DOUYIN_CONTROL_ERROR)
        try:
            payload = response.json()
        except ValueError:
            if CONTROL_MARKERS.search(response.text):
                raise ValueError(DOUYIN_CONTROL_ERROR) from None
            raise ValueError(DOUYIN_REQUEST_ERROR) from None
        if not isinstance(payload, dict):
            raise ValueError(DOUYIN_REQUEST_ERROR)
        status = as_int(payload.get("status_code"))
        nil_info = payload.get("search_nil_info")
        if isinstance(nil_info, dict):
            nil_type = str(nil_info.get("search_nil_type") or "")
            if CONTROL_MARKERS.search(nil_type):
                raise ValueError(DOUYIN_CONTROL_ERROR)
        if status in blocked_codes or CONTROL_MARKERS.search(str(payload.get("status_msg") or "")):
            raise ValueError(DOUYIN_CONTROL_ERROR)
        if status not in {None, 0}:
            raise ValueError(DOUYIN_REQUEST_ERROR)
        return payload

    async def _follow_short_link(self, parts, client):
        for _ in range(5):
            if not re.fullmatch(r"/[a-zA-Z0-9_-]{1,64}/?", parts.path):
                raise ValueError("抖音短链接格式无效")
            short_url = f"https://{self.short_host}{parts.path}"
            try:
                response = await self.get(client, short_url)
            except httpx.RequestError:
                raise ValueError("抖音短链接暂时无法访问，请输入房号") from None
            if response.status_code in {401, 403, 412, 429}:
                raise ValueError(DOUYIN_CONTROL_ERROR)
            location = response.headers.get("location")
            if not response.is_redirect or not location:
                break
            parts = split_target(urljoin(short_url, location))
            if parts.hostname == self.host:
                return parts
            if parts.hostname != self.short_host:
                raise ValueError("抖音短链接未指向有效直播间")
        raise ValueError("无法解析抖音短链接，请输入房号")

    @staticmethod
    async def get(client, url, *, headers=None, params=None, timeout=httpx.USE_CLIENT_DEFAULT, cookies=None):
        request = client.build_request("GET", url, params=params, headers=headers, timeout=timeout)
        if not headers or "Cookie" not in headers:
            request.headers.pop("Cookie", None)
        if cookies is not None:
            cookies.set_cookie_header(request)
            if header := request.headers.get("Cookie"):
                values = dict(part.strip().split("=", 1) for part in header.split(";") if "=" in part)
                request.headers["Cookie"] = "; ".join(f"{key}={value}" for key, value in values.items())
        return await client.send(request, follow_redirects=False)

    async def bootstrap_cookies(self, client, headers, timeout):
        try:
            return await asyncio.wait_for(
                self.get(client, f"https://{self.host}/", headers=headers, timeout=timeout),
                timeout=timeout,
            )
        except Exception:
            return None

    async def live_get(self, client, url, config, referer, *, params=None, bootstrap=False):
        configured = config.cookie or ""
        fingerprint = sha256(configured.encode()).digest()
        headers = config.headers(referer)
        headers.pop("Cookie", None)
        async with self.cookie_lock:
            if self.cookie_reset.is_set() or fingerprint != self.cookie_fingerprint:
                self.cookie_reset.clear()
                self.live_cookies.clear()
                self.cookie_fingerprint = fingerprint
                for part in configured.split(";"):
                    key, separator, value = part.strip().partition("=")
                    if key and separator:
                        self.live_cookies.set(key, value, domain=self.host)
            self.live_cookies.jar.clear_expired_cookies()
            if bootstrap and not configured and not self.live_cookies:
                response = await self.bootstrap_cookies(client, headers, min(2, config.request_timeout / 2))
                if response is not None:
                    self.live_cookies.extract_cookies(response)
                    html = response.text
                    if (
                        response.status_code in {401, 403, 412, 429}
                        or CONTROL_PAGE_TITLE.search(html)
                        or (response.is_success and not LIVE_PAGE_MARKERS.search(html) and CONTROL_MARKERS.search(html))
                        or CONTROL_MARKERS.search(response.headers.get("location", ""))
                    ):
                        return response
            response = await self.get(
                client, url, headers=headers, params=params, timeout=config.request_timeout, cookies=self.live_cookies,
            )
            self.live_cookies.extract_cookies(response)
            return response

    async def room_page(self, room_id, config, client):
        try:
            response = await self.live_get(
                client, self.room_url(room_id), config, f"https://{self.host}/", bootstrap=True,
            )
        except httpx.RequestError:
            return None, FetchOutcome.NETWORK_ERROR
        if response.is_redirect:
            return None, FetchOutcome.AUTH_REQUIRED
        error = self.check_response(response)
        if error:
            return None, error.outcome

        html = response.text
        if not html.strip() or CONTROL_PAGE_TITLE.search(html):
            return None, FetchOutcome.AUTH_REQUIRED
        info = extract_room_info(html)
        if info is not None:
            return info, FetchOutcome.OK
        if LIVE_PAGE_MARKERS.search(html):
            return None, FetchOutcome.NOT_FOUND
        if CONTROL_MARKERS.search(html):
            return None, FetchOutcome.AUTH_REQUIRED
        return None, FetchOutcome.PARSE_ERROR

    async def fetch(self, room_id, config, client):
        room_id = self.validated_room(room_id)
        room_url = self.room_url(room_id)
        info, outcome = await self.room_page(room_id, config, client)
        if info is None:
            if outcome == FetchOutcome.PARSE_ERROR:
                return await self.fetch_webcast(room_id, config, client)
            return failure(outcome)

        room = as_dict(info.get("room"))
        anchor = as_dict(info.get("anchor"))
        partitions = as_dict(info.get("partition_road_map"))
        category = (
            as_dict(partitions.get("sub_partition")).get("title")
            or as_dict(partitions.get("partition")).get("title")
        )
        live_status = info.get("liveStatus") if room and anchor and room.get("status") is None else None
        return self.room_result(room, anchor, room_url, category=category, live_status=live_status)

    async def fetch_webcast(self, room_id, config, client):
        room_url = self.room_url(room_id)
        response = await self.live_get(
            client, f"https://{self.host}/webcast/room/web/enter/", config, room_url,
            params={"aid": "6383", "app_name": "douyin_web", "device_platform": "web", "web_rid": room_id,
                    "enter_from": "web_live", "live_id": "1", "browser_language": "zh-CN"},
        )
        if response.is_redirect:
            return failure(FetchOutcome.AUTH_REQUIRED)
        error = self.check_response(response)
        if error:
            return error
        try:
            payload = response.json()
        except ValueError:
            if not response.text.strip() or CONTROL_MARKERS.search(response.text):
                return failure(FetchOutcome.AUTH_REQUIRED)
            return failure(FetchOutcome.PARSE_ERROR)
        if not isinstance(payload, dict):
            return failure(FetchOutcome.PARSE_ERROR)
        data = as_dict(payload.get("data"))
        rooms = data.get("data")
        code = as_int(payload.get("status_code"))
        if code in {429, 412}:
            return failure(FetchOutcome.RATE_LIMITED)
        if code == 404:
            return failure(FetchOutcome.NOT_FOUND)
        if code not in {None, 0} or not isinstance(rooms, list) or not rooms:
            return failure(FetchOutcome.AUTH_REQUIRED)
        room = as_dict(rooms[0])
        anchor = as_dict(room.get("owner")) or as_dict(data.get("user"))
        return self.room_result(room, anchor, room_url)

    @staticmethod
    def room_result(room, anchor, room_url, *, category=None, live_status=None):
        status = as_int(room.get("status") if room.get("status") is not None else live_status)
        if status not in {2, 4}:
            return failure(FetchOutcome.PARSE_ERROR)
        owner = as_dict(room.get("owner"))
        viewer_count = as_int(room.get("user_count_str"))
        if viewer_count is None:
            viewer_count = as_int(as_dict(room.get("stats")).get("user_count"))
        return FetchResult(
            outcome=FetchOutcome.OK, is_live=status == 2, room_url=room_url,
            streamer_name=anchor.get("nickname") or owner.get("nickname"),
            title=room.get("title"), category=category or room.get("category_name"),
            cover_url=first_image(room.get("cover")),
            avatar_url=first_image(anchor.get("avatar_thumb")) or first_image(owner.get("avatar_thumb")),
            live_started_at=started_at(room.get("create_time")), viewer_count=viewer_count,
        )
