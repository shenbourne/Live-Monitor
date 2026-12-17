import re
from urllib.parse import urljoin

import httpx

from ..models import FetchOutcome, Platform
from .base import FetchResult, PlatformAdapter, as_int, failure, first_image, split_target, started_at


class DouyinAdapter(PlatformAdapter):
    platform = Platform.DOUYIN
    host = "live.douyin.com"
    short_host = "v.douyin.com"

    def can_handle(self, raw_input):
        try:
            return split_target(raw_input.strip()).hostname in {self.host, self.short_host}
        except ValueError:
            return False

    async def parse_target(self, raw_input, client):
        if re.fullmatch(self.room_pattern, raw_input):
            return await super().parse_target(raw_input, client)
        parts = split_target(raw_input)
        for _ in range(5):
            if parts.hostname != self.short_host:
                return await super().parse_target(parts.geturl(), client)
            if not re.fullmatch(r"/[a-zA-Z0-9_-]{1,64}/?", parts.path):
                raise ValueError("抖音短链接格式无效")
            try:
                response = await client.get(f"https://{self.short_host}{parts.path}", follow_redirects=False)
            except httpx.RequestError:
                raise ValueError("抖音短链接暂时无法访问，请输入房号") from None
            location = response.headers.get("location")
            if not response.is_redirect or not location:
                break
            parts = split_target(urljoin(response.request.url.__str__(), location))
            if parts.hostname == self.host:
                return await super().parse_target(parts.geturl(), client)
            if parts.hostname != self.short_host:
                raise ValueError("抖音短链接未指向有效直播间")
        raise ValueError("无法解析抖音短链接，请输入房号")

    async def fetch(self, room_id, config, client):
        room_url = self.room_url(room_id)
        response = await client.get(
            f"https://{self.host}/webcast/room/web/enter/",
            params={"aid": "6383", "app_name": "douyin_web", "device_platform": "web", "web_rid": room_id,
                    "enter_from": "web_live", "live_id": "1", "browser_language": "zh-CN"},
            headers=config.headers(room_url), follow_redirects=False,
        )
        if response.is_redirect:
            return failure(FetchOutcome.AUTH_REQUIRED)
        error = self.check_response(response)
        if error:
            return error
        try:
            payload = response.json()
        except ValueError:
            if not response.text.strip() or re.search(
                r"captcha|login|登录|验证码|安全验证|verify", response.text, re.IGNORECASE
            ):
                return failure(FetchOutcome.AUTH_REQUIRED)
            return failure(FetchOutcome.PARSE_ERROR)
        data = payload.get("data") or {}
        rooms = data.get("data") or []
        code = as_int(payload.get("status_code"))
        if code in {429, 412}:
            return failure(FetchOutcome.RATE_LIMITED)
        if code == 404:
            return failure(FetchOutcome.NOT_FOUND)
        if code not in {None, 0} or not rooms:
            return failure(FetchOutcome.AUTH_REQUIRED)
        room = rooms[0]
        status = as_int(room.get("status"))
        if status not in {2, 4}:
            return failure(FetchOutcome.PARSE_ERROR)
        owner = room.get("owner") or data.get("user") or {}
        stats = room.get("stats") or {}
        return FetchResult(
            outcome=FetchOutcome.OK, is_live=status == 2, room_url=room_url,
            streamer_name=owner.get("nickname"), title=room.get("title"), category=room.get("category_name"),
            cover_url=first_image(room.get("cover")), avatar_url=first_image(owner.get("avatar_thumb")),
            live_started_at=started_at(room.get("create_time")), viewer_count=as_int(stats.get("user_count")),
        )
