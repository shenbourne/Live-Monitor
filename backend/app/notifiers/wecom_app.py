import re
import html
from dataclasses import dataclass, field
from hashlib import sha256
from time import monotonic
from urllib.parse import urlsplit, urlunsplit

from .base import (
    DeliveryError, Notifier, card_enabled, event_rows, message_lines, truncate_utf8,
    valid_http_url,
)
from .safe_image import trusted_cover_url

DEFAULT_API_BASE_URL = "https://qyapi.weixin.qq.com"
TOKEN_EXPIRY_MARGIN = 300
TOKEN_ERROR_CODES = frozenset({40014, 42001})

_CORP_ID_INVALID = re.compile(r"[\s\x00-\x1f\x7f]")
_USER_ID = re.compile(r"[A-Za-z0-9_.@-]+")
_AGENT_ID = re.compile(r"[0-9]+")


def normalize_agent_id(value):
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value if value > 0 else None
    if isinstance(value, str):
        trimmed = value.strip()
        if _AGENT_ID.fullmatch(trimmed):
            try:
                number = int(trimmed)
            except ValueError:
                return None
            return number if number > 0 else None
    return None


def valid_corp_id(value):
    if not isinstance(value, str):
        return False
    trimmed = value.strip()
    return bool(trimmed) and _CORP_ID_INVALID.search(trimmed) is None


def valid_secret(value):
    return isinstance(value, str) and bool(value.strip()) and not any(char in value for char in "\r\n\x00")


def valid_wecom_user_ids(value):
    if not isinstance(value, str):
        return False
    trimmed = value.strip()
    if not trimmed:
        return False
    if trimmed == "@all":
        return True
    return all(part != "@all" and _USER_ID.fullmatch(part) is not None for part in trimmed.split("|"))


def _normalize_base_url(base_url):
    parts = urlsplit(base_url)
    return urlunsplit(parts._replace(path=parts.path.rstrip("/")))


def build_api_url(base_url, endpoint):
    parts = urlsplit(base_url)
    path = f"{parts.path.rstrip('/')}/{endpoint.lstrip('/')}"
    return urlunsplit(parts._replace(path=path))


def _accepted_errcode(payload):
    code = payload.get("errcode")
    if isinstance(code, bool) or not isinstance(code, int):
        raise DeliveryError("通知服务返回了无法识别的结果")
    return code


def _read_payload(response):
    if not response.is_success:
        raise DeliveryError(f"通知服务返回 HTTP {response.status_code}")
    try:
        payload = response.json()
    except ValueError:
        raise DeliveryError("通知服务返回了无法识别的结果") from None
    if not isinstance(payload, dict):
        raise DeliveryError("通知服务返回了无法识别的结果")
    return payload


def _token_ttl(expires_in):
    if isinstance(expires_in, bool) or not isinstance(expires_in, int | float) or expires_in <= 0:
        return 0.0
    margin = min(TOKEN_EXPIRY_MARGIN, float(expires_in) * 0.2)
    return max(0.0, float(expires_in) - margin)


@dataclass
class _CachedToken:
    value: str = field(repr=False)
    expires_at: float


