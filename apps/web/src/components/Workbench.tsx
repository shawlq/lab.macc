import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { useConsoleStore } from "../stores/consoleStore";
import { SequenceDiagram } from "./SequenceDiagram";
import { ArtifactModal } from "./ArtifactModal";
import type { WorkspaceNode } from "../api/client";

const TABS = [
  { id: "progress", label: "Progress" },
  { id: "workspace", label: "Workspace" },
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
    selection,
    setSelection,
    refreshSnapshot,
    loadWorkspace,
    openFile,
    openArtifacts,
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
            Load a MAC project directory, then pick a session to follow Main → AA / SA / EA
            dispatch progress and open deliverables.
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
      <div className="flex min-h-0 flex-1 flex-col overflow-auto p-4">
        {loading && !snapshot && <p className="text-sm text-ink-400">Loading…</p>}
        {tab === "progress" && snapshot && (
          <SequenceDiagram
            snapshot={snapshot}
            events={events}
            selection={selection}
            onSelect={setSelection}
            onOpenArtifacts={openArtifacts}
          />
        )}
        {tab === "workspace" && (
          <WorkspaceView
            tree={workspaceTree}
            preview={filePreview}
            onOpen={(p) => void openFile(p)}
            onSelectFile={(p) => setSelection({ kind: "file", path: p })}
          />
        )}
      </div>
      <ArtifactModal />
    </main>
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
