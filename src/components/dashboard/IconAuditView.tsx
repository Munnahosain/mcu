"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import { IconButton, SettingsSearch, SliderRow, TabbedPanel, type SettingsSearchItem, type TabbedPanelTab } from "@/components/ui/SettingsKit";
import { LayoutGrid, Palette, RotateCcw } from "@/components/ui/kit-icons";
import { itemId, payForDownload } from "@/lib/feature-credits";
import { DEFAULT_DETECT, detectConstruction, type ParsedLogo } from "@/lib/logo-construction/engine";
import type { BrandLogo, BrandTheme } from "./bentoLogo";
import StudioShell, { EmptyLogoPrompt, downloadHref } from "./StudioShell";

type IconShape = "ios" | "android" | "rounded" | "avatar";
type LogoTone = "original" | "white" | "black";
type IconAuditTab = "style" | "layout";

const IOS_RADIUS = 0.2237;
const AUDIT_SIZES = [16, 24, 32, 48, 64, 96, 128];

interface IconStyle {
  bg: string;
  tone: LogoTone;
  padding: number; // fraction of the icon size on each side
  radius: number; // fraction of the icon size, for the rounded shape
}

function shapeRadius(shape: IconShape, size: number, style: IconStyle) {
  if (shape === "android" || shape === "avatar") return size / 2;
  if (shape === "ios") return size * IOS_RADIUS;
  return size * style.radius;
}

function shapePadding(shape: IconShape, style: IconStyle) {
  // circles need a little more breathing room than squares
  return shape === "android" || shape === "avatar" ? style.padding + 0.05 : style.padding;
}

const toneFilter = (tone: LogoTone) =>
  tone === "white" ? "brightness(0) invert(1)" : tone === "black" ? "brightness(0)" : undefined;

/** Estimates the logo's own corner rounding (as a fraction of its short side). */
function detectCornerRatio(parsed: ParsedLogo | null): number | null {
  if (!parsed) return null;
  const { x, y, w, h } = parsed.bbox;
  const short = Math.min(w, h);
  const tol = short * 0.02;
  const con = detectConstruction(parsed, { ...DEFAULT_DETECT, circleTolerance: 15, maxCircles: 60 });
  const ratios = con.circles
    .filter((c) => {
      const touchX = Math.abs(c.cx - c.r - x) < tol || Math.abs(c.cx + c.r - (x + w)) < tol;
      const touchY = Math.abs(c.cy - c.r - y) < tol || Math.abs(c.cy + c.r - (y + h)) < tol;
      // a corner arc hugs two bbox edges and is clearly smaller than the logo itself
      return touchX && touchY && c.r < short * 0.35;
    })
    .map((c) => c.r / short)
    .sort((a, b) => a - b);
  if (!ratios.length) return null;
  return ratios[0];
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawLogo(ctx: CanvasRenderingContext2D, img: HTMLImageElement, box: { x: number; y: number; s: number }, tone: LogoTone) {
  const iw = img.naturalWidth || 512;
  const ih = img.naturalHeight || 512;
  const scale = Math.min(box.s / iw, box.s / ih);
  const dw = iw * scale, dh = ih * scale;
  const dx = box.x + (box.s - dw) / 2, dy = box.y + (box.s - dh) / 2;
  if (tone === "original") {
    ctx.drawImage(img, dx, dy, dw, dh);
    return;
  }
  const off = document.createElement("canvas");
  off.width = Math.max(1, Math.round(dw));
  off.height = Math.max(1, Math.round(dh));
  const octx = off.getContext("2d");
  if (!octx) return;
  octx.drawImage(img, 0, 0, off.width, off.height);
  octx.globalCompositeOperation = "source-in";
  octx.fillStyle = tone === "white" ? "#FFFFFF" : "#000000";
  octx.fillRect(0, 0, off.width, off.height);
  ctx.drawImage(off, dx, dy, dw, dh);
}

/** Renders one icon to a canvas. `shape: null` = transparent logo only (favicons). */
async function renderIcon(src: string, shape: IconShape | null, size: number, style: IconStyle): Promise<HTMLCanvasElement> {
  const img = await loadImage(src);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.imageSmoothingQuality = "high";
  if (shape) {
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, shapeRadius(shape, size, style));
    ctx.fillStyle = style.bg;
    ctx.fill();
    ctx.clip();
    const pad = size * shapePadding(shape, style);
    drawLogo(ctx, img, { x: pad, y: pad, s: size - pad * 2 }, style.tone);
  } else {
    drawLogo(ctx, img, { x: 0, y: 0, s: size }, "original");
  }
  return canvas;
}

