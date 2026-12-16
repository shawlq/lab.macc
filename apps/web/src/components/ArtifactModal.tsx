import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import ReactMarkdown from "react-markdown";
import { api } from "../api/client";
import { useConsoleStore } from "../stores/consoleStore";

type TreeNode = {
  name: string;
  path: string;
  type: "file" | "directory";
  children?: TreeNode[];
};

function buildPathTree(paths: string[]): TreeNode {
  const root: TreeNode = { name: "artifacts", path: "", type: "directory", children: [] };

  for (const raw of paths) {
    const parts = raw.split("/").filter(Boolean);
    if (!parts.length) continue;
    let cursor = root;
    let acc = "";
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      acc = acc ? `${acc}/${part}` : part;
      const isFile = i === parts.length - 1;
      cursor.children ||= [];
      let child = cursor.children.find((c) => c.name === part);
      if (!child) {
        child = {
          name: part,
          path: acc,
          type: isFile ? "file" : "directory",
          children: isFile ? undefined : [],
        };
        cursor.children.push(child);
      } else if (!isFile && child.type === "file") {
        // path collision: treat as directory container
        child.type = "directory";
        child.children ||= [];
      }
      cursor = child;
    }
  }

  const sortRec = (n: TreeNode) => {
    if (!n.children) return;
    n.children.sort((a, b) => {
      if (a.type !== b.type) return a.type === "directory" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    n.children.forEach(sortRec);
  };
  sortRec(root);
  return root;
}

function collectDirsToExpand(paths: string[], selected: string | null): Set<string> {
  const out = new Set<string>([""]);
  const seeds = selected ? [selected, ...paths] : paths;
  for (const p of seeds) {
    const parts = p.split("/").filter(Boolean);
    let acc = "";
    for (let i = 0; i < parts.length - 1; i++) {
      acc = acc ? `${acc}/${parts[i]}` : parts[i];
      out.add(acc);
    }
  }
  return out;
}

export function ArtifactModal() {
  const {
    artifactModalPaths,
    closeArtifacts,
    selectedMacId,
    selectedSessionId,
    setSelection,
  } = useConsoleStore();

  const paths = artifactModalPaths;
  const tree = useMemo(() => (paths?.length ? buildPathTree(paths) : null), [paths]);

  const [currentPath, setCurrentPath] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set([""]));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    path: string;
    name: string;
    text?: string;
    binary?: boolean;
  } | null>(null);

  useEffect(() => {
    if (!paths?.length) {
      setCurrentPath(null);
      return;
    }
    const first = paths[0];
    setCurrentPath(first);
    setExpanded(collectDirsToExpand(paths, first));
  }, [paths]);

  useEffect(() => {
    if (!paths || !currentPath || !selectedMacId || !selectedSessionId) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void api
      .workspaceFile(selectedMacId, selectedSessionId, currentPath)
      .then((file) => {
        if (cancelled) return;
        setPreview({
          path: file.path,
          name: file.name,
          text: file.text,
          binary: file.binary,
        });
        setSelection({ kind: "file", path: file.path });
        setLoading(false);
      })
      .catch((e) => {
        if (cancelled) return;
        setError((e as Error).message);
        setPreview(null);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [paths, currentPath, selectedMacId, selectedSessionId, setSelection]);

  useEffect(() => {
    if (!paths) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeArtifacts();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paths, closeArtifacts]);

  if (!paths?.length || !tree) return null;

  const download =
    selectedMacId && selectedSessionId && currentPath
      ? api.downloadUrl(selectedMacId, selectedSessionId, currentPath)
      : null;

  const toggleDir = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={closeArtifacts}
    >
      <div
        className="panel flex h-[85vh] w-full max-w-5xl flex-col rounded-lg shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-ink-700 px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-semibold">Deliverables</h2>
            <p className="truncate font-mono text-[11px] text-ink-500">
              {currentPath || `${paths.length} files`}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {download && (
              <a className="btn-ghost text-xs" href={download} target="_blank" rel="noreferrer">
                Download
              </a>
            )}
            <button className="btn-ghost text-xs" type="button" onClick={closeArtifacts}>
              Close
            </button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[280px_1fr]">
          <aside className="min-h-0 overflow-auto border-b border-ink-800 bg-ink-950/60 p-2 font-mono text-xs md:border-b-0 md:border-r">
            <div className="mb-2 px-1 text-[10px] uppercase tracking-wider text-ink-500">
              Files ({paths.length})
            </div>
            {(tree.children || []).map((node) => (
              <TreeItem
                key={node.path}
                node={node}
                depth={0}
                currentPath={currentPath}
                expanded={expanded}
                onToggle={toggleDir}
                onOpenFile={setCurrentPath}
              />
            ))}
          </aside>

          <section className="min-h-0 overflow-auto p-4">
            {loading && <p className="text-sm text-ink-400">Loading…</p>}
            {error && <p className="text-sm text-rose-300">{error}</p>}
            {!loading && !error && preview?.binary && (
              <p className="text-sm text-ink-400">Binary file — use Download to view.</p>
            )}
            {!loading && !error && preview?.text != null && (
              <div className="prose prose-invert max-w-none text-sm">
                {preview.name.endsWith(".md") || preview.name.endsWith(".markdown") ? (
                  <ReactMarkdown>{preview.text}</ReactMarkdown>
                ) : (
                  <pre className="whitespace-pre-wrap break-words font-mono text-xs text-ink-200">
                    {preview.text}
                  </pre>
                )}
              </div>
            )}
            {!loading && !error && preview && preview.text == null && !preview.binary && (
              <p className="text-sm text-ink-400">Empty file.</p>
            )}
            {!loading && !error && !preview && (
              <p className="text-sm text-ink-500">Select a file in the tree.</p>
            )}
          </section>
        </div>
      </div>
    </div>,
    document.body
  );
}

function TreeItem({
  node,
  depth,
  currentPath,
  expanded,
  onToggle,
  onOpenFile,
}: {
  node: TreeNode;
  depth: number;
  currentPath: string | null;
  expanded: Set<string>;
  onToggle: (path: string) => void;
  onOpenFile: (path: string) => void;
}) {
  const pad = { paddingLeft: `${depth * 12 + 4}px` };
  if (node.type === "directory") {
    const open = expanded.has(node.path);
    return (
      <div>
        <button
          type="button"
          style={pad}
          className="flex w-full items-center gap-1 truncate py-0.5 text-left text-ink-300 hover:text-lime-300"
          onClick={() => onToggle(node.path)}
          aria-expanded={open}
        >
          <span className="inline-block w-3 shrink-0 text-ink-500">{open ? "▾" : "▸"}</span>
          <span className="truncate">{node.name}/</span>
        </button>
        {open &&
          (node.children || []).map((c) => (
            <TreeItem
              key={c.path}
              node={c}
              depth={depth + 1}
              currentPath={currentPath}
              expanded={expanded}
              onToggle={onToggle}
              onOpenFile={onOpenFile}
            />
          ))}
      </div>
    );
  }

  const active = currentPath === node.path;
  return (
    <button
      type="button"
      style={pad}
      className={`flex w-full items-center gap-1 truncate py-0.5 text-left ${
        active
          ? "rounded bg-lime-500/30 text-lime-300"
          : "text-ink-200 hover:text-lime-300"
      }`}
      onClick={() => onOpenFile(node.path)}
      title={node.path}
    >
      <span className="inline-block w-3 shrink-0" />
      <span className="truncate">{node.name}</span>
    </button>
  );
}
