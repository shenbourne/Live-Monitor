from app.crypto import SecretBox
from app.db import Database, get_settings


def test_secret_box_persists_key_and_roundtrips(tmp_path):
    encrypted = SecretBox(tmp_path).encrypt("secret example")
    assert (tmp_path / ".secret_key").exists()
    assert encrypted != "secret example"
    assert SecretBox(tmp_path).decrypt(encrypted) == "secret example"


def test_secret_mask_and_preserve_sentinel():
    assert SecretBox.mask("abcdef1234") == "已配置 (****1234)"
    for value in ("", None, "****1234", "已配置 (****1234)"):
        assert SecretBox.is_masked_or_empty(value)


async def test_db_init_creates_all_tables_and_defaults_idempotently(tmp_path):
    db = Database(tmp_path / "test.db")
    await db.init()
    await db.init()
    assert (await db.fetchone("PRAGMA journal_mode"))["journal_mode"] == "wal"
    assert (await db.fetchone("PRAGMA foreign_keys"))["foreign_keys"] == 1
    assert {row["name"] for row in await db.fetchall("SELECT name FROM sqlite_schema WHERE type='table'")} >= {
        "streamers", "notification_channels", "streamer_channels", "live_sessions",
        "notification_logs", "platform_settings", "platform_runtime", "app_settings",
    }
    assert {row["platform"]: row["poll_interval"] for row in await db.fetchall("SELECT * FROM platform_settings")} == {
        "bilibili": 60, "huya": 60, "douyu": 60, "douyin": 120,
    }


async def test_db_init_backfills_global_poll_settings_without_overwriting_existing_values(tmp_path):
    db = Database(tmp_path / "test.db")
    await db.init()
    await db.execute("DELETE FROM app_settings WHERE key IN ('poll_interval', 'request_timeout')")
    await db.execute("UPDATE app_settings SET value='4' WHERE key='offline_confirmations'")
    await db.init()
    async with db.connect() as connection:
        settings = await get_settings(connection)
    assert (settings["poll_interval"], settings["request_timeout"], settings["offline_confirmations"]) == (60, 10, 4)

    await db.execute("UPDATE app_settings SET value='30' WHERE key='poll_interval'")
    await db.execute("UPDATE app_settings SET value='12' WHERE key='request_timeout'")
    await db.init()
    async with db.connect() as connection:
        settings = await get_settings(connection)
    assert (settings["poll_interval"], settings["request_timeout"], settings["offline_confirmations"]) == (30, 12, 4)
