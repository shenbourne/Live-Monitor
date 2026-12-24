import asyncio
import base64
import hashlib
import hmac
import json
import re
from datetime import UTC, datetime
from unittest.mock import MagicMock
import httpx
import pytest
from fastapi import HTTPException, Response

from app.crypto import SecretBox
from app.db import Database
from app.models import EventType, Platform
from app.notifiers.base import (
    NotificationEvent, event_rows, format_duration, format_local_time, message_lines, valid_http_url,
)
from app.notifiers.dingtalk import DingtalkNotifier
from app.notifiers.dispatcher import NotificationDispatcher, store_config
from app.notifiers.feishu import FeishuNotifier
from app.notifiers.kook import KookNotifier, _card_body, _kmarkdown
from app.notifiers.safe_image import download_image, trusted_cover_url
from app.notifiers.smtp import SmtpNotifier
from app.notifiers.telegram import TELEGRAM_PHOTO_TIMEOUT, TelegramNotifier
from app.notifiers.wecom import WecomNotifier
from app.notifiers.wecom_app import WecomAppNotifier


KOOK_CARD_THEMES = {"primary", "secondary", "success", "danger", "warning", "info", "none"}
KOOK_BUTTON_THEMES = {"primary", "secondary", "success", "danger", "warning", "info"}


def assert_kook_card_request(body):
    assert set(body) == {"type", "target_id", "content"}
    assert type(body["type"]) is int and body["type"] == 10
    assert isinstance(body["target_id"], str) and body["target_id"].isdigit()
    assert isinstance(body["content"], str)
    cards = json.loads(body["content"])
    assert isinstance(cards, list) and 1 <= len(cards) <= 5
    total_modules = 0
    for card in cards:
        assert isinstance(card, dict) and set(card) == {"type", "theme", "size", "modules"}
        assert card["type"] == "card"
        assert card["theme"] in KOOK_CARD_THEMES
        assert card["size"] in {"lg", "sm"}
        modules = card["modules"]
        assert isinstance(modules, list) and modules
        total_modules += len(modules)
        for module in modules:
            assert isinstance(module, dict)
            module_type = module.get("type")
            if module_type == "header":
                assert set(module) == {"type", "text"}
                text = module["text"]
                assert isinstance(text, dict) and set(text) == {"type", "content"}
                assert text["type"] == "plain-text"
                assert isinstance(text["content"], str) and 0 < len(text["content"]) <= 100
            elif module_type == "section":
                assert set(module) == {"type", "text"}
                text = module["text"]
                assert isinstance(text, dict) and set(text) == {"type", "content"}
                assert text["type"] == "kmarkdown"
                assert isinstance(text["content"], str) and 0 < len(text["content"]) <= 5000
            elif module_type == "container":
                assert set(module) == {"type", "elements"}
                images = module["elements"]
                assert isinstance(images, list) and 1 <= len(images) <= 9
                for image in images:
                    assert isinstance(image, dict) and set(image) == {"type", "src"}
                    assert image["type"] == "image" and valid_http_url(image["src"])
            elif module_type == "action-group":
                assert set(module) == {"type", "elements"}
                buttons = module["elements"]
                assert isinstance(buttons, list) and 1 <= len(buttons) <= 4
                for button in buttons:
                    assert isinstance(button, dict)
                    assert set(button) == {"type", "theme", "value", "click", "text"}
                    assert button["type"] == "button"
                    assert button["theme"] in KOOK_BUTTON_THEMES
                    assert button["click"] == "link"
                    assert isinstance(button["value"], str) and valid_http_url(button["value"])
                    text = button["text"]
                    assert isinstance(text, dict) and set(text) == {"type", "content"}
                    assert text["type"] == "plain-text"
                    assert isinstance(text["content"], str) and 0 < len(text["content"]) <= 2000
            else:
                pytest.fail(f"unexpected KOOK module type: {module_type}")
    assert total_modules <= 50
    return cards


@pytest.fixture
def card_event():
    return NotificationEvent(
        event_type=EventType.ONLINE, platform=Platform.HUYA,
        occurred_at=datetime(2026, 12, 24, 1, 2, 3, tzinfo=UTC),
        streamer_name='主播<script>&"x"', alias="别名",
        room_url="https://www.huya.com/lpl", title='标题<script>&"x"',
        category='分区<script>&', cover_url="https://i0.hdslb.com/cover.jpg",
    )


