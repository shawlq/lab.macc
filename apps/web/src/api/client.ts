const API_BASE = "/api/v1";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = body.detail || JSON.stringify(body);
    } catch {
      /* ignore */
    }
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export type MacInfo = {
  id: string;
  name: string;
  type: string;
  path: string;
  description?: string | null;
  capabilities?: Record<string, boolean> | null;
};

export type SessionSummary = {
  id: string;
  name?: string;
  goal?: string;
  status: string;
  current_round?: number;
  max_rounds?: number | null;
  path: string;
  updated_at?: string;
  created_at?: string;
};

export type AgentInfo = {
  id: string;
  name: string;
  role: string;
  team_id?: string | null;
  is_main?: boolean;
  status: string;
  current_task?: string | null;
  model_provider?: string | null;
  runtime?: string | null;
  last_active_at?: string | null;
  input_artifacts?: string[];
  output_artifacts?: string[];
};

export type TeamInfo = {
  id: string;
  name: string;
  goal?: string | null;
  status: string;
  agents: AgentInfo[];
};

export type TaskInfo = {
  id: string;
  name: string;
  description?: string | null;
  round_id?: number | string | null;
  stage?: string | null;
  assignee_agent_id?: string | null;
  assignee_team_id?: string | null;
  status: string;
  inputs?: string[];
  outputs?: string[];
};

export type RoundInfo = {
  id: string;
  index: number;
  status: string;
  review_result?: string | null;
  task_ids?: string[];
};

export type ChecklistItem = {
  id: string;
  description: string;
  status: string;
  evidence?: string | null;
};

export type ClusterSnapshot = {
  id: string;
  name: string;
  type: string;
  goal?: string | null;
  status: string;
  current_round: number;
  max_rounds?: number | null;
  main_agent?: AgentInfo | null;
  teams: TeamInfo[];
  tasks: TaskInfo[];
  rounds: RoundInfo[];
  checklist: ChecklistItem[];
  workspace_root: string;
  deliverables_path?: string | null;
  updated_at?: string | null;
  extensions?: Record<string, unknown>;
};

export type SequenceLane = "Main" | "AA" | "SA" | "EA";

export type EventInteraction = {
  from_lane: SequenceLane | string;
  to_lane: SequenceLane | string;
  label: string;
  artifacts?: string[];
};

export type EventEnvelope = {
  id: string;
  type: string;
  timestamp: string;
  agent_id?: string | null;
  team_id?: string | null;
  round_id?: number | string | null;
  task_id?: string | null;
  payload?: Record<string, unknown> & {
    message?: string;
    stage?: string;
    status?: string;
    interaction?: EventInteraction;
  };
  source?: string;
};

export function getEventInteraction(e: EventEnvelope): EventInteraction | null {
  const raw = e.payload?.interaction;
  if (!raw || typeof raw !== "object") return null;
  if (!raw.from_lane || !raw.to_lane || !raw.label) return null;
  return {
    from_lane: String(raw.from_lane),
    to_lane: String(raw.to_lane),
    label: String(raw.label),
    artifacts: Array.isArray(raw.artifacts)
      ? raw.artifacts.map(String).filter(Boolean)
      : undefined,
  };
}

export type WorkspaceNode = {
  name: string;
  path: string;
  type: "file" | "directory" | string;
  size?: number | null;
  modified_at?: string | null;
  children?: WorkspaceNode[];
};

export type DirEntry = {
  name: string;
  path: string;
  type: string;
  has_mac_yaml: boolean;
};

export type Stats = {
  mac_count: number;
  session_count: number;
  status_counts: Record<string, number>;
  macs: { id: string; name: string; type: string; path: string }[];
};

export type ProviderInfo = {
  id: string;
  label: string;
  type: string;
  model?: string | null;
  endpoint?: string | null;
  note?: string | null;
  is_default?: boolean;
  binary?: string | null;
};

export type ProvidersResponse = {
  default: string;
  providers: ProviderInfo[];
};

export const api = {
  health: () => request<{ status: string }>("/health"),
  stats: () => request<Stats>("/stats"),
  listMacs: () => request<MacInfo[]>("/macs"),
  registerMac: (path: string) =>
    request<MacInfo>("/macs", { method: "POST", body: JSON.stringify({ path }) }),
  deleteMac: (id: string) => request<{ ok: boolean }>(`/macs/${id}`, { method: "DELETE" }),
  listSessions: (macId: string) => request<SessionSummary[]>(`/macs/${macId}/sessions`),
  snapshot: (macId: string, sessionId: string) =>
    request<ClusterSnapshot>(`/macs/${macId}/sessions/${sessionId}/snapshot`),
  events: (macId: string, sessionId: string, since?: string) =>
    request<EventEnvelope[]>(
      `/macs/${macId}/sessions/${sessionId}/events${since ? `?since=${encodeURIComponent(since)}` : ""}`
    ),
  workspaceTree: (macId: string, sessionId: string) =>
    request<WorkspaceNode>(`/macs/${macId}/sessions/${sessionId}/workspace/tree`),
  workspaceFile: (macId: string, sessionId: string, path: string) =>
    request<{ path: string; name: string; text?: string; binary?: boolean; mime?: string; size: number }>(
      `/macs/${macId}/sessions/${sessionId}/workspace/file?path=${encodeURIComponent(path)}`
    ),
  downloadUrl: (macId: string, sessionId: string, path: string) =>
    `${API_BASE}/macs/${macId}/sessions/${sessionId}/workspace/download?path=${encodeURIComponent(path)}`,
  listProviders: (macId: string) =>
    request<ProvidersResponse>(`/macs/${macId}/providers`),
  startSession: (
    macId: string,
    body: {
      goal: string;
      max_rounds?: number;
      provider?: string;
      model?: string;
      task_id?: string;
    }
  ) =>
    request<{ session_id: string; path: string; status: string }>(`/macs/${macId}/sessions`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  resumeSession: (macId: string, sessionId: string) =>
    request<{ session_id: string; path: string; status: string }>(
      `/macs/${macId}/sessions/${sessionId}/resume`,
      { method: "POST", body: JSON.stringify({}) }
    ),
  stopSession: (macId: string, sessionId: string) =>
    request<{ session_id: string; path: string; status: string }>(
      `/macs/${macId}/sessions/${sessionId}/stop`,
      { method: "POST", body: JSON.stringify({}) }
    ),
  browse: (path: string) =>
    request<DirEntry[]>("/browse", { method: "POST", body: JSON.stringify({ path }) }),
  streamUrl: (macId: string, sessionId: string) =>
    `${API_BASE}/macs/${macId}/sessions/${sessionId}/stream`,
};
