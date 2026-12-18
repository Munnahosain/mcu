"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import StudioWorkspace from "@/components/studio/StudioWorkspace";
import { EmptyLogoPrompt } from "./StudioShell";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import { itemId, payForDownload } from "@/lib/feature-credits";
import {
  type DetectOptions,
  type ParsedLogo,
  type RenderOptions,
  constructionView,
  detectConstruction,
  renderConstructionSvg,
  svgToDataUrl,
} from "@/lib/logo-construction/engine";
import type { ParseStatus } from "@/lib/logo-construction/useParsedLogo";
import { logoToDataUrl, type LogoParts } from "@/lib/logo-construction/parts";
import { DETAIL_PRESETS, DEFAULT_DETAIL, type DetailLevel } from "@/lib/logo-construction/presets";
import { IconButton, SettingsSearch, SettingsSection, SliderRow, TabbedPanel, ToggleRow, type SettingsSearchItem, type TabbedPanelTab } from "@/components/ui/SettingsKit";
import { Layers, LayoutGrid, Palette, RotateCcw, SlidersHorizontal } from "@/components/ui/kit-icons";

type LogoGridTab = "layers" | "layout" | "style" | "effects";

const ACCENTS = ["#2F6BFF", "#E5484D", "#12A594", "#F59E0B", "#8E4EC6", "#111111"];

const LAYER_LABELS: { key: keyof RenderOptions["layers"]; label: string }[] = [
  { key: "anchors", label: "Anchors" },
  { key: "handles", label: "Handles" },
  { key: "outlines", label: "Outlines" },
  { key: "gridlines", label: "Gridlines" },
  { key: "circles", label: "Construction circles" },
  { key: "diagonals", label: "Diagonals" },
  { key: "clearspace", label: "Clearspace" },
];

