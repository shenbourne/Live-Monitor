import json
from contextlib import asynccontextmanager
from pathlib import Path

import aiosqlite

from .models import Platform

DEFAULT_SETTINGS = {
    "poll_interval": 60,
    "request_timeout": 10,
    "online_confirmations": 1,
    "offline_confirmations": 2,
    "startup_silent_first_poll": True,
    "notify_on_initial_live": False,
    "notify_title_changed": False,
}

SCHEMA = """
CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY);
CREATE TABLE IF NOT EXISTS streamers (
    id INTEGER PRIMARY KEY AUTOINCREMENT, platform TEXT NOT NULL, room_id TEXT NOT NULL,
    room_url TEXT NOT NULL, nickname TEXT, alias TEXT, group_name TEXT,
    enabled INTEGER NOT NULL DEFAULT 1, notify_enabled INTEGER NOT NULL DEFAULT 1,
    live_status TEXT NOT NULL DEFAULT 'unknown', health_status TEXT NOT NULL DEFAULT 'healthy',
    consecutive_online_hits INTEGER NOT NULL DEFAULT 0,
    consecutive_offline_hits INTEGER NOT NULL DEFAULT 0,
    consecutive_failures INTEGER NOT NULL DEFAULT 0, alert_sent INTEGER NOT NULL DEFAULT 0,
    resume_pending INTEGER NOT NULL DEFAULT 0, last_error TEXT, checked_at TEXT,
    title TEXT, category TEXT, cover_url TEXT, avatar_url TEXT, viewer_count INTEGER, live_started_at TEXT,
    UNIQUE(platform, room_id)
);
CREATE TABLE IF NOT EXISTS notification_channels (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, type TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1, events TEXT NOT NULL, config TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS streamer_channels (
    streamer_id INTEGER NOT NULL REFERENCES streamers(id) ON DELETE CASCADE,
    channel_id INTEGER NOT NULL REFERENCES notification_channels(id) ON DELETE CASCADE,
    PRIMARY KEY(streamer_id, channel_id)
);
CREATE TABLE IF NOT EXISTS live_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT, streamer_id INTEGER REFERENCES streamers(id) ON DELETE SET NULL,
    platform TEXT NOT NULL, room_id TEXT NOT NULL, streamer_name TEXT, title TEXT,
    started_at TEXT NOT NULL, ended_at TEXT, duration_seconds INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_session ON live_sessions(streamer_id) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS sessions_started ON live_sessions(started_at DESC);
CREATE TABLE IF NOT EXISTS notification_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, channel_id INTEGER REFERENCES notification_channels(id) ON DELETE SET NULL,
    channel_name TEXT NOT NULL, streamer_id INTEGER REFERENCES streamers(id) ON DELETE SET NULL,
    streamer_name TEXT, event_type TEXT NOT NULL, status TEXT NOT NULL, attempt INTEGER NOT NULL,
    duration_ms INTEGER NOT NULL, error_message TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS platform_settings (
    platform TEXT PRIMARY KEY, poll_interval INTEGER NOT NULL, max_backoff INTEGER NOT NULL DEFAULT 1800,
    cookie TEXT, user_agent TEXT
);
CREATE TABLE IF NOT EXISTS platform_runtime (
    platform TEXT PRIMARY KEY REFERENCES platform_settings(platform),
    health_status TEXT NOT NULL DEFAULT 'healthy', consecutive_auth_or_rate_errors INTEGER NOT NULL DEFAULT 0,
    backoff_until TEXT, alert_sent INTEGER NOT NULL DEFAULT 0, last_error TEXT
);
CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""


async def read_one(connection, sql, params=()):
    async with connection.execute(sql, params) as cursor:
        row = await cursor.fetchone()
    return dict(row) if row is not None else None


async def read_all(connection, sql, params=()):
    async with connection.execute(sql, params) as cursor:
        return [dict(row) for row in await cursor.fetchall()]


async def get_settings(connection):
    return {row["key"]: json.loads(row["value"]) for row in await read_all(connection, "SELECT * FROM app_settings")}


async def get_setting(connection, key):
    row = await read_one(connection, "SELECT value FROM app_settings WHERE key=?", (key,))
    return json.loads(row["value"]) if row is not None else DEFAULT_SETTINGS[key]


async def set_setting(connection, key, value):
    await connection.execute(
        "INSERT INTO app_settings VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        (key, json.dumps(value)),
    )


async def update_row(connection, table, column, identifier, values):
    if values:
        assignments = ", ".join(f"{key}=?" for key in values)
        await connection.execute(
            f"UPDATE {table} SET {assignments} WHERE {column}=?", (*values.values(), identifier)
        )


class Database:
    def __init__(self, db_path: Path):
        self.path = db_path

    @asynccontextmanager
    async def connect(self):
        async with aiosqlite.connect(self.path, timeout=10) as connection:
            connection.row_factory = aiosqlite.Row
            await connection.execute("PRAGMA foreign_keys=ON")
            yield connection

    @asynccontextmanager
    async def transaction(self):
        async with self.connect() as connection:
            await connection.execute("BEGIN IMMEDIATE")
            try:
                yield connection
                await connection.commit()
            except BaseException:
                await connection.rollback()
                raise

    async def init(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        async with self.connect() as connection:
            await connection.execute("PRAGMA journal_mode=WAL")
            await connection.executescript(SCHEMA)
            await connection.execute("INSERT OR IGNORE INTO schema_version VALUES (1)")
            for platform in Platform:
                await connection.execute(
                    "INSERT OR IGNORE INTO platform_settings(platform, poll_interval) VALUES (?, ?)",
                    (platform, 120 if platform == Platform.DOUYIN else 60),
                )
                await connection.execute("INSERT OR IGNORE INTO platform_runtime(platform) VALUES (?)", (platform,))
            await connection.executemany(
                "INSERT OR IGNORE INTO app_settings VALUES (?, ?)",
                [(key, json.dumps(value)) for key, value in DEFAULT_SETTINGS.items()],
            )
            await connection.commit()

    async def fetchone(self, sql, params=()):
        async with self.connect() as connection:
            return await read_one(connection, sql, params)

    async def fetchall(self, sql, params=()):
        async with self.connect() as connection:
            return await read_all(connection, sql, params)

    async def execute(self, sql, params=()):
        async with self.transaction() as connection:
            cursor = await connection.execute(sql, params)
            return cursor.lastrowid
