from datetime import datetime

from fastapi import APIRouter, HTTPException, Query, Request

from ..models import Platform

router = APIRouter()


def parse_range(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        raise HTTPException(422, "时间参数必须包含时区")
    return value


@router.get("/sessions")
async def sessions(
    request: Request,
    platform: Platform | None = None,
    streamer_id: int | None = None,
    start_at: datetime | None = Query(None),
    end_at: datetime | None = Query(None),
    from_: datetime | None = Query(None, alias="from"),
    to: datetime | None = Query(None),
    limit: int | None = Query(None, ge=1, le=2000),
    offset: int = Query(0, ge=0),
):
    start_at = parse_range(start_at or from_)
    end_at = parse_range(end_at or to)
    if start_at and end_at and start_at > end_at:
        raise HTTPException(422, "start_at 不能晚于 end_at")
    has_range = start_at is not None or end_at is not None
    if not has_range and limit is not None and limit > 500:
        raise HTTPException(422, "未指定时间范围时 limit 不能超过 500")
    effective_limit = limit if limit is not None else (500 if has_range else 100)
    filters, params = [], []
    if platform is not None:
        filters.append("platform=?")
        params.append(platform)
    if streamer_id is not None:
        filters.append("streamer_id=?")
        params.append(streamer_id)
    if end_at is not None:
        filters.append("datetime(started_at) <= datetime(?)")
        params.append(end_at.isoformat())
    if start_at is not None:
        filters.append("(ended_at IS NULL OR datetime(ended_at) >= datetime(?))")
        params.append(start_at.isoformat())
    where = " WHERE " + " AND ".join(filters) if filters else ""
    return await request.app.state.db.fetchall(
        f"SELECT * FROM live_sessions{where} ORDER BY datetime(started_at) DESC, id DESC LIMIT ? OFFSET ?",
        (*params, effective_limit, offset),
    )
