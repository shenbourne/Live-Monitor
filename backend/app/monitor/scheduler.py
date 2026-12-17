import asyncio
import logging
import random
from datetime import datetime

from ..models import Platform, utc_now

logger = logging.getLogger(__name__)


class PollScheduler:
    def __init__(self, engine, db, jitter=0.35):
        self.engine = engine
        self.db = db
        self.jitter = jitter
        self.tasks = []

    async def start(self):
        if self.tasks:
            return
        rows = await self.db.fetchall("SELECT id FROM streamers WHERE enabled=1")
        self.engine.startup_pending.update(row["id"] for row in rows)
        self.tasks = [asyncio.create_task(self.poll_platform(platform), name=f"poll-{platform}") for platform in Platform]

    async def stop(self):
        for task in self.tasks:
            task.cancel()
        await asyncio.gather(*self.tasks, return_exceptions=True)
        self.tasks.clear()

    async def poll_one(self, streamer_id):
        await asyncio.sleep(random.uniform(0, self.jitter))
        try:
            await self.engine.check_streamer(streamer_id, scheduled=True)
        except LookupError:
            pass
        except Exception:
            logger.error("Scheduled poll failed for streamer %d", streamer_id)

    async def poll_platform(self, platform):
        loop = asyncio.get_running_loop()
        next_poll = loop.time()
        while True:
            try:
                config = await self.db.fetchone(
                    """SELECT poll_interval,backoff_until FROM platform_settings
                       JOIN platform_runtime USING (platform) WHERE platform=?""",
                    (platform,),
                )
                until = config["backoff_until"]
                backoff = (datetime.fromisoformat(until) - utc_now()).total_seconds() if until else 0
                if next_poll <= loop.time() and backoff <= 0:
                    rows = await self.db.fetchall(
                        "SELECT id FROM streamers WHERE platform=? AND enabled=1 ORDER BY id", (platform,),
                    )
                    await asyncio.gather(*(self.poll_one(row["id"]) for row in rows))
                    next_poll = loop.time() + (config["poll_interval"] if rows else 2)
                wait_for = min(2, max(0.05, next_poll - loop.time(), backoff))
            except Exception:
                logger.error("Polling loop failed for platform %s", platform)
                wait_for = 2
            await asyncio.sleep(wait_for)
