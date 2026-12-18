import asyncio
from datetime import datetime, timedelta
from random import uniform
from weakref import WeakValueDictionary

from pydantic import BaseModel, Field

from ..adapters.base import PlatformRuntimeConfig, failure
from ..db import get_setting, get_settings, read_one, update_row
from ..models import EventType, FetchOutcome, Platform, utc_now
from ..notifiers.base import NotificationEvent

PLATFORM_ERRORS = {FetchOutcome.AUTH_REQUIRED, FetchOutcome.RATE_LIMITED}


class StreamerCheckOutcome(BaseModel):
    streamer_id: int
    live_status: str
    health_status: str
    error_message: str | None = None
    checked: bool = Field(exclude=True)


async def close_session(connection, streamer_id, now):
    session = await read_one(
        connection, "SELECT * FROM live_sessions WHERE streamer_id=? AND ended_at IS NULL", (streamer_id,),
    )
    if not session:
        return None
    duration = max(0, int((now - datetime.fromisoformat(session["started_at"])).total_seconds()))
    await update_row(connection, "live_sessions", "id", session["id"], {
        "ended_at": now.isoformat(), "duration_seconds": duration,
    })
    return duration


def streamer_event(streamer, values, event_type, now, **extra):
    snapshot = {**streamer, **values}
    return NotificationEvent(
        event_type=event_type, platform=streamer["platform"], occurred_at=now,
        streamer_id=streamer["id"], streamer_name=snapshot["nickname"], alias=streamer["alias"],
        room_id=streamer["room_id"], room_url=streamer["room_url"], title=snapshot["title"],
        category=snapshot["category"], cover_url=snapshot["cover_url"], **extra,
    )


