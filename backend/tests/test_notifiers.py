import base64
import hashlib
import hmac
import json
from unittest.mock import MagicMock

import httpx
import pytest

from app.crypto import SecretBox
from app.db import Database
from app.models import EventType, Platform, utc_now
from app.notifiers.base import NotificationEvent
from app.notifiers.dispatcher import NotificationDispatcher, store_config
from app.notifiers.smtp import SmtpNotifier


@pytest.fixture
def event():
    return NotificationEvent(
        event_type=EventType.ONLINE, platform=Platform.HUYA, occurred_at=utc_now(),
        streamer_name="主播", room_url="https://www.huya.com/lpl", title='Test "Live" \n \\ path',
        cover_url="https://example.invalid/cover.png",
    )


async def add_channel(db, box, kind, config, events=None, enabled=True):
    return await db.execute(
        "INSERT INTO notification_channels(name,type,enabled,events,config) VALUES(?,?,?,?,?)",
        (kind, kind, enabled, json.dumps(events or [EventType.ONLINE]), json.dumps(store_config(box, config))),
    )


@pytest.mark.parametrize("kind", ["wecom", "feishu", "dingtalk", "telegram", "telegram_photo", "webhook"])
async def test_payloads(tmp_path, kind, event):
    db, box = Database(tmp_path / "test.db"), SecretBox(tmp_path)
    await db.init()
    await add_channel(db, box, kind.split("_")[0], {
        "webhook_url": "https://example.invalid/path?key=private",
        "secret": "test-signing-secret", "bot_token": "1:token", "chat_id": "123",
        "api_base_url": "https://example.invalid/telegram", "include_cover": kind == "telegram_photo",
        "json_template": '{"title":"{{title}}","whole":{{title}},"room":"前缀 {{room_url}}"}',
    })

    def handler(request):
        payload = json.loads(request.content)
        if kind == "wecom":
            assert payload["msgtype"] == "markdown" and "主播" in payload["markdown"]["content"]
        elif kind == "feishu":
            assert payload["msg_type"] == "post"
            key = f"{payload['timestamp']}\ntest-signing-secret".encode()
            assert payload["sign"] == base64.b64encode(hmac.digest(key, b"", hashlib.sha256)).decode()
        elif kind == "dingtalk":
            stamp = request.url.params["timestamp"]
            signature = hmac.digest(b"test-signing-secret", f"{stamp}\ntest-signing-secret".encode(), "sha256")
            assert request.url.params["sign"] == base64.b64encode(signature).decode()
            assert request.url.params["key"] == "private"
        elif kind.startswith("telegram"):
            assert request.url.path.startswith("/telegram/bot1:token/")
            if kind == "telegram_photo":
                assert request.url.path.endswith("/sendPhoto") and payload["photo"] == event.cover_url
            else:
                assert request.url.path.endswith("/sendMessage") and "text" in payload
        else:
            assert payload == {"title": event.title, "whole": event.title, "room": f"前缀 {event.room_url}"}
        return httpx.Response(200, json={"errcode": 0, "code": 0, "ok": True})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        results = await NotificationDispatcher(db, box, client).dispatch(event)
    assert len(results) == 1 and results[0].success


@pytest.mark.parametrize("security", ["starttls", "ssl", "none"])
async def test_smtp_mime(monkeypatch, security, event):
    smtp = MagicMock()
    smtp.return_value.__enter__.return_value.send_message.return_value = {}
    monkeypatch.setattr(f"app.notifiers.smtp.smtplib.SMTP{'_SSL' if security == 'ssl' else ''}", smtp)
    await SmtpNotifier().send(None, {
        "host": "mail.example.invalid", "port": 587, "security": security,
        "username": "user", "password": "private", "from_address": "from@example.invalid",
        "recipients": "to@example.invalid, other@example.invalid",
    }, event)
    server = smtp.return_value.__enter__.return_value
    assert server.starttls.called == (security == "starttls")
    server.login.assert_called_once_with("user", "private")
    message = server.send_message.call_args.args[0]
    assert message.get_body(("plain",)).get_content_type() == "text/plain"
    assert message.get_body(("html",)).get_content_type() == "text/html"


@pytest.mark.parametrize("success", [True, False])
async def test_retry_and_redaction(tmp_path, event, success):
    db, box = Database(tmp_path / "test.db"), SecretBox(tmp_path)
    await db.init()
    await add_channel(db, box, "telegram", {"bot_token": "mock-secret-token", "chat_id": "123"})
    attempts, sleeps = [], []

    def handler(request):
        attempts.append(request)
        if len(attempts) == 3 and success:
            return httpx.Response(200, json={"ok": True})
        return httpx.Response(500, text="secret data mock-secret-token")

    async def sleep(delay):
        sleeps.append(delay)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result, = await NotificationDispatcher(db, box, client, sleep_fn=sleep).dispatch(event)
    assert result.success == success and sleeps == [3, 10]
    logs = await db.fetchall("SELECT * FROM notification_logs ORDER BY id")
    assert [log["status"] for log in logs] == ["failed", "failed", "success" if success else "failed"]
    assert "mock-secret-token" not in json.dumps(logs)


async def test_routing(tmp_path, event):
    db, box = Database(tmp_path / "test.db"), SecretBox(tmp_path)
    await db.init()
    channel_ids = []
    for name in ("one", "two", "disabled"):
        channel_ids.append(await add_channel(
            db, box, "webhook", {"webhook_url": f"https://example.invalid/{name}"},
            [EventType.ONLINE, EventType.MONITOR_ALERT], enabled=name != "disabled",
        ))
    streamer_id = await db.execute("INSERT INTO streamers(platform,room_id,room_url) VALUES('huya','123','url')")
    await db.execute("INSERT INTO streamer_channels VALUES (?,?)", (streamer_id, channel_ids[0]))
    paths = []

    def handler(request):
        paths.append(request.url.path)
        return httpx.Response(204)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        dispatcher = NotificationDispatcher(db, box, client)
        await dispatcher.dispatch(event.model_copy(update={"streamer_id": streamer_id}))
        assert paths == ["/one"]
        paths.clear()
        await dispatcher.dispatch(event)
        assert paths == ["/one", "/two"]
        paths.clear()
        await dispatcher.dispatch(event.model_copy(update={
            "event_type": EventType.MONITOR_ALERT, "alert_scope": "platform", "streamer_id": streamer_id,
        }))
        assert paths == ["/one", "/two"]
