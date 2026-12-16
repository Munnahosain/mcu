import type { BackdropType, DepthType, EffectType, PaintMode, TypeboxState, WarpType } from "./types";
import { random, shade } from "./vector";

/** text, background, second, third */
const PALETTES: [string, string, string, string][] = [
  ["#16c784", "#051610", "#a7f3d0", "#0ea5e9"],
  ["#00f2fe", "#041525", "#4facfe", "#f0abfc"],
  ["#ff6b4a", "#1f0904", "#ffb347", "#ffe29a"],
  ["#c084fc", "#17062e", "#f472b6", "#60a5fa"],
  ["#f5c451", "#1c1402", "#f97316", "#fde68a"],
  ["#ccff00", "#0f1c02", "#22d3ee", "#f8fafc"],
  ["#ff007f", "#20030c", "#ffd166", "#7b2ff7"],
  ["#ffffff", "#09090b", "#a1a1aa", "#ef4444"],
  ["#111827", "#f4f1ea", "#dc2626", "#2563eb"],
  ["#1d3557", "#f1faee", "#e63946", "#457b9d"],
  ["#264653", "#fefae0", "#e76f51", "#2a9d8f"],
  ["#6d28d9", "#fdf4ff", "#db2777", "#f59e0b"],
  ["#0f766e", "#ecfeff", "#f97316", "#1e293b"],
  ["#fef3c7", "#7c2d12", "#fbbf24", "#fb7185"],
  ["#f8fafc", "#1e3a8a", "#93c5fd", "#fcd34d"],
  ["#3f2d20", "#e9dcc3", "#a0522d", "#5f7161"],
];

// Maze tiles and rays stay manual: they hide thin lettering.
const STYLES: EffectType[] = ["type", "dither", "line", "slice", "boom", "crack", "waves", "crosshatch", "rings", "mosaic", "lowpoly", "confetti", "pixel"];
const WARPS: WarpType[] = ["none", "none", "none", "wave", "flag", "arch", "bulge", "pinch", "twist", "ripple", "melt", "rough"];
const DEPTHS: DepthType[] = ["none", "none", "shadow", "extrude", "echo", "outline"];
const BACKDROPS: BackdropType[] = ["none", "none", "none", "sunburst", "rings", "dots", "confetti", "blobs"];

/** Mixes two hex colours; `t` is the share of the second. */
function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  return `#${[16, 8, 0]
    .map((shift) => Math.round(((x >> shift) & 255) * (1 - t) + ((y >> shift) & 255) * t).toString(16).padStart(2, "0"))
    .join("")}`;
}

/**
 * A new design recipe for the same artwork. Text, font, artboard and position
 * are kept; the same seed always gives the same design.
 */
export function randomDesign(state: TypeboxState, seed: number, keepColors: boolean): TypeboxState {
  const rand = random(seed);
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
  const between = (min: number, max: number) => Math.round(min + rand() * (max - min));
  // Pattern cells follow the size of the lettering so words stay readable.
  const unit = Math.max(8, Math.min(state.artboardWidth, state.artboardHeight) / 130);

  const [textColor, bgColor, colorB, colorC] = keepColors
    ? [state.color.textColor, state.color.bgColor, state.paint.colorB, state.paint.colorC]
    : pick(PALETTES);
  const activeEffect = pick(STYLES);
  const paintMode: PaintMode =
    state.paint.mode === "source" && state.sourceMode !== "text" ? "source" : pick<PaintMode>(["solid", "solid", "gradient", "gradient", "palette"]);
  const warp = pick(WARPS);
  // Heavy styles with many elements get no heavy depth on top.
  const depth = activeEffect === "type" || activeEffect === "slice" || activeEffect === "crack" ? pick(DEPTHS) : pick<DepthType>(["none", "none", "none", "shadow"]);
  const backdrop = pick(BACKDROPS);

  // Patterns need thick letters to stay readable.
  const fontSize = state.sourceMode === "text" ? Math.max(state.fontSize, Math.round(state.artboardWidth / 6)) : state.fontSize;
  const fontWeight = state.sourceMode === "text" && Number(state.fontWeight) < 700 ? "900" : state.fontWeight;

  const pixelCell = between(unit * 0.8, unit * 1.8);

  return {
    ...state,
    fontSize,
    fontWeight,
    activeEffect,
    color: { ...state.color, textColor, bgColor },
    paint: { mode: paintMode, colorB, colorC, angle: between(0, 11) * 15 },
    dither: {
      shape: pick(["dot", "square", "diamond", "triangle", "hexagon", "star", "cross", "ring"] as const),
      cellSize: between(unit * 0.8, unit * 1.6),
      dotSize: between(85, 125) / 100,
      angle: between(0, 6) * 15,
    },
    line: { thickness: between(unit * 0.4, unit * 0.9), gap: between(unit * 0.2, unit * 0.6), angle: between(0, 11) * 15, offset: between(0, 40), seed: between(0, 999) },
    slice: { pieces: between(6, 22), offset: between(10, unit * 4), mode: pick(["alternate", "random"] as const), seed: between(0, 999) },
    boom: {
      ...state.boom,
      origin: pick(["center", "glyph", "top", "bottom", "left", "right"] as const),
      shape: state.boom.shardSvgContent ? pick(["dot", "square", "triangle", "svg"] as const) : pick(["dot", "square", "triangle"] as const),
      shardSize: between(unit * 0.7, unit * 1.5),
      spread: between(15, 90),
      seed: between(0, 999),
    },
    crack: { pieces: between(14, 60), gap: between(3, 9), scatter: between(0, 22), spread: between(5, 45), seed: between(0, 999) },
    pixel: { cellW: pixelCell, cellH: pixelCell, gap: between(0, 3), shift: between(0, 8), rotate: between(0, 12), fade: between(0, 30), seed: between(0, 999) },
    pattern: {
      size: between(unit * 1.1, unit * 2.2),
      weight: between(45, 80) / 100,
      angle: between(0, 11) * 15,
      variation: between(15, 80),
      seed: between(0, 999),
    },
    warp: { type: warp, amount: between(25, 70) * (rand() > 0.8 && warp !== "pinch" ? -1 : 1), frequency: pick([0.5, 1, 1, 1.5, 2]) },
    depth: {
      type: depth,
      distance: depth === "echo" ? between(8, 22) : depth === "outline" ? between(5, 12) : between(10, 36),
      angle: pick([45, 90, 135, 60, 120]),
      copies: between(2, 4),
      color: depth === "outline" ? colorB : keepColors ? shade(textColor, -0.55) : mix(colorB, bgColor, 0.35),
    },
    backdrop: { type: backdrop, color: mix(bgColor, textColor, 0.14), density: between(2, 7), seed: between(0, 999) },
  };
}
