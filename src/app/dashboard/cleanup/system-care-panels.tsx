"use client";

import { useEffect, useMemo, useState } from "react";
import Icon from "@/components/ui/Icon";
import { missingSystemCareBridgeMessage } from "@/lib/system-care-bridge";

const formatBytes = (bytes: number) => {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const unit = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / (1024 ** unit)).toFixed(unit ? 1 : 0)} ${units[unit]}`;
};
const unavailable = () => missingSystemCareBridgeMessage();
const buttonClass = "studio-button min-h-10 px-4 text-sm disabled:opacity-50";
const primaryClass = "studio-button-primary min-h-10 px-4 text-sm disabled:opacity-50";

function Status({ children, error = false }: { children: React.ReactNode; error?: boolean }) {
  return <div role="status" className={`studio-panel px-4 py-3 text-sm ${error ? "text-red-500" : "text-[var(--s-on-surface-variant)]"}`}>{children}</div>;
}

export function StorageMapPanel() {
  const [volumes, setVolumes] = useState<Array<{ id: string; name: string; totalBytes: number; freeBytes: number }> | null>(null);
  const [folderMap, setFolderMap] = useState<Array<{ name: string; totalBytes: number; children: Array<{ name: string; bytes: number; isDirectory: boolean }> }> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    setBusy(true); setError("");
    try {
      if (!window.mcustockDesktop?.getSystemCareStorage) { setError(unavailable()); return; }
      setVolumes((await window.mcustockDesktop.getSystemCareStorage()).volumes);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Drive information could not be read."); }
    finally { setBusy(false); }
  }
  useEffect(() => { void load(); }, []);
  async function mapFolders() {
    setBusy(true); setError("");
    try { if (!window.mcustockDesktop?.mapSystemCareFolders) { setError(unavailable()); return; } const result = await window.mcustockDesktop.mapSystemCareFolders(); if (!result.canceled) setFolderMap(result.folders); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Folder sizes could not be read."); }
    finally { setBusy(false); }
  }
  return <div className="space-y-3"><section className="studio-panel p-4 sm:p-5"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">Local storage</h2><button type="button" disabled={busy} onClick={load} className={buttonClass}>{busy ? "Reading…" : "Refresh"}</button></div>{error ? <p className="mt-4 text-sm text-[var(--s-on-surface-variant)]">{error}</p> : !volumes ? <p className="mt-4 text-sm text-[var(--s-on-surface-variant)]">Reading drive usage…</p> : volumes.length ? <div className="mt-4 grid gap-3 sm:grid-cols-2">{volumes.map((volume) => { const used = Math.max(0, volume.totalBytes - volume.freeBytes); const percent = volume.totalBytes ? Math.min(100, used / volume.totalBytes * 100) : 0; return <article key={volume.id} className="rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] p-4"><div className="flex justify-between gap-3"><div><h3 className="font-semibold text-[var(--s-on-surface)]">{volume.id} {volume.name}</h3><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">{formatBytes(used)} used of {formatBytes(volume.totalBytes)}</p></div><Icon name="hard-drive" palette="teal" className="h-5 w-5" /></div><div className="mt-4 h-2 overflow-hidden rounded-full bg-[var(--s-surface-container)]"><div className="h-full rounded-full bg-[var(--primary)]" style={{ width: `${percent}%` }} /></div><p className="mt-2 text-xs text-[var(--s-on-surface-variant)]">{formatBytes(volume.freeBytes)} free · {percent.toFixed(0)}% used</p></article>; })}</div> : <p className="mt-4 text-sm text-[var(--s-on-surface-variant)]">No local drives were found.</p>}</section><section className="studio-panel p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">Folder space map</h2><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Choose folders to measure. This scan does not delete or move files.</p></div><button type="button" disabled={busy} onClick={mapFolders} className={primaryClass}>{busy ? "Measuring…" : "Choose folders"}</button></div>{folderMap?.map((folder) => <div key={folder.name} className="mt-4"><div className="flex justify-between text-xs"><strong className="text-[var(--s-on-surface)]">{folder.name}</strong><span className="text-[var(--s-on-surface-variant)]">{formatBytes(folder.totalBytes)}</span></div><div className="mt-2 space-y-2">{folder.children.map((child) => <div key={child.name} className="grid grid-cols-[minmax(0,1fr)_minmax(72px,2fr)_70px] items-center gap-2 text-xs"><span className="truncate text-[var(--s-on-surface-variant)]">{child.name}{child.isDirectory ? " /" : ""}</span><div className="h-1.5 overflow-hidden rounded-full bg-[var(--s-surface-container)]"><div className="h-full rounded-full bg-[var(--primary)]" style={{ width: `${folder.totalBytes ? Math.max(1, child.bytes / folder.totalBytes * 100) : 0}%` }} /></div><span className="text-right text-[var(--s-on-surface-variant)]">{formatBytes(child.bytes)}</span></div>)}</div></div>)}</section></div>;
}

type ReviewEntry = { id: string; name: string; folder: string; size: number; duplicateKey: string };
type ReviewScan = { scanId: string; entries: ReviewEntry[]; scannedFiles: number; capped?: boolean };
export function FileReviewPanel({ mode }: { mode: "large" | "duplicates" | "old-downloads" }) {
  const [scan, setScan] = useState<ReviewScan | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [logs, setLogs] = useState<Array<{ name: string; status: "moved" | "skipped"; reason: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const selectedEntries = useMemo(() => scan?.entries.filter((entry) => selected.has(entry.id)) ?? [], [scan, selected]);
  const selectedBytes = selectedEntries.reduce((sum, entry) => sum + entry.size, 0);
  async function scanFiles() {
    setBusy(true); setError(""); setLogs([]);
    try {
      if (!window.mcustockDesktop?.scanSystemCareFiles) { setError(unavailable()); return; }
      const next = await window.mcustockDesktop.scanSystemCareFiles(mode);
      if (next.canceled) return;
      setScan(next as ReviewScan); setSelected(new Set());
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Folder scan failed."); }
    finally { setBusy(false); }
  }
  async function moveToTrash() {
    if (!scan || !window.mcustockDesktop?.moveSystemCareFilesToTrash) return;
    setBusy(true); setConfirming(false); setError("");
    try {
      const result = await window.mcustockDesktop.moveSystemCareFilesToTrash(scan.scanId, selectedEntries.map((entry) => entry.id));
      setLogs(result.logs); setScan(null); setSelected(new Set());
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The selected files could not be moved."); }
    finally { setBusy(false); }
  }
  function selectRemovable() {
    if (!scan) return;
    const groups = new Map<string, ReviewEntry[]>();
    for (const entry of scan.entries) if (entry.duplicateKey) groups.set(entry.duplicateKey, [...(groups.get(entry.duplicateKey) ?? []), entry]);
    const keep = new Set([...groups.values()].map((group) => group[0]?.id).filter(Boolean));
    setSelected(new Set(scan.entries.filter((entry) => !keep.has(entry.id)).map((entry) => entry.id)));
  }
  return <section className="studio-panel overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--s-outline-variant)] p-4"><div><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">{mode === "large" ? "Large files" : mode === "duplicates" ? "Exact duplicates" : "Older files & downloads"}</h2><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">{mode === "old-downloads" ? "Choose folders to find files older than 90 days. Personal files are only moved to the Recycle Bin after you select and confirm." : mode === "large" ? "Find files 250 MB or larger in folders you choose, including folders on other local drives. Windows and application folders are excluded." : "Find exact content matches in folders you choose, including folders on other local drives. Keep at least one copy; selected extras go to Recycle Bin."}</p></div><button type="button" disabled={busy} onClick={scanFiles} className={primaryClass}>{busy ? "Scanning…" : "Choose folders & scan"}</button></div>
    {error && <p className="px-4 pt-3 text-sm text-red-500">{error}</p>}{scan && <><div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><span className="text-xs text-[var(--s-on-surface-variant)]">{scan.entries.length} result{scan.entries.length === 1 ? "" : "s"} · {scan.scannedFiles.toLocaleString()} files checked{scan.capped ? " · scan limit reached" : ""}</span><div className="flex gap-2"><button type="button" onClick={mode === "duplicates" ? selectRemovable : () => setSelected(new Set(scan.entries.map((entry) => entry.id)))} className={buttonClass}>{mode === "duplicates" ? "Select extra copies" : "Select all"}</button><button type="button" onClick={() => setSelected(new Set())} className={buttonClass}>Clear</button><button type="button" disabled={!selected.size || busy} onClick={() => setConfirming(true)} className={primaryClass}>Review · {formatBytes(selectedBytes)}</button></div></div>
      {scan.entries.length ? <div className="max-h-[55vh] overflow-auto"><table className="w-full text-left text-xs"><thead className="sticky top-0 bg-[var(--s-surface-container)] text-[var(--s-on-surface-variant)]"><tr><th className="w-10 p-3" /><th className="p-3">Name</th><th className="hidden p-3 sm:table-cell">Folder</th><th className="p-3 text-right">Size</th></tr></thead><tbody>{scan.entries.map((entry) => <tr key={entry.id} className="border-t border-[var(--s-outline-variant)]"><td className="p-3"><input type="checkbox" aria-label={`Select ${entry.name}`} checked={selected.has(entry.id)} onChange={() => setSelected((current) => { const next = new Set(current); next.has(entry.id) ? next.delete(entry.id) : next.add(entry.id); return next; })} /></td><td className="max-w-[360px] p-3"><span className="block truncate font-medium text-[var(--s-on-surface)]">{entry.name}</span>{mode === "duplicates" && <span className="text-[var(--s-on-surface-variant)]">Exact match group</span>}</td><td className="hidden max-w-[280px] truncate p-3 text-[var(--s-on-surface-variant)] sm:table-cell">{entry.folder}</td><td className="whitespace-nowrap p-3 text-right text-[var(--s-on-surface-variant)]">{formatBytes(entry.size)}</td></tr>)}</tbody></table></div> : <p className="p-6 text-center text-sm text-[var(--s-on-surface-variant)]">No matching files found.</p>}</>}
    {logs.length > 0 && <ul className="max-h-44 overflow-auto border-t border-[var(--s-outline-variant)] p-4 text-xs text-[var(--s-on-surface-variant)]">{logs.map((entry, index) => <li key={`${entry.name}-${index}`} className="py-1"><strong>{entry.status === "moved" ? "Moved to Recycle Bin" : "Skipped"}</strong> · {entry.name} — {entry.reason}</li>)}</ul>}
    {confirming && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4"><section role="dialog" aria-modal="true" aria-labelledby="review-files-title" className="studio-panel w-full max-w-md p-5"><h2 id="review-files-title" className="text-lg font-semibold text-[var(--s-on-surface)]">Move selected files to Recycle Bin?</h2><p className="mt-2 text-sm text-[var(--s-on-surface-variant)]">{selectedEntries.length} selected · {formatBytes(selectedBytes)}. Files changed after scanning will be skipped. Duplicate groups keep at least one copy.</p><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setConfirming(false)} className={buttonClass}>Cancel</button><button type="button" onClick={moveToTrash} className={primaryClass}>Move to Recycle Bin</button></div></section></div>}</section>;
}

export function StartupPanel() {
  const [items, setItems] = useState<Array<{ id: string; name: string; enabled: boolean; source: string }>>([]);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  async function refresh() {
    setBusy(true);
    try { if (!window.mcustockDesktop?.getSystemCareStartupItems) { setMessage(unavailable()); return; } setItems(await window.mcustockDesktop.getSystemCareStartupItems()); setMessage(""); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Startup entries could not be loaded."); }
    finally { setBusy(false); }
  }
  useEffect(() => { void refresh(); }, []);
  async function toggle(item: (typeof items)[number]) {
    if (!window.mcustockDesktop?.setSystemCareStartupItem) return;
    setBusy(true);
    try { await window.mcustockDesktop.setSystemCareStartupItem(item.id, !item.enabled); await refresh(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "The startup setting could not be changed."); setBusy(false); }
  }
  return <section className="studio-panel overflow-hidden"><div className="flex items-center justify-between p-4"><div><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">Current-user startup apps</h2><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Disable and restore your own startup entries. System-wide entries are left alone.</p></div><button type="button" disabled={busy} onClick={refresh} className={buttonClass}>Refresh</button></div>{message && <Status error>{message}</Status>}{busy && !items.length ? <p className="p-4 text-sm text-[var(--s-on-surface-variant)]">Reading startup entries…</p> : items.length ? <ul>{items.map((item) => <li key={item.id} className="flex items-center justify-between gap-3 border-t border-[var(--s-outline-variant)] px-4 py-3"><div className="min-w-0"><p className="truncate text-sm font-medium text-[var(--s-on-surface)]">{item.name}</p><p className="text-xs text-[var(--s-on-surface-variant)]">{item.source} · {item.enabled ? "Enabled" : "Disabled by MCUSTOCK"}</p></div><button type="button" disabled={busy} onClick={() => toggle(item)} className={item.enabled ? buttonClass : primaryClass}>{item.enabled ? "Disable" : "Restore"}</button></li>)}</ul> : <p className="p-5 text-sm text-[var(--s-on-surface-variant)]">No current-user startup entries found.</p>}</section>;
}

export function SystemStatusPanel() {
  const [data, setData] = useState<{ cpuPercent: number; memoryTotal: number; memoryFree: number; sampledAt: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function sample() {
    setBusy(true); setError("");
    try { if (!window.mcustockDesktop?.getSystemCareSystemStatus) { setError(unavailable()); return; } setData(await window.mcustockDesktop.getSystemCareSystemStatus()); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "System status could not be read."); }
    finally { setBusy(false); }
  }
  useEffect(() => { void sample(); }, []);
  const used = data ? data.memoryTotal - data.memoryFree : 0;
  return <section className="studio-panel p-4 sm:p-5"><div className="flex items-center justify-between"><div><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">System snapshot</h2><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Live CPU and memory sample from this Windows device.</p></div><button type="button" disabled={busy} onClick={sample} className={buttonClass}>{busy ? "Sampling…" : "Sample again"}</button></div>{error ? <p className="mt-4 text-sm text-red-500">{error}</p> : data ? <div className="mt-4 grid gap-3 sm:grid-cols-2"><article className="rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] p-4"><h3 className="text-xs text-[var(--s-on-surface-variant)]">Processor</h3><p className="mt-1 text-2xl font-semibold text-[var(--s-on-surface)]">{data.cpuPercent.toFixed(0)}%</p><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--s-surface-container)]"><div className="h-full rounded-full bg-[var(--primary)]" style={{ width: `${data.cpuPercent}%` }} /></div></article><article className="rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] p-4"><h3 className="text-xs text-[var(--s-on-surface-variant)]">Memory</h3><p className="mt-1 text-2xl font-semibold text-[var(--s-on-surface)]">{formatBytes(used)}</p><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">of {formatBytes(data.memoryTotal)} · {formatBytes(data.memoryFree)} free</p></article><p className="text-xs text-[var(--s-on-surface-variant)] sm:col-span-2">Sampled {new Date(data.sampledAt).toLocaleTimeString()}</p></div> : <p className="mt-4 text-sm text-[var(--s-on-surface-variant)]">Reading system status…</p>}</section>;
}

export function SecurityPanel() {
  const [data, setData] = useState<{ defender: { available: boolean; realtime?: boolean; signaturesUpdated?: string }; firewall: { available: boolean; profiles?: Array<{ name: string; enabled: boolean }> }; reason?: string } | null>(null);
  const [busy, setBusy] = useState(true);
  useEffect(() => { void (async () => { try { if (window.mcustockDesktop?.getSystemCareProtectionStatus) setData(await window.mcustockDesktop.getSystemCareProtectionStatus()); else setData(null); } catch { setData(null); } finally { setBusy(false); } })(); }, []);
  if (busy) return <Status>Reading Windows security status…</Status>;
  if (!data) return <Status error>{unavailable()}</Status>;
  return <section className="grid gap-3 sm:grid-cols-2"><article className="studio-panel p-4"><div className="flex items-center gap-2"><Icon name="shield-check" palette="green" className="h-5 w-5" /><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">Microsoft Defender</h2></div><p className="mt-3 text-sm text-[var(--s-on-surface-variant)]">{data.defender.available ? data.defender.realtime ? "Real-time protection is on." : "Real-time protection is off." : "Status unavailable for this Windows account."}</p>{data.defender.signaturesUpdated && <p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Signatures updated: {new Date(data.defender.signaturesUpdated).toLocaleString()}</p>}</article><article className="studio-panel p-4"><div className="flex items-center gap-2"><Icon name="shield" palette="blue" className="h-5 w-5" /><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">Windows Firewall</h2></div>{data.firewall.available ? <ul className="mt-3 space-y-2">{data.firewall.profiles?.map((profile) => <li key={profile.name} className="flex justify-between text-sm text-[var(--s-on-surface-variant)]"><span>{profile.name}</span><span>{profile.enabled ? "On" : "Off"}</span></li>)}</ul> : <p className="mt-3 text-sm text-[var(--s-on-surface-variant)]">Status unavailable for this Windows account.</p>}</article><p className="text-xs text-[var(--s-on-surface-variant)] sm:col-span-2">Read-only status from Windows. MCUSTOCK does not replace or modify antivirus settings.</p></section>;
}

export function MaintenancePanel() {
  const [pending, setPending] = useState<"dns" | "recycle" | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  async function run() {
    setBusy(true); setMessage(""); setError(false);
    try {
      const result = pending === "dns" ? await window.mcustockDesktop?.flushSystemCareDns?.() : await window.mcustockDesktop?.emptySystemCareRecycleBin?.();
      if (!result) throw new Error(unavailable());
      setMessage(result.message);
    } catch (caught) { setError(true); setMessage(caught instanceof Error ? caught.message : "Maintenance action failed."); }
    finally { setBusy(false); setPending(null); }
  }
  return <><section className="grid gap-3 sm:grid-cols-2"><article className="studio-panel p-4"><div className="flex items-center gap-2"><Icon name="refresh-cw" palette="teal" className="h-5 w-5" /><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">Flush DNS cache</h2></div><p className="my-3 text-xs text-[var(--s-on-surface-variant)]">Clears Windows’ temporary name-resolution cache. It does not remove saved files.</p><button type="button" onClick={() => setPending("dns")} className={buttonClass}>Review action</button></article><article className="studio-panel p-4"><div className="flex items-center gap-2"><Icon name="trash2" palette="red" className="h-5 w-5" /><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">Empty Recycle Bin</h2></div><p className="my-3 text-xs text-[var(--s-on-surface-variant)]">Permanently removes items already in the Windows Recycle Bin. This cannot be undone.</p><button type="button" onClick={() => setPending("recycle")} className={buttonClass}>Review action</button></article></section>{message && <div className="mt-3"><Status error={error}>{message}</Status></div>}{pending && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4"><section role="dialog" aria-modal="true" aria-labelledby="maintenance-title" className="studio-panel w-full max-w-md p-5"><h2 id="maintenance-title" className="text-lg font-semibold text-[var(--s-on-surface)]">{pending === "recycle" ? "Empty the Recycle Bin permanently?" : "Flush the Windows DNS cache?"}</h2><p className="mt-2 text-sm text-[var(--s-on-surface-variant)]">{pending === "recycle" ? "All existing Recycle Bin items for this user will be permanently removed. This action cannot be reversed." : "Windows will clear its temporary DNS records. No personal files are changed."}</p><div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => setPending(null)} className={buttonClass}>Cancel</button><button type="button" disabled={busy} onClick={run} className={primaryClass}>{busy ? "Working…" : pending === "recycle" ? "Empty permanently" : "Flush DNS"}</button></div></section></div>}</>;
}

export function ApplicationsPanel() {
  const [apps, setApps] = useState<Array<{ id: string; name: string; version: string; publisher: string; sizeBytes: number }>>([]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [settingsError, setSettingsError] = useState("");
  const [pendingApp, setPendingApp] = useState<{ id: string; name: string } | null>(null);
  const [actionMessage, setActionMessage] = useState("");
  async function refresh() {
    setBusy(true); setError("");
    try { if (!window.mcustockDesktop?.getSystemCareApplications) { setError(unavailable()); return; } setApps((await window.mcustockDesktop.getSystemCareApplications()).apps); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Installed apps could not be read."); }
    finally { setBusy(false); }
  }
  useEffect(() => { void refresh(); }, []);
  const visibleApps = apps.filter((app) => `${app.name} ${app.publisher}`.toLowerCase().includes(query.toLowerCase()));
  async function openSettings() { setSettingsError(""); try { const result = await window.mcustockDesktop?.openSystemCareApplications?.(); if (!result) setSettingsError(unavailable()); } catch (caught) { setSettingsError(caught instanceof Error ? caught.message : "Windows uninstall options could not be opened."); } }
  async function launchUninstaller() {
    if (!pendingApp || !window.mcustockDesktop?.uninstallSystemCareApplication) return;
    setBusy(true); setSettingsError(""); setActionMessage("");
    try { await window.mcustockDesktop.uninstallSystemCareApplication(pendingApp.id); setActionMessage(`Windows uninstaller opened for ${pendingApp.name}.`); }
    catch (caught) { setSettingsError(caught instanceof Error ? caught.message : "The app uninstaller could not be started."); }
    finally { setBusy(false); setPendingApp(null); }
  }
  return <><section className="studio-panel overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 p-4"><div><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">Installed applications</h2><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Inventory and registered app uninstaller. Windows may ask for administrator access.</p></div><div className="flex gap-2"><button type="button" disabled={busy} onClick={refresh} className={buttonClass}>Refresh</button><button type="button" onClick={openSettings} className={buttonClass}>Windows app settings</button></div></div>{settingsError && <p role="status" className="px-4 pb-3 text-xs text-red-500">{settingsError}</p>}{actionMessage && <p role="status" className="px-4 pb-3 text-xs text-[var(--s-on-surface-variant)]">{actionMessage}</p>}<div className="border-y border-[var(--s-outline-variant)] p-3"><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter installed apps" className="h-10 w-full max-w-md rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-3 text-sm text-[var(--s-on-surface)] outline-none focus-visible:border-[var(--primary)]" aria-label="Filter installed applications" /></div>{error ? <p className="p-4 text-sm text-red-500">{error}</p> : busy && !apps.length ? <p className="p-4 text-sm text-[var(--s-on-surface-variant)]">Reading installed apps…</p> : visibleApps.length ? <ul className="max-h-[60vh] overflow-auto">{visibleApps.map((app) => <li key={app.id} className="flex items-center justify-between gap-3 border-b border-[var(--s-outline-variant)] px-4 py-3 last:border-0"><div className="min-w-0"><p className="truncate text-sm font-medium text-[var(--s-on-surface)]">{app.name}</p><p className="truncate text-xs text-[var(--s-on-surface-variant)]">{[app.publisher, app.version].filter(Boolean).join(" · ") || "Publisher or version not provided by Windows"} · {app.sizeBytes ? formatBytes(app.sizeBytes) : "Size unavailable"}</p></div><button type="button" disabled={busy} onClick={() => setPendingApp({ id: app.id, name: app.name })} className={buttonClass}>Uninstall</button></li>)}</ul> : <p className="p-4 text-sm text-[var(--s-on-surface-variant)]">No matching installed apps were found.</p>}</section>{pendingApp && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4"><section role="dialog" aria-modal="true" aria-labelledby="app-uninstall-title" className="studio-panel w-full max-w-md p-5"><h2 id="app-uninstall-title" className="text-lg font-semibold text-[var(--s-on-surface)]">Open {pendingApp.name} uninstaller?</h2><p className="mt-2 text-sm text-[var(--s-on-surface-variant)]">MCUSTOCK will start the registered Windows uninstaller. Review its prompts before confirming removal; it may ask for administrator access.</p><div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => setPendingApp(null)} className={buttonClass}>Cancel</button><button type="button" disabled={busy} onClick={launchUninstaller} className={primaryClass}>{busy ? "Opening…" : "Open uninstaller"}</button></div></section></div>}</>;
}

export function HistoryPanel() {
  const [items, setItems] = useState<Array<{ id: string; at: number; action: string; summary: string; bytes: number; items: Array<{ name: string; status: string; reason: string }> }> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function refresh() {
    setBusy(true); setError("");
    try { if (!window.mcustockDesktop?.getSystemCareHistory) { setError(unavailable()); return; } setItems(await window.mcustockDesktop.getSystemCareHistory()); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "System Care history could not be read."); }
    finally { setBusy(false); }
  }
  useEffect(() => { void refresh(); }, []);
  return <section className="studio-panel overflow-hidden"><div className="flex items-center justify-between p-4"><div><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">System Care history</h2><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Recent local cleanup and maintenance actions. File contents and full paths are not stored.</p></div><button type="button" disabled={busy} onClick={refresh} className={buttonClass}>{busy ? "Loading…" : "Refresh"}</button></div>{error && <p className="px-4 pb-4 text-sm text-red-500">{error}</p>}{items?.length ? <ul>{items.map((item) => <li key={item.id} className="border-t border-[var(--s-outline-variant)] px-4 py-3"><div className="flex flex-wrap justify-between gap-2"><strong className="text-sm text-[var(--s-on-surface)]">{item.action}</strong><time className="text-xs text-[var(--s-on-surface-variant)]">{new Date(item.at).toLocaleString()}</time></div><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">{item.summary}{item.bytes ? ` · ${formatBytes(item.bytes)}` : ""}</p>{item.items.length > 0 && <ul className="mt-2 max-h-28 overflow-auto border-l border-[var(--s-outline-variant)] pl-3 text-xs text-[var(--s-on-surface-variant)]">{item.items.map((entry, index) => <li key={`${entry.name}-${index}`} className="py-0.5">{entry.status} · {entry.name}{entry.reason ? ` — ${entry.reason}` : ""}</li>)}</ul>}</li>)}</ul> : items && <p className="px-4 pb-5 text-sm text-[var(--s-on-surface-variant)]">No System Care actions have been recorded yet.</p>}</section>;
}
