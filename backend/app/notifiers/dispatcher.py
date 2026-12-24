import asyncio
import json
from time import monotonic

from pydantic import BaseModel

from ..models import ChannelType, EventType, utc_now
from .base import NotificationEvent, public_error
from .dingtalk import DingtalkNotifier
from .feishu import FeishuNotifier
from .kook import KookNotifier
from .safe_image import cover_cache_scope
from .smtp import SmtpNotifier
from .telegram import TelegramNotifier
from .webhook import WebhookNotifier
from .wecom import WecomNotifier
from .wecom_app import WecomAppNotifier

SECRET_FIELDS = frozenset({"webhook_url", "secret", "bot_token", "password", "api_base_url", "headers", "json_template"})
CLEARABLE_SECRET_FIELDS = frozenset({"api_base_url"})
NOTIFIERS = {
    ChannelType.WECOM: WecomNotifier(), ChannelType.WECOM_APP: WecomAppNotifier(),
    ChannelType.FEISHU: FeishuNotifier(), ChannelType.DINGTALK: DingtalkNotifier(),
    ChannelType.TELEGRAM: TelegramNotifier(), ChannelType.KOOK: KookNotifier(),
    ChannelType.WEBHOOK: WebhookNotifier(), ChannelType.SMTP: SmtpNotifier(),
}


def store_config(box, incoming, old=None):
    result = dict(old or {})
    for key, value in incoming.items():
        if key in SECRET_FIELDS:
            if key in CLEARABLE_SECRET_FIELDS and isinstance(value, str) and not value.strip():
                result.pop(key, None)
                continue
            if isinstance(value, (str, type(None))) and box.is_masked_or_empty(value):
                continue
            result[key] = box.encrypt(json.dumps(value, ensure_ascii=False))
        else:
            result[key] = value
    return result


def channel_config(box, stored, *, reveal=False):
    result = {}
    for key, value in stored.items():
        if key in SECRET_FIELDS:
            plain = json.loads(box.decrypt(value))
            value = plain if reveal else box.mask(plain if isinstance(plain, str) else "configured")
            if not reveal and key in {"headers", "json_template", "webhook_url", "api_base_url"}:
                value = "已配置 (****)" if plain else ""
        result[key] = value
    return result


class DeliveryResult(BaseModel):
    channel_id: int
    success: bool
    attempts: int
    error_message: str | None = None


class NotificationDispatcher:
    def __init__(self, db, secret_box, client, sleep_fn=asyncio.sleep):
        self.db = db
        self.secret_box = secret_box
        self.client = client
        self.sleep = sleep_fn

    async def dispatch(self, event: NotificationEvent) -> list[DeliveryResult]:
        bindings = set()
        if event.streamer_id is not None and event.alert_scope != "platform":
            streamer = await self.db.fetchone("SELECT enabled,notify_enabled FROM streamers WHERE id=?", (event.streamer_id,))
            if not streamer or not streamer["enabled"] or not streamer["notify_enabled"]:
                return []
            bindings = {row["channel_id"] for row in await self.db.fetchall(
                "SELECT channel_id FROM streamer_channels WHERE streamer_id=?", (event.streamer_id,)
            )}
        channels = await self.db.fetchall("SELECT * FROM notification_channels WHERE enabled=1 ORDER BY id")
        with cover_cache_scope():
            return await asyncio.gather(*(self.deliver(channel, event) for channel in channels if (
                (not bindings or channel["id"] in bindings) and event.event_type in json.loads(channel["events"])
            )))

    async def send_test(self, channel_id: int) -> DeliveryResult:
        channel = await self.db.fetchone("SELECT * FROM notification_channels WHERE id=?", (channel_id,))
        if not channel:
            raise LookupError("通知渠道不存在")
        return await self.deliver(channel, NotificationEvent(event_type=EventType.TEST, occurred_at=utc_now()))

    async def deliver(self, channel, event):
        for attempt, delay in enumerate((0, 3, 10), start=1):
            if delay:
                await self.sleep(delay)
            started = monotonic()
            error = None
            try:
                config = channel_config(self.secret_box, json.loads(channel["config"]), reveal=True)
                await NOTIFIERS[channel["type"]].send(self.client, config, event)
            except Exception as exc:
                error = public_error(exc)
            await self.db.execute(
                """INSERT INTO notification_logs
                   (channel_id,channel_name,streamer_id,streamer_name,event_type,status,attempt,duration_ms,error_message,created_at)
                   VALUES ((SELECT id FROM notification_channels WHERE id=?),?,
                   (SELECT id FROM streamers WHERE id=?),?,?,?,?,?,?,?)""",
                (channel["id"], channel["name"], event.streamer_id, event.alias or event.streamer_name, event.event_type,
                 "failed" if error else "success", attempt, round((monotonic() - started) * 1000), error, utc_now().isoformat()),
            )
            if not error:
                break
        return DeliveryResult(channel_id=channel["id"], success=error is None, attempts=attempt, error_message=error)
