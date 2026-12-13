"""Request/response DTOs for MACC API."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class MacRegisterRequest(BaseModel):
    path: str = Field(..., description="Absolute path to MAC project directory")


class MacOut(BaseModel):
    id: str
    name: str
    type: str
    path: str
    description: str | None = None
    capabilities: dict[str, Any] | None = None
    manifest: dict[str, Any] | None = None


class StartSessionRequest(BaseModel):
    goal: str
    max_rounds: int | None = None
    provider: str | None = None
    model: str | None = None
    task_id: str | None = None


class ResumeSessionRequest(BaseModel):
    max_rounds: int | None = None
    provider: str | None = None


class BrowseRequest(BaseModel):
    path: str = Field(..., description="Directory path to list")


class DirEntry(BaseModel):
    name: str
    path: str
    type: str
    has_mac_yaml: bool = False
