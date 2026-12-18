"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import * as htmlToImage from "html-to-image";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import LocalFontPicker from "@/components/ui/LocalFontPicker";
import { itemId, payForDownload } from "@/lib/feature-credits";
import type { BrandLogo, BrandTheme } from "./bentoLogo";
import { IconButton, SettingsSearch, SettingsSection, SliderRow, TabbedPanel, ToggleRow, type SettingsSearchItem, type TabbedPanelTab } from "@/components/ui/SettingsKit";
import { LayoutGrid, Move, Palette, RotateCcw } from "@/components/ui/kit-icons";
import StudioShell, { EmptyLogoPrompt, downloadHref } from "./StudioShell";
import { LOCKUP_FONTS, ensureLockupFonts, matchWeight, opticalKerning, waitForFont } from "./lockupType";

type LockupTab = "layout" | "position" | "style";

type Layout = "horizontal" | "stacked" | "wordmark";
type Surface = "light" | "dark" | "brand";

const BASE_ICON = 120; // px, logo height in the preview
const PHI = 1.618;

function measureText(text: string, family: string, weight: number, size: number): number {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return size * text.length * 0.6;
  ctx.font = `${weight} ${size}px "${family}", sans-serif`;
  return ctx.measureText(text).width;
}

export default function LockupView({
  logo,
  theme,
  brandName,
  setBrandName,
  onUploadClick,
  modeSwitch,
  logoSection,
}: {
  logo: BrandLogo | null;
  theme: BrandTheme | null;
  brandName: string;
  setBrandName: (v: string) => void;
  onUploadClick: () => void;
  modeSwitch: ReactNode;
  logoSection: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<LockupTab>("layout");
  const [layout, setLayout] = useState<Layout>("horizontal");
  const [font, setFont] = useState(LOCKUP_FONTS[0]);
  const [weight, setWeight] = useState(700);
  const [tracking, setTracking] = useState(-2); // in 1/100 em
  const [optical, setOptical] = useState(true);
  const [textScale, setTextScale] = useState(55); // cap size as % of icon height
  const [gap, setGap] = useState(28); // % of icon height
  const [surface, setSurface] = useState<Surface>("light");
  const [brandText, setBrandText] = useState(false);
  const [matching, setMatching] = useState(false);
  const [fontsReady, setFontsReady] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [showClear, setShowClear] = useState(true);
  const [clearPct, setClearPct] = useState(25); // x as % of the logo height
  const [sheet, setSheet] = useState(false);    // show horizontal + stacked together
  const [aspect, setAspect] = useState(1);
  const stageRef = useRef<HTMLDivElement>(null);

  const fontSize = (BASE_ICON * textScale) / 100 / 0.72; // cap height ≈ 0.72em
  const trackPx = (tracking / 100) * fontSize;
  const safeWeight = Math.min(font.max, Math.max(font.min, weight));

  useEffect(() => {
    ensureLockupFonts();
  }, []);

  useEffect(() => {
    if (!logo) return;
    const img = new Image();
    img.onload = () => setAspect(img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1);
    img.src = logo.src;
  }, [logo]);

  useEffect(() => {
    let cancelled = false;
    waitForFont(font.family, safeWeight, brandName).then(() => {
      if (!cancelled) setFontsReady((n) => n + 1);
    });
    return () => { cancelled = true; };
  }, [font.family, safeWeight, brandName]);

  const kerns = useMemo(
    () => (optical ? opticalKerning(brandName, font.family, safeWeight, fontSize, trackPx) : [...brandName].map(() => 0)),
    // fontsReady re-measures once the web font has actually loaded
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [optical, brandName, font.family, safeWeight, fontSize, trackPx, fontsReady]
  );

  const bg = surface === "dark" ? "#0F1115" : surface === "brand" ? theme?.primary ?? "#111111" : "#FFFFFF";
  const ink = surface === "light" ? (brandText && theme ? theme.dark : "#111111") : "#FFFFFF";
  const logoFilter = surface === "light" ? undefined : "brightness(0) invert(1)";

  const markW = Math.min(BASE_ICON * aspect, BASE_ICON * 2.5);
  const scaleFor = (px: number) => Math.min(100, Math.max(20, Math.round(((px * 0.72) / BASE_ICON) * 100)));

  /** Horizontal balance: cap height ≈ logo height / φ^1.5, gap ≈ logo height / φ³. */
  const hBalance = () => {
    setLayout("horizontal");
    setTextScale(Math.round(100 / Math.pow(PHI, 1.5)));
    setGap(Math.round(100 / Math.pow(PHI, 3)));
  };
  /** Vertical balance: stacked, wordmark width = logo width × φ. */
  const vBalance = () => {
    setLayout("stacked");
    const probe = 100;
    const w = measureText(brandName, font.family, safeWeight, probe) + (tracking / 100) * probe * Math.max(brandName.length - 1, 0);
    const size = (probe * markW * PHI) / Math.max(w, 1);
    setTextScale(scaleFor(size));
    setGap(Math.round(100 / Math.pow(PHI, 3)));
  };
  const autoKern = () => { setOptical(true); setTracking(-2); };
  const resetType = () => { setFont(LOCKUP_FONTS[0]); setWeight(700); setTracking(-2); setOptical(true); setTextScale(55); setGap(28); };

  const runMatch = async () => {
    if (!logo) return;
    setMatching(true);
    try {
      setWeight(await matchWeight(logo.src, BASE_ICON, font, brandName, fontSize));
    } finally {
      setMatching(false);
    }
  };

  const exportPng = async () => {
    if (!stageRef.current) return;
    setIsExporting(true);
    try {
      if (!(await payForDownload("bento_generation", [itemId("lockup", stageRef.current.innerHTML)]))) return;
      const href = await htmlToImage.toPng(stageRef.current, { pixelRatio: 4, backgroundColor: bg });
      downloadHref(href, `${(brandName || "brand").toLowerCase().replace(/\s+/g, "-")}-lockup.png`);
    } catch {
      alert("Export failed.");
    } finally {
      setIsExporting(false);
    }
  };

  const exportTransparent = async () => {
    if (!stageRef.current) return;
    setIsExporting(true);
    try {
      if (!(await payForDownload("bento_generation", [itemId("lockup", stageRef.current.innerHTML)]))) return;
      const href = await htmlToImage.toPng(stageRef.current, { pixelRatio: 4, style: { background: "transparent" } });
      downloadHref(href, `${(brandName || "brand").toLowerCase().replace(/\s+/g, "-")}-lockup-transparent.png`);
    } catch {
      alert("Export failed.");
    } finally {
      setIsExporting(false);
    }
  };

  const wordmark = (
    <span style={{ fontFamily: `"${font.family}", sans-serif`, fontWeight: safeWeight, fontSize, lineHeight: 1, color: ink, whiteSpace: "pre", display: "inline-flex" }}>
      {[...brandName].map((ch, i) => (
        <span key={i} style={{ marginLeft: i === 0 ? 0 : trackPx + (kerns[i] ?? 0) }}>{ch}</span>
      ))}
    </span>
  );

  const gapPx = (BASE_ICON * gap) / 100;
  const xPx = (BASE_ICON * clearPct) / 100;
  const xFont = Math.max(8, xPx * 0.5);
  const clearColor = surface === "light" ? "#E5484D" : "#FF8A8F";

  const art = (lay: Layout) => (
    <div style={{ position: "relative", display: "inline-flex", flexDirection: lay === "stacked" ? "column" : "row", alignItems: "center", justifyContent: "center", margin: showClear ? xPx : 0 }}>
      {lay !== "wordmark" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo?.src} alt="" draggable={false} style={{ height: BASE_ICON, width: "auto", maxWidth: BASE_ICON * 2.5, objectFit: "contain", filter: logoFilter }} />
      )}
      {lay !== "wordmark" && <div style={lay === "stacked" ? { height: gapPx } : { width: gapPx }} />}
      {wordmark}
      {showClear && (
        <div aria-hidden style={{ position: "absolute", inset: -xPx, pointerEvents: "none" }}>
          <div style={{ position: "absolute", inset: 0, border: `1px solid ${clearColor}` }} />
          <div style={{ position: "absolute", inset: xPx, border: `1px dashed ${clearColor}`, opacity: 0.8 }} />
          {[{ left: 0, top: 0 }, { right: 0, top: 0 }, { left: 0, bottom: 0 }, { right: 0, bottom: 0 }].map((pos, i) => (
            <span key={i} style={{ position: "absolute", width: xPx, height: xPx, display: "flex", alignItems: "center", justifyContent: "center", background: `${clearColor}22`, color: clearColor, fontFamily: "Inter, sans-serif", fontStyle: "italic", fontSize: xFont, ...pos }}>x</span>
          ))}
        </div>
      )}
    </div>
  );

  const canvas = !logo ? (
    <EmptyLogoPrompt onUploadClick={onUploadClick} />
  ) : (
    <div className="dashboard-liquid-card overflow-hidden rounded-[12px] border border-primary/20 shadow-[0_40px_100px_rgba(0,0,0,0.08)]">
      <div ref={stageRef} style={{ backgroundColor: bg, padding: BASE_ICON * 0.4, gap: BASE_ICON * 0.4 }} className="flex flex-col items-center justify-center">
        {sheet ? <>{art("stacked")}{art("horizontal")}</> : art(layout)}
      </div>
    </div>
  );

  return (
    <StudioShell
      modeSwitch={modeSwitch}
      subtitle="Logo and wordmark lockup with matched type"
      exportDisabled={!logo}
      isExporting={isExporting}
      exportOptions={[
        { label: "PNG", onClick: exportPng },
        { label: "PNG (transparent)", onClick: exportTransparent },
      ]}
      canvas={canvas}
    >
      {logoSection}

      {logo && (
        <TabbedPanel
          activeId={activeTab}
          onChange={(id) => setActiveTab(id as LockupTab)}
          headerRight={
            <SettingsSearch
              items={[
                { id: "lk-layout", label: "Lockup layout & surface", tabId: "layout", tabLabel: "Layout" },
                { id: "lk-size", label: "Text size & gap", tabId: "layout", tabLabel: "Layout" },
                { id: "lk-balance", label: "H-Balance / V-Balance", tabId: "position", tabLabel: "Position" },
                { id: "lk-clear", label: "Clearspace & both layouts", tabId: "position", tabLabel: "Position" },
                { id: "lk-text", label: "Brand text & font", tabId: "style", tabLabel: "Style" },
                { id: "lk-weight", label: "Weight, tracking & kerning", tabId: "style", tabLabel: "Style" },
              ] satisfies SettingsSearchItem[]}
              onNavigate={(item) => setActiveTab(item.tabId as LockupTab)}
            />
          }
          tabs={[
            {
              id: "layout",
              label: "Layout",
              icon: <LayoutGrid className="h-4 w-4" />,
              content: (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-foreground">Layout</span>
                    <IconButton label="Reset layout" onClick={() => { setLayout("horizontal"); setTextScale(55); setGap(28); setSurface("light"); }}>
                      <RotateCcw className="h-3.5 w-3.5" />
                    </IconButton>
                  </div>
                  <SegmentedToggle<Layout>
                    options={[{ id: "horizontal", label: "Horizontal" }, { id: "stacked", label: "Stacked" }, { id: "wordmark", label: "Wordmark" }]}
                    value={layout}
                    onChange={setLayout}
                    size="md"
                    className="w-full"
                    ariaLabel="Lockup layout"
                  />
                  <SliderRow label="Text size" value={textScale} min={20} max={100} step={1} unit="%" onChange={setTextScale} />
                  {layout !== "wordmark" && <SliderRow label="Gap" value={gap} min={0} max={80} step={1} unit="%" onChange={setGap} />}
                  <SegmentedToggle<Surface>
                    options={[{ id: "light", label: "Light" }, { id: "dark", label: "Dark" }, { id: "brand", label: "Brand" }]}
                    value={surface}
                    onChange={setSurface}
                    size="md"
                    className="w-full"
                    ariaLabel="Surface"
                  />
                </div>
              ),
            },
            {
              id: "position",
              label: "Position",
              icon: <Move className="h-4 w-4" />,
              content: (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-foreground">Balance & Clearspace</span>
                    <IconButton label="Reset clearspace" onClick={() => { setShowClear(true); setClearPct(25); setSheet(false); }}>
                      <RotateCcw className="h-3.5 w-3.5" />
                    </IconButton>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" className="studio-hbtn !h-9" onClick={hBalance}>H-Balance</button>
                    <button type="button" className="studio-hbtn !h-9" onClick={vBalance}>V-Balance</button>
                  </div>
                  <ToggleRow label="Show clearspace" checked={showClear} onChange={setShowClear} />
                  <SliderRow label="x size" value={clearPct} min={10} max={50} step={1} unit="%" onChange={setClearPct} />
                  <ToggleRow label="Show both layouts" checked={sheet} onChange={setSheet} />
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
                    <span className="text-[13px] font-semibold text-foreground">Typography</span>
                    <IconButton label="Reset typography" onClick={resetType}>
                      <RotateCcw className="h-3.5 w-3.5" />
                    </IconButton>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[13px] font-medium text-[var(--s-on-surface-variant)] w-12 shrink-0">Text</span>
                    <input value={brandName} onChange={(e) => setBrandName(e.target.value)}
                      className="min-w-0 flex-1 !rounded-md !border !border-[var(--s-outline-variant)] !bg-transparent !px-2.5 !py-1.5 !text-[12px] !text-[var(--s-on-surface)] outline-none focus:!border-primary/50" />
                  </div>
                  <LocalFontPicker
                    value={font.family}
                    onChange={(family) => {
                      const preset = LOCKUP_FONTS.find((item) => item.family === family);
                      setFont(preset || { family, css: "", min: 100, max: 900 });
                      setWeight((current) => Math.min(preset?.max ?? 900, Math.max(preset?.min ?? 100, current)));
                    }}
                    builtInOptions={LOCKUP_FONTS.map((item) => ({ value: item.family, label: item.family }))}
                    className="w-full"
                    ariaLabel="Font family"
                  />
                  <SliderRow label={`Weight ${safeWeight}`} value={safeWeight} min={font.min} max={font.max} step={100} onChange={setWeight} />
                  <button type="button" onClick={runMatch} disabled={matching}
                    className="dashboard-liquid-ghost w-full py-2 rounded-lg text-[12px] font-semibold text-primary hover:bg-primary/5 transition-colors disabled:opacity-40">
                    {matching ? "Matching..." : "Match logo weight"}
                  </button>
                  <SettingsSection title="Advanced" defaultOpen={false}>
                    <SliderRow label="Tracking" value={tracking} min={-10} max={30} step={1} onChange={setTracking} />
                    <ToggleRow label="Optical kerning" checked={optical} onChange={setOptical} />
                    <button type="button" className="studio-hbtn !h-9 w-full" onClick={autoKern}>Auto Kern</button>
                    {surface === "light" && theme && <ToggleRow label="Brand-colored text" checked={brandText} onChange={setBrandText} />}
                  </SettingsSection>
                </div>
              ),
            },
          ] satisfies TabbedPanelTab[]}
        />
      )}
    </StudioShell>
  );
}
