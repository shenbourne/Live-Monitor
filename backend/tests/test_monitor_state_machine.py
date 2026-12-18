import asyncio
import json
from datetime import datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from app.adapters.base import FetchResult
from app.crypto import SecretBox
from app.db import Database
from app.models import EventType, FetchOutcome, Platform, utc_now
from app.monitor import scheduler as scheduler_module
from app.monitor import state_machine as state_machine_module
from app.monitor.scheduler import PollScheduler
from app.monitor.state_machine import MonitorEngine


@pytest.fixture
async def monitor(tmp_path):
    db, box = Database(tmp_path / "test.db"), SecretBox(tmp_path)
    await db.init()
    fetch = AsyncMock()
    registry = SimpleNamespace(get=lambda platform: SimpleNamespace(fetch_status=fetch))
    dispatch = AsyncMock()
    return db, fetch, dispatch, MonitorEngine(
        db, box, registry, SimpleNamespace(dispatch=dispatch), platform_intervals={Platform.DOUYIN: (0, 0)},
    )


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


@pytest.mark.parametrize(("platform", "capacity"), [(Platform.DOUYIN, 1), (Platform.BILIBILI, 2), (Platform.HUYA, 2), (Platform.DOUYU, 2)])
async def test_platform_concurrency(monitor, platform, capacity):
    db, fetch, _, engine = monitor
    ids = [await add(db, platform, str(room_id)) for room_id in range(3)]
    reached_capacity = asyncio.Event()
    resume = asyncio.Event()
    active = peak = 0

    async def poll(streamer, config):
        nonlocal active, peak
        active += 1
        peak = max(active, peak)
        if active == capacity:
            reached_capacity.set()
        try:
            await resume.wait()
            return ok(False)
        finally:
            active -= 1

    fetch.side_effect = poll
    checks = asyncio.gather(*(engine.check_streamer(identifier, scheduled=True) for identifier in ids))
    try:
        await asyncio.wait_for(reached_capacity.wait(), 3)
    finally:
        resume.set()
        await checks
    assert peak == capacity and fetch.await_count == 3


@pytest.mark.parametrize("scheduled", [True, False])
async def test_douyin_pacing_waits_between_scheduled_and_batch_checks(monitor, monkeypatch, scheduled):
    db, fetch, _, engine = monitor
    sleep = AsyncMock()
    uniform = state_machine_module.uniform
    default_engine = MonitorEngine(db, engine.secret_box, engine.registry, engine.dispatcher, sleep=sleep)
    for room_id in ("1", "2", "3"):
        await add(db, "douyin", room_id)
    await add(db, "bilibili")
    fetch.return_value = ok(False)
    observed = []

    def random_interval(low, high):
        assert (low, high) == (3, 6)
        actual = uniform(low, high)
        observed.append(actual)
        return actual

    monkeypatch.setattr(state_machine_module, "uniform", random_interval)
    if scheduled:
        scheduler = PollScheduler(default_engine, db, jitter=0)
        rooms = await db.fetchall("SELECT id FROM streamers")
        assert all(await asyncio.gather(*(scheduler.poll_one(room["id"]) for room in rooms)))
    else:
        assert all(result.checked for result in await default_engine.check_all())
    assert fetch.await_count == 4 and len(observed) == 3
    assert sleep.await_count == 2
    for call, interval in zip(sleep.await_args_list, observed):
        assert interval - 0.5 <= call.args[0] <= interval


@pytest.mark.parametrize("error", [FetchOutcome.AUTH_REQUIRED, FetchOutcome.RATE_LIMITED])
async def test_first_platform_error_skips_queued_scheduled_rooms(monitor, error):
    db, fetch, _, engine = monitor
    ids = [await add(db, "douyin", str(room_id), "live") for room_id in range(3)]
    other = await add(db, "huya")
    fetch.side_effect = lambda streamer, config: FetchResult(outcome=error) if streamer["platform"] == "douyin" else ok(False)
    outcomes = await asyncio.gather(*(engine.check_streamer(identifier, scheduled=True) for identifier in [*ids, other]))
    assert sum(result.checked for result in outcomes[:3]) == 1
    assert all(result.live_status == "live" for result in outcomes[:3])
    assert outcomes[-1].checked and fetch.await_count == 2
    runtime = await db.fetchone("SELECT * FROM platform_runtime WHERE platform='douyin'")
    assert runtime["health_status"] == error.value
    assert runtime["consecutive_auth_or_rate_errors"] == 1
    assert datetime.fromisoformat(runtime["backoff_until"]) > utc_now()


