"use client";

import { inlineSvgImages } from "@/lib/inline-svg-images";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import JSZip from "jszip";
import { IconButton, SettingsSearch, TabbedPanel, ToggleRow, type SettingsSearchItem, type TabbedPanelTab } from "@/components/ui/SettingsKit";
import { Box, Download, Palette, RotateCcw } from "@/components/ui/kit-icons";
import { itemId, payForDownload } from "@/lib/feature-credits";
import type { BrandLogo, BrandTheme } from "./bentoLogo";
import StudioShell, { EmptyLogoPrompt, downloadHref } from "./StudioShell";

type Variant = "full" | "inverted" | "black" | "white";
type ExportKitTab = "presets" | "color" | "output";
const VARIANTS: { id: Variant; label: string }[] = [
  { id: "full", label: "Full Color" },
  { id: "inverted", label: "Inverted" },
  { id: "black", label: "All Black" },
  { id: "white", label: "All White" },
];
const SCALES = [1, 2, 3, 4];
const PRESETS: Record<string, { png: boolean; svg: boolean; pdf: boolean; scales: number[] }> = {
  "Full Kit": { svg: true, png: true, pdf: true, scales: [1, 2, 3, 4] },
  Web: { svg: true, png: true, pdf: false, scales: [1, 2] },
  Print: { svg: true, png: false, pdf: true, scales: [4] },
};
const BASE = 512; // px of the longest side at 1x

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load logo"));
    img.src = src;
  });
}

