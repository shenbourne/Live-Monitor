import base64
import hmac

from ..models import utc_now
from .base import Notifier, message_lines, send_http


class FeishuNotifier(Notifier):
    async def send(self, client, config, event):
        heading, *details = message_lines(event)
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
