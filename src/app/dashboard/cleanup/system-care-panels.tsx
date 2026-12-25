"use client";

import { useEffect, useMemo, useState } from "react";
import Icon from "@/components/ui/Icon";
import Switch from "@/components/ui/Switch";
import { missingSystemCareBridgeMessage } from "@/lib/system-care-bridge";
import SystemCareBubbleMap, { type SystemCareMapNode } from "@/components/dashboard/SystemCareBubbleMap";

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
  const [folderMap, setFolderMap] = useState<Array<{ name: string; path: string; totalBytes: number; capped?: boolean; children: Array<{ name: string; bytes: number; isDirectory: boolean }> }> | null>(null);
  const [activeScope, setActiveScope] = useState("home");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [mapError, setMapError] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    setBusy(true); setError("");
    try {
      if (!window.mcustockDesktop?.getSystemCareStorage) { setError(unavailable()); return; }
      setVolumes((await window.mcustockDesktop.getSystemCareStorage()).volumes);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Drive information could not be read."); }
    finally { setBusy(false); }
  }
  async function mapFolders(scope?: string) {
    setBusy(true); setMapError("");
    try {
      if (!window.mcustockDesktop?.mapSystemCareFolders) { setMapError(unavailable()); return; }
      const result = await window.mcustockDesktop.mapSystemCareFolders(scope);
      if (!result.canceled) { setFolderMap(result.folders); setSelectedId(null); if (scope) setActiveScope(scope); else setActiveScope("custom"); }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Folder sizes could not be read.";
      setMapError(/drive root/i.test(message) ? "Drive roots can be mapped here. Choose a folder for Large Files and Duplicates scans." : message);
    } finally { setBusy(false); }
  }
  useEffect(() => { void load(); void mapFolders("home"); }, []);

  const currentFolder = folderMap?.[0] ?? null;
  const nodes: SystemCareMapNode[] = currentFolder?.children.map((child) => ({ id: child.name, name: child.name, path: `${currentFolder.path.replace(/[\\/]$/, "")}\\${child.name}`, bytes: child.bytes, reclaimableBytes: 0, isDirectory: child.isDirectory })) ?? [];
  const selected = nodes.find((node) => node.id === selectedId) ?? nodes[0] ?? null;
  const activeVolume = volumes?.find((volume) => volume.id.toLowerCase() === activeScope.toLowerCase());
  const mappedBytes = activeVolume ? activeVolume.totalBytes - activeVolume.freeBytes : currentFolder?.totalBytes ?? 0;
  const mappedUnit = formatBytes(mappedBytes).split(" ");

  return <div className="mx-auto w-full max-w-[1320px] space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="studio-eyebrow">SYSTEM CARE · YOUR DEVICE</p><h2 className="mt-1 font-[family-name:var(--font-space-grotesk)] text-3xl font-semibold tracking-tight text-[var(--s-on-surface)] sm:text-4xl">Space Map</h2><p className="mt-2 max-w-2xl text-sm text-[var(--s-on-surface-variant)]">See what fills your disk. Bigger bubble, more space. Select one to inspect it.</p></div><div className="flex items-end gap-4"><div className="text-right"><p className="studio-eyebrow">MAPPED · {activeVolume ? activeVolume.id : currentFolder?.name ?? "HOME"}</p><p className="mt-1 text-3xl font-semibold tabular-nums text-[var(--s-on-surface)]">{mappedUnit[0]} <span className="text-base text-[var(--primary)]">{mappedUnit[1]}</span></p></div><button type="button" disabled={busy} onClick={() => void mapFolders(activeScope === "custom" ? undefined : activeScope)} className={buttonClass}>{busy ? "Measuring…" : "Rescan"}</button></div></header>
    <div className="flex flex-wrap items-center gap-2"><div className="inline-flex rounded-full border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] p-1"><button type="button" aria-pressed={activeScope === "home"} onClick={() => void mapFolders("home")} className={`rounded-full px-4 py-1.5 text-xs font-semibold ${activeScope === "home" ? "bg-[var(--s-surface-high)] text-[var(--s-on-surface)]" : "text-[var(--s-on-surface-variant)]"}`}>Home</button>{volumes?.map((volume) => <button key={volume.id} type="button" aria-pressed={activeScope === volume.id} disabled={busy} onClick={() => void mapFolders(volume.id)} className={`rounded-full px-4 py-1.5 text-xs font-semibold ${activeScope === volume.id ? "bg-[var(--s-surface-high)] text-[var(--s-on-surface)]" : "text-[var(--s-on-surface-variant)]"}`}>{volume.id}</button>)}</div><span className="min-w-0 truncate font-mono text-xs text-[var(--s-on-surface-variant)]">{currentFolder ? `${activeScope === "home" ? "Your home folder" : activeVolume ? "Drive root" : "Mapped folder"} · ${currentFolder.path}` : "Choose Home, a drive, or a folder to map."}</span></div>
    {error && <Status error>{error}</Status>}{mapError && <Status error>{mapError}</Status>}
    <div className="grid items-stretch gap-4 xl:grid-cols-12">
      <section className="studio-panel flex min-h-[500px] flex-col p-4 sm:p-5 xl:col-span-8"><div className="flex items-center justify-between"><span className="studio-chip">{currentFolder?.name ?? "Home"}</span><button type="button" disabled={busy} onClick={() => void mapFolders()} className={buttonClass}>{busy ? "Measuring…" : "Choose folder"}</button></div><div className="my-4 flex-1"><SystemCareBubbleMap nodes={nodes} selectedId={selected?.id} onSelect={setSelectedId} /></div><p className="text-xs text-[var(--s-on-surface-variant)]">{currentFolder?.capped ? "Partial map: stopped after checking 20,000 files." : "Circle size follows measured file size. Mapping reads names and sizes only."}</p></section>
      <aside className="studio-panel flex max-h-[620px] min-h-[500px] flex-col p-4 sm:p-5 xl:col-span-4"><div className="flex items-start justify-between gap-2"><div><h3 className="text-lg font-semibold text-[var(--s-on-surface)]">{currentFolder?.name ?? "Home"}</h3><p className="font-mono text-[11px] text-[var(--s-on-surface-variant)]">{activeScope === "home" ? "~" : activeVolume?.id ?? "Selected folder"}</p></div><Icon name="folder-open" palette="teal" className="h-5 w-5" /></div>{selected && <div className="my-3 rounded-2xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] p-3"><p className="text-sm font-semibold text-[var(--s-on-surface)]">{selected.name}</p><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">{formatBytes(selected.bytes)} · {selected.isDirectory ? "folder" : "file"}</p></div>}{currentFolder?.capped && <p className="mb-2 rounded-xl bg-amber-400/10 px-3 py-2 text-xs text-amber-200">Some deeper files were skipped after the safe scan limit.</p>}<div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">{nodes.slice(0, 12).map((node, index) => <button key={node.id} type="button" onClick={() => setSelectedId(node.id)} className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left ${node.id === selected?.id ? "bg-[color-mix(in_srgb,var(--primary)_12%,var(--s-surface-lowest))]" : "hover:bg-[var(--s-surface-container)]"}`}><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--s-surface-lowest)] text-[var(--primary)]"><Icon name={node.isDirectory ? "folder" : "file"} palette={(["blue", "green", "orange", "purple", "teal", "pink", "yellow", "blue"] as const)[index % 8]} className="h-4 w-4" /></span><span className="min-w-0 flex-1 truncate text-xs font-medium text-[var(--s-on-surface)]">{node.name}</span><span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--s-on-surface-variant)]">{formatBytes(node.bytes)}</span></button>)}</div><p className="mt-3 border-t border-[var(--s-outline-variant)] pt-3 text-[11px] text-[var(--s-on-surface-variant)]">{nodes.length} folders and files · {formatBytes(currentFolder?.totalBytes ?? 0)} mapped</p></aside>
    </div>
  </div>;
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
  const [minimumBytes, setMinimumBytes] = useState(250 * 1024 * 1024);
  useEffect(() => { void window.mcustockDesktop?.getSystemCarePreferences?.().then((preferences) => setMinimumBytes(preferences.largeFileThreshold)).catch(() => undefined); }, []);
  const selectedEntries = useMemo(() => scan?.entries.filter((entry) => selected.has(entry.id)) ?? [], [scan, selected]);
  const selectedBytes = selectedEntries.reduce((sum, entry) => sum + entry.size, 0);
  async function scanFiles() {
    setBusy(true); setError(""); setLogs([]); setScan(null); setSelected(new Set());
    try {
      if (!window.mcustockDesktop?.scanSystemCareFiles) { setError(unavailable()); return; }
      const next = await window.mcustockDesktop.scanSystemCareFiles(mode);
      if (next.canceled) return;
      setScan(next as ReviewScan); setSelected(new Set());
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Folder scan failed.";
      setError(/drive root/i.test(message) ? "Choose a folder inside the drive, such as Downloads or Documents. Personal-file scans skip the whole drive root." : message);
    }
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
  return <section className="studio-panel overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--s-outline-variant)] p-4"><div><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">{mode === "large" ? "Large files" : mode === "duplicates" ? "Exact duplicates" : "Older files & downloads"}</h2><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">{mode === "old-downloads" ? "Choose folders to find files older than 90 days. Personal files are only moved to the Recycle Bin after you select and confirm." : mode === "large" ? `Find files ${formatBytes(minimumBytes)} or larger in folders you choose, including folders on other local drives. Windows and application folders are excluded.` : "Find exact content matches in folders you choose, including folders on other local drives. Keep at least one copy; selected extras go to Recycle Bin."}</p></div><button type="button" disabled={busy} onClick={scanFiles} className={primaryClass}>{busy ? "Scanning…" : "Choose folders & scan"}</button></div>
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
  const [apps, setApps] = useState<Array<{ id: string; name: string; version: string; publisher: string; sizeBytes: number; canUninstall: boolean; icon: string }>>([]);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "size">("size");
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
  const visibleApps = apps.filter((app) => `${app.name} ${app.publisher}`.toLowerCase().includes(query.toLowerCase())).sort((a, b) => sortBy === "size" ? b.sizeBytes - a.sizeBytes || a.name.localeCompare(b.name) : a.name.localeCompare(b.name));
  async function openSettings() { setSettingsError(""); try { const result = await window.mcustockDesktop?.openSystemCareApplications?.(); if (!result) setSettingsError(unavailable()); } catch (caught) { setSettingsError(caught instanceof Error ? caught.message : "Windows uninstall options could not be opened."); } }
  async function launchUninstaller() {
    if (!pendingApp || !window.mcustockDesktop?.uninstallSystemCareApplication) return;
    setBusy(true); setSettingsError(""); setActionMessage("");
    try { await window.mcustockDesktop.uninstallSystemCareApplication(pendingApp.id); setActionMessage(`Windows uninstaller opened for ${pendingApp.name}.`); }
    catch (caught) { setSettingsError(caught instanceof Error ? caught.message : "The app uninstaller could not be started."); }
    finally { setBusy(false); setPendingApp(null); }
  }
  return <><section className="studio-panel overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-3 p-4"><div><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">Installed applications <span className="ml-1 font-normal text-[var(--s-on-surface-variant)]">{apps.length}</span></h2><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Browse installed apps, their registered sizes, and Windows uninstallers.</p></div><div className="flex gap-2"><button type="button" disabled={busy} onClick={refresh} className={buttonClass}>Refresh</button><button type="button" onClick={openSettings} className={buttonClass}>Windows app settings</button></div></div>
    {settingsError && <p role="status" className="px-4 pb-3 text-xs text-red-500">{settingsError}</p>}{actionMessage && <p role="status" className="px-4 pb-3 text-xs text-[var(--s-on-surface-variant)]">{actionMessage}</p>}
    <div className="flex flex-wrap gap-2 border-y border-[var(--s-outline-variant)] p-3"><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter installed apps" className="h-10 min-w-48 flex-1 rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-3 text-sm text-[var(--s-on-surface)] outline-none focus-visible:border-[var(--primary)]" aria-label="Filter installed applications" /><label className="flex h-10 items-center gap-2 rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-3 text-xs text-[var(--s-on-surface-variant)]">Sort by<select value={sortBy} onChange={(event) => setSortBy(event.target.value as "name" | "size")} className="bg-transparent text-xs font-medium text-[var(--s-on-surface)] outline-none"><option value="name">Name</option><option value="size">Size</option></select></label></div>
    {error ? <p className="p-4 text-sm text-red-500">{error}</p> : busy && !apps.length ? <p className="p-4 text-sm text-[var(--s-on-surface-variant)]">Reading installed apps…</p> : visibleApps.length ? <ul className="max-h-[60vh] overflow-auto">{visibleApps.map((app) => <li key={app.id} className="flex items-center justify-between gap-3 border-b border-[var(--s-outline-variant)] px-4 py-3 last:border-0"><div className="flex min-w-0 items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)]">{app.icon ? <img src={app.icon} alt="" className="h-8 w-8 object-contain" /> : <Icon name="layout-dashboard" className="h-5 w-5" />}</span><span className="min-w-0"><span className="block truncate text-sm font-medium text-[var(--s-on-surface)]">{app.name}</span><span className="block truncate text-xs text-[var(--s-on-surface-variant)]">{[app.publisher, app.version].filter(Boolean).join(" · ") || "Publisher or version not provided by Windows"} · {app.sizeBytes ? formatBytes(app.sizeBytes) : "Size unavailable"}</span></span></div>{app.canUninstall ? <button type="button" disabled={busy} onClick={() => setPendingApp({ id: app.id, name: app.name })} className={buttonClass}>Uninstall</button> : <span className="shrink-0 rounded-full border border-[var(--s-outline-variant)] px-2.5 py-1 text-[11px] text-[var(--s-on-surface-variant)]">Built in</span>}</li>)}</ul> : <p className="p-4 text-sm text-[var(--s-on-surface-variant)]">No matching installed apps were found.</p>}
  </section>{pendingApp && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4"><section role="dialog" aria-modal="true" aria-labelledby="app-uninstall-title" className="studio-panel w-full max-w-md p-5"><h2 id="app-uninstall-title" className="text-lg font-semibold text-[var(--s-on-surface)]">Open {pendingApp.name} uninstaller?</h2><p className="mt-2 text-sm text-[var(--s-on-surface-variant)]">MCUSTOCK will start the registered Windows uninstaller. Review its prompts before confirming removal; it may ask for administrator access.</p><div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => setPendingApp(null)} className={buttonClass}>Cancel</button><button type="button" disabled={busy} onClick={launchUninstaller} className={primaryClass}>{busy ? "Opening…" : "Open uninstaller"}</button></div></section></div>}</>;
}

type AssistantProvider = "claude" | "openai";
type AssistantStatus = { encryptedStorageAvailable: boolean; providers: Record<AssistantProvider, boolean> };
export function SystemCareAssistantPanel() {
  const [provider, setProvider] = useState<AssistantProvider>("claude");
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [key, setKey] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { void (async () => {
    try {
      if (!window.mcustockDesktop?.getSystemCareAssistantStatus) { setError(unavailable()); return; }
      setStatus(await window.mcustockDesktop.getSystemCareAssistantStatus());
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Assistant settings could not be read."); }
  })(); }, []);

  async function saveKey() {
    if (!window.mcustockDesktop?.saveSystemCareAssistantKey) { setError(unavailable()); return; }
    setBusy(true); setError("");
    try { setStatus(await window.mcustockDesktop.saveSystemCareAssistantKey(provider, key)); setKey(""); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "The provider key could not be saved."); }
    finally { setBusy(false); }
  }

  async function removeKey() {
    if (!window.mcustockDesktop?.removeSystemCareAssistantKey) { setError(unavailable()); return; }
    setBusy(true); setError("");
    try { setStatus(await window.mcustockDesktop.removeSystemCareAssistantKey(provider)); setAnswer(""); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "The provider key could not be removed."); }
    finally { setBusy(false); }
  }

  async function ask() {
    if (!window.mcustockDesktop?.askSystemCareAssistant) { setError(unavailable()); return; }
    setBusy(true); setError(""); setAnswer("");
    try {
      let context = "";
      if (window.mcustockDesktop.scanSystemCare) {
        const scan = await window.mcustockDesktop.scanSystemCare();
        if (scan.supported) context = scan.categories.filter((category) => category.available).map((category) => `${category.label}: ${category.count} files, ${formatBytes(category.bytes)}`).join("\n");
      }
      const result = await window.mcustockDesktop.askSystemCareAssistant(provider, question, context);
      setAnswer(result.answer);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The assistant could not answer this question."); }
    finally { setBusy(false); }
  }

  const configured = Boolean(status?.providers[provider]);
  return <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
    <section className="studio-panel p-4 sm:p-5">
      <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--primary)_16%,var(--s-surface-lowest))] text-[var(--primary)]"><Icon name="sparkles" className="h-5 w-5" /></span><div><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">Your assistant provider</h2><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Use your own API key. It stays encrypted on this device.</p></div></div>
      <div className="mt-5 flex rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] p-1" role="group" aria-label="Assistant provider">
        {([{ id: "claude", label: "Claude" }, { id: "openai", label: "ChatGPT" }] as const).map((item) => <button key={item.id} type="button" onClick={() => { setProvider(item.id); setError(""); }} aria-pressed={provider === item.id} className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-medium transition ${provider === item.id ? "bg-[var(--s-surface-high)] text-[var(--s-on-surface)] shadow-sm" : "text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)]"}`}>{item.label}</button>)}
      </div>
      <div className="mt-4 rounded-2xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] p-4">
        <div className="flex items-center justify-between gap-3"><div><p className="text-sm font-medium text-[var(--s-on-surface)]">{provider === "claude" ? "Claude" : "ChatGPT"}</p><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">{configured ? "API key is saved on this device" : "No key saved yet"}</p></div><span className="studio-chip">{configured ? "Connected" : "Not set"}</span></div>
        {status && !status.encryptedStorageAvailable && <p className="mt-3 text-xs text-amber-500">Windows secure key storage is unavailable in this session.</p>}
        <label className="mt-4 block text-xs font-medium text-[var(--s-on-surface-variant)]" htmlFor="system-care-api-key">{configured ? "Replace API key" : "API key"}</label>
        <div className="mt-2 flex flex-wrap gap-2"><input id="system-care-api-key" type="password" autoComplete="off" value={key} onChange={(event) => setKey(event.target.value)} placeholder={provider === "claude" ? "sk-ant-…" : "sk-…"} className="min-h-10 min-w-0 flex-1 rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] px-3 text-sm text-[var(--s-on-surface)] outline-none focus-visible:border-[var(--primary)]" /><button type="button" disabled={busy || !key.trim()} onClick={saveKey} className={primaryClass}>{busy ? "Saving…" : "Save key"}</button></div>
        {configured && <button type="button" disabled={busy} onClick={removeKey} className="mt-3 text-xs font-medium text-[var(--s-on-surface-variant)] underline decoration-[var(--s-outline-variant)] underline-offset-4 hover:text-[var(--s-on-surface)]">Remove saved key</button>}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-[var(--s-on-surface-variant)]">When you ask a question, MCUSTOCK sends the question and a summary of cleanup categories, counts, and sizes to your selected provider. File contents are never shared.</p>
    </section>

    <section className="studio-panel flex min-h-[360px] flex-col overflow-hidden">
      <div className="border-b border-[var(--s-outline-variant)] px-4 py-4 sm:px-5"><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">Ask about your PC</h2><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Get plain-language help understanding cleanup and storage choices.</p></div>
      <div className="flex-1 p-4 sm:p-5">{answer ? <div className="rounded-2xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] p-4"><p className="studio-eyebrow">{provider === "claude" ? "CLAUDE" : "CHATGPT"}</p><p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[var(--s-on-surface)]">{answer}</p></div> : <div className="flex h-full min-h-36 flex-col items-center justify-center text-center"><span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] text-[var(--primary)]"><Icon name="message-circle" className="h-5 w-5" /></span><p className="mt-3 text-sm font-medium text-[var(--s-on-surface)]">What would you like to understand?</p><p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--s-on-surface-variant)]">Try asking what the cleanup categories mean or how to safely review large files.</p></div>}</div>
      {error && <p role="status" className="px-4 text-sm text-red-500 sm:px-5">{error}</p>}
      <div className="border-t border-[var(--s-outline-variant)] p-3 sm:p-4"><label className="sr-only" htmlFor="system-care-question">Ask the System Care assistant</label><textarea id="system-care-question" rows={3} maxLength={4000} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={configured ? "Ask anything about cleanup or your PC…" : `Add a ${provider === "claude" ? "Claude" : "ChatGPT"} key to start`} className="w-full resize-y rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] p-3 text-sm text-[var(--s-on-surface)] outline-none placeholder:text-[var(--s-on-surface-variant)] focus-visible:border-[var(--primary)]" />
      <div className="mt-2 flex items-center justify-between gap-3"><span className="text-[11px] text-[var(--s-on-surface-variant)]">{configured ? "Only cleanup category totals are shared — no file names, paths, or file contents." : "Add your own provider key to start."}</span><button type="button" disabled={busy || !configured || !question.trim()} onClick={ask} className={primaryClass}>{busy ? "Thinking…" : "Ask assistant"}</button></div></div>
    </section>
  </div>;
}