async def test_scheduled_round_keeps_circuit_open_after_manual_recovery(monitor):
    db, fetch, _, engine = monitor
    first = await add(db, "douyin", "1")
    second = await add(db, "douyin", "2")
    scheduler = PollScheduler(engine, db, jitter=0)
    blocked_platforms = set()
    fetch.return_value = FetchResult(outcome=FetchOutcome.RATE_LIMITED)
    assert await scheduler.poll_one(first, blocked_platforms)

    fetch.return_value = ok(False)
    assert (await engine.check_streamer(first)).checked
    assert (await db.fetchone("SELECT backoff_until FROM platform_runtime WHERE platform='douyin'"))["backoff_until"] is None
    assert not await scheduler.poll_one(second, blocked_platforms)
    assert await scheduler.poll_one(second, set())
    assert fetch.await_count == 3


async def test_manual_checks_pass_existing_backoff_and_batch_stops_on_fresh_auth_error(monitor):
    db, fetch, _, engine = monitor
    ids = [await add(db, "douyin", str(room_id)) for room_id in range(3)]
    other = await add(db, "bilibili")
    sleep = AsyncMock()
    engine.sleep = sleep
    await db.execute("UPDATE platform_runtime SET backoff_until=?", ((utc_now() + timedelta(minutes=5)).isoformat(),))
    fetch.side_effect = lambda streamer, config: (
        FetchResult(outcome=FetchOutcome.AUTH_REQUIRED) if streamer["platform"] == "douyin" else ok(False)
    )
    outcomes = await engine.check_all()
    assert sum(result.checked for result in outcomes if result.streamer_id in ids) == 1
    assert next(result for result in outcomes if result.streamer_id == other).checked
    assert fetch.await_count == 2
    sleep.assert_not_awaited()

    fetch.side_effect = None
    fetch.return_value = ok(True)
    assert (await engine.check_streamer(ids[-1])).checked
    assert fetch.await_count == 3
    assert all(result.checked for result in await engine.check_all())


@pytest.mark.parametrize(("poll_interval", "expected_delays"), [(None, (120, 200)), (17, (34, 68))])
async def test_platform_backoff_uses_global_interval_and_caps_delay(monitor, poll_interval, expected_delays):
    db, fetch, _, engine = monitor
    identifier = await add(db, "douyin")
    await db.execute("UPDATE platform_settings SET poll_interval=5,max_backoff=200 WHERE platform='douyin'")
    if poll_interval is None:
        await db.execute("DELETE FROM app_settings WHERE key='poll_interval'")
    else:
        await setting(db, "poll_interval", poll_interval)
    fetch.return_value = FetchResult(outcome=FetchOutcome.RATE_LIMITED)

    for expected_delay in expected_delays:
        await engine.check_streamer(identifier)
        runtime = await db.fetchone("SELECT backoff_until FROM platform_runtime WHERE platform='douyin'")
        streamer = await db.fetchone("SELECT checked_at FROM streamers WHERE id=?", (identifier,))
        assert datetime.fromisoformat(runtime["backoff_until"]) - datetime.fromisoformat(
            streamer["checked_at"],
        ) == timedelta(seconds=expected_delay)


async def test_scheduled_success_in_flight_does_not_clear_platform_backoff(monitor):
    db, fetch, _, engine = monitor
    successful = await add(db, "huya", "123")
    blocked = await add(db, "huya", "234")
    skipped = await add(db, "huya", "345")
    request_started = asyncio.Event()
    finish_success = asyncio.Event()

    async def poll(streamer, config):
        if streamer["id"] == successful:
            request_started.set()
            await finish_success.wait()
            return ok(True)
        return FetchResult(outcome=FetchOutcome.RATE_LIMITED)

    fetch.side_effect = poll
    successful_task = asyncio.create_task(engine.check_streamer(successful, scheduled=True))
    try:
        await asyncio.wait_for(request_started.wait(), 3)
        assert (await engine.check_streamer(blocked, scheduled=True)).checked
    finally:
        finish_success.set()
        successful_result = await successful_task

    assert successful_result.live_status == "live" and successful_result.checked
    assert not (await engine.check_streamer(skipped, scheduled=True)).checked
    assert fetch.await_count == 2
    runtime = await db.fetchone("SELECT * FROM platform_runtime WHERE platform='huya'")
    assert runtime["backoff_until"] and runtime["consecutive_auth_or_rate_errors"] == 1


