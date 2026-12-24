from abc import ABC, abstractmethod
from datetime import datetime
from typing import Literal
from urllib.parse import urlsplit

import httpx
from pydantic import BaseModel

from ..models import EventType, Platform


class NotificationEvent(BaseModel):
    event_type: EventType
    platform: Platform | None = None
    occurred_at: datetime
    streamer_id: int | None = None
    streamer_name: str | None = None
    alias: str | None = None
    room_id: str | None = None
    room_url: str | None = None
    title: str | None = None
    category: str | None = None
    cover_url: str | None = None
    duration_seconds: int | None = None
    alert_scope: Literal["platform", "streamer"] | None = None
    error_code: str | None = None
    error_message: str | None = None


class DeliveryError(Exception):
    pass


class Notifier(ABC):
    @abstractmethod
    async def send(self, client, config, event): ...


MESSAGE_STYLES = frozenset({"card", "text"})


def message_style(config):
    value = config.get("message_style", "card")
    return value if value in MESSAGE_STYLES else "card"


def card_enabled(config):
    return message_style(config) == "card"


EVENT_LABELS = {
    EventType.ONLINE: "主播开播",
    EventType.OFFLINE: "主播下播",
    EventType.TITLE_CHANGED: "直播标题已更改",
    EventType.MONITOR_ALERT: "监控异常",
    EventType.TEST: "直播监控测试消息",
}
PLATFORM_LABELS = {
    Platform.BILIBILI: "哔哩哔哩", Platform.HUYA: "虎牙", Platform.DOUYU: "斗鱼", Platform.DOUYIN: "抖音",
}


def format_local_time(value):
    if value.tzinfo is None:
        value = value.astimezone()
    return value.astimezone().strftime("%Y-%m-%d %H:%M:%S")


def format_duration(seconds):
    total = max(0, int(seconds))
    hours, remainder = divmod(total, 3600)
    minutes, secs = divmod(remainder, 60)
    parts = []
    if hours:
        parts.append(f"{hours} 小时")
    if minutes:
        parts.append(f"{minutes} 分")
    if secs or not parts:
        parts.append(f"{secs} 秒")
    return " ".join(parts)


def message_lines(event):
    name = event.alias or event.streamer_name
    return [str(value) for value in (
        EVENT_LABELS[event.event_type], name, PLATFORM_LABELS.get(event.platform), event.title, event.category,
        event.error_message,
        f"直播时长 {format_duration(event.duration_seconds)}" if event.duration_seconds is not None else None,
        event.room_url,
    ) if value]


def event_rows(event):
    name = event.alias or event.streamer_name
    rows = [
        ("主播", name),
        ("平台", PLATFORM_LABELS.get(event.platform)),
        ("标题", event.title),
        ("分区", event.category),
        ("时间", format_local_time(event.occurred_at)),
    ]
    if event.duration_seconds is not None:
        rows.append(("直播时长", format_duration(event.duration_seconds)))
    if event.error_code or event.error_message:
        rows.append(("异常", " / ".join(value for value in (event.error_code, event.error_message) if value)))
    return [(label, str(value)) for label, value in rows if value]


def truncate_chars(value, limit):
    value = str(value)
    return value if len(value) <= limit else f"{value[:max(0, limit - 1)]}…"


def truncate_utf8(value, limit):
    value = str(value)
    encoded = value.encode("utf-8")
    if len(encoded) <= limit:
        return value
    suffix = "…" if limit else ""
    budget = max(0, limit - len(suffix.encode("utf-8")))
    return encoded[:budget].decode("utf-8", errors="ignore") + suffix


def valid_http_url(value):
    if not isinstance(value, str) or not value or any(character.isspace() for character in value):
        return False
    try:
        parts = urlsplit(value)
        return (
            parts.scheme in {"http", "https"} and bool(parts.hostname)
            and parts.username is None and parts.password is None and not parts.fragment and "\\" not in parts.netloc
            and (parts.port is None or 0 < parts.port <= 65535)
        )
    except ValueError:
        return False


async def send_http(client, method, url, body, *, headers=None, success=None, failure=None):
    if not valid_http_url(url):
        raise DeliveryError("通知地址无效")
    response = await client.request(method, url, json=body, headers=headers, follow_redirects=False)
    if not response.is_success:
        if failure:
            message = failure(response)
            if message:
                raise DeliveryError(message)
        raise DeliveryError(f"通知服务返回 HTTP {response.status_code}")
    if success:
        try:
            accepted = success(response.json())
        except (ValueError, AttributeError):
            raise DeliveryError("通知服务返回了无法识别的结果") from None
        if not accepted:
            if failure:
                message = failure(response)
                if message:
                    raise DeliveryError(message)
            raise DeliveryError("通知服务拒绝了请求，请检查渠道配置")


def public_error(error):
    if isinstance(error, DeliveryError):
        return str(error)
    if isinstance(error, TimeoutError | httpx.TimeoutException):
        return "通知服务连接超时"
    if isinstance(error, httpx.RequestError):
        return "无法连接通知服务"
    return "投递失败，请检查渠道配置或服务连接"