async def capture_send(notifier, config, event, *, first=None, cover_download=None, monkeypatch=None):
    requests = []

    def handler(request):
        requests.append(request)
        if first and len(requests) == 1:
            return first(request)
        if request.url.path.endswith("/gettoken"):
            return httpx.Response(200, json={"errcode": 0, "access_token": "token", "expires_in": 7200})
        if request.url.path.endswith("/asset/create"):
            return httpx.Response(200, json={"code": 0, "data": {"url": "https://asset.example/cover"}})
        return httpx.Response(200, json={"errcode": 0, "code": 0, "ok": True})

    if monkeypatch is not None and cover_download is not None:
        monkeypatch.setattr("app.notifiers.telegram.download_image", cover_download)
        monkeypatch.setattr("app.notifiers.kook.download_image", cover_download)
        monkeypatch.setattr("app.notifiers.smtp.download_image", cover_download)
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        await notifier.send(client, config, event)
    return requests


async def test_kook_card_uploads_cover_and_can_downgrade_to_kmarkdown(card_event, monkeypatch):
    async def cover(url):
        return b"cover-bytes", "image/jpeg"

    requests = await capture_send(
        KookNotifier(),
        {"bot_token": "mock-kook-token", "channel_id": "123456", "message_style": "card"},
        card_event, cover_download=cover, monkeypatch=monkeypatch,
    )
    assert [request.url.path for request in requests] == ["/api/v3/asset/create", "/api/v3/message/create"]
    cards = assert_kook_card_request(json.loads(requests[1].content))
    assert len(cards) == 1
    card = cards[0]
    assert card["type"] == "card" and card["theme"] == "success"
    assert [module["type"] for module in card["modules"]] == [
        "header", "section", "container", "action-group",
    ]
    container = card["modules"][2]["elements"][0]
    assert container["src"] == "https://asset.example/cover"
    button = card["modules"][3]["elements"][0]
    assert button["value"] == card_event.room_url and button["click"] == "link"
    assert card["modules"][0]["text"]["content"] == "主播开播"
    assert "主播" in card["modules"][1]["text"]["content"]
    assert "\\<" in card["modules"][1]["text"]["content"]

    seen = []

    def handler(request):
        seen.append(json.loads(request.content))
        return httpx.Response(400, json={"code": 40000, "message": "card rejected"}) if len(seen) == 1 else httpx.Response(200, json={"code": 0})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        await KookNotifier().send(
            client, {"bot_token": "mock-kook-token", "channel_id": "123456", "message_style": "card"},
            card_event.model_copy(update={"cover_url": None}),
        )
    assert [body["type"] for body in seen] == [10, 9]
    assert seen[1]["content"] == "\n".join([
        "主播开播", "别名", "虎牙", card_event.title, card_event.category, card_event.room_url,
    ])


async def test_kook_test_card_never_requests_asset(monkeypatch, card_event):
    def fail_download(url):
        pytest.fail("test card must not download a cover")

    monkeypatch.setattr("app.notifiers.kook.download_image", fail_download)
    requests = await capture_send(
        KookNotifier(),
        {"bot_token": "mock-kook-token", "channel_id": "123456"},
        card_event.model_copy(update={"event_type": EventType.TEST, "cover_url": None}),
    )
    assert [request.url.path for request in requests] == ["/api/v3/message/create"]
    cards = assert_kook_card_request(json.loads(requests[0].content))
    card = cards[0]
    assert card["theme"] == "primary"
    assert [module["type"] for module in card["modules"]] == ["header", "section", "action-group"]


