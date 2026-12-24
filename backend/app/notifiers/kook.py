import json
import logging
import re
from urllib.parse import urlsplit, urlunsplit

from .base import (
    DeliveryError, Notifier, card_enabled, event_rows, message_lines, send_http,
    truncate_chars, valid_http_url,
)
from .safe_image import download_image, trusted_cover_url

DEFAULT_API_BASE_URL = "https://www.kookapp.cn/api/v3"
KOOK_CHANNEL_ID_ERROR = "KOOK 频道 ID 必须为 1-20 位纯数字；请开启 KOOK 开发者模式，右键目标文字频道复制纯数字 ID"
_BOT_PREFIX = re.compile(r"^bot(?:[ \t]+|\Z)", re.IGNORECASE)
_VISIBLE_ASCII = re.compile(r"[\x21-\x7e]+")
_CHANNEL_ID = re.compile(r"[0-9]{1,20}")
_URL = re.compile(r"(?i)\b(?:https?|ftp)://[^\s<>\"']+|\bwww\.[^\s<>\"']+")
_AUTHORIZATION = re.compile(r"(?i)\bauthorization\b\s*[:=]\s*(?:(?:bot|bearer)\s+)?[^\s,;，；]+")
_SENSITIVE_VALUE = re.compile(
    r"(?i)\b(?:bot[_ -]?token|access[_ -]?token|token|secret|password|cookie|set-cookie)\b"
    r"\s*[:=]\s*(?:\"[^\"]*\"|'[^']*'|[^\s,;，；]+)"
)
_CREDENTIAL = re.compile(r"(?i)\b(?:bearer|bot)\s+[^\s,;，；]+")
_CONTROL = re.compile(r"[\x00-\x1f\x7f-\x9f]+")
_MAX_MESSAGE_LENGTH = 160
logger = logging.getLogger(__name__)

KOOK_THEMES = {
    "stream_online": "success",
    "stream_offline": "secondary",
    "title_changed": "info",
    "monitor_alert": "danger",
    "test": "primary",
}


def normalize_bot_token(value):
    token = value.strip() if isinstance(value, str) else ""
    while match := _BOT_PREFIX.match(token):
        token = token[match.end():].strip()
    return token


def valid_bot_token(value):
    return _VISIBLE_ASCII.fullmatch(normalize_bot_token(value)) is not None


def valid_channel_id(value):
    return isinstance(value, str) and _CHANNEL_ID.fullmatch(value.strip()) is not None


def _accepted(payload):
    code = payload.get("code")
    return not isinstance(code, bool) and code == 0


def _safe_message(value, token):
    if not isinstance(value, str):
        return None
    message = _CONTROL.sub(" ", value)
    message = _URL.sub("[URL已隐藏]", message)
    message = _AUTHORIZATION.sub("[授权信息已隐藏]", message)
    message = _SENSITIVE_VALUE.sub("[敏感信息已隐藏]", message)
    message = _CREDENTIAL.sub("[凭据已隐藏]", message)
    if token:
        message = message.replace(token, "[凭据已隐藏]")
    message = " ".join(message.split())
    if not message:
        return None
    return message if len(message) <= _MAX_MESSAGE_LENGTH else f"{message[:_MAX_MESSAGE_LENGTH - 1]}…"


def _error_message(response, token):
    try:
        payload = response.json()
    except ValueError:
        return None
    if not isinstance(payload, dict):
        return None
    code = payload.get("code")
    if isinstance(code, bool) or not isinstance(code, (int, str)):
        return None
    code_text = str(code)
    if not re.fullmatch(r"-?[0-9]{1,10}", code_text):
        return None
    message = _safe_message(payload.get("message"), token)
    if not message:
        return None
    detail = f"code={code_text}: {message}"
    if response.is_success:
        return f"KOOK 返回错误（{detail}）"
    return f"通知服务返回 HTTP {response.status_code}（KOOK {detail}）"


_KMARKDOWN_SPECIAL = frozenset("\\*~|`#[]()<>")


def _kmarkdown(value):
    text = "".join(f"\\{character}" if character in _KMARKDOWN_SPECIAL else character for character in str(value))
    return truncate_chars(" ".join(text.split()), 240)


