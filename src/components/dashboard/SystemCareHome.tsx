"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Icon, { type IconName, type IconPalette } from "@/components/ui/Icon";
import { missingSystemCareBridgeMessage } from "@/lib/system-care-bridge";
import SystemCareBubbleMap, { type SystemCareMapNode } from "@/components/dashboard/SystemCareBubbleMap";

type Scan = { supported: boolean; reason?: string; categories: Array<{ id: string; bytes: number }>; entries?: Array<{ folder: string; size: number; categoryId: string }> };
type Volume = { id: string; name: string; totalBytes: number; freeBytes: number };
type FolderMap = { name: string; path: string; totalBytes: number; children: Array<{ name: string; bytes: number; isDirectory: boolean }> };
type HomeData = {
  scan: NonNullable<Scan> | null;
  volumes: Volume[];
  homeFolders: FolderMap[];
  startupCount: number | null;
  enabledStartupCount: number | null;
  appCount: number | null;
  protection: string | null;
  error: string;
};

const emptyData: HomeData = { scan: null, volumes: [], homeFolders: [], startupCount: null, enabledStartupCount: null, appCount: null, protection: null, error: "" };
const bytesLabel = (bytes: number) => {
  if (!bytes) return "0 MB";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const unit = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / (1024 ** unit)).toFixed(unit ? 1 : 0)} ${units[unit]}`;
};
const safeCategory = (id: string) => id === "temporary" || id === "mcustock-cache" || id.endsWith("-cache");

function MiniStat({ label, value, note, icon, href, palette, tone }: { label: string; value: string; note: string; icon: IconName; href: string; palette: IconPalette; tone: string }) {
  return <Link href={href} className={`group relative flex min-h-[220px] flex-col justify-between overflow-hidden rounded-[24px] border border-white/10 p-5 text-white shadow-lg transition hover:-translate-y-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)] ${tone}`}>
    <div aria-hidden="true" className="pointer-events-none absolute -bottom-16 -right-10 h-48 w-48 rounded-full bg-white/15 blur-3xl" />
    <div className="relative flex items-center justify-between gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/30 bg-white/15"><Icon name={icon} palette={palette} className="h-5 w-5" /></span><Icon name="arrow-up-right" className="h-4 w-4 text-white/75 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></div>
    <div className="relative"><p className="text-sm font-semibold">{label}</p><p className="mt-2 font-[family-name:var(--font-space-grotesk)] text-4xl font-medium tracking-tight">{value}</p><p className="mt-1 text-xs text-white/80">{note}</p></div>
    <div aria-hidden="true" className="relative mx-auto mt-4 h-1 w-14 rounded-full bg-white/50" />
  </Link>;
}

function DiskSummary({ volumes }: { volumes: Volume[] }) {
  const volume = volumes[0];
  if (!volume) return <div className="flex h-full min-h-[190px] flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--s-outline-variant)] text-center"><Icon name="hard-drive" className="h-7 w-7 text-[var(--s-on-surface-variant)]" /><p className="mt-3 text-sm font-medium text-[var(--s-on-surface)]">Disk details unavailable</p><p className="mt-1 max-w-xs text-xs text-[var(--s-on-surface-variant)]">Open Space Map to choose a drive or folder to measure.</p></div>;
  const used = Math.max(0, volume.totalBytes - volume.freeBytes);
  const percent = volume.totalBytes ? Math.min(100, Math.round(used / volume.totalBytes * 100)) : 0;
  return <div className="flex min-h-[190px] items-center gap-5 rounded-2xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] p-4 sm:p-5">
    <div className="relative grid h-28 w-28 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(var(--primary) ${percent}%, var(--s-surface-container) ${percent}% 100%)` }} aria-label={`${percent}% of ${volume.name} used`} role="img"><div className="grid h-[82px] w-[82px] place-items-center rounded-full bg-[var(--s-surface-lowest)]"><div className="text-center"><span className="block text-xl font-semibold tabular-nums text-[var(--s-on-surface)]">{percent}%</span><span className="text-[10px] uppercase tracking-wide text-[var(--s-on-surface-variant)]">used</span></div></div></div>
    <div className="min-w-0 flex-1"><p className="studio-eyebrow">SPACE MAP</p><h2 className="mt-1 truncate text-lg font-semibold text-[var(--s-on-surface)]">{volume.name}</h2><p className="mt-1 text-sm text-[var(--s-on-surface-variant)]">{bytesLabel(used)} used of {bytesLabel(volume.totalBytes)}</p><div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs"><span className="text-[var(--s-on-surface)]">{bytesLabel(volume.freeBytes)} free</span><span className="text-[var(--s-on-surface-variant)]">{bytesLabel(volume.totalBytes)} total</span></div><Link href="/dashboard/cleanup/storage" className="mt-4 inline-flex min-h-9 items-center gap-2 rounded-lg px-1 text-xs font-semibold text-[var(--primary)] hover:underline">Explore folders <Icon name="arrow-right" className="h-3.5 w-3.5" /></Link></div>
  </div>;
}

