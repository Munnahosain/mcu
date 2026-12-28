"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  AppWindow, Broom, Bubbles, Check, ChevronLeft, ChevronRight, Copy, FileText, Folder, Gauge, Loader2, Radar, RefreshCw, Search, ShieldCheck, Trash2, History, MessageCircle, Settings,
} from "@/components/ui/kit-icons";
import { PresetChips } from "@/components/ui/SettingsKit";
import Switch from "@/components/ui/Switch";
import { AssistantView, Bubble, Count, FileList, Freed, HistoryView, SettingsView } from "./extras";
import { Cooling, Heat, heatColor, junkHeat } from "./heat";
import { TileArt, type ArtKind } from "./tiles";
import "./cleaner.css";

type View = "scan" | "cleanup" | "protection" | "speed" | "apps" | "space" | "large" | "duplicates" | "assistant" | "history" | "settings";

// A few buttons on top; a button with several tools shows them as a second row.
type Tool = [View, string, typeof Radar];
const GROUPS: { label: string; Icon: typeof Radar; tools: Tool[] }[] = [
  { label: "Home", Icon: Radar, tools: [["scan", "Smart Scan", Radar]] },
  { label: "Clean", Icon: Broom, tools: [["cleanup", "Cleanup", Broom]] },
  { label: "Files", Icon: Folder, tools: [["space", "Space Map", Bubbles], ["large", "Large Files", FileText], ["duplicates", "Duplicates", Copy]] },
  { label: "System", Icon: Gauge, tools: [["protection", "Protection", ShieldCheck], ["speed", "Speed", Gauge], ["apps", "Applications", AppWindow]] },
  { label: "Assistant", Icon: MessageCircle, tools: [["assistant", "Assistant", MessageCircle]] },
];
const EXTRA: Tool[] = [["history", "History", History], ["settings", "Settings", Settings]];
const RING = 2 * Math.PI * 108;
const FULL = 85; // percent used at which a drive turns red
const CHOICES = "mcu_cleanup_choices";
const savedChoices = (): Record<string, boolean> => {
  try { return JSON.parse(localStorage.getItem(CHOICES) || "{}"); } catch { return {}; }
};

const size = (bytes: number) => {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
};
const sum = (items: { sizeBytes: number }[]) => items.reduce((total, i) => total + i.sizeBytes, 0);

const subscribe = () => () => {};
const getEnv = () => (window.mcustockDesktop?.cleaner?.snapshot ? "ready" : window.mcustockDesktop?.isDesktop ? "outdated" : "web");