export function SystemCarePreferencesPanel() {
  const [preferences, setPreferences] = useState<{ askBeforeCleaning: boolean; largeFileThreshold: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { void (async () => {
    try {
      if (!window.mcustockDesktop?.getSystemCarePreferences) { setError(unavailable()); return; }
      setPreferences(await window.mcustockDesktop.getSystemCarePreferences());
    } catch (caught) { setError(caught instanceof Error ? caught.message : "System Care settings could not be loaded."); }
  })(); }, []);

  async function update(patch: { askBeforeCleaning?: boolean; largeFileThreshold?: number }) {
    if (!window.mcustockDesktop?.saveSystemCarePreferences) { setError(unavailable()); return; }
    setBusy(true); setError("");
    try { setPreferences(await window.mcustockDesktop.saveSystemCarePreferences(patch)); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "This setting could not be saved."); }
    finally { setBusy(false); }
  }

  return <div className="grid gap-4 xl:grid-cols-2">
    <section className="studio-panel overflow-hidden">
      <div className="border-b border-[var(--s-outline-variant)] px-4 py-4 sm:px-5"><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">Cleaning</h2><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Choose how System Care handles safe cache results.</p></div>
      <div className="flex items-center justify-between gap-4 px-4 py-5 sm:px-5"><div><p className="text-sm font-medium text-[var(--s-on-surface)]">Ask before cleaning</p><p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--s-on-surface-variant)]">Show the selected files and wait for confirmation. Turn this off to let Smart Scan clean only safe cache items after scanning.</p></div><Switch label="Ask before cleaning" checked={preferences?.askBeforeCleaning ?? true} disabled={!preferences || busy} onChange={(checked) => void update({ askBeforeCleaning: checked })} /></div>
      <div className="border-t border-[var(--s-outline-variant)] px-4 py-5 sm:px-5"><label className="block text-sm font-medium text-[var(--s-on-surface)]" htmlFor="system-care-large-threshold">Large file size</label><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Files at or above this size appear in Large Files.</p><div className="mt-3 flex flex-wrap gap-2" id="system-care-large-threshold">{[{ value: 100 * 1024 * 1024, label: "100 MB" }, { value: 250 * 1024 * 1024, label: "250 MB" }, { value: 500 * 1024 * 1024, label: "500 MB" }, { value: 1024 * 1024 * 1024, label: "1 GB" }].map((item) => <button key={item.value} type="button" disabled={!preferences || busy} aria-pressed={preferences?.largeFileThreshold === item.value} onClick={() => void update({ largeFileThreshold: item.value })} className={`min-h-10 rounded-full border px-4 text-sm transition ${preferences?.largeFileThreshold === item.value ? "border-[var(--primary)] bg-[var(--s-surface-high)] text-[var(--s-on-surface)] shadow-sm" : "border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)]"}`}>{item.label}</button>)}</div></div>
      {error && <p role="status" className="border-t border-[var(--s-outline-variant)] px-4 py-3 text-sm text-red-500 sm:px-5">{error}</p>}
    </section>
    <section className="studio-panel p-4 sm:p-5"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--primary)_16%,var(--s-surface-lowest))] text-[var(--primary)]"><Icon name="shield-check" className="h-5 w-5" /></span><div><h2 className="text-sm font-semibold text-[var(--s-on-surface)]">Your files stay yours</h2><p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">System Care scans locally on this device.</p></div></div><ul className="mt-4 space-y-3 text-xs leading-relaxed text-[var(--s-on-surface-variant)]"><li className="flex gap-2"><Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />Cache files are removed only after a current scan validates them again.</li><li className="flex gap-2"><Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />Large files, older downloads, and duplicate copies go to the Recycle Bin after review.</li><li className="flex gap-2"><Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />The Assistant sends only your question and category totals. It never sends file contents.</li></ul></section>
  </div>;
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
