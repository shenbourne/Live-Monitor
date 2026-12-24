import asyncio
import socket
from time import time
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
from fastapi import HTTPException

from app.auth import SESSION_AGE
from app.routers import image_proxy
from test_api import app, client


async def test_bearer_session_and_readonly_compatibility(client):
    assert (await client.get("/api/v1/settings")).status_code == 200
    assert (await client.put("/api/v1/settings", json={"access_password": "first"})).status_code == 200
    response = await client.post("/api/v1/auth/login", json={"password": "first"})
    assert response.json()["authenticated"] and response.json()["expires_in"] == SESSION_AGE
    session = {"Authorization": "Bearer " + response.json()["token"]}
    client.cookies.clear()
    assert (await client.get("/api/v1/auth/me", headers=session)).json()["authenticated"]
    assert (await client.get("/api/v1/settings", headers=session)).status_code == 200
    assert (await client.put("/api/v1/settings", headers=session, json={"poll_interval": 17})).status_code == 200
    token = (await client.post("/api/v1/settings/api-token/rotate", headers=session)).json()["token"]
    readonly = {"Authorization": "Bearer " + token}
    assert (await client.get("/api/v1/streamers", headers=readonly)).status_code == 200
    assert (await client.get("/api/v1/status/summary", headers=readonly)).status_code == 200
    assert (await client.get("/api/v1/settings", headers=readonly)).status_code == 403
    assert (await client.put("/api/v1/settings", headers=readonly, json={"poll_interval": 20})).status_code == 403
    assert (await client.put("/api/v1/settings", headers=session, json={"access_password": "second"})).status_code == 200
    assert (await client.get("/api/v1/settings", headers=session)).status_code == 401
    assert not (await client.get("/api/v1/auth/me", headers=session)).json().get("authenticated", False)


async def test_cross_origin_extension_json_login_and_csrf_protection(client):
    assert (await client.put("/api/v1/settings", json={"access_password": "ext-pass"})).status_code == 200
    ext_headers = {
        "Origin": "chrome-extension://abcdefghijklmnopabcdefghijklmnop",
        "Sec-Fetch-Site": "cross-site",
    }
    # Cross-origin JSON password login is allowed and returns a Bearer session token on valid password
    assert (await client.post("/api/v1/auth/login", headers=ext_headers, json={"password": "wrong"})).status_code == 401
    login = await client.post("/api/v1/auth/login", headers=ext_headers, json={"password": "ext-pass"})
    assert login.status_code == 200 and login.json()["authenticated"] and login.json()["token"]

    # Non-JSON cross-origin login (e.g. HTML form / no-cors text/plain) is still blocked by CSRF check
    form_headers = {**ext_headers, "Content-Type": "text/plain"}
    assert (await client.post("/api/v1/auth/login", headers=form_headers, content='{"password":"ext-pass"}')).status_code == 403

    # Cross-origin mutations without Bearer token remain blocked by CSRF check
    assert (await client.put("/api/v1/settings", headers=ext_headers, json={"poll_interval": 30})).status_code == 403

    # Cross-origin mutations with valid Bearer session token succeed
    bearer_headers = {**ext_headers, "Authorization": "Bearer " + login.json()["token"]}
    assert (await client.get("/api/v1/settings", headers=bearer_headers)).status_code == 200
    assert (await client.put("/api/v1/settings", headers=bearer_headers, json={"poll_interval": 30})).status_code == 200


async def test_streamer_optional_proxy_urls(app, client):
    response = await client.post("/api/v1/streamers", json={"platform": "huya", "room_id": "test"})
    identifier = response.json()["id"]
    await app.state.db.execute(
        "UPDATE streamers SET cover_url=?, avatar_url=? WHERE id=?",
        ("https://pic.msstatic.com/cover.jpg", "https://untrusted.example/img", identifier),
    )
    default = (await client.get("/api/v1/streamers")).json()[0]
    assert "cover_proxy_url" not in default and "avatar_proxy_url" not in default
    proxied = (await client.get("/api/v1/streamers?proxy_images=1")).json()[0]
    assert {key: value for key, value in proxied.items() if not key.endswith("_proxy_url")} == default
    assert proxied["avatar_proxy_url"] is None
    params = parse_qs(urlsplit(proxied["cover_proxy_url"]).query)
    assert params["sig"][0] == image_proxy.image_signature(app.state.secret_box, params["url"][0], params["exp"][0])


class ImageStream(httpx.AsyncByteStream):
    def __init__(self, chunk, count=1):
        self.chunk = chunk
        self.count = count
        self.closed = False
        self.read = 0

    async def __aiter__(self):
        for _ in range(self.count):
            self.read += 1
            yield self.chunk

    async def aclose(self):
        self.closed = True


