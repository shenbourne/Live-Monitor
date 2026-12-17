import json

import httpx
import pytest

from app.config import AppConfig
from app.main import create_app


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