async function renderPng(img: HTMLImageElement, variant: Variant, scale: number, darkBg: string): Promise<HTMLCanvasElement> {
  const iw = img.naturalWidth || 512;
  const ih = img.naturalHeight || 512;
  const k = (BASE * scale) / Math.max(iw, ih);
  const w = Math.max(1, Math.round(iw * k));
  const h = Math.max(1, Math.round(ih * k));
  const pad = variant === "inverted" ? Math.round(Math.max(w, h) * 0.12) : 0;
  const canvas = document.createElement("canvas");
  canvas.width = w + pad * 2;
  canvas.height = h + pad * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  if (variant === "inverted") {
    ctx.fillStyle = darkBg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, pad, pad, w, h);
  if (variant !== "full") {
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = variant === "black" ? "#000000" : "#FFFFFF";
    // inverted: tint only the logo pixels, the background stays opaque dark
    if (variant === "inverted") {
      const layer = document.createElement("canvas");
      layer.width = w;
      layer.height = h;
      const lc = layer.getContext("2d");
      if (!lc) throw new Error("Canvas unavailable");
      lc.drawImage(img, 0, 0, w, h);
      lc.globalCompositeOperation = "source-in";
      lc.fillStyle = "#FFFFFF";
      lc.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = darkBg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(layer, pad, pad);
    } else {
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.globalCompositeOperation = "source-over";
  }
  return canvas;
}

const FILTERS: Record<Exclude<Variant, "full">, string> = {
  black: "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0",
  white: "0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0",
  inverted: "0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0",
};

function svgFor(logo: BrandLogo, img: HTMLImageElement, variant: Variant, darkBg: string): string {
  const w = img.naturalWidth || 512;
  const h = img.naturalHeight || 512;
  const pad = variant === "inverted" ? Math.round(Math.max(w, h) * 0.12) : 0;
  const W = w + pad * 2;
  const H = h + pad * 2;
  const href = logo.src.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const filter = variant === "full" ? "" : ` filter="url(#tint)"`;
  const defs = variant === "full" ? "" : `<defs><filter id="tint" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${FILTERS[variant]}"/></filter></defs>`;
  const bg = variant === "inverted" ? `<rect width="${W}" height="${H}" fill="${darkBg}"/>` : "";
  return inlineSvgImages(`<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}${bg}<image href="${href}" x="${pad}" y="${pad}" width="${w}" height="${h}"${filter}/></svg>`);
}

const slug = (s: string) => (s || "brand").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "brand";

export default function ExportKitView({ logo, mark, theme, brandName, onUploadClick, modeSwitch, logoSection }: {
  logo: BrandLogo | null;
  mark?: BrandLogo | null;
  theme: BrandTheme | null;
  brandName: string;
  onUploadClick: () => void;
  modeSwitch: ReactNode;
  logoSection: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<ExportKitTab>("presets");
  const [variants, setVariants] = useState<Record<Variant, boolean>>({ full: true, inverted: true, black: true, white: true });
  const [scales, setScales] = useState<number[]>([1, 2, 3, 4]);
  const [fmt, setFmt] = useState({ svg: true, png: true, pdf: true });
  const [preset, setPreset] = useState("Full Kit");
  const [isExporting, setIsExporting] = useState(false);
  const [status, setStatus] = useState("");
  const darkBg = theme && theme.dark ? theme.dark : "#0F1115";

  const applyPreset = (name: string) => {
    const p = PRESETS[name];
    setPreset(name);
    setFmt({ svg: p.svg, png: p.png, pdf: p.pdf });
    setScales(p.scales);
  };

  const chosen = useMemo(() => VARIANTS.filter((v) => variants[v.id]), [variants]);
  const fileCount = (mark && logo && mark.src !== logo.src ? 2 : 1) * chosen.length * ((fmt.png ? scales.length : 0) + (fmt.svg ? 1 : 0) + (fmt.pdf ? 1 : 0));

  const exportKit = async () => {
    if (!logo || !chosen.length || !fileCount) return;
    setIsExporting(true);
    try {
      if (!(await payForDownload("bento_generation", [itemId("logo-kit", logo.src, mark?.src, brandName, darkBg)]))) return;
      const zip = new JSZip();
      const { jsPDF } = await import("jspdf");
      let done = 0;
      const sets: { asset: BrandLogo; base: string }[] = [{ asset: logo, base: slug(brandName) }];
      if (mark && mark.src !== logo.src) sets.push({ asset: mark, base: `${slug(brandName)}-mark` });
      for (const set of sets) {
      const img = await loadImage(set.asset.src);
      const base = set.base;
      for (const v of chosen) {
        const dir = `${base}-${v.id}`;
        if (fmt.svg) zip.file(`${dir}/svg/${base}-${v.id}.svg`, svgFor(set.asset, img, v.id, darkBg));
        if (fmt.png) {
          for (const sc of scales) {
            const c = await renderPng(img, v.id, sc, darkBg);
            const blob: Blob | null = await new Promise((res) => c.toBlob(res, "image/png"));
            if (blob) zip.file(`${dir}/png/${base}-${v.id}@${sc}x.png`, blob);
            setStatus(`${++done} / ${fileCount}`);
          }
        }
        if (fmt.pdf) {
          const c = await renderPng(img, v.id, 4, darkBg);
          const pdf = new jsPDF({ orientation: c.width >= c.height ? "l" : "p", unit: "px", format: [c.width, c.height] });
          pdf.addImage(c.toDataURL("image/png"), "PNG", 0, 0, c.width, c.height);
          zip.file(`${dir}/pdf/${base}-${v.id}.pdf`, pdf.output("blob"));
        }
      }
      }
      zip.file("README.txt", `${brandName} logo kit\n\nFolders: one per colour variation, each with svg/, png/ (1x-4x, base ${BASE}px) and pdf/.\nPNG and PDF are raster exports in RGB. For CMYK/print vector (AI, EPS) open the SVG in Illustrator.\n`);
      const out = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(out);
      downloadHref(url, `${slug(brandName)}-logo-kit.zip`);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      alert("Export failed.");
    } finally {
      setIsExporting(false);
      setStatus("");
    }
  };

  const tile = (v: (typeof VARIANTS)[number]) => {
    const bg = v.id === "inverted" ? darkBg : "#FFFFFF";
    const filter = v.id === "black" ? "brightness(0)" : v.id === "white" || v.id === "inverted" ? "brightness(0) invert(1)" : undefined;
    return (
      <div key={v.id} className={`relative flex aspect-[4/3] items-center justify-center rounded-[12px] border border-[var(--s-outline-variant)] ${variants[v.id] ? "" : "opacity-35"}`}
        style={{ backgroundColor: v.id === "white" ? "#8A8F98" : bg }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {logo && <img src={logo.src} alt="" draggable={false} style={{ maxWidth: "55%", maxHeight: "55%", objectFit: "contain", filter }} />}
        <span className="absolute bottom-2 left-3 text-[13px] font-medium" style={{ color: v.id === "full" || v.id === "black" ? "#555" : "#fff" }}>{v.label}</span>
      </div>
    );
  };

  const searchItems: SettingsSearchItem[] = useMemo(() => [
    { id: "ek-preset", label: "Format preset", tabId: "presets", tabLabel: "Presets" },
    { id: "ek-variants", label: "Color variations", tabId: "color", tabLabel: "Color" },
    { id: "ek-formats", label: "Export formats (SVG / PNG / PDF)", tabId: "output", tabLabel: "Output" },
    { id: "ek-scales", label: "PNG scales (1x–4x)", tabId: "output", tabLabel: "Output" },
  ], []);

  const tabs: TabbedPanelTab[] = [
    {
      id: "presets",
      label: "Presets",
      icon: <Box className="h-4 w-4" />,
      content: (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-foreground">Format preset</span>
            <IconButton label="Reset preset" onClick={() => applyPreset("Full Kit")}>
              <RotateCcw className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {Object.keys(PRESETS).map((name) => (
              <button key={name} type="button" onClick={() => applyPreset(name)}
                className={`rounded-[8px] border px-2 py-2 text-[12px] font-medium transition-colors ${preset === name ? "border-[var(--primary)] text-[var(--primary)]" : "border-[var(--s-outline-variant)] text-[var(--s-on-surface-variant)]"}`}>{name}</button>
            ))}
          </div>
        </div>
      ),
    },
    {
      id: "color",
      label: "Color",
      icon: <Palette className="h-4 w-4" />,
      content: (
        <div className="space-y-2">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[13px] font-semibold text-foreground">Color variations</span>
            <IconButton label="Reset variations" onClick={() => setVariants({ full: true, inverted: true, black: true, white: true })}>
              <RotateCcw className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          {VARIANTS.map((v) => (
            <ToggleRow key={v.id} label={v.label} checked={variants[v.id]} onChange={(c) => setVariants((p) => ({ ...p, [v.id]: c }))} />
          ))}
        </div>
      ),
    },
    {
      id: "output",
      label: "Output",
      icon: <Download className="h-4 w-4" />,
      content: (
        <div className="space-y-2">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[13px] font-semibold text-foreground">Formats</span>
            <IconButton label="Reset formats" onClick={() => { setFmt({ svg: true, png: true, pdf: true }); setScales([1, 2, 3, 4]); }}>
              <RotateCcw className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          <ToggleRow label="SVG" checked={fmt.svg} onChange={(c) => setFmt((p) => ({ ...p, svg: c }))} />
          <ToggleRow label="PNG" checked={fmt.png} onChange={(c) => setFmt((p) => ({ ...p, png: c }))} />
          <ToggleRow label="PDF" checked={fmt.pdf} onChange={(c) => setFmt((p) => ({ ...p, pdf: c }))} />
          {fmt.png && (
            <div className="pt-2 grid grid-cols-4 gap-2">
              {SCALES.map((s) => (
                <button key={s} type="button" onClick={() => setScales((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s].sort()))}
                  className={`rounded-[8px] border py-1.5 text-[12px] font-medium ${scales.includes(s) ? "border-[var(--primary)] text-[var(--primary)]" : "border-[var(--s-outline-variant)] text-[var(--s-on-surface-variant)]"}`}>{s}x</button>
              ))}
            </div>
          )}
          <p className="studio-hud-label pt-1 !whitespace-normal">PNG/PDF are RGB exports. AI/EPS (CMYK) are not generated; open the SVG in Illustrator for print vectors.</p>
        </div>
      ),
    },
  ];

  return (
    <StudioShell
      modeSwitch={modeSwitch}
      subtitle="1-click client delivery kit"
      exportDisabled={!logo || !fileCount}
      isExporting={isExporting}
      exportOptions={[{ label: `Export Package (${fileCount} files)`, onClick: exportKit }]}
      canvas={
        !logo ? (
          <EmptyLogoPrompt onUploadClick={onUploadClick} />
        ) : (
          <div className="w-full max-w-[640px]">
            <div className="grid grid-cols-2 gap-3">{VARIANTS.map(tile)}</div>
            {status && <p className="studio-hud-label mt-3">Rendering {status}</p>}
          </div>
        )
      }
    >
      {logoSection}
      {logo && (
        <TabbedPanel
          tabs={tabs}
          activeId={activeTab}
          onChange={(tabId) => setActiveTab(tabId as ExportKitTab)}
          headerRight={<SettingsSearch items={searchItems} onNavigate={(item) => setActiveTab(item.tabId as ExportKitTab)} />}
        />
      )}
    </StudioShell>
  );
}