@pytest.mark.parametrize("event_type", [
    EventType.ONLINE, EventType.OFFLINE, EventType.TITLE_CHANGED, EventType.MONITOR_ALERT, EventType.TEST,
])
@pytest.mark.parametrize("has_room", [True, False])
@pytest.mark.parametrize("has_cover", [True, False])
async def test_kook_card_schema_all_events_and_options(
    event_type, has_room, has_cover, card_event, monkeypatch,
):
    async def cover(url):
        return b"cover-bytes", "image/jpeg"

    event = card_event.model_copy(update={
        "event_type": event_type,
        "room_url": card_event.room_url if has_room else None,
        "cover_url": "https://i0.hdslb.com/cover.jpg" if has_cover else None,
        "title": '标题 *加粗* _斜体_ [链接](https://evil.invalid) <script> `代码` \\ (met)all(met)\n换行 ' * 4,
    })
    requests = await capture_send(
        KookNotifier(),
        {"bot_token": "kook-test-token", "channel_id": "123456", "message_style": "card"},
        event, cover_download=cover, monkeypatch=monkeypatch,
    )
    body = json.loads(requests[-1].content)
    cards = assert_kook_card_request(body)
    assert len(cards) == 1
    card = cards[0]
    assert card["theme"] == {
        EventType.ONLINE: "success",
        EventType.OFFLINE: "secondary",
        EventType.TITLE_CHANGED: "info",
        EventType.MONITOR_ALERT: "danger",
        EventType.TEST: "primary",
    }[event_type]
    has_card_cover = has_cover and event_type != EventType.TEST
    expected_types = ["header", "section"]
    if has_card_cover:
        expected_types.append("container")
    if has_room:
        expected_types.append("action-group")
    assert [module["type"] for module in card["modules"]] == expected_types
    if has_card_cover:
        assert requests[0].url.path == "/api/v3/asset/create"
        container = next(module for module in card["modules"] if module["type"] == "container")
        assert container["elements"][0]["src"] == "https://asset.example/cover"
    else:
        assert all(request.url.path != "/api/v3/asset/create" for request in requests)
    section_content = card["modules"][1]["text"]["content"]
    assert "**主播**" in section_content and len(section_content) <= 5000
    assert "<script>" not in section_content and "\\<script\\>" in section_content
    assert "[链接](https://evil.invalid)" not in section_content
    assert "\\[链接\\]\\(https://evil.invalid\\)" in section_content and "\\(met\\)" in section_content
    if has_room:
        button = card["modules"][-1]["elements"][0]
        assert button["value"] == event.room_url and button["click"] == "link"


async def test_kook_card_omits_invalid_cover_asset_and_uses_direct_cover_when_download_fails(card_event, monkeypatch):
    cards = _card_body(card_event, cover_asset="not-a-valid-url")
    assert [module["type"] for module in cards[0]["modules"]] == ["header", "section", "action-group"]

    async def failed_cover(url):
        return None

    requests = await capture_send(
        KookNotifier(),
        {"bot_token": "kook-test-token", "channel_id": "123456", "message_style": "card"},
        card_event, cover_download=failed_cover, monkeypatch=monkeypatch,
    )
    assert [request.url.path for request in requests] == ["/api/v3/message/create"]
    card = assert_kook_card_request(json.loads(requests[0].content))[0]
    assert [module["type"] for module in card["modules"]] == ["header", "section", "container", "action-group"]
    assert card["modules"][2]["elements"][0]["src"] == card_event.cover_url


@pytest.mark.parametrize("stage", ["download", "asset"])
async def test_kook_card_uses_direct_cover_url_when_backend_cover_unavailable(stage, card_event, monkeypatch):
    if stage == "download":
        async def download(url):
            return None
    else:
        async def download(url):
            return b"cover-bytes", "image/jpeg"

    monkeypatch.setattr("app.notifiers.kook.download_image", download)
    requests = []

    def handler(request):
        requests.append(request)
        if request.url.path.endswith("/asset/create"):
            return httpx.Response(503, json={"code": 50000, "message": "asset unavailable"})
        return httpx.Response(200, json={"code": 0})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        await KookNotifier().send(
            client, {"bot_token": "{{SECRET_5m2n9wqk}}", "channel_id": "123456"}, card_event,
        )
    expected_paths = ["/api/v3/message/create"] if stage == "download" else [
        "/api/v3/asset/create", "/api/v3/message/create",
    ]
    assert [request.url.path for request in requests] == expected_paths
    card = assert_kook_card_request(json.loads(requests[-1].content))[0]
    container = next(module for module in card["modules"] if module["type"] == "container")
    assert container["elements"][0]["src"] == card_event.cover_url


