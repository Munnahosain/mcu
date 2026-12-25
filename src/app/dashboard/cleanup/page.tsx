"use client";

import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import Icon from "@/components/ui/Icon";
import { missingSystemCareBridgeMessage } from "@/lib/system-care-bridge";
import { ApplicationsPanel, FileReviewPanel, HistoryPanel, MaintenancePanel, SecurityPanel, StartupPanel, StorageMapPanel, SystemStatusPanel } from "./system-care-panels";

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
  const inScope = (categoryId: string) => scope === "cleanup" || scope === "all" || (scope === "temporary" ? categoryId === "temporary" : scope === "browser" ? ["chrome-cache", "edge-cache", "brave-cache", "firefox-cache"].includes(categoryId) : scope === "apps" ? categoryId.startsWith("mcustock-") || categoryId.startsWith("app-") || categoryId === "crash-dumps" : false);
  const visibleCategories = scan?.categories.filter((category) => inScope(category.id)) ?? [];
  const visibleEntries = scan?.entries.filter((entry) => inScope(entry.categoryId)) ?? [];
  const selectedEntries = useMemo(() => visibleEntries.filter((entry) => selected.has(entry.id)), [visibleEntries, selected]);
  const selectedBytes = selectedEntries.reduce((sum, entry) => sum + entry.size, 0);

  if (scope === "storage") return <StorageMapPanel />;
  if (scope === "large") return <FileReviewPanel mode="large" />;
  if (scope === "duplicates") return <FileReviewPanel mode="duplicates" />;
  if (scope === "downloads") return <FileReviewPanel mode="old-downloads" />;
  if (scope === "startup") return <StartupPanel />;
  if (scope === "status") return <SystemStatusPanel />;
  if (scope === "security") return <SecurityPanel />;
  if (scope === "maintenance") return <MaintenancePanel />;
  if (scope === "history") return <HistoryPanel />;
  if (scope === "applications") return <ApplicationsPanel />;

  async function runScan(preserveCleanupResult = false) {
    setBusy(true);
    if (!preserveCleanupResult) { setMessage(""); setCleanupLog([]); }
    setSelected(new Set());
    try {
      if (!window.mcustockDesktop?.scanSystemCare) {
        setScan({ supported: false, reason: missingSystemCareBridgeMessage(), categories: [], entries: [] });
      } else setScan(await window.mcustockDesktop.scanSystemCare());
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

  return <main className="mx-auto flex min-h-[calc(100dvh-var(--studio-chrome-top))] w-full max-w-[1120px] flex-col gap-4 p-4 sm:p-6">
    <header className="studio-panel flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]"><Icon name="shield-check" palette="green" className="h-5 w-5" /></div><div><p className="studio-eyebrow">LOCAL MAINTENANCE</p><h1 className="mt-1 text-xl font-semibold text-[var(--s-on-surface)]">System Care</h1><p className="mt-1 max-w-[620px] text-sm text-[var(--s-on-surface-variant)]">Review older temporary and application cache files, then choose exactly what to remove.</p></div></div>
      <button type="button" onClick={() => runScan()} disabled={busy} className="studio-button-primary inline-flex min-h-10 shrink-0 items-center justify-center gap-2 px-4 disabled:opacity-60"><Icon name="search" className="h-4 w-4" />{busy ? "Scanning…" : scan ? "Scan again" : "Scan caches"}</button>
    </header>

    <div className="studio-panel flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-xs text-[var(--s-on-surface-variant)]" aria-label="Cleanup safeguards">
      <span className="inline-flex items-center gap-2"><Icon name="check" palette="green" className="h-4 w-4" />Review each item before removal</span>
      <span className="inline-flex items-center gap-2"><Icon name="calendar-clock" palette="blue" className="h-4 w-4" />Recent temporary files are skipped</span>
      <span className="inline-flex items-center gap-2"><Icon name="shield-check" palette="teal" className="h-4 w-4" />Personal files stay outside this scan</span>
    </div>

    {message && <div role="status" className="studio-panel border-[color-mix(in_srgb,var(--primary)_35%,var(--s-outline-variant))] px-4 py-3 text-sm text-[var(--s-on-surface)]">{message}{cleanupLog.length > 0 && <ul className="mt-2 max-h-36 space-y-1 overflow-auto border-t border-[var(--s-outline-variant)] pt-2 text-xs text-[var(--s-on-surface-variant)]">{cleanupLog.map((entry, index) => <li key={`${entry.name}-${index}`}><span className={entry.status === "removed" ? "text-[var(--primary)]" : "text-[var(--s-on-surface-variant)]"}>{entry.status === "removed" ? "Removed" : "Skipped"}</span> · {entry.name}{entry.reason ? ` — ${entry.reason}` : ""}</li>)}</ul>}</div>}
    {!scan ? <section className="studio-panel flex min-h-64 flex-col items-center justify-center p-8 text-center"><div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--s-surface-container)]"><Icon name="search" palette="teal" className="h-7 w-7" /></div><h2 className="font-semibold text-[var(--s-on-surface)]">Ready when you are</h2><p className="mt-1 max-w-sm text-sm text-[var(--s-on-surface-variant)]">Start a scan to see eligible cache and report files with their sizes. You can review every result before cleanup.</p></section> : !scan.supported ? <section className="studio-panel p-5 text-sm text-[var(--s-on-surface-variant)]">{scan.reason}</section> : <>
      {scan.inaccessible ? <p role="status" className="studio-panel px-4 py-3 text-xs text-[var(--s-on-surface-variant)]">{scan.inaccessible} folder{scan.inaccessible === 1 ? " was" : "s were"} unavailable to scan. Locked or restricted files were skipped.</p> : null}
      <section className="studio-panel overflow-hidden" aria-label="Cleanup categories">
        <div className="flex items-center justify-between border-b border-[var(--s-outline-variant)] px-4 py-3"><div><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">What the scan found</h2><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Each category stays separate so you can review its files below.</p></div><span className="studio-chip">{visibleCategories.length} categories</span></div>
        {visibleCategories.length ? <ul className="divide-y divide-[var(--s-outline-variant)]">{visibleCategories.map((category) => <li key={category.id} className="flex items-center gap-3 px-4 py-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)]"><Icon name={["chrome-cache", "edge-cache", "brave-cache", "firefox-cache"].includes(category.id) ? "globe" : category.id === "crash-dumps" ? "activity" : "folder"} palette={category.available ? "teal" : "blue"} className="h-5 w-5" /></div><div className="min-w-0 flex-1"><h3 className="truncate text-sm font-medium text-[var(--s-on-surface)]">{category.label}</h3><p className="mt-0.5 text-xs text-[var(--s-on-surface-variant)]">{category.count.toLocaleString()} eligible files · selected files are checked again before removal</p></div><span className="shrink-0 rounded-full border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-2.5 py-1 text-[10px] font-medium text-[var(--s-on-surface-variant)]">{category.available ? "Cache" : "Unavailable"}</span><span className="w-20 shrink-0 text-right text-sm font-semibold tabular-nums text-[var(--s-on-surface)]">{formatBytes(category.bytes)}</span></li>)}</ul> : <p className="px-4 py-5 text-sm text-[var(--s-on-surface-variant)]">No categories are available in this view.</p>}
      </section>
      <section className="studio-panel overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[var(--s-outline-variant)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">Scan results <span className="ml-1 text-xs font-normal text-[var(--s-on-surface-variant)]">{visibleEntries.length} files · {formatBytes(visibleEntries.reduce((sum, entry) => sum + entry.size, 0))}</span></h2>{scan.capped && <p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Showing the first 12,000 files. Run cleanup, then scan again for more.</p>}</div><div className="flex items-center gap-2"><button type="button" onClick={() => setSelected(new Set(visibleEntries.map((entry) => entry.id)))} className="studio-button min-h-9 px-3 text-xs">Select all</button><button type="button" onClick={() => setSelected(new Set())} className="studio-button min-h-9 px-3 text-xs">Clear</button><button type="button" disabled={!selectedEntries.length || busy} onClick={() => setConfirming(true)} className="studio-button-primary min-h-9 px-3 text-xs disabled:opacity-50">Review removal · {formatBytes(selectedBytes)}</button></div></div>
      {visibleEntries.length ? <div className="max-h-[min(52vh,600px)] overflow-auto"><table className="w-full text-left text-xs"><thead className="sticky top-0 z-10 bg-[var(--s-surface-container)] text-[var(--s-on-surface-variant)]"><tr><th className="w-10 px-4 py-2"><span className="sr-only">Select</span></th><th className="px-2 py-2 font-medium">File</th><th className="hidden px-2 py-2 font-medium sm:table-cell">Category</th><th className="px-4 py-2 text-right font-medium">Size</th></tr></thead><tbody>{visibleEntries.map((entry) => <tr key={entry.id} className="border-t border-[var(--s-outline-variant)]/60 hover:bg-[var(--s-surface-container)]"><td className="px-4 py-2"><input aria-label={`Select ${entry.name}`} type="checkbox" checked={selected.has(entry.id)} onChange={() => toggle(entry.id)} className="accent-[var(--primary)]" /></td><td className="max-w-[420px] px-2 py-2"><div className="truncate font-medium text-[var(--s-on-surface)]">{entry.name}</div><div className="truncate text-[var(--s-on-surface-variant)]">{entry.folder}</div></td><td className="hidden px-2 py-2 text-[var(--s-on-surface-variant)] sm:table-cell">{scan.categories.find((category) => category.id === entry.categoryId)?.label}</td><td className="whitespace-nowrap px-4 py-2 text-right text-[var(--s-on-surface-variant)]">{formatBytes(entry.size)}</td></tr>)}</tbody></table></div> : <div className="p-8 text-center"><p className="text-sm font-medium text-[var(--s-on-surface)]">No eligible files found</p><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Cache/report age rules and available system folders determine scan results.</p></div>}
      </section>
    </>}
    {confirming && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirming(false); }}><section role="dialog" aria-modal="true" aria-labelledby="cleanup-confirm-title" className="studio-panel w-full max-w-md p-5 shadow-2xl"><h2 id="cleanup-confirm-title" className="text-lg font-semibold text-[var(--s-on-surface)]">Remove selected cache files?</h2><p className="mt-2 text-sm leading-relaxed text-[var(--s-on-surface-variant)]">MCUSTOCK will attempt to remove {selectedEntries.length} selected file{selectedEntries.length === 1 ? "" : "s"} ({formatBytes(selectedBytes)}). Files changed since the scan will be skipped.</p><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setConfirming(false)} className="studio-button min-h-10 px-4">Cancel</button><button type="button" onClick={cleanSelection} className="studio-button-primary min-h-10 px-4">Remove selected files</button></div></section></div>}
  </main>;
}
