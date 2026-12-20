import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api, type DirEntry } from "../api/client";

type Props = {
  open: boolean;
  onClose: () => void;
  onSubmit: (path: string) => Promise<void>;
};

export function AddMacModal({ open, onClose, onSubmit }: Props) {
  const [path, setPath] = useState("/home/atom/workdir/workboard/apps/laboratory");
  const [entries, setEntries] = useState<DirEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    void load(path);
  }, [open]);

  async function load(p: string) {
    setError(null);
    try {
      const list = await api.browse(p);
      setEntries(list);
      setPath(p);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="panel w-full max-w-2xl rounded-lg shadow-2xl">
        <div className="flex items-center justify-between border-b border-ink-700 px-4 py-3">
          <h2 className="font-display text-lg font-semibold">Add Multi-Agent Cluster</h2>
          <button className="btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="space-y-3 p-4">
          <label className="block text-sm text-ink-300">
            MAC directory path
            <input
              className="mt-1 w-full rounded border border-ink-600 bg-ink-950 px-3 py-2 font-mono text-sm"
              value={path}
              onChange={(e) => setPath(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void load(path);
              }}
            />
          </label>
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={() => void load(path)}>
              Browse
            </button>
            <button
              className="btn-primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  await onSubmit(path);
                  onClose();
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Loading…" : "Load MAC"}
            </button>
          </div>
          {error && <p className="text-sm text-rose-300">{error}</p>}
          <div className="max-h-72 overflow-auto rounded border border-ink-700 bg-ink-950/80">
            {entries.map((e) => (
              <button
                key={e.path}
                className="flex w-full items-center justify-between border-b border-ink-800 px-3 py-2 text-left text-sm hover:bg-ink-800/60"
                onClick={() => {
                  if (e.type === "directory") void load(e.path);
                }}
                disabled={e.type !== "directory"}
              >
                <span className="font-mono">
                  {e.type === "directory" ? "📁 " : "📄 "}
                  {e.name}
                </span>
                {e.has_mac_yaml && (
                  <span className="status-pill bg-accent/20 text-accent">mac.yaml</span>
                )}
              </button>
            ))}
          </div>
          <p className="text-xs text-ink-400">
            Select a directory that contains <code className="text-ink-200">mac.yaml</code>, then click
            Load MAC.
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
}
