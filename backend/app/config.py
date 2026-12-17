import os
from dataclasses import dataclass, field
from pathlib import Path


@dataclass(frozen=True)
class AppConfig:
    data_dir: Path = field(default_factory=lambda: Path(os.getenv("DATA_DIR", "/data")))
    env_secret_key: str | None = field(default_factory=lambda: os.getenv("APP_SECRET_KEY") or None, repr=False)
    env_access_password: str | None = field(default_factory=lambda: os.getenv("APP_ACCESS_PASSWORD") or None, repr=False)
    port: int = field(default_factory=lambda: int(os.getenv("PORT", "8080")))
    log_level: str = field(default_factory=lambda: os.getenv("LOG_LEVEL", "info"))
    static_dir: Path = field(default_factory=lambda: Path(os.getenv(
        "STATIC_DIR", str(Path(__file__).resolve().parents[2] / "frontend" / "dist")
    )))

    @property
    def db_path(self) -> Path:
        return self.data_dir / "live_monitor.db"

    @property
    def secret_key_path(self) -> Path:
        return self.data_dir / ".secret_key"
