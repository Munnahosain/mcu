"use client";

import { useEffect, useRef, useState } from "react";
import { PresetChips } from "@/components/ui/SettingsKit";
import Switch from "@/components/ui/Switch";

const primaryButton = "rounded-full bg-primary px-5 py-2 text-[13px] font-semibold text-[var(--brand-ink,#071b17)] disabled:opacity-50";
const field = "w-full rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary";
const PROVIDERS: { id: CleanerProvider; label: string }[] = [{ id: "claude", label: "Claude" }, { id: "openai", label: "ChatGPT" }];
const message = (error: unknown) => (error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : "Something went wrong.");

function Choices<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; label: string }[]; value: T; onChange: (id: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="mr-auto text-[13px] font-semibold text-foreground">{label}</span>
      {options.map((option) => (
        <button key={option.id} type="button" aria-pressed={value === option.id} onClick={() => onChange(option.id)} className={`rounded-full border px-4 py-1.5 text-[13px] font-semibold ${value === option.id ? "cl-soft border-primary/50 text-primary" : "border-[var(--card-border)] text-[var(--text-secondary)]"}`}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** A floating space-map bubble that can also be dragged out of the way. */
export function Bubble({ x, y, diameter, index, title, name, size, onOpen }: {
  x: number; y: number; diameter: number; index: number; title: string; name: string; size: string; onOpen: () => void;
}) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragged = useRef(false);

  const start = (event: React.PointerEvent) => {
    const origin = { x: event.clientX - offset.x, y: event.clientY - offset.y };
    const from = { x: event.clientX, y: event.clientY };
    dragged.current = false;
    const move = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 5) dragged.current = true;
      if (dragged.current) setOffset({ x: e.clientX - origin.x, y: e.clientY - origin.y });
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  return (
    <div
      className={`!absolute touch-none ${index % 2 ? "cl-float-b" : "cl-float"}`}
      style={{ left: `${x}%`, top: `${y}%`, width: diameter, height: diameter, translate: `calc(-50% + ${offset.x}px) calc(-50% + ${offset.y}px)`, animationDelay: `${index * -0.7}s` }}
    >
      <button type="button" title={title} onPointerDown={start} onClick={() => { if (!dragged.current) onOpen(); }} className="cl-soft flex h-full w-full cursor-grab flex-col items-center justify-center rounded-full border border-primary/50 px-2 text-center transition-[scale] hover:scale-105 active:cursor-grabbing">
        <span className="w-full truncate text-[11px] font-semibold text-foreground">{name}</span>
        <span className="font-mono text-[10px] text-[var(--text-muted)]">{size}</span>
      </button>
    </div>
  );
}

export function HistoryView({ api, format }: { api: CleanerBridge; format: (bytes: number) => string }) {
  const [items, setItems] = useState<CleanerHistory[] | null>(null);
  useEffect(() => { void api.history().then(setItems).catch(() => setItems([])); }, [api]);
  if (!items) return null;
  if (!items.length) return <p className="cl-card py-14 text-center text-sm font-semibold text-foreground">No history yet</p>;
  return (
    <>
      <section className="cl-card space-y-1 p-3">
        {items.map((item) => (
          <div key={item.at} className="flex items-center gap-3 px-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground" title={item.names.join(", ")}>{item.action}: {item.names.join(", ")}</p>
              <p className="text-xs text-[var(--text-muted)]">{new Date(item.at).toLocaleString()}</p>
            </div>
            {item.bytes > 0 && <span className="font-mono text-[13px] font-semibold text-foreground">{format(item.bytes)}</span>}
          </div>
        ))}
      </section>
      <button type="button" onClick={() => void api.clearHistory().then(() => setItems([]))} className="text-[13px] font-semibold text-primary">Clear history</button>
    </>
  );
}

export function SettingsView({ api, settings, onSave }: { api: CleanerBridge; settings: CleanerSettings; onSave: (patch: Partial<CleanerSettings>) => void }) {
  const [keys, setKeys] = useState<CleanerKeys | null>(null);
  const [draft, setDraft] = useState<Record<CleanerProvider, string>>({ claude: "", openai: "" });
  const [error, setError] = useState("");
  useEffect(() => { void api.assistantStatus().then(setKeys).catch((e) => setError(message(e))); }, [api]);
  const act = (job: Promise<CleanerKeys>, provider: CleanerProvider) => {
    setError("");
    void job.then((next) => { setKeys(next); setDraft((d) => ({ ...d, [provider]: "" })); }).catch((e) => setError(message(e)));
  };

  return (
    <div className="space-y-4">
      <section className="cl-card space-y-5 p-5">
        <div className="flex items-center justify-between gap-4">
          <span className="text-sm font-semibold text-foreground">Ask before cleaning</span>
          <Switch label="Ask before cleaning" checked={settings.askBeforeCleaning} onChange={() => onSave({ askBeforeCleaning: !settings.askBeforeCleaning })} />
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-sm font-semibold text-foreground">Scan when the app opens</span>
          <Switch label="Scan when the app opens" checked={settings.scanOnStart} onChange={() => onSave({ scanOnStart: !settings.scanOnStart })} />
        </div>
        <Choices label="Background" options={["mist", "grid", "dots", "grain"].map((id) => ({ id: id as CleanerSettings["background"], label: id[0].toUpperCase() + id.slice(1) }))} value={settings.background} onChange={(background) => onSave({ background })} />
        <PresetChips label="Large file size" values={[100, 250, 500, 1000]} current={settings.largeMb} unit=" MB" onPick={(largeMb) => onSave({ largeMb })} />
      </section>
      <section className="cl-card space-y-4 p-5">
        <h2 className="text-sm font-bold text-foreground">API keys</h2>
        {PROVIDERS.map(({ id, label }) => (
          <div key={id} className="flex flex-wrap items-center gap-2">
            <span className="w-20 text-[13px] font-semibold text-foreground">{label}</span>
            <input type="password" autoComplete="off" aria-label={`${label} API key`} placeholder={keys?.providers[id] ? "Saved" : "API key"} value={draft[id]} onChange={(e) => setDraft((d) => ({ ...d, [id]: e.target.value }))} className={`${field} min-w-0 flex-1`} />
            <button type="button" disabled={!draft[id]} onClick={() => act(api.saveKey(id, draft[id]), id)} className={primaryButton}>Save</button>
            {keys?.providers[id] && <button type="button" onClick={() => act(api.removeKey(id), id)} className="text-[13px] font-semibold text-rose-500">Remove</button>}
          </div>
        ))}
        {error && <p role="alert" className="text-[13px] text-rose-500">{error}</p>}
      </section>
    </div>
  );
}

export function AssistantView({ api, summary, onSettings }: { api: CleanerBridge; summary: string; onSettings: () => void }) {
  const [keys, setKeys] = useState<CleanerKeys | null>(null);
  const [provider, setProvider] = useState<CleanerProvider>("claude");
  const [question, setQuestion] = useState("");
  const [share, setShare] = useState(true);
  const [chat, setChat] = useState<{ role: "you" | "assistant"; text: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    void api.assistantStatus().then((next) => {
      setKeys(next);
      if (!next.providers.claude && next.providers.openai) setProvider("openai");
    }).catch((e) => setError(message(e)));
  }, [api]);

  const send = async () => {
    const text = question.trim();
    if (!text || busy) return;
    setBusy(true);
    setError("");
    setChat((c) => [...c, { role: "you", text }]);
    setQuestion("");
    try {
      const { answer } = await api.ask(provider, text, share ? summary : "");
      setChat((c) => [...c, { role: "assistant", text: answer }]);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="cl-card flex min-h-[460px] flex-col gap-3 p-4">
      <Choices label="Provider" options={PROVIDERS} value={provider} onChange={setProvider} />
      <div className="flex-1 space-y-3 overflow-y-auto" aria-live="polite">
        {chat.map((turn, i) => (
          <p key={i} className={`w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm text-foreground ${turn.role === "you" ? "cl-soft ml-auto" : "border border-[var(--card-border)]"}`}>{turn.text}</p>
        ))}
        {busy && <p className="text-[13px] text-[var(--text-muted)]">Thinking…</p>}
      </div>
      {error && <p role="alert" className="text-[13px] text-rose-500">{error}</p>}
      {keys && !keys.providers[provider] ? (
        <button type="button" onClick={onSettings} className={`${primaryButton} self-center`}>Add API key</button>
      ) : (
        <>
          <div className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]" title={summary}>
            <Switch label="Share scan summary" checked={share} onChange={() => setShare((v) => !v)} /> Share scan summary
          </div>
          <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="flex gap-2">
            <input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={4000} placeholder="Ask" aria-label="Question" className={field} />
            <button type="submit" disabled={busy || !question.trim()} className={primaryButton}>Send</button>
          </form>
        </>
      )}
    </section>
  );
}
