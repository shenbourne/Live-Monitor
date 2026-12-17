from datetime import UTC, datetime
from zoneinfo import ZoneInfoNotFoundError

import httpx
import pytest

from app.adapters import base
from app.adapters.base import PlatformRuntimeConfig
from app.adapters.registry import AdapterRegistry
from app.models import FetchOutcome, Platform


@pytest.mark.parametrize(("raw", "hint", "expected"), [
    ("live.bilibili.com/123", None, (Platform.BILIBILI, "123")),
    ("www.huya.com/lpl", None, (Platform.HUYA, "lpl")),
    ("www.huya.com/660000", None, (Platform.HUYA, "660000")),
    ("www.douyu.com/9999", None, (Platform.DOUYU, "9999")),
    ("www.douyu.com/topic/xyz?rid=9999", None, (Platform.DOUYU, "9999")),
    ("live.douyin.com/80017709309", None, (Platform.DOUYIN, "80017709309")),
    ("v.douyin.com/abc/", None, (Platform.DOUYIN, "80017709309")),
    ("123", Platform.BILIBILI, (Platform.BILIBILI, "123")),
])
async def test_resolve(raw, hint, expected):
    def handler(request):
        if request.url.host == "v.douyin.com":
            return httpx.Response(302, headers={"location": "https://live.douyin.com/80017709309"})
        return httpx.Response(404)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        target = await AdapterRegistry().resolve(raw, hint, client, PlatformRuntimeConfig())
    assert (target.platform, target.room_id) == expected


@pytest.mark.parametrize("raw", [
    "", "https://example.com/live", "http://127.0.0.1:8080/admin", "ftp://www.huya.com/lpl",
    "https://live.bilibili.com@127.0.0.1/123", "https://www.huya.com:8080/lpl", "garbage value",
])
async def test_invalid_never_requests(raw):
    async with httpx.AsyncClient(transport=httpx.MockTransport(lambda request: pytest.fail(str(request.url)))) as client:
        with pytest.raises(ValueError):
            await AdapterRegistry().resolve(raw, None, client, PlatformRuntimeConfig())


async def test_short_link_never_follows_untrusted_redirect():
    def handler(request):
        assert request.url.host == "v.douyin.com"
        return httpx.Response(302, headers={"location": "https://example.invalid/123"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler), follow_redirects=True) as client:
        with pytest.raises(ValueError):
            await AdapterRegistry().resolve("v.douyin.com/abc", None, client, PlatformRuntimeConfig())


@pytest.mark.parametrize("platform", list(Platform))
@pytest.mark.parametrize("mode", ["live", "offline", "not_found", "network_error"])
async def test_status(platform, mode):
    def handler(request):
        if mode == "network_error":
            raise httpx.ReadTimeout("dummy")
        if mode == "not_found" or "getAnchor" in request.url.path:
            return httpx.Response(404)
        live = int(mode == "live")
        if platform == Platform.BILIBILI:
            return httpx.Response(200, json={"code": 0, "data": {"live_status": live, "room_id": 123}})
        if platform == Platform.HUYA:
            return httpx.Response(200, text=f'<script>var TT_ROOM_DATA = {{"isOn":{live}}};</script>')
        if platform == Platform.DOUYU:
            return httpx.Response(200, json={"room": {"show_status": 1, "videoLoop": 1 - live}})
        return httpx.Response(200, json={"data": {"data": [{"status": 2 if live else 4}]}})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result = await AdapterRegistry().get(platform).fetch_status({"room_id": "123"}, PlatformRuntimeConfig(), client)
    if mode in ("live", "offline"):
        assert (result.outcome, result.is_live) == (FetchOutcome.OK, mode == "live")
    else:
        assert (result.outcome, result.is_live) == (mode, None)


@pytest.mark.parametrize("has_timezone", [True, False])
async def test_bilibili_live_time_does_not_control_status(has_timezone, monkeypatch):
    if not has_timezone:
        def unavailable_timezone(name):
            raise ZoneInfoNotFoundError(name)

        monkeypatch.setattr(base, "ZoneInfo", unavailable_timezone)

    def handler(request):
        return httpx.Response(200, json={
            "code": 0, "data": {"live_status": 1, "room_id": 123, "live_time": "2026-12-17 20:00:00"},
        })

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result = await AdapterRegistry().get(Platform.BILIBILI).fetch_status(
            {"room_id": "123"}, PlatformRuntimeConfig(), client,
        )
    assert (result.outcome, result.is_live) == (FetchOutcome.OK, True)
    assert result.live_started_at == (datetime(2026, 12, 17, 12, tzinfo=UTC) if has_timezone else None)


@pytest.mark.parametrize(("code", "body", "outcome"), [
    (403, "", FetchOutcome.AUTH_REQUIRED), (429, "", FetchOutcome.RATE_LIMITED),
    (200, "<html>安全验证</html>", FetchOutcome.AUTH_REQUIRED),
    (200, '{"data":{"data":[]}}', FetchOutcome.AUTH_REQUIRED),
])
async def test_douyin_auth_and_rate(code, body, outcome):
    secret = "sessionid=mock-super-secret"

    def handler(request):
        assert request.headers["Cookie"] == secret
        assert request.headers["User-Agent"] == "Test browser"
        return httpx.Response(code, text=body)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result = await AdapterRegistry().get(Platform.DOUYIN).fetch_status(
            {"room_id": "123"}, PlatformRuntimeConfig(secret, "Test browser"), client,
        )
    assert result.outcome == outcome and result.is_live is None
    assert secret not in result.error_message
