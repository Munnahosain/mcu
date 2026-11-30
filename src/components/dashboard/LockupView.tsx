"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import * as htmlToImage from "html-to-image";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import LocalFontPicker from "@/components/ui/LocalFontPicker";
import { consumeFeatureCredit } from "@/lib/feature-credits";
import type { BrandLogo, BrandTheme } from "./bentoLogo";
import { CollapsibleSection, CompactSidebarSlider, SidebarSwitch } from "./StudioControls";
import StudioShell, { EmptyLogoPrompt, downloadHref } from "./StudioShell";
import { LOCKUP_FONTS, ensureLockupFonts, matchWeight, opticalKerning, waitForFont } from "./lockupType";

type Layout = "horizontal" | "stacked" | "wordmark";
type Surface = "light" | "dark" | "brand";

const BASE_ICON = 120; // px, logo height in the preview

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
  const stageRef = useRef<HTMLDivElement>(null);

  const fontSize = (BASE_ICON * textScale) / 100 / 0.72; // cap height ≈ 0.72em
  const trackPx = (tracking / 100) * fontSize;
  const safeWeight = Math.min(font.max, Math.max(font.min, weight));

  useEffect(() => {
    ensureLockupFonts();
  }, []);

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
      await consumeFeatureCredit("bento_generation");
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
      await consumeFeatureCredit("bento_generation");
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
  const canvas = !logo ? (
    <EmptyLogoPrompt onUploadClick={onUploadClick} />
  ) : (
    <div className="dashboard-liquid-card overflow-hidden rounded-[12px] border border-primary/20 shadow-[0_40px_100px_rgba(0,0,0,0.08)]">
      <div ref={stageRef} style={{ backgroundColor: bg, padding: BASE_ICON * 0.5 }}
        className={`flex items-center justify-center ${layout === "stacked" ? "flex-col" : "flex-row"}`}>
        {layout !== "wordmark" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo.src} alt="" draggable={false} style={{ height: BASE_ICON, width: "auto", maxWidth: BASE_ICON * 2.5, objectFit: "contain", filter: logoFilter }} />
        )}
        {layout !== "wordmark" && <div style={layout === "stacked" ? { height: gapPx } : { width: gapPx }} />}
        {wordmark}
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
              {surface === "light" && theme && <SidebarSwitch label="Brand-colored text" checked={brandText} onChange={setBrandText} />}
            </div>
          </CollapsibleSection>
        </>
      )}
    </StudioShell>
  );
}