@pytest.mark.parametrize(("status", "payload"), [
    (400, {"code": 40000, "message": "invalid image"}),
    (200, {"code": 40000, "message": "invalid image"}),
])
async def test_kook_rejected_direct_cover_card_retries_without_image(status, payload, card_event, monkeypatch):
    async def failed_cover(url):
        return None

    monkeypatch.setattr("app.notifiers.kook.download_image", failed_cover)
    payloads = []

    def handler(request):
        body = json.loads(request.content)
        payloads.append(body)
        if len(payloads) == 1:
            return httpx.Response(status, json=payload)
        return httpx.Response(200, json={"code": 0})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        await KookNotifier().send(
            client, {"bot_token": "{{SECRET_5m2n9wqk}}", "channel_id": "123456"}, card_event,
        )
    assert [body["type"] for body in payloads] == [10, 10]
    first_card = assert_kook_card_request(payloads[0])[0]
    second_card = assert_kook_card_request(payloads[1])[0]
    assert any(
        module["type"] == "container" and module["elements"][0]["src"] == card_event.cover_url
        for module in first_card["modules"]
    )
    assert all(module["type"] != "container" for module in second_card["modules"])


async def test_kook_downgrades_to_kmarkdown_after_no_image_card_rejected(card_event, monkeypatch):
    async def failed_cover(url):
        return None

    monkeypatch.setattr("app.notifiers.kook.download_image", failed_cover)
    payloads = []

    def handler(request):
        payloads.append(json.loads(request.content))
        if len(payloads) <= 2:
            return httpx.Response(400, json={"code": 40000, "message": "card rejected"})
        return httpx.Response(200, json={"code": 0})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        await KookNotifier().send(
            client, {"bot_token": "{{SECRET_5m2n9wqk}}", "channel_id": "123456"}, card_event,
        )
    assert [body["type"] for body in payloads] == [10, 10, 9]
    assert any(
        module["type"] == "container"
        for module in json.loads(payloads[0]["content"])[0]["modules"]
    )
    assert all(
        module["type"] != "container"
        for module in json.loads(payloads[1]["content"])[0]["modules"]
    )
    assert payloads[2]["content"] == "\n".join(message_lines(card_event))


async def test_kook_never_fetches_or_embeds_untrusted_cover(card_event, monkeypatch):
    def fail_download(url):
        pytest.fail("untrusted cover must not be downloaded")

    monkeypatch.setattr("app.notifiers.kook.download_image", fail_download)
    requests = await capture_send(
        KookNotifier(),
        {"bot_token": "{{SECRET_5m2n9wqk}}", "channel_id": "123456"},
        card_event.model_copy(update={"cover_url": "https://evil.example.invalid/cover.jpg"}),
    )
    assert [request.url.path for request in requests] == ["/api/v3/message/create"]
    card = assert_kook_card_request(json.loads(requests[0].content))[0]
    assert all(module["type"] != "container" for module in card["modules"])


def test_kook_kmarkdown_preserves_underscore_and_escapes_markup(card_event):
    assert _kmarkdown("BLG_nephh") == "BLG_nephh"
    assert _kmarkdown(r"\*literal\*") == r"\\\*literal\\\*"
    assert _kmarkdown(r"\a\\b") == r"\\a\\\\b"

    event = card_event.model_copy(update={
        "alias": "BLG_nephh",
        "title": r"a_b *bold* ~~del~~ `code` [link](https://evil.invalid) \ raw \\ end",
        "duration_seconds": 5400,
    })
    content = _card_body(event)[0]["modules"][1]["text"]["content"]
    assert "BLG_nephh" in content and r"BLG\_nephh" not in content
    assert "a_b" in content
    assert r"\*bold\*" in content
    assert r"\~\~del\~\~" in content
    assert r"\`code\`" in content
    assert r"\[link\]\(https://evil.invalid\)" in content
    assert r"\\ raw \\\\ end" in content
    assert "5400 秒" not in content
    assert "1 小时 30 分" in content


