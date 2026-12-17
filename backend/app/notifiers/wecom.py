from .base import Notifier, message_lines, send_http


class WecomNotifier(Notifier):
    async def send(self, client, config, event):
        heading, *details = message_lines(event)
        await send_http(
            client, "POST", config["webhook_url"],
            {"msgtype": "markdown", "markdown": {"content": "\n".join([f"**{heading}**", *details])}},
            success=lambda payload: payload.get("errcode") == 0,
        )
