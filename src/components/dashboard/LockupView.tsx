"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import * as htmlToImage from "html-to-image";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import LocalFontPicker from "@/components/ui/LocalFontPicker";
import { itemId, payForDownload } from "@/lib/feature-credits";
import type { BrandLogo, BrandTheme } from "./bentoLogo";
import { CollapsibleSection, CompactSidebarSlider, SidebarSwitch } from "./StudioControls";
import StudioShell, { EmptyLogoPrompt, downloadHref } from "./StudioShell";
import { LOCKUP_FONTS, ensureLockupFonts, matchWeight, opticalKerning, waitForFont } from "./lockupType";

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
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const toggle = (name: string) => setCollapsed((p) => ({ ...p, [name]: !p[name] }));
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
        <>
          <CollapsibleSection title="Logo balance" isCollapsed={!!collapsed["Balance"]} onToggle={() => toggle("Balance")}>
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="studio-hbtn !h-10" onClick={hBalance}>H-Balance</button>
                <button type="button" className="studio-hbtn !h-10" onClick={vBalance}>V-Balance</button>
              </div>
              <p className="studio-hud-label !whitespace-normal">Optical 1.618 φ. H-Balance sets text and gap beside the logo; V-Balance stacks it with the wordmark φ times the logo width.</p>
            </div>
          </CollapsibleSection>

          <CollapsibleSection title="Clearspace" isCollapsed={!!collapsed["Clearspace"]} onToggle={() => toggle("Clearspace")}>
            <div className="space-y-5">
              <SidebarSwitch label="Show clearspace" checked={showClear} onChange={setShowClear} />
              <CompactSidebarSlider label="x size" value={clearPct} min={10} max={50} step={1} onChange={setClearPct} tooltip={`x = ${clearPct}% of the logo height`} />
              <SidebarSwitch label="Show both layouts" checked={sheet} onChange={setSheet} />
            </div>
          </CollapsibleSection>

          <CollapsibleSection title="Layout" isCollapsed={!!collapsed["Layout"]} onToggle={() => toggle("Layout")}>
            <div className="space-y-6">
              <SegmentedToggle<Layout>
                options={[{ id: "horizontal", label: "Horizontal" }, { id: "stacked", label: "Stacked" }, { id: "wordmark", label: "Wordmark" }]}
                value={layout}
                onChange={setLayout}
                size="md"
                className="w-full"
                ariaLabel="Lockup layout"
              />
              <CompactSidebarSlider label="Text size" value={textScale} min={20} max={100} step={1} onChange={setTextScale} />
              {layout !== "wordmark" && <CompactSidebarSlider label="Gap" value={gap} min={0} max={80} step={1} onChange={setGap} />}
              <SegmentedToggle<Surface>
                options={[{ id: "light", label: "Light" }, { id: "dark", label: "Dark" }, { id: "brand", label: "Brand" }]}
                value={surface}
                onChange={setSurface}
                size="md"
                className="w-full"
                ariaLabel="Surface"
              />
            </div>
          </CollapsibleSection>

          <CollapsibleSection title="Typography" isCollapsed={!!collapsed["Typography"]} onToggle={() => toggle("Typography")}>
            <div className="space-y-6">
              <div className="flex items-center gap-4">
                <span className="text-[13px] font-medium text-primary/60 w-20 shrink-0">Text</span>
                <input value={brandName} onChange={(e) => setBrandName(e.target.value)}
                  className="min-w-0 flex-1 rounded-[10px] border border-primary/20 bg-transparent px-3 py-2 text-[13px] text-primary outline-none focus:border-primary/50" />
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
              <CompactSidebarSlider label={`Weight ${safeWeight}`} value={safeWeight} min={font.min} max={font.max} step={100} onChange={setWeight} />
              <button onClick={runMatch} disabled={matching}
                className="dashboard-liquid-ghost w-full py-3 rounded-[12px] text-[13px] font-bold text-primary hover:bg-primary/5 transition-colors disabled:opacity-40">
                {matching ? "Matching..." : "Match logo weight"}
              </button>
              <CompactSidebarSlider label="Tracking" value={tracking} min={-10} max={30} step={1} onChange={setTracking} tooltip={`${(tracking / 100).toFixed(2)} em`} />
              <SidebarSwitch label="Optical kerning" checked={optical} onChange={setOptical} />
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="studio-hbtn !h-10" onClick={autoKern}>Auto Kern</button>
                <button type="button" className="studio-hbtn !h-10" onClick={resetType}>Reset</button>
              </div>
              {surface === "light" && theme && <SidebarSwitch label="Brand-colored text" checked={brandText} onChange={setBrandText} />}
            </div>
          </CollapsibleSection>
        </>
      )}
    </StudioShell>
  );
}
