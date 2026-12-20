import sqlite3
from datetime import datetime

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from ..adapters.base import InputMode
from ..db import read_all, read_one, update_row
from ..models import Platform, utc_now
from ..monitor.state_machine import close_session
from .image_proxy import signed_image_url

router = APIRouter()

STREAMER_COLUMNS = {
    "id", "platform", "room_id", "room_url", "nickname", "alias", "group_name", "enabled", "notify_enabled",
    "live_status", "health_status", "last_error", "checked_at", "title", "category", "cover_url", "avatar_url",
    "viewer_count", "live_started_at", "last_ended_at", "channel_ids",
}


class ResolveInput(BaseModel):
    raw_input: str = Field(max_length=2048)
    platform: Platform | None = None
    input_mode: InputMode = "auto"


class StreamerInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    raw_input: str | None = Field(default=None, max_length=2048)
    platform: Platform | None = None
    room_id: str | None = Field(default=None, max_length=64)
    input_mode: InputMode = "auto"
    room_url: str | None = Field(default=None, max_length=2048)
    nickname: str | None = Field(default=None, max_length=200)
    alias: str | None = Field(default=None, max_length=200)
    group_name: str | None = Field(default=None, max_length=100)
    enabled: bool = True
    notify_enabled: bool = True
    channel_ids: list[int] | None = Field(default=None, max_length=1000)


async def streamer_rows(connection, identifier=None):
    condition = " WHERE id=?" if identifier is not None else ""
    params = (identifier,) if identifier is not None else ()
    rows = await read_all(
        connection, f"SELECT * FROM streamers{condition} ORDER BY (live_status='live') DESC, id", params,
    )
    binding_condition = " WHERE streamer_id=?" if identifier is not None else ""
    bindings = {}
    for binding in await read_all(connection, f"SELECT * FROM streamer_channels{binding_condition} ORDER BY channel_id", params):
        bindings.setdefault(binding["streamer_id"], []).append(binding["channel_id"])
    session_condition = " AND streamer_id=?" if identifier is not None else ""
    last_ended = {
        session["streamer_id"]: session["last_ended_at"]
        for session in await read_all(
            connection,
            f"""SELECT streamer_id, MAX(ended_at) AS last_ended_at FROM live_sessions
                WHERE ended_at IS NOT NULL{session_condition} GROUP BY streamer_id""",
            params,
        )
    }
    for row in rows:
        row["channel_ids"] = bindings.get(row["id"], [])
        row["last_ended_at"] = last_ended.get(row["id"])
        for column in ("enabled", "notify_enabled"):
            row[column] = bool(row[column])
    return [{key: value for key, value in row.items() if key in STREAMER_COLUMNS} for row in rows]


async def set_bindings(connection, identifier, channel_ids):
    await connection.execute("DELETE FROM streamer_channels WHERE streamer_id=?", (identifier,))
    try:
        await connection.executemany(
            "INSERT INTO streamer_channels VALUES (?,?)", [(identifier, channel_id) for channel_id in set(channel_ids)],
        )
    except sqlite3.IntegrityError:
        raise HTTPException(400, "指定的通知渠道不存在") from None


async def target_values(state, payload, old=None):
    data = payload.model_dump(exclude_unset=True)
    platform = data.pop("platform", old["platform"] if old else None)
    room_url = data.pop("room_url", None)
    room_id = data.pop("room_id", None)
    raw_input = data.pop("raw_input", None)
    input_mode = data.pop("input_mode", "auto")
    supplied = payload.model_fields_set & {"raw_input", "room_url", "room_id", "platform"}
    if not supplied and old:
        return data
    target = next((value for value in (raw_input, room_url, room_id) if value is not None), None)
    if target is None and old and supplied == {"platform"}:
        target = old["room_id"]
    if target is None:
        raise HTTPException(400, "请输入直播链接或房号")
    try:
        adapter = state.registry.identify(target, platform, input_mode)
        config = await state.engine.platform_config(adapter.platform)
        resolved = await adapter.parse_target(target.strip(), state.client, input_mode=input_mode, config=config)
        if room_url is not None and room_url != target:
            alternate = await adapter.parse_target(room_url.strip(), state.client)
            if alternate.room_id != resolved.room_id:
                raise ValueError("房号与直播链接不匹配")
        if room_id is not None and room_id != resolved.room_id:
            raise ValueError("房号与直播链接不匹配")
    except ValueError as error:
        raise HTTPException(400, str(error)) from None
    if resolved.nickname and "nickname" not in data:
        data["nickname"] = resolved.nickname
    return {**data, "platform": resolved.platform, "room_id": resolved.room_id, "room_url": resolved.room_url}


async def write_streamer(connection, values, old=None):
    values = dict(values)
    bindings = values.pop("channel_ids", None)
    if not old:
        names = ", ".join(values)
        placeholders = ", ".join("?" for _ in values)
        cursor = await connection.execute(f"INSERT INTO streamers ({names}) VALUES ({placeholders})", tuple(values.values()))
        identifier = cursor.lastrowid
    else:
        identifier = old["id"]
        if any(key in values and values[key] != old[key] for key in ("platform", "room_id")):
            await close_session(connection, identifier, utc_now())
            values.update(
                live_status="unknown", health_status="healthy", consecutive_online_hits=0, consecutive_offline_hits=0,
                consecutive_failures=0, alert_sent=0, resume_pending=0, checked_at=None, last_error=None, title=None,
                category=None, cover_url=None, avatar_url=None, viewer_count=None, live_started_at=None,
            )
            values.setdefault("nickname", None)
        elif "enabled" in values and bool(old["enabled"]) != values["enabled"]:
            values.update(resume_pending=1, consecutive_offline_hits=0, consecutive_online_hits=0)
        await update_row(connection, "streamers", "id", identifier, values)
    if bindings is not None:
        await set_bindings(connection, identifier, bindings)
    return (await streamer_rows(connection, identifier))[0]


