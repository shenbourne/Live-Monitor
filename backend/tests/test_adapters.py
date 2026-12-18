import asyncio
import json
from datetime import UTC, datetime
from zoneinfo import ZoneInfoNotFoundError

import httpx
import pytest

from app.adapters import base
from app.adapters.base import PlatformRuntimeConfig
from app.adapters.douyin import extract_room_info
from app.adapters.registry import AdapterRegistry
from app.models import FetchOutcome, Platform


def douyin_page(info):
    flight_text = '1:{"roomInfo":{}}\n2:' + json.dumps({"roomInfo": info}, ensure_ascii=False)
    chunk_boundary = flight_text.index('"roomInfo"', flight_text.index("\n")) + 5
    chunks = (flight_text[:chunk_boundary], flight_text[chunk_boundary:])
    scripts = "".join(f"<script>self.__pace_f.push({json.dumps([1, chunk])})</script>" for chunk in chunks)
    return f"<!doctype html><html><head><title>抖音直播</title></head><body>登录{scripts}</body></html>"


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
        if request.url.host == "live.douyin.com":
            return httpx.Response(200, text=douyin_page({
                "room": {"status": 4}, "anchor": {"nickname": "抖音主播"},
            }))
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
        return httpx.Response(200, text=douyin_page({"room": {"status": 2 if live else 4}}))

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result = await AdapterRegistry().get(platform).fetch_status({"room_id": "123"}, PlatformRuntimeConfig(), client)
    if mode in ("live", "offline"):
        assert (result.outcome, result.is_live) == (FetchOutcome.OK, mode == "live")
    else:
        assert (result.outcome, result.is_live) == (mode, None)


async def test_fetch_status_cancels_fetch_at_configured_timeout():
    cancelled = asyncio.Event()

    async def handler(request):
        try:
            await asyncio.Future()
        finally:
            cancelled.set()

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        adapter = AdapterRegistry(client).get(Platform.HUYA)
        result = await asyncio.wait_for(
            adapter.fetch_status({"room_id": "123"}, PlatformRuntimeConfig(request_timeout=1)),
            timeout=3,
        )
    assert cancelled.is_set()
    assert (result.outcome, result.is_live) == (FetchOutcome.NETWORK_ERROR, None)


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
    (302, "", FetchOutcome.AUTH_REQUIRED), (401, "", FetchOutcome.AUTH_REQUIRED),
    (403, "", FetchOutcome.AUTH_REQUIRED), (429, "", FetchOutcome.RATE_LIMITED),
    (412, "", FetchOutcome.RATE_LIMITED), (200, "", FetchOutcome.AUTH_REQUIRED),
    (200, "<html>安全验证 captcha</html>", FetchOutcome.AUTH_REQUIRED),
])
async def test_douyin_auth_and_rate(code, body, outcome):
    secret = "sessionid=fixture-only"

    def handler(request):
        assert str(request.url) == "https://live.douyin.com/123"
        assert request.headers["Referer"] == "https://live.douyin.com/"
        assert request.headers["Cookie"] == secret
        assert request.headers["User-Agent"] == "Test browser"
        return httpx.Response(
            code, text=body + (secret if body else ""),
            headers={"location": "https://example.invalid/verify"} if code == 302 else {},
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler), follow_redirects=True) as client:
        result = await AdapterRegistry().get(Platform.DOUYIN).fetch_status(
            {"room_id": "123"}, PlatformRuntimeConfig(secret, "Test browser"), client,
        )
    assert result.outcome == outcome and result.is_live is None
    assert secret not in result.model_dump_json()


@pytest.mark.parametrize("status", [2, 4])
async def test_douyin_fetch_ssr_fields(status):
    def handler(request):
        assert str(request.url) == "https://live.douyin.com/Qant53"
        return httpx.Response(200, text=douyin_page({
            "room": {
                "status": str(status), "title": '直播 "标题" {括号}', "user_count_str": "0",
                "create_time": 1767225600, "stats": {"user_count": 38},
                "cover": {"url_list": ["https://example.com/cover.jpg"]},
            },
            "anchor": {"nickname": "Qsem", "avatar_thumb": {"url_list": ["//example.com/avatar.jpg"]}},
            "partition_road_map": {
                "partition": {"title": "游戏"}, "sub_partition": {"title": "竞技"} if status == 2 else {},
            },
        }))

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result = await AdapterRegistry().get(Platform.DOUYIN).fetch_status(
            {"room_id": "Qant53"}, PlatformRuntimeConfig(), client,
        )
    assert result.outcome == FetchOutcome.OK
    assert result.is_live is (status == 2)
    assert result.room_url == "https://live.douyin.com/Qant53"
    assert (result.streamer_name, result.title) == ("Qsem", '直播 "标题" {括号}')
    assert result.category == ("竞技" if status == 2 else "游戏")
    assert result.cover_url == "https://example.com/cover.jpg"
    assert result.avatar_url == "https://example.com/avatar.jpg"
    assert result.live_started_at == datetime.fromtimestamp(1767225600, UTC)
    assert result.viewer_count == 0