export default function CleanerPage() {
  const environment = useSyncExternalStore(subscribe, getEnv, () => "loading");
  if (environment === "loading") return null;
  if (environment !== "ready") {
    return (
      <div className="mono-icons flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
        <span className="cl-orb flex h-14 w-14 items-center justify-center rounded-full"><Broom size={24} /></span>
        <h1 className="text-xl font-semibold text-foreground">{environment === "web" ? "Desktop app required" : "Update the desktop app"}</h1>
        {environment === "web" && (
          <a href="https://github.com/Munnahosain/mcu/releases/latest" target="_blank" rel="noreferrer" className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-[var(--brand-ink,#071b17)]">
            Download
          </a>
        )}
      </div>
    );
  }
  return <Cleaner api={window.mcustockDesktop!.cleaner!} />;
}

function Cleaner({ api }: { api: CleanerBridge }) {
  const [view, setView] = useState<View>("scan");
  const [busy, setBusy] = useState<string | null>(null);
  const [current, setCurrent] = useState("");
  const [percent, setPercent] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [freed, setFreed] = useState<{ bytes: number; skipped: number } | null>(null);
  const [leaving, setLeaving] = useState<Set<string>>(new Set());
  const [cooling, setCooling] = useState<{ heat: number; bytes: number } | null>(null);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const change = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
  }, []);
  const closeFreed = useCallback(() => setFreed(null), []);
  const [disk, setDisk] = useState<(CleanerDrive & { drives: CleanerDrive[] }) | null>(null);
  const [junk, setJunk] = useState<CleanerItem[] | null>(null);
  const [large, setLarge] = useState<CleanerItem[] | null>(null);
  const [dupes, setDupes] = useState<CleanerItem[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [startup, setStartup] = useState<CleanerStartup[] | null>(null);
  const [apps, setApps] = useState<CleanerApp[] | null>(null);
  const [checks, setChecks] = useState<CleanerCheck[] | null>(null);
  const [trail, setTrail] = useState<{ id: string; name: string }[]>([{ id: "computer", name: "This PC" }]);
  const [space, setSpace] = useState<CleanerNode[] | null>(null);
  const [settings, setSettings] = useState<CleanerSettings>({ askBeforeCleaning: true, scanOnStart: true, largeMb: 500, background: "dots" });
  const [query, setQuery] = useState("");
  // What the user ticked or unticked in the cleanup list. The rest follows the default.
  const [choices, setChoices] = useState<Record<string, boolean>>(savedChoices);
  const isOn = useCallback((item: CleanerItem) => choices[item.id] ?? (item.safety === "safe" || item.category === "trash"), [choices]);
  const [peek, setPeek] = useState<string | null>(null);

  const run = useCallback(async (label: string, job: () => Promise<void>) => {
    setBusy(label);
    setNotice("");
    try {
      await job();
    } catch (error) {
      const text = error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : "Something went wrong.";
      if (text !== "Cancelled.") setNotice(text);
    } finally {
      setBusy(null);
      setCurrent("");
      setPercent(null);
    }
  }, []);

  useEffect(() => {
    if (!busy) return;
    const timer = window.setInterval(() => void api.progress().then((p) => {
      setCurrent(typeof p === "string" ? p : p.current);
      setPercent(typeof p === "string" ? null : p.percent);
    }).catch(() => {}), 400);
    return () => window.clearInterval(timer);
  }, [api, busy]);

  const scanJunk = useCallback(async () => {
    const items = await api.scanCleanup();
    setJunk(items);
    return items;
  }, [api]);

  const scanSpace = useCallback(async (nodes: { id: string; name: string }[], fresh?: boolean) => {
    const result = await api.scanSpace(nodes[nodes.length - 1].id, fresh);
    setTrail(nodes);
    setSpace(result.nodes);
  }, [api]);

  // Results come from the desktop app, which starts scanning as soon as it opens.
  const [background, setBackground] = useState<{ stage: string; current: string; percent: number | null }>({ stage: "", current: "", percent: null });
  const [watch, setWatch] = useState(0);
  const applied = useRef<CleanerSnapshot["stamps"]>({});
  const atTop = useRef(true);
  useEffect(() => { atTop.current = trail.length === 1; }, [trail]);
  useEffect(() => {
    let timer = 0;
    let stopped = false;
    const poll = async () => {
      const snap = await api.snapshot().catch(() => null);
      if (stopped || !snap) return;
      const fresh = (key: keyof CleanerSnapshot["stamps"]) => snap.stamps[key] !== undefined && snap.stamps[key] !== applied.current[key];
      if (fresh("disk")) setDisk(snap.disk);
      if (fresh("space") && atTop.current) setSpace(snap.space);
      if (fresh("protection")) setChecks(snap.protection);
      if (fresh("startup")) setStartup(snap.startup);
      if (fresh("apps")) setApps(snap.apps);
      if (fresh("junk")) {
        setJunk(snap.junk);
      }
      applied.current = { ...snap.stamps };
      setBackground({ stage: snap.stage, current: snap.current, percent: snap.percent ?? null });
      // The first scan starts a few seconds after launch, so keep looking until it has.
      if (snap.scanning || !snap.version) timer = window.setTimeout(() => void poll(), 700);
    };
    void poll();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [api, watch]);
  const scanning = background.stage === "Scanning";
  const working = Boolean(busy) || scanning;
  const progress = busy ? percent : scanning ? background.percent : null;
  const cancel = api.cancel ? () => void api.cancel?.() : null;
  const smartScan = () => {
    setNotice("");
    void api.startScan().then(() => setWatch((n) => n + 1)).catch(() => setNotice("The scan could not start."));
  };

  // Windows writes to the drive all the time, so keep the free space current.
  useEffect(() => {
    const read = () => { if (!document.hidden) void api.disk().then(setDisk).catch(() => {}); };
    const timer = window.setInterval(read, 5000);
    window.addEventListener("focus", read);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", read); };
  }, [api]);

  useEffect(() => {
    void api.disk().then(setDisk).catch(() => {});
    void api.settings().then(setSettings).catch(() => {});
  }, [api]);

  const go = (next: View) => {
    setView(next);
    setQuery("");
    if (next === "cleanup" || next === "large" || next === "duplicates") {
      setSelected(new Set());
    }
    if (busy) return;
    if (next === "cleanup" && !junk) void run("Scanning", async () => void (await scanJunk()));
    if (next === "protection" && !checks) void run("Checking", async () => setChecks(await api.protection()));
    if (next === "speed" && !startup) void run("Reading", async () => setStartup(await api.startupList()));
    if (next === "apps" && !apps) void run("Reading", async () => setApps(await api.apps()));
    if (next === "space" && !space) void run("Mapping", () => scanSpace(trail));
  };

  const saveSettings = (patch: Partial<CleanerSettings>) => void api.saveSettings(patch).then(setSettings).catch(() => setNotice("Setting could not be saved."));

  // Sizes change once something is kept, so the cleanup list is read again.
  const kept = (next: CleanerSettings) => {
    setSettings(next);
    setPeek(null);
    setLarge(null);
    setDupes(null);
    if (!busy) void run("Scanning", async () => void (await scanJunk()));
  };

  const list = view === "cleanup" ? junk : view === "large" ? large : view === "duplicates" ? dupes : null;
  const ticked = (item: CleanerItem) => (view === "cleanup" || view === "scan" ? isOn(item) : selected.has(item.id));
  const picked = (list ?? []).filter(ticked);

  const junkBytes = sum((junk ?? []).filter((i) => i.category !== "downloads"));
  const heat = junk ? junkHeat(junkBytes) : 0.12;

  const clean = (ids: string[]) => run("Cleaning", async () => {
    const cleaning = sum((list ?? junk ?? []).filter((i) => ids.includes(i.id)));
    // The fan starts once work really begins, after the Windows confirmation.
    let shownAt = 0;
    const show = () => { if (!shownAt) { shownAt = Date.now(); setCooling({ heat: Math.max(junkHeat(cleaning), heat), bytes: cleaning }); } };
    const watcher = window.setInterval(() => void api.progress().then((p) => {
      if (typeof p === "string" ? p : p.percent !== null) show();
    }).catch(() => {}), 250);
    let result: Awaited<ReturnType<CleanerBridge["clean"]>>;
    try {
      result = await api.clean(ids);
      window.clearInterval(watcher);
      if (result.cancelled) { setCooling(null); return; }
      show();
      // Let the fan finish cooling even when the files went quickly.
      await new Promise((resolve) => window.setTimeout(resolve, Math.max(0, 5800 - (Date.now() - shownAt))));
    } catch (error) {
      setCooling(null);
      throw error;
    } finally {
      window.clearInterval(watcher);
    }
    const done = new Set(result.done);
    // On the home screen there are no rows to watch, so update behind the fan.
    if (done.size && view !== "scan") {
      setCooling(null);
      // Let the cleaned rows slide away before the list closes up.
      setLeaving(done);
      await new Promise((resolve) => window.setTimeout(resolve, 650));
    }
    const keep = (items: CleanerItem[] | null) => items?.filter((i) => !done.has(i.id)) ?? null;
    setJunk(keep);
    setLarge(keep);
    setDupes(keep);
    setLeaving(new Set());
    setSelected(new Set());
    await api.disk().then(setDisk).catch(() => {});
    setCooling(null);
    if (result.bytes) setFreed({ bytes: result.bytes, skipped: result.skipped ?? 0 });
    else setNotice("Nothing could be removed. The files are in use.");
  });

  // What one press of Clean removes: the same ticks as the cleanup list.
  const safe = useMemo(() => (junk ?? []).filter(isOn), [junk, isOn]);
  const bin = junk?.find((i) => i.category === "trash");
  const score = checks?.length ? Math.round((checks.filter((c) => c.ok).length / checks.length) * 100) : null;

  const tools = GROUPS.find((g) => g.tools.some(([id]) => id === view))?.tools ?? [];

  const choose = (item: CleanerItem) => setChoices((prev) => {
    const next = { ...prev, [item.id]: !isOn(item) };
    try {
      // Only the fixed categories keep the same id from one scan to the next.
      localStorage.setItem(CHOICES, JSON.stringify(Object.fromEntries(Object.entries(next).filter(([id]) => id.startsWith("clean:")))));
    } catch { /* remembered for this visit only */ }
    return next;
  });
  const toggle = (item: CleanerItem) => {
    if (view === "cleanup") return choose(item);
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(item.id)) next.add(item.id);
      return next;
    });
  };

  const heading = (title: string, onRescan?: () => void) => (
    <header className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => go("scan")} aria-label="Back to Smart Scan" title="Back to Smart Scan" className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--hover-bg)] hover:text-foreground">
          <ChevronLeft size={18} />
        </button>
        <h1 className="text-[28px] font-bold tracking-[-0.03em] text-foreground">{title}</h1>
      </div>
      {onRescan && (
        <button type="button" onClick={onRescan} disabled={Boolean(busy)} className="cl-pill flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold text-foreground disabled:opacity-50">
          <RefreshCw size={14} className={busy ? "animate-spin" : ""} /> Rescan
        </button>
      )}
    </header>
  );

  const fileList = (items: CleanerItem[] | null, emptyText: string) => {
    if (!items) return null;
    if (!items.length) return <p className="cl-card py-14 text-center text-sm font-semibold text-foreground">{emptyText}</p>;
    return (
      <section className="cl-card space-y-1 p-3">
        {items.map((item, index) => {
          const canPeek = Boolean(api.files) && item.id.startsWith("clean:") && item.category !== "trash";
          return (
          <div key={item.id}>
          <div style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }} className={`flex items-center gap-3 rounded-2xl px-3 py-3 hover:bg-[var(--hover-bg)] ${leaving.has(item.id) ? "cl-leave" : ""} ${index && items[index - 1].duplicateGroupId !== item.duplicateGroupId ? "border-t border-[var(--card-border)]" : ""}`}>
            <button type="button" role="checkbox" aria-checked={ticked(item)} aria-label={item.name} onClick={() => toggle(item)} className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${ticked(item) ? "border-primary bg-primary text-[var(--brand-ink,#071b17)]" : "border-[var(--input-border)]"}`}>
              {ticked(item) && <Check size={13} />}
            </button>
            <span className="cl-soft flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-primary">
              {item.category === "trash" ? <Trash2 size={18} /> : item.duplicateGroupId ? <Copy size={18} /> : item.category ? <Broom size={18} /> : <FileText size={18} />}
            </span>
            <div className="min-w-0 flex-1" title={item.description}>
              <p className="truncate text-[14px] font-semibold text-foreground">{item.name}</p>
              <p className="truncate font-mono text-[11px] text-[var(--text-muted)]" title={item.path}>{item.path}</p>
            </div>
            {item.safety && (
              <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${item.safety === "safe" ? "cl-soft text-primary" : item.safety === "review" ? "bg-amber-500/15 text-amber-500" : "bg-rose-500/15 text-rose-500"}`}>{item.safety}</span>
            )}
            <span className="w-20 shrink-0 text-right font-mono text-[13px] font-semibold tabular-nums text-foreground">{size(item.sizeBytes)}</span>
            {(!item.category || item.category === "downloads") && (
              <button type="button" onClick={() => void api.open(item.id)} aria-label="Show in folder" title="Show in folder" className="shrink-0 text-[var(--text-muted)] hover:text-foreground"><Folder size={16} /></button>
            )}
            {canPeek && (
              <button type="button" disabled={Boolean(busy)} onClick={() => setPeek(peek === item.id ? null : item.id)} aria-expanded={peek === item.id} aria-label={`Files in ${item.name}`} title="View files" className="shrink-0 text-[var(--text-muted)] hover:text-foreground">
                <ChevronRight size={16} className={`transition-transform ${peek === item.id ? "rotate-90" : ""}`} />
              </button>
            )}
          </div>
          {canPeek && peek === item.id && <FileList api={api} id={item.id} format={size} onKept={kept} />}
          </div>
          );
        })}
      </section>
    );
  };

  const cleanButton = (label: string, bytes: number, onClick: () => void, disabled: boolean) => (
    <button type="button" onClick={onClick} disabled={disabled} className="cl-pill group flex items-center gap-3.5 rounded-full py-2 pl-2 pr-6 disabled:opacity-50">
      <span className="cl-orb flex h-12 w-12 items-center justify-center rounded-full transition-transform group-hover:-rotate-12"><Broom size={20} /></span>
      <span className="text-left">
        <span className="block text-[14.5px] font-bold text-foreground">{label}</span>
        <span className="block font-mono text-[11.5px] text-[var(--text-muted)]">{size(bytes)}</span>
      </span>
    </button>
  );

  const bubbles = (nodes: CleanerNode[], compact: boolean) => {
    const slots = [[44, 52], [80, 72], [80, 24], [17, 68], [14, 36], [34, 17], [53, 85], [62, 17], [92, 48], [33, 87], [72, 90]];
    const top = nodes.slice(0, compact ? 7 : slots.length);
    const max = top[0]?.sizeBytes || 1;
    const base = compact ? 118 : 190;
    return (
      <div className="relative h-full w-full overflow-hidden">
        {top.map((node, i) => {
          const d = Math.max(compact ? 44 : 62, Math.sqrt(node.sizeBytes / max) * base);
          // A drive is as hot as it is full; a folder, as big as it is next to the others.
          const drive = node.id.startsWith("drive:") ? disk?.drives.find((x) => x.label === node.name) : undefined;
          const heat = drive ? Math.max(0.08, Math.min(1, (drive.usedBytes / drive.totalBytes - 0.35) / 0.45)) : node.sizeBytes < 1024 ** 3 ? 0.1 : Math.pow(node.sizeBytes / max, 0.6);
          return (
            <Bubble
              key={node.id}
              x={slots[i][0]}
              y={slots[i][1]}
              diameter={d}
              index={i}
              heat={heat}
              title={node.path}
              name={node.name}
              size={size(node.sizeBytes)}
              onOpen={() => (compact ? go("space") : node.folder && void run("Mapping", () => scanSpace([...trail, node])))}
            />
          );
        })}
      </div>
    );
  };

  const tile = (n: number, art: ArtKind, target: View, title: string, action: string, Icon: typeof Radar, value: number | null, unit: string, format: (v: number) => string = (v) => String(Math.round(v))) => (
    <button type="button" onClick={() => go(target)} className={`cl-tile cl-tile-${n} group flex min-h-[210px] flex-col justify-between gap-4 p-5 text-left`}>
      <span className="flex items-center gap-2.5 text-[15px] font-semibold"><span className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/25 bg-white/15"><Icon size={16} /></span>{title}</span>
      <TileArt kind={art} />
      <span className="relative flex items-baseline gap-2"><span className="text-[40px] font-semibold leading-none tabular-nums">{value !== null ? <Count value={value} format={format} /> : scanning ? <Loader2 size={30} className="animate-spin" /> : "0"}</span><span className="text-sm text-white/85">{unit}</span></span>
      <span className="relative flex items-center justify-between gap-2 border-t border-white/20 pt-3 text-[13px] font-semibold">
        {action}
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 transition-all group-hover:translate-x-1 group-hover:bg-white group-hover:text-black"><ChevronRight size={15} /></span>
      </span>
    </button>
  );

  const junkUnit = junk ? size(sum(safe)).split(" ")[1] : "";
  const heavy = startup?.filter((s) => s.enabled).length;
  const shownApps = (apps ?? []).filter((a) => a.name.toLowerCase().includes(query.toLowerCase())).sort((a, b) => b.sizeBytes - a.sizeBytes);

  return (
    <div className={`cl-root mono-icons relative mx-auto flex w-full max-w-[1200px] flex-col gap-4 ${hidden ? "cl-paused" : ""}`}>
      {cooling && <Cooling from={cooling.heat} bytes={cooling.bytes} format={size} onCancel={cancel} />}
      {freed && <Freed bytes={freed.bytes} skipped={freed.skipped} format={size} onClose={closeFreed} />}
      <div aria-hidden className={`cl-bg-${settings.background} pointer-events-none !absolute inset-0 opacity-50`} />
      <div aria-hidden className="cl-aurora pointer-events-none !absolute -top-24 right-10 h-72 w-72 rounded-full bg-primary/15 blur-3xl" />

      <div className="relative flex flex-wrap items-center gap-2">
        <nav className="cl-card flex gap-1 overflow-x-auto !rounded-full p-1.5">
          {GROUPS.map((g) => {
            const active = g.tools.some(([id]) => id === view);
            return (
              <button key={g.label} type="button" onClick={() => go(g.tools[0][0])} aria-current={active ? "page" : undefined} className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-[13.5px] font-semibold ${active ? "cl-orb" : "text-[var(--text-secondary)] hover:bg-[var(--hover-bg)]"}`}>
                <g.Icon size={16} /> {g.label}
                {g.label === "Clean" && safe.length > 0 && <span className="font-mono text-[10.5px] opacity-80">{size(sum(safe))}</span>}
              </button>
            );
          })}
        </nav>
        <div className="cl-card ml-auto flex gap-1 !rounded-full p-1.5">
          {EXTRA.map(([id, label, Icon]) => (
            <button key={id} type="button" onClick={() => go(id)} aria-label={label} title={label} aria-current={view === id ? "page" : undefined} className={`flex h-9 w-9 items-center justify-center rounded-full ${view === id ? "cl-orb" : "text-[var(--text-secondary)] hover:bg-[var(--hover-bg)]"}`}>
              <Icon size={17} />
            </button>
          ))}
        </div>
      </div>

      {tools.length > 1 && (
        <div className="relative flex flex-wrap gap-2">
          {tools.map(([id, label, Icon]) => (
            <button key={id} type="button" onClick={() => go(id)} aria-current={view === id ? "page" : undefined} className={`flex items-center gap-2 rounded-full border px-4 py-1.5 text-[13px] font-semibold ${view === id ? "cl-soft border-primary/50 text-primary" : "border-[var(--card-border)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)]"}`}>
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
      )}

      <main key={view} className="cl-enter relative min-w-0 flex-1 space-y-4">
        {busy && view !== "scan" && (
          <div role="status" className="cl-card space-y-2 p-4">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
              <Loader2 size={15} className="animate-spin" /> {busy}
              {percent !== null && <span className="font-mono text-primary">{percent}%</span>}
              {cancel && <button type="button" onClick={cancel} className="ml-auto text-[13px] font-semibold text-rose-500">Cancel</button>}
            </div>
            <div className="relative h-1.5 overflow-hidden rounded-full bg-[var(--input-bg)]">
              {percent === null ? <span className="cl-shimmer !absolute inset-y-0 w-2/5 rounded-full bg-primary" /> : <span className="block h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${percent}%` }} />}
            </div>
            <p className="truncate font-mono text-[11px] text-[var(--text-muted)]">{current || "\u00a0"}</p>
          </div>
        )}
        {notice && <p role="alert" className="cl-card px-4 py-3 text-[13px] font-semibold text-foreground">{notice}</p>}

        {view === "scan" && (
          <>
            <div className="grid gap-4 xl:grid-cols-12">
              <section className="cl-card cl-hero flex min-h-[380px] flex-col items-center justify-center gap-4 p-6 xl:col-span-8">
                <Heat mode="field" heat={heat} mid={0.62} className="pointer-events-none !absolute inset-0 -z-10 h-full w-full" />
                <div className="relative h-72 w-72">
                  <Heat mode="fan" heat={heat} className="pointer-events-none !absolute -inset-6 h-[calc(100%+3rem)] w-[calc(100%+3rem)] max-w-none" />
                  {working && (
                  <svg viewBox="0 0 240 240" className={`!absolute inset-0 h-full w-full -rotate-90 ${progress === null ? "animate-spin" : ""}`} aria-hidden>
                    <circle cx="120" cy="120" r="108" fill="none" strokeWidth="6" strokeLinecap="round" stroke={heatColor(heat)} className="transition-[stroke-dashoffset] duration-700" strokeDasharray={RING} strokeDashoffset={RING * (1 - (progress ?? 25) / 100)} />
                  </svg>
                  )}
                  <button type="button" onClick={() => smartScan()} disabled={working} aria-label="Smart Scan" title="Smart Scan" className="cl-ring-core !absolute inset-[22%] flex flex-col items-center justify-center rounded-full">
                    {working ? (
                      <><span className="text-4xl font-extrabold tabular-nums text-foreground">{progress === null ? <Loader2 size={44} className="animate-spin text-primary" /> : `${progress}%`}</span><span className="mt-1 text-[13px] font-semibold text-[var(--text-secondary)]">{busy || "Scanning"}</span></>
                    ) : junk ? (
                      <Count value={sum(safe)} format={(n) => (
                        <><span className="text-4xl font-extrabold tracking-[-0.03em] tabular-nums text-foreground">{size(n).split(" ")[0]}</span><span className="text-[15px] font-semibold text-[var(--text-secondary)]">{size(n).split(" ")[1]}</span></>
                      )} />
                    ) : (
                      <><Radar size={40} className="text-primary" /><span className="mt-2 text-base font-bold text-foreground">Smart Scan</span></>
                    )}
                  </button>
                </div>
                <p className="h-4 max-w-full truncate font-mono text-[11px] text-[var(--text-muted)]">{working ? (busy ? current : background.current) : ""}</p>
                {bin && !working && (
                  <button type="button" role="checkbox" aria-checked={isOn(bin)} onClick={() => choose(bin)} title={bin.description} className="cl-pill flex items-center gap-2 rounded-full px-4 py-1.5 text-[12.5px] font-semibold text-foreground">
                    <span className={`flex h-4 w-4 items-center justify-center rounded border ${isOn(bin) ? "border-primary bg-primary text-[var(--brand-ink,#071b17)]" : "border-[var(--input-border)]"}`}>{isOn(bin) && <Check size={11} />}</span>
                    <Trash2 size={14} /> Recycle Bin <span className="font-mono text-[11.5px] text-[var(--text-muted)]">{size(bin.sizeBytes)}</span>
                  </button>
                )}
                <div className="flex min-h-16 flex-wrap items-center justify-center gap-5">
                  {working ? (
                    cancel && <button type="button" onClick={cancel} className="cl-pill rounded-full px-6 py-2.5 text-sm font-semibold text-rose-500">Cancel</button>
                  ) : junk && (
                    <>
                      {cleanButton("Clean", sum(safe), () => void clean(safe.map((i) => i.id)), !safe.length)}
                      <button type="button" onClick={() => go("cleanup")} className="cl-pill flex items-center gap-1 rounded-full px-4 py-2 text-sm font-semibold text-foreground">Review <ChevronRight size={15} /></button>
                      <button type="button" onClick={() => smartScan()} aria-label="Scan again" title="Scan again" className="cl-pill flex h-9 w-9 items-center justify-center rounded-full text-foreground"><RefreshCw size={17} /></button>
                    </>
                  )}
                </div>
              </section>
              <section className="cl-card flex min-h-[380px] flex-col p-5 xl:col-span-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[15px] font-bold text-foreground">Space map</h2>
                  <button type="button" onClick={() => go("space")} className="flex items-center text-[12.5px] font-semibold text-primary">Open <ChevronRight size={13} /></button>
                </div>
                <div className="relative min-h-[260px] flex-1">{space ? bubbles(space, true) : <Bubbles size={46} className="!absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[var(--text-muted)] opacity-40" />}</div>
              </section>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {tile(1, "clean", "cleanup", "Cleanup", "Clean junk files", Broom, junk ? sum(safe) : null, junkUnit, (v) => size(v).split(" ")[0])}
              {tile(2, "speed", "speed", "Speed", "Manage startup apps", Gauge, heavy ?? null, "at login")}
              {tile(3, "protect", "protection", "Protection", "Check PC safety", ShieldCheck, score, "/ 100")}
              {tile(4, "apps", "apps", "Applications", "Uninstall apps", AppWindow, apps ? apps.length : null, "apps")}
            </div>
            {disk && (
              <div className="cl-card grid gap-5 p-5 sm:grid-cols-2 xl:grid-cols-3">
                {(disk.drives ?? []).map((drive) => {
                  const used = Math.round((drive.usedBytes / drive.totalBytes) * 100);
                  return (
                    <div key={drive.label}>
                      <p className="flex justify-between text-[13px] font-semibold text-foreground"><span>{drive.label}</span><span className="font-mono text-[11.5px] text-[var(--text-muted)]">{size(drive.totalBytes - drive.usedBytes)} free</span></p>
                      <div className="mt-2 h-3 overflow-hidden rounded-full bg-[var(--input-bg)]">
                        <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${used}%`, background: used >= FULL ? "linear-gradient(90deg, #ffb31f, #ff3b26)" : used >= 65 ? "linear-gradient(90deg, #4cb8ff, #ffb31f)" : "linear-gradient(90deg, #2a85ff, #6bd1ff)" }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {view === "cleanup" && (
          <>
            {heading("Cleanup", () => void run("Scanning", async () => void (await scanJunk())))}
            {fileList(junk, "Nothing to clean")}
          </>
        )}

        {view === "large" && (
          <>
            {heading("Large Files")}
            <div className="cl-card flex flex-wrap items-center gap-3 p-3">
              <div className="w-72"><PresetChips label="Minimum size" values={[100, 250, 500, 1000]} current={settings.largeMb} unit=" MB" onPick={(largeMb) => saveSettings({ largeMb })} /></div>
              <button type="button" disabled={Boolean(busy)} onClick={() => void run("Scanning", async () => { setSelected(new Set()); setLarge(await api.scanLarge(settings.largeMb)); })} className="ml-auto flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-[13px] font-semibold text-[var(--brand-ink,#071b17)] disabled:opacity-50"><Search size={14} /> Scan</button>
            </div>
            {fileList(large, "No large files")}
          </>
        )}

        {view === "duplicates" && (
          <>
            {heading("Duplicates", () => void run("Comparing", async () => { setSelected(new Set()); setDupes(await api.scanDuplicates()); }))}
            {!dupes && <div className="cl-card flex justify-center py-14"><button type="button" disabled={Boolean(busy)} onClick={() => void run("Comparing", async () => setDupes(await api.scanDuplicates()))} className="flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-[var(--brand-ink,#071b17)] disabled:opacity-50"><Search size={15} /> Find duplicates</button></div>}
            {dupes && dupes.length > 0 && <button type="button" onClick={() => setSelected(new Set(dupes.filter((i) => !i.keep).map((i) => i.id)))} className="text-[13px] font-semibold text-primary">Select extra copies</button>}
            {fileList(dupes, "No duplicates")}
          </>
        )}

        {(view === "cleanup" || view === "large" || view === "duplicates") && picked.length > 0 && (
          <div className="cl-card !sticky bottom-3 flex items-center justify-between gap-4 bg-[var(--background)] px-6 py-3">
            <p className="text-2xl font-extrabold tabular-nums text-foreground">{size(sum(picked))} <span className="text-[13px] font-semibold text-[var(--text-muted)]">{picked.length} selected</span></p>
            {cleanButton("Clean", sum(picked), () => void clean(picked.map((i) => i.id)), Boolean(busy))}
          </div>
        )}

        {view === "assistant" && (
          <>
            {heading("Assistant")}
            <AssistantView api={api} summary={[disk ? `Disk ${disk.label}: ${size(disk.totalBytes - disk.usedBytes)} free of ${size(disk.totalBytes)}` : "", ...(junk ?? []).filter((i) => i.category !== "downloads").map((i) => `${i.name}: ${size(i.sizeBytes)}`)].filter(Boolean).join("\n")} onSettings={() => go("settings")} />
          </>
        )}
        {view === "history" && (
          <>
            {heading("History")}
            <HistoryView api={api} format={size} />
          </>
        )}
        {view === "settings" && (
          <>
            {heading("Settings")}
            <SettingsView api={api} settings={settings} onSave={saveSettings} onKept={kept} />
          </>
        )}

        {view === "protection" && (
          <>
            {heading("Protection", () => void run("Checking", async () => setChecks(await api.protection())))}
            {score !== null && (
              <section className="cl-card flex justify-center p-8">
                <div className="flex h-44 w-44 items-center justify-center rounded-full transition-all duration-700" style={{ background: `conic-gradient(var(--primary) ${score}%, var(--input-bg) 0)` }}>
                  <div className="flex h-36 w-36 flex-col items-center justify-center rounded-full bg-[var(--background)]"><span className="text-5xl font-bold text-foreground">{score}</span><span className="text-xs text-[var(--text-muted)]">/ 100</span></div>
                </div>
              </section>
            )}
            {checks && (
              <section className="cl-card space-y-1 p-3">
                {checks.map((c) => (
                  <div key={c.id} className="flex items-center gap-3 px-3 py-3">
                    <span className="cl-soft flex h-10 w-10 items-center justify-center rounded-xl text-primary"><ShieldCheck size={18} /></span>
                    <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-foreground">{c.title}</p><p className="text-xs text-[var(--text-muted)]">{c.subtitle}</p></div>
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${c.ok ? "cl-soft text-primary" : "bg-amber-500/15 text-amber-500"}`}>{c.statusLabel}</span>
                  </div>
                ))}
                {!checks.length && <p className="py-8 text-center text-sm font-semibold text-foreground">No status available</p>}
              </section>
            )}
          </>
        )}

        {view === "speed" && (
          <>
            {heading("Speed", () => void run("Reading", async () => setStartup(await api.startupList())))}
            {startup && (
              <>
                <section className="cl-tile cl-tile-1 flex items-baseline gap-3 p-6"><span className="text-5xl font-semibold tabular-nums">{heavy}</span><span className="text-sm">of {startup.length} start at login</span></section>
                <section className="cl-card space-y-1 p-3">
                  {startup.map((item) => (
                    <div key={item.id} className="flex items-center gap-3 px-3 py-3">
                      <span className="cl-soft flex h-10 w-10 items-center justify-center rounded-xl text-sm font-bold text-primary">{item.name.charAt(0).toUpperCase()}</span>
                      <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-foreground">{item.name}</p><p className="truncate font-mono text-[11px] text-[var(--text-muted)]" title={item.command}>{item.command}</p></div>
                      {item.needsAdmin && <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11.5px] font-semibold text-amber-500">Admin</span>}
                      <div>
                        <Switch label={item.name} disabled={Boolean(busy)} checked={item.enabled} onChange={() => void run("Saving", async () => { const r = await api.startupSet(item.id, !item.enabled); setStartup((prev) => prev?.map((s) => (s.id === item.id ? { ...s, enabled: r.enabled } : s)) ?? null); })} />
                      </div>
                    </div>
                  ))}
                  {!startup.length && <p className="py-8 text-center text-sm font-semibold text-foreground">No startup apps</p>}
                </section>
              </>
            )}
          </>
        )}

        {view === "apps" && (
          <>
            {heading("Applications", () => void run("Reading", async () => setApps(await api.apps())))}
            <label className="cl-card flex items-center gap-2 px-4 py-2.5"><Search size={15} className="text-[var(--text-muted)]" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search applications" className="w-full !border-0 !bg-transparent text-sm text-foreground outline-none" /></label>
            {apps && (
              <section className="cl-card space-y-1 p-3">
                {shownApps.map((a) => (
                  <div key={a.id} className="flex items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-[var(--hover-bg)]">
                    <span className="cl-soft flex h-10 w-10 items-center justify-center rounded-xl text-sm font-bold text-primary">{a.name.charAt(0).toUpperCase()}</span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-foreground">{a.name}</p><p className="truncate text-xs text-[var(--text-muted)]">{[a.publisher, a.version].filter(Boolean).join(" · ")}</p></div>
                    <span className="w-20 text-right font-mono text-[13px] text-foreground">{a.sizeBytes ? size(a.sizeBytes) : "—"}</span>
                    <button type="button" disabled={a.builtIn || Boolean(busy)} onClick={() => void run("Opening uninstaller", async () => void (await api.uninstall(a.id)))} aria-label={`Uninstall ${a.name}`} title="Uninstall" className="text-[var(--text-muted)] hover:text-rose-500 disabled:opacity-25"><Trash2 size={16} /></button>
                  </div>
                ))}
              </section>
            )}
          </>
        )}

        {view === "space" && (
          <>
            {heading("Space Map", () => void run("Mapping", () => scanSpace(trail, true)))}
            <nav className="flex flex-wrap items-center gap-1 text-[13px]">
              {trail.map((t, i) => (
                <span key={t.id} className="flex items-center gap-1">
                  {i > 0 && <ChevronRight size={13} />}
                  <button type="button" disabled={Boolean(busy)} onClick={() => void run("Mapping", () => scanSpace(trail.slice(0, i + 1)))} className={i === trail.length - 1 ? "font-semibold text-foreground" : "text-primary"}>{t.name}</button>
                </span>
              ))}
            </nav>
            {space && (
              <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
                <section className="cl-card h-[520px] overflow-hidden p-3"><div key={trail.map((t) => t.id).join("/") + (space[0]?.id ?? "")} className="cl-zoom h-full">{bubbles(space, false)}</div></section>
                <section className="cl-card max-h-[520px] overflow-y-auto p-2">
                  {space.map((n) => (
                    <div key={n.id} className="flex items-center gap-2 rounded-xl px-3 py-2 hover:bg-[var(--hover-bg)]">
                      <button type="button" disabled={!n.folder || Boolean(busy)} onClick={() => void run("Mapping", () => scanSpace([...trail, n]))} className="min-w-0 flex-1 truncate text-left text-[13px] font-semibold text-foreground">{n.name}</button>
                      <span className="font-mono text-[11.5px] text-[var(--text-muted)]">{size(n.sizeBytes)}</span>
                      {n.folder && <button type="button" onClick={() => void api.open(n.id)} aria-label="Show in folder" title="Show in folder" className="text-[var(--text-muted)] hover:text-foreground"><Folder size={15} /></button>}
                    </div>
                  ))}
                </section>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
