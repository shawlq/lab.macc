import { useMemo } from "react";
import { useConsoleStore } from "../stores/consoleStore";
import { StatusBadge } from "./StatusBadge";
import { api } from "../api/client";

export function Inspector() {
  const {
    snapshot,
    selection,
    filePreview,
    selectedMacId,
    selectedSessionId,
    openArtifacts,
  } = useConsoleStore();

  const content = useMemo(() => {
    if (!snapshot) {
      return <p className="text-sm text-ink-400">Select a session to inspect.</p>;
    }
    if (!selection || selection.kind === "cluster") {
      return (
        <div className="space-y-3 text-sm">
          <h3 className="font-semibold">{snapshot.name}</h3>
          <StatusBadge status={snapshot.status} />
          <Field label="Type" value={snapshot.type} />
          <Field label="Goal" value={snapshot.goal || "—"} />
          <Field
            label="Round"
            value={`${snapshot.current_round} / ${snapshot.max_rounds ?? "—"}`}
          />
          <Field label="Workspace" value={snapshot.workspace_root} mono />
          <Field label="Updated" value={snapshot.updated_at || "—"} />
          <Field
            label="Agents"
            value={String(
              (snapshot.main_agent ? 1 : 0) +
                snapshot.teams.reduce((n, t) => n + t.agents.length, 0)
            )}
          />
          <Field label="Tasks" value={String(snapshot.tasks.length)} />
          {snapshot.deliverables_path && (
            <ArtifactList
              title="Deliverables"
              items={[snapshot.deliverables_path]}
              onOpen={openArtifacts}
            />
          )}
        </div>
      );
    }
    if (selection.kind === "team") {
      const team = snapshot.teams.find((t) => t.id === selection.id);
      if (!team) return <Empty />;
      return (
        <div className="space-y-3 text-sm">
          <h3 className="font-semibold">{team.name}</h3>
          <StatusBadge status={team.status} />
          <Field label="Goal" value={team.goal || "—"} />
          <Field label="Members" value={String(team.agents.length)} />
          <ul className="space-y-1 text-xs text-ink-300">
            {team.agents.map((a) => (
              <li key={a.id} className="flex justify-between gap-2">
                <span className="font-mono">{a.id}</span>
                <StatusBadge status={a.status} />
              </li>
            ))}
          </ul>
        </div>
      );
    }
    if (selection.kind === "agent") {
      const agent =
        snapshot.main_agent?.id === selection.id
          ? snapshot.main_agent
          : snapshot.teams.flatMap((t) => t.agents).find((a) => a.id === selection.id);
      if (!agent) return <Empty />;
      return (
        <div className="space-y-3 text-sm">
          <h3 className="font-semibold">{agent.name}</h3>
          <StatusBadge status={agent.status} />
          <Field label="Role" value={agent.role} />
          <Field label="Team" value={agent.team_id || "—"} />
          <Field label="Current task" value={agent.current_task || "—"} />
          <Field label="Provider" value={agent.model_provider || "—"} />
          <Field label="Runtime" value={agent.runtime || "—"} />
          <Field label="Last active" value={agent.last_active_at || "—"} />
          <ArtifactList title="Inputs" items={agent.input_artifacts || []} onOpen={openArtifacts} />
          <ArtifactList
            title="Outputs"
            items={agent.output_artifacts || []}
            onOpen={openArtifacts}
          />
        </div>
      );
    }
    if (selection.kind === "task") {
      const task = snapshot.tasks.find((t) => t.id === selection.id);
      if (!task) return <Empty />;
      return (
        <div className="space-y-3 text-sm">
          <h3 className="font-semibold">{task.name}</h3>
          <StatusBadge status={task.status} />
          <Field label="Stage" value={task.stage || "—"} />
          <Field label="Round" value={String(task.round_id ?? "—")} />
          <Field label="Assignee" value={task.assignee_agent_id || "—"} />
          <Field label="Team" value={task.assignee_team_id || "—"} />
          <Field label="Description" value={task.description || "—"} />
          <ArtifactList title="Inputs" items={task.inputs || []} onOpen={openArtifacts} />
          <ArtifactList title="Outputs" items={task.outputs || []} onOpen={openArtifacts} />
        </div>
      );
    }
    if (selection.kind === "file") {
      return (
        <div className="space-y-3 text-sm">
          <h3 className="font-semibold">{filePreview?.name || selection.path}</h3>
          <Field label="Path" value={selection.path} mono />
          {selectedMacId && selectedSessionId && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-ghost text-xs"
                onClick={() => openArtifacts([selection.path])}
              >
                Preview
              </button>
              <a
                className="btn-ghost inline-flex text-xs"
                href={api.downloadUrl(selectedMacId, selectedSessionId, selection.path)}
                target="_blank"
                rel="noreferrer"
              >
                Download
              </a>
            </div>
          )}
          {filePreview?.binary && <p className="text-ink-400">Binary file — download to view.</p>}
        </div>
      );
    }
    if (selection.kind === "round") {
      const round = snapshot.rounds.find((r) => r.id === selection.id);
      if (!round) return <Empty />;
      return (
        <div className="space-y-3 text-sm">
          <h3 className="font-semibold">{round.id}</h3>
          <StatusBadge status={String(round.status)} />
          <Field label="Index" value={String(round.index)} />
          <Field label="Review" value={round.review_result || "—"} />
          <Field label="Tasks" value={String(round.task_ids?.length || 0)} />
        </div>
      );
    }
    return <Empty />;
  }, [snapshot, selection, filePreview, selectedMacId, selectedSessionId, openArtifacts]);

  const selLabel = selection?.kind
    ? selection.kind === "file"
      ? `file · ${selection.path}`
      : `${selection.kind}${
          "id" in selection && selection.id ? ` · ${selection.id}` : ""
        }`
    : "cluster";

  return (
    <aside className="panel flex h-full min-h-[220px] flex-col rounded-none border-y-0 border-r-0">
      <div className="border-b border-ink-700 px-3 py-3">
        <div className="text-xs uppercase tracking-wider text-ink-400">Inspector</div>
        <div className="mt-1 truncate font-mono text-[11px] text-accent">{selLabel}</div>
      </div>
      <div className="flex-1 overflow-auto p-3" key={selLabel}>
        {content}
      </div>
    </aside>
  );
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wider text-ink-500">{label}</div>
      <div className={`mt-0.5 whitespace-pre-wrap break-all text-ink-100 ${mono ? "font-mono text-xs" : ""}`}>
        {value}
      </div>
    </div>
  );
}

function ArtifactList({
  title,
  items,
  onOpen,
}: {
  title: string;
  items: string[];
  onOpen: (paths: string[]) => void;
}) {
  if (!items.length) return null;
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] uppercase tracking-wider text-ink-500">{title}</div>
        {items.length > 1 && (
          <button
            type="button"
            className="text-[10px] text-accent hover:underline"
            onClick={() => onOpen(items)}
          >
            Open all
          </button>
        )}
      </div>
      <ul className="mt-1 max-h-40 space-y-1 overflow-auto font-mono text-[11px]">
        {items.slice(0, 30).map((p) => (
          <li key={p}>
            <button
              type="button"
              className="block w-full truncate text-left text-accent hover:underline"
              title={p}
              onClick={() => onOpen([p])}
            >
              {p}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Empty() {
  return <p className="text-sm text-ink-400">Nothing selected.</p>;
}
