"use client";

import { setSoundOn, soundIsOn } from "@/lib/sounds";
import { useEffect, useRef, useState } from "react";
import { Folder } from "@/components/ui/kit-icons";
import { Frost } from "./frost";
import { Heat } from "./heat";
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

/** Counts towards a new value instead of jumping to it. */
export function Count({ value, format }: { value: number; format: (n: number) => React.ReactNode }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    const began = performance.now();
    const length = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 900;
    let frame = 0;
    const step = (now: number) => {
      const t = length ? Math.max(0, Math.min(1, (now - began) / length)) : 1;
      from.current = start + (value - start) * (1 - Math.pow(1 - t, 3));
      setShown(t === 1 ? value : from.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{format(shown)}</>;
}

/** Shown once a clean has finished. */
export function Freed({ bytes, skipped, format, onClose }: { bytes: number; skipped: number; format: (n: number) => string; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Cleaning finished" className="cl-veil fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <Heat mode="field" heat={0} className="pointer-events-none !absolute inset-0 h-full w-full" />
      <Frost frozen onLight={document.documentElement.classList.contains("light")} />
      <div className="cl-done relative flex w-full max-w-sm flex-col items-center gap-4 rounded-[28px] border border-[var(--card-border)] bg-[var(--background)] p-8 text-center" onClick={(e) => e.stopPropagation()}>
        <div className="relative flex h-24 w-24 items-center justify-center">
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} aria-hidden className="cl-spark !absolute h-2 w-2 rounded-full bg-primary" style={{ "--a": `${i * 30}deg` } as React.CSSProperties} />
          ))}
          <svg viewBox="0 0 96 96" className="h-24 w-24" aria-hidden>
            <circle cx="48" cy="48" r="42" fill="none" stroke="var(--primary)" strokeWidth="6" className="cl-draw" pathLength={100} />
            <path d="M30 50 43 62 67 36" fill="none" stroke="var(--primary)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" className="cl-draw cl-draw-late" pathLength={100} />
          </svg>
        </div>
        <p className="text-5xl font-extrabold tracking-[-0.03em] tabular-nums text-foreground"><Count value={bytes} format={format} /></p>
        <p className="text-sm font-semibold text-[var(--text-secondary)]">freed{skipped ? ` · ${skipped} skipped` : ""}</p>
        <button type="button" autoFocus onClick={onClose} className={primaryButton}>Done</button>
      </div>
    </div>
  );
}

/** A floating space-map bubble that can also be dragged out of the way. */
export function Bubble({ x, y, diameter, index, heat, title, name, size, onOpen }: {
  x: number; y: number; diameter: number; index: number; heat: number; title: string; name: string; size: string; onOpen: () => void;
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
      style={{ left: `clamp(${diameter / 2 + 8}px, ${x}%, calc(100% - ${diameter / 2 + 8}px))`, top: `clamp(${diameter / 2 + 8}px, ${y}%, calc(100% - ${diameter / 2 + 8}px))`, width: diameter, height: diameter, translate: `calc(-50% + ${offset.x}px) calc(-50% + ${offset.y}px)`, animationDelay: `${index * -0.7}s` }}
    >
      <div className="cl-pop h-full w-full" style={{ animationDelay: `${index * 45}ms` }}>
      <button type="button" title={title} onPointerDown={start} onClick={() => { if (!dragged.current) onOpen(); }} className="cl-bubble flex h-full w-full cursor-grab flex-col items-center justify-center rounded-full px-2 text-center active:cursor-grabbing">
        <Heat mode="orb" heat={heat} seed={((index * 37) % 11) / 11} className="pointer-events-none !absolute -inset-[22%] h-[144%] w-[144%] max-w-none" />
        <span className={`force-white relative w-full truncate font-bold text-white ${diameter < 90 ? "text-[11px]" : "text-[14px]"}`}>{name}</span>
        <span className={`force-white relative whitespace-nowrap font-mono font-semibold text-white ${diameter < 90 ? "text-[9.5px]" : "text-[12px]"}`}>{size}</span>
      </button>
      </div>
    </div>
  );
}

/** What a cleanup category holds, shown under its row before anything is deleted. */
export function FileList({ api, id, format, onKept }: { api: CleanerBridge; id: string; format: (bytes: number) => string; onKept: (settings: CleanerSettings) => void }) {
  const [result, setResult] = useState<{ total: number; files: CleanerItem[] } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { void api.files?.(id).then(setResult).catch((e) => setError(message(e))); }, [api, id]);
  if (error) return <p role="alert" className="px-4 pb-3 text-[13px] text-rose-500">{error}</p>;
  if (!result) return <p className="px-4 pb-3 text-[13px] text-[var(--text-muted)]">Reading…</p>;
  const keep = (file: CleanerItem) => void api.keepFile?.(file.id).then(onKept).catch((e) => setError(message(e)));
  return (
    <div className="cl-enter mx-3 mb-2 max-h-72 overflow-y-auto rounded-2xl border border-[var(--card-border)] p-1">
      {result.files.map((file) => (
        <div key={file.id} className="flex items-center gap-3 rounded-xl px-3 py-1.5 hover:bg-[var(--hover-bg)]">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-foreground">{file.name}</p>
            <p className="truncate font-mono text-[10.5px] text-[var(--text-muted)]" title={file.path}>{file.path}</p>
          </div>
          <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-foreground">{format(file.sizeBytes)}</span>
          <button type="button" onClick={() => keep(file)} title="Never delete this file" className="shrink-0 text-[12px] font-semibold text-primary">Keep</button>
          <button type="button" onClick={() => void api.open(file.id)} aria-label="Show in folder" title="Show in folder" className="shrink-0 text-[var(--text-muted)] hover:text-foreground"><Folder size={14} /></button>
        </div>
      ))}
      {result.total > result.files.length && <p className="px-3 py-2 text-[12px] text-[var(--text-muted)]">Largest {result.files.length} of {result.total}</p>}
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

export function SettingsView({ api, settings, onSave, onKept }: { api: CleanerBridge; settings: CleanerSettings; onSave: (patch: Partial<CleanerSettings>) => void; onKept: (settings: CleanerSettings) => void }) {
  const [sound, setSound] = useState(soundIsOn);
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
        <div className="flex items-center justify-between gap-4">
          <span className="text-sm font-semibold text-foreground">Sounds</span>
          <Switch label="Sounds" checked={sound} onChange={() => { setSoundOn(!sound); setSound(!sound); }} />
        </div>
        <PresetChips label="Large file size" values={[100, 250, 500, 1000]} current={settings.largeMb} unit=" MB" onPick={(largeMb) => onSave({ largeMb })} />
      </section>
      {api.excludeFolder && (
        <section className="cl-card space-y-3 p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-foreground">Kept</h2>
            <button type="button" onClick={() => void api.excludeFolder?.().then(onKept).catch((e) => setError(message(e)))} className={primaryButton}>Add folder</button>
          </div>
          {(settings.excluded ?? []).map((kept) => (
            <div key={kept} className="flex items-center gap-3">
              <p className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-foreground" title={kept}>{kept}</p>
              <button type="button" onClick={() => void api.removeExclusion?.(kept).then(onKept).catch((e) => setError(message(e)))} className="text-[13px] font-semibold text-rose-500">Remove</button>
            </div>
          ))}
        </section>
      )}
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
