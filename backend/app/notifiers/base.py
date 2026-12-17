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


def message_lines(event):
    name = event.alias or event.streamer_name
    return [str(value) for value in (
        EVENT_LABELS[event.event_type], name, PLATFORM_LABELS.get(event.platform), event.title, event.category,
        event.error_message,
        f"直播时长 {event.duration_seconds} 秒" if event.duration_seconds is not None else None,
        event.room_url,
    ) if value]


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


async def send_http(client, method, url, body, *, headers=None, success=None):
    if not valid_http_url(url):
        raise DeliveryError("通知地址无效")
    response = await client.request(method, url, json=body, headers=headers, follow_redirects=False)
    if not response.is_success:
        raise DeliveryError(f"通知服务返回 HTTP {response.status_code}")
    if success:
        try:
            accepted = success(response.json())
        except (ValueError, AttributeError):
            raise DeliveryError("通知服务返回了无法识别的结果") from None
        if not accepted:
            raise DeliveryError("通知服务拒绝了请求，请检查渠道配置")


def public_error(error):
    if isinstance(error, DeliveryError):
        return str(error)
    if isinstance(error, TimeoutError | httpx.TimeoutException):
        return "通知服务连接超时"
    if isinstance(error, httpx.RequestError):
        return "无法连接通知服务"
    return "投递失败，请检查渠道配置或服务连接"
