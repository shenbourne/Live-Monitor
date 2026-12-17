from urllib.parse import parse_qs

from ..models import FetchOutcome, Platform
from .base import FetchResult, PlatformAdapter, as_int, failure, first_image, started_at


class DouyuAdapter(PlatformAdapter):
    platform = Platform.DOUYU
    host = "www.douyu.com"

    def extract_room(self, parts):
        if parts.path.startswith("/topic/"):
            return (parse_qs(parts.query).get("rid") or [""])[0]
        return super().extract_room(parts)

    async def fetch(self, room_id, config, client):
        room_url = self.room_url(room_id)
        headers = config.headers(room_url)
        response = await client.get(f"https://www.douyu.com/betard/{room_id}", headers=headers, follow_redirects=False)
        error = self.check_response(response)
        if error and error.outcome != FetchOutcome.NOT_FOUND:
            return error
        try:
            payload = response.json() if not error else {}
            room = payload.get("room") or {}
        except ValueError:
            room = {}
        is_primary = bool(room)
        if not room:
            response = await client.get(
                f"https://open.douyucdn.cn/api/RoomApi/room/{room_id}", headers=headers, follow_redirects=False,
            )
            error = self.check_response(response)
            if error:
                return error
            payload = response.json()
            if as_int(payload.get("error")) in {101, 102, 404}:
                return failure(FetchOutcome.NOT_FOUND)
            room = payload.get("data") or {}
        status = as_int(room.get("show_status") if is_primary else room.get("room_status"))
        replay = as_int(room.get("videoLoop", room.get("video_loop", room.get("is_replay"))))
        if status not in {0, 1, 2} or (is_primary and status == 1 and replay is None):
            return failure(FetchOutcome.PARSE_ERROR)
        real_id = self.validated_room(str(room.get("room_id") or room_id))
        return FetchResult(
            outcome=FetchOutcome.OK, is_live=status == 1 and not replay, room_url=self.room_url(real_id),
            streamer_name=room.get("nickname") or room.get("owner_name"), title=room.get("room_name"),
            category=room.get("second_lvl_name") or room.get("cate_name") or room.get("game_name"),
            cover_url=first_image(room.get("room_pic") or room.get("room_src")),
            avatar_url=first_image(room.get("avatar") or room.get("owner_avatar")),
            live_started_at=started_at(room.get("show_time") or room.get("start_time")),
            viewer_count=as_int(room.get("online")),
        )
