"""Aggregate v1 routes."""

from __future__ import annotations

import asyncio
import json
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession
from sse_starlette.sse import EventSourceResponse

from app.api.v1.schemas import (
    BrowseRequest,
    DirEntry,
    MacOut,
    MacRegisterRequest,
    ResumeSessionRequest,
    StartSessionRequest,
)
from app.core.config import settings
from app.core.db import get_db
from app.mac.adapter_host import AdapterError
from app.services.mac_service import MacService

router = APIRouter(prefix="/api/v1")


def _mac_out(mac, *, include_manifest: bool = True) -> MacOut:
    manifest = None
    capabilities = None
    try:
        data = json.loads(mac.manifest_json or "{}")
        manifest = data if include_manifest else None
        capabilities = data.get("capabilities")
    except json.JSONDecodeError:
        pass
    return MacOut(
        id=mac.id,
        name=mac.name,
        type=mac.type,
        path=mac.path,
        description=mac.description,
        capabilities=capabilities,
        manifest=manifest,
    )


def _http_from_adapter(exc: AdapterError) -> HTTPException:
    return HTTPException(status_code=502, detail=str(exc))


@router.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/stats")
async def stats(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    return await MacService(db).stats()


@router.post("/browse", response_model=list[DirEntry])
async def browse(body: BrowseRequest) -> list[DirEntry]:
    """List directory entries to help pick a MAC root."""
    root = Path(body.path).expanduser().resolve()
    if not root.exists() or not root.is_dir():
        raise HTTPException(status_code=404, detail=f"Directory not found: {root}")
    entries: list[DirEntry] = []
    try:
        children = sorted(root.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    # parent link
    if root.parent != root:
        entries.append(
            DirEntry(name="..", path=str(root.parent), type="directory", has_mac_yaml=False)
        )
    for child in children:
        if child.name.startswith(".") and child.name not in {".workspace"}:
            continue
        entries.append(
            DirEntry(
                name=child.name,
                path=str(child.resolve()),
                type="directory" if child.is_dir() else "file",
                has_mac_yaml=child.is_dir() and (child / "mac.yaml").exists(),
            )
        )
    return entries


@router.get("/macs", response_model=list[MacOut])
async def list_macs(db: AsyncSession = Depends(get_db)) -> list[MacOut]:
    macs = await MacService(db).list_macs()
    return [_mac_out(m) for m in macs]


@router.post("/macs", response_model=MacOut)
async def register_mac(body: MacRegisterRequest, db: AsyncSession = Depends(get_db)) -> MacOut:
    svc = MacService(db)
    try:
        mac = await svc.register(body.path)
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    return _mac_out(mac)


@router.get("/macs/{mac_id}", response_model=MacOut)
async def get_mac(mac_id: str, db: AsyncSession = Depends(get_db)) -> MacOut:
    try:
        mac = await MacService(db).get_mac_or_raise(mac_id)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    return _mac_out(mac)


@router.delete("/macs/{mac_id}")
async def delete_mac(mac_id: str, db: AsyncSession = Depends(get_db)) -> dict[str, bool]:
    try:
        await MacService(db).unregister(mac_id)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    return {"ok": True}


@router.get("/macs/{mac_id}/sessions")
async def list_sessions(mac_id: str, db: AsyncSession = Depends(get_db)) -> list[dict[str, Any]]:
    svc = MacService(db)
    try:
        mac = await svc.get_mac_or_raise(mac_id)
        sessions = await svc.host_for(mac).sessions()
        await svc.refresh_session_index(mac, sessions)
        return sessions
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except AdapterError as e:
        raise _http_from_adapter(e) from e


@router.get("/macs/{mac_id}/providers")
async def list_providers(mac_id: str, db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    svc = MacService(db)
    try:
        mac = await svc.get_mac_or_raise(mac_id)
        return await svc.host_for(mac).providers()
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except AdapterError as e:
        raise _http_from_adapter(e) from e


@router.post("/macs/{mac_id}/sessions")
async def start_session(
    mac_id: str, body: StartSessionRequest, db: AsyncSession = Depends(get_db)
) -> dict[str, Any]:
    svc = MacService(db)
    try:
        mac = await svc.get_mac_or_raise(mac_id)
        return await svc.host_for(mac).start_session(
            body.goal,
            max_rounds=body.max_rounds,
            provider=body.provider,
            model=body.model,
            task_id=body.task_id,
        )
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except AdapterError as e:
        raise _http_from_adapter(e) from e


@router.post("/macs/{mac_id}/sessions/{session_id}/resume")
async def resume_session(
    mac_id: str,
    session_id: str,
    body: ResumeSessionRequest | None = None,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    body = body or ResumeSessionRequest()
    svc = MacService(db)
    try:
        mac = await svc.get_mac_or_raise(mac_id)
        return await svc.host_for(mac).resume_session(
            session_id, max_rounds=body.max_rounds, provider=body.provider
        )
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except AdapterError as e:
        raise _http_from_adapter(e) from e


@router.post("/macs/{mac_id}/sessions/{session_id}/stop")
async def stop_session(
    mac_id: str, session_id: str, db: AsyncSession = Depends(get_db)
) -> dict[str, Any]:
    svc = MacService(db)
    try:
        mac = await svc.get_mac_or_raise(mac_id)
        return await svc.host_for(mac).stop_session(session_id)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except AdapterError as e:
        raise _http_from_adapter(e) from e


@router.get("/macs/{mac_id}/sessions/{session_id}/snapshot")
async def get_snapshot(
    mac_id: str, session_id: str, db: AsyncSession = Depends(get_db)
) -> dict[str, Any]:
    svc = MacService(db)
    try:
        mac = await svc.get_mac_or_raise(mac_id)
        return await svc.host_for(mac).snapshot(session_id)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except AdapterError as e:
        raise _http_from_adapter(e) from e


@router.get("/macs/{mac_id}/sessions/{session_id}/events")
async def get_events(
    mac_id: str,
    session_id: str,
    since: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    svc = MacService(db)
    try:
        mac = await svc.get_mac_or_raise(mac_id)
        return await svc.host_for(mac).events(session_id, since=since)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except AdapterError as e:
        raise _http_from_adapter(e) from e


@router.get("/macs/{mac_id}/sessions/{session_id}/workspace/tree")
async def workspace_tree(
    mac_id: str,
    session_id: str,
    max_depth: int = Query(default=8, ge=1, le=20),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    svc = MacService(db)
    try:
        mac = await svc.get_mac_or_raise(mac_id)
        return await svc.host_for(mac).workspace_tree(session_id, max_depth=max_depth)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except AdapterError as e:
        raise _http_from_adapter(e) from e


@router.get("/macs/{mac_id}/sessions/{session_id}/workspace/file")
async def workspace_file(
    mac_id: str,
    session_id: str,
    path: str = Query(...),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    svc = MacService(db)
    try:
        mac = await svc.get_mac_or_raise(mac_id)
        return await svc.host_for(mac).workspace_file(session_id, path)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except AdapterError as e:
        raise _http_from_adapter(e) from e


@router.get("/macs/{mac_id}/sessions/{session_id}/workspace/download")
async def workspace_download(
    mac_id: str,
    session_id: str,
    path: str = Query(...),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """Download via adapter file meta (text) or direct filesystem when path known."""
    svc = MacService(db)
    try:
        mac = await svc.get_mac_or_raise(mac_id)
        host = svc.host_for(mac)
        snap = await host.snapshot(session_id)
        root = Path(snap["workspace_root"])
        target = (root / path).resolve()
        if not str(target).startswith(str(root.resolve())):
            raise HTTPException(status_code=400, detail="Invalid path")
        if not target.is_file():
            raise HTTPException(status_code=404, detail="File not found")
        data = target.read_bytes()
        return Response(
            content=data,
            media_type="application/octet-stream",
            headers={"Content-Disposition": f'attachment; filename="{target.name}"'},
        )
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except AdapterError as e:
        raise _http_from_adapter(e) from e


@router.get("/macs/{mac_id}/sessions/{session_id}/stream")
async def stream_session(
    mac_id: str, session_id: str, db: AsyncSession = Depends(get_db)
) -> EventSourceResponse:
    svc = MacService(db)
    try:
        mac = await svc.get_mac_or_raise(mac_id)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e

    host = svc.host_for(mac)
    interval = settings.sse_poll_interval_seconds

    async def gen():
        last_events_ts: str | None = None
        last_snap_hash: str | None = None
        while True:
            try:
                snap = await host.snapshot(session_id)
                snap_text = json.dumps(snap, ensure_ascii=False, sort_keys=True, default=str)
                if snap_text != last_snap_hash:
                    last_snap_hash = snap_text
                    yield {"event": "snapshot", "data": snap_text}
                events = await host.events(session_id, since=last_events_ts)
                if events:
                    last_events_ts = str(events[-1].get("timestamp") or last_events_ts)
                    yield {
                        "event": "events",
                        "data": json.dumps(events, ensure_ascii=False, default=str),
                    }
            except Exception as e:  # noqa: BLE001
                yield {"event": "error", "data": json.dumps({"message": str(e)})}
            await asyncio.sleep(interval)

    return EventSourceResponse(gen())