class MonitorEngine:
    def __init__(self, db, secret_box, registry, dispatcher, *, platform_intervals=None, sleep=asyncio.sleep):
        self.db = db
        self.secret_box = secret_box
        self.registry = registry
        self.dispatcher = dispatcher
        self.locks = WeakValueDictionary()
        self.semaphores = {platform: asyncio.Semaphore(1 if platform == Platform.DOUYIN else 2) for platform in Platform}
        self.platform_intervals = {Platform.DOUYIN: (3, 6), **(platform_intervals or {})}
        self.next_request_at = {}
        self.sleep = sleep
        self.startup_pending = set()

    def streamer_lock(self, streamer_id):
        return self.locks.setdefault(streamer_id, asyncio.Lock())

    async def platform_config(self, platform):
        async with self.db.connect() as connection:
            row = await read_one(connection, "SELECT * FROM platform_settings WHERE platform=?", (platform,))
            request_timeout = await get_setting(connection, "request_timeout")
        return PlatformRuntimeConfig(
            cookie=self.secret_box.decrypt(row["cookie"]) if row["cookie"] else None,
            user_agent=row["user_agent"],
            request_timeout=request_timeout,
        )

    async def check_streamer(self, streamer_id, *, is_startup_poll=False, scheduled=False, blocked_platforms=None):
        events = []
        async with self.streamer_lock(streamer_id):
            streamer = await self.db.fetchone("SELECT * FROM streamers WHERE id=?", (streamer_id,))
            if not streamer:
                raise LookupError("主播不存在")
            if is_startup_poll:
                self.startup_pending.add(streamer_id)
            platform = streamer["platform"]
            values = {}
            if streamer["enabled"]:
                async with self.semaphores[platform]:
                    if await self.can_request(platform, scheduled, blocked_platforms):
                        result = await self.fetch_with_interval(streamer, paced=scheduled or blocked_platforms is not None)
                        if blocked_platforms is not None and (
                            scheduled and result.outcome in PLATFORM_ERRORS
                            or platform == Platform.DOUYIN and result.outcome == FetchOutcome.AUTH_REQUIRED
                        ):
                            blocked_platforms.add(platform)
                        now = utc_now()
                        async with self.db.transaction() as connection:
                            values, events = await self.apply_result(connection, streamer, result, now, scheduled=scheduled)
                            await update_row(connection, "streamers", "id", streamer_id, values)
                        if (
                            result.outcome == FetchOutcome.OK
                            and not (streamer["live_status"] == "offline" and result.is_live
                                     and values.get("live_status") != "live")
                        ):
                            self.startup_pending.discard(streamer_id)
            snapshot = {**streamer, **values}
            if events:
                await asyncio.gather(*(self.dispatcher.dispatch(event) for event in events))
            return StreamerCheckOutcome(
                streamer_id=streamer_id, live_status=snapshot["live_status"],
                health_status=snapshot["health_status"], error_message=snapshot["last_error"], checked="checked_at" in values,
            )

    async def can_request(self, platform, scheduled, blocked_platforms):
        if blocked_platforms is not None and platform in blocked_platforms:
            return False
        if scheduled:
            runtime = await self.db.fetchone("SELECT backoff_until FROM platform_runtime WHERE platform=?", (platform,))
            until = runtime["backoff_until"]
            return not (until and datetime.fromisoformat(until) > utc_now())
        return True

    async def fetch_with_interval(self, streamer, *, paced):
        platform = streamer["platform"]
        interval = self.platform_intervals.get(platform)
        if not interval or interval == (0, 0):
            return await self.fetch(streamer)
        loop = asyncio.get_running_loop()
        remaining = self.next_request_at.get(platform, 0) - loop.time()
        if paced and remaining > 0:
            await self.sleep(remaining)
        try:
            return await self.fetch(streamer)
        finally:
            self.next_request_at[platform] = loop.time() + uniform(*interval)

    async def fetch(self, streamer):
        config = await self.platform_config(streamer["platform"])
        try:
            result = await self.registry.get(streamer["platform"]).fetch_status(streamer, config)
        except Exception:
            return failure(FetchOutcome.NETWORK_ERROR)
        if result.outcome == FetchOutcome.OK and result.is_live is None:
            return failure(FetchOutcome.PARSE_ERROR)
        if result.outcome != FetchOutcome.OK:
            return failure(result.outcome)
        return result

    async def apply_result(self, connection, streamer, result, now, *, scheduled=False):
        platform = streamer["platform"]
        values = {"checked_at": now.isoformat(), "last_error": result.error_message}
        if result.outcome in PLATFORM_ERRORS:
            runtime = await read_one(connection, "SELECT * FROM platform_runtime WHERE platform=?", (platform,))
            config = await read_one(connection, "SELECT max_backoff FROM platform_settings WHERE platform=?", (platform,))
            poll_interval = await get_setting(connection, "poll_interval")
            count = runtime["consecutive_auth_or_rate_errors"] + 1
            delay = min(poll_interval * 2 ** min(count, 20), config["max_backoff"])
            health = result.outcome.value
            await update_row(connection, "platform_runtime", "platform", platform, {
                "health_status": health, "consecutive_auth_or_rate_errors": count, "alert_sent": count >= 2,
                "backoff_until": (now + timedelta(seconds=delay)).isoformat(), "last_error": result.error_message,
            })
            values.update(health_status=health, consecutive_online_hits=0, consecutive_offline_hits=0)
            events = []
            if count >= 2 and not runtime["alert_sent"]:
                events.append(NotificationEvent(
                    event_type=EventType.MONITOR_ALERT, platform=platform, occurred_at=now, alert_scope="platform",
                    error_code=result.outcome, error_message=result.error_message,
                ))
            return values, events
        if result.outcome != FetchOutcome.OK:
            count = streamer["consecutive_failures"] + 1
            values.update(health_status="degraded", consecutive_failures=count, alert_sent=count >= 5,
                          consecutive_online_hits=0, consecutive_offline_hits=0)
            events = []
            if count >= 5 and not streamer["alert_sent"]:
                events.append(streamer_event(
                    streamer, values, EventType.MONITOR_ALERT, now, alert_scope="streamer",
                    error_code=result.outcome, error_message=result.error_message,
                ))
            return values, events
        await connection.execute(
            """UPDATE platform_runtime
               SET health_status='healthy', consecutive_auth_or_rate_errors=0, alert_sent=0,
                   backoff_until=NULL, last_error=NULL
               WHERE platform=? AND (NOT ? OR backoff_until IS NULL OR backoff_until<=?)""",
            (platform, scheduled, now.isoformat()),
        )
        values.update(health_status="healthy", consecutive_failures=0, alert_sent=0, resume_pending=0)
        fields = {
            "nickname": result.streamer_name, "title": result.title, "category": result.category,
            "cover_url": result.cover_url, "avatar_url": result.avatar_url, "viewer_count": result.viewer_count,
        }
        values.update({key: value for key, value in fields.items() if value is not None})
        settings = await get_settings(connection)
        return values, await self.update_live_status(connection, streamer, result, values, settings, now)

    async def update_live_status(self, connection, streamer, result, values, settings, now):
        identifier, old_status = streamer["id"], streamer["live_status"]
        new_status = "live" if result.is_live else "offline"
        resume = streamer["resume_pending"]
        startup_silent = identifier in self.startup_pending and settings["startup_silent_first_poll"]
        hit_field = "consecutive_online_hits" if result.is_live else "consecutive_offline_hits"
        threshold = settings["online_confirmations" if result.is_live else "offline_confirmations"]
        values.update(consecutive_online_hits=0, consecutive_offline_hits=0)
        if old_status != new_status and old_status != "unknown" and not resume:
            hits = streamer[hit_field] + 1
            if hits < threshold:
                values[hit_field] = hits
                return []
        values["live_status"] = new_status
        if new_status == "live":
            session = await read_one(
                connection, "SELECT * FROM live_sessions WHERE streamer_id=? AND ended_at IS NULL", (identifier,),
            )
            if not session:
                start = min(result.live_started_at, now) if result.live_started_at and result.live_started_at.tzinfo else now
                if old_status == "live" and streamer["live_started_at"]:
                    start = datetime.fromisoformat(streamer["live_started_at"])
                await connection.execute(
                    """INSERT INTO live_sessions (streamer_id,platform,room_id,streamer_name,title,started_at)
                       VALUES (?,?,?,?,?,?)""",
                    (identifier, streamer["platform"], streamer["room_id"], streamer["alias"] or values.get(
                        "nickname", streamer["nickname"]
                    ), values.get("title", streamer["title"]), start.isoformat()),
                )
                values["live_started_at"] = start.isoformat()
            else:
                values["live_started_at"] = session["started_at"]
                if result.title is not None:
                    await update_row(connection, "live_sessions", "id", session["id"], {"title": result.title})
            if old_status == "unknown" and settings["notify_on_initial_live"] and not resume:
                return [streamer_event(streamer, values, EventType.ONLINE, now)]
            if old_status == "offline" and not resume and not startup_silent:
                return [streamer_event(streamer, values, EventType.ONLINE, now)]
            if (
                old_status == "live" and result.title and streamer["title"] and result.title != streamer["title"]
                and settings["notify_title_changed"] and not resume and not startup_silent
            ):
                return [streamer_event(streamer, values, EventType.TITLE_CHANGED, now)]
        else:
            values["live_started_at"] = None
            duration = await close_session(connection, identifier, now)
            if old_status == "live" and not resume:
                return [streamer_event(streamer, values, EventType.OFFLINE, now, duration_seconds=duration)]
        return []

    async def check_all(self):
        rows = await self.db.fetchall("SELECT id FROM streamers WHERE enabled=1 ORDER BY id")
        blocked_platforms = set()
        results = await asyncio.gather(
            *(self.check_streamer(row["id"], blocked_platforms=blocked_platforms) for row in rows),
            return_exceptions=True,
        )
        return [result for result in results if isinstance(result, StreamerCheckOutcome)]
