import asyncio
import html
import smtplib
import ssl
from email.message import EmailMessage

from .base import DeliveryError, Notifier, message_lines


class SmtpNotifier(Notifier):
    async def send(self, client, config, event):
        await asyncio.to_thread(self.send_mail, config, event)

    @staticmethod
    def send_mail(config, event):
        lines = message_lines(event)
        message = EmailMessage()
        message["Subject"] = lines[0]
        message["From"] = config["from_address"]
        recipients = config["recipients"]
        if isinstance(recipients, str):
            recipients = [address.strip() for address in recipients.split(",") if address.strip()]
        message["To"] = ", ".join(recipients)
        message.set_content("\n".join(lines))
        paragraphs = "".join(f"<p>{html.escape(line)}</p>" for line in lines)
        message.add_alternative(f"<html><body>{paragraphs}</body></html>", subtype="html")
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
