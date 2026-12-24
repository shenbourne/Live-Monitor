import json
import re
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field, JsonValue

from ..db import read_one, update_row
from ..models import ChannelType, EventType
from ..notifiers.base import MESSAGE_STYLES, DeliveryError, NotificationEvent, valid_http_url
from ..notifiers.dispatcher import channel_config, store_config
from ..notifiers.kook import KOOK_CHANNEL_ID_ERROR, valid_bot_token, valid_channel_id
from ..notifiers.wecom_app import (
    normalize_agent_id, valid_corp_id, valid_secret, valid_wecom_user_ids,
)
from ..notifiers.webhook import render_json_template

router = APIRouter()
CHANNEL_FIELDS = {
    ChannelType.WECOM: {"webhook_url"},
    ChannelType.WECOM_APP: {"corp_id", "agent_id", "secret", "user_id", "api_base_url"},
    ChannelType.FEISHU: {"webhook_url", "secret"},
    ChannelType.DINGTALK: {"webhook_url", "secret"},
    ChannelType.TELEGRAM: {"bot_token", "chat_id", "api_base_url", "include_cover", "link_preview", "message_style"},
    ChannelType.KOOK: {"bot_token", "channel_id", "api_base_url", "message_style"},
    ChannelType.WEBHOOK: {"webhook_url", "method", "headers", "json_template"},
    ChannelType.SMTP: {"host", "port", "security", "username", "password", "from_address", "recipients", "message_style"},
}
for _kind in (
    ChannelType.WECOM, ChannelType.WECOM_APP, ChannelType.FEISHU, ChannelType.DINGTALK,
):
    CHANNEL_FIELDS[_kind] = CHANNEL_FIELDS[_kind] | {"message_style"}


class ChannelInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str | None = Field(default=None, min_length=1, max_length=120)
    type: ChannelType | None = None
    enabled: bool = True
    events: list[EventType] = Field(default_factory=lambda: [EventType.ONLINE], max_length=5)
    config: dict[str, JsonValue] = Field(default_factory=dict, max_length=24, repr=False)


def channel_output(row, box, *, reveal=False):
    return {
        **row, "enabled": bool(row["enabled"]), "events": json.loads(row["events"]),
        "config": channel_config(box, json.loads(row["config"]), reveal=reveal),
    }


def validate_channel_config(kind, config, enabled):
    if "message_style" in config and config["message_style"] not in MESSAGE_STYLES:
        raise HTTPException(400, "消息样式必须为 card 或 text")
    for key in ("webhook_url", "api_base_url"):
        if config.get(key) and not valid_http_url(config[key]):
            raise HTTPException(400, "通知渠道地址必须为有效的 HTTP 或 HTTPS URL")
    if any(key in config and not isinstance(config[key], bool) for key in ("include_cover", "link_preview")):
        raise HTTPException(400, "Telegram 封面和链接预览选项必须为布尔值")
    if "method" in config and config["method"] not in ("GET", "POST", "PUT", "PATCH", "DELETE"):
        raise HTTPException(400, "Webhook 请求方法无效")
    if kind == ChannelType.TELEGRAM and config.get("bot_token") and not re.fullmatch(
        r"[a-zA-Z0-9:_-]+", config["bot_token"]
    ):
        raise HTTPException(400, "Telegram Bot Token 格式无效")
    if kind == ChannelType.KOOK:
        if config.get("bot_token") and not valid_bot_token(config["bot_token"]):
            raise HTTPException(400, "KOOK Bot Token 格式无效")
        if config.get("channel_id") and not valid_channel_id(config["channel_id"]):
            raise HTTPException(400, KOOK_CHANNEL_ID_ERROR)
    if kind == ChannelType.WECOM_APP:
        if config.get("corp_id") not in (None, "") and not valid_corp_id(config["corp_id"]):
            raise HTTPException(400, "企业微信应用 CorpID 格式无效")
        if config.get("agent_id") not in (None, "") and normalize_agent_id(config["agent_id"]) is None:
            raise HTTPException(400, "企业微信应用 AgentID 必须为正整数")
        if config.get("secret") not in (None, "") and not valid_secret(config["secret"]):
            raise HTTPException(400, "企业微信应用 Secret 格式无效")
        if config.get("user_id") not in (None, "") and not valid_wecom_user_ids(config["user_id"]):
            raise HTTPException(400, "企业微信应用接收成员 UserID 格式无效")
    required = {
        ChannelType.TELEGRAM: ("bot_token", "chat_id"),
        ChannelType.KOOK: ("bot_token", "channel_id"),
        ChannelType.WECOM_APP: ("corp_id", "agent_id", "secret", "user_id"),
        ChannelType.SMTP: ("host", "from_address", "recipients"),
    }.get(kind, ("webhook_url",))
    if enabled and not all(config.get(key) for key in required):
        raise HTTPException(400, "请填写该渠道必需的配置项")
    if config.get("security") is not None and config["security"] not in ("none", "ssl", "starttls"):
        raise HTTPException(400, "SMTP 加密方式无效")
    if config.get("port") is not None and (type(config["port"]) is not int or not 1 <= config["port"] <= 65535):
        raise HTTPException(400, "SMTP 端口无效")
    if config.get("headers") is not None and (
        not isinstance(config["headers"], dict)
        or any(not isinstance(value, str) or re.search(r"[\r\n\x00]", key + value)
               for key, value in config["headers"].items())
    ):
        raise HTTPException(400, "Webhook 请求头必须为字符串键值对象")
    if config.get("json_template"):
        try:
            render_json_template(config["json_template"], dict.fromkeys(NotificationEvent.model_fields))
        except DeliveryError as error:
            raise HTTPException(400, str(error)) from None
    if "recipients" in config:
        recipients = config["recipients"]
        if not isinstance(recipients, (str, list)) or (
            isinstance(recipients, list) and not all(isinstance(item, str) for item in recipients)
        ):
            raise HTTPException(400, "收件人应为逗号分隔的邮箱地址")


