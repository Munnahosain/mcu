"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import { IconButton, SettingsSearch, SliderRow, TabbedPanel, ToggleRow, type SettingsSearchItem, type TabbedPanelTab } from "@/components/ui/SettingsKit";
import { Download, Palette, RotateCcw, Sparkles } from "@/components/ui/kit-icons";
import { itemId, payForDownload } from "@/lib/feature-credits";
import { DEFAULT_INFLATE, inflateLogo, type InflateOptions, type InflateStyle } from "@/lib/logo-inflate";
import type { BrandLogo, BrandTheme } from "./bentoLogo";
import StudioShell, { EmptyLogoPrompt, downloadHref } from "./StudioShell";

type View = InflateStyle | "both";
type Bg = "transparent" | "white" | "dark" | "brand";
type InflateTab = "effects" | "color" | "output";

const PREVIEW = 560;

function Preview({ img, opts, label }: { img: HTMLImageElement; opts: InflateOptions; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (!ref.current) return;
      const c = inflateLogo(img, { ...opts, size: PREVIEW });
      c.style.width = "100%";
      c.style.height = "auto";
      c.style.display = "block";
      ref.current.replaceChildren(c);
    });
    return () => cancelAnimationFrame(id);
  }, [img, opts]);
  return (
    <div className="min-w-0 flex-1">
      <div ref={ref} className="overflow-hidden rounded-[12px] border border-[var(--s-outline-variant)]"
        style={{ background: opts.background ?? "repeating-conic-gradient(rgba(128,128,128,0.15) 0% 25%, transparent 0% 50%) 0 0 / 16px 16px" }} />
      <p className="studio-hud-label mt-2 text-center">{label}</p>
    </div>
  );
}

