import re

from ..models import FetchOutcome, Platform
from .base import FetchResult, PlatformAdapter, as_int, failure, first_image, js_object, started_at


class HuyaAdapter(PlatformAdapter):
    platform = Platform.HUYA
    host = "www.huya.com"
    room_pattern = r"[a-zA-Z0-9_-]{1,40}"

    async def fetch(self, room_id, config, client):
        room_url = self.room_url(room_id)
        response = await client.get(room_url, headers=config.headers(room_url), follow_redirects=False)
        error = self.check_response(response)
        if error:
            return error
        room = js_object(response.text, "TT_ROOM_DATA")
        profile = js_object(response.text, "TT_PROFILE_INFO")
        player = js_object(response.text, "hyPlayerConfig")
        stream = ((player.get("stream") or {}).get("data") or [{}])[0]
        profile = profile or stream.get("gameLiveInfo") or {}
        status = room.get("isOn", profile.get("isOn", player.get("isLive")))
        if status is None and room:
            status = room.get("liveStatus")
        if status in ("ON", "OFF"):
            status = status == "ON"
        if as_int(status) not in {0, 1}:
            if re.search(r"房间不存在|您访问的页面不存在|主播不存在", response.text):
                return failure(FetchOutcome.NOT_FOUND)
            return failure(FetchOutcome.PARSE_ERROR)
        return FetchResult(
            outcome=FetchOutcome.OK, is_live=as_int(status) == 1, room_url=room_url,
            streamer_name=profile.get("nick") or profile.get("sNick") or room.get("nick"),
            title=room.get("introduction") or profile.get("introduction") or profile.get("sIntroduction"),
            category=room.get("gameFullName") or profile.get("gameFullName"),
            cover_url=first_image(room.get("screenshot") or profile.get("screenshot")),
            avatar_url=first_image(profile.get("avatar") or profile.get("avatar180")),
            viewer_count=as_int(room.get("totalCount")), live_started_at=started_at(room.get("startTime")),
        )
