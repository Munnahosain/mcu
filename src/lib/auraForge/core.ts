export type Rng = () => number;

export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rand = (r: Rng, min: number, max: number) => min + r() * (max - min);
export const randInt = (r: Rng, min: number, max: number) => Math.floor(rand(r, min, max + 1));
export const pick = <T,>(r: Rng, list: readonly T[]) => list[Math.floor(r() * list.length)];
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const f = (n: number) => Math.round(n * 100) / 100;

export type Param = { key: string; label: string; min: number; max: number; step: number; def: number };

/** Controls shared by every template. */
export const COMMON_PARAMS: Param[] = [
  { key: "hue", label: "Hue", min: 0, max: 360, step: 1, def: 220 },
  { key: "harmony", label: "Harmony", min: 0, max: 4, step: 1, def: 1 },
  { key: "sat", label: "Saturation", min: 10, max: 100, step: 1, def: 70 },
  { key: "light", label: "Brightness", min: 8, max: 92, step: 1, def: 50 },
  { key: "angle", label: "Base angle", min: 0, max: 360, step: 1, def: 135 },
  { key: "grain", label: "Grain", min: 0, max: 100, step: 1, def: 20 },
  { key: "vignette", label: "Vignette", min: 0, max: 100, step: 1, def: 0 },
  { key: "grainSize", label: "Grain size", min: 0.4, max: 2.5, step: 0.1, def: 1 },
];

export const HARMONY_NAMES = ["Mono", "Analogous", "Complement", "Triad", "Split"];
const HARMONY_OFFSETS: number[][] = [
  [0, -10, 10, 5, -5],
  [0, 28, -28, 55, -55],
  [0, 180, 12, 192, -12],
  [0, 120, 240, 20, 140],
  [0, 150, 210, 25, 185],
];

export type Palette = { bg1: string; bg2: string; colors: string[]; ink: string };

const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${f(((h % 360) + 360) % 360)},${f(clamp(s, 0, 100))}%,${f(clamp(l, 0, 100))}%,${a})`;

/* ---------- colour helpers ---------- */
export const isHex = (v: string) => /^#[0-9a-f]{6}$/i.test(v);
export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex(r: number, g: number, b: number) {
  const h = (x: number) => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}
export function hexToHsl(hex: string): [number, number, number] {
  const [r0, g0, b0] = hexToRgb(hex);
  const r = r0 / 255;
  const g = g0 / 255;
  const b = b0 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d > 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}
export function hslToHex(h: number, s: number, l: number) {
  const sat = clamp(s, 0, 100) / 100;
  const lig = clamp(l, 0, 100) / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const ch = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex(ch(0) * 255, ch(8) * 255, ch(4) * 255);
}
export const mixHex = (a: string, b: string, t: number) => {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
};
const luminance = (hex: string) => {
  const [r, g, b] = hexToRgb(hex).map((x) => x / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** The 5 colours the hue/harmony controls would produce, as hex (used to seed a custom palette). */
export function seedColors(v: Record<string, number>): string[] {
  const offsets = HARMONY_OFFSETS[clamp(Math.round(v.harmony), 0, 4)];
  return offsets.map((o, i) => hslToHex(((v.hue + o) % 360 + 360) % 360, v.sat - (i % 2) * 8, v.light + (i - 2) * 7));
}

/** Builds the palette from hue/harmony values, or from the user's own hex colours when given. */
export function buildPalette(v: Record<string, number>, custom?: string[] | null, bg?: [string, string] | null): Palette {
  const own = (custom ?? []).filter(isHex);
  if (own.length) {
    const colors: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      const base = own[i % own.length];
      colors.push(i < own.length ? base : mixHex(base, i % 2 ? "#ffffff" : "#000000", 0.18));
    }
    const avg = own.reduce((a, c) => a + luminance(c), 0) / own.length;
    const dark = avg < 0.5;
    const bg1 = dark ? mixHex(own[0], "#000000", 0.6) : mixHex(own[0], "#ffffff", 0.75);
    const bg2 = dark ? mixHex(own[1 % own.length], "#000000", 0.35) : mixHex(own[1 % own.length], "#ffffff", 0.55);
    const b1 = bg && isHex(bg[0]) ? bg[0] : bg1;
    const b2 = bg && isHex(bg[1]) ? bg[1] : bg2;
    return { bg1: b1, bg2: b2, colors, ink: luminance(b1) < 0.5 ? "#ffffff" : "#0b1020" };
  }
  const offsets = HARMONY_OFFSETS[clamp(Math.round(v.harmony), 0, 4)];
  const r = makeRng(Math.round(v.hue * 7 + v.sat * 13 + v.light * 17 + v.harmony * 101));
  const base = v.light;
  const colors = offsets.map((o, i) => hsl(v.hue + o, v.sat - (i % 2) * 8, base + (i - 2) * 7 + rand(r, -4, 4)));
  const dark = base < 45;
  return {
    bg1: hsl(v.hue + offsets[1] * 0.5, v.sat * 0.8, dark ? base * 0.35 : 96 - (100 - base) * 0.15),
    bg2: hsl(v.hue + offsets[2] * 0.5, v.sat * 0.9, dark ? base * 0.6 : 88 - (100 - base) * 0.2),
    colors,
    ink: dark ? "#ffffff" : "#0b1020",
  };
}

export type EngineCtx = { w: number; h: number; v: Record<string, number>; pal: Palette; r: Rng; id: string };
export type Engine = { id: string; name: string; params: Param[]; draw: (c: EngineCtx) => string; defs?: (c: EngineCtx) => string };

/** Smooth closed path through points (Catmull-Rom to Bezier). */
export function smoothClosed(points: [number, number][]) {
  const n = points.length;
  let d = `M${f(points[0][0])},${f(points[0][1])}`;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${f(c1x)},${f(c1y)} ${f(c2x)},${f(c2y)} ${f(p2[0])},${f(p2[1])}`;
  }
  return d + "Z";
}
