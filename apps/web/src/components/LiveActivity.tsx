import type { AgentInfo, ClusterSnapshot, TeamInfo } from "../api/client";
import { StatusBadge } from "./StatusBadge";

type SelectionHandler = (
  sel:
    | { kind: "cluster" }
    | { kind: "team"; id: string }
    | { kind: "agent"; id: string }
) => void;

function statusClass(status: string): string {
  switch (status) {
    case "Running":
      return "agent-node--running";
    case "Waiting":
    case "Pending":
    case "Review":
      return "agent-node--waiting";
    case "Failed":
      return "agent-node--failed";
    case "Idle":
    case "Completed":
    case "Paused":
    case "Cancelled":
    default:
      return "agent-node--idle";
  }
}

function AgentChip({
  agent,
  onClick,
}: {
  agent: AgentInfo;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`agent-chip ${statusClass(agent.status)}`}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={`${agent.name} · ${agent.status}${agent.current_task ? ` · ${agent.current_task}` : ""}`}
    >
      <span className="agent-chip__pulse" aria-hidden />
      <span className="min-w-0 flex-1 truncate text-left">
        <span className="block font-mono text-[11px]">{agent.id}</span>
        {agent.current_task && (
          <span className="block truncate text-[10px] text-ink-400">{agent.current_task}</span>
        )}
      </span>
      <StatusBadge status={agent.status} />
    </button>
  );
}

function TeamColumn({
  team,
  onSelect,
}: {
  team: TeamInfo;
  onSelect: SelectionHandler;
}) {
  return (
    <div
      className={`team-column ${statusClass(team.status)}`}
      onClick={(e) => {
        e.stopPropagation();
        onSelect({ kind: "team", id: team.id });
      }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect({ kind: "team", id: team.id });
        }
      }}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-ink-100">
            {team.id} · {team.name}
          </div>
          {team.goal && <div className="text-[10px] text-ink-500 line-clamp-2">{team.goal}</div>}
        </div>
        <StatusBadge status={team.status} />
      </div>
      <div className="space-y-1.5">
        {team.agents.map((a) => (
          <AgentChip
            key={a.id}
            agent={a}
            onClick={() => onSelect({ kind: "agent", id: a.id })}
          />
        ))}
        {!team.agents.length && (
          <div className="rounded border border-dashed border-ink-700 px-2 py-3 text-center text-[11px] text-ink-500">
            No agents yet
          </div>
        )}
      </div>
    </div>
  );
}

export function LiveActivity({
  snapshot,
  onSelect,
}: {
  snapshot: ClusterSnapshot;
  onSelect: SelectionHandler;
}) {
  const main = snapshot.main_agent;
  const busy =
    snapshot.status === "Running" ||
    snapshot.status === "Creating" ||
    main?.status === "Running" ||
    snapshot.teams.some((t) => t.status === "Running" || t.agents.some((a) => a.status === "Running"));

  return (
    <section className="live-activity" onClick={() => onSelect({ kind: "cluster" })}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-medium text-ink-200">Live Activity</h3>
          <p className="text-[11px] text-ink-500">
            {busy ? "Cluster is working — pulsing nodes are active." : "Cluster is idle or finished."}
          </p>
        </div>
        <StatusBadge status={snapshot.status} />
      </div>

      <div className="live-activity__stage">
        {main && (
          <button
            type="button"
            className={`main-node ${statusClass(main.status)}`}
            onClick={(e) => {
              e.stopPropagation();
              onSelect({ kind: "agent", id: main.id });
            }}
          >
            <span className="agent-chip__pulse" aria-hidden />
            <div className="relative z-[1]">
              <div className="text-[10px] uppercase tracking-wider text-ink-400">Main Agent</div>
              <div className="mt-0.5 font-medium">{main.name}</div>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                <StatusBadge status={main.status} />
                {main.current_task && (
                  <span className="font-mono text-[10px] text-ink-400">{main.current_task}</span>
                )}
              </div>
            </div>
          </button>
        )}

        <div className="live-activity__links" aria-hidden>
          <div className="live-activity__stem" />
          <div className="live-activity__branch" />
        </div>

        <div className="live-activity__teams">
          {snapshot.teams.map((team) => (
            <TeamColumn key={team.id} team={team} onSelect={onSelect} />
          ))}
          {!snapshot.teams.length && (
            <div className="col-span-full py-6 text-center text-sm text-ink-500">
              No teams in this snapshot yet.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
