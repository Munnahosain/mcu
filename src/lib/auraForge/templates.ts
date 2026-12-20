import { ENGINE_MAP } from "./engines";
import { COMMON_PARAMS, Param } from "./core";

export type Template = { id: string; name: string; engine: string; values: Record<string, number> };

const list: Template[] = [];
let n = 0;
function T(engine: string, name: string, o: Record<string, number> = {}) {
  n += 1;
  list.push({ id: `t${String(n).padStart(2, "0")}`, name, engine, values: o });
}

// Mesh gradient
T("mesh", "Aurora Veil", { hue: 200, harmony: 1, sat: 75, light: 42, blobs: 8, size: 44, blur: 13, grain: 28 });
T("mesh", "Sunset Haze", { hue: 15, harmony: 4, sat: 85, light: 55, blobs: 7, size: 40, blur: 12, grain: 18 });
T("mesh", "Pastel Cloud", { hue: 300, harmony: 1, sat: 55, light: 78, blobs: 9, size: 36, blur: 14, grain: 10 });
T("mesh", "Deep Ocean", { hue: 215, harmony: 0, sat: 80, light: 30, blobs: 6, size: 52, blur: 16, grain: 30 });
T("mesh", "Neon Bloom", { hue: 290, harmony: 3, sat: 95, light: 45, blobs: 6, size: 34, blur: 10, opacity: 95, grain: 22 });
// Liquid
T("liquid", "Molten Glass", { hue: 340, harmony: 4, sat: 80, light: 52, blobs: 4, size: 42, wobble: 32, soft: 0 });
T("liquid", "Lava Flow", { hue: 8, harmony: 1, sat: 90, light: 48, blobs: 5, size: 46, wobble: 40, points: 8 });
T("liquid", "Soft Petals", { hue: 330, harmony: 1, sat: 50, light: 80, blobs: 6, size: 30, wobble: 22, soft: 4, grain: 12 });
T("liquid", "Ink Drops", { hue: 250, harmony: 2, sat: 70, light: 36, blobs: 3, size: 50, wobble: 45, points: 9, grain: 26 });
T("liquid", "Mint Blobs", { hue: 160, harmony: 1, sat: 60, light: 66, blobs: 5, size: 38, wobble: 30 });
// Waves
T("waves", "Dune Layers", { hue: 32, harmony: 1, sat: 65, light: 62, layers: 9, amp: 9, freq: 1.8 });
T("waves", "Ocean Swell", { hue: 205, harmony: 0, sat: 70, light: 45, layers: 8, amp: 12, freq: 2.2 });
T("waves", "Midnight Ridges", { hue: 255, harmony: 1, sat: 70, light: 28, layers: 11, amp: 8, freq: 2.8, spread: 90 });
T("waves", "Candy Tide", { hue: 330, harmony: 4, sat: 80, light: 68, layers: 6, amp: 15, freq: 2.6 });
T("waves", "Sound Ripple", { hue: 180, harmony: 1, sat: 75, light: 50, layers: 14, amp: 5, freq: 5.2, spread: 60 });
// Stripes
T("stripes", "Bauhaus Bands", { hue: 12, harmony: 3, sat: 85, light: 55, count: 9, jitter: 80, skew: 35 });
T("stripes", "Candy Stripes", { hue: 340, harmony: 4, sat: 80, light: 70, count: 22, jitter: 15, skew: 60 });
T("stripes", "Retro Sunrise", { hue: 28, harmony: 1, sat: 90, light: 56, count: 7, jitter: 30, skew: 90, gap: 12 });
T("stripes", "Pill Stack", { hue: 220, harmony: 3, sat: 70, light: 55, count: 14, jitter: 50, skew: 25, gap: 30, round: 100 });
T("stripes", "Slate Slices", { hue: 210, harmony: 0, sat: 25, light: 30, count: 18, jitter: 90, skew: 125 });
// Tiles
T("tiles", "Pixel Quilt", { hue: 190, harmony: 1, sat: 70, light: 50, size: 70, shape: 0, gap: 3 });
T("tiles", "Triangle Field", { hue: 265, harmony: 4, sat: 70, light: 45, size: 110, shape: 1, gap: 0 });
T("tiles", "Bubble Grid", { hue: 40, harmony: 3, sat: 80, light: 60, size: 90, shape: 2, gap: 8 });
T("tiles", "Diamond Lattice", { hue: 150, harmony: 1, sat: 65, light: 40, size: 100, shape: 3, gap: 4 });
T("tiles", "Soft Squares", { hue: 320, harmony: 1, sat: 55, light: 76, size: 130, shape: 0, gap: 14, round: 35 });
// Topo
T("topo", "Terrain Map", { hue: 140, harmony: 0, sat: 45, light: 55, rings: 30, centers: 2, wobble: 16 });
T("topo", "Night Contours", { hue: 240, harmony: 1, sat: 70, light: 32, rings: 36, centers: 3, wobble: 20, line: 1.5 });
T("topo", "Fingerprint", { hue: 20, harmony: 0, sat: 50, light: 60, rings: 48, centers: 1, wobble: 10, step: 22 });
T("topo", "Neon Isolines", { hue: 175, harmony: 2, sat: 95, light: 50, rings: 22, centers: 2, wobble: 25, line: 3 });
// Dots
T("dots", "Halftone Fade", { hue: 230, harmony: 0, sat: 70, light: 45, spacing: 34, radial: 10 });
T("dots", "Polka Burst", { hue: 345, harmony: 4, sat: 85, light: 58, spacing: 48, radial: 85, fall: 0.8 });
T("dots", "Fine Mist", { hue: 190, harmony: 1, sat: 60, light: 60, spacing: 18, radial: 30, fall: 1.6 });
T("dots", "Comic Pop", { hue: 50, harmony: 3, sat: 95, light: 58, spacing: 52, radial: 50, max: 90 });
// Rays
T("rays", "God Rays", { hue: 45, harmony: 1, sat: 80, light: 60, rays: 26, spread: 120, opacity: 40 });
T("rays", "Sunburst", { hue: 30, harmony: 1, sat: 90, light: 55, rays: 36, spread: 360, cx: 50, cy: 50, opacity: 35 });
T("rays", "Spotlight", { hue: 215, harmony: 0, sat: 60, light: 40, rays: 12, spread: 70, blur: 9, opacity: 45 });
T("rays", "Prism Beams", { hue: 280, harmony: 3, sat: 90, light: 55, rays: 18, spread: 160, cx: 20, cy: -15 });
// Stars
T("stars", "Deep Space", { hue: 250, harmony: 1, sat: 70, light: 22, count: 520, glow: 4, cluster: 45 });
T("stars", "Fireflies", { hue: 85, harmony: 1, sat: 70, light: 30, count: 140, size: 9, glow: 5 });
T("stars", "Snowfall", { hue: 210, harmony: 0, sat: 50, light: 35, count: 260, size: 7, glow: 2, cluster: 0 });
T("stars", "Galaxy Dust", { hue: 300, harmony: 4, sat: 80, light: 26, count: 700, size: 3, glow: 6, cluster: 70 });
// Flow
T("flow", "Silk Threads", { hue: 320, harmony: 1, sat: 70, light: 55, lines: 180, turb: 10, line: 1.1 });
T("flow", "Wind Currents", { hue: 195, harmony: 1, sat: 65, light: 50, lines: 120, turb: 16, steps: 90 });
T("flow", "Magnetic Field", { hue: 260, harmony: 2, sat: 80, light: 45, lines: 220, turb: 22, line: 0.9, scale: 4 });
T("flow", "Neon Strands", { hue: 160, harmony: 3, sat: 95, light: 50, lines: 90, turb: 12, line: 2.6, opacity: 75 });
// Rings
T("rings", "Spiro Bloom", { hue: 270, harmony: 1, sat: 70, light: 55, petals: 18, radius: 26, layers: 2 });
T("rings", "Orbit Rings", { hue: 200, harmony: 4, sat: 70, light: 50, petals: 6, radius: 32, layers: 3, line: 2.4 });
T("rings", "Flower of Life", { hue: 45, harmony: 0, sat: 70, light: 55, petals: 6, radius: 22, layers: 4, line: 1.4, fill: 0 });
T("rings", "Filled Rosette", { hue: 335, harmony: 4, sat: 80, light: 52, petals: 24, radius: 30, layers: 1, fill: 22 });
// Glass
T("glass", "Frosted Panes", { hue: 215, harmony: 1, sat: 70, light: 50, shapes: 6, size: 34, round: 30 });
T("glass", "Crystal Orbs", { hue: 310, harmony: 3, sat: 75, light: 50, shapes: 8, size: 26, round: 100 });
T("glass", "Glass Cards", { hue: 175, harmony: 1, sat: 65, light: 45, shapes: 4, size: 42, round: 22, edge: 80 });
T("glass", "Prism Slabs", { hue: 20, harmony: 4, sat: 80, light: 52, shapes: 9, size: 30, round: 8, opacity: 22 });
// Grain gradient
T("aura", "Grain Glow", { hue: 22, harmony: 1, sat: 85, light: 52, layers: 4, grain: 60 });
T("aura", "Cosmic Grain", { hue: 265, harmony: 4, sat: 80, light: 38, layers: 5, grain: 70, size: 80 });
T("aura", "Dawn Light", { hue: 355, harmony: 1, sat: 75, light: 70, layers: 4, grain: 45, hard: 35 });
T("aura", "Soft Spot", { hue: 190, harmony: 0, sat: 60, light: 60, layers: 3, grain: 35, size: 95 });

export const TEMPLATES: Template[] = list;
export const TEMPLATE_MAP: Record<string, Template> = Object.fromEntries(list.map((t) => [t.id, t]));

export function paramsFor(templateId: string): Param[] {
  const t = TEMPLATE_MAP[templateId];
  const engine = ENGINE_MAP[t.engine];
  return [...engine.params, ...COMMON_PARAMS];
}

/** Template defaults merged over engine/common defaults. */
export function defaultsFor(templateId: string): Record<string, number> {
  const t = TEMPLATE_MAP[templateId];
  const out: Record<string, number> = {};
  for (const p of paramsFor(templateId)) out[p.key] = t.values[p.key] ?? p.def;
  return out;
}
