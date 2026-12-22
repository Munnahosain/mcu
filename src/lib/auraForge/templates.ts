import { ENGINE_MAP } from "./engines";
import { COMMON_PARAMS, Param } from "./core";

export type Template = { id: string; name: string; engine: string; values: Record<string, number>; palette?: string; premium?: boolean };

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

// Voronoi
T("voronoi", "Stained Glass", { hue: 210, harmony: 3, sat: 75, light: 48, cells: 34, relax: 1, gap: 2.5, shade: 30 });
T("voronoi", "Cracked Earth", { hue: 28, harmony: 0, sat: 45, light: 52, cells: 48, relax: 0, gap: 3, shade: 45 });
T("voronoi", "Crystal Shards", { hue: 190, harmony: 1, sat: 70, light: 55, cells: 22, relax: 0, gap: 0.5, shade: 50 });
T("voronoi", "Soft Cells", { hue: 330, harmony: 1, sat: 55, light: 76, cells: 18, relax: 3, gap: 0, shade: 15 });
T("voronoi", "Neon Mosaic", { hue: 285, harmony: 4, sat: 92, light: 46, cells: 58, relax: 2, gap: 1.5, shade: 35 });
T("voronoi", "Leaf Veins", { hue: 120, harmony: 1, sat: 55, light: 42, cells: 40, relax: 2, gap: 2, shade: 25 });
// Isometric
T("isometric", "Cube Field", { hue: 220, harmony: 1, sat: 70, light: 52, size: 80, fill: 100, mix: 60, depth: 35 });
T("isometric", "Sparse Blocks", { hue: 15, harmony: 4, sat: 80, light: 58, size: 110, fill: 45, mix: 80, depth: 30 });
T("isometric", "Tiny Cubes", { hue: 170, harmony: 1, sat: 65, light: 50, size: 42, fill: 90, mix: 40, depth: 25 });
T("isometric", "Mono Stack", { hue: 250, harmony: 0, sat: 50, light: 44, size: 70, fill: 100, mix: 100, depth: 45 });
T("isometric", "Candy Blocks", { hue: 340, harmony: 3, sat: 85, light: 66, size: 96, fill: 80, mix: 90, depth: 20 });
T("isometric", "Giant Cubes", { hue: 40, harmony: 1, sat: 75, light: 55, size: 160, fill: 100, mix: 70, depth: 40 });
// Marble
T("marble", "Classic Marble", { hue: 215, harmony: 0, sat: 18, light: 72, bands: 8, turb: 6, warp: 160, veins: 55, angle: 30 });
T("marble", "Ink in Water", { hue: 260, harmony: 2, sat: 70, light: 45, bands: 6, turb: 4.5, warp: 260, veins: 0, angle: 80 });
T("marble", "Liquid Gold", { hue: 42, harmony: 1, sat: 80, light: 56, bands: 10, turb: 7, warp: 200, veins: 25, angle: 150 });
T("marble", "Jade Flow", { hue: 155, harmony: 1, sat: 55, light: 48, bands: 9, turb: 5, warp: 220, veins: 35, angle: 200 });
T("marble", "Rose Quartz", { hue: 345, harmony: 1, sat: 45, light: 78, bands: 12, turb: 8, warp: 150, veins: 30, angle: 110 });
T("marble", "Psychedelic Swirl", { hue: 300, harmony: 3, sat: 90, light: 52, bands: 16, turb: 9, warp: 330, veins: 0, angle: 60 });
// Swirl
T("swirl", "Vortex", { hue: 235, harmony: 1, sat: 75, light: 46, arms: 4, turns: 3, curve: 1, width: 55 });
T("swirl", "Spiral Galaxy", { hue: 270, harmony: 4, sat: 80, light: 34, arms: 2, turns: 2, curve: 0.8, width: 40 });
T("swirl", "Candy Twist", { hue: 345, harmony: 4, sat: 85, light: 68, arms: 6, turns: 2, curve: 1.1, width: 75 });
T("swirl", "Hypno Rings", { hue: 190, harmony: 2, sat: 80, light: 50, arms: 8, turns: 6, curve: 1, width: 50 });
T("swirl", "Shell", { hue: 28, harmony: 1, sat: 60, light: 62, arms: 1, turns: 4, curve: 0.7, width: 60 });
T("swirl", "Corner Whirl", { hue: 160, harmony: 3, sat: 70, light: 50, arms: 5, turns: 3, curve: 1.2, width: 55, cx: 15, cy: 20 });
// Warped grid
T("gridwarp", "Silk Grid", { hue: 200, harmony: 1, sat: 65, light: 55, lines: 36, warp: 14, freq: 2, line: 1.5, cross: 0 });
T("gridwarp", "Fabric", { hue: 320, harmony: 1, sat: 60, light: 60, lines: 28, warp: 18, freq: 2.4, line: 3, cross: 1 });
T("gridwarp", "Wire Terrain", { hue: 150, harmony: 0, sat: 70, light: 48, lines: 50, warp: 28, freq: 1.6, line: 1.2, cross: 0 });
T("gridwarp", "Neon Net", { hue: 280, harmony: 3, sat: 95, light: 52, lines: 22, warp: 20, freq: 3, line: 2.4, cross: 1 });
T("gridwarp", "Heat Waves", { hue: 12, harmony: 1, sat: 85, light: 55, lines: 60, warp: 10, freq: 4.5, line: 2, cross: 0 });
T("gridwarp", "Ripple Lines", { hue: 215, harmony: 4, sat: 70, light: 50, lines: 16, warp: 34, freq: 1.2, line: 5, cross: 0 });
// Line halftone
T("halftone", "Line Fade", { hue: 235, harmony: 0, sat: 70, light: 46, lines: 40, thick: 80, freq: 1.5, mix: 55 });
T("halftone", "Scanline Glow", { hue: 175, harmony: 1, sat: 80, light: 52, lines: 70, thick: 60, freq: 3, mix: 25 });
T("halftone", "Vinyl", { hue: 20, harmony: 1, sat: 60, light: 40, lines: 28, thick: 90, freq: 2, mix: 80 });
T("halftone", "Waveform", { hue: 300, harmony: 4, sat: 85, light: 55, lines: 24, thick: 70, freq: 5.5, mix: 10 });
T("halftone", "Soft Ribs", { hue: 340, harmony: 1, sat: 50, light: 74, lines: 18, thick: 85, freq: 1.2, mix: 60 });
T("halftone", "Dense Print", { hue: 220, harmony: 2, sat: 75, light: 42, lines: 86, thick: 75, freq: 3.8, mix: 40 });
// Confetti
T("confetti", "Memphis", { hue: 12, harmony: 3, sat: 88, light: 58, count: 60, size: 38, variety: 8, line: 6 });
T("confetti", "Party", { hue: 330, harmony: 4, sat: 90, light: 62, count: 110, size: 26, variety: 5, line: 4 });
T("confetti", "Bold Shapes", { hue: 45, harmony: 3, sat: 85, light: 56, count: 22, size: 80, variety: 4, line: 10 });
T("confetti", "Squiggle Pop", { hue: 200, harmony: 4, sat: 80, light: 55, count: 48, size: 42, variety: 8, line: 5 });
T("confetti", "Pastel Sprinkles", { hue: 280, harmony: 1, sat: 55, light: 80, count: 130, size: 20, variety: 3, line: 3 });
T("confetti", "Geometric Pop", { hue: 170, harmony: 3, sat: 70, light: 50, count: 40, size: 56, variety: 4, line: 7 });
// Bokeh
T("bokeh", "Night Lights", { hue: 38, harmony: 1, sat: 85, light: 30, count: 38, size: 70, soft: 5, ring: 20, opacity: 60 });
T("bokeh", "Dreamy Orbs", { hue: 310, harmony: 1, sat: 60, light: 70, count: 26, size: 100, soft: 8, ring: 10, opacity: 45 });
T("bokeh", "Soda Bubbles", { hue: 190, harmony: 1, sat: 70, light: 58, count: 50, size: 55, soft: 2, ring: 70, opacity: 70 });
T("bokeh", "Festival", { hue: 20, harmony: 4, sat: 90, light: 45, count: 60, size: 60, soft: 6, ring: 35, opacity: 65 });
T("bokeh", "Frost Dots", { hue: 215, harmony: 0, sat: 50, light: 75, count: 30, size: 80, soft: 3, ring: 50, opacity: 40 });
// Zigzag
T("zigzag", "Mountain Range", { hue: 225, harmony: 1, sat: 60, light: 40, layers: 8, amp: 12, teeth: 9, spread: 80, jitter: 60 });
T("zigzag", "Chevron Stack", { hue: 12, harmony: 4, sat: 80, light: 56, layers: 10, amp: 6, teeth: 14, spread: 90, jitter: 0 });
T("zigzag", "Saw Teeth", { hue: 170, harmony: 3, sat: 70, light: 50, layers: 5, amp: 14, teeth: 20, spread: 60, jitter: 20 });
T("zigzag", "Peaks at Dusk", { hue: 340, harmony: 1, sat: 70, light: 45, layers: 7, amp: 16, teeth: 6, spread: 85, jitter: 70 });
T("zigzag", "Fine Zigzag", { hue: 45, harmony: 1, sat: 75, light: 60, layers: 12, amp: 3, teeth: 34, spread: 70, jitter: 5 });