class WecomAppNotifier(Notifier):
    def __init__(self, clock=None):
        self._clock = clock
        self._tokens: dict[tuple[str, str, int, str], _CachedToken] = {}

    def clear_cache(self):
        self._tokens.clear()

    def _now(self):
        return (self._clock or monotonic)()

    @staticmethod
    def _cache_key(base_url, corp_id, agent_id, secret):
        return base_url, corp_id, agent_id, sha256(secret.encode()).hexdigest()

    async def _fetch_token(self, client, base_url, corp_id, secret):
        response = await client.request(
            "GET", build_api_url(base_url, "/cgi-bin/gettoken"),
            params={"corpid": corp_id, "corpsecret": secret},
            follow_redirects=False,
        )
        payload = _read_payload(response)
        if _accepted_errcode(payload) != 0:
            raise DeliveryError("通知服务拒绝了请求，请检查渠道配置")
        token = payload.get("access_token")
        if not isinstance(token, str) or not token.strip():
            raise DeliveryError("通知服务返回了无法识别的结果")
        return token.strip(), payload.get("expires_in")

    async def _token_for(self, client, cache_key, base_url, corp_id, secret, *, force=False):
        if not force:
            cached = self._tokens.get(cache_key)
            if cached and cached.expires_at > self._now():
                return cached.value
        token, expires_in = await self._fetch_token(client, base_url, corp_id, secret)
        ttl = _token_ttl(expires_in)
        if ttl > 0:
            self._tokens[cache_key] = _CachedToken(token, self._now() + ttl)
        else:
            self._tokens.pop(cache_key, None)
        return token

    async def _send_message(self, client, base_url, token, body):
        response = await client.request(
            "POST", build_api_url(base_url, "/cgi-bin/message/send"),
            params={"access_token": token}, json=body,
            follow_redirects=False,
        )
        payload = _read_payload(response)
        errcode = _accepted_errcode(payload)
        if errcode != 0 and errcode not in TOKEN_ERROR_CODES:
            raise DeliveryError("通知服务拒绝了请求，请检查渠道配置")
        return errcode

    async def send(self, client, config, event):
        base_url = config.get("api_base_url") or DEFAULT_API_BASE_URL
        corp_id = config.get("corp_id")
        agent_id = normalize_agent_id(config.get("agent_id"))
        secret = config.get("secret")
        user_id = config.get("user_id")
        if (
            not valid_http_url(base_url) or not valid_corp_id(corp_id) or agent_id is None
            or not valid_secret(secret) or not valid_wecom_user_ids(user_id)
        ):
            raise DeliveryError("企业微信应用 CorpID、AgentID、Secret、接收成员或代理地址无效")
        base_url = _normalize_base_url(base_url)
        corp_id = corp_id.strip()
        user_id = user_id.strip()
        cache_key = self._cache_key(base_url, corp_id, agent_id, secret)
        body = self._build_body(config, event, user_id, agent_id)
        token = await self._token_for(client, cache_key, base_url, corp_id, secret)
        errcode = await self._send_message(client, base_url, token, body)
        if errcode != 0:
            self._tokens.pop(cache_key, None)
            token = await self._token_for(client, cache_key, base_url, corp_id, secret, force=True)
            errcode = await self._send_message(client, base_url, token, body)
            if errcode != 0:
                self._tokens.pop(cache_key, None)
                raise DeliveryError("通知服务拒绝了请求，请检查渠道配置")

    @staticmethod
    def _build_body(config, event, user_id, agent_id):
        base = {"touser": user_id, "agentid": agent_id}
        if not card_enabled(config):
            return {**base, "msgtype": "text", "text": {"content": "\n".join(message_lines(event))}}
        rows = event_rows(event)
        heading = message_lines(event)[0]
        if valid_http_url(event.room_url):
            cover = trusted_cover_url(event.cover_url)
            if cover:
                description = "\n".join(f"{label}：{value}" for label, value in rows)
                return {
                    **base,
                    "msgtype": "news",
                    "news": {"articles": [{
                        "title": truncate_utf8(f"{heading}｜{event.alias or event.streamer_name or '直播通知'}", 128),
                        "description": truncate_utf8(description, 512),
                        "url": event.room_url,
                        "picurl": cover,
                    }]},
                }
            gray = " / ".join(
                html.escape(str(value)) for label, value in rows
                if label in {"平台", "时间"} and value
            )
            normal = " · ".join(
                html.escape(str(value)) for label, value in rows
                if label in {"主播", "标题", "分区"} and value
            )
            return {
                **base,
                "msgtype": "textcard",
                "textcard": {
                    "title": truncate_utf8(heading, 64),
                    "description": f'<div class="gray">{gray}</div><div class="normal">{normal}</div>',
                    "url": event.room_url,
                    "btntxt": "进入直播间",
                },
            }
        return {**base, "msgtype": "text", "text": {"content": "\n".join(message_lines(event))}}
