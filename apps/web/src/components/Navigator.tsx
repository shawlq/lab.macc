import { useMemo, useState } from "react";
import { useConsoleStore } from "../stores/consoleStore";
import { StatusBadge } from "./StatusBadge";
import { AddMacModal } from "./AddMacModal";
import { NewSessionModal } from "./NewSessionModal";

function groupSessions(sessions: { status: string }[]) {
  const groups = {
    Active: [] as typeof sessions,
    Completed: [] as typeof sessions,
    Failed: [] as typeof sessions,
    Other: [] as typeof sessions,
  };
  for (const s of sessions) {
    if (["Running", "Creating", "Paused"].includes(s.status)) groups.Active.push(s as never);
    else if (s.status === "Completed") groups.Completed.push(s as never);
    else if (s.status === "Failed") groups.Failed.push(s as never);
    else groups.Other.push(s as never);
  }
  return groups;
}

export function Navigator() {
  const {
    macs,
    sessionsByMac,
    selectedMacId,
    selectedSessionId,
    stats,
    registerMac,
    removeMac,
    selectMac,
    selectSession,
    startSession,
  } = useConsoleStore();
  const [addOpen, setAddOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const selectedMac = useMemo(
    () => macs.find((m) => m.id === selectedMacId) || null,
    [macs, selectedMacId]
  );

  return (
    <aside className="panel flex h-full flex-col rounded-none border-y-0 border-l-0">
      <div className="border-b border-ink-700 px-3 py-3">
        <div className="font-display text-xs uppercase tracking-[0.2em] text-accent">MACC</div>
        <h1 className="mt-1 text-base font-semibold leading-tight">Cluster Console</h1>
        {stats && (
          <p className="mt-2 text-xs text-ink-400">
            {stats.mac_count} MAC · {stats.session_count} sessions
          </p>
        )}
      </div>
      <div className="flex gap-2 border-b border-ink-700 p-2">
        <button className="btn-primary flex-1" onClick={() => setAddOpen(true)}>
          Add MAC
        </button>
        <button
          className="btn-ghost"
          disabled={!selectedMacId}
          onClick={() => setNewOpen(true)}
          title="New session on selected MAC"
        >
          New
        </button>
      </div>
      <div className="flex-1 overflow-auto p-2">
        {macs.length === 0 && (
          <p className="px-2 py-6 text-center text-sm text-ink-400">
            No MAC loaded. Click Add MAC and select a project directory with mac.yaml.
          </p>
        )}
        {macs.map((mac) => {
          const open = expanded[mac.id] ?? mac.id === selectedMacId;
          const sessions = sessionsByMac[mac.id] || [];
          const groups = groupSessions(sessions);
          return (
            <div key={mac.id} className="mb-2 rounded border border-ink-700/70 bg-ink-950/40">
              <div className="flex items-start gap-1 px-2 py-2">
                <button
                  className="mt-0.5 text-ink-400"
                  onClick={() => setExpanded((e) => ({ ...e, [mac.id]: !open }))}
                >
                  {open ? "▾" : "▸"}
                </button>
                <button
                  className="min-w-0 flex-1 text-left"
                  onClick={() => {
                    void selectMac(mac.id);
                    setExpanded((e) => ({ ...e, [mac.id]: true }));
                  }}
                >
                  <div className="truncate text-sm font-medium">{mac.name}</div>
                  <div className="truncate font-mono text-[11px] text-ink-400">
                    {mac.type} · {mac.id}
                  </div>
                </button>
                <button
                  className="text-xs text-ink-500 hover:text-rose-300"
                  title="Unregister"
                  onClick={() => void removeMac(mac.id)}
                >
                  ×
                </button>
              </div>
              {open && (
                <div className="border-t border-ink-800 px-2 pb-2">
                  {(["Active", "Completed", "Failed", "Other"] as const).map((label) => {
                    const list = groups[label] as typeof sessions;
                    if (!list.length) return null;
                    return (
                      <div key={label} className="mt-2">
                        <div className="px-1 text-[10px] uppercase tracking-wider text-ink-500">
                          {label}
                        </div>
                        {list.map((s) => (
                          <button
                            key={s.id}
                            className={`mt-1 w-full rounded px-2 py-1.5 text-left hover:bg-ink-800/70 ${
                              selectedSessionId === s.id ? "bg-accent/15 ring-1 ring-accent/40" : ""
                            }`}
                            onClick={() => void selectSession(mac.id, s.id)}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-mono text-[11px]">{s.id}</span>
                              <StatusBadge status={s.status} />
                            </div>
                            <div className="mt-0.5 line-clamp-2 text-[11px] text-ink-400">
                              {s.goal || "—"}
                            </div>
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <AddMacModal open={addOpen} onClose={() => setAddOpen(false)} onSubmit={registerMac} />
      <NewSessionModal
        open={newOpen}
        macId={selectedMacId}
        macName={selectedMac?.name || ""}
        onClose={() => setNewOpen(false)}
        onSubmit={startSession}
      />
    </aside>
  );
}
