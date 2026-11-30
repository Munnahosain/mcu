"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Check,
  Plus,
} from "@/components/ui/icon-compat";
import { ensureAccessToken, getAuthUser, getDownloadsKey } from "@/lib/auth";
import Icon, { IconName, IconPalette } from "@/components/ui/Icon";

type WorkRecord = {
  _id: string;
  filename: string;
  title: string;
  description: string;
  keywords: string[];
  category: string;
  createdAt: string;
};

type DashboardData = {
  credits: number | null;
  recentWork: WorkRecord[];
  csvExports: number;
  historyUnavailable: boolean;
};

const studios = [
  { label: "Metadata Studio", detail: "Generate marketplace-ready metadata", href: "/dashboard/generator", icon: "sparkles", palette: "purple" },
  { label: "Photo Studio", detail: "Prepare and edit product images", href: "/dashboard/photo-studio", icon: "image", palette: "blue" },
  { label: "Prompt Extractor", detail: "Turn references into useful prompts", href: "/dashboard/prompts", icon: "wand-sparkles", palette: "yellow" },
  { label: "Background Remover", detail: "Create clean transparent cutouts", href: "/dashboard/bg-remover", icon: "eraser", palette: "red" },
  { label: "Mata Pattern Studio", detail: "Build seamless textile patterns", href: "/dashboard/vector-editor", icon: "grid2-x2", palette: "teal" },
  { label: "3D Icon Studio", detail: "Create dimensional icon artwork", href: "/dashboard/3d-icon-studio", icon: "box", palette: "orange" },
  { label: "SVG Motion", detail: "Animate vector artwork", href: "/dashboard/svg-motion", icon: "film", palette: "pink" },
  { label: "Bento & Grid", detail: "Compose layouts and grid assets", href: "/dashboard/bento", icon: "layers3", palette: "blue" },
] as const;

