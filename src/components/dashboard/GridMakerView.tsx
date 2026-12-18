"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import { IconButton, SettingsSearch, SettingsSection, SliderRow, TabbedPanel, ToggleRow, type SettingsSearchItem, type TabbedPanelTab } from "@/components/ui/SettingsKit";
import { Eye, Grid, RotateCcw, SlidersHorizontal } from "@/components/ui/kit-icons";
import { itemId, payForDownload } from "@/lib/feature-credits";
import { DEFAULT_GRID, GRID_SYSTEMS, type GridId, type GridOptions, gridMarkup, gridThumb } from "@/lib/logo-grids";
import type { BrandLogo } from "./bentoLogo";
import StudioShell, { downloadHref } from "./StudioShell";

const COLORS = ["#2F6BFF", "#E5484D", "#12A594", "#F59E0B", "#8E4EC6", "#111111"];
type GridTab = "layout" | "customize" | "preview";

export default function GridMakerView({ logo, modeSwitch, logoSection }: {
  logo: BrandLogo | null;
  modeSwitch: ReactNode;
  logoSection: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<GridTab>("layout");
  const [id, setId] = useState<GridId>("square");
  const [opts, setOpts] = useState<GridOptions>(DEFAULT_GRID);
  const [showLogo, setShowLogo] = useState(true);
  const [logoScale, setLogoScale] = useState(60);
  const [dark, setDark] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const set = <K extends keyof GridOptions>(k: K, v: GridOptions[K]) => setOpts((p) => ({ ...p, [k]: v }));

  const svg = useMemo(() => {
    const S = opts.size;
    const bg = dark ? "#0F1115" : "#FFFFFF";
    const s = (S * logoScale) / 100;
    const logoEl = logo && showLogo
      ? `<image href="${logo.src.replace(/"/g, "&quot;")}" x="${(S - s) / 2}" y="${(S - s) / 2}" width="${s}" height="${s}" preserveAspectRatio="xMidYMid meet" opacity="0.92"/>`
      : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}"><rect width="${S}" height="${S}" fill="${bg}"/>${logoEl}${gridMarkup(id, opts)}</svg>`;
  }, [id, opts, logo, showLogo, logoScale, dark]);

  const exportAs = async (fmt: "svg" | "png") => {
    setIsExporting(true);
    try {
      if (!(await payForDownload("bento_generation", [itemId("grid-maker", svg)]))) return;
      const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      if (fmt === "svg") {
        downloadHref(dataUrl, `logo-grid-${id}.svg`);
      } else {
        const img = new Image();
        img.src = dataUrl;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 2400;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("no canvas");
        ctx.drawImage(img, 0, 0, 2400, 2400);
        downloadHref(canvas.toDataURL("image/png"), `logo-grid-${id}.png`);
      }
    } catch {
      alert("Export failed.");
    } finally {
      setIsExporting(false);
    }
  };

  const searchItems: SettingsSearchItem[] = useMemo(() => [
    { id: "gm-grid", label: "Grid system", tabId: "layout", tabLabel: "Layout" },
    { id: "gm-size", label: "Size (px)", tabId: "customize", tabLabel: "Customize" },
    { id: "gm-lines", label: "Lines & sub-lines", tabId: "customize", tabLabel: "Customize" },
    { id: "gm-angle", label: "Angle, stroke & opacity", tabId: "customize", tabLabel: "Customize" },
    { id: "gm-color", label: "Grid color", tabId: "customize", tabLabel: "Customize" },
    { id: "gm-logo", label: "Show logo & size", tabId: "preview", tabLabel: "Preview" },
    { id: "gm-dark", label: "Dark background", tabId: "preview", tabLabel: "Preview" },
  ], []);

  const tabs: TabbedPanelTab[] = [
    {
      id: "layout",
      label: "Layout",
      icon: <Grid className="h-4 w-4" />,
      content: (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-foreground">Grid systems</span>
            <IconButton label="Reset grid" onClick={() => setId("square")}>
              <RotateCcw className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {GRID_SYSTEMS.map((g) => (
              <button key={g.id} type="button" title={g.label} aria-label={g.label} onClick={() => setId(g.id)}
                className={`aspect-square rounded-[8px] border p-1.5 text-[var(--s-on-surface-variant)] transition-colors ${id === g.id ? "border-[var(--primary)] bg-[var(--s-surface-container)] text-[var(--primary)]" : "border-[var(--s-outline-variant)] hover:bg-[var(--s-surface-container)]"}`}
                dangerouslySetInnerHTML={{ __html: gridThumb(g.id) }} />
            ))}
          </div>
          <p className="studio-hud-label !whitespace-normal">{GRID_SYSTEMS.find((g) => g.id === id)?.label}</p>
        </div>
      ),
    },
    {
      id: "customize",
      label: "Customize",
      icon: <SlidersHorizontal className="h-4 w-4" />,
      content: (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-foreground">Customize grid</span>
            <IconButton label="Reset grid options" onClick={() => setOpts(DEFAULT_GRID)}>
              <RotateCcw className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          <SliderRow label="Size" value={opts.size} min={200} max={1200} step={10} unit="px" onChange={(v) => set("size", v)} />
          <SliderRow label="Lines" value={opts.lines} min={2} max={40} step={1} onChange={(v) => set("lines", v)} />
          <SegmentedToggle<string>
            options={[{ id: "0", label: "Off" }, { id: "2", label: "2x" }, { id: "3", label: "3x" }, { id: "4", label: "4x" }]}
            value={String(opts.sub)}
            onChange={(v) => set("sub", Number(v) as GridOptions["sub"])}
            size="md" className="w-full" ariaLabel="Sub-lines"
          />
          <div className="flex items-center gap-2">
            {COLORS.map((c) => (
              <button key={c} type="button" aria-label={c} onClick={() => set("color", c)}
                className={`h-6 w-6 rounded-full border-2 transition-transform ${opts.color === c ? "scale-110 border-primary" : "border-transparent"}`} style={{ backgroundColor: c }} />
            ))}
          </div>
          <SettingsSection title="Advanced" defaultOpen={false}>
            <SliderRow label="Angle" value={opts.angle} min={0} max={90} step={1} unit="°" onChange={(v) => set("angle", v)} />
            <SliderRow label="Stroke" value={opts.stroke} min={0.2} max={3} step={0.05} onChange={(v) => set("stroke", v)} />
            <SliderRow label="Opacity" value={Math.round(opts.opacity * 100)} min={10} max={100} step={1} unit="%" onChange={(v) => set("opacity", v / 100)} />
          </SettingsSection>
        </div>
      ),
    },
    {
      id: "preview",
      label: "Preview",
      icon: <Eye className="h-4 w-4" />,
      content: (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-foreground">Preview</span>
            <IconButton label="Reset preview" onClick={() => { setShowLogo(true); setLogoScale(60); setDark(false); }}>
              <RotateCcw className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          <ToggleRow label="Show logo" checked={showLogo} onChange={setShowLogo} />
          <SliderRow label="Logo size" value={logoScale} min={20} max={100} step={1} unit="%" onChange={setLogoScale} />
          <ToggleRow label="Dark background" checked={dark} onChange={setDark} />
        </div>
      ),
    },
  ];

  return (
    <StudioShell
      modeSwitch={modeSwitch}
      subtitle="16 standard logo grid systems"
      isExporting={isExporting}
      exportOptions={[{ label: "PNG", onClick: () => exportAs("png") }, { label: "SVG", onClick: () => exportAs("svg") }]}
      canvas={
        <div className="flex min-h-[360px] w-full items-center justify-center">
          <div className="overflow-hidden rounded-[12px] border border-[var(--s-outline-variant)] shadow-[0_24px_60px_rgba(0,0,0,0.12)] [&>svg]:block [&>svg]:h-auto [&>svg]:w-full" style={{ width: "min(560px, 100%)" }} dangerouslySetInnerHTML={{ __html: svg }} />
        </div>
      }
    >
      {logoSection}
      <TabbedPanel
        tabs={tabs}
        activeId={activeTab}
        onChange={(tabId) => setActiveTab(tabId as GridTab)}
        headerRight={<SettingsSearch items={searchItems} onNavigate={(item) => setActiveTab(item.tabId as GridTab)} />}
      />
    </StudioShell>
  );
}
