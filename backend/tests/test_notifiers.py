import base64
import hashlib
import hmac
import json
import re
from unittest.mock import MagicMock

import httpx
import pytest

from app.crypto import SecretBox
from app.db import Database
from app.models import ChannelType, EventType, Platform, utc_now
from app.notifiers.base import DeliveryError, NotificationEvent, message_lines
from app.notifiers.dispatcher import NOTIFIERS, NotificationDispatcher, store_config
from app.notifiers.kook import KOOK_CHANNEL_ID_ERROR, KookNotifier
from app.notifiers.smtp import SmtpNotifier
from app.notifiers.wecom_app import WecomAppNotifier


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
        "message_style": "text",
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
                assert request.url.path.endswith("/sendMessage") and "text" in payload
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


async def test_kook_default_card_payload_structure(event):
    requests = []

    def handler(request):
        requests.append(json.loads(request.content))
        return httpx.Response(200, json={"code": 0, "message": "success"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        await KookNotifier().send(
            client, {"bot_token": "kook-test-token", "channel_id": "123456"}, event,
        )
    body, = requests
    assert body["type"] == 10 and isinstance(body["content"], str)
    cards = json.loads(body["content"])
    assert isinstance(cards, list) and len(cards) == 1
    card = cards[0]
    assert card["type"] == "card" and card["theme"] == "success" and card["size"] == "lg"
    assert set(card) == {"type", "theme", "size", "modules"}
    assert [module["type"] for module in card["modules"]] == ["header", "section", "action-group"]
    assert card["modules"][0] == {
        "type": "header",
        "text": {"type": "plain-text", "content": "主播开播"},
    }
    assert card["modules"][1]["text"]["type"] == "kmarkdown"
    assert card["modules"][1]["text"]["content"]
    assert card["modules"][2] == {
        "type": "action-group",
        "elements": [{
            "type": "button",
            "theme": "primary",
            "value": event.room_url,
            "click": "link",
            "text": {"type": "plain-text", "content": "进入直播间"},
        }],
    }


@pytest.mark.parametrize(("token", "base", "expected_url"), [
    ("mock-kook-token", None, "https://www.kookapp.cn/api/v3/message/create"),
    ("Bot mock-kook-token", "https://proxy.example.invalid/kook/api/v3/",
     "https://proxy.example.invalid/kook/api/v3/message/create"),
    ("bot   mock-kook-token", None, "https://www.kookapp.cn/api/v3/message/create"),
    ("Bot Bot mock-kook-token", "https://proxy.example.invalid/kook/api/v3",
     "https://proxy.example.invalid/kook/api/v3/message/create"),
])
async def test_kook_payload_and_bot_prefix(tmp_path, event, token, base, expected_url):
    db, box = Database(tmp_path / "test.db"), SecretBox(tmp_path)
    await db.init()
    config = {"bot_token": token, "channel_id": "123456", "message_style": "text"}
    if base:
        config["api_base_url"] = base
    await add_channel(db, box, "kook", config)
    requests = []

    def handler(request):
        requests.append(request)
        return httpx.Response(200, json={"code": 0, "message": "success"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        results = await NotificationDispatcher(db, box, client).dispatch(event)
    assert len(results) == 1 and results[0].success and results[0].attempts == 1
    request, = requests
    assert request.method == "POST" and str(request.url) == expected_url
    assert request.headers["authorization"] == "Bot mock-kook-token"
    assert json.loads(request.content) == {
        "type": 9,
        "target_id": "123456",
        "content": "\n".join(message_lines(event)),
    }


@pytest.mark.parametrize(("response", "message"), [
    (httpx.Response(200, json={"code": 1, "message": "denied"}), "KOOK 返回错误（code=1: denied）"),
    (httpx.Response(200, json={"code": False}), "通知服务拒绝了请求，请检查渠道配置"),
    (httpx.Response(200, json=[]), "通知服务返回了无法识别的结果"),
    (httpx.Response(200, text="not-json"), "通知服务返回了无法识别的结果"),
    (httpx.Response(200, json={"message": "denied"}), "通知服务拒绝了请求，请检查渠道配置"),
    (httpx.Response(400, json={"code": 40000}), "通知服务返回 HTTP 400"),
    (httpx.Response(400, text="not-json"), "通知服务返回 HTTP 400"),
    (httpx.Response(302, headers={"Location": "https://example.invalid/redirect"}), "通知服务返回 HTTP 302"),
])
async def test_kook_delivery_errors(event, response, message):
    calls = []

    def handler(request):
        calls.append(request)
        return response

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(DeliveryError, match=f"^{re.escape(message)}$"):
            await KookNotifier().send(
                client, {"bot_token": "Bot mock-kook-token", "channel_id": "123456", "message_style": "text"}, event,
            )
    assert len(calls) == 1


@pytest.mark.parametrize(("config", "message"), [
    ({"bot_token": "", "channel_id": "123456"}, "KOOK Bot Token 无效"),
    ({"bot_token": "Bot ", "channel_id": "123456"}, "KOOK Bot Token 无效"),
    ({"bot_token": "bad token", "channel_id": "123456"}, "KOOK Bot Token 无效"),
    ({"bot_token": "Bot\nmock-token", "channel_id": "123456"}, "KOOK Bot Token 无效"),
    ({"bot_token": "mock-kook-token", "channel_id": "   "}, KOOK_CHANNEL_ID_ERROR),
    ({"bot_token": "mock-kook-token", "channel_id": "123 456"}, KOOK_CHANNEL_ID_ERROR),
    ({"bot_token": "mock-kook-token", "channel_id": "channel-123"}, KOOK_CHANNEL_ID_ERROR),
    ({"bot_token": "mock-kook-token", "channel_id": "123456", "api_base_url": "file:///etc/passwd"},
     "KOOK API 地址无效"),
])
async def test_kook_rejects_invalid_local_config(event, config, message):
    def fail(request):
        pytest.fail("invalid KOOK config must not issue a network request")

    async with httpx.AsyncClient(transport=httpx.MockTransport(fail)) as client:
        with pytest.raises(DeliveryError, match=f"^{re.escape(message)}$"):
            await KookNotifier().send(client, config, event)


@pytest.mark.parametrize(("status", "code", "message"), [
    (400, 40000, "invalid channel"),
    (401, 40100, "unauthorized"),
    (403, 40300, "forbidden"),
])
async def test_kook_http_errors_expose_business_code_and_message(event, status, code, message):
    async with httpx.AsyncClient(transport=httpx.MockTransport(
        lambda request: httpx.Response(status, json={"code": code, "message": message})
    )) as client:
        with pytest.raises(DeliveryError) as caught:
            await KookNotifier().send(
                client, {"bot_token": "mock-kook-token", "channel_id": "123456", "message_style": "text"}, event,
            )
    assert str(caught.value) == f"通知服务返回 HTTP {status}（KOOK code={code}: {message}）"


async def test_kook_error_message_is_truncated_and_control_characters_are_removed(event):
    response = httpx.Response(200, json={"code": 40000, "message": "bad\n" + "x" * 300})
    async with httpx.AsyncClient(transport=httpx.MockTransport(lambda request: response)) as client:
        with pytest.raises(DeliveryError) as caught:
            await KookNotifier().send(
                client, {"bot_token": "mock-kook-token", "channel_id": "123456", "message_style": "text"}, event,
            )
    message = str(caught.value)
    assert message.startswith("KOOK 返回错误（code=40000: bad x")
    assert message.endswith("…）") and "\n" not in message and len(message) <= 200


async def test_kook_error_message_redacts_tokens_urls_authorization_and_cookies(event):
    token = "mock-kook-token"
    response = httpx.Response(400, json={
        "code": 40000,
        "message": (
            f"token={token} https://user:pass@example.invalid/path?access_token=abc "
            "Authorization: Bot another-secret Cookie: session=secret"
        ),
    })
    async with httpx.AsyncClient(transport=httpx.MockTransport(lambda request: response)) as client:
        with pytest.raises(DeliveryError) as caught:
            await KookNotifier().send(
                client, {"bot_token": token, "channel_id": "123456", "message_style": "text"}, event,
            )
    message = str(caught.value)
    assert "code=40000" in message and "[敏感信息已隐藏]" in message
    for sensitive in (token, "example.invalid", "another-secret", "session=secret", "access_token=abc"):
        assert sensitive not in message


async def test_kook_redirect_is_not_followed(tmp_path, event):
    async def sleep(delay):
        return None

    db, box = Database(tmp_path / "test.db"), SecretBox(tmp_path)
    await db.init()
    await add_channel(db, box, "kook", {"bot_token": "mock-kook-token", "channel_id": "123456", "message_style": "text"})
    seen = []

    def handler(request):
        seen.append(str(request.url))
        return httpx.Response(302, headers={"Location": "https://redirect.example.invalid/next"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result, = await NotificationDispatcher(db, box, client, sleep_fn=sleep).dispatch(event)
    assert result.success is False and result.attempts == 3
    assert result.error_message == "通知服务返回 HTTP 302"
    assert seen == ["https://www.kookapp.cn/api/v3/message/create"] * 3
    logs = await db.fetchall("SELECT * FROM notification_logs ORDER BY id")
    assert [log["error_message"] for log in logs] == ["通知服务返回 HTTP 302"] * 3
    assert "mock-kook-token" not in json.dumps(logs)


async def test_kook_timeout_maps_to_existing_delivery_error(tmp_path, event):
    async def sleep(delay):
        return None

    db, box = Database(tmp_path / "test.db"), SecretBox(tmp_path)
    await db.init()
    await add_channel(db, box, "kook", {"bot_token": "mock-kook-token", "channel_id": "123456", "message_style": "text"})
    seen = []

    def handler(request):
        seen.append(str(request.url))
        raise httpx.ReadTimeout("timeout", request=request)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result, = await NotificationDispatcher(db, box, client, sleep_fn=sleep).dispatch(event)
    assert result.success is False and result.attempts == 3
    assert result.error_message == "通知服务连接超时"
    assert seen == ["https://www.kookapp.cn/api/v3/message/create"] * 3
    logs = await db.fetchall("SELECT * FROM notification_logs ORDER BY id")
    assert [log["error_message"] for log in logs] == ["通知服务连接超时"] * 3
    assert "mock-kook-token" not in json.dumps(logs)


async def test_kook_business_error_is_saved_in_delivery_logs(tmp_path, event):
    async def sleep(delay):
        return None

    db, box = Database(tmp_path / "test.db"), SecretBox(tmp_path)
    await db.init()
    await add_channel(db, box, "kook", {"bot_token": "mock-kook-token", "channel_id": "123456", "message_style": "text"})

    def handler(request):
        return httpx.Response(400, json={"code": 40000, "message": "invalid channel"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result, = await NotificationDispatcher(db, box, client, sleep_fn=sleep).dispatch(event)
    expected = "通知服务返回 HTTP 400（KOOK code=40000: invalid channel）"
    assert result.success is False and result.attempts == 3 and result.error_message == expected
    logs = await db.fetchall("SELECT * FROM notification_logs ORDER BY id")
    assert [log["error_message"] for log in logs] == [expected] * 3


WECOM_APP_CONFIG = {
    "corp_id": "ww-test-corp",
    "agent_id": 1000002,
    "secret": "mock-wecom-app-secret",
    "user_id": "alice|bob",
    "message_style": "text",
}


@pytest.mark.parametrize(("base", "expected_get", "expected_send"), [
    (None, "https://qyapi.weixin.qq.com/cgi-bin/gettoken",
     "https://qyapi.weixin.qq.com/cgi-bin/message/send"),
    ("https://proxy.example.invalid/wecom/api/", "https://proxy.example.invalid/wecom/api/cgi-bin/gettoken",
     "https://proxy.example.invalid/wecom/api/cgi-bin/message/send"),
    ("https://proxy.example.invalid/wecom/api", "https://proxy.example.invalid/wecom/api/cgi-bin/gettoken",
     "https://proxy.example.invalid/wecom/api/cgi-bin/message/send"),
    ("https://proxy.example.invalid/", "https://proxy.example.invalid/cgi-bin/gettoken",
     "https://proxy.example.invalid/cgi-bin/message/send"),
    ("http://proxy.example.invalid:8080/prefix/", "http://proxy.example.invalid:8080/prefix/cgi-bin/gettoken",
     "http://proxy.example.invalid:8080/prefix/cgi-bin/message/send"),
])
async def test_wecom_app_payload_and_proxy_url(event, base, expected_get, expected_send):
    config = {**WECOM_APP_CONFIG}
    if base is not None:
        config["api_base_url"] = base
    requests = []

    def handler(request):
        requests.append(request)
        if request.method == "GET":
            return httpx.Response(200, json={
                "errcode": 0, "access_token": "mock-wecom-access-token", "expires_in": 7200,
            })
        return httpx.Response(200, json={"errcode": 0, "errmsg": "ok"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        await WecomAppNotifier().send(client, config, event)
    assert [request.method for request in requests] == ["GET", "POST"]
    get, post = requests
    assert str(get.url).split("?")[0] == expected_get
    assert str(post.url).split("?")[0] == expected_send
    assert "//" not in get.url.path and "//" not in post.url.path
    assert get.url.params["corpid"] == "ww-test-corp"
    assert get.url.params["corpsecret"] == "mock-wecom-app-secret"
    assert post.url.params["access_token"] == "mock-wecom-access-token"
    assert json.loads(post.content) == {
        "touser": "alice|bob",
        "agentid": 1000002,
        "msgtype": "text",
        "text": {"content": "\n".join(message_lines(event))},
    }
    content = json.loads(post.content)["text"]["content"]
    assert event.title in content and event.room_url in content


async def test_wecom_app_accepts_all_and_numeric_string_agent(event):
    bodies = []

    def handler(request):
        if request.method == "GET":
            return httpx.Response(200, json={
                "errcode": 0, "access_token": "mock-wecom-access-token", "expires_in": 7200,
            })
        bodies.append(json.loads(request.content))
        return httpx.Response(200, json={"errcode": 0})

    config = {**WECOM_APP_CONFIG, "agent_id": "1000003", "user_id": " @all ", "api_base_url": ""}
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        await WecomAppNotifier().send(client, config, event)
    assert bodies == [{
        "touser": "@all",
        "agentid": 1000003,
        "msgtype": "text",
        "text": {"content": "\n".join(message_lines(event))},
    }]


async def test_wecom_app_caches_token_and_refreshes_before_expiry(event):
    now = [1000.0]
    notifier = WecomAppNotifier(clock=lambda: now[0])
    token_calls = 0

    def handler(request):
        nonlocal token_calls
        if request.method == "GET":
            token_calls += 1
            return httpx.Response(200, json={
                "errcode": 0, "access_token": f"mock-token-{token_calls}", "expires_in": 7200,
            })
        return httpx.Response(200, json={"errcode": 0})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        await notifier.send(client, WECOM_APP_CONFIG, event)
        await notifier.send(client, WECOM_APP_CONFIG, event)
        assert token_calls == 1
        now[0] += 6800
        await notifier.send(client, WECOM_APP_CONFIG, event)
        assert token_calls == 1
        now[0] += 200
        await notifier.send(client, WECOM_APP_CONFIG, event)
        assert token_calls == 2


async def test_wecom_app_token_cache_is_isolated_by_config(event):
    notifier = WecomAppNotifier(clock=lambda: 1000.0)
    token_calls = 0

    def handler(request):
        nonlocal token_calls
        if request.method == "GET":
            token_calls += 1
            return httpx.Response(200, json={
                "errcode": 0, "access_token": f"mock-token-{token_calls}", "expires_in": 7200,
            })
        return httpx.Response(200, json={"errcode": 0})

    configs = [
        WECOM_APP_CONFIG,
        {**WECOM_APP_CONFIG, "corp_id": "ww-other-corp"},
        {**WECOM_APP_CONFIG, "agent_id": 1000003},
        {**WECOM_APP_CONFIG, "api_base_url": "https://proxy.example.invalid/a/"},
        {**WECOM_APP_CONFIG, "secret": "mock-other-wecom-secret"},
    ]
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        for config in configs:
            await notifier.send(client, config, event)
        assert token_calls == len(configs)
        await notifier.send(client, {**WECOM_APP_CONFIG, "api_base_url": "https://proxy.example.invalid/a"}, event)
        assert token_calls == len(configs)


@pytest.mark.parametrize("token_errcode", [40014, 42001])
async def test_wecom_app_invalidates_cached_token_and_retries_once(event, token_errcode):
    notifier = WecomAppNotifier(clock=lambda: 1000.0)
    token_calls = 0
    sent_tokens = []
    token_one_uses = 0

    def handler(request):
        nonlocal token_calls, token_one_uses
        if request.method == "GET":
            token_calls += 1
            return httpx.Response(200, json={
                "errcode": 0, "access_token": f"mock-token-{token_calls}", "expires_in": 7200,
            })
        token = request.url.params["access_token"]
        sent_tokens.append(token)
        if token == "mock-token-1":
            token_one_uses += 1
            if token_one_uses == 2:
                return httpx.Response(200, json={"errcode": token_errcode, "errmsg": "token expired"})
        return httpx.Response(200, json={"errcode": 0})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        await notifier.send(client, WECOM_APP_CONFIG, event)
        assert token_calls == 1 and sent_tokens == ["mock-token-1"]
        await notifier.send(client, WECOM_APP_CONFIG, event)
        assert token_calls == 2 and sent_tokens == ["mock-token-1", "mock-token-1", "mock-token-2"]
        await notifier.send(client, WECOM_APP_CONFIG, event)
        assert token_calls == 2 and sent_tokens == [
            "mock-token-1", "mock-token-1", "mock-token-2", "mock-token-2",
        ]


async def test_wecom_app_gives_up_after_one_token_retry(event):
    notifier = WecomAppNotifier(clock=lambda: 1000.0)
    token_calls = 0
    sent_tokens = []

    def handler(request):
        nonlocal token_calls
        if request.method == "GET":
            token_calls += 1
            return httpx.Response(200, json={
                "errcode": 0, "access_token": f"mock-token-{token_calls}", "expires_in": 7200,
            })
        sent_tokens.append(request.url.params["access_token"])
        return httpx.Response(200, json={"errcode": 40014, "errmsg": "invalid token"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        for _ in range(2):
            with pytest.raises(DeliveryError, match="^通知服务拒绝了请求，请检查渠道配置$"):
                await notifier.send(client, WECOM_APP_CONFIG, event)
    assert token_calls == 4
    assert sent_tokens == ["mock-token-1", "mock-token-2", "mock-token-3", "mock-token-4"]


@pytest.mark.parametrize(("responses", "message", "expected_calls"), [
    ([httpx.Response(500, text="mock-wecom-app-secret mock-wecom-access-token")],
     "通知服务返回 HTTP 500", 1),
    ([httpx.Response(200, text="not-json")], "通知服务返回了无法识别的结果", 1),
    ([httpx.Response(200, json=[])], "通知服务返回了无法识别的结果", 1),
    ([httpx.Response(200, json={"errcode": 40001, "errmsg": "mock-wecom-app-secret"})],
     "通知服务拒绝了请求，请检查渠道配置", 1),
    ([httpx.Response(200, json={"errcode": False})], "通知服务返回了无法识别的结果", 1),
    ([httpx.Response(200, json={"errcode": 0})], "通知服务返回了无法识别的结果", 1),
    ([httpx.Response(200, json={"errcode": 0, "access_token": "mock-wecom-access-token", "expires_in": 7200}),
      httpx.Response(500, text="mock-wecom-app-secret mock-wecom-access-token")],
     "通知服务返回 HTTP 500", 2),
    ([httpx.Response(200, json={"errcode": 0, "access_token": "mock-wecom-access-token", "expires_in": 7200}),
      httpx.Response(200, text="not-json")],
     "通知服务返回了无法识别的结果", 2),
    ([httpx.Response(200, json={"errcode": 0, "access_token": "mock-wecom-access-token", "expires_in": 7200}),
      httpx.Response(200, json=[])],
     "通知服务返回了无法识别的结果", 2),
    ([httpx.Response(200, json={"errcode": 0, "access_token": "mock-wecom-access-token", "expires_in": 7200}),
      httpx.Response(200, json={"errcode": 93000, "errmsg": "mock-wecom-app-secret mock-wecom-access-token"})],
     "通知服务拒绝了请求，请检查渠道配置", 2),
])
async def test_wecom_app_delivery_errors(event, responses, message, expected_calls):
    calls = []

    def handler(request):
        calls.append(request)
        return responses[len(calls) - 1]

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(DeliveryError) as caught:
            await WecomAppNotifier().send(client, WECOM_APP_CONFIG, event)
    assert str(caught.value) == message
    assert len(calls) == expected_calls
    assert "mock-wecom-app-secret" not in str(caught.value)
    assert "mock-wecom-access-token" not in str(caught.value)


@pytest.mark.parametrize("fail_on", ["gettoken", "send"])
async def test_wecom_app_redirect_is_not_followed(event, fail_on):
    seen = []

    def handler(request):
        seen.append((request.method, request.url.path))
        if request.method == "GET":
            if fail_on == "gettoken":
                return httpx.Response(302, headers={"Location": "https://redirect.example.invalid/token"})
            return httpx.Response(200, json={
                "errcode": 0, "access_token": "mock-wecom-access-token", "expires_in": 7200,
            })
        return httpx.Response(302, headers={"Location": "https://redirect.example.invalid/send"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler), follow_redirects=True) as client:
        with pytest.raises(DeliveryError, match="^通知服务返回 HTTP 302$"):
            await WecomAppNotifier().send(client, WECOM_APP_CONFIG, event)
    assert seen == (
        [("GET", "/cgi-bin/gettoken")] if fail_on == "gettoken"
        else [("GET", "/cgi-bin/gettoken"), ("POST", "/cgi-bin/message/send")]
    )


@pytest.mark.parametrize("overrides", [
    {"corp_id": ""},
    {"corp_id": "   "},
    {"corp_id": "ww test"},
    {"corp_id": 123},
    {"agent_id": 0},
    {"agent_id": -1},
    {"agent_id": True},
    {"agent_id": "abc"},
    {"agent_id": 1.5},
    {"secret": ""},
    {"secret": "   "},
    {"secret": "bad\nsecret"},
    {"user_id": ""},
    {"user_id": "alice||bob"},
    {"user_id": "alice bob"},
    {"user_id": "@all|alice"},
    {"user_id": 123},
    {"api_base_url": "file:///etc/passwd"},
    {"api_base_url": "ftp://proxy.example.invalid/api"},
    {"api_base_url": "https://"},
    {"api_base_url": "https://user:" + "x" + "@proxy.example.invalid"},
    {"api_base_url": "https://proxy.example.invalid/api with space"},
])
async def test_wecom_app_rejects_invalid_local_config(event, overrides):
    def fail(request):
        pytest.fail("invalid WeCom app config must not issue a network request")

    async with httpx.AsyncClient(transport=httpx.MockTransport(fail)) as client:
        with pytest.raises(
            DeliveryError, match="^企业微信应用 CorpID、AgentID、Secret、接收成员或代理地址无效$",
        ):
            await WecomAppNotifier().send(client, {**WECOM_APP_CONFIG, **overrides}, event)


async def test_wecom_app_timeout_maps_to_existing_delivery_error(tmp_path, event):
    async def sleep(delay):
        return None

    db, box = Database(tmp_path / "test.db"), SecretBox(tmp_path)
    await db.init()
    await add_channel(db, box, "wecom_app", {
        "corp_id": "ww-timeout-corp", "agent_id": 1000009, "secret": "mock-wecom-timeout-secret",
        "user_id": "alice", "api_base_url": "https://proxy.example.invalid/wecom/",
    })
    NOTIFIERS[ChannelType.WECOM_APP].clear_cache()
    seen = []

    def handler(request):
        seen.append(request.url.path)
        if request.method == "GET":
            return httpx.Response(200, json={
                "errcode": 0, "access_token": "mock-timeout-access-token", "expires_in": 7200,
            })
        raise httpx.ReadTimeout("timeout", request=request)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result, = await NotificationDispatcher(db, box, client, sleep_fn=sleep).dispatch(event)
    assert result.success is False and result.attempts == 3
    assert result.error_message == "通知服务连接超时"
    assert seen == [
        "/wecom/cgi-bin/gettoken", "/wecom/cgi-bin/message/send",
        "/wecom/cgi-bin/message/send", "/wecom/cgi-bin/message/send",
    ]
    logs = await db.fetchall("SELECT * FROM notification_logs ORDER BY id")
    assert [log["error_message"] for log in logs] == ["通知服务连接超时"] * 3
    serialized = json.dumps(logs) + (result.error_message or "")
    assert "mock-wecom-timeout-secret" not in serialized
    assert "mock-timeout-access-token" not in serialized
