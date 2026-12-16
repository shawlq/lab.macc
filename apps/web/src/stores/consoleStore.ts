import { create } from "zustand";
import {
  api,
  type ClusterSnapshot,
  type EventEnvelope,
  type MacInfo,
  type SessionSummary,
  type WorkspaceNode,
} from "../api/client";

export type Selection =
  | { kind: "cluster" }
  | { kind: "team"; id: string }
  | { kind: "agent"; id: string }
  | { kind: "task"; id: string }
  | { kind: "file"; path: string }
  | { kind: "round"; id: string }
  | null;

type TabId = "progress" | "workspace";

type State = {
  macs: MacInfo[];
  sessionsByMac: Record<string, SessionSummary[]>;
  selectedMacId: string | null;
  selectedSessionId: string | null;
  snapshot: ClusterSnapshot | null;
  events: EventEnvelope[];
  workspaceTree: WorkspaceNode | null;
  filePreview: { path: string; text?: string; binary?: boolean; name: string } | null;
  selection: Selection;
  tab: TabId;
  artifactModalPaths: string[] | null;
  loading: boolean;
  error: string | null;
  stats: Awaited<ReturnType<typeof api.stats>> | null;

  setTab: (tab: TabId) => void;
  setSelection: (sel: Selection) => void;
  openArtifacts: (paths: string[]) => void;
  closeArtifacts: () => void;
  refreshMacs: () => Promise<void>;
  refreshStats: () => Promise<void>;
  registerMac: (path: string) => Promise<void>;
  removeMac: (id: string) => Promise<void>;
  selectMac: (id: string | null) => Promise<void>;
  selectSession: (macId: string, sessionId: string) => Promise<void>;
  refreshSnapshot: () => Promise<void>;
  loadWorkspace: () => Promise<void>;
  openFile: (path: string) => Promise<void>;
  startSession: (
    goal: string,
    maxRounds?: number,
    provider?: string,
    model?: string
  ) => Promise<void>;
  stopSession: () => Promise<void>;
};

export const useConsoleStore = create<State>((set, get) => ({
  macs: [],
  sessionsByMac: {},
  selectedMacId: null,
  selectedSessionId: null,
  snapshot: null,
  events: [],
  workspaceTree: null,
  filePreview: null,
  selection: null,
  tab: "progress",
  artifactModalPaths: null,
  loading: false,
  error: null,
  stats: null,

  setTab: (tab) => set({ tab }),
  setSelection: (selection) => set({ selection }),
  openArtifacts: (paths) => {
    const cleaned = paths.map((p) => p.trim()).filter(Boolean);
    if (!cleaned.length) return;
    set({ artifactModalPaths: cleaned });
  },
  closeArtifacts: () => set({ artifactModalPaths: null }),

  refreshStats: async () => {
    const stats = await api.stats();
    set({ stats });
  },

  refreshMacs: async () => {
    set({ loading: true, error: null });
    try {
      const macs = await api.listMacs();
      const sessionsByMac: Record<string, SessionSummary[]> = {};
      await Promise.all(
        macs.map(async (m) => {
          try {
            sessionsByMac[m.id] = await api.listSessions(m.id);
          } catch {
            sessionsByMac[m.id] = [];
          }
        })
      );
      set({ macs, sessionsByMac, loading: false });
      await get().refreshStats();
    } catch (e) {
      set({ loading: false, error: (e as Error).message });
    }
  },

  registerMac: async (path: string) => {
    set({ loading: true, error: null });
    try {
      const mac = await api.registerMac(path);
      await get().refreshMacs();
      await get().selectMac(mac.id);
    } catch (e) {
      set({ loading: false, error: (e as Error).message });
      throw e;
    }
  },

  removeMac: async (id: string) => {
    await api.deleteMac(id);
    const { selectedMacId } = get();
    if (selectedMacId === id) {
      set({
        selectedMacId: null,
        selectedSessionId: null,
        snapshot: null,
        events: [],
        workspaceTree: null,
      });
    }
    await get().refreshMacs();
  },

  selectMac: async (id) => {
    set({ selectedMacId: id, selectedSessionId: null, snapshot: null, events: [], selection: null });
    if (!id) return;
    const sessions = await api.listSessions(id);
    set((s) => ({ sessionsByMac: { ...s.sessionsByMac, [id]: sessions } }));
  },

  selectSession: async (macId, sessionId) => {
    set({
      loading: true,
      error: null,
      selectedMacId: macId,
      selectedSessionId: sessionId,
      selection: { kind: "cluster" },
      tab: "progress",
      filePreview: null,
      workspaceTree: null,
      artifactModalPaths: null,
    });
    try {
      const [snapshot, events] = await Promise.all([
        api.snapshot(macId, sessionId),
        api.events(macId, sessionId),
      ]);
      set({ snapshot, events, loading: false });
    } catch (e) {
      set({ loading: false, error: (e as Error).message });
    }
  },

  refreshSnapshot: async () => {
    const { selectedMacId, selectedSessionId } = get();
    if (!selectedMacId || !selectedSessionId) return;
    const [snapshot, events] = await Promise.all([
      api.snapshot(selectedMacId, selectedSessionId),
      api.events(selectedMacId, selectedSessionId),
    ]);
    set({ snapshot, events });
  },

  loadWorkspace: async () => {
    const { selectedMacId, selectedSessionId } = get();
    if (!selectedMacId || !selectedSessionId) return;
    const workspaceTree = await api.workspaceTree(selectedMacId, selectedSessionId);
    set({ workspaceTree });
  },

  openFile: async (path: string) => {
    const { selectedMacId, selectedSessionId } = get();
    if (!selectedMacId || !selectedSessionId) return;
    const file = await api.workspaceFile(selectedMacId, selectedSessionId, path);
    set({
      filePreview: { path: file.path, text: file.text, binary: file.binary, name: file.name },
      selection: { kind: "file", path },
    });
  },

  startSession: async (goal, maxRounds, provider, model) => {
    const { selectedMacId } = get();
    if (!selectedMacId) throw new Error("No MAC selected");
    set({ loading: true, error: null });
    try {
      const result = await api.startSession(selectedMacId, {
        goal,
        max_rounds: maxRounds,
        provider,
        model,
      });
      await get().refreshMacs();
      if (result.session_id && !result.session_id.startsWith("pending-")) {
        await get().selectSession(selectedMacId, result.session_id);
      }
      set({ loading: false });
    } catch (e) {
      set({ loading: false, error: (e as Error).message });
      throw e;
    }
  },

  stopSession: async () => {
    const { selectedMacId, selectedSessionId } = get();
    if (!selectedMacId || !selectedSessionId) throw new Error("No session selected");
    if (!window.confirm("Stop this session? Running agents will be terminated.")) return;
    set({ loading: true, error: null });
    try {
      await api.stopSession(selectedMacId, selectedSessionId);
      await get().refreshMacs();
      await get().selectSession(selectedMacId, selectedSessionId);
      set({ loading: false });
    } catch (e) {
      set({ loading: false, error: (e as Error).message });
      throw e;
    }
  },
}));
