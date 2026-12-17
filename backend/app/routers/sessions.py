from fastapi import APIRouter, Query, Request

from ..models import Platform

router = APIRouter()


@router.get("/sessions")
async def sessions(
    request: Request, platform: Platform | None = None, streamer_id: int | None = None,
    limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0),
):
    filters, params = [], []
    if platform is not None:
        filters.append("platform=?")
        params.append(platform)
    if streamer_id is not None:
        filters.append("streamer_id=?")
        params.append(streamer_id)
    where = " WHERE " + " AND ".join(filters) if filters else ""
    return await request.app.state.db.fetchall(
        f"SELECT * FROM live_sessions{where} ORDER BY started_at DESC, id DESC LIMIT ? OFFSET ?",
        (*params, limit, offset),
    )