export default function LogoGridView({
  parsed,
  status,
  error,
  hasLogo,
  onUploadClick,
  detect,
  setDetect,
  render,
  setRender,
  modeSwitch,
  logoSection,
  fullParsed = null,
  parts = null,
  onTogglePart,
}: {
  fullParsed?: ParsedLogo | null;
  parts?: LogoParts | null;
  onTogglePart?: (id: number) => void;
  parsed: ParsedLogo | null;
  status: ParseStatus;
  error: string | null;
  hasLogo: boolean;
  onUploadClick: () => void;
  detect: DetectOptions;
  setDetect: (d: DetectOptions) => void;
  render: RenderOptions;
  setRender: Dispatch<SetStateAction<RenderOptions>>;
  modeSwitch: ReactNode;
  logoSection: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<LogoGridTab>("layers");
  const [detail, setDetail] = useState<DetailLevel>(DEFAULT_DETAIL);
  const [zoom, setZoom] = useState(1);
  const [editParts, setEditParts] = useState(false);
  const [hoverPart, setHoverPart] = useState<number | null>(null);
  const canEdit = !!(fullParsed && parts && onTogglePart && parts.components.length > 1);
  const fullSrc = useMemo(() => (fullParsed ? logoToDataUrl(fullParsed) : null), [fullParsed]);
  const [isExporting, setIsExporting] = useState(false);
  const workspaceRef = useRef<HTMLDivElement>(null);

  const construction = useMemo(() => (parsed ? detectConstruction(parsed, detect) : null), [parsed, detect]);
  const svg = useMemo(() => (parsed && construction ? renderConstructionSvg(parsed, construction, render) : null), [parsed, construction, render]);
  const view = useMemo(() => (parsed ? constructionView(parsed, render) : null), [parsed, render]);

  useEffect(() => {
    const el = workspaceRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setZoom((z) => Math.min(Math.max(z + (e.deltaY > 0 ? -0.1 : 0.1), 0.3), 4));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const setLayer = (key: keyof RenderOptions["layers"], value: boolean) =>
    setRender((current) => ({ ...current, layers: { ...current.layers, [key]: value } }));

  const exportAs = async (format: "svg" | "png") => {
    if (!svg || !view) return;
    setIsExporting(true);
    try {
      if (!(await payForDownload("bento_generation", [itemId("logo-grid", svg)]))) return;
      let href = "";
      if (format === "svg") {
        href = svgToDataUrl(`<?xml version="1.0" encoding="UTF-8"?>\n${svg}`);
      } else {
        const longest = 2400;
        const scale = longest / Math.max(view.w, view.h);
        const w = Math.round(view.w * scale), h = Math.round(view.h * scale);
        const img = new Image();
        img.src = svgToDataUrl(svg);
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas unavailable");
        ctx.drawImage(img, 0, 0, w, h);
        href = canvas.toDataURL("image/png");
      }
      const a = document.createElement("a");
      a.download = `logo-construction-${Date.now()}.${format}`;
      a.href = href;
      a.click();
    } catch {
      alert("Export failed.");
    } finally {
      setIsExporting(false);
    }
  };

  const fitWidth = view ? Math.min(720, (520 * view.w) / view.h) : 0;

  return (
    <StudioWorkspace
      badge={<span className="studio-chip">logo-construction</span>}
      exportOptions={(["png", "svg"] as const).map((fmt) => ({ label: `Download as ${fmt.toUpperCase()}`, onClick: () => exportAs(fmt) }))}
      exportDisabled={!svg}
      isExporting={isExporting}
      canvasRef={workspaceRef}
      hudLeft={
        <>
          <span className="studio-hud-label">Construction</span>
          <span className="studio-chip tabular-nums text-[var(--s-on-surface)]">
            {construction ? `${construction.anchors.length} anchors · ${construction.circles.length} circles · ${construction.vLines.length + construction.hLines.length} gridlines` : "Construction grid"}
          </span>
          <span className="studio-mono text-[12px] tabular-nums text-[var(--primary)]">{editParts ? "Click a part to switch Mark / Text" : `${Math.round(zoom * 100)}%`}</span>
        </>
      }
      inspectorChip="Logo Grid"
      centerActions={
        canEdit ? (
          <button type="button" className={editParts ? "studio-btn-primary !h-8 !px-3 !py-1" : "studio-hbtn"} onClick={() => setEditParts((v) => !v)}>
            {editParts ? "Done" : "Edit parts"}
          </button>
        ) : undefined
      }
      canvas={
        <div className="flex min-h-[360px] w-full items-center justify-center">
          {editParts && canEdit && fullParsed && parts && fullSrc ? (
            (() => {
              const b = fullParsed.bbox;
              const pad = Math.max(b.w, b.h) * 0.08;
              const vb = { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
              const u = Math.max(vb.w, vb.h) / 600;
              return (
                <div className="dashboard-liquid-card overflow-hidden rounded-[12px] border border-primary/20 bg-white shadow-[0_40px_100px_rgba(0,0,0,0.08)]" style={{ width: Math.min(760, (520 * vb.w) / vb.h) }}>
                  <svg viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} className="block h-auto w-full">
                    <image href={fullSrc} x={b.x} y={b.y} width={b.w} height={b.h} preserveAspectRatio="none" />
                    {parts.components.map((c) => {
                      const isMark = c.role === "mark";
                      const hot = hoverPart === c.id;
                      const m = u * 6;
                      return (
                        <g key={c.id} style={{ cursor: "pointer" }} onClick={() => onTogglePart?.(c.id)} onMouseEnter={() => setHoverPart(c.id)} onMouseLeave={() => setHoverPart(null)}>
                          {!isMark && <rect x={c.box.x - m} y={c.box.y - m} width={c.box.w + m * 2} height={c.box.h + m * 2} fill="#ffffff" opacity={0.55} />}
                          <rect x={c.box.x - m} y={c.box.y - m} width={c.box.w + m * 2} height={c.box.h + m * 2} rx={u * 4}
                            fill={hot ? (isMark ? "rgba(47,107,255,0.10)" : "rgba(107,112,128,0.12)") : "transparent"}
                            stroke={isMark ? "#2F6BFF" : "#8A90A0"} strokeWidth={u * 1.6} strokeDasharray={isMark ? undefined : `${u * 6} ${u * 4}`} />
                          <rect x={c.box.x - m} y={c.box.y - m - u * 20} width={u * (isMark ? 38 : 34)} height={u * 20} rx={u * 4} fill={isMark ? "#2F6BFF" : "#8A90A0"} />
                          <text x={c.box.x - m + u * 6} y={c.box.y - m - u * 6} fontSize={u * 12} fontFamily="Inter, sans-serif" fontWeight={600} fill="#fff">{isMark ? "Mark" : "Text"}</text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              );
            })()
          ) : svg && view ? (
            <div style={{ transform: `scale(${zoom})`, transformOrigin: "center", transition: "transform 0.2s cubic-bezier(0.19, 1, 0.22, 1)" }}>
              <div
                className="dashboard-liquid-card border border-primary/20 shadow-[0_40px_100px_rgba(0,0,0,0.08)] rounded-[12px] overflow-hidden [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
                style={{ width: fitWidth, background: render.background === "transparent" ? "repeating-conic-gradient(rgba(128,128,128,0.15) 0% 25%, transparent 0% 50%) 0 0 / 16px 16px" : undefined }}
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            </div>
          ) : (
            <div className="max-w-sm text-center">
              {status === "tracing" ? (
                <p className="text-[13px] text-[var(--s-on-surface-variant)]">Tracing your logo into vectors…</p>
              ) : status === "error" ? (
                <p className="text-[13px] text-red-500">{error}</p>
              ) : !hasLogo ? (
                <EmptyLogoPrompt onUploadClick={onUploadClick} note="SVG works best. PNG/JPG is traced automatically." />
              ) : null}
            </div>
          )}
        </div>
      }
      inspector={
        <div className="mono-icons">
          <div className="space-y-3 p-4">
            <span className="studio-section-title block">Studio Mode</span>
            {modeSwitch}
          </div>
          {logoSection}
          <TabbedPanel
            activeId={activeTab}
            onChange={(id) => setActiveTab(id as LogoGridTab)}
            headerRight={
              <SettingsSearch
                items={[
                  { id: "lg-detail", label: "Construction detail", tabId: "layers", tabLabel: "Layers" },
                  { id: "lg-layers", label: "Guide layers", tabId: "layers", tabLabel: "Layers" },
                  { id: "lg-clearspace", label: "Clearspace basis & size", tabId: "layout", tabLabel: "Layout" },
                  { id: "lg-display", label: "Logo display & color", tabId: "style", tabLabel: "Style" },
                  { id: "lg-style", label: "Render style & stroke", tabId: "style", tabLabel: "Style" },
                  { id: "lg-detect", label: "Circle & grid detection", tabId: "effects", tabLabel: "Effects" },
                ] satisfies SettingsSearchItem[]}
                onNavigate={(item) => setActiveTab(item.tabId as LogoGridTab)}
              />
            }
            tabs={[
              {
                id: "layers",
                label: "Layers",
                icon: <Layers className="h-4 w-4" />,
                content: (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-foreground">Detail & Layers</span>
                      <IconButton
                        label="Reset layers"
                        onClick={() => {
                          setDetail(DEFAULT_DETAIL);
                          setDetect(DETAIL_PRESETS[DEFAULT_DETAIL].detect);
                          setRender((current) => ({ ...current, ...DETAIL_PRESETS[DEFAULT_DETAIL].render }));
                        }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </IconButton>
                    </div>
                    <SegmentedToggle<DetailLevel>
                      options={(Object.keys(DETAIL_PRESETS) as DetailLevel[]).map((id) => ({ id, label: DETAIL_PRESETS[id].label }))}
                      value={detail}
                      onChange={(id) => {
                        setDetail(id);
                        setDetect(DETAIL_PRESETS[id].detect);
                        setRender((current) => ({ ...current, ...DETAIL_PRESETS[id].render }));
                      }}
                      size="md"
                      className="w-full"
                      ariaLabel="Construction detail"
                    />
                    <div className="space-y-1">
                      {LAYER_LABELS.map(({ key, label }) => {
                        const isDisabled = render.style === "pencil" && (key === "anchors" || key === "handles");
                        return (
                          <div key={key} className={isDisabled ? "pointer-events-none opacity-40" : undefined}>
                            <ToggleRow
                              label={label}
                              checked={render.layers[key]}
                              onChange={(v) => setLayer(key, v)}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ),
              },
              {
                id: "layout",
                label: "Layout",
                icon: <LayoutGrid className="h-4 w-4" />,
                content: (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-foreground">Clearspace</span>
                      <IconButton
                        label="Reset clearspace"
                        onClick={() => setRender((current) => ({ ...current, clearspaceBasis: "height", clearspaceRatio: 0.25 }))}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </IconButton>
                    </div>
                    <SegmentedToggle<RenderOptions["clearspaceBasis"]>
                      options={[{ id: "height", label: "x = height" }, { id: "width", label: "x = width" }]}
                      value={render.clearspaceBasis}
                      onChange={(v) => setRender({ ...render, clearspaceBasis: v, layers: { ...render.layers, clearspace: true } })}
                      size="md"
                      className="w-full"
                      ariaLabel="Clearspace basis"
                    />
                    <SliderRow
                      label="Size"
                      value={Math.round(render.clearspaceRatio * 100)}
                      min={5}
                      max={50}
                      step={1}
                      unit="%"
                      onChange={(v) => setRender({ ...render, clearspaceRatio: v / 100, layers: { ...render.layers, clearspace: true } })}
                    />
                  </div>
                ),
              },
              {
                id: "style",
                label: "Style",
                icon: <Palette className="h-4 w-4" />,
                content: (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-foreground">Display & Style</span>
                      <IconButton
                        label="Reset style"
                        onClick={() => setRender((current) => ({ ...current, logoDisplay: "filled", logoColor: "original", style: "clean", background: "light", strokeWidth: 1 }))}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </IconButton>
                    </div>
                    <SegmentedToggle<RenderOptions["logoDisplay"]>
                      options={[{ id: "filled", label: "Filled" }, { id: "faded", label: "Faded" }, { id: "outline", label: "Outline" }, { id: "hidden", label: "Hidden" }]}
                      value={render.logoDisplay}
                      onChange={(v) => setRender({ ...render, logoDisplay: v })}
                      columns={2}
                      size="md"
                      className="w-full"
                      ariaLabel="Logo display"
                    />
                    <SegmentedToggle<RenderOptions["logoColor"]>
                      options={[{ id: "original", label: "Original colors" }, { id: "mono", label: "Mono" }]}
                      value={render.logoColor}
                      onChange={(v) => setRender({ ...render, logoColor: v })}
                      size="md"
                      className="w-full"
                      ariaLabel="Logo color"
                    />
                    <SegmentedToggle<RenderOptions["style"]>
                      options={[{ id: "clean", label: "Clean" }, { id: "pencil", label: "Pencil sketch" }]}
                      value={render.style}
                      onChange={(v) => setRender({ ...render, style: v })}
                      size="md"
                      className="w-full"
                      ariaLabel="Style"
                    />
                    <SegmentedToggle<RenderOptions["background"]>
                      options={[{ id: "light", label: "Light" }, { id: "dark", label: "Dark" }, { id: "transparent", label: "None" }]}
                      value={render.background}
                      onChange={(v) => setRender({ ...render, background: v })}
                      size="md"
                      className="w-full"
                      ariaLabel="Background"
                    />
                    {render.style === "clean" && (
                      <div className="flex items-center gap-3">
                        <span className="text-[11px] font-medium text-[var(--s-on-surface-variant)] w-14 shrink-0">Color</span>
                        <div className="flex flex-1 items-center gap-1.5">
                          {ACCENTS.map((c) => (
                            <button key={c} type="button" aria-label={c} onClick={() => setRender({ ...render, accent: c })}
                              className={`h-6 w-6 rounded-full border-2 transition-transform ${render.accent === c ? "border-primary scale-110" : "border-transparent"}`}
                              style={{ backgroundColor: c }} />
                          ))}
                        </div>
                      </div>
                    )}
                    <SliderRow label="Stroke" value={render.strokeWidth} min={0.5} max={3} step={0.1} onChange={(v) => setRender({ ...render, strokeWidth: v })} />
                  </div>
                ),
              },
              {
                id: "effects",
                label: "Detection",
                icon: <SlidersHorizontal className="h-4 w-4" />,
                content: (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-foreground">Detection</span>
                      <IconButton label="Reset detection" onClick={() => setDetect(DETAIL_PRESETS[detail].detect)}>
                        <RotateCcw className="h-3.5 w-3.5" />
                      </IconButton>
                    </div>
                    <SliderRow label="Circle fit" value={detect.circleTolerance} min={0} max={100} step={1} onChange={(v) => setDetect({ ...detect, circleTolerance: v })} />
                    <SliderRow label="Max circles" value={detect.maxCircles} min={0} max={40} step={1} onChange={(v) => setDetect({ ...detect, maxCircles: v })} />
                    <SliderRow label="Grid filter" value={detect.gridSensitivity} min={1} max={4} step={1} onChange={(v) => setDetect({ ...detect, gridSensitivity: v })} />
                  </div>
                ),
              },
            ] satisfies TabbedPanelTab[]}
          />
        </div>
      }
    />
  );
}
