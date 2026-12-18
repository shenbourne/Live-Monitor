import asyncio
import logging
from contextlib import asynccontextmanager

import httpx
from fastapi import APIRouter, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse

from .adapters.registry import AdapterRegistry
from .auth import Auth
from .config import AppConfig
from .crypto import SecretBox
from .db import Database, get_setting
from .monitor.scheduler import PollScheduler
from .monitor.state_machine import MonitorEngine
from .notifiers.dispatcher import NotificationDispatcher
from .routers import auth, channels, config_io, health, image_proxy, sessions, settings, streamers


def create_app(config: AppConfig | None = None, *, start_scheduler: bool = True) -> FastAPI:
    config = config or AppConfig()

    @asynccontextmanager
    async def lifespan(application):
        logging.getLogger("httpx").setLevel(logging.WARNING)
        logging.getLogger("httpcore").setLevel(logging.WARNING)
        db = Database(config.db_path)
        await db.init()
        async with db.connect() as connection:
            timeout_value = await get_setting(connection, "request_timeout")
        box = SecretBox(config.data_dir, config.env_secret_key)
        async with httpx.AsyncClient(follow_redirects=False) as client:
            state = application.state
            state.db, state.secret_box, state.client, state.config = db, box, client, config
            state.client.timeout = httpx.Timeout(timeout_value)
            state.settings_lock = asyncio.Lock()
            state.registry = AdapterRegistry(client)
            state.dispatcher = NotificationDispatcher(db, box, client)
            state.engine = MonitorEngine(db, box, state.registry, state.dispatcher)
            state.scheduler = PollScheduler(state.engine, db)
            state.auth = Auth(db, config, box)
            if start_scheduler:
                await state.scheduler.start()
            try:
                yield
            finally:
                await state.scheduler.stop()

    application = FastAPI(title="Live Monitor", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

    @application.middleware("http")
    async def guard_api(request, call_next):
        if request.url.path.startswith("/api/"):
            try:
                await request.app.state.auth.authorize(request)
            except HTTPException as error:
                response = JSONResponse({"detail": error.detail}, status_code=error.status_code)
            else:
                response = await call_next(request)
            response.headers["Cache-Control"] = "no-store"
            return response
        return await call_next(request)

    @application.exception_handler(RequestValidationError)
    async def invalid_request(_request, _error):
        return JSONResponse({"detail": "请求字段缺失、格式无效或超出允许范围"}, status_code=422)

    application.include_router(health.router)
    api = APIRouter(prefix="/api/v1")
    for module in (auth, streamers, channels, sessions, settings, config_io, image_proxy):
        api.include_router(module.router)
    application.include_router(api)

    @application.api_route("/{path:path}", methods=["GET", "HEAD"])
    async def serve_frontend(path: str, request: Request):
        if path == "api" or path.startswith("api/"):
            raise HTTPException(404, "接口不存在")
        static = config.static_dir.resolve()
        file = (static / path).resolve()
        if file.is_relative_to(static) and file.is_file():
            return FileResponse(file)
        index = static / "index.html"
        if file.is_relative_to(static) and index.is_file() and not path.startswith("assets/"):
            return FileResponse(index, headers={"Cache-Control": "no-cache"})
        raise HTTPException(404, "页面或资源不存在")

    return application


app = create_app()


def run():
    import uvicorn

    config = AppConfig()
    uvicorn.run(app, host="0.0.0.0", port=config.port, log_level=config.log_level, access_log=False)


if __name__ == "__main__":
    run()