@pytest.mark.parametrize(("status_fields", "outcome"), [
    ({"liveStatus": 2}, FetchOutcome.OK),
    ({"liveStatus": 1}, FetchOutcome.PARSE_ERROR),
    ({}, FetchOutcome.PARSE_ERROR),
])
async def test_douyin_missing_room_status(status_fields, outcome):
    info = {"room": {"owner": {"nickname": "Qsem"}}, "anchor": {"id_str": "1"}, **status_fields}
    async with httpx.AsyncClient(
        transport=httpx.MockTransport(lambda request: httpx.Response(200, text=douyin_page(info))),
    ) as client:
        result = await AdapterRegistry().get(Platform.DOUYIN).fetch(
            "Qant53", PlatformRuntimeConfig(), client,
        )
    assert result.outcome == outcome
    assert result.is_live is (True if outcome == FetchOutcome.OK else None)
    if outcome == FetchOutcome.OK:
        assert result.streamer_name == "Qsem"


def test_douyin_extract_unescaped_room_info():
    info = {"anchor": {"nickname": 'Qsem "主播" {昵称}'}}
    html = '<script>{"roomInfo":[]} {"roomInfo":{}}</script>'
    html += f'<script>{{"roomInfo": {json.dumps(info)}}}</script>'
    assert extract_room_info(html) == info


async def test_douyin_nonexistent_room_is_not_found():
    account = "not_exist_user_999999xyz"

    def handler(request):
        assert str(request.url) == f"https://live.douyin.com/{account}"
        return httpx.Response(200, text=douyin_page({"web_rid": account}))

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result = await AdapterRegistry().get(Platform.DOUYIN).fetch(
            account, PlatformRuntimeConfig(), client,
        )
    assert result.outcome == FetchOutcome.NOT_FOUND and result.is_live is None


async def test_douyin_webcast_json_fallback():
    paths = []

    def handler(request):
        paths.append(request.url.path)
        if request.url.path == "/":
            return httpx.Response(404)
        if request.url.path == "/Qant53":
            return httpx.Response(200, text="<html></html>")
        assert request.url.params["web_rid"] == "Qant53"
        return httpx.Response(200, json={"status_code": 0, "data": {"data": [{
            "status": 4, "owner": {"nickname": "Qsem"}, "category_name": "游戏", "stats": {"user_count": "5"},
        }]}})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result = await AdapterRegistry().get(Platform.DOUYIN).fetch(
            "Qant53", PlatformRuntimeConfig(), client,
        )
    assert paths == ["/", "/Qant53", "/webcast/room/web/enter/"]
    assert (result.outcome, result.is_live, result.streamer_name) == (FetchOutcome.OK, False, "Qsem")
    assert (result.category, result.viewer_count) == ("游戏", 5)


async def test_douyin_visitor_session_rolls_and_resets_on_config_change():
    cookies = []
    paths = []

    def handler(request):
        paths.append(request.url.path)
        cookies.append(request.headers.get("Cookie"))
        if request.url.path == "/":
            assert request.headers["User-Agent"] == "Example browser"
            visitor = "first" if paths.count("/") == 1 else "fresh"
            return httpx.Response(200, headers={"Set-Cookie": f"ttwid={visitor}; Domain=.douyin.com; Path=/; Secure"})
        return httpx.Response(200, text=douyin_page({"room": {"status": 2}}), headers=[
            ("Set-Cookie", "ttwid=rolled; Domain=.douyin.com; Path=/; Secure"),
            ("Set-Cookie", "preference=fixture; Path=/; Secure"),
        ])

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        adapter = AdapterRegistry(client).get(Platform.DOUYIN)
        anonymous = PlatformRuntimeConfig(user_agent="Example browser")
        configured = PlatformRuntimeConfig(cookie="sessionid=fixture; ttwid=provided")
        for config in (anonymous, anonymous, configured, configured, anonymous):
            assert (await adapter.fetch_status({"room_id": "123"}, config)).outcome == FetchOutcome.OK

    assert paths == ["/", "/123", "/123", "/123", "/123", "/", "/123"]
    assert cookies == [
        None, "ttwid=first", "ttwid=rolled; preference=fixture", "sessionid=fixture; ttwid=provided",
        "sessionid=fixture; ttwid=rolled; preference=fixture", None, "ttwid=fresh",
    ]