@pytest.mark.parametrize("has_room", [True, False])
async def test_dingtalk_card_action_or_markdown(has_room, card_event):
    event = card_event if has_room else card_event.model_copy(update={
        "event_type": EventType.MONITOR_ALERT, "room_url": None, "error_message": "异常<script>",
    })
    requests = await capture_send(DingtalkNotifier(), {"webhook_url": "https://example.invalid/hook", "secret": "secret"}, event)
    payload = json.loads(requests[0].content)
    if has_room:
        assert payload["msgtype"] == "actionCard"
        assert payload["actionCard"]["singleURL"] == event.room_url
        assert payload["actionCard"]["singleTitle"] == "进入直播间"
        assert "![封面](https://i0.hdslb.com/cover.jpg)" in payload["actionCard"]["text"]
    else:
        assert payload["msgtype"] == "markdown"
        assert "actionCard" not in payload
    signature = hmac.digest(b"secret", f"{requests[0].url.params['timestamp']}\nsecret".encode(), "sha256")
    assert requests[0].url.params["sign"] == base64.b64encode(signature).decode()


@pytest.mark.parametrize(("include_cover", "cover_result", "expected_method"), [
    (True, (b"image", "image/jpeg"), "sendPhoto"),
    (True, None, "sendMessage"),
    (False, None, "sendMessage"),
])
async def test_telegram_html_photo_fallback_and_text_mode(include_cover, cover_result, expected_method, card_event, monkeypatch):
    async def download(url):
        return cover_result

    config = {
        "bot_token": "1:token", "chat_id": "123", "api_base_url": "https://api.telegram.org",
        "include_cover": include_cover,
    }
    requests = await capture_send(TelegramNotifier(), config, card_event, cover_download=download, monkeypatch=monkeypatch)
    request = requests[-1]
    assert request.url.path.endswith(f"/{expected_method}")
    content_type = request.headers.get("content-type", "")
    body = request.content.decode("utf-8", errors="ignore")
    if expected_method == "sendPhoto":
        assert TELEGRAM_PHOTO_TIMEOUT == 25.0
        assert request.extensions["timeout"]["read"] == TELEGRAM_PHOTO_TIMEOUT
        assert content_type.startswith("multipart/form-data")
        assert "parse_mode" in body and "HTML" in body and "进入直播间" in body
        assert "reply_markup" in body
    else:
        payload = json.loads(request.content)
        assert payload["parse_mode"] == "HTML"
        assert "&lt;script&gt;&amp;" in payload["text"] and "<script>" not in payload["text"]
        assert payload["reply_markup"]["inline_keyboard"][0][0]["url"] == card_event.room_url

    text_requests = await capture_send(
        TelegramNotifier(), {**config, "message_style": "text"}, card_event,
        cover_download=download, monkeypatch=monkeypatch,
    )
    text_payload = json.loads(text_requests[0].content)
    assert text_payload["text"] == "\n".join([
        "主播开播", "别名", "虎牙", card_event.title, card_event.category, card_event.room_url,
    ])
    assert "parse_mode" not in text_payload and "reply_markup" not in text_payload


async def test_telegram_photo_timeout_falls_back_to_text(card_event, monkeypatch):
    async def cover(url):
        return b"image", "image/jpeg"

    monkeypatch.setattr("app.notifiers.telegram.download_image", cover)
    seen = []

    def handler(request):
        method = request.url.path.rsplit("/", 1)[-1]
        seen.append((method, request.content, request.extensions["timeout"]["read"]))
        if method == "sendPhoto":
            raise httpx.ReadTimeout("upload timed out", request=request)
        return httpx.Response(200, json={"ok": True})

    config = {
        "bot_token": "1:token", "chat_id": "123", "api_base_url": "https://api.telegram.org",
        "include_cover": True,
    }
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        await TelegramNotifier().send(client, config, card_event)
    assert [method for method, _, _ in seen] == ["sendPhoto", "sendMessage"]
    assert seen[0][2] == TELEGRAM_PHOTO_TIMEOUT
    payload = json.loads(seen[1][1])
    assert payload["parse_mode"] == "HTML" and card_event.alias in payload["text"]
    assert payload["reply_markup"]["inline_keyboard"][0][0]["url"] == card_event.room_url


