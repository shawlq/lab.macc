import { useMemo, type CSSProperties } from "react";
import type { ClusterSnapshot, EventEnvelope } from "../api/client";
import {
  SEQUENCE_LANES,
  buildSequenceRows,
  formatEventTime,
  laneStatus,
  type SequenceRow,
} from "../lib/sequence";
import { StatusBadge } from "./StatusBadge";
import type { Selection } from "../stores/consoleStore";

type Props = {
  snapshot: ClusterSnapshot;
  events: EventEnvelope[];
  selection: Selection;
  onSelect: (sel: Selection) => void;
  onOpenArtifacts: (paths: string[]) => void;
};

const TIME_COL = 88;
const ROW_H = 56;
const HEAD_H = 52;

export function SequenceDiagram({
  snapshot,
  events,
  selection,
  onSelect,
  onOpenArtifacts,
}: Props) {
  const rows = useMemo(() => buildSequenceRows(events, snapshot), [events, snapshot]);
  const live = ["Running", "Creating", "Paused"].includes(snapshot.status);

  return (
    <div className="sequence-diagram flex min-h-0 flex-1 flex-col">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-xl font-semibold text-ink-100">{snapshot.name}</h2>
            <StatusBadge status={snapshot.status} />
            <span className="rounded border border-ink-700 bg-ink-900/60 px-2 py-0.5 font-mono text-xs text-ink-300">
              Round {snapshot.current_round}/{snapshot.max_rounds ?? "—"}
            </span>
          </div>
          {snapshot.goal && (
            <p className="mt-1 max-w-3xl truncate text-sm text-ink-400" title={snapshot.goal}>
              {snapshot.goal}
            </p>
          )}
        </div>
        <p className="text-[11px] text-ink-500">
          {rows.length} interactions · newest on top
          {live ? " · live" : ""}
        </p>
      </div>

      <div className="sequence-scroll min-h-[320px] flex-1 overflow-auto rounded-lg border border-ink-700/80 bg-ink-950/40">
        <div
          className="relative min-w-[640px]"
          style={{ paddingBottom: 8 }}
        >
          <LaneHeader
            snapshot={snapshot}
            selection={selection}
            onSelect={onSelect}
          />
          {!rows.length && (
            <div className="px-4 py-10 text-center text-sm text-ink-500">
              No dispatch interactions yet. Waiting for Main to schedule AA / SA / EA…
            </div>
          )}
          {rows.map((row, i) => (
            <SequenceRowView
              key={row.id}
              row={row}
              index={i}
              pulse={live && i === 0}
              selected={isRowSelected(row, selection)}
              highlightLane={selectedLane(selection, snapshot)}
              onSelectRow={() => selectRow(row, snapshot, onSelect)}
              onOpenArtifacts={onOpenArtifacts}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function LaneHeader({
  snapshot,
  selection,
  onSelect,
}: {
  snapshot: ClusterSnapshot;
  selection: Selection;
  onSelect: (sel: Selection) => void;
}) {
  return (
    <div
      className="sticky top-0 z-10 grid border-b border-ink-700/80 bg-ink-950/95 backdrop-blur"
      style={{
        gridTemplateColumns: `${TIME_COL}px repeat(4, 1fr)`,
        height: HEAD_H,
      }}
    >
      <div className="flex items-center px-2 text-[10px] uppercase tracking-wider text-ink-500">
        Time
      </div>
      {SEQUENCE_LANES.map((lane) => {
        const active = selectedLane(selection, snapshot) === lane;
        const status = laneStatus(snapshot, lane);
        return (
          <button
            key={lane}
            type="button"
            className={`flex flex-col items-center justify-center gap-1 border-l px-1 transition ${
              active
                ? "border-lime-400/80 bg-lime-500/35 shadow-[inset_0_0_0_1px_rgba(163,230,53,0.7)]"
                : "border-ink-800/80 hover:bg-ink-900/80"
            }`}
            onClick={() => {
              if (lane === "Main" && snapshot.main_agent) {
                onSelect({ kind: "agent", id: snapshot.main_agent.id });
              } else if (lane !== "Main") {
                onSelect({ kind: "team", id: lane });
              } else {
                onSelect({ kind: "cluster" });
              }
            }}
          >
            <span
              className={`font-display text-sm font-semibold ${
                active ? "text-lime-300" : "text-ink-100"
              }`}
            >
              {lane}
            </span>
            <StatusBadge status={status} />
          </button>
        );
      })}
    </div>
  );
}

function SequenceRowView({
  row,
  index,
  pulse,
  selected,
  highlightLane,
  onSelectRow,
  onOpenArtifacts,
}: {
  row: SequenceRow;
  index: number;
  pulse: boolean;
  selected: boolean;
  highlightLane: string | null;
  onSelectRow: () => void;
  onOpenArtifacts: (paths: string[]) => void;
}) {
  const fromIdx = SEQUENCE_LANES.indexOf(row.from);
  const toIdx = SEQUENCE_LANES.indexOf(row.to);
  const left = Math.min(fromIdx, toIdx);
  const right = Math.max(fromIdx, toIdx);
  const forward = fromIdx <= toIdx;

  return (
    <div
      className={`relative grid border-b border-ink-800/60 ${
        selected
          ? "bg-lime-500/20"
          : index % 2 === 0
            ? "bg-transparent"
            : "bg-ink-900/20"
      } ${pulse ? "sequence-row--pulse" : ""}`}
      style={{
        gridTemplateColumns: `${TIME_COL}px repeat(4, 1fr)`,
        height: ROW_H,
      }}
    >
      <button
        type="button"
        className={`flex items-center px-2 font-mono text-[11px] hover:text-lime-300 ${
          selected ? "text-lime-300" : "text-ink-400"
        }`}
        onClick={onSelectRow}
        title={row.timestamp}
      >
        {formatEventTime(row.timestamp)}
      </button>

      {SEQUENCE_LANES.map((lane) => (
        <div
          key={lane}
          className={`relative border-l border-ink-800/50 ${
            highlightLane === lane ? "bg-lime-500/25" : ""
          }`}
        >
          <div
            className={`sequence-lifeline absolute inset-y-0 left-1/2 w-px -translate-x-1/2 ${
              highlightLane === lane ? "bg-lime-400" : "bg-ink-700/70"
            }`}
          />
          {(lane === row.from || lane === row.to) && (
            <div
              className={`absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                lane === row.from ? "bg-lime-400" : "bg-ink-300"
              } ${pulse && lane === row.to ? "ring-2 ring-lime-400/50" : ""}`}
            />
          )}
        </div>
      ))}

      {/* arrow overlay spanning lane columns */}
      <div
        className="pointer-events-none absolute inset-y-0"
        style={{ left: TIME_COL, right: 0 }}
      >
        <ArrowOverlay
          left={left}
          right={right}
          forward={forward}
          self={row.self}
          label={row.label}
          hasArtifacts={row.artifacts.length > 0}
          onLabelClick={() => {
            onSelectRow();
            if (row.artifacts.length) onOpenArtifacts(row.artifacts);
          }}
        />
      </div>
    </div>
  );
}

function ArrowOverlay({
  left,
  right,
  forward,
  self,
  label,
  hasArtifacts,
  onLabelClick,
}: {
  left: number;
  right: number;
  forward: boolean;
  self: boolean;
  label: string;
  hasArtifacts: boolean;
  onLabelClick: () => void;
}) {
  const colW = 100 / 4;
  const x1 = (left + 0.5) * colW;
  const x2 = (right + 0.5) * colW;

  // Tip sits on destination lifeline; shaft clears both endpoint dots.
  const ARROW = "#7dd3fc"; // light blue
  const HEAD = 10; // px arrowhead length
  const GAP = 8; // px clearance from lifeline / dots
  const span = Math.abs(x2 - x1);

  if (self) {
    const x = x1;
    return (
      <div className="absolute inset-0">
        <svg className="absolute inset-0 h-full w-full overflow-visible" preserveAspectRatio="none">
          <path
            d={`M ${x}% 40 Q ${x + 8}% 10, ${x}% 40`}
            fill="none"
            stroke={ARROW}
            strokeWidth="1.25"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div
          className="absolute top-[28px] h-0 w-0 border-x-[5px] border-x-transparent border-t-[8px]"
          style={{
            left: `calc(${x}% - 5px)`,
            borderTopColor: ARROW,
          }}
        />
        <LabelChip
          style={{ left: `calc(${x}% + 14px)`, top: "50%", transform: "translateY(-50%)" }}
          label={label}
          hasArtifacts={hasArtifacts}
          onClick={onLabelClick}
        />
      </div>
    );
  }

  // Destination / origin along the lane axis (percent of overlay width)
  const fromX = forward ? x1 : x2;
  const toX = forward ? x2 : x1;

  return (
    <div className="absolute inset-0">
      <div
        className="absolute top-1/2 h-px -translate-y-1/2"
        style={
          forward
            ? {
                left: `calc(${fromX}% + ${GAP}px)`,
                width: `calc(${span}% - ${GAP + HEAD}px)`,
                backgroundColor: ARROW,
              }
            : {
                left: `calc(${toX}% + ${HEAD}px)`,
                width: `calc(${span}% - ${GAP + HEAD}px)`,
                backgroundColor: ARROW,
              }
        }
      />
      <div
        className="absolute top-1/2 -translate-y-1/2"
        style={
          forward
            ? {
                left: `calc(${toX}% - ${HEAD}px)`,
                width: 0,
                height: 0,
                borderTop: "5px solid transparent",
                borderBottom: "5px solid transparent",
                borderLeft: `${HEAD}px solid ${ARROW}`,
              }
            : {
                left: `${toX}%`,
                width: 0,
                height: 0,
                borderTop: "5px solid transparent",
                borderBottom: "5px solid transparent",
                borderRight: `${HEAD}px solid ${ARROW}`,
              }
        }
      />
      <LabelChip
        style={{
          left: `${(x1 + x2) / 2}%`,
          top: "50%",
          transform: "translate(-50%, -50%)",
        }}
        label={label}
        hasArtifacts={hasArtifacts}
        onClick={onLabelClick}
      />
    </div>
  );
}

function LabelChip({
  label,
  hasArtifacts,
  onClick,
  style,
}: {
  label: string;
  hasArtifacts: boolean;
  onClick: () => void;
  style: CSSProperties;
}) {
  return (
    <button
      type="button"
      className={`pointer-events-auto absolute z-[1] max-w-[220px] truncate rounded border px-2 py-0.5 text-left text-[11px] shadow-sm transition ${
        hasArtifacts
          ? "border-accent/50 bg-ink-950 text-accent hover:border-accent hover:bg-accent/15 underline-offset-2 hover:underline"
          : "border-ink-600 bg-ink-900/95 text-ink-200 hover:border-ink-400"
      }`}
      style={style}
      title={hasArtifacts ? `${label} · open artifacts` : label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {label}
      {hasArtifacts ? " ↗" : ""}
    </button>
  );
}

function selectedLane(
  selection: Selection,
  snapshot: ClusterSnapshot
): string | null {
  if (!selection) return null;
  if (selection.kind === "team") return selection.id;
  if (selection.kind === "agent") {
    if (snapshot.main_agent?.id === selection.id) return "Main";
    const team = snapshot.teams.find((t) => t.agents.some((a) => a.id === selection.id));
    return team?.id || null;
  }
  if (selection.kind === "task") {
    const task = snapshot.tasks.find((t) => t.id === selection.id);
    return task?.assignee_team_id || null;
  }
  return null;
}

function isRowSelected(row: SequenceRow, selection: Selection): boolean {
  if (!selection) return false;
  if (selection.kind === "task" && row.taskId && selection.id === row.taskId) return true;
  if (selection.kind === "agent" && row.agentId && selection.id === row.agentId) return true;
  if (selection.kind === "team" && row.teamId && selection.id === row.teamId) return true;
  if (selection.kind === "round" && row.roundId != null) {
    return selection.id === `round_${String(row.roundId).padStart(2, "0")}` || selection.id === String(row.roundId);
  }
  return false;
}

function selectRow(
  row: SequenceRow,
  snapshot: ClusterSnapshot,
  onSelect: (sel: Selection) => void
) {
  if (row.taskId && snapshot.tasks.some((t) => t.id === row.taskId)) {
    onSelect({ kind: "task", id: row.taskId });
    return;
  }
  if (row.agentId) {
    const isMain = snapshot.main_agent?.id === row.agentId;
    const inTeam = snapshot.teams.some((t) => t.agents.some((a) => a.id === row.agentId));
    if (isMain || inTeam) {
      onSelect({ kind: "agent", id: row.agentId });
      return;
    }
  }
  if (row.teamId && row.teamId !== "Main") {
    onSelect({ kind: "team", id: row.teamId });
    return;
  }
  if (row.roundId != null) {
    const id = `round_${String(row.roundId).padStart(2, "0")}`;
    if (snapshot.rounds.some((r) => r.id === id)) {
      onSelect({ kind: "round", id });
      return;
    }
  }
  onSelect({ kind: "cluster" });
}