@pytest.mark.parametrize("bootstrap_failure", ["unmocked", "timeout", "unavailable"])
async def test_douyin_bootstrap_failure_keeps_room_request(bootstrap_failure):
    async def handler(request):
        if request.url.path == "/":
            if bootstrap_failure == "unmocked":
                raise AssertionError("no route mocked")
            if bootstrap_failure == "timeout":
                await asyncio.Future()
            return httpx.Response(503)
        assert "Cookie" not in request.headers
        return httpx.Response(200, text=douyin_page({"room": {"status": 4}}))

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result = await AdapterRegistry(client).get(Platform.DOUYIN).fetch_status(
            {"room_id": "123"}, PlatformRuntimeConfig(request_timeout=1),
        )

    assert (result.outcome, result.is_live) == (FetchOutcome.OK, False)


@pytest.mark.parametrize("challenge_path", ["/", "/123"])
@pytest.mark.parametrize("html", ["<title>抖音直播 - 安全验证</title>", "<html>验证码 captcha</html>"])
async def test_douyin_visitor_session_stops_at_verification(challenge_path, html):
    paths = []

    def handler(request):
        paths.append(request.url.path)
        headers = {"Set-Cookie": "ttwid=fixture; Path=/"}
        if request.url.path == challenge_path:
            return httpx.Response(200, headers=headers, text=html)
        assert request.url.path == "/"
        return httpx.Response(200, headers=headers, text="<title>抖音直播</title>")

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result = await AdapterRegistry(client).get(Platform.DOUYIN).fetch_status(
            {"room_id": "123"}, PlatformRuntimeConfig(),
        )

    assert result.outcome == FetchOutcome.AUTH_REQUIRED
    assert paths == (["/"] if challenge_path == "/" else ["/", "/123"])


async def test_bilibili_resolve_uid_and_not_streaming():
    def handler(request):
        assert request.url.path == "/live_user/v1/Master/info"
        assert request.url.params["uid"] == "2"
        assert request.headers["Cookie"] == "example=fixture"
        return httpx.Response(200, json={"code": 0, "data": {"info": {"uname": "碧诗"}, "room_id": 1024}})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        target = await AdapterRegistry().resolve("2", None, client, PlatformRuntimeConfig("example=fixture"), input_mode="uid")
        assert target.platform == Platform.BILIBILI
        assert target.room_id == "1024"
        assert target.nickname == "碧诗"


@pytest.mark.parametrize("master_data", [{"room_id": 0}, {}])
async def test_bilibili_uid_no_live_raises(master_data):
    def handler(request):
        if "Master/info" in str(request.url):
            return httpx.Response(200, json={"code": 0, "data": master_data})
        if "get_status_info_by_uids" in str(request.url):
            return httpx.Response(200, json={"code": 0, "data": {"2": {"room_id": 0}}})
        raise AssertionError(request.url)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(ValueError, match="尚未开通直播间"):
            await AdapterRegistry().resolve("2", None, client, PlatformRuntimeConfig(), input_mode="uid")


async def test_bilibili_uid_non_digits_rejects():
    async with httpx.AsyncClient(transport=httpx.MockTransport(lambda request: pytest.fail("no request should be issued"))) as client:
        with pytest.raises(ValueError):
            await AdapterRegistry().resolve("abc", None, client, PlatformRuntimeConfig(), input_mode="uid")


