"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ensureAccessToken, getAuthUser, getDownloadsKey } from "@/lib/auth";
import Icon, { IconName, IconPalette } from "@/components/ui/Icon";
import { StudioHud, StudioTopbarActions, StudioTopbarBadge, StudioTopbarCenter } from "@/components/studio/StudioSlots";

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
  recentTotal: number;
  csvExports: number;
  historyUnavailable: boolean;
};

const studios = [
  { label: "Metadata Studio", detail: "Stock metadata", href: "/dashboard/generator", icon: "sparkles", palette: "purple" },
  { label: "Prompt Extractor", detail: "Image to prompt", href: "/dashboard/prompts", icon: "wand-sparkles", palette: "yellow" },
  { label: "BG Remover", detail: "Clean cutouts", href: "/dashboard/bg-remover", icon: "eraser", palette: "red" },
  { label: "3D Icon Studio", detail: "3D SVG icons", href: "/dashboard/3d-icon-studio", icon: "box", palette: "orange" },
  { label: "SVG Motion", detail: "Animate vectors", href: "/dashboard/svg-motion", icon: "film", palette: "pink" },
  { label: "Shader Studio", detail: "GPU video effects", href: "/dashboard/shader-studio", icon: "layers3", palette: "purple" },
  { label: "Background Generator", detail: "WebGL2 shaders & FX", href: "/dashboard/background-generator", icon: "blend", palette: "teal" },
  { label: "Bento & Grid", detail: "Compose layouts", href: "/dashboard/bento", icon: "layers3", palette: "blue" },
  { label: "Grid Generator", detail: "Build visual grids", href: "/dashboard/grid-generator", icon: "grid3-x3", palette: "teal" },
  { label: "Data Studio", detail: "Trading charts & maps", href: "/dashboard/map-studio", icon: "map-pin", palette: "green" },
  { label: "Color Palette", detail: "Extract color sets", href: "/dashboard/palette", icon: "palette", palette: "purple" },
  { label: "Kinetic FX", detail: "Animated media effects", href: "/dashboard/kinetic-fx", icon: "sparkles", palette: "blue" },
  { label: "KnitCraft Studio", detail: "Seamless knit patterns", href: "/dashboard/knit-studio", icon: "grid", palette: "teal" },
  { label: "Typebox", detail: "Kinetic typography", href: "/dashboard/typebox", icon: "type", palette: "pink" },
  { label: "Raster Lab", detail: "ASCII image art", href: "/dashboard/ascii", icon: "binary", palette: "yellow" },
  { label: "Aura Forge", detail: "Abstract backgrounds", href: "/dashboard/aura-forge", icon: "palette", palette: "purple" },
  { label: "Event Planner", detail: "Plan seasonal assets", href: "/dashboard/events", icon: "calendar-days", palette: "blue" },
  { label: "Analytics", detail: "Review activity", href: "/dashboard/analytics", icon: "activity", palette: "teal" },
  { label: "Icon Splitter", detail: "Separate SVG icons", href: "/dashboard/splitter", icon: "scissors", palette: "orange" },
  { label: "Downloads", detail: "Recent exports", href: "/dashboard/downloads", icon: "download", palette: "red" },
] as const;

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

