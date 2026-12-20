import json
from unittest.mock import AsyncMock

import httpx
import pytest

from app.adapters.base import FetchResult
from app.config import AppConfig
from app.db import Database, set_setting
from app.main import create_app
from app.models import FetchOutcome


@pytest.fixture
def app(tmp_path):
    return create_app(AppConfig(data_dir=tmp_path, env_access_password=None, env_secret_key=None), start_scheduler=False)


@pytest.fixture
async def client(app):
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://localhost") as client:
            yield client


STREAMER = {"platform": "huya", "room_id": "lpl", "alias": "联赛", "enabled": False}
CHANNEL = {"type": "webhook", "name": "Local", "config": {"webhook_url": "https://example.invalid/private-token"}}


async def test_public_health_and_env_password(tmp_path):
    app = create_app(AppConfig(data_dir=tmp_path, env_access_password="envpass"), start_scheduler=False)
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://localhost") as client:
            assert (await client.get("/healthz")).status_code == 200
            assert (await client.get("/api/v1/auth/me")).json()["password_managed_by_env"]
            assert (await client.post("/api/v1/auth/login", json={"password": "ui-pass"})).status_code == 401
            response = await client.post("/api/v1/auth/login", json={"password": "envpass"})
            assert response.status_code == 200 and "httponly" in response.headers["set-cookie"].lower()
            assert (await client.put("/api/v1/settings", json={"access_password": "ui-pass"})).status_code == 409


async def test_ui_password_session_and_read_only_token(client):
    assert (await client.put("/api/v1/settings", json={"access_password": "testpass"})).status_code == 200
    assert (await client.get("/api/v1/streamers")).status_code == 401
    assert (await client.post("/api/v1/auth/login", json={"password": "testpass"})).status_code == 200
    token = (await client.post("/api/v1/settings/api-token/rotate")).json()["token"]
    authorization = {"Authorization": f"Bearer {token}"}
    for route in ("/status/summary", "/streamers"):
        assert (await client.get(f"/api/v1{route}", headers=authorization)).status_code == 200
    for method, route, body in (("POST", "/streamers", STREAMER), ("GET", "/settings", None),
                                ("GET", "/config/export", None), ("POST", "/auth/logout", None)):
        assert (await client.request(method, f"/api/v1{route}", headers=authorization, json=body)).status_code == 403
    assert (await client.delete("/api/v1/settings/api-token")).status_code == 200
    assert (await client.get("/api/v1/streamers", headers=authorization)).status_code == 401


async def test_streamer_and_channel_crud_and_rejected_urls(app, client):
    async def fail_if_requested(*args, **kwargs):
        pytest.fail("invalid URL must not issue a network request")

    app.state.client.get = fail_if_requested
    for value in ("http://127.0.0.1:8080/admin", "https://example.invalid/live", "file:///etc/passwd", ""):
        assert (await client.post("/api/v1/streamers/resolve", json={"raw_input": value})).status_code == 400
        assert (await client.post("/api/v1/streamers", json={"platform": "huya", "room_url": value})).status_code == 400
    channel = (await client.post("/api/v1/channels", json=CHANNEL)).json()
    assert channel["config"]["webhook_url"] != CHANNEL["config"]["webhook_url"]
    response = await client.post("/api/v1/streamers", json={**STREAMER, "channel_ids": [channel["id"]]})
    assert response.status_code == 201
    streamer = response.json()
    assert streamer["room_url"] == "https://www.huya.com/lpl"
    assert streamer["channel_ids"] == [channel["id"]]
    assert (await client.put(f"/api/v1/streamers/{streamer['id']}", json={"alias": "别名"})).json()["alias"] == "别名"
    assert (await client.delete(f"/api/v1/streamers/{streamer['id']}")).status_code == 204
    assert (await client.delete(f"/api/v1/channels/{channel['id']}")).status_code == 204