async def test_bilibili_space_url_auto_resolves():
    def handler(request):
        if "Master/info" in str(request.url):
            return httpx.Response(429)
        assert request.url.path == "/room/v1/Room/get_status_info_by_uids"
        assert request.url.params["uids[]"] == "2"
        return httpx.Response(200, json={"code": 0, "data": {"2": {"room_id": 1024, "uname": "碧诗"}}})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        target = await AdapterRegistry().resolve("https://space.bilibili.com/2", None, client, PlatformRuntimeConfig())
        assert target.platform == Platform.BILIBILI
        assert target.room_id == "1024"
        assert target.nickname == "碧诗"


async def test_douyin_id_non_cookie_control():
    def handler(request):
        assert "cookie" not in request.headers
        return httpx.Response(200)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(ValueError, match="抖音风控限制"):
            await AdapterRegistry().resolve("cctvnews", None, client, PlatformRuntimeConfig(), input_mode="douyin_id")


async def test_douyin_id_exact_unique_id_match():
    def handler(request):
        assert request.headers["Cookie"] == "example=fixture"
        assert request.headers["User-Agent"] == "Test browser"
        if request.url.host == "live.douyin.com":
            assert request.url.path == "/CctvNews"
            return httpx.Response(200, text=douyin_page({}))
        assert request.url.host == "www.douyin.com"
        if request.url.path == "/aweme/v1/web/discover/search/":
            assert request.url.params["keyword"] == "CctvNews"
            assert request.url.params["search_channel"] == "aweme_user_search"
            return httpx.Response(200, json={"status_code": 0, "user_list": [
                {"user_info": {"unique_id": "cctvnews_other", "web_rid": "99999"}},
                {"user_info": {"unique_id": "cctvnews", "nickname": "CCTV新闻", "sec_uid": "MS4wLjABAAAA"}},
            ]})
        assert request.url.path == "/aweme/v1/web/user/profile/other/"
        assert request.url.params["sec_user_id"] == "MS4wLjABAAAA"
        return httpx.Response(200, json={"user": {"room_data": '{"owner":{"web_rid":"880012345"}}'}})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        config = PlatformRuntimeConfig("example=fixture", "Test browser")
        target = await AdapterRegistry().resolve("  @CctvNews  ", None, client, config, input_mode="douyin_id")
        assert target.platform == Platform.DOUYIN
        assert target.room_id == "880012345"
        assert target.nickname == "CCTV新闻"


async def test_douyin_id_pure_digits_not_room():
    def handler(request):
        if request.url.host == "live.douyin.com":
            assert request.url.path == "/123456789"
            return httpx.Response(200, text=douyin_page({}))
        assert request.url.path == "/aweme/v1/web/discover/search/"
        assert request.url.params["keyword"] == "123456789"
        return httpx.Response(200, json={"status_code": 0, "user_list": [
            {"user_info": {"unique_id": "123456789", "nickname": "Pure Number", "web_rid": "77000001"}},
        ]})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        target = await AdapterRegistry().resolve("123456789", None, client, PlatformRuntimeConfig("sessionid=SECRET", "Test browser"), input_mode="douyin_id")
        assert target.platform == Platform.DOUYIN
        assert target.room_id == "77000001"


async def test_douyin_id_no_exact_match_not_found():
    def handler(request):
        if request.url.host == "live.douyin.com":
            return httpx.Response(200, text=douyin_page({}))
        assert request.url.path == "/aweme/v1/web/discover/search/"
        return httpx.Response(200, json={"status_code": 0, "data": {"user_list": [
            {"user_info": {"unique_id": "cctvnewsx", "nickname": "Not Exact", "sec_uid": "MS4wLjABAAAA"}},
        ]}})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(ValueError, match="未找到对应抖音号"):
            await AdapterRegistry().resolve("cctvnews", None, client, PlatformRuntimeConfig("sessionid=SECRET", "Test browser"), input_mode="douyin_id")


async def test_douyin_id_control_leaks_no_cookie():
    secret = "sessionid=fixture-only"

    def handler(request):
        assert request.headers["Cookie"] == secret
        assert str(request.url) == "https://live.douyin.com/cctvnews"
        return httpx.Response(200, text=f"<html>验证码 {secret}</html>")

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        config = PlatformRuntimeConfig(secret, "Test browser")
        with pytest.raises(ValueError, match="抖音风控限制") as exc_info:
            await AdapterRegistry().resolve("cctvnews", None, client, config, input_mode="douyin_id")
        assert secret not in str(exc_info.value)


