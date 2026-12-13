"""Shared status enumerations for MAC protocol."""

from __future__ import annotations

from enum import Enum


class ClusterStatus(str, Enum):
    CREATING = "Creating"
    RUNNING = "Running"
    PAUSED = "Paused"
    COMPLETED = "Completed"
    FAILED = "Failed"
    CANCELLED = "Cancelled"


class AgentStatus(str, Enum):
    IDLE = "Idle"
    PENDING = "Pending"
    RUNNING = "Running"
    WAITING = "Waiting"
    REVIEW = "Review"
    COMPLETED = "Completed"
    FAILED = "Failed"
    PAUSED = "Paused"
    CANCELLED = "Cancelled"


class TaskStatus(str, Enum):
    PENDING = "Pending"
    RUNNING = "Running"
    COMPLETED = "Completed"
    FAILED = "Failed"
    CANCELLED = "Cancelled"
    BLOCKED = "Blocked"


class ChecklistStatus(str, Enum):
    PENDING = "Pending"
    IN_PROGRESS = "InProgress"
    COMPLETED = "Completed"
    BLOCKED = "Blocked"
    REVIEW = "Review"


class EventSource(str, Enum):
    SYSTEM = "system"
    AGENT = "agent"
    HUMAN = "human"
