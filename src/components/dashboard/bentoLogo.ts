import type { FontSpec } from "@/lib/logo-construction/font-match";
// Helpers for the Logo Bento feature: brand colour extraction, cell content
// assignment and SVG export fragments for logo-filled bento cells.

export type CellContent =
  | "empty"
  | "logo"
  | "construction"
  | "logo-inverted"
  | "icon"
  | "wordmark"
  | "palette"
  | "pattern"
  | "lockup"
  | "icons"
  | "sketch"
  | "swatches"
  | "type";

export const CELL_CONTENT_OPTIONS: { id: CellContent; label: string }[] = [
  { id: "lockup", label: "Lockup" },
  { id: "icons", label: "App icons" },
  { id: "sketch", label: "Pencil sketch" },
  { id: "swatches", label: "Swatches" },
  { id: "type", label: "Type specimen" },
  { id: "logo", label: "Logo" },
  { id: "construction", label: "Construction" },
  { id: "logo-inverted", label: "Inverted" },
  { id: "icon", label: "App icon" },
  { id: "wordmark", label: "Wordmark" },
  { id: "palette", label: "Palette" },
  { id: "pattern", label: "Pattern" },
  { id: "empty", label: "Empty" },
];

export interface BrandLogo {
  src: string; // data URL (svg or raster)
  name: string;
  colors: string[]; // extracted hex colours, most prominent first
  /** Set when `src` is the symbol only: the complete logo (symbol + lettering). */
  full?: string;
  /** Set when the logo has lettering: the lettering alone. */
  text?: string;
  /** The part of the logo used for app icons and patterns (never the whole lockup). */
  icon?: string;
  /** Solid-white copies, so no CSS/SVG filter is needed on coloured tiles. */
  iconWhite?: string;
  srcWhite?: string;
  textWhite?: string;
  /** Typeface pairing suggested from the logo's lettering. */
  font?: FontSpec;
}

export interface BrandTheme {
  primary: string;
  dark: string;
  light: string;
  onPrimary: string;
}

// ---------- colour utils ----------

const hex = (n: number) => n.toString(16).padStart(2, "0");
const toHex = (r: number, g: number, b: number) => `#${hex(r)}${hex(g)}${hex(b)}`.toUpperCase();

function parseHex(color: string): [number, number, number] {
  const c = color.replace("#", "");
  return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
}

export function luminance(color: string): number {
  const [r, g, b] = parseHex(color).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function saturation(color: string): number {
  const [r, g, b] = parseHex(color).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const l = (max + min) / 2;
  return l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
}

function distance(a: string, b: string): number {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  return toHex(
    Math.round(r1 + (r2 - r1) * t),
    Math.round(g1 + (g2 - g1) * t),
    Math.round(b1 + (b2 - b1) * t)
  );
}

export function readableOn(bg: string): string {
  return luminance(bg) > 0.45 ? "#111111" : "#FFFFFF";
}

// ---------- loading & extraction ----------

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load logo"));
    img.src = src;
  });
}

/** Pulls the most prominent distinct colours out of a logo image. */
export async function extractLogoColors(src: string, max = 5): Promise<string[]> {
  const img = await loadImage(src);
  const size = 96;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];

  const iw = img.naturalWidth || size;
  const ih = img.naturalHeight || size;
  const scale = Math.min(size / iw, size / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);

  const { data } = ctx.getImageData(0, 0, size, size);
  const buckets = new Map<number, { r: number; g: number; b: number; n: number }>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 160) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.r += r; bucket.g += g; bucket.b += b; bucket.n++;
    } else {
      buckets.set(key, { r, g, b, n: 1 });
    }
  }

  const sorted = [...buckets.values()]
    .sort((a, b) => b.n - a.n)
    .map((v) => toHex(Math.round(v.r / v.n), Math.round(v.g / v.n), Math.round(v.b / v.n)));

  const picked: string[] = [];
  for (const color of sorted) {
    if (picked.every((p) => distance(p, color) > 48)) picked.push(color);
    if (picked.length >= max) break;
  }
  return picked;
}

