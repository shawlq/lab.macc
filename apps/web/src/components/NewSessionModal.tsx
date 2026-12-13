import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { api, type ProviderInfo, type ProvidersResponse } from "../api/client";

type Props = {
  open: boolean;
  macId: string | null;
  macName: string;
  onClose: () => void;
  onSubmit: (
    goal: string,
    maxRounds?: number,
    provider?: string,
    model?: string
  ) => Promise<void>;
};

export function NewSessionModal({ open, macId, macName, onClose, onSubmit }: Props) {
  const [goal, setGoal] = useState("");
  const [maxRounds, setMaxRounds] = useState(2);
  const [provider, setProvider] = useState("local_qwen");
  const [modelOverride, setModelOverride] = useState("");
  const [providersData, setProvidersData] = useState<ProvidersResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingProviders, setLoadingProviders] = useState(false);

  useEffect(() => {
    if (!open || !macId) return;
    setLoadingProviders(true);
    setError(null);
    void api
      .listProviders(macId)
      .then((data) => {
        setProvidersData(data);
        const def = data.default || data.providers[0]?.id || "local_qwen";
        setProvider(def);
        setModelOverride("");
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoadingProviders(false));
  }, [open, macId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  const selected: ProviderInfo | undefined = useMemo(
    () => providersData?.providers.find((p) => p.id === provider),
    [providersData, provider]
  );

  const effectiveModel = modelOverride.trim() || selected?.model || "";

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="panel flex max-h-[min(90vh,820px)] w-full max-w-4xl flex-col overflow-hidden rounded-xl shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-session-title"
      >
        <header className="flex shrink-0 items-center justify-between border-b border-ink-700 px-5 py-4">
          <div>
            <div className="text-[11px] uppercase tracking-[0.18em] text-accent">New Session</div>
            <h2 id="new-session-title" className="font-display text-xl font-semibold">
              {macName}
            </h2>
          </div>
          <button className="btn-ghost" onClick={onClose} type="button" disabled={busy}>
            Close Esc
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
            <section className="space-y-3">
              <label className="block text-sm text-ink-300">
                Goal
                <textarea
                  className="mt-2 w-full min-h-[220px] resize-y rounded-lg border border-ink-600 bg-ink-900/80 px-4 py-3 text-base leading-relaxed text-ink-50"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="Describe the cluster goal in detail…"
                  autoFocus
                />
              </label>
              <label className="block max-w-xs text-sm text-ink-300">
                Max rounds
                <input
                  type="number"
                  min={1}
                  className="mt-1 w-full rounded border border-ink-600 bg-ink-950 px-3 py-2"
                  value={maxRounds}
                  onChange={(e) => setMaxRounds(Number(e.target.value))}
                />
              </label>
            </section>

            <section className="space-y-4">
              <div>
                <div className="mb-2 text-sm text-ink-300">Model pathway</div>
                {loadingProviders && (
                  <p className="text-xs text-ink-500">Loading providers from MAC…</p>
                )}
                <div className="space-y-2">
                  {(providersData?.providers || []).map((p) => {
                    const active = p.id === provider;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className={`w-full rounded-lg border px-4 py-3 text-left transition ${
                          active
                            ? "border-accent bg-accent/10 ring-1 ring-accent/50"
                            : "border-ink-700 bg-ink-900/50 hover:border-ink-500"
                        }`}
                        onClick={() => {
                          setProvider(p.id);
                          setModelOverride("");
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium">{p.label}</span>
                          {p.is_default && (
                            <span className="status-pill bg-ink-700 text-ink-300">default</span>
                          )}
                        </div>
                        <div className="mt-1 break-all font-mono text-[11px] text-accent">
                          {p.model || "(no model configured)"}
                        </div>
                        {p.endpoint && (
                          <div className="mt-0.5 truncate font-mono text-[10px] text-ink-500">
                            {p.endpoint}
                          </div>
                        )}
                        {p.note && (
                          <p className="mt-2 text-[11px] leading-snug text-ink-400">{p.note}</p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {selected && (
                <div className="rounded-lg border border-ink-700 bg-ink-900/60 px-4 py-3">
                  <div className="text-[11px] uppercase tracking-wider text-ink-500">Will use</div>
                  <div className="mt-1 text-sm">
                    <span className="text-ink-300">{selected.label}</span>
                    <span className="mx-2 text-ink-600">·</span>
                    <span className="break-all font-mono text-accent">
                      {effectiveModel || "—"}
                    </span>
                  </div>
                  <label className="mt-3 block text-xs text-ink-400">
                    Override model (optional)
                    <input
                      className="mt-1 w-full rounded border border-ink-600 bg-ink-950 px-3 py-2 font-mono text-sm"
                      value={modelOverride}
                      onChange={(e) => setModelOverride(e.target.value)}
                      placeholder={selected.model || "model id"}
                    />
                  </label>
                </div>
              )}

              {error && <p className="text-sm text-rose-300">{error}</p>}
            </section>
          </div>
        </div>

        <footer className="flex shrink-0 items-center justify-end gap-3 border-t border-ink-700 bg-ink-900/80 px-5 py-4">
          <button className="btn-ghost" onClick={onClose} type="button" disabled={busy}>
            Cancel
          </button>
          <button
            className="btn-primary min-w-[120px]"
            type="button"
            disabled={busy || !goal.trim()}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await onSubmit(
                  goal.trim(),
                  maxRounds,
                  provider,
                  modelOverride.trim() || undefined
                );
                onClose();
                setGoal("");
                setModelOverride("");
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Starting…" : "Start Session"}
          </button>
        </footer>
      </div>
    </div>,
    document.body
  );
}
