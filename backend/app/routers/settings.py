import asyncio
import re
import secrets

import httpx
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from ..crypto import hash_password, token_digest
from ..db import DEFAULT_SETTINGS, get_setting, get_settings, read_all, read_one, set_setting, update_row
from ..models import Platform

router = APIRouter(prefix="/settings")


class PlatformSettingsInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    poll_interval: int | None = Field(default=None, ge=5, le=86400)
    max_backoff: int = Field(default=1800, ge=5, le=86400)
    cookie: str | None = Field(default=None, max_length=65536, repr=False)
    clear_cookie: bool = False
    user_agent: str | None = Field(default=None, max_length=512)


class MonitorSettingsInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    poll_interval: int = Field(default=DEFAULT_SETTINGS["poll_interval"], ge=5, le=86400)
    request_timeout: int = Field(default=DEFAULT_SETTINGS["request_timeout"], ge=1, le=120)
    online_confirmations: int = Field(default=1, ge=1, le=20)
    offline_confirmations: int = Field(default=2, ge=1, le=20)
    startup_silent_first_poll: bool = True
    notify_on_initial_live: bool = False
    notify_title_changed: bool = False
    platforms: dict[Platform, PlatformSettingsInput] = Field(default_factory=dict)


class SettingsInput(MonitorSettingsInput):
    access_password: str | None = Field(default=None, max_length=1024, repr=False)


async def read_monitor_settings(connection, box, *, reveal=False):
    settings = await get_settings(connection)
    result = {**DEFAULT_SETTINGS, **{key: settings[key] for key in DEFAULT_SETTINGS.keys() & settings.keys()}}
    result["platforms"] = {}
    for row in await read_all(connection, "SELECT * FROM platform_settings"):
        platform = row.pop("platform")
        cookie = box.decrypt(row["cookie"]) if row["cookie"] else None
        row["cookie"] = cookie if reveal else box.mask(cookie)
        result["platforms"][platform] = row
    return result


async def write_monitor_settings(connection, payload, box):
    data = payload.model_dump(exclude_unset=True)
    for key in DEFAULT_SETTINGS.keys() & data.keys():
        await set_setting(connection, key, data[key])
    for platform, values in data.get("platforms", {}).items():
        stored = await read_one(connection, "SELECT * FROM platform_settings WHERE platform=?", (platform,))
        if values.get("poll_interval") is None:
            values.pop("poll_interval", None)
        cookie = values.pop("cookie", None)
        clear_cookie = values.pop("clear_cookie", False)
        changed = "user_agent" in values and stored["user_agent"] != values["user_agent"]
        if clear_cookie:
            if not box.is_masked_or_empty(cookie):
                raise HTTPException(400, "请分别执行 Cookie 保存和清空")
            values["cookie"] = None
            changed = True
        elif not box.is_masked_or_empty(cookie):
            if re.search(r"[\x00-\x1f\x7f]", cookie) or not cookie.isascii():
                raise HTTPException(400, "Cookie 含有无效的请求头字符")
            if not stored["cookie"] or box.decrypt(stored["cookie"]) != cookie:
                values["cookie"] = box.encrypt(cookie)
                changed = True
        user_agent = values.get("user_agent")
        if user_agent and (re.search(r"[\x00-\x1f\x7f]", user_agent) or not user_agent.isascii()):
            raise HTTPException(400, "User-Agent 含有无效的请求头字符")
        await update_row(connection, "platform_settings", "platform", platform, values)
        if changed:
            await update_row(connection, "platform_runtime", "platform", platform, {"backoff_until": None})
    if "poll_interval" in data:
        await connection.execute("UPDATE platform_settings SET poll_interval=?", (data["poll_interval"],))
    return await get_setting(connection, "request_timeout")


async def settings_snapshot(state):
    async with state.db.connect() as connection:
        settings = await read_monitor_settings(connection, state.secret_box)
        token = await read_one(connection, "SELECT 1 FROM app_settings WHERE key='api_token_hash'")
    source, password = await state.auth.password_state()
    return {**settings, "password_enabled": bool(password), "password_managed_by_env": source == "env",
            "api_token_configured": bool(token)}


@router.get("")
async def read_settings(request: Request):
    return await settings_snapshot(request.app.state)


@router.put("")
async def update_settings(payload: SettingsInput, request: Request):
    state = request.app.state
    password_change = "access_password" in payload.model_fields_set
    if password_change and state.config.env_access_password:
        raise HTTPException(409, "访问密码由环境变量托管")
    password_hash = None
    if password_change and payload.access_password:
        password_hash = await asyncio.to_thread(hash_password, payload.access_password)
    async with state.settings_lock:
        async with state.db.transaction() as connection:
            timeout_value = await write_monitor_settings(connection, payload, state.secret_box)
            if password_change:
                await set_setting(connection, "password_hash", password_hash)
        douyin = payload.platforms.get(Platform.DOUYIN)
        if douyin and (douyin.clear_cookie or not state.secret_box.is_masked_or_empty(douyin.cookie)):
            state.registry.get(Platform.DOUYIN).reset_session()
        state.client.timeout = httpx.Timeout(timeout_value)
    return await settings_snapshot(state)


@router.post("/api-token/rotate")
async def rotate_token(request: Request):
    token = secrets.token_urlsafe(32)
    async with request.app.state.db.transaction() as connection:
        await set_setting(connection, "api_token_hash", token_digest(token))
    return {"token": token}


@router.delete("/api-token")
async def revoke_token(request: Request):
    await request.app.state.db.execute("DELETE FROM app_settings WHERE key='api_token_hash'")
    return Response(status_code=200)