/** Derives the three working tones used to colour bento cells. */
export function deriveTheme(colors: string[]): BrandTheme {
  const list = colors.length ? colors : ["#111111"];
  // Prefer a saturated, mid-luminance colour as the brand primary.
  const scored = [...list].sort((a, b) => {
    const score = (c: string) => saturation(c) * 2 - Math.abs(luminance(c) - 0.3);
    return score(b) - score(a);
  });
  const primary = saturation(scored[0]) > 0.15 ? scored[0] : list[0];

  const byLum = [...list].sort((a, b) => luminance(a) - luminance(b));
  const darkest = byLum[0];
  const dark = luminance(darkest) < 0.08 ? darkest : mix(primary, "#0B0B0C", 0.82);
  const light = mix(primary, "#F5F4F0", 0.92);

  return { primary, dark, light, onPrimary: readableOn(primary) };
}


// ---------- brand board helpers ----------

export const BOARD_FONT = '"Sora", "Inter", Helvetica, Arial, sans-serif';

/** Dark ink for text on white board tiles (brand dark, never pure black). */
export const boardInk = (theme: BrandTheme) => (luminance(theme.dark) < 0.12 ? theme.dark : "#111111");

/** Up to two flat swatches: brand primary and brand dark, each with a hex label. */
export function boardSwatches(logo: BrandLogo, theme: BrandTheme): { hex: string; name: string }[] {
  const dark = luminance(theme.dark) < 0.12 ? theme.dark : "#111111";
  const list = [{ hex: theme.primary, name: "Primary" }, { hex: dark, name: "Dark" }];
  const extra = logo.colors.find((c) => c !== theme.primary && c !== dark && distance(c, theme.primary) > 60 && distance(c, dark) > 60);
  if (extra) list.push({ hex: extra, name: "Accent" });
  return list;
}

// ---------- auto fill ----------

interface Sized {
  id: string;
  w: number;
  h: number;
}

const AUTO_ORDER: CellContent[] = ["lockup", "swatches", "icons", "sketch", "type", "logo", "construction", "logo-inverted", "palette", "icon", "wordmark", "pattern"];

/** Assigns content to cells: largest cell gets the main logo, then the rest in order. */
export function autoAssignContent<T extends Sized>(cells: T[]): Map<string, CellContent> {
  const result = new Map<string, CellContent>();
  const ordered = [...cells].sort((a, b) => b.w * b.h - a.w * a.h);
  ordered.forEach((cell, i) => {
    if (i < AUTO_ORDER.length) {
      result.set(cell.id, AUTO_ORDER[i]);
    } else {
      result.set(cell.id, i % 3 === 0 ? "logo" : "empty");
    }
  });
  return result;
}

// ---------- cell background ----------

export function cellBackground(content: CellContent, type: string, theme: BrandTheme): string {
  switch (content) {
    case "lockup":
    case "icons":
    case "sketch":
    case "swatches":
    case "type":
      return "#FFFFFF";
    case "logo":
    case "construction":
    case "pattern":
      return theme.light;
    case "logo-inverted":
    case "icon":
      return theme.primary;
    case "wordmark":
      return theme.dark;
    case "palette":
      return theme.light;
    default:
      return type === "empty-dark" ? theme.dark : type === "empty-med" ? theme.primary : theme.light;
  }
}

// ---------- SVG export ----------

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const SVG_DEFS = `    <filter id="logo-white" color-interpolation-filters="sRGB">
      <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0" />
    </filter>`;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}

/** Inner SVG markup for one cell's content (background rect is drawn by the caller). */

const q = (f: string) => `'${f}', ${f === "Playfair Display" ? "Georgia, serif" : "Helvetica, Arial, sans-serif"}`;

