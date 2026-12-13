"""Run MAC adapter CLI commands and parse JSON stdout."""

from __future__ import annotations

import asyncio
import json
import logging
from pathlib import Path
from typing import Any

from mac_protocol.manifest import MacManifest, load_manifest

from app.core.config import settings

logger = logging.getLogger(__name__)


class AdapterError(RuntimeError):
    def __init__(self, message: str, *, stdout: str = "", stderr: str = "", code: int | None = None):
        super().__init__(message)
        self.stdout = stdout
        self.stderr = stderr
        self.code = code


class AdapterHost:
    def __init__(self, mac_root: str | Path, manifest: MacManifest | None = None) -> None:
        self.root = Path(mac_root).expanduser().resolve()
        self.manifest = manifest or load_manifest(self.root)

    @classmethod
    def from_path(cls, path: str | Path) -> AdapterHost:
        root = Path(path).expanduser().resolve()
        if not (root / "mac.yaml").exists():
            raise FileNotFoundError(f"mac.yaml not found in {root}")
        return cls(root)

    async def run(self, *args: str, timeout: float | None = None) -> Any:
        if self.manifest.adapter.kind != "cli":
            raise AdapterError(f"Unsupported adapter kind: {self.manifest.adapter.kind}")
        cmd = list(self.manifest.adapter.command) + list(args)
        cwd = self.manifest.adapter.cwd or str(self.root)
        timeout = timeout or float(
            self.manifest.adapter.timeout_seconds or settings.adapter_timeout_seconds
        )
        logger.debug("adapter cmd: %s cwd=%s", cmd, cwd)
        try:
            proc = await asyncio.create_subprocess_exec(
                *cmd,
                cwd=cwd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            stdout_b, stderr_b = await asyncio.wait_for(proc.communicate(), timeout=timeout)
        except TimeoutError as e:
            raise AdapterError(f"Adapter timed out after {timeout}s: {' '.join(cmd)}") from e
        except FileNotFoundError as e:
            raise AdapterError(f"Adapter command not found: {cmd[0]}") from e

        stdout = stdout_b.decode("utf-8", errors="replace")
        stderr = stderr_b.decode("utf-8", errors="replace")
        if proc.returncode != 0:
            raise AdapterError(
                f"Adapter failed ({proc.returncode}): {stderr or stdout}",
                stdout=stdout,
                stderr=stderr,
                code=proc.returncode,
            )
        text = stdout.strip()
        if not text:
            return None
        # Some commands may print logs before JSON — take last JSON line/object
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            for line in reversed(text.splitlines()):
                line = line.strip()
                if line.startswith("{") or line.startswith("["):
                    try:
                        return json.loads(line)
                    except json.JSONDecodeError:
                        continue
            raise AdapterError("Adapter stdout is not valid JSON", stdout=stdout, stderr=stderr)

    async def info(self) -> Any:
        return await self.run("info")

    async def providers(self) -> dict[str, Any]:
        return await self.run("providers")

    async def sessions(self) -> list[dict[str, Any]]:
        data = await self.run("sessions")
        return list(data or [])

    async def snapshot(self, session_id: str) -> dict[str, Any]:
        return await self.run("snapshot", session_id)

    async def events(self, session_id: str, *, since: str | None = None) -> list[dict[str, Any]]:
        args = ["events", session_id]
        if since:
            args.extend(["--since", since])
        data = await self.run(*args)
        return list(data or [])

    async def workspace_tree(self, session_id: str, *, max_depth: int = 8) -> dict[str, Any]:
        return await self.run("workspace", "tree", session_id, "--max-depth", str(max_depth))

    async def workspace_file(self, session_id: str, path: str) -> dict[str, Any]:
        return await self.run("workspace", "file", session_id, path)

    async def start_session(
        self,
        goal: str,
        *,
        max_rounds: int | None = None,
        provider: str | None = None,
        model: str | None = None,
        task_id: str | None = None,
    ) -> dict[str, Any]:
        args = ["start", "--goal", goal]
        if max_rounds is not None:
            args.extend(["--max-rounds", str(max_rounds)])
        if provider:
            args.extend(["--provider", provider])
        if model:
            args.extend(["--model", model])
        if task_id:
            args.extend(["--task-id", task_id])
        return await self.run(*args, timeout=max(timeout_for_start(), float(settings.adapter_timeout_seconds)))

    async def resume_session(
        self,
        session_id: str,
        *,
        max_rounds: int | None = None,
        provider: str | None = None,
    ) -> dict[str, Any]:
        args = ["resume", session_id]
        if max_rounds is not None:
            args.extend(["--max-rounds", str(max_rounds)])
        if provider:
            args.extend(["--provider", provider])
        return await self.run(*args, timeout=max(timeout_for_start(), float(settings.adapter_timeout_seconds)))

    async def stop_session(self, session_id: str, *, reason: str | None = None) -> dict[str, Any]:
        args = ["stop", session_id]
        if reason:
            args.extend(["--reason", reason])
        return await self.run(*args, timeout=30.0)


def timeout_for_start() -> float:
    # start waits briefly for session dir; keep under 30s typically
    return 30.0