@pytest.mark.parametrize(("kind", "config", "secret_field"), [
    ("webhook", {"webhook_url": "https://example.invalid/private-token"}, "webhook_url"),
    ("feishu", {"webhook_url": "https://example.invalid/hook", "secret": "feishu-signing-secret"}, "secret"),
    ("telegram", {"bot_token": "1:mock-secret-token", "chat_id": "123"}, "bot_token"),
    ("smtp", {"host": "example.invalid", "from_address": "sender@example.invalid",
              "recipients": "to@example.invalid", "password": "secret-smtp-password"}, "password"),
])
async def test_secret_mask_and_preserve(app, client, kind, config, secret_field):
    response = await client.post("/api/v1/channels", json={"name": kind, "type": kind, "config": config})
    assert response.status_code == 201
    channel = response.json()
    identifier = channel["id"]
    sql = "SELECT config FROM notification_channels WHERE id=?"
    stored = (await app.state.db.fetchone(sql, (identifier,)))["config"]
    assert config[secret_field] not in response.text and config[secret_field] not in stored
    for sentinel in ("", None, channel["config"][secret_field]):
        response = await client.put(f"/api/v1/channels/{identifier}", json={"config": {secret_field: sentinel}})
        assert response.status_code == 200
        assert (await app.state.db.fetchone(sql, (identifier,)))["config"] == stored


async def test_cookie_mask_encryption_and_preservation(app, client):
    cookie = "sessionid=mock-cookie-value"
    response = await client.put("/api/v1/settings", json={"platforms": {"douyin": {"cookie": cookie}}})
    sql = "SELECT cookie FROM platform_settings WHERE platform='douyin'"
    stored = (await app.state.db.fetchone(sql))["cookie"]
    assert app.state.secret_box.decrypt(stored) == cookie and cookie not in response.text
    masked = response.json()["platforms"]["douyin"]["cookie"]
    for sentinel in (None, "", masked):
        response = await client.put("/api/v1/settings", json={"platforms": {"douyin": {"cookie": sentinel}}})
        assert response.status_code == 200 and (await app.state.db.fetchone(sql))["cookie"] == stored


async def test_cookie_only_patch_and_clear_preserve_other_settings(app, client):
    endpoint = "/api/v1/settings"
    original = await client.put(endpoint, json={
        "poll_interval": 90, "request_timeout": 11, "online_confirmations": 3, "offline_confirmations": 4,
        "startup_silent_first_poll": False, "notify_on_initial_live": True, "notify_title_changed": True,
        "platforms": {
            "douyin": {"max_backoff": 120, "user_agent": "Fixture browser"},
            "bilibili": {"cookie": "session=other-fixture", "max_backoff": 140},
        },
    })
    assert original.status_code == 200
    adapter = app.state.registry.get("douyin")
    configured = await client.put(endpoint, json={"platforms": {"douyin": {"cookie": "session=fixture"}}})
    assert configured.status_code == 200
    assert adapter.cookie_reset.is_set()
    adapter.cookie_reset.clear()
    settings = configured.json()
    assert settings["platforms"]["douyin"]["cookie"].startswith("已配置")
    assert "session=fixture" not in configured.text
    settings["platforms"]["douyin"]["cookie"] = ""
    assert settings == original.json()

    cleared = await client.put(endpoint, json={"platforms": {"douyin": {"clear_cookie": True}}})
    assert cleared.status_code == 200 and cleared.json() == original.json()
    assert (await app.state.engine.platform_config("douyin")).cookie is None
    assert (await app.state.engine.platform_config("bilibili")).cookie == "session=other-fixture"
    assert adapter.cookie_reset.is_set()


