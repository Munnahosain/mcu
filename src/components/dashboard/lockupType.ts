// Typography helpers for the Lockup view: Google font loading, weight matching
// against the logo's stroke thickness, and canvas-based optical kerning.

export interface LockupFont {
  family: string;
  css: string; // Google Fonts css2 family spec
  min: number;
  max: number;
}

export const LOCKUP_FONTS: LockupFont[] = [
  { family: "Inter", css: "Inter:wght@300..900", min: 300, max: 900 },
  { family: "Manrope", css: "Manrope:wght@300..800", min: 300, max: 800 },
  { family: "DM Sans", css: "DM+Sans:wght@300..900", min: 300, max: 900 },
  { family: "Montserrat", css: "Montserrat:wght@300..900", min: 300, max: 900 },
  { family: "Poppins", css: "Poppins:wght@300;400;500;600;700;800;900", min: 300, max: 900 },
  { family: "Space Grotesk", css: "Space+Grotesk:wght@300..700", min: 300, max: 700 },
  { family: "Sora", css: "Sora:wght@300..800", min: 300, max: 800 },
  { family: "Playfair Display", css: "Playfair+Display:wght@400..900", min: 400, max: 900 },
];

const LINK_ID = "bento-lockup-fonts";

export function ensureLockupFonts() {
  if (typeof document === "undefined" || document.getElementById(LINK_ID)) return;
  const link = document.createElement("link");
  link.id = LINK_ID;
  link.rel = "stylesheet";
  link.crossOrigin = "anonymous";
  link.href = `https://fonts.googleapis.com/css2?${LOCKUP_FONTS.map((f) => `family=${f.css}`).join("&")}&display=swap`;
  document.head.appendChild(link);
}

export async function waitForFont(family: string, weight: number, sample: string) {
  try {
    await document.fonts.load(`${weight} 64px "${family}"`, sample || "Aa");
  } catch {
    /* fall back to whatever is available */
  }
}

/** Average stroke thickness of the ink in a canvas region (2 × area / perimeter). */
function inkThickness(ctx: CanvasRenderingContext2D, w: number, h: number): number {
  const { data } = ctx.getImageData(0, 0, w, h);
  const ink = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3] > 128;
  let area = 0;
  let edge = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!ink(x, y)) continue;
      area++;
      if (!ink(x - 1, y) || !ink(x + 1, y) || !ink(x, y - 1) || !ink(x, y + 1)) edge++;
    }
  }
  return edge ? (2 * area) / edge : 0;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * Picks the font weight whose stroke thickness at `fontSize` best matches the logo's
 * stroke thickness when the logo is drawn `iconSize` px tall.
 */
export async function matchWeight(logoSrc: string, iconSize: number, font: LockupFont, text: string, fontSize: number): Promise<number> {
  const img = await loadImage(logoSrc);
  const s = Math.max(48, Math.round(iconSize));
  const c1 = document.createElement("canvas");
  c1.width = s;
  c1.height = s;
  const x1 = c1.getContext("2d", { willReadFrequently: true });
  if (!x1) return 400;
  const iw = img.naturalWidth || s, ih = img.naturalHeight || s;
  const k = Math.min(s / iw, s / ih);
  x1.drawImage(img, (s - iw * k) / 2, (s - ih * k) / 2, iw * k, ih * k);
  const logoT = inkThickness(x1, s, s) * (iconSize / s);

  const sample = (text || "Brand").slice(0, 12);
  const c2 = document.createElement("canvas");
  const x2 = c2.getContext("2d", { willReadFrequently: true });
  if (!x2) return 400;
  let best = 400;
  let bestDiff = Infinity;
  for (let wgt = font.min; wgt <= font.max; wgt += 100) {
    await waitForFont(font.family, wgt, sample);
    x2.font = `${wgt} ${fontSize}px "${font.family}"`;
    const w = Math.ceil(x2.measureText(sample).width) + 8;
    c2.width = w;
    c2.height = Math.ceil(fontSize * 1.4);
    x2.font = `${wgt} ${fontSize}px "${font.family}"`;
    x2.textBaseline = "middle";
    x2.fillStyle = "#000";
    x2.fillText(sample, 4, c2.height / 2);
    const diff = Math.abs(inkThickness(x2, c2.width, c2.height) - logoT);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = wgt;
    }
  }
  return best;
}

/**
 * Optical kerning: measures the white space between each letter pair from rendered
 * glyph profiles and nudges pairs towards the average gap. Returns px offsets to
 * apply before each character (index 0 is always 0).
 */
export function opticalKerning(text: string, family: string, weight: number, fontSize: number, tracking: number, strength = 0.7): number[] {
  const chars = [...text];
  const out = new Array(chars.length).fill(0);
  if (chars.length < 2 || typeof document === "undefined") return out;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return out;
  const font = `${weight} ${fontSize}px "${family}"`;
  const h = Math.ceil(fontSize * 1.3);
  const pad = Math.ceil(fontSize * 0.5);
  const cap = fontSize * 0.35; // ignore gaps wider than this (open counters, empty rows)

  const profiles = new Map<string, { adv: number; left: number[]; right: number[] }>();
  const profile = (ch: string) => {
    const cached = profiles.get(ch);
    if (cached) return cached;
    ctx.font = font;
    const adv = ctx.measureText(ch).width;
    canvas.width = Math.ceil(adv + pad * 2);
    canvas.height = h;
    ctx.font = font;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#000";
    ctx.fillText(ch, pad, fontSize);
    const { data } = ctx.getImageData(0, 0, canvas.width, h);
    const left: number[] = [];
    const right: number[] = [];
    for (let y = 0; y < h; y++) {
      let l = -1, r = -1;
      for (let x = 0; x < canvas.width; x++) {
        if (data[(y * canvas.width + x) * 4 + 3] > 100) {
          if (l < 0) l = x;
          r = x;
        }
      }
      left.push(l < 0 ? Infinity : l - pad); // distance from glyph origin to first ink
      right.push(r < 0 ? Infinity : pad + adv - r); // distance from last ink to advance edge
    }
    const p = { adv, left, right };
    profiles.set(ch, p);
    return p;
  };

  const gaps: number[] = [];
  for (let i = 1; i < chars.length; i++) {
    if (chars[i] === " " || chars[i - 1] === " ") {
      gaps.push(NaN);
      continue;
    }
    const a = profile(chars[i - 1]);
    const b = profile(chars[i]);
    let sum = 0;
    let rows = 0;
    for (let y = 0; y < h; y++) {
      const ga = a.right[y], gb = b.left[y];
      if (!isFinite(ga) && !isFinite(gb)) continue;
      const g = Math.min(cap, (isFinite(ga) ? ga : cap) + (isFinite(gb) ? gb : cap) + tracking);
      sum += Math.max(0, g);
      rows++;
    }
    gaps.push(rows ? sum / rows : NaN);
  }

  const valid = gaps.filter((g) => !isNaN(g));
  if (!valid.length) return out;
  const target = valid.reduce((s, g) => s + g, 0) / valid.length;
  const limit = fontSize * 0.12;
  gaps.forEach((g, i) => {
    if (isNaN(g)) return;
    out[i + 1] = Math.max(-limit, Math.min(limit, (target - g) * strength));
  });
  return out;
}
