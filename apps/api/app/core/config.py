"""Application settings."""

from __future__ import annotations

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

MACC_ROOT = Path(__file__).resolve().parents[4]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="MACC_",
        env_file=str(MACC_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = f"sqlite+aiosqlite:///{MACC_ROOT / 'macc.db'}"
    workspace_root: str = str(MACC_ROOT / "workspaces")
    api_host: str = "0.0.0.0"
    api_port: int = 8010
    cors_origins: str = "http://localhost:12005,http://127.0.0.1:12005"
    api_key: str = ""
    adapter_timeout_seconds: int = 120
    sse_poll_interval_seconds: float = 2.0

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