/* ------------------------------------------------------------ Premium set */
const premium: Template[] = [];
let pn = 0;
function PT(engine: string, name: string, palette: string, o: Record<string, number> = {}) {
  pn += 1;
  premium.push({ id: `p${String(pn).padStart(2, "0")}`, name, engine, palette, premium: true, values: { grain: 26, ...o } });
}
PT("silk", "Satin Night", "obsidian", { folds: 5, light: 60 });
PT("silk", "Silk Ivory", "ivory", { folds: 4, light: 45, blur: 22, grain: 16 });
PT("silk", "Champagne Fold", "champagne", { folds: 6, light: 70, flow: 65 });
PT("silk", "Rose Satin", "rose", { folds: 5, light: 50, blur: 24, grain: 14 });
PT("lightleak", "Ember Leak", "ember", { bands: 3, tilt: 20 });
PT("lightleak", "Dusk Leak", "dusk", { bands: 2, width: 34, tilt: -16 });
PT("lightleak", "Cold Leak", "midnight", { bands: 3, width: 22, tilt: 26, intensity: 80 });
PT("arc", "Halo", "obsidian", { x: 50, y: 112, size: 90, glow: 95, thick: 7, fill: 65 });
PT("arc", "Eclipse Ring", "ember", { x: 70, y: 40, size: 55, thick: 8, rings: 1, fill: 60 });
PT("arc", "Blue Halo", "midnight", { x: 50, y: 100, size: 100, rings: 3, thick: 4 });
PT("arc", "Aurora Arc", "aurora", { x: 30, y: 105, size: 85, rings: 2, glow: 80 });
PT("horizon", "Planet Rise", "midnight", { height: 32, glow: 75 });
PT("horizon", "Ember Horizon", "ember", { height: 26, width: 150, glow: 85 });
PT("horizon", "Violet Limb", "violet", { height: 40, tilt: -4, width: 100 });
PT("horizon", "Glacier Dawn", "glacier", { height: 30, glow: 60, limb: 45, stars: 0 });
PT("flowlines", "Line Veil", "obsidian", { lines: 52, amp: 24 });
PT("flowlines", "Gold Threads", "champagne", { lines: 40, amp: 30, thick: 1 });
PT("flowlines", "Aurora Lines", "aurora", { lines: 64, amp: 20, glow: 60 });
PT("flowlines", "Violet Strands", "violet", { lines: 36, amp: 34, thick: 1.6 });
PT("grainient", "Grain Dusk", "dusk", { grain: 48 });
PT("grainient", "Sage Haze", "sage", { grain: 40, blobs: 4 });
PT("grainient", "Sand Bloom", "sand", { grain: 42, blobs: 3, size: 70 });
PT("grainient", "Solar Grain", "solar", { grain: 50, blobs: 5 });
PT("grainient", "Glacier Mist", "glacier", { grain: 36, blobs: 4, distort: 60 });
PT("reeded", "Reeded Violet", "violet", { columns: 56, grain: 20 });
PT("reeded", "Reeded Sand", "sand", { columns: 40, strength: 48, grain: 18 });
PT("reeded", "Reeded Ember", "ember", { columns: 70, strength: 62 });
PT("reeded", "Reeded Mono", "mono", { columns: 48, strength: 40, grain: 14 });
PT("dunes", "Dune Sand", "sand", { layers: 5, haze: 40 });
PT("dunes", "Dusk Dunes", "dusk", { layers: 6, sun: 70 });
PT("dunes", "Sage Hills", "sage", { layers: 5, height: 26, grain: 18 });
PT("dunes", "Night Ridge", "midnight", { layers: 7, height: 34, sun: 25 });
PT("spotlight", "Stage", "graphite", { beams: 2 });
PT("spotlight", "Gold Spot", "champagne", { beams: 1, width: 40 });
PT("spotlight", "Blue Beam", "midnight", { beams: 3, width: 24 });
PT("orbit", "Orbit", "obsidian", { rings: 8 });
PT("orbit", "Gold Orbit", "champagne", { rings: 10, tilt: 70, size: 80 });
PT("orbit", "Aurora Orbit", "aurora", { rings: 6, tilt: 52, sphere: 70 });
PT("paper", "Ivory Paper", "ivory", { grain: 10 });
PT("paper", "Graphite Stone", "graphite", { scale: 4, depth: 5, grain: 14 });
PT("paper", "Rose Paper", "rose", { grain: 10, soft: 60 });
PT("paper", "Sage Paper", "sage", { scale: 10, depth: 2.5, grain: 12 });

/* Classic templates get a curated palette that matches their original mood, so they share the premium finish. */
const DARK_HUES: [string, number][] = [["obsidian", 225], ["midnight", 220], ["ember", 15], ["dusk", 310], ["champagne", 42], ["aurora", 170], ["violet", 265], ["forest", 145]];
const LIGHT_HUES: [string, number][] = [["ivory", 40], ["sand", 30], ["sage", 110], ["glacier", 205], ["rose", 350], ["solar", 45]];
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
for (const t of list) {
  const hue = t.values.hue ?? 220;
  const light = t.values.light ?? 50;
  const table = light < 55 ? DARK_HUES : LIGHT_HUES;
  t.palette = table.reduce((best, cur) => (hueGap(cur[1], hue) < hueGap(best[1], hue) ? cur : best))[0];
}

export const TEMPLATES: Template[] = [...premium, ...list];
export const TEMPLATE_MAP: Record<string, Template> = Object.fromEntries(TEMPLATES.map((t) => [t.id, t]));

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
