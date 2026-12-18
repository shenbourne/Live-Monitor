from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field

from ..auth import SESSION_AGE, SESSION_COOKIE

router = APIRouter(prefix="/auth")


class LoginInput(BaseModel):
    password: str = Field(max_length=1024, repr=False)


@router.get("/me")
async def auth_me(request: Request):
    auth = request.app.state.auth
    source, stored = await auth.password_state()
    return {
        "password_enabled": bool(stored), "password_managed_by_env": source == "env",
        "authenticated": auth.authenticated(request, source, stored),
    }


@router.post("/login")
async def login(payload: LoginInput, request: Request, response: Response):
    token = await request.app.state.auth.verify(payload.password)
    if not token:
        raise HTTPException(401, "访问密码错误或尚未启用")
    response.set_cookie(
        SESSION_COOKIE, token, max_age=SESSION_AGE, httponly=True, samesite="strict",
        secure=request.url.scheme == "https", path="/",
    )
    return {"authenticated": True, "token": token, "expires_in": SESSION_AGE}


@router.post("/logout")
async def logout(request: Request, response: Response):
    response.delete_cookie(SESSION_COOKIE, httponly=True, secure=request.url.scheme == "https", samesite="strict", path="/")
    return {"authenticated": False}
