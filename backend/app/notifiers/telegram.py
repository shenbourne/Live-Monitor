import re
from urllib.parse import urlsplit, urlunsplit

from .base import DeliveryError, Notifier, message_lines, send_http, valid_http_url


class TelegramNotifier(Notifier):
    async def send(self, client, config, event):
        base = config.get("api_base_url") or "https://api.telegram.org"
        token = config.get("bot_token", "")
        if not valid_http_url(base) or not re.fullmatch(r"[a-zA-Z0-9:_-]+", token):
            raise DeliveryError("Telegram API 地址或 Bot Token 无效")
        parts = urlsplit(base)
        text = "\n".join(message_lines(event))
        body = {"chat_id": config["chat_id"]}
        if config.get("include_cover") and event.cover_url:
            method = "sendPhoto"
            body.update(photo=event.cover_url, caption=text[:1024])
        else:
            method = "sendMessage"
            body.update(text=text[:4096], link_preview_options={"is_disabled": not config.get("link_preview", True)})
        path = f"{parts.path.rstrip('/')}/bot{token}/{method}"
        url = urlunsplit(parts._replace(path=path))
        await send_http(client, "POST", url, body, success=lambda payload: payload.get("ok") is True)
