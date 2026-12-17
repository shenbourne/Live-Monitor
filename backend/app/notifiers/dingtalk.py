import base64
import hmac

import httpx

from ..models import utc_now
from .base import Notifier, message_lines, send_http


class DingtalkNotifier(Notifier):
    async def send(self, client, config, event):
        url = config["webhook_url"]
        if secret := config.get("secret"):
            timestamp = str(int(utc_now().timestamp() * 1000))
            digest = hmac.digest(secret.encode(), f"{timestamp}\n{secret}".encode(), "sha256")
            url = str(httpx.URL(url).copy_merge_params({"timestamp": timestamp, "sign": base64.b64encode(digest).decode()}))
        heading, *details = message_lines(event)
        body = {"msgtype": "markdown", "markdown": {"title": heading, "text": "\n\n".join([f"### {heading}", *details])}}
        await send_http(client, "POST", url, body, success=lambda payload: payload.get("errcode") == 0)
