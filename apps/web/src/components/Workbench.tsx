import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { useConsoleStore } from "../stores/consoleStore";
import { StatusBadge } from "./StatusBadge";
import { LiveActivity } from "./LiveActivity";
import type { WorkspaceNode } from "../api/client";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "agents", label: "Agents" },
  { id: "workflow", label: "Workflow" },
  { id: "workspace", label: "Workspace" },
  { id: "events", label: "Events" },
] as const;

export function Workbench() {
  const {
    tab,
    setTab,
    snapshot,
    events,
    workspaceTree,
    filePreview,
    loading,
    error,
    selectedSessionId,
    setSelection,
    refreshSnapshot,
    loadWorkspace,
    openFile,
    stopSession,
  } = useConsoleStore();

  const canStop =
    !!snapshot &&
    (["Running", "Creating", "Paused", "Failed"].includes(snapshot.status) ||
      Boolean(snapshot.extensions?.stale) ||
      Boolean(snapshot.extensions?.stop_hint));

  useEffect(() => {
    if (!selectedSessionId) return;
    if (!["Running", "Creating", "Paused"].includes(snapshot?.status || "")) return;
    const t = setInterval(() => {
      void refreshSnapshot();
    }, 3000);
    return () => clearInterval(t);
  }, [selectedSessionId, snapshot?.status, refreshSnapshot]);

  useEffect(() => {
    if (tab === "workspace" && selectedSessionId && !workspaceTree) {
      void loadWorkspace();
    }
  }, [tab, selectedSessionId, workspaceTree, loadWorkspace]);

  if (!selectedSessionId) {
    return (
      <main className="flex h-full items-center justify-center p-8 text-ink-400">
        <div className="max-w-md text-center">
          <h2 className="font-display text-2xl font-semibold text-ink-100">
            Multi-Agent Cluster Console
          </h2>
          <p className="mt-3 text-sm leading-relaxed">
            Load a MAC project directory, then pick a session to monitor organization, tasks,
            workspace artifacts, and events.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-ink-700 bg-ink-900/50 px-3 py-2">
        <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`rounded px-3 py-1.5 text-sm whitespace-nowrap ${
                tab === t.id ? "bg-accent/20 text-accent" : "text-ink-300 hover:bg-ink-800"
              }`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {canStop && (
            <button
              className="rounded border border-rose-700/70 bg-rose-950/50 px-3 py-1.5 text-xs text-rose-200 hover:bg-rose-900/60"
              onClick={() => void stopSession()}
              title="Stop session / clear stuck Running agents"
            >
              Stop
            </button>
          )}
          <button className="btn-ghost text-xs" onClick={() => void refreshSnapshot()}>
            Refresh
          </button>
        </div>
      </div>
      {error && (
        <div className="border-b border-rose-900 bg-rose-950/40 px-3 py-2 text-sm text-rose-200">
          {error}
        </div>
      )}
      {typeof snapshot?.extensions?.stop_hint === "string" &&
      snapshot.extensions.stop_hint.length > 0 ? (
        <div className="border-b border-amber-900/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-100">
          {snapshot.extensions.stop_hint}
          {snapshot.extensions.stale === true ? " (stale: no live process)" : ""}
        </div>
      ) : null}
      <div className="flex-1 overflow-auto p-4">
        {loading && !snapshot && <p className="text-sm text-ink-400">Loading…</p>}
        {tab === "overview" && snapshot && <Overview />}
        {tab === "agents" && snapshot && <AgentsView />}
        {tab === "workflow" && snapshot && <WorkflowView />}
        {tab === "workspace" && (
          <WorkspaceView
            tree={workspaceTree}
            preview={filePreview}
            onOpen={(p) => void openFile(p)}
            onSelectFile={(p) => setSelection({ kind: "file", path: p })}
          />
        )}
        {tab === "events" && <EventsView events={events} />}
      </div>
    </main>
  );
}

function Overview() {
  const { snapshot, setSelection, setTab } = useConsoleStore();
  if (!snapshot) return null;
  const agentCount =
    (snapshot.main_agent ? 1 : 0) + snapshot.teams.reduce((n, t) => n + t.agents.length, 0);
  const doneTasks = snapshot.tasks.filter((t) => t.status === "Completed").length;
  const doneChecks = snapshot.checklist.filter((c) => c.status === "Completed").length;

  return (
    <div className="space-y-6" onClick={() => setSelection({ kind: "cluster" })}>
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-xl font-semibold">{snapshot.name}</h2>
          <StatusBadge status={snapshot.status} />
        </div>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-300">{snapshot.goal}</p>
      </div>
      <LiveActivity snapshot={snapshot} onSelect={setSelection} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Round" value={`${snapshot.current_round}/${snapshot.max_rounds ?? "—"}`} />
        <Stat label="Agents" value={String(agentCount)} />
        <Stat label="Tasks" value={`${doneTasks}/${snapshot.tasks.length}`} />
        <Stat label="Checklist" value={`${doneChecks}/${snapshot.checklist.length}`} />
      </div>
      <section>
        <h3 className="mb-2 text-sm font-medium text-ink-200">Checklist</h3>
        <ul className="space-y-2">
          {snapshot.checklist.map((c) => (
            <li
              key={c.id}
              className="flex items-center justify-between rounded border border-ink-700/80 bg-ink-900/40 px-3 py-2 text-sm"
            >
              <span>{c.description}</span>
              <StatusBadge status={c.status} />
            </li>
          ))}
        </ul>
      </section>
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-medium text-ink-200">Deliverables</h3>
          {snapshot.deliverables_path && (
            <button
              className="text-xs text-accent hover:underline"
              onClick={(e) => {
                e.stopPropagation();
                setTab("workspace");
              }}
            >
              Open workspace
            </button>
          )}
        </div>
        <p className="font-mono text-xs text-ink-400">
          {snapshot.deliverables_path || "No deliverables path yet"}
        </p>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-ink-700/80 bg-ink-900/50 px-3 py-3">
      <div className="text-[11px] uppercase tracking-wider text-ink-500">{label}</div>
      <div className="mt-1 font-display text-xl font-semibold">{value}</div>
    </div>
  );
}

function AgentsView() {
  const { snapshot, selection, setSelection, setTab, openFile } = useConsoleStore();
  if (!snapshot) return null;

  const selectedAgent =
    selection?.kind === "agent"
      ? snapshot.main_agent?.id === selection.id
        ? snapshot.main_agent
        : snapshot.teams.flatMap((t) => t.agents).find((a) => a.id === selection.id)
      : null;
  const selectedTeam =
    selection?.kind === "team" ? snapshot.teams.find((t) => t.id === selection.id) : null;

  return (
    <div className="space-y-4">
      <p className="text-xs text-ink-500">
        Click any agent or team to view details below and in the right-hand Inspector.
      </p>
      <div className="font-mono text-sm">
        <div
          className={`cursor-pointer rounded border p-3 hover:border-accent/40 ${
            !selection || selection.kind === "cluster"
              ? "border-accent/50 bg-accent/10"
              : "border-ink-700 bg-ink-900/50"
          }`}
          onClick={() => setSelection({ kind: "cluster" })}
        >
          Cluster · {snapshot.id}
        </div>
        {snapshot.main_agent && (
          <div className="ml-4 mt-2 border-l border-ink-700 pl-4">
            <AgentRow
              label={`Main · ${snapshot.main_agent.name}`}
              status={snapshot.main_agent.status}
              hint={snapshot.main_agent.current_task}
              active={selection?.kind === "agent" && selection.id === snapshot.main_agent.id}
              onClick={() => setSelection({ kind: "agent", id: snapshot.main_agent!.id })}
            />
            {snapshot.teams.map((team) => (
              <div key={team.id} className="mt-2">
                <AgentRow
                  label={`Team ${team.id} · ${team.name}`}
                  status={team.status}
                  active={selection?.kind === "team" && selection.id === team.id}
                  onClick={() => setSelection({ kind: "team", id: team.id })}
                />
                <div className="ml-4 border-l border-ink-800 pl-4">
                  {team.agents.map((a) => (
                    <AgentRow
                      key={a.id}
                      label={`${a.id} · ${a.role}`}
                      status={a.status}
                      hint={a.current_task}
                      active={selection?.kind === "agent" && selection.id === a.id}
                      onClick={() => setSelection({ kind: "agent", id: a.id })}
                    />
                  ))}
                  {!team.agents.length && (
                    <div className="py-1 text-xs text-ink-500">(no agents yet)</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {(selectedAgent || selectedTeam) && (
        <div className="rounded-lg border border-accent/40 bg-ink-900/70 p-4 text-sm">
          {selectedAgent && (
            <>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">{selectedAgent.name}</h3>
                <StatusBadge status={selectedAgent.status} />
              </div>
              <DetailGrid
                rows={[
                  ["Role", selectedAgent.role],
                  ["Team", selectedAgent.team_id || "—"],
                  ["Current task", selectedAgent.current_task || "—"],
                  ["Provider", selectedAgent.model_provider || "—"],
                  ["Runtime", selectedAgent.runtime || "—"],
                  ["Last active", selectedAgent.last_active_at || "—"],
                ]}
              />
              <ArtifactButtons
                title="Outputs"
                items={selectedAgent.output_artifacts || []}
                onOpen={(p) => {
                  setTab("workspace");
                  void openFile(p);
                }}
              />
            </>
          )}
          {selectedTeam && !selectedAgent && (
            <>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">{selectedTeam.name}</h3>
                <StatusBadge status={selectedTeam.status} />
              </div>
              <p className="text-ink-300">{selectedTeam.goal || "—"}</p>
              <ul className="mt-3 space-y-1">
                {selectedTeam.agents.map((a) => (
                  <li key={a.id}>
                    <button
                      className="flex w-full items-center justify-between rounded px-2 py-1 hover:bg-ink-800"
                      onClick={() => setSelection({ kind: "agent", id: a.id })}
                    >
                      <span className="font-mono text-xs">{a.id}</span>
                      <StatusBadge status={a.status} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function AgentRow({
  label,
  status,
  hint,
  active,
  onClick,
}: {
  label: string;
  status: string;
  hint?: string | null;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className={`mt-1 flex w-full items-center justify-between gap-3 rounded px-2 py-1.5 text-left hover:bg-ink-800/60 ${
        active ? "bg-accent/15 ring-1 ring-accent/50" : ""
      }`}
      onClick={onClick}
    >
      <div className="min-w-0">
        <div className="truncate">{label}</div>
        {hint && <div className="truncate text-[11px] text-ink-500">{hint}</div>}
      </div>
      <StatusBadge status={status} />
    </button>
  );
}

function WorkflowView() {
  const { snapshot, selection, setSelection, setTab, openFile } = useConsoleStore();
  if (!snapshot) return null;
  const selectedTask =
    selection?.kind === "task" ? snapshot.tasks.find((t) => t.id === selection.id) : null;
  const selectedRound =
    selection?.kind === "round" ? snapshot.rounds.find((r) => r.id === selection.id) : null;

  return (
    <div className="space-y-6">
      <p className="text-xs text-ink-500">
        Click a round or task row to inspect details below and in the right-hand Inspector.
      </p>
      <section>
        <h3 className="mb-2 text-sm font-medium">Rounds</h3>
        <div className="space-y-2">
          {snapshot.rounds.map((r) => (
            <button
              key={r.id}
              className={`flex w-full items-center justify-between rounded border px-3 py-2 text-left text-sm hover:border-accent/40 ${
                selection?.kind === "round" && selection.id === r.id
                  ? "border-accent/50 bg-accent/10"
                  : "border-ink-700 bg-ink-900/40"
              }`}
              onClick={() => setSelection({ kind: "round", id: r.id })}
            >
              <span>
                {r.id}{" "}
                <span className="text-ink-500">({r.task_ids?.length || 0} tasks)</span>
              </span>
              <StatusBadge status={String(r.status)} />
            </button>
          ))}
          {!snapshot.rounds.length && <p className="text-sm text-ink-500">No rounds yet.</p>}
        </div>
      </section>
      <section>
        <h3 className="mb-2 text-sm font-medium">Tasks</h3>
        <div className="overflow-auto rounded border border-ink-700">
          <table className="w-full text-left text-sm">
            <thead className="bg-ink-900 text-xs uppercase text-ink-400">
              <tr>
                <th className="px-3 py-2">Task</th>
                <th className="px-3 py-2">Round</th>
                <th className="px-3 py-2">Assignee</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.tasks.map((t) => (
                <tr
                  key={t.id}
                  className={`cursor-pointer border-t border-ink-800 hover:bg-ink-800/40 ${
                    selection?.kind === "task" && selection.id === t.id ? "bg-accent/10" : ""
                  }`}
                  onClick={() => setSelection({ kind: "task", id: t.id })}
                >
                  <td className="px-3 py-2 font-mono text-xs">{t.name}</td>
                  <td className="px-3 py-2">{t.round_id}</td>
                  <td className="px-3 py-2 font-mono text-xs">{t.assignee_agent_id}</td>
                  <td className="px-3 py-2">
                    <StatusBadge status={t.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {(selectedTask || selectedRound) && (
        <div className="rounded-lg border border-accent/40 bg-ink-900/70 p-4 text-sm">
          {selectedTask && (
            <>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">{selectedTask.name}</h3>
                <StatusBadge status={selectedTask.status} />
              </div>
              <DetailGrid
                rows={[
                  ["Stage", selectedTask.stage || "—"],
                  ["Round", String(selectedTask.round_id ?? "—")],
                  ["Assignee", selectedTask.assignee_agent_id || "—"],
                  ["Team", selectedTask.assignee_team_id || "—"],
                  ["Description", selectedTask.description || "—"],
                ]}
              />
              <ArtifactButtons
                title="Outputs"
                items={selectedTask.outputs || []}
                onOpen={(p) => {
                  setTab("workspace");
                  void openFile(p);
                }}
              />
            </>
          )}
          {selectedRound && !selectedTask && (
            <>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">{selectedRound.id}</h3>
                <StatusBadge status={String(selectedRound.status)} />
              </div>
              <DetailGrid
                rows={[
                  ["Index", String(selectedRound.index)],
                  ["Review", selectedRound.review_result || "—"],
                  ["Tasks", String(selectedRound.task_ids?.length || 0)],
                ]}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}

function DetailGrid({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid gap-2 sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt className="text-[11px] uppercase tracking-wider text-ink-500">{k}</dt>
          <dd className="mt-0.5 break-all text-ink-100">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function ArtifactButtons({
  title,
  items,
  onOpen,
}: {
  title: string;
  items: string[];
  onOpen: (path: string) => void;
}) {
  if (!items.length) return null;
  return (
    <div className="mt-3">
      <div className="text-[11px] uppercase tracking-wider text-ink-500">{title}</div>
      <div className="mt-1 flex flex-wrap gap-1">
        {items.slice(0, 12).map((p) => (
          <button
            key={p}
            className="rounded border border-ink-700 bg-ink-950 px-2 py-1 font-mono text-[10px] text-accent hover:border-accent/50"
            onClick={() => onOpen(p)}
            title={p}
          >
            {p.split("/").pop()}
          </button>
        ))}
      </div>
    </div>
  );
}

function WorkspaceView({
  tree,
  preview,
  onOpen,
  onSelectFile,
}: {
  tree: WorkspaceNode | null;
  preview: { path: string; text?: string; binary?: boolean; name: string } | null;
  onOpen: (path: string) => void;
  onSelectFile: (path: string) => void;
}) {
  if (!tree) return <p className="text-sm text-ink-400">Loading workspace…</p>;
  return (
    <div className="grid h-full min-h-[420px] grid-cols-1 gap-3 lg:grid-cols-2">
      <div className="overflow-auto rounded border border-ink-700 bg-ink-950/50 p-2 font-mono text-xs">
        <TreeNode node={tree} depth={0} onOpen={onOpen} onSelectFile={onSelectFile} />
      </div>
      <div className="overflow-auto rounded border border-ink-700 bg-ink-950/50 p-3">
        {!preview && <p className="text-sm text-ink-500">Select a file to preview.</p>}
        {preview?.binary && <p className="text-sm text-ink-400">Binary file.</p>}
        {preview?.text != null && (
          <div className="prose prose-invert max-w-none text-sm">
            {preview.name.endsWith(".md") ? (
              <ReactMarkdown>{preview.text}</ReactMarkdown>
            ) : (
              <pre className="whitespace-pre-wrap break-words font-mono text-xs text-ink-200">
                {preview.text}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function TreeNode({
  node,
  depth,
  onOpen,
  onSelectFile,
}: {
  node: WorkspaceNode;
  depth: number;
  onOpen: (path: string) => void;
  onSelectFile: (path: string) => void;
}) {
  const [expanded, setExpanded] = useState(depth < 2);
  const pad = { paddingLeft: `${depth * 12}px` };
  if (node.type === "directory") {
    const children = node.children || [];
    return (
      <div>
        <button
          type="button"
          style={pad}
          className="flex w-full items-center gap-1 truncate py-0.5 text-left text-ink-300 hover:text-accent"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          <span className="inline-block w-3 shrink-0 text-ink-500">{expanded ? "▾" : "▸"}</span>
          <span>📁 {node.name}</span>
        </button>
        {expanded &&
          children.map((c) => (
            <TreeNode
              key={c.path}
              node={c}
              depth={depth + 1}
              onOpen={onOpen}
              onSelectFile={onSelectFile}
            />
          ))}
      </div>
    );
  }
  return (
    <button
      type="button"
      style={pad}
      className="flex w-full items-center gap-1 truncate py-0.5 text-left text-ink-200 hover:text-accent"
      onClick={() => {
        onSelectFile(node.path);
        onOpen(node.path);
      }}
    >
      <span className="inline-block w-3 shrink-0" />
      <span className="truncate">📄 {node.name}</span>
    </button>
  );
}

function EventsView({ events }: { events: { id: string; type: string; timestamp: string; agent_id?: string | null; payload?: Record<string, unknown> }[] }) {
  return (
    <div className="space-y-2">
      {!events.length && <p className="text-sm text-ink-500">No events.</p>}
      {events.map((e) => (
        <div key={e.id} className="rounded border border-ink-700/80 bg-ink-900/40 px-3 py-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-accent">{e.type}</span>
            <span className="text-xs text-ink-500">{e.timestamp}</span>
            {e.agent_id && <span className="font-mono text-xs text-ink-400">{e.agent_id}</span>}
          </div>
          {e.payload && (
            <pre className="mt-1 overflow-auto font-mono text-[11px] text-ink-400">
              {JSON.stringify(e.payload, null, 0)}
            </pre>
          )}
        </div>
      ))}
    </div>
  );
}