@pytest.fixture
def poll_clock(monkeypatch):
    elapsed = 0
    waits = asyncio.Queue()
    resumes = asyncio.Queue()

    def monotonic():
        return elapsed

    async def sleep(delay):
        nonlocal elapsed
        if delay == 0:
            await asyncio.sleep(0)
            return
        waits.put_nowait(delay)
        await resumes.get()
        elapsed += delay

    async def next_wait():
        return await asyncio.wait_for(waits.get(), 3)

    monkeypatch.setattr(scheduler_module, "asyncio", SimpleNamespace(
        get_running_loop=lambda: SimpleNamespace(time=monotonic), sleep=sleep,
        gather=asyncio.gather, create_task=asyncio.create_task, Lock=asyncio.Lock,
    ))
    return next_wait, lambda: resumes.put_nowait(None)


async def test_scheduler_concurrent_starts_launch_one_poll_loop(monitor, monkeypatch):
    db, _, _, engine = monitor
    scheduler = PollScheduler(engine, db)
    poll_all = AsyncMock()
    monkeypatch.setattr(scheduler, "poll_all", poll_all)
    try:
        await asyncio.gather(scheduler.start(), scheduler.start())
        await asyncio.sleep(0)
        assert [task.get_name() for task in scheduler.tasks] == ["poll-all"]
        poll_all.assert_awaited_once()
    finally:
        await scheduler.stop()
    assert not scheduler.tasks


@pytest.mark.parametrize("backoff_active", [False, True])
async def test_scheduler_checks_enabled_rooms_across_platforms(monitor, poll_clock, monkeypatch, backoff_active):
    db, fetch, _, engine = monitor
    enabled = {platform: await add(db, platform) for platform in Platform}
    disabled = await add(db, "bilibili", "456")
    await db.execute("UPDATE streamers SET enabled=0 WHERE id=?", (disabled,))
    expiry = utc_now() + timedelta(minutes=5 if backoff_active else -5)
    await db.execute("UPDATE platform_runtime SET backoff_until=? WHERE platform='douyin'", (expiry.isoformat(),))
    eligible = [identifier for platform, identifier in enabled.items() if not (backoff_active and platform == "douyin")]
    fetch.return_value = ok(False)
    scheduler = PollScheduler(engine, db, jitter=0)
    poll_one = AsyncMock(wraps=scheduler.poll_one)
    monkeypatch.setattr(scheduler, "poll_one", poll_one)
    next_wait, _ = poll_clock

    await scheduler.start()
    try:
        assert await next_wait() == 2
        assert [call.args[0] for call in poll_one.await_args_list] == eligible
        checks = await db.fetchall("SELECT id,checked_at FROM streamers")
        assert {row["id"] for row in checks if row["checked_at"]} == set(eligible)
        assert datetime.fromisoformat(scheduler.last_poll_at) >= max(
            datetime.fromisoformat(row["checked_at"]) for row in checks if row["checked_at"]
        )
    finally:
        await scheduler.stop()


async def test_scheduler_rechecks_interval_and_preserves_timestamp_on_empty_round(monitor, poll_clock):
    db, fetch, _, engine = monitor
    await add(db)
    await setting(db, "poll_interval", 86400)
    fetch.return_value = ok(False)
    scheduler = PollScheduler(engine, db, jitter=0)
    next_wait, resume = poll_clock

    await scheduler.start()
    try:
        for wakeup in range(3):
            assert await next_wait() == 2
            fetch.assert_awaited_once()
            if wakeup == 2:
                await setting(db, "poll_interval", 5)
            resume()
        assert await next_wait() == 2
        assert fetch.await_count == 2
        last_poll_at = scheduler.last_poll_at
        assert last_poll_at is not None
        await db.execute("UPDATE platform_runtime SET backoff_until=?", ((utc_now() + timedelta(minutes=5)).isoformat(),))
        resume()
        assert await next_wait() == 2
        resume()
        assert await next_wait() == 1
        resume()
        assert await next_wait() == 2
        assert fetch.await_count == 2
        assert scheduler.last_poll_at == last_poll_at
    finally:
        await scheduler.stop()