/** Type specimen tile: heading face suggested from the logo, with a clean two-column layout. */
export function typeSpecimenSvg(box: { x: number; y: number; width: number; height: number }, logo: BrandLogo, theme: BrandTheme): string {
  const { x, y, width, height } = box;
  const font: FontSpec = logo.font ?? { heading: "Sora", headingWeight: 700, headingName: "Bold", body: "Inter", bodyWeight: 400, bodyName: "Regular", reason: "" };
  const ink = boardInk(theme);
  const pad = Math.min(width, height) * 0.1;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const leftW = innerW * 0.42;
  const gutter = pad * 0.8;
  const rightW = innerW - leftW - gutter;
  const big = Math.min(innerH * 0.5, leftW / 1.15);
  const hFam = q(font.heading);
  const bFam = q(font.body);
  const rx = x + pad + leftW + gutter;
  // fit each specimen line to the column (caps average ~0.7em, lowercase ~0.56em)
  const fsCaps = Math.max(5, Math.min(rightW / (13 * 0.72), innerH / 9));
  const fsLow = Math.max(5, Math.min(rightW / (13 * 0.58), innerH / 9));
  const lh = Math.min(fsCaps * 1.55, innerH / 5.2);
  const top = y + pad;
  const small = Math.max(5.5, Math.min(innerW * 0.05, 10));
  const lines = [
    { t: "ABCDEFGHIJKLM", fs: fsCaps, f: hFam, w: font.headingWeight, o: 1 },
    { t: "NOPQRSTUVWXYZ", fs: fsCaps, f: hFam, w: font.headingWeight, o: 1 },
    { t: "abcdefghijklm", fs: fsLow, f: hFam, w: Math.max(300, font.headingWeight - 200), o: 0.8 },
    { t: "0123456789", fs: fsLow, f: bFam, w: font.bodyWeight, o: 0.8 },
  ];
  const col = lines.map((l, i) =>
    `<text x="${rx.toFixed(2)}" y="${(top + l.fs * 0.9 + i * lh).toFixed(2)}" fill="${ink}" opacity="${l.o}" font-family="${l.f}" font-weight="${l.w}" font-size="${l.fs.toFixed(2)}">${l.t}</text>`).join("\n    ");
  const sample = `<text x="${rx.toFixed(2)}" y="${(y + y * 0 + height - pad - small * 0.2).toFixed(2)}" fill="${ink}" opacity="0.55" font-family="${bFam}" font-weight="${font.bodyWeight}" font-size="${(small * 0.9).toFixed(2)}">${esc(font.body)} ${esc(font.bodyName)} for text</text>`;
  return `<text x="${(x + pad).toFixed(2)}" y="${(top + big * 0.78).toFixed(2)}" fill="${ink}" font-family="${hFam}" font-weight="${font.headingWeight}" font-size="${big.toFixed(2)}">Aa</text>
    <text x="${(x + pad).toFixed(2)}" y="${(y + height - pad - small * 1.5).toFixed(2)}" fill="${ink}" font-family="${hFam}" font-weight="${font.headingWeight}" font-size="${small.toFixed(2)}">${esc(font.heading)}</text>
    <text x="${(x + pad).toFixed(2)}" y="${(y + height - pad - small * 0.2).toFixed(2)}" fill="${ink}" opacity="0.55" font-family="${hFam}" font-weight="400" font-size="${(small * 0.9).toFixed(2)}">${esc(font.headingName)}</text>
    ${col}
    ${sample}`;
}

