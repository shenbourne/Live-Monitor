from contextlib import AsyncExitStack

import httpx
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from ..db import read_all, read_one
from .channels import ChannelInput, channel_output, write_channel
from .settings import MonitorSettingsInput, read_monitor_settings, write_monitor_settings
from .streamers import StreamerInput, streamer_rows, target_values, write_streamer

router = APIRouter(prefix="/config")
STREAMER_EXPORT_FIELDS = {
    "platform", "room_id", "room_url", "nickname", "alias", "group_name", "enabled", "notify_enabled", "channel_ids",
}


class BackupChannel(ChannelInput):
    id: int = Field(gt=0)


class Backup(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: int = 1
    settings: MonitorSettingsInput = Field(default_factory=MonitorSettingsInput)
    streamers: list[StreamerInput] = Field(default_factory=list, max_length=5000)
    channels: list[BackupChannel] = Field(default_factory=list, max_length=1000)


@router.get("/export")
async def export_config(request: Request, include_secrets: bool = False):
    state = request.app.state
    async with state.db.connect() as connection:
        await connection.execute("BEGIN")
        settings = await read_monitor_settings(connection, state.secret_box, reveal=include_secrets)
        streamers = await streamer_rows(connection)
        channels = await read_all(connection, "SELECT * FROM notification_channels ORDER BY id")
    return {
        "version": 1, "settings": settings,
        "streamers": [{key: value for key, value in streamer.items() if key in STREAMER_EXPORT_FIELDS} for streamer in streamers],
        "channels": [channel_output(row, state.secret_box, reveal=include_secrets) for row in channels],
    }


@router.post("/import")
async def import_config(backup: Backup, request: Request):
    if backup.version != 1:
        raise HTTPException(400, "配置文件版本不受支持")
    reference_ids = {channel.id for channel in backup.channels}
    if len(reference_ids) != len(backup.channels):
        raise HTTPException(400, "配置中存在重复的渠道编号")
    state = request.app.state
    inputs = [await target_values(state, streamer) for streamer in backup.streamers]
    for values in inputs:
        if set(values.get("channel_ids") or []) - reference_ids:
            raise HTTPException(400, "配置中存在未定义的渠道引用")
    async with AsyncExitStack() as locks:
        existing = await state.db.fetchall("SELECT id,platform,room_id FROM streamers ORDER BY id")
        keys = {(values["platform"], values["room_id"]) for values in inputs}
        for row in existing:
            if (row["platform"], row["room_id"]) in keys:
                await locks.enter_async_context(state.engine.streamer_lock(row["id"]))
        await locks.enter_async_context(state.settings_lock)
        async with state.db.transaction() as connection:
            timeout_value = await write_monitor_settings(connection, backup.settings, state.secret_box)
            id_map = {}
            used_ids = set()
            for channel in backup.channels:
                data = ChannelInput.model_validate(channel.model_dump(exclude={"id"}, exclude_unset=True))
                matches = await read_all(
                    connection, "SELECT * FROM notification_channels WHERE type=? AND name=? ORDER BY id",
                    (data.type, data.name.strip() if data.name else None),
                )
                old = next((row for row in matches if row["id"] not in used_ids), None)
                saved = await write_channel(connection, data, state.secret_box, old, restore=True)
                id_map[channel.id] = saved["id"]
                used_ids.add(saved["id"])
            for values in inputs:
                old = await read_one(
                    connection, "SELECT * FROM streamers WHERE platform=? AND room_id=?",
                    (values["platform"], values["room_id"]),
                )
                if values.get("channel_ids") is not None:
                    values["channel_ids"] = [id_map[identifier] for identifier in values["channel_ids"]]
                await write_streamer(connection, values, old)
        state.client.timeout = httpx.Timeout(timeout_value)
    return {"streamers": len(inputs), "channels": len(backup.channels)}
