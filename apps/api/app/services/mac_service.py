"""MAC registry and session proxy service."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from mac_protocol.manifest import load_manifest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import MacRecord, SessionIndex
from app.mac.adapter_host import AdapterError, AdapterHost


class MacService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def list_macs(self) -> list[MacRecord]:
        result = await self.db.execute(select(MacRecord).order_by(MacRecord.created_at.desc()))
        return list(result.scalars().all())

    async def get_mac(self, mac_id: str) -> MacRecord | None:
        return await self.db.get(MacRecord, mac_id)

    async def get_mac_or_raise(self, mac_id: str) -> MacRecord:
        mac = await self.get_mac(mac_id)
        if not mac:
            raise KeyError(f"MAC not found: {mac_id}")
        return mac

    def host_for(self, mac: MacRecord) -> AdapterHost:
        return AdapterHost.from_path(mac.path)

    async def register(self, path: str) -> MacRecord:
        root = Path(path).expanduser().resolve()
        if not root.is_dir():
            raise FileNotFoundError(f"Directory not found: {root}")
        manifest = load_manifest(root)
        host = AdapterHost(root, manifest)
        try:
            info = await host.info()
        except AdapterError:
            # Fall back to manifest file if adapter info fails
            info = manifest.model_dump()

        mac_id = str(info.get("id") or manifest.id)
        existing = await self.db.execute(select(MacRecord).where(MacRecord.path == str(root)))
        by_path = existing.scalar_one_or_none()
        if by_path and by_path.id != mac_id:
            await self.db.delete(by_path)

        record = await self.get_mac(mac_id)
        payload = {
            "id": mac_id,
            "name": str(info.get("name") or manifest.name),
            "type": str(info.get("type") or manifest.type),
            "path": str(root),
            "description": info.get("description") or manifest.description,
            "manifest_json": json.dumps(manifest.model_dump(), ensure_ascii=False),
        }
        if record:
            for k, v in payload.items():
                setattr(record, k, v)
        else:
            # also replace same id different path
            record = MacRecord(**payload)
            self.db.add(record)
        await self.db.commit()
        await self.db.refresh(record)
        return record

    async def unregister(self, mac_id: str) -> None:
        mac = await self.get_mac_or_raise(mac_id)
        await self.db.delete(mac)
        await self.db.commit()

    async def refresh_session_index(self, mac: MacRecord, sessions: list[dict[str, Any]]) -> None:
        # simple replace for this mac
        existing = await self.db.execute(select(SessionIndex).where(SessionIndex.mac_id == mac.id))
        for row in existing.scalars().all():
            await self.db.delete(row)
        for s in sessions:
            self.db.add(
                SessionIndex(
                    mac_id=mac.id,
                    session_id=str(s.get("id")),
                    status=s.get("status"),
                    goal=s.get("goal"),
                    path=s.get("path"),
                )
            )
        await self.db.commit()

    async def stats(self) -> dict[str, Any]:
        macs = await self.list_macs()
        status_counts: dict[str, int] = {}
        session_total = 0
        for mac in macs:
            try:
                sessions = await self.host_for(mac).sessions()
            except AdapterError:
                sessions = []
            session_total += len(sessions)
            for s in sessions:
                st = str(s.get("status") or "Unknown")
                status_counts[st] = status_counts.get(st, 0) + 1
        return {
            "mac_count": len(macs),
            "session_count": session_total,
            "status_counts": status_counts,
            "macs": [
                {"id": m.id, "name": m.name, "type": m.type, "path": m.path} for m in macs
            ],
        }
