import {
  getEventInteraction,
  type ClusterSnapshot,
  type EventEnvelope,
  type EventInteraction,
  type SequenceLane,
} from "../api/client";

export const SEQUENCE_LANES: SequenceLane[] = ["Main", "AA", "SA", "EA"];

export type SequenceRow = {
  id: string;
  timestamp: string;
  type: string;
  from: SequenceLane;
  to: SequenceLane;
  label: string;
  artifacts: string[];
  agentId?: string | null;
  teamId?: string | null;
  taskId?: string | null;
  roundId?: number | string | null;
  self: boolean;
};

function asLane(raw: string | null | undefined): SequenceLane | null {
  if (!raw) return null;
  const u = raw.trim();
  if (u === "Main" || u === "MAIN" || u.toLowerCase() === "main") return "Main";
  const up = u.toUpperCase();
  if (up === "AA" || up === "SA" || up === "EA") return up as SequenceLane;
  return null;
}

function laneFromAgent(agentId?: string | null, teamId?: string | null, stage?: string | null): SequenceLane {
  const fromTeam = asLane(teamId);
  if (fromTeam) return fromTeam;
  const aid = (agentId || "").toUpperCase();
  if (aid.startsWith("AA")) return "AA";
  if (aid.startsWith("SA")) return "SA";
  if (aid.startsWith("EA")) return "EA";
  const s = (stage || "").toLowerCase();
  if (s.startsWith("aa")) return "AA";
  if (s.startsWith("sa")) return "SA";
  if (s.startsWith("ea")) return "EA";
  return "Main";
}

function humanizeStage(stage?: string | null): string {
  if (!stage) return "Task";
  const parts = stage.replace(/_/g, " ").trim().split(/\s+/);
  if (parts.length >= 2 && ["aa", "sa", "ea"].includes(parts[0].toLowerCase())) {
    return parts.slice(1).map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(" ");
  }
  return stage
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function deriveInteraction(e: EventEnvelope, snapshot: ClusterSnapshot | null): EventInteraction | null {
  const existing = getEventInteraction(e);
  if (existing) return existing;

  const stage = typeof e.payload?.stage === "string" ? e.payload.stage : null;
  const lane = laneFromAgent(e.agent_id, e.team_id, stage);
  const round = e.round_id ?? "";
  const roundPart = round !== "" && round != null ? `Round ${round}` : "Round ?";
  const stageLabel = humanizeStage(stage);

  const task = e.task_id
    ? snapshot?.tasks.find((t) => t.id === e.task_id)
    : snapshot?.tasks.find(
        (t) =>
          t.assignee_agent_id === e.agent_id &&
          String(t.round_id) === String(e.round_id) &&
          t.stage === stage
      );

  if (e.type === "agent.started" && lane !== "Main") {
    return {
      from_lane: "Main",
      to_lane: lane,
      label: `Notify ${roundPart} · Do ${stageLabel}`,
      artifacts: task?.inputs,
    };
  }
  if (e.type === "agent.completed" && lane !== "Main") {
    return {
      from_lane: lane,
      to_lane: "Main",
      label: `Report · ${stageLabel}`,
      artifacts: task?.outputs,
    };
  }
  if (e.type === "agent.failed" && lane !== "Main") {
    return {
      from_lane: lane,
      to_lane: "Main",
      label: `Failed · ${stageLabel}`,
    };
  }
  if (e.type === "agent.started" && lane === "Main") {
    return { from_lane: "Main", to_lane: "Main", label: `${roundPart} · ${stageLabel}` };
  }
  if (e.type === "agent.completed" && lane === "Main") {
    return {
      from_lane: "Main",
      to_lane: "Main",
      label: `Done · ${stageLabel}`,
      artifacts: task?.outputs,
    };
  }
  if (e.type === "round.started") {
    return { from_lane: "Main", to_lane: "Main", label: `Round ${round || "?"} start` };
  }
  if (e.type === "session.created") {
    return { from_lane: "Main", to_lane: "Main", label: "Session created" };
  }
  if (e.type === "session.completed") {
    return {
      from_lane: "Main",
      to_lane: "Main",
      label: "Session completed",
      artifacts: snapshot?.deliverables_path ? [snapshot.deliverables_path] : undefined,
    };
  }
  if (e.type === "session.stopping") {
    return { from_lane: "Main", to_lane: "Main", label: "Stopping session" };
  }
  return null;
}

export function buildSequenceRows(
  events: EventEnvelope[],
  snapshot: ClusterSnapshot | null
): SequenceRow[] {
  const rows: SequenceRow[] = [];
  const seenNotifyKeys = new Set<string>();

  for (const e of events) {
    const ix = deriveInteraction(e, snapshot);
    if (!ix) continue;
    const from = asLane(ix.from_lane) || "Main";
    const to = asLane(ix.to_lane) || "Main";
    const teamId = e.team_id || (from !== "Main" ? from : to !== "Main" ? to : null);
    rows.push({
      id: e.id,
      timestamp: e.timestamp,
      type: e.type,
      from,
      to,
      label: ix.label,
      artifacts: ix.artifacts || [],
      agentId: e.agent_id,
      teamId,
      taskId: e.task_id,
      roundId: e.round_id,
      self: from === to,
    });
    if (e.type === "agent.started" && from === "Main" && to !== "Main") {
      seenNotifyKeys.add(`${e.task_id || e.agent_id}|${e.round_id}|${to}`);
    }
  }

  // If we only have Report/Failed (no Notify) for a team task, synthesize Notify for clarity.
  for (const e of events) {
    if (e.type !== "agent.completed" && e.type !== "agent.failed") continue;
    const stage = typeof e.payload?.stage === "string" ? e.payload.stage : null;
    const lane = laneFromAgent(e.agent_id, e.team_id, stage);
    if (lane === "Main") continue;
    const key = `${e.task_id || e.agent_id}|${e.round_id}|${lane}`;
    if (seenNotifyKeys.has(key)) continue;
    if (rows.some((r) => r.type === "agent.started" && r.taskId === e.task_id && r.to === lane)) {
      continue;
    }
    const round = e.round_id ?? "";
    const roundPart = round !== "" && round != null ? `Round ${round}` : "Round ?";
    rows.push({
      id: `${e.id}-notify`,
      timestamp: e.timestamp,
      type: "agent.started",
      from: "Main",
      to: lane,
      label: `Notify ${roundPart} · Do ${humanizeStage(stage)}`,
      artifacts: [],
      agentId: e.agent_id,
      teamId: lane,
      taskId: e.task_id,
      roundId: e.round_id,
      self: false,
    });
    seenNotifyKeys.add(key);
  }

  // newest first
  rows.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
  return rows;
}

export function formatEventTime(ts: string): string {
  if (!ts) return "—";
  try {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) {
      // already local-ish "2026-12-13T11:52:15"
      const m = ts.match(/(\d{2}:\d{2}:\d{2})/);
      return m ? m[1] : ts.slice(0, 19);
    }
    return d.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch {
    return ts.slice(0, 19);
  }
}

export function laneStatus(
  snapshot: ClusterSnapshot | null,
  lane: SequenceLane
): string {
  if (!snapshot) return "Idle";
  if (lane === "Main") return snapshot.main_agent?.status || snapshot.status || "Idle";
  return snapshot.teams.find((t) => t.id === lane)?.status || "Idle";
}
