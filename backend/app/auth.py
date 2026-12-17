import asyncio
import hmac
import secrets
from urllib.parse import urlsplit

from cryptography.fernet import InvalidToken
from fastapi import HTTPException

from .crypto import token_digest, verify_password

SESSION_COOKIE = "live_monitor_session"
SESSION_AGE = 7 * 24 * 3600
TOKEN_ROUTES = {"/api/v1/status/summary", "/api/v1/streamers"}
PUBLIC_ROUTES = {("GET", "/api/v1/auth/me"), ("POST", "/api/v1/auth/login")}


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
            import json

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

    def authenticated(self, request, source, stored):
        if not stored:
            return True
        cookie = request.cookies.get(SESSION_COOKIE)
        if not cookie:
            return False
        try:
            proof = self.secret_box.fernet.decrypt(cookie.encode(), ttl=SESSION_AGE).decode().split(":", 1)[0]
        except (InvalidToken, UnicodeError):
            return False
        return hmac.compare_digest(proof, self.fingerprint(source, stored))

    async def authorize(self, request):
        authorization = request.headers.get("authorization")
        if authorization is not None:
            scheme, _, token = authorization.partition(" ")
            token_row = await self.db.fetchone("SELECT value FROM app_settings WHERE key='api_token_hash'")
            if token_row:
                import json

                valid = hmac.compare_digest(token_digest(token), json.loads(token_row["value"]))
            else:
                valid = False
            if scheme.lower() != "bearer" or not valid:
                raise HTTPException(401, "API Token 无效")
            if request.method != "GET" or request.url.path not in TOKEN_ROUTES:
                raise HTTPException(403, "此 API Token 仅允许读取直播状态与主播列表")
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
