from datetime import UTC, datetime
from enum import StrEnum


class Platform(StrEnum):
    BILIBILI = "bilibili"
    HUYA = "huya"
    DOUYU = "douyu"
    DOUYIN = "douyin"


class LiveStatus(StrEnum):
    UNKNOWN = "unknown"
    LIVE = "live"
    OFFLINE = "offline"


class HealthStatus(StrEnum):
    HEALTHY = "healthy"
    DEGRADED = "degraded"
    AUTH_REQUIRED = "auth_required"


class FetchOutcome(StrEnum):
    OK = "ok"
    AUTH_REQUIRED = "auth_required"
    RATE_LIMITED = "rate_limited"
    NOT_FOUND = "not_found"
    NETWORK_ERROR = "network_error"
    PARSE_ERROR = "parse_error"


class ChannelType(StrEnum):
    WECOM = "wecom"
    WECOM_APP = "wecom_app"
    FEISHU = "feishu"
    DINGTALK = "dingtalk"
    TELEGRAM = "telegram"
    KOOK = "kook"
    WEBHOOK = "webhook"
    SMTP = "smtp"


class EventType(StrEnum):
    ONLINE = "stream_online"
    OFFLINE = "stream_offline"
    TITLE_CHANGED = "title_changed"
    MONITOR_ALERT = "monitor_alert"
    TEST = "test"


def utc_now() -> datetime:
    return datetime.now(UTC)
