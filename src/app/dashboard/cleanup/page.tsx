"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import Icon, { type IconName } from "@/components/ui/Icon";
import { missingSystemCareBridgeMessage } from "@/lib/system-care-bridge";
import { ApplicationsPanel, FileReviewPanel, HistoryPanel, MaintenancePanel, SecurityPanel, StartupPanel, StorageMapPanel, SystemCareAssistantPanel, SystemCarePreferencesPanel, SystemStatusPanel } from "./system-care-panels";

type Category = { id: string; label: string; count: number; bytes: number; available: boolean };
type Entry = { id: string; categoryId: string; name: string; folder: string; size: number; modifiedAt: number };
type Scan = { supported: boolean; reason?: string; scanId?: string; capped?: boolean; inaccessible?: number; categories: Category[]; entries: Entry[] };
type CleanupLogEntry = { name: string; status: "removed" | "skipped"; reason?: string };

const formatBytes = (bytes: number) => {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const unit = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / (1024 ** unit)).toFixed(unit ? 1 : 0)} ${units[unit]}`;
};

const routeTitles: Record<string, { title: string; description: string }> = {
  cleanup: { title: "Smart Scan", description: "See what can be safely cleaned and choose what to remove." },
  temporary: { title: "Temporary Files", description: "Review temporary files left by Windows and your apps." },
  browser: { title: "Browser Cache", description: "Review cache files browsers can rebuild as you browse." },
  apps: { title: "App Cache", description: "Review app cache and reports before freeing disk space." },
  storage: { title: "Space Map", description: "Explore your drives and see which folders use the most space." },
  large: { title: "Large Files", description: "Find large files and review them before taking action." },
  duplicates: { title: "Duplicates", description: "Compare matching file contents before reviewing duplicate copies." },
  downloads: { title: "Old Downloads", description: "Find older downloads and review the files you may no longer need." },
  startup: { title: "Speed", description: "Choose which current-user apps launch when Windows starts." },
  status: { title: "System Status", description: "Take a quick look at CPU and memory on this device." },
  security: { title: "Protection", description: "Check the security protections Windows already provides." },
  maintenance: { title: "Maintenance", description: "Review local Windows maintenance actions." },
  history: { title: "Cleanup History", description: "Review recent cleanup actions recorded on this device." },
  applications: { title: "Applications", description: "Browse installed apps and open their registered uninstallers." },
  assistant: { title: "Assistant", description: "Ask for clear advice about cleanup, storage, and startup choices." },
  settings: { title: "Settings", description: "Choose how System Care scans and cleans this device." },
};

function SystemCareRouteFrame({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return <main className="relative isolate mx-auto flex min-h-[calc(100dvh-var(--studio-chrome-top))] w-full max-w-[1440px] flex-col gap-5 overflow-hidden px-4 pb-6 pt-4 sm:px-6">
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 opacity-35" style={{ backgroundImage: "radial-gradient(color-mix(in srgb,var(--primary) 26%,transparent) 1px,transparent 1px)", backgroundSize: "22px 22px" }} />
    <header className="flex flex-wrap items-end justify-between gap-4 px-1 pt-1">
      <div><p className="studio-eyebrow">SYSTEM CARE · YOUR DEVICE</p><h1 className="mt-1 font-[family-name:var(--font-space-grotesk)] text-3xl font-semibold tracking-tight text-[var(--s-on-surface)] sm:text-4xl">{title}</h1><p className="mt-2 max-w-2xl text-sm text-[var(--s-on-surface-variant)]">{description}</p></div>
      <span className="studio-chip">MCUSTOCK</span>
    </header>
    {children}
  </main>;
}

export default function SystemCarePage() {
  const pathname = usePathname();
  const routeCategory = pathname?.split("/").pop() ?? "all";
  const scope = routeCategory;
  const [scan, setScan] = useState<Scan | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState("");
  const [cleanupLog, setCleanupLog] = useState<CleanupLogEntry[]>([]);
  const [askBeforeCleaning, setAskBeforeCleaning] = useState(true);
  useEffect(() => { void window.mcustockDesktop?.getSystemCarePreferences?.().then((preferences) => setAskBeforeCleaning(preferences.askBeforeCleaning)).catch(() => undefined); }, []);
  const inScope = (categoryId: string) => scope === "cleanup" || scope === "all" || (scope === "temporary" ? categoryId === "temporary" : scope === "browser" ? ["chrome-cache", "edge-cache", "brave-cache", "firefox-cache"].includes(categoryId) : scope === "apps" ? categoryId.startsWith("mcustock-") || categoryId.startsWith("app-") || categoryId === "crash-dumps" : false);
  const visibleCategories = scan?.categories.filter((category) => inScope(category.id)) ?? [];
  const visibleEntries = scan?.entries.filter((entry) => inScope(entry.categoryId)) ?? [];
  const selectedEntries = useMemo(() => visibleEntries.filter((entry) => selected.has(entry.id)), [visibleEntries, selected]);
  const selectedBytes = selectedEntries.reduce((sum, entry) => sum + entry.size, 0);

  if (scope === "storage") return <SystemCareRouteFrame {...routeTitles.storage}><StorageMapPanel /></SystemCareRouteFrame>;
  if (scope === "large") return <SystemCareRouteFrame {...routeTitles.large}><FileReviewPanel mode="large" /></SystemCareRouteFrame>;
  if (scope === "duplicates") return <SystemCareRouteFrame {...routeTitles.duplicates}><FileReviewPanel mode="duplicates" /></SystemCareRouteFrame>;
  if (scope === "downloads") return <SystemCareRouteFrame {...routeTitles.downloads}><FileReviewPanel mode="old-downloads" /></SystemCareRouteFrame>;
  if (scope === "startup") return <SystemCareRouteFrame {...routeTitles.startup}><StartupPanel /></SystemCareRouteFrame>;
  if (scope === "status") return <SystemCareRouteFrame {...routeTitles.status}><SystemStatusPanel /></SystemCareRouteFrame>;
  if (scope === "security") return <SystemCareRouteFrame {...routeTitles.security}><SecurityPanel /></SystemCareRouteFrame>;
  if (scope === "maintenance") return <SystemCareRouteFrame {...routeTitles.maintenance}><MaintenancePanel /></SystemCareRouteFrame>;
  if (scope === "history") return <SystemCareRouteFrame {...routeTitles.history}><HistoryPanel /></SystemCareRouteFrame>;
  if (scope === "applications") return <SystemCareRouteFrame {...routeTitles.applications}><ApplicationsPanel /></SystemCareRouteFrame>;
  if (scope === "assistant") return <SystemCareRouteFrame {...routeTitles.assistant}><SystemCareAssistantPanel /></SystemCareRouteFrame>;
  if (scope === "settings") return <SystemCareRouteFrame {...routeTitles.settings}><SystemCarePreferencesPanel /></SystemCareRouteFrame>;

  async function runScan(preserveCleanupResult = false) {
    setBusy(true);
    if (!preserveCleanupResult) { setMessage(""); setCleanupLog([]); }
    setSelected(new Set());
    try {
      if (!window.mcustockDesktop?.scanSystemCare) {
        setScan({ supported: false, reason: missingSystemCareBridgeMessage(), categories: [], entries: [] });
      } else {
        const nextScan = await window.mcustockDesktop.scanSystemCare();
        setScan(nextScan);
        if (scope === "cleanup" && !askBeforeCleaning && nextScan.supported && nextScan.scanId) {
          const safeCategories = new Set(nextScan.categories.filter((category) => category.id === "temporary" || category.id === "mcustock-cache" || category.id.endsWith("-cache")).map((category) => category.id));
          const safeIds = nextScan.entries.filter((entry) => safeCategories.has(entry.categoryId)).map((entry) => entry.id);
          if (safeIds.length && window.mcustockDesktop.cleanSystemCareSelection) {
            const cleaned = await window.mcustockDesktop.cleanSystemCareSelection(nextScan.scanId, safeIds);
            setCleanupLog(cleaned.log);
            setMessage(`Smart Scan cleaned ${cleaned.removed} safe cache files (${formatBytes(cleaned.bytes)}). ${cleaned.skipped ? `${cleaned.skipped} changed or unavailable files were skipped.` : ""}`);
            setScan(await window.mcustockDesktop.scanSystemCare());
          }
        }
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Scan failed. Try again."); }
    finally { setBusy(false); }
  }

  function toggle(id: string) {
    setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }

  async function cleanSelection() {
    if (!scan?.scanId || !window.mcustockDesktop?.cleanSystemCareSelection) return;
    setBusy(true); setConfirming(false); setMessage("");
    try {
      const result = await window.mcustockDesktop.cleanSystemCareSelection(scan.scanId, selectedEntries.map((entry) => entry.id));
      setMessage(`Removed ${result.removed} file${result.removed === 1 ? "" : "s"} (${formatBytes(result.bytes)}). ${result.skipped ? `${result.skipped} changed or unavailable file${result.skipped === 1 ? " was" : "s were"} skipped.` : ""}`);
      setCleanupLog(result.log);
      await runScan(true);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Cleanup failed. Scan again and retry."); }
    finally { setBusy(false); }
  }

  return <main className="relative isolate mx-auto flex min-h-[calc(100dvh-var(--studio-chrome-top))] w-full max-w-[1360px] flex-col gap-4 overflow-hidden p-4 sm:p-6">
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 opacity-35" style={{ backgroundImage: "radial-gradient(color-mix(in srgb,var(--primary) 26%,transparent) 1px,transparent 1px)", backgroundSize: "22px 22px" }} />
    <header className="relative isolate overflow-hidden rounded-[28px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] p-5 sm:p-7">
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 -z-10 h-72 w-72 rounded-full bg-[color-mix(in_srgb,var(--primary)_20%,transparent)] blur-3xl" />
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-4"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--primary)] text-[var(--s-on-primary)] shadow-lg shadow-[color-mix(in_srgb,var(--primary)_22%,transparent)]"><Icon name="shield-check" className="h-6 w-6" /></div><div><p className="studio-eyebrow">LOCAL MAINTENANCE · WINDOWS</p><h1 className="mt-1 font-[family-name:var(--font-space-grotesk)] text-3xl font-semibold tracking-tight text-[var(--s-on-surface)] sm:text-4xl">{routeTitles[scope]?.title ?? "System Care"}</h1><p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--s-on-surface-variant)]">{routeTitles[scope]?.description ?? "Review eligible caches and temporary files, then choose what to remove."}</p></div></div>
        <button type="button" onClick={() => runScan()} disabled={busy} className="studio-button-primary inline-flex min-h-11 shrink-0 items-center justify-center gap-2 px-5 disabled:opacity-60"><Icon name={busy ? "loader-circle" : "search"} className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />{busy ? "Scanning…" : scope === "cleanup" && !askBeforeCleaning ? "Smart scan & clean safe" : scan ? "Scan again" : "Smart scan"}</button>
      </div>
      <div className="mt-6 grid gap-2 sm:grid-cols-3" aria-label="Cleanup safeguards">
        {[{ icon: "check", title: "You choose", text: "Nothing is removed before review." }, { icon: "calendar-clock", title: "Recent files stay", text: "Fresh temporary files are skipped." }, { icon: "shield-check", title: "Personal files stay safe", text: "Only eligible cache locations are scanned." }].map((item) => <div key={item.title} className="flex items-center gap-3 rounded-2xl border border-[var(--s-outline-variant)] bg-[color-mix(in_srgb,var(--s-surface-lowest)_72%,transparent)] px-3.5 py-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--primary)_13%,var(--s-surface-lowest))] text-[var(--primary)]"><Icon name={item.icon as IconName} className="h-4 w-4" /></span><div><p className="text-xs font-semibold text-[var(--s-on-surface)]">{item.title}</p><p className="mt-0.5 text-[11px] text-[var(--s-on-surface-variant)]">{item.text}</p></div></div>)}
      </div>
    </header>

    {message && <div role="status" className="studio-panel border-[color-mix(in_srgb,var(--primary)_35%,var(--s-outline-variant))] px-4 py-3 text-sm text-[var(--s-on-surface)]">{message}{cleanupLog.length > 0 && <ul className="mt-2 max-h-36 space-y-1 overflow-auto border-t border-[var(--s-outline-variant)] pt-2 text-xs text-[var(--s-on-surface-variant)]">{cleanupLog.map((entry, index) => <li key={`${entry.name}-${index}`}><span className={entry.status === "removed" ? "text-[var(--primary)]" : "text-[var(--s-on-surface-variant)]"}>{entry.status === "removed" ? "Removed" : "Skipped"}</span> · {entry.name}{entry.reason ? ` — ${entry.reason}` : ""}</li>)}</ul>}</div>}
    {!scan ? <section className="studio-panel relative flex min-h-64 flex-col items-center justify-center overflow-hidden p-8 text-center"><div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-60" style={{ backgroundImage: "radial-gradient(color-mix(in srgb,var(--primary) 17%,transparent) 1px,transparent 1px)", backgroundSize: "20px 20px" }} /><div className="relative mb-4 flex h-16 w-16 items-center justify-center rounded-[22px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] text-[var(--primary)] shadow-xl"><Icon name="search" className="h-7 w-7" /></div><h2 className="relative font-[family-name:var(--font-space-grotesk)] text-xl font-semibold text-[var(--s-on-surface)]">Ready to check your system</h2><p className="relative mt-2 max-w-md text-sm leading-relaxed text-[var(--s-on-surface-variant)]">A smart scan finds eligible caches and temporary files. You can review every result before anything is removed.</p><button type="button" onClick={() => runScan()} disabled={busy} className="studio-button-primary relative mt-5 inline-flex min-h-11 items-center gap-2 px-5">{busy ? "Scanning…" : "Start smart scan"}<Icon name="arrow-right" className="h-4 w-4" /></button></section> : !scan.supported ? <section className="studio-panel p-5 text-sm text-[var(--s-on-surface-variant)]">{scan.reason}</section> : <>
      {scan.inaccessible ? <p role="status" className="studio-panel px-4 py-3 text-xs text-[var(--s-on-surface-variant)]">{scan.inaccessible} folder{scan.inaccessible === 1 ? " was" : "s were"} unavailable to scan. Locked or restricted files were skipped.</p> : null}
      <section className="studio-panel overflow-hidden" aria-label="Cleanup categories">
        <div className="flex items-center justify-between border-b border-[var(--s-outline-variant)] px-4 py-3"><div><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">What the scan found</h2><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Each category stays separate so you can review its files below.</p></div><span className="studio-chip">{visibleCategories.length} categories</span></div>
        {visibleCategories.length ? <ul className="divide-y divide-[var(--s-outline-variant)]">{visibleCategories.map((category) => { const review = category.id === "mcustock-logs" || category.id === "crash-dumps"; return <li key={category.id} className="flex items-center gap-3 px-4 py-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]"><Icon name={["chrome-cache", "edge-cache", "brave-cache", "firefox-cache"].includes(category.id) ? "globe" : category.id === "crash-dumps" ? "activity" : "folder"} palette={category.available ? "teal" : "blue"} className="h-5 w-5" /></div><div className="min-w-0 flex-1"><h3 className="truncate text-sm font-medium text-[var(--s-on-surface)]">{category.label}</h3><p className="mt-0.5 text-xs text-[var(--s-on-surface-variant)]">{category.count.toLocaleString()} eligible files · selected files are checked again before removal</p></div><span className={`shrink-0 rounded-full border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-2.5 py-1 text-[10px] font-medium ${review ? "text-amber-500" : "text-[var(--s-on-surface-variant)]"}`}>{category.available ? review ? "Review" : "Safe" : "Not found"}</span><span className="w-20 shrink-0 text-right text-sm font-semibold tabular-nums text-[var(--s-on-surface)]">{formatBytes(category.bytes)}</span></li>; })}</ul> : <p className="px-4 py-5 text-sm text-[var(--s-on-surface-variant)]">No categories are available in this view.</p>}
      </section>
      <section className="studio-panel overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[var(--s-outline-variant)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">Scan results <span className="ml-1 text-xs font-normal text-[var(--s-on-surface-variant)]">{visibleEntries.length} files · {formatBytes(visibleEntries.reduce((sum, entry) => sum + entry.size, 0))}</span></h2>{scan.capped && <p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Showing the first 12,000 files. Run cleanup, then scan again for more.</p>}</div><div className="flex items-center gap-2"><button type="button" onClick={() => setSelected(new Set(visibleEntries.map((entry) => entry.id)))} className="studio-button min-h-9 px-3 text-xs">Select all</button><button type="button" onClick={() => setSelected(new Set())} className="studio-button min-h-9 px-3 text-xs">Clear</button><button type="button" disabled={!selectedEntries.length || busy} onClick={() => askBeforeCleaning ? setConfirming(true) : void cleanSelection()} className="studio-button-primary min-h-9 px-3 text-xs disabled:opacity-50">{askBeforeCleaning ? "Review removal" : "Clean selected"} · {formatBytes(selectedBytes)}</button></div></div>
      {visibleEntries.length ? <div className="max-h-[min(52vh,600px)] overflow-auto"><table className="w-full text-left text-xs"><thead className="sticky top-0 z-10 bg-[var(--s-surface-container)] text-[var(--s-on-surface-variant)]"><tr><th className="w-10 px-4 py-2"><span className="sr-only">Select</span></th><th className="px-2 py-2 font-medium">File</th><th className="hidden px-2 py-2 font-medium sm:table-cell">Category</th><th className="px-4 py-2 text-right font-medium">Size</th></tr></thead><tbody>{visibleEntries.map((entry) => <tr key={entry.id} className="border-t border-[var(--s-outline-variant)]/60 hover:bg-[var(--s-surface-container)]"><td className="px-4 py-2"><input aria-label={`Select ${entry.name}`} type="checkbox" checked={selected.has(entry.id)} onChange={() => toggle(entry.id)} className="accent-[var(--primary)]" /></td><td className="max-w-[420px] px-2 py-2"><div className="truncate font-medium text-[var(--s-on-surface)]">{entry.name}</div><div className="truncate text-[var(--s-on-surface-variant)]">{entry.folder}</div></td><td className="hidden px-2 py-2 text-[var(--s-on-surface-variant)] sm:table-cell">{scan.categories.find((category) => category.id === entry.categoryId)?.label}</td><td className="whitespace-nowrap px-4 py-2 text-right text-[var(--s-on-surface-variant)]">{formatBytes(entry.size)}</td></tr>)}</tbody></table></div> : <div className="p-8 text-center"><p className="text-sm font-medium text-[var(--s-on-surface)]">No eligible files found</p><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Cache/report age rules and available system folders determine scan results.</p></div>}
      </section>
    </>}
    {confirming && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirming(false); }}><section role="dialog" aria-modal="true" aria-labelledby="cleanup-confirm-title" className="studio-panel w-full max-w-md p-5 shadow-2xl"><h2 id="cleanup-confirm-title" className="text-lg font-semibold text-[var(--s-on-surface)]">Remove selected cache files?</h2><p className="mt-2 text-sm leading-relaxed text-[var(--s-on-surface-variant)]">MCUSTOCK will attempt to remove {selectedEntries.length} selected file{selectedEntries.length === 1 ? "" : "s"} ({formatBytes(selectedBytes)}). Files changed since the scan will be skipped.</p><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setConfirming(false)} className="studio-button min-h-10 px-4">Cancel</button><button type="button" onClick={cleanSelection} className="studio-button-primary min-h-10 px-4">Remove selected files</button></div></section></div>}
  </main>;
}
