import re

import httpx

from ..models import FetchOutcome, Platform
from .base import (
    FetchResult, InputMode, PlatformAdapter, PlatformRuntimeConfig, ResolvedStreamer,
    as_int, failure, first_image, split_target, started_at,
)


class BilibiliAdapter(PlatformAdapter):
    platform = Platform.BILIBILI
    host = "live.bilibili.com"
    space_host = "space.bilibili.com"

    def can_handle(self, raw_input):
        try:
            return split_target(raw_input.strip()).hostname in {self.host, self.space_host}
        except ValueError:
            return False

    async def parse_target(self, raw_input, client, *, input_mode: InputMode = "auto", config=None):
        if input_mode not in {"auto", "room_id", "uid"}:
            raise ValueError("哔哩哔哩支持直播间号或用户 UID")
        if self.can_handle(raw_input):
            parts = split_target(raw_input)
            if parts.hostname == self.host:
                return await super().parse_target(raw_input, client)
            uid = self.extract_room(parts)
        elif input_mode == "uid":
            uid = raw_input
        else:
            return await super().parse_target(raw_input, client, input_mode=input_mode)
        if not re.fullmatch(self.room_pattern, uid) or not uid.strip("0"):
            raise ValueError("请输入有效的纯数字 B 站用户 UID")
        return await self.resolve_uid(str(int(uid)), config or PlatformRuntimeConfig(), client)

    async def resolve_uid(self, uid, config, client):
        headers = config.headers(f"https://{self.space_host}/{uid}")
        api_host = "https://api.live.bilibili.com"
        master = await self.uid_data(client, f"{api_host}/live_user/v1/Master/info", {"uid": uid}, headers)
        room_id = (master or {}).get("room_id")
        info = (master or {}).get("info")
        nickname = info.get("uname") if isinstance(info, dict) else None
        statuses = None
        if room_id is None or (as_int(room_id) and not nickname):
            statuses = await self.uid_data(
                client, f"{api_host}/room/v1/Room/get_status_info_by_uids", {"uids[]": uid}, headers,
            )
            if statuses is not None:
                status = statuses.get(uid) or {}
                if isinstance(status, dict):
                    room_id = status.get("room_id", room_id)
                    nickname = nickname or status.get("uname")
        if room_id is None and master is None and statuses is None:
            raise ValueError("暂时无法查询 B 站用户 UID，请稍后重试或粘贴直播间链接")
        if as_int(room_id) in {0, None}:
            raise ValueError("该 B 站用户尚未开通直播间")
        room_id = self.validated_room(str(room_id))
        return ResolvedStreamer(platform=self.platform, room_id=room_id, room_url=self.room_url(room_id), nickname=nickname)

    @staticmethod
    async def uid_data(client, url, params, headers):
        try:
            response = await client.get(url, params=params, headers=headers, follow_redirects=False)
            if response.is_success:
                payload = response.json()
                if isinstance(payload, dict) and payload.get("code") == 0 and isinstance(payload.get("data"), dict):
                    return payload["data"]
        except (httpx.RequestError, ValueError):
            pass
        return None

    async def fetch(self, room_id, config, client):
        room_url = self.room_url(room_id)
        headers = config.headers(room_url)
        response = await client.get(
            "https://api.live.bilibili.com/room/v1/Room/get_info",
            params={"room_id": room_id}, headers=headers, follow_redirects=False,
        )
        error = self.check_response(response)
        if error:
            return error
        payload = response.json()
        code = payload.get("code")
        if code in {-400, -404, 19002000}:
            return failure(FetchOutcome.NOT_FOUND)
        if code in {-401, -101, -403, -352}:
            return failure(FetchOutcome.AUTH_REQUIRED)
        if code in {-412, -509}:
            return failure(FetchOutcome.RATE_LIMITED)
        data = payload.get("data") or {}
        status = as_int(data.get("live_status"))
        if code != 0 or status not in {0, 1, 2}:
            return failure(FetchOutcome.PARSE_ERROR)
        anchor = {}
        if data.get("uid"):
            try:
                response = await client.get(
                    "https://api.live.bilibili.com/live_user/v1/UserInfo/get_anchor_in_room",
                    params={"roomid": data.get("room_id") or room_id}, headers=headers, follow_redirects=False,
                )
                if response.is_success:
                    anchor = (response.json().get("data") or {}).get("info") or {}
            except (httpx.RequestError, ValueError, AttributeError):
                pass
        real_id = str(data.get("room_id") or room_id)
        return FetchResult(
            outcome=FetchOutcome.OK, is_live=status == 1, room_url=self.room_url(self.validated_room(real_id)),
            streamer_name=anchor.get("uname") or data.get("uname"), title=data.get("title"),
            category=data.get("area_name"), cover_url=first_image(data.get("user_cover") or data.get("keyframe")),
            avatar_url=first_image(anchor.get("face")), live_started_at=started_at(data.get("live_time")),
            viewer_count=as_int(data.get("online")),
        )