@pytest.mark.parametrize(("has_room", "has_cover", "expected"), [
    (True, True, "news"), (True, False, "textcard"), (False, False, "text"),
])
async def test_wecom_app_card_variants(has_room, has_cover, expected, card_event):
    event = card_event
    if not has_room:
        event = event.model_copy(update={"event_type": EventType.TEST, "room_url": None, "cover_url": None})
    elif not has_cover:
        event = event.model_copy(update={"cover_url": None})
    requests = await capture_send(
        WecomAppNotifier(),
        {"corp_id": "ww-corp", "agent_id": 1, "secret": "secret", "user_id": "alice"},
        event,
    )
    payload = json.loads(requests[-1].content)
    assert payload["msgtype"] == expected
    if expected == "news":
        assert payload["news"]["articles"][0]["picurl"] == card_event.cover_url
    elif expected == "textcard":
        assert payload["textcard"]["url"] == event.room_url
        assert "&quot;" in payload["textcard"]["description"]
    else:
        assert "&quot;" not in payload["text"]["content"]

    text_requests = await capture_send(
        WecomAppNotifier(),
        {"corp_id": "ww-corp", "agent_id": 1, "secret": "secret", "user_id": "alice", "message_style": "text"},
        event,
    )
    assert json.loads(text_requests[-1].content)["msgtype"] == "text"


@pytest.mark.parametrize("event_type", [EventType.ONLINE, EventType.MONITOR_ALERT, EventType.TEST])
async def test_wecom_card_news_or_markdown(event_type, card_event):
    event = card_event.model_copy(update={"event_type": event_type})
    if event_type != EventType.ONLINE:
        event = event.model_copy(update={"room_url": None, "cover_url": None})
    requests = await capture_send(WecomNotifier(), {"webhook_url": "https://example.invalid/hook"}, event)
    payload = json.loads(requests[0].content)
    if event_type == EventType.ONLINE:
        assert payload["msgtype"] == "news"
        assert payload["news"]["articles"][0]["picurl"] == card_event.cover_url
        assert len(payload["news"]["articles"][0]["title"].encode()) <= 128
        assert len(payload["news"]["articles"][0]["description"].encode()) <= 512
    else:
        assert payload["msgtype"] == "markdown"
        assert "url" not in payload["markdown"]


async def test_feishu_card_theme_button_and_signature(card_event):
    requests = await capture_send(FeishuNotifier(), {"webhook_url": "https://example.invalid/hook", "secret": "secret"}, card_event)
    payload = json.loads(requests[0].content)
    assert payload["msg_type"] == "interactive"
    assert payload["card"]["config"] == {"wide_screen_mode": True}
    assert payload["card"]["header"]["template"] == "green"
    action = next(element for element in payload["card"]["elements"] if element["tag"] == "action")
    assert action["actions"][0]["url"] == card_event.room_url
    expected = hmac.digest(
        f"{payload['timestamp']}\nsecret".encode(), b"", hashlib.sha256,
    )
    assert payload["sign"] == base64.b64encode(expected).decode()


def _smtp_message(monkeypatch, event, config):
    smtp = MagicMock()
    smtp.return_value.__enter__.return_value.send_message.return_value = {}
    monkeypatch.setattr("app.notifiers.smtp.smtplib.SMTP", smtp)
    return smtp.return_value.__enter__.return_value.send_message.call_args.args[0]


async def test_smtp_card_related_cover_and_text_fallback(card_event, monkeypatch):
    async def cover(url):
        return b"image-bytes", "image/png"

    monkeypatch.setattr("app.notifiers.smtp.download_image", cover)
    smtp = MagicMock()
    smtp.return_value.__enter__.return_value.send_message.return_value = {}
    monkeypatch.setattr("app.notifiers.smtp.smtplib.SMTP", smtp)
    await SmtpNotifier().send(None, {
        "host": "mail.example", "from_address": "from@example.com", "recipients": "to@example.com",
    }, card_event)
    message = smtp.return_value.__enter__.return_value.send_message.call_args.args[0]
    types = [part.get_content_type() for part in message.walk()]
    assert "multipart/related" in types and "multipart/alternative" in types
    html = message.get_body(("html",)).get_content()
    assert "cid:stream-cover" in html and "进入直播间" in html
    assert "&lt;script&gt;&amp;" in html and "<script>" not in html
    assert message.get_body(("related",)) is not None

    async def fail_cover(url):
        return None

    monkeypatch.setattr("app.notifiers.smtp.download_image", fail_cover)
    await SmtpNotifier().send(None, {
        "host": "mail.example", "from_address": "from@example.com", "recipients": "to@example.com",
    }, card_event)
    message = smtp.return_value.__enter__.return_value.send_message.call_args.args[0]
    assert message.get_content_type() == "multipart/alternative"
    assert "cid:stream-cover" not in message.get_body(("html",)).get_content()

    await SmtpNotifier().send(None, {
        "host": "mail.example", "from_address": "from@example.com", "recipients": "to@example.com",
        "message_style": "text",
    }, card_event)
    message = smtp.return_value.__enter__.return_value.send_message.call_args.args[0]
    assert message.get_content_type() == "text/plain"
    assert message.get_body(("html",)) is None