@pytest.mark.parametrize(("raw", "mode", "account"), [
    ("  @Qant53  ", "douyin_id", "Qant53"), ("Qant53", "auto", "Qant53"),
    ("@abc_user.001", "auto", "abc_user.001"), ("@12345", "auto", "12345"),
])
async def test_douyin_account_resolves_from_ssr(raw, mode, account):
    def handler(request):
        assert str(request.url) == f"https://live.douyin.com/{account}"
        assert request.headers["Cookie"] == "sessionid=fixture-only"
        assert request.headers["Referer"] == "https://live.douyin.com/"
        return httpx.Response(200, text=douyin_page({"web_rid": account, "anchor": {"nickname": "Qsem"}}))

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        config = PlatformRuntimeConfig("sessionid=fixture-only")
        target = await AdapterRegistry().resolve(raw, Platform.DOUYIN, client, config, input_mode=mode)
        assert target.platform == Platform.DOUYIN
        assert (target.room_id, target.room_url, target.nickname) == (
            account, f"https://live.douyin.com/{account}", "Qsem",
        )


@pytest.mark.parametrize("different_user", [False, True])
async def test_douyin_profile_url_uses_exact_sec_uid(different_user):
    def handler(request):
        assert request.url.path == "/aweme/v1/web/user/profile/other/"
        assert request.url.params["sec_user_id"] == "MS4wLjABAAAA"
        return httpx.Response(200, json={"user": {
            "sec_uid": "unrelated" if different_user else "MS4wLjABAAAA",
            "web_rid": "880012345", "nickname": "主播",
        }})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        registry = AdapterRegistry()
        url = "https://www.douyin.com/user/MS4wLjABAAAA"
        if different_user:
            with pytest.raises(ValueError, match="未提供可用直播间号"):
                await registry.resolve(url, client=client, input_mode="douyin_id")
        else:
            target = await registry.resolve(url, client=client, input_mode="douyin_id")
            assert target.room_id == "880012345" and target.nickname == "主播"


@pytest.mark.parametrize(("raw", "expected_room"), [
    ("https://live.douyin.com/880012345", "880012345"),
    ("https://live.douyin.com/Qant53/?x=1", "Qant53"),
    ("v.douyin.com/abc", "Qant53"),
])
async def test_douyin_url_and_short_link_regression(raw, expected_room):
    def handler(request):
        if request.url.host == "v.douyin.com":
            assert "cookie" not in request.headers
            return httpx.Response(302, headers={"location": "https://live.douyin.com/Qant53"})
        assert str(request.url) == f"https://live.douyin.com/{expected_room}"
        return httpx.Response(200, text=douyin_page({"anchor": {"nickname": "主播"}}))

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        target = await AdapterRegistry().resolve(
            raw, client=client, config=PlatformRuntimeConfig("sessionid=fixture-only"), input_mode="douyin_id",
        )
        assert target.platform == Platform.DOUYIN
        assert (target.room_id, target.nickname) == (expected_room, "主播")


@pytest.mark.parametrize("mode", ["auto", "room_id"])
async def test_douyin_numeric_room_id(mode):
    def handler(request):
        assert request.url.path == "/880012345"
        return httpx.Response(404)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        target = await AdapterRegistry().resolve("880012345", Platform.DOUYIN, client, input_mode=mode)
    assert target.room_id == "880012345"


@pytest.mark.parametrize(("raw", "platform", "room_id"), [
    ("123", Platform.BILIBILI, "123"),
    ("live.bilibili.com/123", Platform.BILIBILI, "123"),
    ("9999", Platform.DOUYU, "9999"),
    ("www.douyu.com/9999", Platform.DOUYU, "9999"),
    ("www.douyu.com/topic/xyz?rid=9999", Platform.DOUYU, "9999"),
    ("660000", Platform.HUYA, "660000"),
    ("lpl", Platform.HUYA, "lpl"),
    ("www.huya.com/lpl", Platform.HUYA, "lpl"),
    ("Qant53", Platform.DOUYIN, "Qant53"),
])
async def test_explicit_room_id_mode(raw, platform, room_id):
    async with httpx.AsyncClient(transport=httpx.MockTransport(lambda request: httpx.Response(404))) as client:
        target = await AdapterRegistry().resolve(raw, platform, client, input_mode="room_id")
    assert (target.platform, target.room_id) == (platform, room_id)