async def write_channel(connection, payload, box, old=None, *, restore=False):
    data = payload.model_dump(exclude_unset=bool(old))
    kind = data.pop("type", old["type"] if old else None)
    name = data.pop("name", old["name"] if old else None)
    if kind not in CHANNEL_FIELDS or not name or not name.strip():
        raise HTTPException(400, "请填写渠道名称和类型")
    incoming = data.pop("config", {})
    if not incoming.keys() <= CHANNEL_FIELDS[kind]:
        raise HTTPException(400, "该渠道类型包含不支持的配置项")
    flex_fields = {"port", "headers", "recipients", "include_cover", "link_preview", "agent_id"}
    for key, value in incoming.items():
        if key not in flex_fields and value is not None and (
            not isinstance(value, str) or len(value) > 32768
        ):
            raise HTTPException(400, "通知配置格式无效")
    if kind == ChannelType.WECOM_APP and "agent_id" in incoming:
        normalized = normalize_agent_id(incoming["agent_id"])
        if normalized is not None:
            incoming["agent_id"] = normalized
    if kind == ChannelType.KOOK and isinstance(incoming.get("channel_id"), str):
        if incoming["channel_id"] and not valid_channel_id(incoming["channel_id"]):
            raise HTTPException(400, KOOK_CHANNEL_ID_ERROR)
        incoming["channel_id"] = incoming["channel_id"].strip()
    old_config = json.loads(old["config"]) if old and old["type"] == kind else {}
    stored = store_config(box, incoming, old_config)
    clean = channel_config(box, stored, reveal=True)
    enabled = data.get("enabled", old["enabled"] if old else True)
    if restore and not old and any(
        box.is_masked_or_empty(value) if key != "api_base_url" else value.startswith(("****", "已配置 (****"))
        for key, value in incoming.items()
        if key in {"webhook_url", "bot_token", "password", "secret", "api_base_url"}
        and isinstance(value, str)
    ):
        enabled = False
    validate_channel_config(kind, clean, enabled)
    data.update(name=name.strip(), type=kind, config=json.dumps(stored), enabled=enabled)
    if "events" in data:
        data["events"] = json.dumps(list(dict.fromkeys(event for event in data["events"] if event != EventType.TEST)))
    if old:
        identifier = old["id"]
        await update_row(connection, "notification_channels", "id", identifier, data)
    else:
        cursor = await connection.execute(
            "INSERT INTO notification_channels(name,type,enabled,events,config) VALUES(?,?,?,?,?)",
            (data["name"], data["type"], data["enabled"], data["events"], data["config"]),
        )
        identifier = cursor.lastrowid
    return await read_one(connection, "SELECT * FROM notification_channels WHERE id=?", (identifier,))


@router.get("/channels")
async def channels(request: Request):
    state = request.app.state
    rows = await state.db.fetchall("SELECT * FROM notification_channels ORDER BY id")
    return [channel_output(row, state.secret_box) for row in rows]


@router.post("/channels", status_code=201)
async def create_channel(payload: ChannelInput, request: Request):
    state = request.app.state
    async with state.db.transaction() as connection:
        row = await write_channel(connection, payload, state.secret_box)
    return channel_output(row, state.secret_box)


@router.put("/channels/{identifier}")
async def update_channel(identifier: int, payload: ChannelInput, request: Request):
    state = request.app.state
    async with state.db.transaction() as connection:
        old = await read_one(connection, "SELECT * FROM notification_channels WHERE id=?", (identifier,))
        if not old:
            raise HTTPException(404, "通知渠道不存在")
        row = await write_channel(connection, payload, state.secret_box, old)
    return channel_output(row, state.secret_box)


@router.delete("/channels/{identifier}", status_code=204)
async def delete_channel(identifier: int, request: Request):
    async with request.app.state.db.transaction() as connection:
        cursor = await connection.execute("DELETE FROM notification_channels WHERE id=?", (identifier,))
        if not cursor.rowcount:
            raise HTTPException(404, "通知渠道不存在")
    return Response(status_code=204)


@router.post("/channels/{identifier}/test")
async def send_test(identifier: int, request: Request):
    try:
        return await request.app.state.dispatcher.send_test(identifier)
    except LookupError:
        raise HTTPException(404, "通知渠道不存在") from None


@router.get("/notification-logs")
async def notification_logs(
    request: Request,
    response: Response,
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    channel_id: int | None = Query(None, ge=1),
    streamer_id: int | None = Query(None, ge=1),
    event_type: EventType | None = Query(None),
    status: Literal["success", "failed"] | None = Query(None),
):
    clauses: list[str] = []
    params: list[object] = []
    for column, value in (
        ("channel_id", channel_id),
        ("streamer_id", streamer_id),
        ("event_type", event_type),
        ("status", status),
    ):
        if value is not None:
            clauses.append(f"{column}=?")
            params.append(value)
    where = f" WHERE {' AND '.join(clauses)}" if clauses else ""
    database = request.app.state.db
    total = await database.fetchone(f"SELECT COUNT(*) AS total FROM notification_logs{where}", tuple(params))
    response.headers["X-Total-Count"] = str(total["total"])
    return await database.fetchall(
        f"SELECT * FROM notification_logs{where} ORDER BY id DESC LIMIT ? OFFSET ?",
        (*params, limit, offset),
    )