export default function DashboardOverview() {
  const [data, setData] = useState<DashboardData>({ credits: null, recentWork: [], recentTotal: 0, csvExports: 0, historyUnavailable: false });
  const [loading, setLoading] = useState(true);
  const [showAllStudios, setShowAllStudios] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const token = await ensureAccessToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
      const [creditsResult, historyResult] = await Promise.allSettled([
        fetch("/api/account/credits", { credentials: "include", headers }),
        fetch("/api/history/list?limit=8", { credentials: "include", headers }),
      ]);
      let credits: number | null = null;
      let recentWork: WorkRecord[] = [];
      let recentTotal = 0;
      let historyUnavailable = true;
      if (creditsResult.status === "fulfilled" && creditsResult.value.ok) {
        const payload = await creditsResult.value.json().catch(() => null) as { credits?: { remaining?: number; total?: number }; plan?: string } | null;
        if (typeof payload?.credits?.remaining === "number") credits = payload.credits.remaining;
      }
      if (historyResult.status === "fulfilled" && historyResult.value.ok) {
        const payload = await historyResult.value.json().catch(() => null) as { history?: WorkRecord[]; total?: number } | null;
        if (Array.isArray(payload?.history)) {
          recentWork = payload.history;
          recentTotal = payload.total ?? payload.history.length;
          historyUnavailable = false;
        }
      }
      let csvExports = 0;
      try {
        const raw = localStorage.getItem(getDownloadsKey(getAuthUser()?.email));
        const saved = raw ? JSON.parse(raw) as unknown : [];
        if (Array.isArray(saved)) {
          csvExports = saved.length;
        }
      } catch {
        csvExports = 0;
      }
      if (!cancelled) {
        setData({ credits, recentWork, recentTotal, csvExports, historyUnavailable });
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const recent = useMemo(() => data.recentWork.slice(0, 8), [data.recentWork]);
  const creditText = loading ? "…" : data.credits === null ? "—" : data.credits.toLocaleString();
  const summary = [
    { label: "Recent metadata", value: loading ? "…" : data.historyUnavailable ? "—" : data.recentTotal.toLocaleString(), icon: "file-text", palette: "green" },
    { label: "CSV exports", value: loading ? "…" : data.csvExports.toLocaleString(), icon: "download", palette: "blue" },
    { label: "Available studios", value: studios.length.toString(), icon: "layers3", palette: "purple" },
    { label: "Credit balance", value: creditText, icon: "coins", palette: "yellow", accent: true },
  ] as const;

  return (
    <div className="flex min-h-[calc(100dvh-var(--studio-chrome-top))] w-full flex-col bg-[var(--s-surface-lowest)]">
      <StudioTopbarBadge>
        <span className="studio-chip">Workspace</span>
      </StudioTopbarBadge>
      <StudioTopbarCenter>
        <button type="button" className="studio-hbtn" data-active="true" onClick={() => scrollToSection("studios")}>All Studios</button>
        <button type="button" className="studio-hbtn" onClick={() => scrollToSection("recent-work")}>Recent Work</button>
        <Link href="/dashboard/downloads" className="studio-hbtn">Exports</Link>
      </StudioTopbarCenter>
      <StudioTopbarActions>
        <Link href="/dashboard/generator" className="studio-btn-primary">New Batch</Link>
      </StudioTopbarActions>

      <StudioHud
        left={
          <>
            <span className="studio-hud-label">Workspace Overview</span>
            <span className="studio-chip tabular-nums text-[var(--s-on-surface)]">{studios.length} Studios Active</span>
          </>
        }
        right={<span className="studio-chip tabular-nums">{studios.length} tools</span>}
        showInspectorToggle={false}
      />

      <div className="flex-1 space-y-5 p-5">
        <section aria-label="Workspace summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {summary.map((cell) => (
            <article key={cell.label} className="studio-panel flex items-center gap-3 p-3.5" style={{ borderRadius: 12 }}>
              <span className="studio-iconbox !h-11 !w-11"><Icon name={cell.icon} palette={cell.palette} className="h-6 w-6" /></span>
              <div className="min-w-0">
                <p className="studio-hud-label truncate">{cell.label}</p>
                <p className={`studio-metric ${"accent" in cell ? "text-[var(--primary)]" : "text-[var(--s-on-surface)]"}`}>{cell.value}</p>
              </div>
            </article>
          ))}
        </section>

        <section id="studios" className="space-y-3 scroll-mt-4" aria-label="Studios">
          <div className="flex items-center justify-between gap-3">
            <h2 className="studio-title">Studios</h2>
            <button type="button" className="studio-hud-label !text-[var(--primary)] hover:underline" aria-expanded={showAllStudios} aria-controls="studio-list" onClick={() => setShowAllStudios((value) => !value)}>{showAllStudios ? "Show fewer ↑" : `View all ${studios.length} →`}</button>
          </div>
          <div id="studio-list" className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
            {studios.slice(0, showAllStudios ? studios.length : 8).map(({ label, detail, href, icon, palette }, index) => (
              <Link key={href} href={href} className="studio-panel flex items-center gap-2.5 p-3 transition-colors hover:border-[color-mix(in_srgb,var(--primary)_50%,transparent)] hover:bg-[var(--s-surface-container)]">
                <span className="studio-iconbox"><Icon name={icon as IconName} palette={palette as IconPalette} className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-semibold leading-4 tracking-[0.2px] text-[var(--s-on-surface)]">{label}</p>
                  <p className="studio-hud-label truncate">{detail}</p>
                </div>
                <span className="studio-mono text-[12px] tabular-nums text-[var(--s-on-surface-variant)]">{String(index + 1).padStart(2, "0")}</span>
              </Link>
            ))}
          </div>
        </section>

        <section id="recent-work" className="studio-panel scroll-mt-4 overflow-hidden" aria-label="Recent work">
          <div className="flex items-center justify-between gap-4 border-b border-[var(--s-outline-variant)] px-4 py-3">
            <h2 className="studio-title">Recent work</h2>
            <Link href="/dashboard/downloads" className="studio-hud-label !text-[var(--primary)] hover:underline">View all history →</Link>
          </div>
          {loading ? (
            <p className="px-4 py-8 text-center text-[13px] text-[var(--s-on-surface-variant)]">Loading your recent work…</p>
          ) : data.historyUnavailable ? (
            <p className="px-4 py-8 text-center text-[13px] text-[var(--s-on-surface-variant)]">Recent work unavailable. <Link href="/dashboard/downloads" className="text-[var(--primary)] hover:underline">Open history</Link></p>
          ) : recent.length === 0 ? (
            <p className="px-4 py-8 text-center text-[13px] text-[var(--s-on-surface-variant)]">No recent work yet. Generated metadata will show up here.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead className="border-b border-[var(--s-outline-variant)] bg-[color-mix(in_srgb,var(--s-surface-container)_60%,transparent)]">
                  <tr className="studio-hud-label uppercase">
                    <th className="px-4 py-2.5 font-medium">Project</th>
                    <th className="px-4 py-2.5 font-medium">Category</th>
                    <th className="px-4 py-2.5 font-medium">Keywords</th>
                    <th className="px-4 py-2.5 font-medium">Saved</th>
                    <th className="px-4 py-2.5 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--s-outline-variant)]">
                  {recent.map((item) => (
                    <tr key={item._id} className="hover:bg-[color-mix(in_srgb,var(--s-surface-container)_50%,transparent)]">
                      <td className="max-w-[320px] px-4 py-3">
                        <p className="truncate text-[12px] font-semibold leading-4 tracking-[0.2px] text-[var(--s-on-surface)]">{item.title || "Untitled"}</p>
                        <p className="studio-mono truncate text-[12px] text-[var(--s-on-surface-variant)]">{item.filename}</p>
                      </td>
                      <td className="px-4 py-3 text-[13px] text-[var(--s-on-surface-variant)]">{item.category || "—"}</td>
                      <td className="studio-mono px-4 py-3 text-[12px] tabular-nums text-[var(--s-on-surface)]">{item.keywords?.length ?? 0}</td>
                      <td className="studio-mono px-4 py-3 text-[12px] tabular-nums text-[var(--s-on-surface-variant)]">{formatDate(item.createdAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <span className="inline-flex items-center rounded-full border border-[color-mix(in_srgb,var(--primary)_30%,transparent)] bg-[color-mix(in_srgb,var(--primary)_15%,transparent)] px-2.5 py-0.5 text-[12px] font-medium tracking-[0.3px] text-[var(--primary)]">Saved</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

    </div>
  );
}