export default function SystemCareHome() {
  const [data, setData] = useState<HomeData>(emptyData);
  const [busy, setBusy] = useState(false);
  const [lastScan, setLastScan] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    setBusy(true);
    const bridge = window.mcustockDesktop;
    if (!bridge?.scanSystemCare) {
      setData((previous) => ({ ...previous, error: missingSystemCareBridgeMessage() }));
      setBusy(false);
      return;
    }
    try {
      const [scanResult, storageResult, startupResult, appsResult, protectionResult, mapResult] = await Promise.all([
        bridge.scanSystemCare(),
        bridge.getSystemCareStorage?.().catch(() => ({ volumes: [] })) ?? Promise.resolve({ volumes: [] }),
        bridge.getSystemCareStartupItems?.().catch(() => []) ?? Promise.resolve([]),
        bridge.getSystemCareApplications?.().catch(() => ({ apps: [] })) ?? Promise.resolve({ apps: [] }),
        bridge.getSystemCareProtectionStatus?.().catch(() => null) ?? Promise.resolve(null),
        bridge.mapSystemCareFolders?.("home").catch(() => ({ folders: [] })) ?? Promise.resolve({ folders: [] }),
      ]);
      const protectionOn = protectionResult?.defender.realtime === true && (protectionResult.firewall.profiles?.some((profile) => profile.enabled) ?? false);
      setData({
        scan: scanResult,
        volumes: storageResult.volumes,
        homeFolders: mapResult.folders,
        startupCount: startupResult.length,
        enabledStartupCount: startupResult.filter((item) => item.enabled).length,
        appCount: appsResult.apps.length,
        protection: protectionResult ? (protectionOn ? "Protected" : "Needs review") : null,
        error: scanResult.supported ? "" : (scanResult.reason ?? "System scan is unavailable."),
      });
      setLastScan(Date.now());
    } catch (error) {
      setData((previous) => ({ ...previous, error: error instanceof Error ? error.message : "System scan failed. Please try again." }));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const reclaimable = useMemo(() => data.scan?.categories.filter((category) => safeCategory(category.id)).reduce((total, category) => total + category.bytes, 0) ?? 0, [data.scan]);
  const reviewBytes = useMemo(() => data.scan?.categories.filter((category) => !safeCategory(category.id)).reduce((total, category) => total + category.bytes, 0) ?? 0, [data.scan]);
  const homeNodes = useMemo<SystemCareMapNode[]>(() => {
    const home = data.homeFolders[0];
    if (!home) return [];
    const normalize = (value: string) => value.replace(/[\\/]+/g, "\\").toLowerCase();
    return home.children.filter((child) => child.bytes > 0).slice(0, 8).map((child) => {
      const path = `${home.path.replace(/[\\/]$/, "")}\\${child.name}`;
      const reclaimableBytes = data.scan?.entries?.filter((entry) => safeCategory(entry.categoryId) && normalize(entry.folder).startsWith(normalize(path))).reduce((sum, entry) => sum + entry.size, 0) ?? 0;
      return { id: child.name, name: child.name, path, bytes: child.bytes, reclaimableBytes, isDirectory: child.isDirectory };
    });
  }, [data.homeFolders, data.scan]);

  return <div className="mx-auto w-full max-w-[1320px] space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="studio-eyebrow">YOUR DEVICE · LOCAL SCAN</p><h1 className="mt-1 font-[family-name:var(--font-space-grotesk)] text-3xl font-semibold tracking-tight text-[var(--s-on-surface)] sm:text-[38px]">Smart Scan</h1><p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--s-on-surface-variant)]">See what can be cleaned, check your storage, and choose what happens next.</p></div>
      <button type="button" disabled={busy} onClick={() => void refresh()} className="studio-button inline-flex min-h-10 items-center gap-2 px-4 disabled:opacity-55"><Icon name={busy ? "loader-circle" : "refresh-cw"} className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />{busy ? "Scanning…" : "Scan again"}</button>
    </header>

    <section className="grid gap-4 xl:grid-cols-[1.18fr_0.92fr]" aria-label="System scan summary">
      <article className="relative isolate flex min-h-[290px] flex-col justify-between overflow-hidden rounded-[26px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] p-5 sm:p-7">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 -z-10 h-80 w-80 rounded-full bg-[color-mix(in_srgb,var(--primary)_16%,transparent)] blur-3xl" />
        <div className="flex flex-wrap items-center justify-between gap-3"><span className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--s-on-surface-variant)]"><span className={`h-2 w-2 rounded-full ${busy ? "animate-pulse bg-amber-400" : data.scan?.supported ? "bg-[var(--primary)]" : "bg-[var(--s-on-surface-variant)]"}`} />{busy ? "Scanning this device" : data.scan?.supported ? "Scan complete" : "Ready to scan"}</span>{lastScan && !busy ? <time className="font-mono text-[11px] text-[var(--s-on-surface-variant)]">{new Date(lastScan).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time> : null}</div>
        <div className="mt-6"><p className="text-[17px] text-[var(--s-on-surface-variant)]">Ready to reclaim</p><div className="mt-1 flex flex-wrap items-baseline gap-x-3"><span className="font-[family-name:var(--font-space-grotesk)] text-5xl font-semibold tracking-tight text-[var(--s-on-surface)] sm:text-6xl">{busy ? "—" : bytesLabel(reclaimable).split(" ")[0]}</span><span className="text-2xl font-semibold text-[var(--primary)]">{busy ? "" : bytesLabel(reclaimable).split(" ")[1]}</span></div><p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--s-on-surface-variant)]">Caches and temporary files are checked locally. Personal files need your review before they are moved to the Recycle Bin.</p>{reviewBytes > 0 && <p className="mt-2 text-xs text-[var(--s-on-surface-variant)]">{bytesLabel(reviewBytes)} in items that need review.</p>}{data.error && <p role="status" className="mt-3 text-xs text-amber-300">{data.error}</p>}</div>
        <div className="mt-6 flex flex-wrap items-center gap-3"><Link href="/dashboard/cleanup" className="studio-button-primary inline-flex min-h-11 items-center gap-2 px-5">Review cleanup <Icon name="arrow-right" className="h-4 w-4" /></Link><Link href="/dashboard/cleanup/large" className="inline-flex min-h-10 items-center gap-2 px-2 text-sm font-semibold text-[var(--primary)] hover:underline">Find large files</Link></div>
      </article>
      <article className="studio-panel flex min-h-[290px] flex-col p-4 sm:p-5"><div className="mb-2 flex items-center justify-between"><div><p className="studio-eyebrow">SPACE MAP</p><h2 className="mt-1 text-lg font-semibold text-[var(--s-on-surface)]">Your home folder</h2></div><Link href="/dashboard/cleanup/storage" className="text-xs font-semibold text-[var(--primary)] hover:underline">Open →</Link></div><SystemCareBubbleMap nodes={homeNodes} compact /></article>
    </section>

    <section className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4" aria-label="System Care tools">
      <MiniStat label="Cleanup" value={bytesLabel(reclaimable)} note="Caches · temporary files · review" icon="eraser" href="/dashboard/cleanup" palette="teal" tone="bg-gradient-to-br from-rose-500 to-rose-800" />
      <MiniStat label="Speed" value={data.enabledStartupCount === null ? "—" : `${data.enabledStartupCount}`} note={data.startupCount === null ? "Review startup apps" : `of ${data.startupCount} startup entries on`} icon="gauge" href="/dashboard/cleanup/startup" palette="yellow" tone="bg-gradient-to-br from-lime-600 to-emerald-900" />
      <MiniStat label="Protection" value={data.protection === "Protected" ? "100" : data.protection ? "Review" : "—"} note="Windows security status" icon="shield-check" href="/dashboard/cleanup/security" palette="blue" tone="bg-gradient-to-br from-indigo-500 to-blue-800" />
      <MiniStat label="Applications" value={data.appCount === null ? "—" : `${data.appCount}`} note="Installed on this device" icon="layout-grid" href="/dashboard/cleanup/applications" palette="blue" tone="bg-gradient-to-br from-cyan-500 to-sky-900" />
    </section>

  </div>;
}
