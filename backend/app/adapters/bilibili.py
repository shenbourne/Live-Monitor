import httpx

from ..models import FetchOutcome, Platform
from .base import FetchResult, PlatformAdapter, as_int, failure, first_image, started_at


class BilibiliAdapter(PlatformAdapter):
    platform = Platform.BILIBILI
    host = "live.bilibili.com"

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
