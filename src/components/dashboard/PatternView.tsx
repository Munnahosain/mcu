"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import { itemId, payForDownload } from "@/lib/feature-credits";
import { luminance, type BrandLogo, type BrandTheme } from "./bentoLogo";
import { CollapsibleSection, CompactSidebarSlider, SidebarSwitch } from "./StudioControls";
import StudioShell, { EmptyLogoPrompt, downloadHref } from "./StudioShell";

type Layout = "grid" | "halfdrop" | "brick" | "scatter";
type Tone = "original" | "white" | "black";
type BgKey = "primary" | "light" | "dark" | "white" | "none";

const W = 1200;
const H = 800;

export default function PatternView({ logo, theme, onUploadClick, modeSwitch, logoSection }: {
  logo: BrandLogo | null;
  theme: BrandTheme | null;
  onUploadClick: () => void;
  modeSwitch: ReactNode;
  logoSection: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const toggle = (name: string) => setCollapsed((p) => ({ ...p, [name]: !p[name] }));
  const [layout, setLayout] = useState<Layout>("halfdrop");
  const [cell, setCell] = useState(140);
  const [logoPct, setLogoPct] = useState(55);
  const [rotate, setRotate] = useState(0);
  const [alt, setAlt] = useState(false);
  const [opacity, setOpacity] = useState(100);
  const [tone, setTone] = useState<Tone | null>(null);
  const [bgKey, setBgKey] = useState<BgKey>("primary");
  const [isExporting, setIsExporting] = useState(false);

  const bg = useMemo(() => {
    if (bgKey === "none") return null;
    if (bgKey === "white") return "#FFFFFF";
    if (!theme) return "#FFFFFF";
    return bgKey === "primary" ? theme.primary : bgKey === "light" ? theme.light : theme.dark;
  }, [bgKey, theme]);

  // default tone follows the background so the logo stays readable
  const autoTone: Tone = bg && luminance(bg) < 0.5 ? "white" : "original";
  const activeTone = tone ?? autoTone;

  const svg = useMemo(() => {
    if (!logo) return "";
    const c = cell;
    const s = (c * logoPct) / 100;
    const href = (logo.icon ?? logo.src).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
    const filterAttr = activeTone === "original" ? "" : ` filter="url(#tone)"`;
    const matrix = activeTone === "white" ? "0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0" : "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0";
    const item = (cx: number, cy: number, i: number, extra = 0) => {
      const r = rotate * (alt && i % 2 ? -1 : 1) + extra;
      return `<image href="${href}" x="${(cx - s / 2).toFixed(2)}" y="${(cy - s / 2).toFixed(2)}" width="${s.toFixed(2)}" height="${s.toFixed(2)}" preserveAspectRatio="xMidYMid meet" opacity="${opacity / 100}"${filterAttr} transform="rotate(${r} ${cx.toFixed(2)} ${cy.toFixed(2)})"/>`;
    };
    let tw = c, th = c, body = "";
    if (layout === "grid") {
      body = item(c / 2, c / 2, 0);
    } else if (layout === "halfdrop") {
      tw = c * 2; th = c;
      body = [item(c / 2, c / 2, 0), item(c * 1.5, 0, 1), item(c * 1.5, c, 1)].join("");
    } else if (layout === "brick") {
      tw = c; th = c * 2;
      body = [item(c / 2, c / 2, 0), item(0, c * 1.5, 1), item(c, c * 1.5, 1)].join("");
    } else {
      tw = c * 2; th = c * 2;
      const pts: [number, number, number][] = [[0.5, 0.45, 0], [1.45, 0.6, 35], [0.55, 1.5, -25], [1.5, 1.45, 15]];
      body = pts.map(([x, y, r], i) => item(x * c, y * c, i, r)).join("");
    }
    const defs = `<defs>${activeTone === "original" ? "" : `<filter id="tone" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${matrix}"/></filter>`}<pattern id="p" patternUnits="userSpaceOnUse" width="${tw}" height="${th}">${body}</pattern></defs>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}${bg ? `<rect width="${W}" height="${H}" fill="${bg}"/>` : ""}<rect width="${W}" height="${H}" fill="url(#p)"/></svg>`;
  }, [logo, layout, cell, logoPct, rotate, alt, opacity, activeTone, bg]);

  const exportAs = async (fmt: "svg" | "png") => {
    setIsExporting(true);
    try {
      if (!(await payForDownload("bento_generation", [itemId("pattern", svg)]))) return;
      const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      if (fmt === "svg") {
        downloadHref(url, `logo-pattern-${layout}.svg`);
      } else {
        const img = new Image();
        img.src = url;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = W * 2;
        canvas.height = H * 2;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("no canvas");
        ctx.drawImage(img, 0, 0, W * 2, H * 2);
        downloadHref(canvas.toDataURL("image/png"), `logo-pattern-${layout}.png`);
      }
    } catch {
      alert("Export failed.");
    } finally {
      setIsExporting(false);
    }
  };

  const bgOptions: { id: BgKey; label: string }[] = [
    { id: "primary", label: "Brand" },
    { id: "dark", label: "Dark" },
    { id: "light", label: "Light" },
    { id: "white", label: "White" },
    { id: "none", label: "None" },
  ];

  return (
    <StudioShell
      modeSwitch={modeSwitch}
      subtitle="Seamless brand patterns"
      exportDisabled={!logo}
      isExporting={isExporting}
      exportOptions={[{ label: "PNG", onClick: () => exportAs("png") }, { label: "SVG", onClick: () => exportAs("svg") }]}
      canvas={
        !logo ? (
          <EmptyLogoPrompt onUploadClick={onUploadClick} />
        ) : (
          <div
            className="w-full max-w-[760px] overflow-hidden rounded-[12px] border border-[var(--s-outline-variant)] shadow-[0_24px_60px_rgba(0,0,0,0.12)] [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
            style={bg ? undefined : { background: "repeating-conic-gradient(rgba(128,128,128,0.15) 0% 25%, transparent 0% 50%) 0 0 / 16px 16px" }}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        )
      }
    >
      {logoSection}
      {logo && (
        <>
          <CollapsibleSection title="Layout" isCollapsed={!!collapsed["Layout"]} onToggle={() => toggle("Layout")}>
            <SegmentedToggle<Layout>
              options={[{ id: "grid", label: "Grid" }, { id: "halfdrop", label: "Half-drop" }, { id: "brick", label: "Brick" }, { id: "scatter", label: "Scatter" }]}
              value={layout}
              onChange={setLayout}
              columns={2}
              size="md"
              className="w-full"
              ariaLabel="Pattern layout"
            />
          </CollapsibleSection>
          <CollapsibleSection title="Size & spacing" isCollapsed={!!collapsed["Size"]} onToggle={() => toggle("Size")}>
            <div className="space-y-5">
              <CompactSidebarSlider label="Cell size" value={cell} min={60} max={320} step={2} onChange={setCell} />
              <CompactSidebarSlider label="Logo size" value={logoPct} min={20} max={90} step={1} onChange={setLogoPct} tooltip="Logo size as % of the cell; lower = more spacing" />
              <CompactSidebarSlider label="Rotation" value={rotate} min={-180} max={180} step={1} onChange={setRotate} />
              <SidebarSwitch label="Alternate rotation" checked={alt} onChange={setAlt} />
              <CompactSidebarSlider label="Opacity" value={opacity} min={10} max={100} step={1} onChange={setOpacity} />
            </div>
          </CollapsibleSection>
          <CollapsibleSection title="Color" isCollapsed={!!collapsed["Color"]} onToggle={() => toggle("Color")}>
            <div className="space-y-5">
              <SegmentedToggle<BgKey> options={bgOptions} value={bgKey} onChange={setBgKey} columns={3} size="md" className="w-full" ariaLabel="Background" />
              <SegmentedToggle<Tone>
                options={[{ id: "original", label: "Original" }, { id: "white", label: "White" }, { id: "black", label: "Black" }]}
                value={activeTone}
                onChange={setTone}
                size="md"
                className="w-full"
                ariaLabel="Logo color"
              />
            </div>
          </CollapsibleSection>
        </>
      )}
    </StudioShell>
  );
}
