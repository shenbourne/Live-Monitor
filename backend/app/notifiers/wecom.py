from .base import Notifier, card_enabled, event_rows, message_lines, send_http, truncate_utf8, valid_http_url
from .safe_image import trusted_cover_url


class WecomNotifier(Notifier):
    async def send(self, client, config, event):
        heading, *details = message_lines(event)
        if card_enabled(config) and valid_http_url(event.room_url):
            rows = "\n".join(f"**{label}**：{value}" for label, value in event_rows(event))
            cover = trusted_cover_url(event.cover_url)
            body = {
                "msgtype": "news",
                "news": {"articles": [{
                    "title": truncate_utf8(f"{heading}｜{event.alias or event.streamer_name or '直播通知'}", 128),
                    "description": truncate_utf8(rows, 512),
                    "url": event.room_url,
                    **({"picurl": cover} if cover else {}),
                }]},
            }
            await send_http(
                client, "POST", config["webhook_url"], body,
                success=lambda payload: payload.get("errcode") == 0,
            )
            return
        await send_http(
            client, "POST", config["webhook_url"],
            {"msgtype": "markdown", "markdown": {"content": "\n".join([f"**{heading}**", *details])}},
            success=lambda payload: payload.get("errcode") == 0,
        )