def _card_modules(event):
    rows = event_rows(event)
    content = "\n".join(f"**{_kmarkdown(label)}**：{_kmarkdown(value)}" for label, value in rows)
    return [{"type": "section", "text": {"type": "kmarkdown", "content": content}}]


def _card_body(event, cover_asset=None):
    modules = [{
        "type": "header",
        "text": {
            "type": "plain-text",
            "content": truncate_chars(message_lines(event)[0], 100),
        },
    }, *_card_modules(event)]
    if valid_http_url(cover_asset):
        modules.append({
            "type": "container",
            "elements": [{"type": "image", "src": cover_asset}],
        })
    if valid_http_url(event.room_url):
        modules.append({
            "type": "action-group",
            "elements": [{
                "type": "button",
                "theme": "primary",
                "value": event.room_url,
                "click": "link",
                "text": {"type": "plain-text", "content": "进入直播间"},
            }],
        })
    return [{
        "type": "card",
        "theme": KOOK_THEMES.get(event.event_type.value, "primary"),
        "size": "lg",
        "modules": modules,
    }]


async def _upload_cover(client, base, token, cover):
    if not cover:
        return None
    downloaded = await download_image(cover)
    if not downloaded:
        return None
    content, content_type = downloaded
    parts = urlsplit(base)
    url = urlunsplit(parts._replace(path=f"{parts.path.rstrip('/')}/asset/create"))
    try:
        response = await client.request(
            "POST", url,
            headers={"Authorization": f"Bot {token}"},
            files={"file": ("cover.jpg", content, content_type)},
            follow_redirects=False,
        )
        if not response.is_success:
            raise DeliveryError(f"通知服务返回 HTTP {response.status_code}")
        payload = response.json()
        if not _accepted(payload):
            raise DeliveryError(_error_message(response, token) or "通知服务拒绝了请求，请检查渠道配置")
        data = payload.get("data") if isinstance(payload.get("data"), dict) else {}
        asset = data.get("url") or data.get("asset_url") or payload.get("url")
        return asset if isinstance(asset, str) and valid_http_url(asset) else None
    except Exception as error:
        logger.warning("KOOK cover upload skipped: error=%s", type(error).__name__)
        return None


class KookNotifier(Notifier):
    async def send(self, client, config, event):
        base = config.get("api_base_url") or DEFAULT_API_BASE_URL
        token = normalize_bot_token(config.get("bot_token"))
        channel_id = config.get("channel_id")
        if not valid_http_url(base):
            raise DeliveryError("KOOK API 地址无效")
        if not valid_bot_token(token):
            raise DeliveryError("KOOK Bot Token 无效")
        if not valid_channel_id(channel_id):
            raise DeliveryError(KOOK_CHANNEL_ID_ERROR)
        parts = urlsplit(base)
        url = urlunsplit(parts._replace(path=f"{parts.path.rstrip('/')}/message/create"))
        headers = {"Authorization": f"Bot {token}"}
        if not card_enabled(config):
            body = {
                "type": 9,
                "target_id": channel_id.strip(),
                "content": "\n".join(message_lines(event)),
            }
            await send_http(
                client, "POST", url, body, headers=headers,
                success=_accepted, failure=lambda response: _error_message(response, token),
            )
            return

        cover = trusted_cover_url(event.cover_url) if event.event_type.value != "test" else None
        cover_asset = await _upload_cover(client, base, token, cover) if cover else None
        cover_src = cover_asset or cover

        async def send_card(image):
            body = {
                "type": 10,
                "target_id": channel_id.strip(),
                "content": json.dumps(_card_body(event, image), ensure_ascii=False),
            }
            await send_http(
                client, "POST", url, body, headers=headers,
                success=_accepted, failure=lambda response: _error_message(response, token),
            )

        try:
            await send_card(cover_src)
        except DeliveryError as error:
            if cover_src:
                logger.warning("KOOK card with cover rejected, retrying without image: %s", type(error).__name__)
                try:
                    await send_card(None)
                    return
                except DeliveryError as fallback_error:
                    error = fallback_error
            logger.warning("KOOK card delivery downgraded: %s", type(error).__name__)
            fallback = {
                "type": 9,
                "target_id": channel_id.strip(),
                "content": "\n".join(message_lines(event)),
            }
            await send_http(
                client, "POST", url, fallback, headers=headers,
                success=_accepted, failure=lambda response: _error_message(response, token),
            )