async def test_config_json_roundtrip(client):
    channel = (await client.post("/api/v1/channels", json=CHANNEL)).json()
    assert (await client.post("/api/v1/streamers", json={**STREAMER, "channel_ids": [channel["id"]]})).status_code == 201
    redacted = (await client.get("/api/v1/config/export")).json()
    assert CHANNEL["config"]["webhook_url"] not in json.dumps(redacted)
    backup = (await client.get("/api/v1/config/export?include_secrets=true")).json()
    assert CHANNEL["config"]["webhook_url"] in json.dumps(backup)
    await client.delete(f"/api/v1/channels/{channel['id']}")
    response = await client.post("/api/v1/config/import", json=backup)
    assert response.status_code == 200
    assert len((await client.get("/api/v1/channels")).json()) == 1
    restored, = (await client.get("/api/v1/streamers")).json()
    assert restored["channel_ids"] and restored["alias"] == STREAMER["alias"]
    assert (await client.post("/api/v1/config/import", json=redacted)).status_code == 200


async def test_send_test_endpoint_and_logs(app, client, monkeypatch):
    async def send(*args, **kwargs):
        return httpx.Response(204)

    monkeypatch.setattr(app.state.client, "request", send)
    channel = (await client.post("/api/v1/channels", json=CHANNEL)).json()
    assert (await client.post(f"/api/v1/channels/{channel['id']}/test")).json()["success"]
    log, = (await client.get("/api/v1/notification-logs")).json()
    assert (log["status"], log["event_type"], log["attempt"]) == ("success", "test", 1)


async def test_static_spa_and_api_404(tmp_path):
    static = tmp_path / "static"
    static.mkdir()
    (static / "index.html").write_text("<!doctype html><div id='app'></div>", encoding="utf-8")
    app = create_app(AppConfig(data_dir=tmp_path, static_dir=static), start_scheduler=False)
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://localhost") as client:
            assert "id='app'" in (await client.get("/")).text
            assert (await client.get("/history")).status_code == 200
            assert (await client.get("/api/v1/does-not-exist")).status_code == 404


async def test_global_settings_validation_export_import_and_client_timeout(app, client):
    defaults = (await client.get("/api/v1/settings")).json()
    assert (defaults["poll_interval"], defaults["request_timeout"]) == (60, 10)
    assert app.state.client.timeout == httpx.Timeout(10)

    payload = {
        "poll_interval": 7,
        "request_timeout": 13,
        "platforms": {"douyin": {"poll_interval": 8, "max_backoff": 30}},
    }
    response = await client.put("/api/v1/settings", json=payload)
    assert response.status_code == 200
    body = response.json()
    assert (body["poll_interval"], body["request_timeout"]) == (7, 13)
    assert {platform["poll_interval"] for platform in body["platforms"].values()} == {7}
    assert body["platforms"]["douyin"]["max_backoff"] == 30
    assert app.state.client.timeout == httpx.Timeout(13)
    assert (await app.state.engine.platform_config("douyin")).request_timeout == 13

    exported = (await client.get("/api/v1/config/export")).json()
    assert (exported["settings"]["poll_interval"], exported["settings"]["request_timeout"]) == (7, 13)
    for field, value in (("poll_interval", 4), ("poll_interval", 86401), ("request_timeout", 0), ("request_timeout", 121)):
        invalid = {field: value}
        assert (await client.put("/api/v1/settings", json=invalid)).status_code == 422
        assert (await client.post("/api/v1/config/import", json={"settings": invalid})).status_code == 422
    assert app.state.client.timeout == httpx.Timeout(13)

    for interval, timeout in ((5, 1), (86400, 120)):
        response = await client.put("/api/v1/settings", json={"poll_interval": interval, "request_timeout": timeout})
        assert response.status_code == 200
        assert (response.json()["poll_interval"], response.json()["request_timeout"]) == (interval, timeout)
        assert app.state.client.timeout == httpx.Timeout(timeout)

    assert (await client.post("/api/v1/config/import", json=exported)).status_code == 200
    settings = (await client.get("/api/v1/settings")).json()
    assert (settings["poll_interval"], settings["request_timeout"]) == (7, 13)
    assert app.state.client.timeout == httpx.Timeout(13)
    assert (await app.state.engine.platform_config("douyin")).request_timeout == 13