export function cellContentSvg(
  id: string,
  content: CellContent,
  box: Box,
  logo: BrandLogo,
  theme: BrandTheme,
  brandName: string,
  constructionSrc?: string | null,
  sketchSrc?: string | null
): string {
  const { x, y, width, height } = box;
  const src = esc(logo.src);
  const clip = `clip-${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const clipDef = `<clipPath id="${clip}"><rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${width.toFixed(2)}" height="${height.toFixed(2)}" rx="${box.radius}" ry="${box.radius}" /></clipPath>`;

  const centeredImage = (scale: number, white = false) => {
    const s = Math.min(width, height) * scale;
    const ix = x + (width - s) / 2;
    const iy = y + (height - s) / 2;
    const href = white && logo.srcWhite ? esc(logo.srcWhite) : src;
    return `<image href="${href}" x="${ix.toFixed(2)}" y="${iy.toFixed(2)}" width="${s.toFixed(2)}" height="${s.toFixed(2)}" preserveAspectRatio="xMidYMid meet"${white && !logo.srcWhite ? ' filter="url(#logo-white)"' : ""} />`;
  };

  switch (content) {
    case "lockup": {
      if (logo.text && logo.full) {
        const pad = Math.min(width, height) * 0.14;
        return `<image href="${logo.full}" x="${(x + pad).toFixed(2)}" y="${(y + pad).toFixed(2)}" width="${(width - pad * 2).toFixed(2)}" height="${(height - pad * 2).toFixed(2)}" preserveAspectRatio="xMidYMid meet" />`;
      }
      const iconH = Math.min(height * 0.42, width * 0.3);
      const fs = Math.min(iconH * 0.9, (width * 0.6) / Math.max(brandName.length * 0.62, 1));
      const gap = iconH * 0.28;
      const textW = fs * 0.6 * brandName.length;
      const total = iconH + gap + textW;
      const sx = x + (width - total) / 2;
      return `<image href="${src}" x="${sx.toFixed(2)}" y="${(y + (height - iconH) / 2).toFixed(2)}" width="${iconH.toFixed(2)}" height="${iconH.toFixed(2)}" preserveAspectRatio="xMidYMid meet" />
    <text x="${(sx + iconH + gap).toFixed(2)}" y="${(y + height / 2).toFixed(2)}" fill="${boardInk(theme)}" font-family='${BOARD_FONT}' font-weight="700" font-size="${fs.toFixed(2)}" letter-spacing="${(-fs * 0.03).toFixed(2)}" dominant-baseline="central">${esc(brandName)}</text>`;
    }
    case "icons": {
      const s = Math.min(height * 0.62, width * 0.4);
      const gap = s * 0.18;
      const ix = x + (width - (s * 2 + gap)) / 2;
      const iy = y + (height - s) / 2;
      const r = (s * 0.24).toFixed(2);
      const iconSrc = esc(logo.icon ?? logo.src);
      const iconWhite = esc(logo.iconWhite ?? logo.icon ?? logo.src);
      const inner = (ox: number, white: boolean) =>
        `<image href="${white ? iconWhite : iconSrc}" x="${(ox + s * 0.2).toFixed(2)}" y="${(iy + s * 0.2).toFixed(2)}" width="${(s * 0.6).toFixed(2)}" height="${(s * 0.6).toFixed(2)}" preserveAspectRatio="xMidYMid meet"${white && !logo.iconWhite ? ' filter="url(#logo-white)"' : ""} />`;
      return `<rect x="${ix.toFixed(2)}" y="${iy.toFixed(2)}" width="${s.toFixed(2)}" height="${s.toFixed(2)}" rx="${r}" fill="${theme.primary}" />
    ${inner(ix, luminance(theme.primary) < 0.6)}
    <rect x="${(ix + s + gap).toFixed(2)}" y="${iy.toFixed(2)}" width="${s.toFixed(2)}" height="${s.toFixed(2)}" rx="${r}" fill="${boardInk(theme)}" />
    ${inner(ix + s + gap, true)}`;
    }
    case "sketch": {
      if (!sketchSrc) return centeredImage(0.55);
      const pad = Math.min(width, height) * 0.08;
      return `<image href="${esc(sketchSrc)}" x="${(x + pad).toFixed(2)}" y="${(y + pad).toFixed(2)}" width="${(width - pad * 2).toFixed(2)}" height="${(height - pad * 2).toFixed(2)}" preserveAspectRatio="xMidYMid meet" />`;
    }
    case "swatches": {
      const sw = boardSwatches(logo, theme);
      const pad = Math.min(width, height) * 0.08;
      const iw = width - pad * 2;
      const ih = height - pad * 2;
      const cw = (iw - pad * (sw.length - 1)) / sw.length;
      return sw.map((c, i) => {
        const cx = x + pad + i * (cw + pad);
        const fs = Math.max(7, Math.min(cw * 0.16, 12));
        return `<rect x="${cx.toFixed(2)}" y="${(y + pad).toFixed(2)}" width="${cw.toFixed(2)}" height="${ih.toFixed(2)}" rx="${(pad * 0.5).toFixed(2)}" fill="${c.hex}" />
    <text x="${(cx + fs).toFixed(2)}" y="${(y + pad + ih - fs * 1.2).toFixed(2)}" fill="${readableOn(c.hex)}" font-family='${BOARD_FONT}' font-weight="600" font-size="${fs.toFixed(2)}">${c.hex}</text>`;
      }).join("\n    ");
    }
    case "type":
      return typeSpecimenSvg(box, logo, theme);
    case "logo":
      return centeredImage(0.55);
    case "construction": {
      if (!constructionSrc) return centeredImage(0.55);
      const pad = Math.min(width, height) * 0.06;
      return `<image href="${esc(constructionSrc)}" x="${(x + pad).toFixed(2)}" y="${(y + pad).toFixed(2)}" width="${(width - pad * 2).toFixed(2)}" height="${(height - pad * 2).toFixed(2)}" preserveAspectRatio="xMidYMid meet" />`;
    }
    case "logo-inverted":
      return centeredImage(0.5, true);
    case "icon": {
      const s = Math.min(width, height) * 0.5;
      const ix = x + (width - s) / 2;
      const iy = y + (height - s) / 2;
      return `<rect x="${ix.toFixed(2)}" y="${iy.toFixed(2)}" width="${s.toFixed(2)}" height="${s.toFixed(2)}" rx="${(s * 0.22).toFixed(2)}" fill="#FFFFFF" />
    <image href="${esc(logo.icon ?? logo.src)}" x="${(ix + s * 0.18).toFixed(2)}" y="${(iy + s * 0.18).toFixed(2)}" width="${(s * 0.64).toFixed(2)}" height="${(s * 0.64).toFixed(2)}" preserveAspectRatio="xMidYMid meet" />`;
    }
    case "wordmark": {
      if (logo.text) {
        const pad = Math.min(width, height) * 0.2;
        return `<image href="${logo.textWhite ?? logo.text}" x="${(x + pad).toFixed(2)}" y="${(y + pad).toFixed(2)}" width="${(width - pad * 2).toFixed(2)}" height="${(height - pad * 2).toFixed(2)}" preserveAspectRatio="xMidYMid meet"${logo.textWhite ? "" : ' filter="url(#logo-white)"'} />`;
      }
      const size = Math.max(8, Math.min(height * 0.28, (width * 1.6) / Math.max(brandName.length, 1)));
      return `<text x="${(x + width / 2).toFixed(2)}" y="${(y + height / 2).toFixed(2)}" fill="${theme.light}" font-family="Inter, Helvetica, Arial, sans-serif" font-weight="700" font-size="${size.toFixed(2)}" text-anchor="middle" dominant-baseline="central">${esc(brandName)}</text>`;
    }
    case "palette": {
      const colors = logo.colors.length ? logo.colors : [theme.primary];
      const horizontal = width >= height;
      const parts = colors.map((c, i) => {
        if (horizontal) {
          const w = width / colors.length;
          return `<rect x="${(x + i * w).toFixed(2)}" y="${y.toFixed(2)}" width="${(w + 0.5).toFixed(2)}" height="${height.toFixed(2)}" fill="${c}" />`;
        }
        const h = height / colors.length;
        return `<rect x="${x.toFixed(2)}" y="${(y + i * h).toFixed(2)}" width="${width.toFixed(2)}" height="${(h + 0.5).toFixed(2)}" fill="${c}" />`;
      });
      return `<defs>${clipDef}</defs><g clip-path="url(#${clip})">${parts.join("")}</g>`;
    }
    case "pattern": {
      const tile = Math.max(16, Math.min(width, height) / 4);
      const pid = `pat-${clip}`;
      return `<defs>${clipDef}<pattern id="${pid}" patternUnits="userSpaceOnUse" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${tile.toFixed(2)}" height="${tile.toFixed(2)}"><image href="${esc(logo.icon ?? logo.src)}" x="${(tile * 0.25).toFixed(2)}" y="${(tile * 0.25).toFixed(2)}" width="${(tile * 0.5).toFixed(2)}" height="${(tile * 0.5).toFixed(2)}" opacity="0.18" preserveAspectRatio="xMidYMid meet" /></pattern></defs>
    <rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${width.toFixed(2)}" height="${height.toFixed(2)}" fill="url(#${pid})" clip-path="url(#${clip})" />`;
    }
    default:
      return "";
  }
}