const summaryCards = [
  { label: "Recent metadata", key: "metadata" as const, icon: "file-image", palette: "green" },
  { label: "CSV exports", key: "exports" as const, icon: "download", palette: "blue" },
  { label: "Available studios", key: "studios" as const, icon: "folder-open", palette: "purple" },
  { label: "Credit balance", key: "credits" as const, icon: "activity", palette: "yellow" },
] as const;

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export default function DashboardOverview() {
  const [data, setData] = useState<DashboardData>({ credits: null, recentWork: [], csvExports: 0, historyUnavailable: false });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const token = await ensureAccessToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
      const [creditsResult, historyResult] = await Promise.allSettled([
        fetch("/api/account/credits", { credentials: "include", headers }),
        fetch("/api/history/list", { credentials: "include", headers }),
      ]);
      let credits: number | null = null;
      let recentWork: WorkRecord[] = [];
      let historyUnavailable = true;
      if (creditsResult.status === "fulfilled" && creditsResult.value.ok) {
        const payload = await creditsResult.value.json().catch(() => null) as { credits?: { remaining?: number } } | null;
        if (typeof payload?.credits?.remaining === "number") credits = payload.credits.remaining;
      }
      if (historyResult.status === "fulfilled" && historyResult.value.ok) {
        const payload = await historyResult.value.json().catch(() => null) as { history?: WorkRecord[] } | null;
        if (Array.isArray(payload?.history)) {
          recentWork = payload.history;
          historyUnavailable = false;
        }
      }
      let csvExports = 0;
      try {
        const raw = localStorage.getItem(getDownloadsKey(getAuthUser()?.email));
        const saved = raw ? JSON.parse(raw) as unknown : [];
        csvExports = Array.isArray(saved) ? saved.length : 0;
      } catch {
        csvExports = 0;
      }
      if (!cancelled) {
        setData({ credits, recentWork, csvExports, historyUnavailable });
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const values: Record<(typeof summaryCards)[number]["key"], string> = {
    metadata: loading ? "…" : data.historyUnavailable ? "—" : data.recentWork.length.toLocaleString(),
    exports: loading ? "…" : data.csvExports.toLocaleString(),
    studios: studios.length.toString(),
    credits: loading ? "…" : data.credits === null ? "—" : data.credits.toLocaleString(),
  };

  return (
    <div className="mx-auto w-full max-w-[1920px] space-y-4 pb-3">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-primary">MCUSTOCK · WORKSPACE</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-[28px]">Workspace</h1>
          <p className="mt-1 text-xs text-foreground/50">Your tools, recent work, and balance.</p>
        </div>
        <Link href="/dashboard/generator" className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl bg-primary px-4 py-2 text-sm font-bold text-[#06251b] shadow-sm transition hover:shadow-md sm:self-auto">
          <Plus className="h-4 w-4" /> New batch
        </Link>
      </section>

      <section aria-label="Workspace summary" className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
        {summaryCards.map(({ label, key, icon, palette }) => (
          <article key={key} className="min-w-0 rounded-xl border border-foreground/[0.09] bg-background/80 px-3 py-3 shadow-[0_3px_12px_rgba(20,50,35,.035)] sm:px-4 sm:py-3.5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center"><Icon name={icon as IconName} palette={palette as IconPalette} className="h-[18px] w-[18px]" /></span>
              <div className="min-w-0"><p className="truncate text-[10px] font-semibold leading-tight text-foreground/55 sm:text-[11px]">{label}</p><p className="mt-0.5 truncate text-xl font-black tabular-nums">{values[key]}</p></div>
            </div>
          </article>
        ))}
      </section>

      <section>
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <div><h2 className="text-base font-extrabold tracking-tight">Studios</h2><p className="text-[11px] text-foreground/50">Pick up where your next idea starts.</p></div>
          <Link href="/tools" className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">All tools <ArrowRight className="h-3.5 w-3.5" /></Link>
        </div>
        <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
          {studios.map(({ label, detail, href, icon, palette }, index) => (
            <Link key={href} href={href} aria-label={`${label}: ${detail}`} className="group flex min-h-[68px] min-w-0 items-center gap-2.5 rounded-xl border border-foreground/[0.09] bg-background/80 px-2.5 py-2.5 shadow-[0_3px_12px_rgba(20,50,35,.03)] transition duration-150 hover:border-primary/35 hover:shadow-md sm:min-h-[72px] sm:px-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center"><Icon name={icon as IconName} palette={palette as IconPalette} className="h-[18px] w-[18px]" /></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-[11px] font-bold sm:text-xs">{label}</span><span className="mt-0.5 block truncate text-[10px] text-foreground/50">{detail}</span></span>
              <span className="hidden shrink-0 text-[9px] font-bold tabular-nums text-foreground/35 sm:block">{String(index + 1).padStart(2, "0")}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-foreground/[0.09] bg-background/80 shadow-[0_4px_18px_rgba(20,50,35,.04)]">
        <div className="flex items-center justify-between gap-4 border-b border-foreground/[0.08] px-4 py-3 sm:px-4">
          <div><p className="text-[10px] font-bold uppercase tracking-[0.15em] text-primary">Your activity</p><h2 className="mt-0.5 text-base font-extrabold">Recent work</h2></div>
          <Link href="/dashboard/downloads" className="flex h-9 w-9 items-center justify-center rounded-full border border-foreground/10 text-foreground/60 transition hover:border-primary/30 hover:text-primary" aria-label="View all recent work" title="View all recent work"><ArrowRight className="h-4 w-4" /></Link>
        </div>
        {loading ? <p className="px-5 py-10 text-center text-sm text-foreground/50">Loading your recent work…</p> : data.historyUnavailable ? (
          <div className="px-5 py-6 text-center"><p className="text-sm font-semibold">Recent work unavailable</p><Link href="/dashboard/downloads" className="mt-2 inline-flex text-xs font-bold text-primary hover:underline">Open history</Link></div>
        ) : data.recentWork.length === 0 ? (
          <div className="px-5 py-6 text-center"><span className="mx-auto flex h-10 w-10 items-center justify-center rounded-[14px] bg-primary/10 text-primary"><Icon name="clock3" palette="teal" className="h-5 w-5" /></span><p className="mt-2 text-sm font-bold">No recent work</p><Link href="/dashboard/generator" aria-label="Create metadata" title="Create metadata" className="mt-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-[#06251b] shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"><Icon name="sparkles" palette="purple" className="h-4 w-4" /></Link></div>
        ) : (
          <>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-foreground/[0.025] text-[10px] font-bold uppercase tracking-wide text-foreground/45"><tr><th className="px-5 py-3">Project</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Keywords</th><th className="px-4 py-3">Saved</th><th className="px-5 py-3 text-right">Status</th></tr></thead>
                <tbody>{data.recentWork.slice(0, 5).map((item) => <tr key={item._id} className="border-t border-foreground/[0.07] transition hover:bg-primary/[0.025]"><td className="max-w-[300px] px-5 py-3.5"><p className="truncate text-xs font-bold">{item.title || item.filename}</p><p className="mt-0.5 truncate text-[10px] text-foreground/45">{item.filename}</p></td><td className="px-4 py-3.5 text-xs text-foreground/60">{item.category || "—"}</td><td className="px-4 py-3.5 text-xs tabular-nums text-foreground/60">{item.keywords?.length ?? 0}</td><td className="px-4 py-3.5 text-xs text-foreground/55">{formatDate(item.createdAt)}</td><td className="px-5 py-3.5 text-right"><span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300"><Check className="h-3 w-3" /> Saved</span></td></tr>)}</tbody>
              </table>
            </div>
            <div className="divide-y divide-foreground/[0.07] sm:hidden">{data.recentWork.slice(0, 5).map((item) => <article key={item._id} className="flex min-w-0 items-start gap-3 px-4 py-3.5"><span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"><Icon name="file-image" palette="orange" className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{item.title || item.filename}</p><p className="mt-1 truncate text-[10px] text-foreground/50">{item.filename}</p><div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-foreground/55"><span>{item.category || "Uncategorized"}</span><span>{item.keywords?.length ?? 0} keywords</span><span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" />{formatDate(item.createdAt)}</span></div></div></article>)}</div>
            <div className="border-t border-foreground/[0.07] px-4 py-3 text-center sm:px-5"><Link href="/dashboard/downloads" className="text-xs font-bold text-primary hover:underline">View all history & downloads</Link></div>
          </>
        )}
      </section>
    </div>
  );
}