async def test_cover_policy_rejects_untrusted_and_private_urls_without_fetch(monkeypatch):
    assert trusted_cover_url("http://127.0.0.1/secret.png") is None
    assert trusted_cover_url("https://evil.example.invalid/cover.png") is None
    assert trusted_cover_url("https://i0.hdslb.com/cover.jpg") == "https://i0.hdslb.com/cover.jpg"

    def fail(*args, **kwargs):
        pytest.fail("untrusted cover must not be fetched")

    monkeypatch.setattr("app.notifiers.safe_image.fetch_image", fail)
    assert await download_image("https://127.0.0.1/secret.png") is None
    assert await download_image("https://evil.example.invalid/cover.png") is None

    async def broken(url, host, referer):
        raise RuntimeError("private failure")

    monkeypatch.setattr("app.notifiers.safe_image.fetch_image", broken)
    assert await download_image("https://i0.hdslb.com/cover.jpg") is None


@pytest.mark.parametrize("first_error", [
    HTTPException(504, "获取图片超时"),
    TimeoutError("timed out"),
])
async def test_download_image_retries_after_transient_failure(first_error, monkeypatch):
    attempts, sleeps = [], []

    async def fetch(url, host, referer):
        attempts.append((url, host, referer))
        if len(attempts) == 1:
            raise first_error
        return Response(content=b"cover", media_type="image/jpeg")

    monkeypatch.setattr("app.notifiers.safe_image.fetch_image", fetch)
    result = await download_image("https://i0.hdslb.com/cover.jpg", sleep_fn=sleeps.append)
    assert result == (b"cover", "image/jpeg")
    assert attempts == [
        ("https://i0.hdslb.com/cover.jpg", "i0.hdslb.com", "https://live.bilibili.com/"),
        ("https://i0.hdslb.com/cover.jpg", "i0.hdslb.com", "https://live.bilibili.com/"),
    ]
    assert sleeps == [0.4]


async def test_download_image_uses_full_backoff_and_gives_up(monkeypatch):
    attempts, sleeps = [], []

    async def fetch(url, host, referer):
        attempts.append(url)
        raise HTTPException(502, "账号上游异常")

    monkeypatch.setattr("app.notifiers.safe_image.fetch_image", fetch)
    assert await download_image("https://i0.hdslb.com/cover.jpg", sleep_fn=sleeps.append) is None
    assert len(attempts) == 3 and sleeps == [0.4, 1.0]


@pytest.mark.parametrize("failure", [
    HTTPException(403, "图片域名解析为受限地址"),
    ValueError("non-image content"),
])
async def test_download_image_does_not_retry_permanent_failure(failure, monkeypatch):
    attempts, sleeps = [], []

    async def fetch(url, host, referer):
        attempts.append(url)
        if isinstance(failure, ValueError):
            return Response(content=b"<html>", media_type="text/html")
        raise failure

    monkeypatch.setattr("app.notifiers.safe_image.fetch_image", fetch)
    assert await download_image("https://i0.hdslb.com/cover.jpg", sleep_fn=sleeps.append) is None
    assert len(attempts) == 1 and sleeps == []


