import html
import json
import logging
import re
from urllib.parse import urlsplit, urlunsplit

from .base import DeliveryError, Notifier, card_enabled, event_rows, message_lines, send_http, truncate_chars, valid_http_url
from .safe_image import download_image, trusted_cover_url

logger = logging.getLogger(__name__)
TELEGRAM_PHOTO_TIMEOUT = 25.0


def _escape(value):
    return html.escape(str(value), quote=True)


def _html_message(event, *, heading_only=False):
    heading = _escape(message_lines(event)[0])
    if heading_only:
        return heading
    rows = event_rows(event)
    body = [f"<b>{_escape(label)}</b>：{_escape(truncate_chars(value, 220))}" for label, value in rows]
    return f"<b>{heading}</b>\n" + "\n".join(body)


def _limit_html(value, limit):
    if len(value) <= limit:
        return value
    plain = re.sub(r"<[^>]+>", "", value)
    return _escape(plain[: max(0, limit - 1)]) + "…"


async def _telegram_request(client, url, *, json_body=None, data=None, files=None, timeout=None):
    kwargs = {"follow_redirects": False}
    if timeout is not None:
        kwargs["timeout"] = timeout
    if json_body is not None:
        kwargs["json"] = json_body
    else:
        kwargs["data"] = data or {}
        if files:
            kwargs["files"] = files
    response = await client.request("POST", url, **kwargs)
    if not response.is_success:
        raise DeliveryError(f"通知服务返回 HTTP {response.status_code}")
    try:
        payload = response.json()
    except ValueError:
        raise DeliveryError("通知服务返回了无法识别的结果") from None
    if not isinstance(payload, dict) or payload.get("ok") is not True:
        raise DeliveryError("通知服务拒绝了请求，请检查渠道配置")
    return payload


class TelegramNotifier(Notifier):
    async def send(self, client, config, event):
        base = config.get("api_base_url") or "https://api.telegram.org"
        token = config.get("bot_token", "")
        if not valid_http_url(base) or not re.fullmatch(r"[a-zA-Z0-9:_-]+", token):
            raise DeliveryError("Telegram API 地址或 Bot Token 无效")
        parts = urlsplit(base)
        if not card_enabled(config):
            method = "sendMessage"
            path = f"{parts.path.rstrip('/')}/bot{token}/{method}"
            url = urlunsplit(parts._replace(path=path))
            await send_http(
                client, "POST", url,
                {
                    "chat_id": config["chat_id"],
                    "text": "\n".join(message_lines(event))[:4096],
                    "link_preview_options": {"is_disabled": not config.get("link_preview", True)},
                },
                success=lambda payload: payload.get("ok") is True,
            )
            return

        caption = _limit_html(_html_message(event), 1024)
        reply_markup = None
        if valid_http_url(event.room_url):
            reply_markup = {"inline_keyboard": [[{"text": "进入直播间", "url": event.room_url}]]}
        cover = trusted_cover_url(event.cover_url) if config.get("include_cover") else None
        downloaded = await download_image(cover) if cover else None
        if downloaded:
            content, content_type = downloaded
            extension = content_type.partition("/")[2].partition("+")[0] or "jpeg"
            data = {
                "chat_id": str(config["chat_id"]),
                "parse_mode": "HTML",
                "caption": caption,
            }
            if reply_markup:
                data["reply_markup"] = json.dumps(reply_markup, ensure_ascii=False)
            try:
                method = "sendPhoto"
                path = f"{parts.path.rstrip('/')}/bot{token}/{method}"
                url = urlunsplit(parts._replace(path=path))
                await _telegram_request(
                    client, url, data=data,
                    files={"photo": (f"cover.{extension}", content, content_type)},
                    timeout=TELEGRAM_PHOTO_TIMEOUT,
                )
                return
            except Exception as error:
                logger.warning("Telegram cover upload skipped: error=%s", type(error).__name__)

        method = "sendMessage"
        path = f"{parts.path.rstrip('/')}/bot{token}/{method}"
        url = urlunsplit(parts._replace(path=path))
        body = {
            "chat_id": config["chat_id"],
            "parse_mode": "HTML",
            "text": _limit_html(_html_message(event), 4096),
            "link_preview_options": {"is_disabled": not config.get("link_preview", True)},
        }
        if reply_markup:
            body["reply_markup"] = reply_markup
        await _telegram_request(client, url, json_body=body)