function IconTile({ src, shape, size, style }: { src: string; shape: IconShape; size: number; style: IconStyle }) {
  const pad = size * shapePadding(shape, style);
  return (
    <div style={{ width: size, height: size, borderRadius: shapeRadius(shape, size, style), backgroundColor: style.bg, padding: pad, boxShadow: "0 10px 30px rgba(0,0,0,0.12)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" draggable={false} style={{ width: "100%", height: "100%", objectFit: "contain", filter: toneFilter(style.tone) }} />
    </div>
  );
}

function PixelPreview({ src, size }: { src: string; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    loadImage(src).then((img) => {
      const canvas = ref.current;
      if (cancelled || !canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, size, size);
      drawLogo(ctx, img, { x: 0, y: 0, s: size }, "original");
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [src, size]);
  return (
    <canvas ref={ref} width={size} height={size} className="rounded-[6px] border border-primary/15 bg-white"
      style={{ width: 112, height: 112, imageRendering: "pixelated" }} />
  );
}

const Label = ({ children }: { children: ReactNode }) => (
  <p className="mb-4 text-[11px] font-bold uppercase tracking-widest text-primary/50">{children}</p>
);

export default function IconAuditView({
  logo,
  theme,
  parsed,
  brandName,
  onUploadClick,
  modeSwitch,
  logoSection,
}: {
  logo: BrandLogo | null;
  theme: BrandTheme | null;
  parsed: ParsedLogo | null;
  brandName: string;
  onUploadClick: () => void;
  modeSwitch: ReactNode;
  logoSection: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<IconAuditTab>("style");
  const [style, setStyle] = useState<IconStyle>({ bg: theme?.primary ?? "#111111", tone: "white", padding: 0.18, radius: 0.22 });
  const [isExporting, setIsExporting] = useState(false);
  const cornerRatio = useMemo(() => detectCornerRatio(parsed), [parsed]);

  const swatches = useMemo(() => {
    const list = ["#FFFFFF", "#111111", ...(logo?.colors ?? []), ...(theme ? [theme.light, theme.dark] : [])];
    return [...new Set(list.map((c) => c.toUpperCase()))].slice(0, 9);
  }, [logo, theme]);

  const exportZip = async () => {
    if (!logo) return;
    setIsExporting(true);
    try {
      if (!(await payForDownload("bento_generation", [itemId("app-icons", logo.src, style)]))) return;
      const { default: JSZip } = await import("jszip");
      const zip = new JSZip();
      const files: [string, IconShape | null, number][] = [
        ["app-icon-ios-1024.png", "ios", 1024],
        ["apple-touch-icon-180.png", "ios", 180],
        ["app-icon-android-512.png", "android", 512],
        ["app-icon-rounded-1024.png", "rounded", 1024],
        ["avatar-400.png", "avatar", 400],
        ["favicon-16.png", null, 16],
        ["favicon-32.png", null, 32],
        ["favicon-48.png", null, 48],
      ];
      for (const [name, shape, size] of files) {
        const canvas = await renderIcon(logo.src, shape, size, style);
        zip.file(name, canvas.toDataURL("image/png").split(",")[1], { base64: true });
      }
      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      downloadHref(url, `${(brandName || "brand").toLowerCase().replace(/\s+/g, "-")}-icons.zip`);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch {
      alert("Export failed.");
    } finally {
      setIsExporting(false);
    }
  };

  const exportSingle = async (shape: IconShape, size: number) => {
    if (!logo) return;
    setIsExporting(true);
    try {
      if (!(await payForDownload("bento_generation", [itemId("app-icon", logo.src, style, shape)]))) return;
      const canvas = await renderIcon(logo.src, shape, size, style);
      downloadHref(canvas.toDataURL("image/png"), `app-icon-${shape}-${size}.png`);
    } catch {
      alert("Export failed.");
    } finally {
      setIsExporting(false);
    }
  };

  const canvas = !logo ? (
    <EmptyLogoPrompt onUploadClick={onUploadClick} />
  ) : (
    <div className="w-full max-w-[760px] space-y-12 py-6">
      <section>
        <Label>App icon &amp; avatar</Label>
        <div className="flex flex-wrap items-end gap-8">
          {(["ios", "android", "rounded", "avatar"] as IconShape[]).map((shape) => (
            <div key={shape} className="flex flex-col items-center gap-3">
              <IconTile src={logo.src} shape={shape} size={112} style={style} />
              <span className="text-[11px] font-medium text-primary/60">{{ ios: "iOS", android: "Android", rounded: "Rounded", avatar: "Avatar" }[shape]}</span>
            </div>
          ))}
        </div>
      </section>

      <section>
        <Label>Home screen</Label>
        <div className="inline-flex gap-5 rounded-[20px] p-5" style={{ background: "linear-gradient(160deg,#3B4256,#1C1F2A)" }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex w-[60px] flex-col items-center gap-1.5">
              {i === 1 ? (
                <IconTile src={logo.src} shape="ios" size={60} style={style} />
              ) : (
                <div className="h-[60px] w-[60px] bg-white/15" style={{ borderRadius: 60 * IOS_RADIUS }} />
              )}
              <span className="w-full truncate text-center text-[10px] text-white/80">{i === 1 ? brandName : ""}</span>
            </div>
          ))}
        </div>
      </section>

      <section>
        <Label>Scale audit</Label>
        <div className="space-y-3">
          {(["#FFFFFF", "#111111"] as const).map((bg) => (
            <div key={bg} className="flex items-end gap-6 rounded-[12px] border border-primary/15 px-5 py-4" style={{ backgroundColor: bg }}>
              {AUDIT_SIZES.map((s) => (
                <div key={s} className="flex flex-col items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={logo.src} alt="" width={s} height={s} style={{ width: s, height: s, objectFit: "contain" }} />
                  <span className="text-[10px]" style={{ color: bg === "#FFFFFF" ? "#777" : "#999" }}>{s}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section>
        <Label>Pixel preview</Label>
        <div className="flex flex-wrap items-end gap-8">
          {[16, 32].map((s) => (
            <div key={s} className="flex flex-col items-center gap-2">
              <PixelPreview src={logo.src} size={s} />
              <span className="text-[11px] text-primary/60">{s}px</span>
            </div>
          ))}
          <div className="flex flex-col gap-2">
            <div className="flex w-[220px] items-center gap-2 rounded-t-[10px] border border-b-0 border-primary/15 bg-white px-3 py-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo.src} alt="" width={16} height={16} style={{ width: 16, height: 16, objectFit: "contain" }} />
              <span className="truncate text-[12px] text-neutral-700">{brandName}</span>
            </div>
            <span className="text-[11px] text-primary/60">Browser tab</span>
          </div>
        </div>
      </section>
    </div>
  );

  const searchItems: SettingsSearchItem[] = useMemo(() => [
    { id: "ia-bg", label: "Background color", tabId: "style", tabLabel: "Style" },
    { id: "ia-tone", label: "Logo tone", tabId: "style", tabLabel: "Style" },
    { id: "ia-pad", label: "Padding", tabId: "style", tabLabel: "Style" },
    { id: "ia-radius", label: "Corner radius", tabId: "layout", tabLabel: "Layout" },
    { id: "ia-match", label: "Match logo corners", tabId: "layout", tabLabel: "Layout" },
  ], []);

  const tabs: TabbedPanelTab[] = [
    {
      id: "style",
      label: "Style",
      icon: <Palette className="h-4 w-4" />,
      content: (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-foreground">Icon style</span>
            <IconButton label="Reset icon style" onClick={() => setStyle((s) => ({ ...s, bg: theme?.primary ?? "#111111", tone: "white", padding: 0.18 }))}>
              <RotateCcw className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          <div className="flex items-start gap-3">
            <span className="text-[11px] font-medium text-muted-foreground w-16 shrink-0 pt-1">Fill</span>
            <div className="flex flex-1 flex-wrap gap-1.5">
              {swatches.map((c) => (
                <button key={c} type="button" aria-label={c} onClick={() => setStyle({ ...style, bg: c })}
                  className={`h-6 w-6 rounded-full border-2 transition-transform ${style.bg.toUpperCase() === c ? "border-primary scale-110" : "border-primary/15"}`}
                  style={{ backgroundColor: c }} />
              ))}
            </div>
          </div>
          <SegmentedToggle<LogoTone>
            options={[{ id: "original", label: "Original" }, { id: "white", label: "White" }, { id: "black", label: "Black" }]}
            value={style.tone}
            onChange={(v) => setStyle({ ...style, tone: v })}
            size="md"
            className="w-full"
            ariaLabel="Logo tone"
          />
          <SliderRow label="Padding" value={Math.round(style.padding * 100)} min={4} max={32} step={1} unit="%" onChange={(v) => setStyle({ ...style, padding: v / 100 })} />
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
            <span className="text-[11px] font-semibold text-foreground">Corner sync</span>
            <IconButton label="Reset corner radius" onClick={() => setStyle((s) => ({ ...s, radius: 0.22 }))}>
              <RotateCcw className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          <SliderRow label="Radius" value={Math.round(style.radius * 100)} min={0} max={50} step={1} unit="%" onChange={(v) => setStyle({ ...style, radius: v / 100 })} />
          <button
            type="button"
            disabled={cornerRatio === null}
            onClick={() => cornerRatio !== null && setStyle({ ...style, radius: Math.min(0.5, Math.round(cornerRatio * 100) / 100) })}
            className="dashboard-liquid-ghost w-full py-2.5 rounded-[10px] text-[12px] font-semibold text-primary hover:bg-primary/5 transition-colors disabled:opacity-40"
          >
            Match logo corners
          </button>
          <p className="studio-hud-label !whitespace-normal">
            {cornerRatio !== null
              ? `Logo corner radius ≈ ${Math.round(cornerRatio * 100)}% of its short side.`
              : parsed ? "No rounded corners found in this logo." : "Corner detection needs a vector logo."}
          </p>
        </div>
      ),
    },
  ];

  return (
    <StudioShell
      modeSwitch={modeSwitch}
      subtitle="App icons, avatar and small-size legibility"
      exportDisabled={!logo}
      isExporting={isExporting}
      exportOptions={[
        { label: "All icons (ZIP)", onClick: exportZip },
        { label: "iOS icon 1024", onClick: () => exportSingle("ios", 1024) },
        { label: "Android icon 512", onClick: () => exportSingle("android", 512) },
        { label: "Avatar 400", onClick: () => exportSingle("avatar", 400) },
      ]}
      canvas={canvas}
    >
      {logoSection}

      {logo && (
        <TabbedPanel
          tabs={tabs}
          activeId={activeTab}
          onChange={(tabId) => setActiveTab(tabId as IconAuditTab)}
          headerRight={<SettingsSearch items={searchItems} onNavigate={(item) => setActiveTab(item.tabId as IconAuditTab)} />}
        />
      )}
    </StudioShell>
  );
}
