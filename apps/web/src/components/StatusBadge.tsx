const COLORS: Record<string, string> = {
  Running: "bg-emerald-500/20 text-emerald-300",
  Completed: "bg-sky-500/20 text-sky-300",
  Failed: "bg-rose-500/20 text-rose-300",
  Paused: "bg-amber-500/20 text-amber-300",
  Creating: "bg-violet-500/20 text-violet-300",
  Cancelled: "bg-ink-600 text-ink-300",
  Idle: "bg-ink-700 text-ink-300",
  Pending: "bg-amber-500/15 text-amber-200",
  Waiting: "bg-orange-500/20 text-orange-200",
  Review: "bg-indigo-500/20 text-indigo-200",
  InProgress: "bg-emerald-500/15 text-emerald-200",
  Blocked: "bg-rose-500/15 text-rose-200",
};

export function StatusBadge({ status }: { status: string }) {
  const cls = COLORS[status] || "bg-ink-700 text-ink-200";
  return <span className={`status-pill ${cls}`}>{status}</span>;
}
