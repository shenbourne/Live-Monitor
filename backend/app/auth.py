import asyncio
import hmac
import json
import secrets
from urllib.parse import urlsplit

from cryptography.fernet import InvalidToken
from fastapi import HTTPException

from .crypto import token_digest, verify_password

SESSION_COOKIE = "live_monitor_session"
SESSION_AGE = 7 * 24 * 3600
TOKEN_ROUTES = {"/api/v1/status/summary", "/api/v1/streamers"}
PUBLIC_ROUTES = {("GET", "/api/v1/auth/me"), ("POST", "/api/v1/auth/login")}
SIGNED_IMAGE_ROUTE = "/api/v1/proxy/image"


class Auth:
    def __init__(self, db, config, secret_box):
        self.db = db
        self.config = config
        self.secret_box = secret_box

    async def password_state(self):
        if self.config.env_access_password:
            return "env", self.config.env_access_password
        row = await self.db.fetchone("SELECT value FROM app_settings WHERE key='password_hash'")
        if row:
            return "ui", json.loads(row["value"])
        return "ui", None

    @staticmethod
    def fingerprint(source, password):
        return token_digest(f"{source}:{password}")

    async def verify(self, password):
        source, stored = await self.password_state()
        if not stored:
            return None
        if source == "env":
            valid = hmac.compare_digest(password.encode(), stored.encode())
        else:
            valid = await asyncio.to_thread(verify_password, password, stored)
        if not valid:
            return None
        return self.secret_box.encrypt(f"{self.fingerprint(source, stored)}:{secrets.token_urlsafe(24)}")

    def valid_session(self, token, source, stored):
        if not token or not stored:
            return False
        try:
            proof, _, nonce = self.secret_box.fernet.decrypt(token.encode(), ttl=SESSION_AGE).partition(b":")
        except InvalidToken:
            return False
        return bool(nonce) and hmac.compare_digest(proof, self.fingerprint(source, stored).encode())

    def authenticated(self, request, source, stored):
        authorization = request.headers.get("authorization")
        if authorization is not None:
            scheme, _, token = authorization.partition(" ")
            return scheme.lower() == "bearer" and self.valid_session(token, source, stored)
        return not stored or self.valid_session(request.cookies.get(SESSION_COOKIE), source, stored)

    async def authorize(self, request):
        if (request.method, request.url.path) == ("GET", SIGNED_IMAGE_ROUTE):
            return
        authorization = request.headers.get("authorization")
        if authorization is not None:
            scheme, _, token = authorization.partition(" ")
            if scheme.lower() != "bearer" or not token:
                raise HTTPException(401, "API Token 无效")
            source, stored = await self.password_state()
            if self.valid_session(token, source, stored):
                return
            token_row = await self.db.fetchone("SELECT value FROM app_settings WHERE key='api_token_hash'")
            if not token_row or not hmac.compare_digest(token_digest(token), json.loads(token_row["value"])):
                raise HTTPException(401, "API Token 无效")
            if request.method != "GET" or request.url.path not in TOKEN_ROUTES:
                raise HTTPException(403, "此 API Token 仅允许读取直播状态与主播列表")
            return
        if (request.method, request.url.path) == ("POST", "/api/v1/auth/login"):
            media_type = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
            if media_type == "application/json":
                return
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            origin = request.headers.get("origin")
            if request.headers.get("sec-fetch-site") == "cross-site" or (
                origin and urlsplit(origin).netloc != request.headers.get("host")
            ):
                raise HTTPException(403, "来源校验失败")
        if (request.method, request.url.path) in PUBLIC_ROUTES:
            return
        source, stored = await self.password_state()
        if not self.authenticated(request, source, stored):
            raise HTTPException(401, "请先登录")