async def test_old_backup_without_global_poll_fields_still_imports(app, client):
    backup = {
        "version": 1,
        "settings": {
            "offline_confirmations": 4,
            "platforms": {"douyin": {"poll_interval": 120, "cookie": "legacy=fixture"}, "huya": {"max_backoff": 45}},
        },
    }
    response = await client.post("/api/v1/config/import", json=backup)
    assert response.status_code == 200
    settings = (await client.get("/api/v1/settings")).json()
    assert (settings["poll_interval"], settings["request_timeout"], settings["offline_confirmations"]) == (60, 10, 4)
    assert settings["platforms"]["huya"]["max_backoff"] == 45
    assert (await app.state.engine.platform_config("douyin")).cookie == "legacy=fixture"
    assert app.state.client.timeout == httpx.Timeout(10)

    assert (await client.put("/api/v1/settings", json={"poll_interval": 15, "request_timeout": 9})).status_code == 200
    assert (await client.post("/api/v1/config/import", json=backup)).status_code == 200
    settings = (await client.get("/api/v1/settings")).json()
    assert (settings["poll_interval"], settings["request_timeout"]) == (15, 9)
    assert app.state.client.timeout == httpx.Timeout(9)


async def test_lifespan_uses_persisted_request_timeout(app, tmp_path):
    db = Database(AppConfig(data_dir=tmp_path).db_path)
    await db.init()
    async with db.transaction() as connection:
        await set_setting(connection, "request_timeout", 31)

    async with app.router.lifespan_context(app):
        assert app.state.client.timeout == httpx.Timeout(31)
        for platform in ("bilibili", "huya", "douyu", "douyin"):
            assert (await app.state.engine.platform_config(platform)).request_timeout == 31


async def test_streamers_return_latest_closed_session(app, client):
    ids = []
    for room_id in ("history", "live_only", "never_live"):
        response = await client.post("/api/v1/streamers", json={**STREAMER, "room_id": room_id})
        assert response.status_code == 201
        ids.append(response.json()["id"])
    latest_end = "2026-12-17T08:00:00+00:00"
    older_end = "2026-12-16T08:00:00+00:00"
    async with app.state.db.transaction() as connection:
        await connection.executemany(
            """INSERT INTO live_sessions (streamer_id,platform,room_id,started_at,ended_at)
               VALUES (?, 'huya', ?, ?, ?)""",
            [
                (ids[0], "history", "2026-12-17T07:00:00+00:00", latest_end),
                (ids[0], "history", "2026-12-16T07:00:00+00:00", older_end),
                (ids[0], "history", "2026-12-17T09:00:00+00:00", None),
                (ids[1], "live_only", "2026-12-17T09:00:00+00:00", None),
            ],
        )
        await connection.execute("UPDATE streamers SET live_status='live' WHERE id IN (?, ?)", ids[:2])

    rows = (await client.get("/api/v1/streamers")).json()
    assert {row["id"]: row["last_ended_at"] for row in rows} == dict(zip(ids, (latest_end, None, None)))
    response = await client.put(f"/api/v1/streamers/{ids[0]}", json={"alias": "Updated"})
    assert response.json()["last_ended_at"] == latest_end


