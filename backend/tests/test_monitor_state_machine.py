import asyncio
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from app.adapters.base import FetchResult
from app.crypto import SecretBox
from app.db import Database
from app.models import EventType, FetchOutcome, Platform
from app.monitor.scheduler import PollScheduler
from app.monitor.state_machine import MonitorEngine


@pytest.fixture
async def monitor(tmp_path):
    db, box = Database(tmp_path / "test.db"), SecretBox(tmp_path)
    await db.init()
    fetch = AsyncMock()
    registry = SimpleNamespace(get=lambda platform: SimpleNamespace(fetch_status=fetch))
    dispatch = AsyncMock()
    return db, fetch, dispatch, MonitorEngine(db, box, registry, SimpleNamespace(dispatch=dispatch))


async def add(db, platform="bilibili", room_id="123", status="unknown"):
    return await db.execute(
        "INSERT INTO streamers(platform,room_id,room_url,live_status) VALUES (?,?,?,?)",
        (platform, room_id, "https://live.bilibili.com/123", status),
    )


async def setting(db, key, value):
    await db.execute("UPDATE app_settings SET value=? WHERE key=?", (json.dumps(value), key))


def ok(live):
    return FetchResult(outcome=FetchOutcome.OK, is_live=live, title="Title")


@pytest.mark.parametrize("notify", [False, True])
async def test_initial_sync(monitor, notify):
    db, fetch, dispatch, engine = monitor
    await setting(db, "notify_on_initial_live", notify)
    identifier = await add(db)
    fetch.return_value = ok(True)
    await engine.check_streamer(identifier, is_startup_poll=True)
    assert len(await db.fetchall("SELECT * FROM live_sessions")) == 1
    assert dispatch.await_count == int(notify)


@pytest.mark.parametrize("silent", [False, True])
async def test_restart_continuity_and_downtime_online(monitor, silent):
    db, fetch, dispatch, engine = monitor
    await setting(db, "startup_silent_first_poll", silent)
    identifier = await add(db)
    fetch.return_value = ok(True)
    await engine.check_streamer(identifier)
    original = await db.fetchone("SELECT * FROM live_sessions WHERE streamer_id=?", (identifier,))
    restarted = MonitorEngine(Database(db.path), engine.secret_box, engine.registry, engine.dispatcher)
    await restarted.check_streamer(identifier, is_startup_poll=True)
    assert await db.fetchone("SELECT * FROM live_sessions WHERE streamer_id=?", (identifier,)) == original
    assert dispatch.await_count == 0
    second = await add(db, room_id="789", status="offline")
    await restarted.check_streamer(second, is_startup_poll=True)
    assert dispatch.await_count == int(not silent)


async def test_offline_debounce_breaks_on_live_or_failed_sample(monitor):
    db, fetch, dispatch, engine = monitor
    identifier = await add(db)
    fetch.return_value = ok(True)
    await engine.check_streamer(identifier)
    for result in (ok(False), ok(True), ok(False), FetchResult(outcome=FetchOutcome.NETWORK_ERROR), ok(False)):
        fetch.return_value = result
        await engine.check_streamer(identifier)
        assert (await db.fetchone("SELECT live_status FROM streamers"))["live_status"] == "live"
        assert (await db.fetchone("SELECT ended_at FROM live_sessions"))["ended_at"] is None
    fetch.return_value = ok(False)
    await engine.check_streamer(identifier, is_startup_poll=True)
    session = await db.fetchone("SELECT * FROM live_sessions")
    assert session["ended_at"] is not None and session["duration_seconds"] >= 0
    assert dispatch.await_args.args[0].event_type == EventType.OFFLINE


@pytest.mark.parametrize(("error", "limit", "scope"), [
    (FetchOutcome.AUTH_REQUIRED, 2, "platform"),
    (FetchOutcome.RATE_LIMITED, 2, "platform"),
    (FetchOutcome.NETWORK_ERROR, 5, "streamer"),
])
async def test_monitor_alarm_dedup_and_recovery(monitor, error, limit, scope):
    db, fetch, dispatch, engine = monitor
    first = await add(db, "douyin")
    second = await add(db, "douyin", "234") if scope == "platform" else first
    fetch.return_value = ok(True)
    for identifier in {first, second}:
        await engine.check_streamer(identifier)
    for _ in range(2):
        fetch.return_value = FetchResult(outcome=error)
        for index in range(limit + 1):
            await engine.check_streamer(first if index % 2 == 0 else second)
        assert all(row["live_status"] == "live" for row in await db.fetchall("SELECT live_status FROM streamers"))
        if scope == "platform":
            runtime = await db.fetchone("SELECT * FROM platform_runtime WHERE platform='douyin'")
            assert runtime["backoff_until"] and runtime["alert_sent"]
        fetch.return_value = ok(True)
        await engine.check_streamer(first)
    assert [call.args[0].alert_scope for call in dispatch.await_args_list] == [scope, scope]


async def test_pause_resume_and_concurrent_checks(monitor):
    db, fetch, dispatch, engine = monitor
    identifier = await add(db, status="offline")
    fetch.return_value = ok(True)
    await asyncio.gather(engine.check_streamer(identifier), engine.check_streamer(identifier))
    assert len(await db.fetchall("SELECT * FROM live_sessions")) == 1
    assert dispatch.await_count == 1
    await db.execute("UPDATE streamers SET enabled=0,resume_pending=1")
    fetch.return_value = ok(False)
    await engine.check_streamer(identifier)
    assert (await db.fetchone("SELECT live_status FROM streamers"))["live_status"] == "live"
    await db.execute("UPDATE streamers SET enabled=1")
    await engine.check_streamer(identifier)
    assert (await db.fetchone("SELECT live_status FROM streamers"))["live_status"] == "offline"
    assert dispatch.await_count == 1


async def test_platform_fault_isolation(monitor):
    db, fetch, _, engine = monitor
    blocked, other_completed = asyncio.Event(), asyncio.Event()

    async def poll(streamer, config):
        if streamer["platform"] == "douyin":
            blocked.set()
            await asyncio.Future()
        await blocked.wait()
        other_completed.set()
        return ok(True)

    fetch.side_effect = poll
    await add(db, "douyin")
    await add(db, "bilibili")
    scheduler = PollScheduler(engine, db, jitter=0)
    await scheduler.start()
    try:
        await asyncio.wait_for(other_completed.wait(), 3)
    finally:
        await scheduler.stop()
