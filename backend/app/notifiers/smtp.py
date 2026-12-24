import asyncio
import html
import smtplib
import ssl
from email.message import EmailMessage

from .base import DeliveryError, Notifier, card_enabled, event_rows, message_lines, valid_http_url
from .safe_image import download_image, trusted_cover_url

STATUS_COLORS = {
    "stream_online": "#16a34a",
    "stream_offline": "#64748b",
    "title_changed": "#2563eb",
    "monitor_alert": "#dc2626",
    "test": "#0891b2",
}


def _escape(value):
    return html.escape(str(value), quote=True)


def _html_card(event, *, with_cover=False):
    rows = event_rows(event)
    heading = message_lines(event)[0]
    color = STATUS_COLORS.get(event.event_type.value, "#2563eb")
    table = "".join(
        f'<tr><th style="padding:8px 12px;text-align:left;background:#f8fafc;color:#475569;'
        f'border-bottom:1px solid #e2e8f0;">{_escape(label)}</th>'
        f'<td style="padding:8px 12px;color:#0f172a;border-bottom:1px solid #e2e8f0;">'
        f'{_escape(value)}</td></tr>'
        for label, value in rows
    )
    cover_html = (
        '<div style="margin:0 0 16px;"><img src="cid:stream-cover" alt="直播封面" '
        'style="display:block;width:100%;max-width:560px;height:auto;border-radius:10px;"></div>'
        if with_cover else ""
    )
    cta = ""
    if valid_http_url(event.room_url):
        cta = (
            f'<div style="margin-top:18px;"><a href="{_escape(event.room_url)}" '
            'style="display:inline-block;padding:10px 18px;border-radius:8px;background:#2563eb;'
            'color:#ffffff;text-decoration:none;font-weight:600;">进入直播间</a></div>'
        )
    return f"""<!doctype html>
<html><body style="margin:0;padding:20px;background:#f1f5f9;font-family:Arial,'Microsoft YaHei',sans-serif;">
<div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
  <div style="padding:20px 24px;background:{color};color:#ffffff;">
    <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,.18);font-size:12px;font-weight:700;">{_escape(heading)}</span>
    <div style="margin-top:10px;font-size:22px;line-height:1.35;font-weight:700;">{_escape(event.alias or event.streamer_name or heading)}</div>
  </div>
  <div style="padding:20px 24px;">
    {cover_html}
    <table style="width:100%;border-collapse:collapse;font-size:14px;">{table}</table>
    {cta}
  </div>
</div>
</body></html>"""


class SmtpNotifier(Notifier):
    async def send(self, client, config, event):
        cover = None
        if card_enabled(config):
            trusted = trusted_cover_url(event.cover_url)
            cover = await download_image(trusted) if trusted else None
        await asyncio.to_thread(self.send_mail, config, event, cover)

    @staticmethod
    def send_mail(config, event, cover=None):
        lines = message_lines(event)
        message = EmailMessage()
        message["Subject"] = lines[0]
        message["From"] = config["from_address"]
        recipients = config["recipients"]
        if isinstance(recipients, str):
            recipients = [address.strip() for address in recipients.split(",") if address.strip()]
        message["To"] = ", ".join(recipients)
        message.set_content("\n".join(lines))
        if card_enabled(config):
            if cover:
                content, content_type = cover
                subtype = content_type.partition("/")[2].partition("+")[0] or "jpeg"
                message.add_related(
                    content, "image", subtype, cid="<stream-cover>",
                    filename=f"stream-cover.{subtype}",
                )
                alternative = EmailMessage()
                alternative.set_content("\n".join(lines))
                alternative.add_alternative(
                    _html_card(event, with_cover=True), subtype="html",
                )
                message.get_payload()[0] = alternative
            else:
                message.add_alternative(
                    _html_card(event, with_cover=False), subtype="html",
                )
        security = config.get("security", "starttls")
        context = ssl.create_default_context()
        params = {"host": config["host"], "port": config.get("port") or (465 if security == "ssl" else 587), "timeout": 10}
        try:
            connection = smtplib.SMTP_SSL(**params, context=context) if security == "ssl" else smtplib.SMTP(**params)
            with connection as server:
                if security == "starttls":
                    server.starttls(context=context)
                if config.get("username"):
                    server.login(config["username"], config.get("password") or "")
                if server.send_message(message):
                    raise DeliveryError("SMTP 服务拒绝了部分收件人")
        except smtplib.SMTPAuthenticationError:
            raise DeliveryError("SMTP 登录失败，请检查用户名和密码") from None
