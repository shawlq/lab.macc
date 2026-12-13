"""mac.yaml manifest models and loader."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Literal

import yaml
from pydantic import BaseModel, Field


class MacAdapterConfig(BaseModel):
    kind: Literal["cli", "python_module"] = "cli"
    command: list[str] = Field(default_factory=list)
    module: str | None = None
    cwd: str | None = None
    timeout_seconds: int = 60


class MacCapabilities(BaseModel):
    list_sessions: bool = True
    get_snapshot: bool = True
    get_events: bool = True
    workspace: bool = True
    start_session: bool = False
    resume_session: bool = False


class MacWorkspaceConfig(BaseModel):
    sessions_glob: str = ".workspace/task_*"


class MacManifest(BaseModel):
    api_version: str = "1"
    id: str
    name: str
    type: str = "Custom"
    description: str | None = None
    adapter: MacAdapterConfig
    capabilities: MacCapabilities = Field(default_factory=MacCapabilities)
    workspace: MacWorkspaceConfig = Field(default_factory=MacWorkspaceConfig)
    extensions: dict[str, Any] = Field(default_factory=dict)


def load_manifest(mac_root: str | Path) -> MacManifest:
    root = Path(mac_root).expanduser().resolve()
    path = root / "mac.yaml"
    if not path.exists():
        raise FileNotFoundError(f"mac.yaml not found in {root}")
    with path.open(encoding="utf-8") as f:
        data = yaml.safe_load(f) or {}
    return MacManifest.model_validate(data)


def find_mac_yaml(mac_root: str | Path) -> Path:
    root = Path(mac_root).expanduser().resolve()
    path = root / "mac.yaml"
    if not path.exists():
        raise FileNotFoundError(f"mac.yaml not found in {root}")
    return path