@router.get("/streamers")
async def list_streamers(request: Request, proxy_images: bool = False):
    async with request.app.state.db.connect() as connection:
        rows = await streamer_rows(connection)
    if proxy_images:
        box = request.app.state.secret_box
        for row in rows:
            row["cover_proxy_url"] = signed_image_url(box, row["cover_url"])
            row["avatar_proxy_url"] = signed_image_url(box, row["avatar_url"])
    return rows


@router.get("/streamers/{identifier}")
async def get_streamer(identifier: int, request: Request, proxy_images: bool = False):
    async with request.app.state.db.connect() as connection:
        rows = await streamer_rows(connection, identifier)
    if not rows:
        raise HTTPException(404, "主播不存在")
    row = rows[0]
    if proxy_images:
        box = request.app.state.secret_box
        row["cover_proxy_url"] = signed_image_url(box, row["cover_url"])
        row["avatar_proxy_url"] = signed_image_url(box, row["avatar_url"])
    return row


@router.get("/status/summary")
async def summary(request: Request):
    state = request.app.state
    async with state.db.connect() as connection:
        rows = await streamer_rows(connection)
        health = await read_all(connection, "SELECT * FROM platform_runtime")
    checked_at = [row["checked_at"] for row in rows if row["checked_at"]]
    scheduler_last_poll_at = getattr(getattr(state, "scheduler", None), "last_poll_at", None)
    if scheduler_last_poll_at:
        checked_at.append(scheduler_last_poll_at)
    last_poll_at = max(checked_at, key=datetime.fromisoformat, default=None)
    live = [row for row in rows if row["live_status"] == "live"]
    platforms = {}
    for runtime in health:
        platform = runtime["platform"]
        members = [row for row in rows if row["platform"] == platform]
        platforms[platform] = {
            **runtime, "total": len(members), "live": sum(row["live_status"] == "live" for row in members),
        }
    return {
        "total": len(rows), "live": len(live), "live_streamers": live, "platforms": platforms, "last_poll_at": last_poll_at,
        "alerts": sum(row["health_status"] != "healthy" and row["enabled"] for row in rows)
        + sum(runtime["health_status"] != "healthy" for runtime in health),
    }


@router.post("/streamers/resolve")
async def resolve(payload: ResolveInput, request: Request):
    state = request.app.state
    try:
        adapter = state.registry.identify(payload.raw_input, payload.platform, payload.input_mode)
        config = await state.engine.platform_config(adapter.platform)
        return await state.registry.resolve(payload.raw_input, adapter.platform, state.client, config, input_mode=payload.input_mode)
    except ValueError as error:
        raise HTTPException(400, str(error)) from None


@router.post("/streamers", status_code=201)
async def create_streamer(payload: StreamerInput, request: Request):
    state = request.app.state
    values = await target_values(state, payload)
    try:
        async with state.db.transaction() as connection:
            return await write_streamer(connection, values)
    except sqlite3.IntegrityError:
        raise HTTPException(409, "该直播间已在监控列表中") from None


@router.post("/streamers/check-all")
async def check_all(request: Request):
    state = request.app.state
    results = await state.engine.check_all()
    scheduler = getattr(state, "scheduler", None)
    if scheduler is not None and any(result.checked for result in results):
        scheduler.last_poll_at = utc_now().isoformat()
    return results


@router.post("/streamers/{identifier}/check")
async def check_one(identifier: int, request: Request):
    try:
        return await request.app.state.engine.check_streamer(identifier)
    except LookupError:
        raise HTTPException(404, "主播不存在") from None


@router.put("/streamers/{identifier}")
async def update_streamer(identifier: int, payload: StreamerInput, request: Request):
    state = request.app.state
    async with state.engine.streamer_lock(identifier):
        old = await state.db.fetchone("SELECT * FROM streamers WHERE id=?", (identifier,))
        if not old:
            raise HTTPException(404, "主播不存在")
        values = await target_values(state, payload, old)
        try:
            async with state.db.transaction() as connection:
                return await write_streamer(connection, values, old)
        except sqlite3.IntegrityError:
            raise HTTPException(409, "该直播间已在监控列表中") from None


@router.delete("/streamers/{identifier}", status_code=204)
async def delete_streamer(identifier: int, request: Request):
    state = request.app.state
    async with state.engine.streamer_lock(identifier):
        async with state.db.transaction() as connection:
            await close_session(connection, identifier, utc_now())
            cursor = await connection.execute("DELETE FROM streamers WHERE id=?", (identifier,))
            if not cursor.rowcount:
                raise HTTPException(404, "主播不存在")
        state.engine.startup_pending.discard(identifier)
    return Response(status_code=204)
