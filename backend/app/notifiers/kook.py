import re
from urllib.parse import urlsplit, urlunsplit

from .base import DeliveryError, Notifier, message_lines, send_http, valid_http_url

DEFAULT_API_BASE_URL = "https://www.kookapp.cn/api/v3"
_BOT_PREFIX = re.compile(r"^bot(?:[ \t]+|\Z)", re.IGNORECASE)
_VISIBLE_ASCII = re.compile(r"[\x21-\x7e]+")


def normalize_bot_token(value):
    token = value.strip() if isinstance(value, str) else ""
    while match := _BOT_PREFIX.match(token):
        token = token[match.end():].strip()
    return token


def valid_bot_token(value):
    return _VISIBLE_ASCII.fullmatch(normalize_bot_token(value)) is not None


def valid_channel_id(value):
    return isinstance(value, str) and _VISIBLE_ASCII.fullmatch(value.strip()) is not None


def _accepted(payload):
    code = payload.get("code")
    return not isinstance(code, bool) and code == 0


class KookNotifier(Notifier):
    async def send(self, client, config, event):
        base = config.get("api_base_url") or DEFAULT_API_BASE_URL
        token = normalize_bot_token(config.get("bot_token"))
        channel_id = config.get("channel_id")
        if not valid_http_url(base) or not valid_bot_token(token) or not valid_channel_id(channel_id):
            raise DeliveryError("KOOK API 地址、Bot Token 或频道 ID 无效")
        parts = urlsplit(base)
        url = urlunsplit(parts._replace(path=f"{parts.path.rstrip('/')}/message/create"))
        body = {
            "type": 9,
            "target_id": channel_id.strip(),
            "content": "\n".join(message_lines(event)),
        }
        await send_http(
            client, "POST", url, body,
            headers={"Authorization": f"Bot {token}"},
            success=_accepted,
        )
