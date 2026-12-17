import asyncio

from fastapi import APIRouter, HTTPException, Request

router = APIRouter()


@router.get("/healthz")
async def health(request: Request):
    try:
        await asyncio.wait_for(request.app.state.db.fetchone("SELECT 1"), 3)
    except (TimeoutError, OSError):
        raise HTTPException(503, "数据库暂不可用") from None
    return {"status": "ok"}