export default function InflateView({ logo, theme, onUploadClick, modeSwitch, logoSection }: {
  logo: BrandLogo | null;
  theme: BrandTheme | null;
  onUploadClick: () => void;
  modeSwitch: ReactNode;
  logoSection: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<InflateTab>("effects");
  const [view, setView] = useState<View>("both");
  const [depth, setDepth] = useState(DEFAULT_INFLATE.depth);
  const [light, setLight] = useState(DEFAULT_INFLATE.light);
  const [shine, setShine] = useState(DEFAULT_INFLATE.shine);
  const [shadow, setShadow] = useState(true);
  const [tint, setTint] = useState<string | null>(null);
  const [bg, setBg] = useState<Bg>("white");
  const [size, setSize] = useState(2048);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (!logo) { setImg(null); return; }
    let live = true;
    const i = new Image();
    i.onload = () => { if (live) setImg(i); };
    i.src = logo.src;
    return () => { live = false; };
  }, [logo]);

  const bgColor = bg === "transparent" ? null : bg === "white" ? "#FFFFFF" : bg === "dark" ? "#14161B" : theme?.light ?? "#F4F4F4";
  const base: InflateOptions = { ...DEFAULT_INFLATE, depth, light, shine, shadow, tint, background: bgColor };

  const exportPng = async (style: InflateStyle | "both") => {
    if (!img) return;
    setIsExporting(true);
    try {
      if (!(await payForDownload("bento_generation", [itemId("inflate", logo?.src, base)]))) return;
      const styles: InflateStyle[] = style === "both" ? ["glossy", "matte"] : [style];
      const cs = styles.map((s) => inflateLogo(img, { ...base, style: s, size }));
      let out = cs[0];
      if (cs.length === 2) {
        out = document.createElement("canvas");
        out.width = size * 2;
        out.height = size;
        const ctx = out.getContext("2d");
        if (!ctx) throw new Error("no canvas");
        ctx.drawImage(cs[0], 0, 0);
        ctx.drawImage(cs[1], size, 0);
      }
      downloadHref(out.toDataURL("image/png"), `logo-3d-${style}.png`);
    } catch {
      alert("Export failed.");
    } finally {
      setIsExporting(false);
    }
  };

  const colors = [...new Set([...(logo?.colors ?? []), theme?.primary ?? "", "#FFFFFF", "#111111"].filter(Boolean))].slice(0, 6);

  const searchItems: SettingsSearchItem[] = useMemo(() => [
    { id: "inf-finish", label: "Finish (Glossy / Matte)", tabId: "effects", tabLabel: "Effects" },
    { id: "inf-puff", label: "Puffiness", tabId: "effects", tabLabel: "Effects" },
    { id: "inf-light", label: "Light angle", tabId: "effects", tabLabel: "Effects" },
    { id: "inf-shine", label: "Shine", tabId: "effects", tabLabel: "Effects" },
    { id: "inf-shadow", label: "Drop shadow", tabId: "effects", tabLabel: "Effects" },
    { id: "inf-tint", label: "Logo tint", tabId: "color", tabLabel: "Color" },
    { id: "inf-bg", label: "Background", tabId: "color", tabLabel: "Color" },
    { id: "inf-size", label: "Export size", tabId: "output", tabLabel: "Output" },
  ], []);

  const tabs: TabbedPanelTab[] = [
    {
      id: "effects",
      label: "Effects",
      icon: <Sparkles className="h-4 w-4" />,
      content: (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-foreground">Inflate</span>
            <IconButton label="Reset inflate" onClick={() => { setView("both"); setDepth(DEFAULT_INFLATE.depth); setLight(DEFAULT_INFLATE.light); setShine(DEFAULT_INFLATE.shine); setShadow(true); }}>
              <RotateCcw className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          <SegmentedToggle<View>
            options={[{ id: "both", label: "Both" }, { id: "glossy", label: "Glossy" }, { id: "matte", label: "Matte" }]}
            value={view}
            onChange={setView}
            size="md" className="w-full" ariaLabel="Finish"
          />
          <SliderRow label="Puffiness" value={depth} min={10} max={100} step={1} onChange={setDepth} />
          <SliderRow label="Light angle" value={light} min={0} max={359} step={1} unit="°" onChange={setLight} />
          <SliderRow label="Shine" value={shine} min={0} max={100} step={1} onChange={setShine} />
          <ToggleRow label="Drop shadow" checked={shadow} onChange={setShadow} />
        </div>
      ),
    },
    {
      id: "color",
      label: "Color",
      icon: <Palette className="h-4 w-4" />,
      content: (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-foreground">Color</span>
            <IconButton label="Reset color" onClick={() => { setTint(null); setBg("white"); }}>
              <RotateCcw className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setTint(null)} className={`rounded-[8px] border px-2.5 py-1 text-[12px] font-medium ${tint === null ? "border-[var(--primary)] text-[var(--primary)]" : "border-[var(--s-outline-variant)] text-[var(--s-on-surface-variant)]"}`}>Logo colours</button>
            {colors.map((c) => (
              <button key={c} type="button" aria-label={c} onClick={() => setTint(c)}
                className={`h-6 w-6 rounded-full border-2 transition-transform ${tint === c ? "scale-110 border-primary" : "border-[var(--s-outline-variant)]"}`} style={{ backgroundColor: c }} />
            ))}
          </div>
          <SegmentedToggle<Bg>
            options={[{ id: "transparent", label: "None" }, { id: "white", label: "White" }, { id: "dark", label: "Dark" }, { id: "brand", label: "Brand" }]}
            value={bg}
            onChange={setBg}
            columns={2} size="md" className="w-full" ariaLabel="Background"
          />
        </div>
      ),
    },
    {
      id: "output",
      label: "Output",
      icon: <Download className="h-4 w-4" />,
      content: (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-foreground">Export Size</span>
            <IconButton label="Reset size" onClick={() => setSize(2048)}>
              <RotateCcw className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          <SegmentedToggle<string>
            options={[{ id: "1024", label: "1024 px" }, { id: "2048", label: "2048 px" }]}
            value={String(size)}
            onChange={(v) => setSize(Number(v))}
            size="md" className="w-full" ariaLabel="Export size"
          />
          <p className="studio-hud-label !whitespace-normal">Exports a PNG. The 3D effect is baked into pixels.</p>
        </div>
      ),
    },
  ];

  return (
    <StudioShell
      modeSwitch={modeSwitch}
      subtitle="3D inflated glossy and matte marks"
      exportDisabled={!img}
      isExporting={isExporting}
      exportOptions={[
        { label: "Glossy PNG", onClick: () => exportPng("glossy") },
        { label: "Matte PNG", onClick: () => exportPng("matte") },
        { label: "Both (side by side)", onClick: () => exportPng("both") },
      ]}
      canvas={
        !logo || !img ? (
          <EmptyLogoPrompt onUploadClick={onUploadClick} />
        ) : (
          <div className="flex w-full max-w-[920px] gap-4">
            {(view === "glossy" || view === "both") && <Preview img={img} opts={{ ...base, style: "glossy" }} label="Glossy" />}
            {(view === "matte" || view === "both") && <Preview img={img} opts={{ ...base, style: "matte" }} label="Matte" />}
          </div>
        )
      }
    >
      {logoSection}
      {logo && (
        <TabbedPanel
          tabs={tabs}
          activeId={activeTab}
          onChange={(id) => setActiveTab(id as InflateTab)}
          headerRight={
            <SettingsSearch
              items={searchItems}
              onNavigate={(item) => setActiveTab(item.tabId as InflateTab)}
            />
          }
        />
      )}
    </StudioShell>
  );
}
