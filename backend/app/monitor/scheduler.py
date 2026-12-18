import asyncio
import logging
import random
from datetime import datetime

from ..db import get_setting
from ..models import utc_now

logger = logging.getLogger(__name__)


class PollScheduler:
    def __init__(self, engine, db, jitter=0.35):
        self.engine = engine
        self.db = db
        self.jitter = jitter
        self.tasks = []
        self.last_poll_at: str | None = None
        self._lifecycle_lock = asyncio.Lock()

    async def start(self):
        async with self._lifecycle_lock:
            if self.tasks:
                return
            rows = await self.db.fetchall("SELECT id FROM streamers WHERE enabled=1")
            self.engine.startup_pending.update(row["id"] for row in rows)
            self.tasks = [asyncio.create_task(self.poll_all(), name="poll-all")]

    async def stop(self):
        async with self._lifecycle_lock:
            for task in self.tasks:
                task.cancel()
            await asyncio.gather(*self.tasks, return_exceptions=True)
            self.tasks.clear()

    async def poll_one(self, streamer_id, blocked_platforms=None):
        await asyncio.sleep(random.uniform(0, self.jitter))
        try:
            result = await self.engine.check_streamer(
                streamer_id, scheduled=True, blocked_platforms=blocked_platforms,
            )
            return result.checked
        except LookupError:
            return False
        except Exception:
            logger.error("Scheduled poll failed for streamer %d", streamer_id)
            return False

    async def poll_all(self):
        loop = asyncio.get_running_loop()
        last_finished = None
        while True:
            try:
                async with self.db.connect() as connection:
                    poll_interval = await get_setting(connection, "poll_interval")
                if last_finished is None or last_finished + poll_interval <= loop.time():
                    rows = await self.db.fetchall(
                        """SELECT streamers.id, platform_runtime.backoff_until FROM streamers
                           JOIN platform_runtime USING (platform)
                           WHERE streamers.enabled=1 ORDER BY streamers.id""",
                    )
                    now = utc_now()
                    eligible_rows = [
                        row for row in rows if not row["backoff_until"]
                        or datetime.fromisoformat(row["backoff_until"]) <= now
                    ]
                    blocked_platforms = set()
                    checked = await asyncio.gather(*(
                        self.poll_one(row["id"], blocked_platforms) for row in eligible_rows
                    ))
                    if any(checked):
                        self.last_poll_at = utc_now().isoformat()
                    last_finished = loop.time()
                wait_for = min(2, max(0.05, last_finished + poll_interval - loop.time()))
            except Exception:
                logger.error("Polling loop failed")
                wait_for = 2
            await asyncio.sleep(wait_for)
