import base64
import hmac

import httpx

from ..models import utc_now
from .base import Notifier, card_enabled, event_rows, message_lines, send_http, valid_http_url
from .safe_image import trusted_cover_url


def _markdown(value):
    return str(value).replace("\\", "\\\\").replace("[", "\\[").replace("]", "\\]").replace("\n", " ")


class DingtalkNotifier(Notifier):
    async def send(self, client, config, event):
        url = config["webhook_url"]
        if secret := config.get("secret"):
            timestamp = str(int(utc_now().timestamp() * 1000))
            digest = hmac.digest(secret.encode(), f"{timestamp}\n{secret}".encode(), "sha256")
            url = str(httpx.URL(url).copy_merge_params({"timestamp": timestamp, "sign": base64.b64encode(digest).decode()}))
        if not card_enabled(config):
            heading, *details = message_lines(event)
            body = {"msgtype": "markdown", "markdown": {"title": heading, "text": "\n\n".join([f"### {heading}", *details])}}
            await send_http(client, "POST", url, body, success=lambda payload: payload.get("errcode") == 0)
            return
        heading, *details = message_lines(event)
        if valid_http_url(event.room_url):
            rows = "\n".join(f"- **{_markdown(label)}**：{_markdown(value)}" for label, value in event_rows(event))
            parts = []
            cover = trusted_cover_url(event.cover_url)
            if cover:
                parts.append(f"![封面]({cover})")
            parts.extend((f"### {_markdown(heading)}", rows, f"[进入直播间]({event.room_url})"))
            body = {
                "msgtype": "actionCard",
                "actionCard": {
                    "title": heading,
                    "text": "\n\n".join(parts),
                    "btnOrientation": "0",
                    "singleTitle": "进入直播间",
                    "singleURL": event.room_url,
                },
            }
        else:
            rows = "\n".join(f"- **{_markdown(label)}**：{_markdown(value)}" for label, value in event_rows(event))
            body = {
                "msgtype": "markdown",
                "markdown": {"title": heading, "text": "\n\n".join((f"### {_markdown(heading)}", rows))},
            }
        await send_http(client, "POST", url, body, success=lambda payload: payload.get("errcode") == 0)
