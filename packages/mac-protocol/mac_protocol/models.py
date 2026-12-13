"""Core MAC snapshot and event models."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from mac_protocol.enums import (
    AgentStatus,
    ChecklistStatus,
    ClusterStatus,
    EventSource,
    TaskStatus,
)


class AgentInfo(BaseModel):
    id: str
    name: str
    role: str
    team_id: str | None = None
    is_main: bool = False
    status: AgentStatus = AgentStatus.IDLE
    current_task: str | None = None
    model_provider: str | None = None
    model_name: str | None = None
    runtime: str | None = None
    started_at: datetime | str | None = None
    last_active_at: datetime | str | None = None
    input_artifacts: list[str] = Field(default_factory=list)
    output_artifacts: list[str] = Field(default_factory=list)
    extensions: dict[str, Any] = Field(default_factory=dict)


class TeamInfo(BaseModel):
    id: str
    name: str
    goal: str | None = None
    status: AgentStatus = AgentStatus.IDLE
    leader_agent_id: str | None = None
    agents: list[AgentInfo] = Field(default_factory=list)
    extensions: dict[str, Any] = Field(default_factory=dict)


class TaskInfo(BaseModel):
    id: str
    name: str
    description: str | None = None
    round_id: int | str | None = None
    stage: str | None = None
    assignee_agent_id: str | None = None
    assignee_team_id: str | None = None
    status: TaskStatus = TaskStatus.PENDING
    priority: int | None = None
    attempt: int | None = None
    created_at: datetime | str | None = None
    completed_at: datetime | str | None = None
    inputs: list[str] = Field(default_factory=list)
    outputs: list[str] = Field(default_factory=list)
    extensions: dict[str, Any] = Field(default_factory=dict)


class RoundInfo(BaseModel):
    id: str
    index: int
    goal: str | None = None
    status: ClusterStatus | str = ClusterStatus.RUNNING
    review_result: str | None = None
    started_at: datetime | str | None = None
    ended_at: datetime | str | None = None
    task_ids: list[str] = Field(default_factory=list)
    extensions: dict[str, Any] = Field(default_factory=dict)


class ChecklistItem(BaseModel):
    id: str
    description: str
    status: ChecklistStatus = ChecklistStatus.PENDING
    acceptance_criteria: str | None = None
    evidence: str | None = None
    verified_by: str | None = None
    updated_at: datetime | str | None = None
    extensions: dict[str, Any] = Field(default_factory=dict)


class ClusterSnapshot(BaseModel):
    id: str
    name: str
    type: str = "Custom"
    goal: str | None = None
    status: ClusterStatus = ClusterStatus.RUNNING
    current_round: int = 0
    max_rounds: int | None = None
    main_agent: AgentInfo | None = None
    teams: list[TeamInfo] = Field(default_factory=list)
    tasks: list[TaskInfo] = Field(default_factory=list)
    rounds: list[RoundInfo] = Field(default_factory=list)
    checklist: list[ChecklistItem] = Field(default_factory=list)
    workspace_root: str
    deliverables_path: str | None = None
    updated_at: datetime | str | None = None
    extensions: dict[str, Any] = Field(default_factory=dict)


class SessionSummary(BaseModel):
    id: str
    name: str | None = None
    goal: str | None = None
    status: ClusterStatus = ClusterStatus.RUNNING
    current_round: int = 0
    max_rounds: int | None = None
    path: str
    updated_at: datetime | str | None = None
    created_at: datetime | str | None = None


class EventEnvelope(BaseModel):
    id: str
    type: str
    timestamp: datetime | str
    cluster_id: str | None = None
    round_id: int | str | None = None
    team_id: str | None = None
    agent_id: str | None = None
    task_id: str | None = None
    payload: dict[str, Any] = Field(default_factory=dict)
    source: EventSource = EventSource.SYSTEM


class WorkspaceTreeNode(BaseModel):
    name: str
    path: str
    type: str  # file | directory
    size: int | None = None
    modified_at: datetime | str | None = None
    children: list[WorkspaceTreeNode] | None = None


class WorkspaceFileMeta(BaseModel):
    path: str
    name: str
    size: int
    mime: str | None = None
    modified_at: datetime | str | None = None
    encoding: str | None = "utf-8"
    text: str | None = None
    binary: bool = False


class StartSessionResult(BaseModel):
    session_id: str
    path: str
    pid: int | None = None
    status: ClusterStatus = ClusterStatus.RUNNING