async def test_sessions_support_range_overlap_aliases_and_legacy_pagination(app, client):
    streamers = []
    for platform, room_id in (("huya", "range-a"), ("douyu", "100")):
        streamers.append(
            (await client.post("/api/v1/streamers", json={"platform": platform, "room_id": room_id})).json()
        )
    async with app.state.db.transaction() as connection:
        await connection.executemany(
            """INSERT INTO live_sessions
               (streamer_id, platform, room_id, streamer_name, started_at, ended_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            [
                (streamers[0]["id"], "huya", "range-a", "A", "2026-12-20T00:30:00+00:00", "2026-12-20T01:30:00+00:00"),
                (streamers[0]["id"], "huya", "range-a", "A", "2026-12-19T23:30:00+00:00", "2026-12-20T00:15:00+00:00"),
                (streamers[0]["id"], "huya", "range-a", "A", "2026-12-19T23:00:00+00:00", None),
                (streamers[0]["id"], "huya", "range-a", "A", "2026-12-19T18:00:00+00:00", "2026-12-19T19:00:00+00:00"),
                (streamers[1]["id"], "douyu", "100", "B", "2026-12-20T00:45:00+00:00", "2026-12-20T01:15:00+00:00"),
            ],
        )

    params = {"start_at": "2026-12-20T00:00:00+00:00", "end_at": "2026-12-20T01:00:00+00:00"}
    response = await client.get("/api/v1/sessions", params=params)
    assert response.status_code == 200
    assert {row["room_id"] for row in response.json()} == {"range-a", "100"}
    assert len(response.json()) == 4

    aliases = await client.get(
        "/api/v1/sessions",
        params={"from": "2026-12-20T00:00:00+00:00", "to": "2026-12-20T01:00:00+00:00", "platform": "huya",
                "streamer_id": streamers[0]["id"], "limit": 2000},
    )
    assert aliases.status_code == 200
    assert len(aliases.json()) == 3

    with_timezone = await client.get(
        "/api/v1/sessions",
        params={"start_at": "2026-12-20T08:00:00+08:00", "end_at": "2026-12-20T09:00:00+08:00"},
    )
    assert len(with_timezone.json()) == 4
    assert (await client.get("/api/v1/sessions", params={"limit": 501})).status_code == 422
    legacy = await client.get("/api/v1/sessions")
    assert legacy.status_code == 200 and len(legacy.json()) == 5


async def test_single_streamer_detail_supports_proxy_images(app, client):
    streamer = (await client.post("/api/v1/streamers", json={"platform": "huya", "room_id": "detail"})).json()
    await app.state.db.execute(
        "UPDATE streamers SET cover_url=?, avatar_url=? WHERE id=?",
        ("https://pic.msstatic.com/cover.jpg", "https://untrusted.example/img", streamer["id"]),
    )
    response = await client.get(f"/api/v1/streamers/{streamer['id']}?proxy_images=1")
    assert response.status_code == 200
    assert response.json()["cover_proxy_url"].startswith("/api/v1/proxy/image?")
    assert response.json()["avatar_proxy_url"] is None
    assert (await client.get("/api/v1/streamers/99999")).status_code == 404


async def test_summary_uses_latest_scheduler_or_streamer_check_in_absolute_time(app, client):
    endpoint = "/api/v1/status/summary"
    assert (await client.get(endpoint)).json()["last_poll_at"] is None
    latest_check = "2026-12-17T10:00:00Z"
    for room_id, checked_at in [("123", "2026-12-17T17:00:00+08:00"), ("456", latest_check)]:
        streamer = (await client.post("/api/v1/streamers", json={**STREAMER, "room_id": room_id})).json()
        await app.state.db.execute("UPDATE streamers SET checked_at=? WHERE id=?", (checked_at, streamer["id"]))
    assert (await client.get(endpoint)).json()["last_poll_at"] == latest_check

    scheduler = app.state.scheduler
    scheduler.last_poll_at = "2026-12-17T11:00:00+02:00"
    assert (await client.get(endpoint)).json()["last_poll_at"] == latest_check
    scheduler.last_poll_at = "2026-12-17T08:00:00-03:00"
    assert (await client.get(endpoint)).json()["last_poll_at"] == scheduler.last_poll_at
    del app.state.scheduler
    try:
        assert (await client.get(endpoint)).json()["last_poll_at"] == latest_check
    finally:
        app.state.scheduler = scheduler


async def test_check_all_updates_summary_timestamp_only_when_rooms_checked(app, client, monkeypatch):
    endpoint = "/api/v1/streamers/check-all"
    response = await client.post("/api/v1/streamers", json={**STREAMER, "enabled": True})
    streamer = response.json()
    fetch = AsyncMock(return_value=FetchResult(outcome=FetchOutcome.NETWORK_ERROR))
    monkeypatch.setattr(app.state.registry.get("huya"), "fetch_status", fetch)
    response = await client.post(endpoint)
    assert response.status_code == 200 and len(response.json()) == 1
    assert "checked" not in response.json()[0]
    fetch.assert_awaited_once()
    completed = app.state.scheduler.last_poll_at
    assert completed is not None
    assert (await client.get("/api/v1/status/summary")).json()["last_poll_at"] == completed
    assert (await client.put(f"/api/v1/streamers/{streamer['id']}", json={"enabled": False})).status_code == 200
    assert (await client.post(endpoint)).json() == []
    assert app.state.scheduler.last_poll_at == completed
    fetch.assert_awaited_once()


@pytest.fixture
def resolver_upstreams(app, client, monkeypatch):
    async def get(url, *, headers, params=None, follow_redirects):
        assert not follow_redirects
        path = httpx.URL(url).path
        if path == "/live_user/v1/Master/info":
            room_id = 1024 if params["uid"] == "2" else 0
            return httpx.Response(200, json={"code": 0, "data": {"info": {"uname": "碧诗"}, "room_id": room_id}})
        if path == "/Qant53":
            if "Cookie" not in headers:
                return httpx.Response(403)
            assert headers["Cookie"] == "example=fixture"
            assert headers["Referer"] == "https://live.douyin.com/"
            return httpx.Response(
                200, text='<html><script>{"roomInfo":{"web_rid":"Qant53","room":{"status":4},'
                '"anchor":{"nickname":"Qsem"}}}</script></html>',
            )
        if path in {"/room/v1/Room/get_info", "/user_alt.1"}:
            return httpx.Response(404)
        raise AssertionError(url)

    async def send(request, *, follow_redirects):
        if request.url.path == "/":
            return httpx.Response(404, request=request)
        response = await get(
            request.url, headers=request.headers, params=request.url.params, follow_redirects=follow_redirects,
        )
        response.request = request
        return response

    monkeypatch.setattr(app.state.client, "get", get)
    monkeypatch.setattr(app.state.client, "send", send)


@pytest.mark.parametrize(("path", "success"), [("/resolve", 200), ("", 201)])
async def test_streamer_api_with_input_mode(client, resolver_upstreams, path, success):
    endpoint = f"/api/v1/streamers{path}"
    payload = {"raw_input": "2", "platform": "bilibili", "input_mode": "uid"}
    response = await client.post(endpoint, json=payload)
    assert response.status_code == success
    assert response.json().items() >= {
        "platform": "bilibili", "room_id": "1024", "room_url": "https://live.bilibili.com/1024", "nickname": "碧诗",
    }.items()

    response = await client.post(endpoint, json={**payload, "raw_input": "live.bilibili.com/123", "input_mode": "room_id"})
    assert response.status_code == success and response.json()["room_id"] == "123"

    for raw_input, message in [("3", "尚未开通直播间"), ("abc", "纯数字 B 站用户 UID")]:
        response = await client.post(endpoint, json={**payload, "raw_input": raw_input})
        assert response.status_code == 400 and message in response.json()["detail"]

    payload = {"raw_input": " @Qant53 ", "platform": "douyin", "input_mode": "douyin_id"}
    response = await client.post(endpoint, json=payload)
    assert response.status_code == 400 and "抖音风控限制" in response.json()["detail"]
    response = await client.put("/api/v1/settings", json={"platforms": {"douyin": {"cookie": "example=fixture"}}})
    assert response.status_code == 200
    response = await client.post(endpoint, json=payload)
    assert response.status_code == success
    assert response.json().items() >= {
        "platform": "douyin", "room_id": "Qant53", "room_url": "https://live.douyin.com/Qant53", "nickname": "Qsem",
    }.items()

    response = await client.post(endpoint, json={**payload, "raw_input": "user_alt.1", "input_mode": "room_id"})
    assert response.status_code == success
    assert response.json().items() >= {
        "platform": "douyin", "room_id": "user_alt.1", "room_url": "https://live.douyin.com/user_alt.1",
    }.items()