async def test_dispatch_downloads_cover_once_for_multiple_channels(tmp_path, card_event, monkeypatch):
    db, box = Database(tmp_path / "test.db"), SecretBox(tmp_path)
    await db.init()

    async def add_channel(kind, config):
        await db.execute(
            "INSERT INTO notification_channels(name,type,enabled,events,config) VALUES(?,?,?,?,?)",
            (kind, kind, 1, json.dumps([EventType.ONLINE]), json.dumps(store_config(box, config))),
        )

    await add_channel("kook", {"bot_token": "{{SECRET_5m2n9wqk}}", "channel_id": "123456"})
    await add_channel("telegram", {"bot_token": "1:token", "chat_id": "123", "include_cover": True})
    await add_channel("smtp", {
        "host": "mail.example.invalid", "from_address": "from@example.invalid",
        "recipients": "to@example.invalid", "security": "none",
    })
    fetched = []

    async def fetch(url, host, referer):
        fetched.append((url, host, referer))
        await asyncio.sleep(0)
        return Response(content=b"cover-bytes", media_type="image/jpeg")

    monkeypatch.setattr("app.notifiers.safe_image.fetch_image", fetch)
    smtp = MagicMock()
    smtp.return_value.__enter__.return_value.send_message.return_value = {}
    monkeypatch.setattr("app.notifiers.smtp.smtplib.SMTP", smtp)
    paths = []

    def handler(request):
        paths.append(request.url.path)
        if request.url.path.endswith("/asset/create"):
            return httpx.Response(200, json={"code": 0, "data": {"url": "https://asset.example/cover.jpg"}})
        if request.url.path.endswith("/message/create"):
            return httpx.Response(200, json={"code": 0})
        if request.url.path.endswith("/bot1:token/sendPhoto"):
            return httpx.Response(200, json={"ok": True})
        pytest.fail(f"unexpected request: {request.url}")

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        results = await NotificationDispatcher(db, box, client).dispatch(card_event)
    assert len(results) == 3 and all(result.success for result in results)
    assert fetched == [("https://i0.hdslb.com/cover.jpg", "i0.hdslb.com", "https://live.bilibili.com/")]
    assert paths.count("/api/v3/asset/create") == 1
    assert paths.count("/api/v3/message/create") == 1
    assert paths.count("/bot1:token/sendPhoto") == 1
    assert smtp.return_value.__enter__.return_value.send_message.call_count == 1

    fetched.clear()
    assert await download_image("https://i0.hdslb.com/cover.jpg", sleep_fn=lambda delay: None) == (
        b"cover-bytes", "image/jpeg",
    )
    assert len(fetched) == 1


@pytest.mark.parametrize(("seconds", "expected"), [
    (-5, "0 秒"), (0, "0 秒"), (45, "45 秒"), (60, "1 分"), (125, "2 分 5 秒"),
    (3599, "59 分 59 秒"), (3600, "1 小时"), (3665, "1 小时 1 分 5 秒"),
    (5400, "1 小时 30 分"), (90061, "25 小时 1 分 1 秒"),
])
def test_format_duration(seconds, expected):
    assert format_duration(seconds) == expected


def test_format_local_time_uses_local_timezone():
    local_zone = datetime(2026, 12, 24, 13, 11, 51).astimezone().tzinfo
    local_value = datetime(2026, 12, 24, 13, 11, 51, tzinfo=local_zone)
    assert format_local_time(local_value.astimezone(UTC)) == "2026-12-24 13:11:51"
    assert format_local_time(datetime(2026, 12, 24, 13, 11, 51)) == "2026-12-24 13:11:51"
    utc_value = datetime(2026, 12, 24, 5, 11, 51, tzinfo=UTC)
    formatted = format_local_time(utc_value)
    assert formatted == utc_value.astimezone().strftime("%Y-%m-%d %H:%M:%S")
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}", formatted)
    assert "T" not in formatted and "+" not in formatted


def test_event_rows_and_kook_card_use_local_time_and_friendly_duration(card_event):
    event = card_event.model_copy(update={"duration_seconds": 5400})
    rows = dict(event_rows(event))
    assert rows["时间"] == format_local_time(event.occurred_at)
    assert rows["直播时长"] == "1 小时 30 分"
    lines = message_lines(event)
    assert "直播时长 1 小时 30 分" in lines
    assert all("5400 秒" not in line for line in lines)
    content = _card_body(event)[0]["modules"][1]["text"]["content"]
    assert rows["时间"] in content
    assert "1 小时 30 分" in content
    assert "5400 秒" not in content and "T05:11:51" not in content and "+00:00" not in content
