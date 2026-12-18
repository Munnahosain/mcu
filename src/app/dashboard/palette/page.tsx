"use client";

import NextImage from "next/image";
import { useState, useRef, useEffect, useMemo } from "react";
import StudioWorkspace from "@/components/studio/StudioWorkspace";
import { downloadText, downloadJson } from "@/lib/downloadHelper";
import { UploadCloud, X } from "@/components/ui/icon-compat";
import { itemId, payForDownload } from "@/lib/feature-credits";
import ThemedSelect from "@/components/ui/ThemedSelect";
import { usePersistentState } from "@/lib/usePersistentState";

// --- Helpers ---
function rgbToHex(r: number, g: number, b: number) {
  return "#" + [r, g, b].map(x => {
    const hex = Math.round(x).toString(16);
    return hex.length === 1 ? "0" + hex : hex;
  }).join("").toUpperCase();
}

function rgbToHsl(r: number, g: number, b: number) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100)
  };
}

// Simple K-means algorithm to extract prominent colors
function extractColors(imageData: ImageData, colorCount: number) {
  const data = imageData.data;
  const pixels: number[][] = [];
  
  // Downsample drastically for speed (e.g. step by 16)
  for (let i = 0; i < data.length; i += 4 * 16) {
    const r = data[i], g = data[i+1], b = data[i+2], a = data[i+3];
    // Ignore somewhat transparent or purely white/black (optional, but skipping pure transparent is needed)
    if (a > 125) pixels.push([r, g, b]);
  }

  if (pixels.length === 0) return Array.from({ length: colorCount }).map(() => [0,0,0]);

  // Initialize centroids by picking random pixels
  const centroids = [];
  for (let i = 0; i < colorCount; i++) {
    const randomPixel = pixels[Math.floor(Math.random() * pixels.length)];
    centroids.push(randomPixel ? [...randomPixel] : [...pixels[0]]);
  }

  // Iterate a few times to stabilize
  for (let iter = 0; iter < 10; iter++) {
    const clusters: number[][][] = Array.from({ length: colorCount }, () => []);
    
    // Assign pixels to nearest centroid
    for (const p of pixels) {
      let minDist = Infinity;
      let closestObj = 0;
      for (let c = 0; c < colorCount; c++) {
        const cent = centroids[c];
        const distSq = (p[0] - cent[0])**2 + (p[1] - cent[1])**2 + (p[2] - cent[2])**2;
        if (distSq < minDist) {
          minDist = distSq;
          closestObj = c;
        }
      }
      clusters[closestObj].push(p);
    }
    
    // Recalculate centroids
    for (let c = 0; c < colorCount; c++) {
      if (clusters[c].length === 0) continue;
      const sum = [0, 0, 0];
      for (const p of clusters[c]) {
        sum[0] += p[0]; sum[1] += p[1]; sum[2] += p[2];
      }
      centroids[c] = [
        sum[0] / clusters[c].length,
        sum[1] / clusters[c].length,
        sum[2] / clusters[c].length
      ];
    }
  }

  // Sort by darkness/lightness usually makes nicer palettes
  centroids.sort((a,b) => (b[0]+b[1]+b[2]) - (a[0]+a[1]+a[2]));

  return centroids;
}


interface ExtractedColor {
  r: number; g: number; b: number;
  hex: string;
  hsl: { h: number; s: number; l: number };
}
type SortOrder = "light" | "dark" | "hue" | "saturation";
const SORT_LABELS: Record<SortOrder, string> = { light: "Light to Dark", dark: "Dark to Light", hue: "Hue", saturation: "Saturation" };
const PALETTE_SETTINGS_KEY = "mcustock_palette_settings";