@pytest.fixture
def upstream(monkeypatch):
    captured = []
    response = [httpx.Response(200, headers={"Content-Type": "image/png"}, stream=ImageStream(b"image"))]
    async_client = httpx.AsyncClient

    async def resolve(host):
        return "8.8.8.8"

    def handler(request):
        captured.append(request)
        return response[0]

    def mock_client(**kwargs):
        return async_client(transport=httpx.MockTransport(handler), **kwargs)

    monkeypatch.setattr(image_proxy, "resolve_public_address", resolve)
    monkeypatch.setattr(image_proxy, "AsyncClient", mock_client)
    return response, captured


async def test_proxy_works_without_headers_and_rejects_bad_signatures(app, client, upstream):
    await client.put("/api/v1/settings", json={"access_password": "password"})
    url = "https://a.hdslb.com/a.png"
    path = image_proxy.signed_image_url(app.state.secret_box, url)
    response = await client.get(path)
    assert response.status_code == 200 and response.content == b"image"
    headers = upstream[1][0].headers
    assert headers["referer"] == "https://live.bilibili.com/"
    assert headers["user-agent"] == image_proxy.BROWSER_USER_AGENT
    assert headers["accept"] == image_proxy.IMAGE_ACCEPT
    assert headers["accept-language"] == image_proxy.IMAGE_ACCEPT_LANGUAGE
    assert headers["accept-encoding"] == "identity"
    assert upstream[1][0].headers["host"] == "a.hdslb.com"
    assert upstream[1][0].url.host == "8.8.8.8"
    assert upstream[1][0].extensions["sni_hostname"] == "a.hdslb.com"
    assert (await client.get("/api/v1/proxy/image")).status_code == 403
    assert (await client.get(path + "x")).status_code == 403
    expired = int(time()) - 1
    signature = image_proxy.image_signature(app.state.secret_box, url, expired)
    assert (await client.get("/api/v1/proxy/image", params={"url": url, "exp": expired, "sig": signature})).status_code == 403


@pytest.mark.parametrize(("url", "referer"), [
    ("https://i0.hdslb.com/a.png", "https://live.bilibili.com/"),
    ("https://pic.msstatic.com/a.jpg", "https://www.huya.com/"),
    ("https://img.douyucdn.cn/a.jpg", "https://www.douyu.com/"),
    ("https://p3.douyinpic.com/a.jpg", "https://live.douyin.com/"),
    ("https://p3.byteimg.com/a.jpg", "https://live.douyin.com/"),
])
def test_image_target_referers_for_whitelisted_cdns(url, referer):
    host, actual = image_proxy.image_target(url)
    assert host == urlsplit(url).hostname and actual == referer


@pytest.mark.parametrize("url", [
    "http://a.hdslb.com/a", "https://a.hdslb.com:443/a", "https://user:pass@a.hdslb.com/a",
    "https://evilhdslb.com/a", "https://a.hdslb.com.evil.com/a", "https://hdslb.com/a",
    "https://a.hdslb.com\\@127.0.0.1/a",
])
async def test_proxy_rejects_invalid_targets(app, client, url):
    expiry = int(time()) + 60
    sig = image_proxy.image_signature(app.state.secret_box, url, expiry)
    assert (await client.get("/api/v1/proxy/image", params={"url": url, "exp": expiry, "sig": sig})).status_code in (400, 403)


@pytest.mark.parametrize(("response", "status"), [
    (httpx.Response(302, headers={"Location": "http://127.0.0.1"}), 403),
    (httpx.Response(302, headers={"Location": "https://outside.example/image.jpg"}), 403),
    (httpx.Response(200, headers={"Content-Type": "text/html"}, content=b"<html>"), 415),
    (httpx.Response(200, headers={"Content-Type": "image/png", "Content-Length": str(5 * 1024 * 1024 + 1)}), 413),
])
async def test_proxy_rejects_bad_upstream(app, client, upstream, response, status):
    upstream[0][0] = response
    path = image_proxy.signed_image_url(app.state.secret_box, "https://a.byteimg.com/a")
    assert (await client.get(path)).status_code == status
    assert len(upstream[1]) == 1


async def test_proxy_stops_stream_without_content_length(app, client, upstream):
    stream = ImageStream(b"x" * 65536, 100)
    upstream[0][0] = httpx.Response(200, headers={"Content-Type": "image/png"}, stream=stream)
    path = image_proxy.signed_image_url(app.state.secret_box, "https://a.byteimg.com/a")
    assert (await client.get(path)).status_code == 413
    assert stream.closed and stream.read == 81


@pytest.mark.parametrize("address", ["127.0.0.1", "169.254.1.2", "192.168.1.2", "240.0.0.1", "::ffff:127.0.0.1"])
async def test_dns_private_address_rejected(monkeypatch, address):
    async def lookup(*args, **kwargs):
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (item, 443)) for item in ("8.8.8.8", address)]

    monkeypatch.setattr(asyncio.get_running_loop(), "getaddrinfo", lookup)
    with pytest.raises(HTTPException) as error:
        await image_proxy.resolve_public_address("a.hdslb.com")
    assert error.value.status_code == 403
