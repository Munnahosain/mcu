"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Download, ChevronDown } from "@/components/ui/icon-compat";
import { motion, AnimatePresence } from "framer-motion";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import { consumeFeatureCredit } from "@/lib/feature-credits";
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
import { CollapsibleSection, CompactSidebarSlider, SidebarSwitch } from "./StudioControls";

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
}: {
  parsed: ParsedLogo | null;
  status: ParseStatus;
  error: string | null;
  hasLogo: boolean;
  onUploadClick: () => void;
  detect: DetectOptions;
  setDetect: (d: DetectOptions) => void;
  render: RenderOptions;
  setRender: (r: RenderOptions) => void;
  modeSwitch: ReactNode;
  logoSection: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const toggle = (name: string) => setCollapsed((p) => ({ ...p, [name]: !p[name] }));
  const [zoom, setZoom] = useState(1);
  const [showExportMenu, setShowExportMenu] = useState(false);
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
    setRender({ ...render, layers: { ...render.layers, [key]: value } });

  const exportAs = async (format: "svg" | "png") => {
    if (!svg || !view) return;
    setShowExportMenu(false);
    setIsExporting(true);
    try {
      await consumeFeatureCredit("bento_generation");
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
    <>
      <div className="bento-actions flex w-full shrink-0 items-center justify-end gap-2 px-4 py-3 sm:px-8 lg:absolute lg:right-0 lg:top-0 lg:z-50 lg:w-[360px] lg:px-6">
        <div className="relative">
          <div className="dashboard-liquid-ghost flex items-center gap-0 text-primary rounded-[10px] overflow-hidden shadow-sm shadow-primary/5">
            <button disabled={!svg} onClick={() => setShowExportMenu(!showExportMenu)} className="px-3 sm:px-3.5 py-1.5 text-[11px] font-bold flex items-center gap-1.5 hover:bg-primary/5 transition-colors disabled:opacity-40"><Download className="w-3.5 h-3.5" /> {isExporting ? "Exporting..." : "Export"}</button>
            <div className="w-[1px] h-6 bg-primary/20 my-auto" />
            <button disabled={!svg} onClick={() => setShowExportMenu(!showExportMenu)} className="px-2 py-1.5 hover:bg-primary/5 transition-colors disabled:opacity-40"><ChevronDown className="w-3.5 h-3.5" /></button>
          </div>
          <AnimatePresence>
            {showExportMenu && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="absolute top-full mt-2 right-0 z-[100] w-48 bg-background p-2" style={{ backgroundColor: "var(--background)", backgroundImage: "none" }}>
                {(["png", "svg"] as const).map((fmt) => (
                  <button key={fmt} onClick={() => exportAs(fmt)} className="bento-export-option w-full text-left px-4 py-3 text-[11px] font-black uppercase tracking-widest text-primary/80 hover:bg-primary/5 rounded-xl transition-all">Download as {fmt.toUpperCase()}</button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="bento-workspace-row flex flex-1 min-h-0 lg:flex-row flex-col overflow-hidden overscroll-none">
        <div ref={workspaceRef} className="relative flex min-h-[360px] min-w-0 flex-1 items-center justify-center overflow-auto overscroll-none bg-background p-6 lg:flex-[0_0_calc(100%_-_360px)]">
          {svg && view ? (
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
                <p className="text-[13px] text-primary/60">Tracing your logo into vectors…</p>
              ) : status === "error" ? (
                <p className="text-[13px] text-red-500">{error}</p>
              ) : !hasLogo ? (
                <button onClick={onUploadClick} className="w-full rounded-[12px] border border-dashed border-primary/30 px-8 py-10 hover:bg-primary/5 transition-colors">
                  <span className="block text-[14px] font-semibold text-primary">Upload a logo</span>
                  <span className="mt-1 block text-[12px] text-primary/50">SVG works best. PNG/JPG is traced automatically.</span>
                </button>
              ) : null}
            </div>
          )}
        </div>

        <aside className="bento-settings-panel bento-settings-solid dashboard-liquid-panel w-full shrink-0 min-h-0 max-h-[45vh] flex flex-col overflow-hidden rounded-none border-t border-primary/20 bg-background overscroll-none lg:h-full lg:max-h-none lg:w-[360px] lg:border-l lg:border-t-0" style={{ background: "var(--background)", backgroundImage: "none", backdropFilter: "none" }}>
          <div onWheel={(e) => e.stopPropagation()} className="bento-settings-scroll flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-scroll overscroll-contain custom-scrollbar">
            <div className="px-6 py-8 space-y-4">
              <div className="flex items-center justify-between gap-3 pr-24 lg:pr-28">
                <h2 className="text-[20px] font-bold text-primary">Settings</h2>
              </div>
              {modeSwitch}
              <p className="text-[13px] text-primary/60">
                {construction
                  ? `${construction.anchors.length} anchors · ${construction.circles.length} circles · ${construction.vLines.length + construction.hLines.length} gridlines`
                  : "Construction grid from your logo's geometry"}
              </p>
            </div>

            <div className="flex-1 pb-12">
              {logoSection}

              <CollapsibleSection title="Layers" isCollapsed={!!collapsed["Layers"]} onToggle={() => toggle("Layers")}>
                <div className="space-y-1">
                  {LAYER_LABELS.map(({ key, label }) => (
                    <SidebarSwitch
                      key={key}
                      label={label}
                      checked={render.layers[key]}
                      disabled={render.style === "pencil" && (key === "anchors" || key === "handles")}
                      onChange={(v) => setLayer(key, v)}
                    />
                  ))}
                </div>
              </CollapsibleSection>

              <CollapsibleSection title="Logo display" isCollapsed={!!collapsed["Logo display"]} onToggle={() => toggle("Logo display")}>
                <div className="space-y-4">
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
                </div>
              </CollapsibleSection>

              <CollapsibleSection title="Detection" isCollapsed={!!collapsed["Detection"]} onToggle={() => toggle("Detection")}>
                <div className="space-y-6">
                  <CompactSidebarSlider label="Circle fit" value={detect.circleTolerance} min={0} max={100} step={1} onChange={(v) => setDetect({ ...detect, circleTolerance: v })} tooltip="Low finds only true arcs; high fits circles to softer curves." />
                  <CompactSidebarSlider label="Max circles" value={detect.maxCircles} min={0} max={40} step={1} onChange={(v) => setDetect({ ...detect, maxCircles: v })} />
                  <CompactSidebarSlider label="Grid filter" value={detect.gridSensitivity} min={1} max={4} step={1} onChange={(v) => setDetect({ ...detect, gridSensitivity: v })} tooltip="Higher keeps only lines shared by several edges." />
                </div>
              </CollapsibleSection>

              <CollapsibleSection title="Clearspace" isCollapsed={!!collapsed["Clearspace"]} onToggle={() => toggle("Clearspace")}>
                <div className="space-y-6">
                  <SegmentedToggle<RenderOptions["clearspaceBasis"]>
                    options={[{ id: "height", label: "x = height" }, { id: "width", label: "x = width" }]}
                    value={render.clearspaceBasis}
                    onChange={(v) => setRender({ ...render, clearspaceBasis: v, layers: { ...render.layers, clearspace: true } })}
                    size="md"
                    className="w-full"
                    ariaLabel="Clearspace basis"
                  />
                  <CompactSidebarSlider label="Size" value={Math.round(render.clearspaceRatio * 100)} min={5} max={50} step={1} onChange={(v) => setRender({ ...render, clearspaceRatio: v / 100, layers: { ...render.layers, clearspace: true } })} tooltip={`x = ${Math.round(render.clearspaceRatio * 100)}% of the logo ${render.clearspaceBasis}`} />
                </div>
              </CollapsibleSection>

              <CollapsibleSection title="Style" isCollapsed={!!collapsed["Style"]} onToggle={() => toggle("Style")}>
                <div className="space-y-6">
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
                    <div className="flex items-center gap-4">
                      <span className="text-[13px] font-medium text-primary/60 w-20 shrink-0">Color</span>
                      <div className="flex flex-1 items-center gap-2">
                        {ACCENTS.map((c) => (
                          <button key={c} aria-label={c} onClick={() => setRender({ ...render, accent: c })}
                            className={`h-6 w-6 rounded-full border-2 transition-transform ${render.accent === c ? "border-primary scale-110" : "border-transparent"}`}
                            style={{ backgroundColor: c }} />
                        ))}
                      </div>
                    </div>
                  )}
                  <CompactSidebarSlider label="Stroke" value={render.strokeWidth} min={0.5} max={3} step={0.1} onChange={(v) => setRender({ ...render, strokeWidth: v })} />
                </div>
              </CollapsibleSection>
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}