export default function ColorPalettePage() {
  const [sourceFile, setSourceFile] = usePersistentState<File | null>("mcustock_palette_source_file", null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [colorsCount, setColorsCount] = useState<number>(6);
  const [settingsHydrated, setSettingsHydrated] = useState(false);
  const [rawPalette, setPalette] = useState<ExtractedColor[]>([]);
  const [sortOrder, setSortOrder] = useState<SortOrder>("light");
  const palette = useMemo(() => {
    const list = [...rawPalette];
    if (sortOrder === "light") list.sort((a, b) => b.hsl.l - a.hsl.l);
    else if (sortOrder === "dark") list.sort((a, b) => a.hsl.l - b.hsl.l);
    else if (sortOrder === "hue") list.sort((a, b) => a.hsl.h - b.hsl.h);
    else list.sort((a, b) => b.hsl.s - a.hsl.s);
    return list;
  }, [rawPalette, sortOrder]);
  const [pickedColor, setPickedColor] = useState<ExtractedColor | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(PALETTE_SETTINGS_KEY));
      if (Number.isInteger(saved) && saved >= 2 && saved <= 12) setColorsCount(saved);
    } catch {
    } finally {
      setSettingsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!settingsHydrated) return;
    try {
      localStorage.setItem(PALETTE_SETTINGS_KEY, String(colorsCount));
    } catch {
    }
  }, [colorsCount, settingsHydrated]);

  const processImage = (src: string, colorCount: number) => {
    setIsProcessing(true);
    const img = new Image();
    img.crossOrigin = "Anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      // Scale down image for processing to save memory and time
      const maxDim = 200;
      let w = img.width, h = img.height;
      if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim/w, maxDim/h);
          w = Math.floor(w * ratio);
          h = Math.floor(h * ratio);
      }
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      
      const imgData = ctx.getImageData(0, 0, w, h);
      const centroids = extractColors(imgData, colorCount);
      
      const newPalette = centroids.map(c => {
         const r = Math.round(c[0]), g = Math.round(c[1]), b = Math.round(c[2]);
         return {
             r, g, b, 
             hex: rgbToHex(r, g, b),
             hsl: rgbToHsl(r, g, b)
         };
      });
      setPalette(newPalette);
      setIsProcessing(false);
    };
    img.src = src;
  };

  useEffect(() => {
    if (!sourceFile) {
      setImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(sourceFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [sourceFile]);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith("image/")) return;

    setSourceFile(file);
    setPickedColor(null);
  };

  useEffect(() => {
     if (imagePreview) {
         processImage(imagePreview, colorsCount);
     }
  }, [colorsCount, imagePreview]);

  const copyToClipboard = (text: string, index: number) => {
     navigator.clipboard.writeText(text);
     setCopiedIndex(index);
     setTimeout(() => setCopiedIndex(null), 1500);
  };

  const pickColorNative = async () => {
    if ('EyeDropper' in window) {
      try {
        const eyeDropper = new (window as any).EyeDropper();
        const result = await eyeDropper.open();
        // Result is { sRGBHex: "#ff0000" }
        // We'll trust they picked a color and add it to pickedColor
        const hex = result.sRGBHex.toUpperCase();
        // convert hex back to RGB
        const r = parseInt(hex.slice(1,3), 16);
        const g = parseInt(hex.slice(3,5), 16);
        const b = parseInt(hex.slice(5,7), 16);
        
        setPickedColor({
            r, g, b, hex, hsl: rgbToHsl(r, g, b)
        });
      } catch {
        console.log("EyeDropper canceled");
      }
    } else {
        alert("Your browser doesn't support the EyeDropper API. Please click on the image itself if we implement drawing on canvas!");
    }
  };

  // Click on image to pick color using an invisible canvas
  const handleImageClick = (e: React.MouseEvent<HTMLImageElement>) => {
      if (!imgRef.current || !canvasRef.current) return;
      
      const img = imgRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Make sure canvas matches image size
      if (canvas.width !== img.naturalWidth || canvas.height !== img.naturalHeight) {
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          ctx.drawImage(img, 0, 0);
      }

      // Calculate the scaled click position
      const rect = img.getBoundingClientRect();
      const scaleX = img.naturalWidth / rect.width;
      const scaleY = img.naturalHeight / rect.height;
      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;

      const pixel = ctx.getImageData(x, y, 1, 1).data;
      const r = pixel[0], g = pixel[1], b = pixel[2];
      
      setPickedColor({
          r, g, b, 
          hex: rgbToHex(r, g, b),
          hsl: rgbToHsl(r, g, b)
      });
  };

  const exportAsCSS = async () => {
    if (!(await payForDownload("palette_generation", [itemId(palette.map((c) => c.hex))]))) return;
    const cssVars = palette.map((c, i) => `  --color-${i + 1}: ${c.hex};`).join("\n");
    const css = `:root {\n${cssVars}\n}`;
    navigator.clipboard.writeText(css);
    alert("Palette copied to clipboard as CSS variables!");
  };

  const downloadCssFile = async () => {
    if (!(await payForDownload("palette_generation", [itemId(palette.map((c) => c.hex))]))) return;
    const cssVars = palette.map((c, i) => `  --color-${i + 1}: ${c.hex};`).join("\n");
    const css = `/* MCUSTOCK Color Palette */\n:root {\n${cssVars}\n}`;
    downloadText(css, `palette-${Date.now()}.css`, "text/css;charset=utf-8");
  };

  const downloadJsonFile = async () => {
    if (!(await payForDownload("palette_generation", [itemId(palette.map((c) => c.hex))]))) return;
    downloadJson({ palette, exportedAt: new Date().toISOString() }, `palette-${Date.now()}.json`);
  };

  const downloadSvgSwatches = async () => {
    if (!(await payForDownload("palette_generation", [itemId(palette.map((c) => c.hex))]))) return;
    const swatchWidth = 100;
    const swatchHeight = 120;
    const totalWidth = palette.length * swatchWidth;
    const rects = palette
      .map(
        (c, idx) => `
      <g transform="translate(${idx * swatchWidth}, 0)">
        <rect width="${swatchWidth}" height="${swatchHeight - 30}" fill="${c.hex}" />
        <rect y="${swatchHeight - 30}" width="${swatchWidth}" height="30" fill="#ffffff" />
        <text x="10" y="${swatchHeight - 10}" font-family="monospace" font-size="11" font-weight="bold" fill="#091a16">${c.hex}</text>
      </g>`
      )
      .join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${swatchHeight}" width="${totalWidth}" height="${swatchHeight}">
      ${rects}
    </svg>`;
    downloadText(svg, `palette-swatches-${Date.now()}.svg`, "image/svg+xml;charset=utf-8");
  };

  const hasPalette = palette.length > 0;
  const clearImage = () => { setSourceFile(null); setImagePreview(null); setPalette([]); setPickedColor(null); };

  return (
    <StudioWorkspace
      canvasClassName={!imagePreview ? "studio-empty-canvas" : ""}
      badge={<span className="studio-chip">{sourceFile?.name || "No image"}</span>}
      centerActions={
        <>
          <button type="button" className="studio-hbtn" data-active="true" onClick={() => imagePreview && processImage(imagePreview, colorsCount)} disabled={!imagePreview}>Re-extract</button>
          <button type="button" className="studio-hbtn" onClick={pickColorNative} disabled={!imagePreview}>Pick Color</button>
          <button type="button" className="studio-hbtn" onClick={exportAsCSS} disabled={!hasPalette}>Copy CSS</button>
        </>
      }
      exportOptions={[
        { label: "Copy CSS Variables", onClick: exportAsCSS },
        { label: "Download .CSS File", onClick: downloadCssFile },
        { label: "Download .JSON File", onClick: downloadJsonFile },
        { label: "Download SVG Swatches", onClick: downloadSvgSwatches },
      ]}
      exportDisabled={!hasPalette}
      hudLeft={
        <>
          <span className="hidden text-[12px] font-semibold text-[var(--s-on-surface-variant)] sm:inline">Color Extraction</span>
          <span className="studio-chip studio-mono">{colorsCount} Swatches · K-Means</span>
          {imagePreview ? <span className="studio-mono hidden text-[12px] text-[var(--primary)] sm:inline">Click image to sample pixel</span> : null}
        </>
      }
      hudRight={imagePreview ? <button type="button" className="studio-hbtn" onClick={clearImage}><X className="h-3.5 w-3.5" />Clear image</button> : null}
      inspectorChip="Palette"
      inspector={
        <div className="studio-legacy">
          <section className="space-y-3">
            <span className="studio-section-title block">Extraction</span>
            <div className="flex items-center justify-between gap-3">
              <span className="studio-label">Color Count</span>
              <ThemedSelect
                value={String(colorsCount)}
                onChange={(value) => setColorsCount(Number(value))}
                ariaLabel="Number of colors"
                className="w-32"
                portalMenu
                options={[2, 3, 4, 5, 6, 7, 8].map((count) => ({ value: String(count), label: `${count} Colors` }))}
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="studio-label">Sort Order</span>
              <ThemedSelect
                value={sortOrder}
                onChange={(value) => setSortOrder(value as SortOrder)}
                ariaLabel="Palette sort order"
                className="w-40"
                portalMenu
                options={(Object.keys(SORT_LABELS) as SortOrder[]).map((key) => ({ value: key, label: SORT_LABELS[key] }))}
              />
            </div>
            <button type="button" className="studio-row-btn w-full justify-center" onClick={clearImage} disabled={!sourceFile && !pickedColor}>
              <X className="h-4 w-4" />Clear image and picked color
            </button>
          </section>
          {pickedColor ? (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="studio-section-title">Picked Sample</span>
                <button type="button" className="studio-hbtn !px-2 !py-1" onClick={() => setPickedColor(null)}><X className="h-3 w-3" />Clear</button>
              </div>
              <div className="studio-well flex items-center gap-3 p-3">
                <span className="h-9 w-9 shrink-0 rounded-md border border-[var(--s-outline-variant)]" style={{ backgroundColor: pickedColor.hex }} />
                <div className="studio-mono text-[12px]">
                  <div>{pickedColor.hex}</div>
                  <div className="text-[var(--s-on-surface-variant)]">hsl({pickedColor.hsl.h}, {pickedColor.hsl.s}%, {pickedColor.hsl.l}%)</div>
                </div>
              </div>
              <button type="button" className="studio-row-btn" onClick={() => copyToClipboard(pickedColor.hex, -1)}>{copiedIndex === -1 ? "Copied" : "Copy HEX Value"}</button>
            </section>
          ) : null}
          <section className="space-y-2">
            <span className="studio-section-title block">Export Formats</span>
            <button type="button" className="studio-row-btn flex justify-between" onClick={exportAsCSS} disabled={!hasPalette}><span>Copy CSS Variables</span><span className="studio-mono text-[var(--s-on-surface-variant)]">:root</span></button>
            <button type="button" className="studio-row-btn flex justify-between" onClick={downloadCssFile} disabled={!hasPalette}><span>Download .CSS File</span><span className="studio-mono text-[var(--s-on-surface-variant)]">.css</span></button>
            <button type="button" className="studio-row-btn flex justify-between" onClick={downloadJsonFile} disabled={!hasPalette}><span>Download .JSON File</span><span className="studio-mono text-[var(--s-on-surface-variant)]">.json</span></button>
            <button type="button" className="studio-row-btn flex justify-between" onClick={downloadSvgSwatches} disabled={!hasPalette}><span>Download SVG Swatches</span><span className="studio-mono text-[var(--s-on-surface-variant)]">.svg</span></button>
          </section>
        </div>
      }
      canvas={
        <div className="min-h-[calc(100dvh-170px)] w-full max-w-[1100px] space-y-5 max-lg:min-h-0">
          <canvas ref={canvasRef} className="hidden" />
          {!imagePreview ? (
            <div
              className={`studio-empty-preview flex min-h-[min(52vh,460px)] w-full cursor-pointer flex-col items-center justify-center p-8 text-center transition-colors`}
              data-dragging={isDragging}
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => { e.preventDefault(); setIsDragging(false); handleFiles(e.dataTransfer.files); }}
              onClick={() => fileInputRef.current?.click()}
            >
              <input ref={fileInputRef} type="file" className="hidden" accept="image/*" onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} />
              <UploadCloud className="mb-3 h-8 w-8 text-primary" />
              <h3 className="text-[15px] font-semibold text-[var(--s-on-surface)]">Upload or drop an image</h3>
              <p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">PNG · JPG · WebP</p>
            </div>
          ) : (
            <>
              <div className="relative h-[min(52vh,420px)] w-full overflow-hidden rounded-[10px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)]">
                <NextImage
                  ref={imgRef}
                  src={imagePreview}
                  alt="Uploaded for palette"
                  fill
                  unoptimized
                  onLoad={(e) => {
                    const c = canvasRef.current;
                    if (c && e.currentTarget) {
                      c.width = e.currentTarget.naturalWidth;
                      c.height = e.currentTarget.naturalHeight;
                      const ctx = c.getContext("2d");
                      if (ctx) ctx.drawImage(e.currentTarget, 0, 0);
                    }
                  }}
                  onClick={handleImageClick}
                  className="cursor-crosshair object-contain"
                />
                {isProcessing && (
                  <div className="absolute inset-0 z-20 flex items-center justify-center bg-[var(--s-surface-low)]/80">
                    <span className="studio-mono text-[12px] text-[var(--s-on-surface)]">Extracting Colors…</span>
                  </div>
                )}
                {pickedColor && (
                  <div className="absolute left-3 top-3 z-30 flex items-center gap-3 rounded-[10px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] p-2 pr-4 shadow-lg">
                    <span className="h-9 w-9 rounded-md border border-[var(--s-outline-variant)]" style={{ backgroundColor: pickedColor.hex }} />
                    <div className="flex flex-col">
                      <span className="studio-mono text-[12px] text-[var(--s-on-surface)]">{pickedColor.hex}</span>
                      <span className="text-[12px] text-[var(--s-on-surface-variant)]">Picked Color</span>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[var(--s-on-surface)]">Extracted Palette</span>
                  <span className="studio-mono text-[13px] text-[var(--s-on-surface-variant)]">{SORT_LABELS[sortOrder]}</span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {palette.map((color, i) => (
                    <div key={i} className="overflow-hidden rounded-[10px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)]">
                      <div className="h-20 w-full" style={{ backgroundColor: color.hex }} />
                      <div className="flex items-center justify-between gap-2 p-3">
                        <div className="studio-mono min-w-0 text-[13px]">
                          <div className="text-[var(--s-on-surface)]">{color.hex}</div>
                          <button type="button" className="block max-w-full truncate text-left text-[var(--s-on-surface-variant)]" onClick={() => copyToClipboard(`rgb(${color.r}, ${color.g}, ${color.b})`, i)}>rgb({color.r}, {color.g}, {color.b})</button>
                          <button type="button" className="block max-w-full truncate text-left text-[var(--s-on-surface-variant)]" onClick={() => copyToClipboard(`hsl(${color.hsl.h}, ${color.hsl.s}%, ${color.hsl.l}%)`, i)}>hsl({color.hsl.h}, {color.hsl.s}%, {color.hsl.l}%)</button>
                        </div>
                        <button type="button" className="studio-hbtn shrink-0" onClick={() => copyToClipboard(color.hex, i)}>{copiedIndex === i ? "Copied" : "Copy"}</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      }
    />
  );
}
