import base64
import hmac

from ..models import utc_now
from .base import Notifier, card_enabled, event_rows, message_lines, send_http, truncate_chars, valid_http_url


FEISHU_THEMES = {
    "stream_online": "green",
    "stream_offline": "grey",
    "title_changed": "blue",
    "monitor_alert": "red",
    "test": "wathet",
}


class FeishuNotifier(Notifier):
    async def send(self, client, config, event):
        heading, *details = message_lines(event)
        if card_enabled(config):
            rows = event_rows(event)
            summary = "\n".join(f"**{label}**：{value}" for label, value in rows[:3])
            extra = "\n".join(f"**{label}**：{value}" for label, value in rows[3:])
            elements = [
                {"tag": "div", "text": {"tag": "plain_text", "content": truncate_chars(summary, 1800)}},
            ]
            if extra:
                elements.append({"tag": "markdown", "content": truncate_chars(extra, 1800)})
            if valid_http_url(event.room_url):
                elements.append({
                    "tag": "action",
                    "actions": [{
                        "tag": "button",
                        "text": {"tag": "plain_text", "content": "进入直播间"},
                        "type": "primary",
                        "url": event.room_url,
                    }],
                })
            body = {
                "msg_type": "interactive",
                "card": {
                    "config": {"wide_screen_mode": True},
                    "header": {
                        "title": {"tag": "plain_text", "content": heading},
                        "template": FEISHU_THEMES.get(event.event_type.value, "blue"),
                    },
                    "elements": elements,
                },
            }
            if secret := config.get("secret"):
                timestamp = str(int(utc_now().timestamp()))
                digest = hmac.digest(f"{timestamp}\n{secret}".encode(), b"", "sha256")
                body.update(timestamp=timestamp, sign=base64.b64encode(digest).decode())
            await send_http(
                client, "POST", config["webhook_url"], body,
                success=lambda payload: payload.get("code", payload.get("StatusCode")) == 0,
            )
            return
        paragraphs = [[{"tag": "text", "text": detail}] for detail in details]
        if event.room_url:
            paragraphs[-1] = [{"tag": "a", "text": "进入直播间", "href": event.room_url}]
        if not paragraphs:
            paragraphs = [[{"tag": "text", "text": "渠道连接测试"}]]
        body = {"msg_type": "post", "content": {"post": {"zh_cn": {"title": heading, "content": paragraphs}}}}
        if secret := config.get("secret"):
            timestamp = str(int(utc_now().timestamp()))
            digest = hmac.digest(f"{timestamp}\n{secret}".encode(), b"", "sha256")
            body.update(timestamp=timestamp, sign=base64.b64encode(digest).decode())
        await send_http(
            client, "POST", config["webhook_url"], body,
            success=lambda payload: payload.get("code", payload.get("StatusCode")) == 0,
        )
