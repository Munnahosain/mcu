import {
  AspectRatioId,
  KnitChartState,
  KnitRepeatMode,
  KnitStitchStyle,
  RenderedKnitGeometry,
  RepeatOption,
} from "./types";

export const MIN_GRID_SIZE = 4;
export const MAX_GRID_SIZE = 48;

export const STITCH_CELL_W = 22;
export const STITCH_CELL_H = 22;
export const STITCH_DRAW_H = 25;

export const REPEAT_OPTIONS: RepeatOption[] = [
  { id: "1x1", label: "1×1", x: 1, y: 1 },
  { id: "2x2", label: "2×2", x: 2, y: 2 },
  { id: "3x3", label: "3×3", x: 3, y: 3 },
  { id: "4x4", label: "4×4", x: 4, y: 4 },
  { id: "5x5", label: "5×5", x: 5, y: 5 },
];

export const REPEAT_MODE_OPTIONS: Array<{ id: KnitRepeatMode; label: string }> = [
  { id: "grid", label: "Grid" },
  { id: "half-drop", label: "Half-Drop" },
  { id: "half-brick", label: "Half-Brick" },
];

export const STITCH_STYLE_OPTIONS: Array<{ id: KnitStitchStyle; label: string }> = [
  { id: "tulip", label: "Tulip V" },
  { id: "yarn", label: "Yarn Loops" },
  { id: "cross", label: "Cross-X" },
  { id: "pixel", label: "Chunky" },
];

export const RATIO_OPTIONS: Array<{ id: AspectRatioId; label: string; rw?: number; rh?: number }> = [
  { id: "16:9", label: "16:9", rw: 16, rh: 9 },
  { id: "1:1", label: "1:1", rw: 1, rh: 1 },
  { id: "4:3", label: "4:3", rw: 4, rh: 3 },
  { id: "3:2", label: "3:2", rw: 3, rh: 2 },
  { id: "4:5", label: "4:5", rw: 4, rh: 5 },
  { id: "custom", label: "Custom" },
];

type CubicSegment = {
  c1: [number, number];
  c2: [number, number];
  end: [number, number];
};

type NormalizedLoop = {
  start: [number, number];
  segments: CubicSegment[];
};

const TULIP_STITCH_LOOP: NormalizedLoop = {
  start: [0.5, 0.38],
  segments: [
    { c1: [0.5, 0.18], c2: [0.72, 0.04], end: [0.975, 0.04] },
    { c1: [0.975, 0.18], c2: [0.975, 0.32], end: [0.975, 0.46] },
    { c1: [0.975, 0.735], c2: [0.76, 0.96], end: [0.5, 0.96] },
    { c1: [0.24, 0.96], c2: [0.025, 0.735], end: [0.025, 0.46] },
    { c1: [0.025, 0.32], c2: [0.025, 0.18], end: [0.025, 0.04] },
    { c1: [0.28, 0.04], c2: [0.5, 0.18], end: [0.5, 0.38] },
  ],
};

const LEFT_YARN_LEG: NormalizedLoop = {
  start: [0.07, 0.1],
  segments: [
    { c1: [0.04, 0.42], c2: [0.16, 0.76], end: [0.35, 0.93] },
    { c1: [0.42, 0.98], c2: [0.46, 0.91], end: [0.45, 0.76] },
    { c1: [0.43, 0.5], c2: [0.34, 0.24], end: [0.24, 0.07] },
    { c1: [0.18, -0.01], c2: [0.09, 0.01], end: [0.07, 0.1] },
  ],
};

function mirrorLoopX(loop: NormalizedLoop): NormalizedLoop {
  return {
    start: [1 - loop.start[0], loop.start[1]],
    segments: loop.segments.map((seg) => ({
      c1: [1 - seg.c1[0], seg.c1[1]],
      c2: [1 - seg.c2[0], seg.c2[1]],
      end: [1 - seg.end[0], seg.end[1]],
    })),
  };
}

const RIGHT_YARN_LEG = mirrorLoopX(LEFT_YARN_LEG);

const CROSS_STITCH_ARM_1: NormalizedLoop = {
  start: [0.09, 0.21],
  segments: [
    { c1: [0.07, 0.15], c2: [0.15, 0.07], end: [0.21, 0.09] },
    { c1: [0.44, 0.32], c2: [0.68, 0.56], end: [0.91, 0.79] },
    { c1: [0.93, 0.85], c2: [0.85, 0.93], end: [0.79, 0.91] },
    { c1: [0.56, 0.68], c2: [0.32, 0.44], end: [0.09, 0.21] },
  ],
};

const CROSS_STITCH_ARM_2 = mirrorLoopX(CROSS_STITCH_ARM_1);

const PIXEL_KNIT_LOOP: NormalizedLoop = {
  start: [0.22, 0.08],
  segments: [
    { c1: [0.4, 0.08], c2: [0.6, 0.08], end: [0.78, 0.08] },
    { c1: [0.88, 0.08], c2: [0.93, 0.13], end: [0.93, 0.24] },
    { c1: [0.93, 0.42], c2: [0.93, 0.58], end: [0.93, 0.76] },
    { c1: [0.93, 0.87], c2: [0.88, 0.92], end: [0.78, 0.92] },
    { c1: [0.6, 0.92], c2: [0.4, 0.92], end: [0.22, 0.92] },
    { c1: [0.12, 0.92], c2: [0.07, 0.87], end: [0.07, 0.76] },
    { c1: [0.07, 0.58], c2: [0.07, 0.42], end: [0.07, 0.24] },
    { c1: [0.07, 0.13], c2: [0.12, 0.08], end: [0.22, 0.08] },
  ],
};

export function getStitchLoops(style: KnitStitchStyle = "tulip"): NormalizedLoop[] {
  switch (style) {
    case "yarn":
      return [LEFT_YARN_LEG, RIGHT_YARN_LEG];
    case "cross":
      return [CROSS_STITCH_ARM_1, CROSS_STITCH_ARM_2];
    case "pixel":
      return [PIXEL_KNIT_LOOP];
    case "tulip":
    default:
      return [TULIP_STITCH_LOOP];
  }
}

function getRowStepForStyle(style: KnitStitchStyle = "tulip"): { cellH: number; drawH: number } {
  switch (style) {
    case "cross":
    case "pixel":
      return { cellH: 22, drawH: 22 };
    case "yarn":
      return { cellH: 22, drawH: 24 };
    case "tulip":
    default:
      return { cellH: STITCH_CELL_H, drawH: STITCH_DRAW_H };
  }
}

function fmt(n: number): string {
  return Number(n.toFixed(2)).toString();
}

function fmtEps(n: number): string {
  return n.toFixed(2);
}

export function normalizeHexColor(color: string): string {
  const trimmed = color.trim().toUpperCase();
  if (/^#[0-9A-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9A-F]{3}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  return "#000000";
}

function hexToRgbUnit(hex: string): [number, number, number] {
  const norm = normalizeHexColor(hex);
  const r = parseInt(norm.slice(1, 3), 16) / 255;
  const g = parseInt(norm.slice(3, 5), 16) / 255;
  const b = parseInt(norm.slice(5, 7), 16) / 255;
  return [r, g, b];
}

/**
 * Generates an SVG `d` path string for one complete stitch at (x, y, w, h).
 */
export function buildStitchSvgPath(
  x: number,
  y: number,
  w: number,
  h: number,
  style: KnitStitchStyle = "tulip"
): string {
  const loops = getStitchLoops(style);
  let d = "";
  for (const loop of loops) {
    const sx = x + loop.start[0] * w;
    const sy = y + loop.start[1] * h;
    d += `M${fmt(sx)} ${fmt(sy)}`;
    for (const seg of loop.segments) {
      const x1 = x + seg.c1[0] * w;
      const y1 = y + seg.c1[1] * h;
      const x2 = x + seg.c2[0] * w;
      const y2 = y + seg.c2[1] * h;
      const x3 = x + seg.end[0] * w;
      const y3 = y + seg.end[1] * h;
      d += `C${fmt(x1)} ${fmt(y1)} ${fmt(x2)} ${fmt(y2)} ${fmt(x3)} ${fmt(y3)}`;
    }
    d += "Z";
  }
  return d;
}

/**
 * Generates PostScript vector path operators for one stitch with Y flipped for bottom-left EPS origin.
 */
function buildStitchEpsPath(
  x: number,
  y: number,
  w: number,
  h: number,
  artboardHeight: number,
  style: KnitStitchStyle = "tulip"
): string {
  const loops = getStitchLoops(style);
  let ps = "";
  for (const loop of loops) {
    const sx = x + loop.start[0] * w;
    const sy = artboardHeight - (y + loop.start[1] * h);
    ps += `newpath\n${fmtEps(sx)} ${fmtEps(sy)} moveto\n`;
    for (const seg of loop.segments) {
      const x1 = x + seg.c1[0] * w;
      const y1 = artboardHeight - (y + seg.c1[1] * h);
      const x2 = x + seg.c2[0] * w;
      const y2 = artboardHeight - (y + seg.c2[1] * h);
      const x3 = x + seg.end[0] * w;
      const y3 = artboardHeight - (y + seg.end[1] * h);
      ps += `${fmtEps(x1)} ${fmtEps(y1)} ${fmtEps(x2)} ${fmtEps(y2)} ${fmtEps(x3)} ${fmtEps(y3)} curveto\n`;
    }
    ps += "closepath fill\n";
  }
  return ps;
}

export function createDefaultKnitState(): KnitChartState {
  const cols = 12;
  const rows = 16;
  const bgColor = "#FFFFFF";
  return {
    cols,
    rows,
    cells: new Array(cols * rows).fill(bgColor),
    bgColor,
    palette: [bgColor, "#111111", "#EF4444"],
    activeColor: "#111111",
    mirrorX: false,
    mirrorY: false,
    repeatX: 3,
    repeatY: 3,
    repeatMode: "grid",
    stitchStyle: "tulip",
    stitchGap: 0,
    ratio: "16:9",
    customWidth: 1920,
    customHeight: 1080,
    renderBaseStitches: false,
  };
}

/**
 * Resizes the stitch grid while anchoring from the bottom-left (row 1, col 1).
 */
export function resizeKnitGrid(
  cells: string[],
  oldCols: number,
  oldRows: number,
  newCols: number,
  newRows: number,
  fillColor: string
): string[] {
  const clampedCols = Math.max(MIN_GRID_SIZE, Math.min(MAX_GRID_SIZE, newCols));
  const clampedRows = Math.max(MIN_GRID_SIZE, Math.min(MAX_GRID_SIZE, newRows));
  const next = new Array<string>(clampedCols * clampedRows).fill(fillColor);

  const copyRows = Math.min(oldRows, clampedRows);
  const copyCols = Math.min(oldCols, clampedCols);

  for (let rOffset = 0; rOffset < copyRows; rOffset++) {
    const oldR = oldRows - 1 - rOffset;
    const newR = clampedRows - 1 - rOffset;
    for (let c = 0; c < copyCols; c++) {
      next[newR * clampedCols + c] = cells[oldR * oldCols + c] ?? fillColor;
    }
  }
  return next;
}

/**
 * Flood-fills contiguous matching stitches starting at (startRow, startCol).
 */
export function floodFillCells(
  cells: string[],
  cols: number,
  rows: number,
  startRow: number,
  startCol: number,
  replacementColor: string
): string[] {
  const startIdx = startRow * cols + startCol;
  const targetColor = cells[startIdx];
  if (!targetColor || normalizeHexColor(targetColor) === normalizeHexColor(replacementColor)) {
    return cells;
  }

  const next = [...cells];
  const queue: number[] = [startIdx];
  const visited = new Uint8Array(cols * rows);
  visited[startIdx] = 1;

  while (queue.length > 0) {
    const idx = queue.pop()!;
    next[idx] = replacementColor;
    const r = Math.floor(idx / cols);
    const c = idx % cols;

    const neighbors: Array<[number, number]> = [
      [r - 1, c],
      [r + 1, c],
      [r, c - 1],
      [r, c + 1],
    ];

    for (const [nr, nc] of neighbors) {
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const nIdx = nr * cols + nc;
      if (visited[nIdx]) continue;
      if (normalizeHexColor(next[nIdx]) === normalizeHexColor(targetColor)) {
        visited[nIdx] = 1;
        queue.push(nIdx);
      }
    }
  }
  return next;
}

/**
 * Shifts all stitches toroidally (wrapping seamlessly around edges).
 */
export function shiftKnitCells(
  cells: string[],
  cols: number,
  rows: number,
  dx: number,
  dy: number
): string[] {
  const next = new Array<string>(cols * rows);
  for (let r = 0; r < rows; r++) {
    const srcR = (((r - dy) % rows) + rows) % rows;
    for (let c = 0; c < cols; c++) {
      const srcC = (((c - dx) % cols) + cols) % cols;
      next[r * cols + c] = cells[srcR * cols + srcC];
    }
  }
  return next;
}

/**
 * Flips the entire stitch grid horizontally or vertically.
 */
export function flipKnitCells(
  cells: string[],
  cols: number,
  rows: number,
  axis: "horizontal" | "vertical"
): string[] {
  const next = new Array<string>(cols * rows);
  for (let r = 0; r < rows; r++) {
    const srcR = axis === "vertical" ? rows - 1 - r : r;
    for (let c = 0; c < cols; c++) {
      const srcC = axis === "horizontal" ? cols - 1 - c : c;
      next[r * cols + c] = cells[srcR * cols + srcC];
    }
  }
  return next;
}

/**
 * Swaps bgColor and foreground accent color across the chart.
 */
export function invertKnitCells(
  cells: string[],
  bgColor: string,
  activeColor: string
): string[] {
  const normBg = normalizeHexColor(bgColor);
  const normFg = normalizeHexColor(activeColor);
  if (normBg === normFg) return cells;
  return cells.map((c) => {
    const norm = normalizeHexColor(c);
    if (norm === normBg) return normFg;
    if (norm === normFg) return normBg;
    return norm;
  });
}

function subtleBaseTint(hex: string): string {
  const [r, g, b] = hexToRgbUnit(hex);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const delta = lum > 0.5 ? -0.04 : 0.055;
  const toHex = (v: number) =>
    Math.max(0, Math.min(255, Math.round((v + delta) * 255)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function computeKnitGeometry(state: KnitChartState): RenderedKnitGeometry {
  const stitchStyle: KnitStitchStyle = state.stitchStyle ?? "tulip";
  const repeatMode: KnitRepeatMode = state.repeatMode ?? "grid";
  const stitchGap = typeof state.stitchGap === "number" ? state.stitchGap : 0;
  const { cellH: baseCellH, drawH } = getRowStepForStyle(stitchStyle);

  const stepW = Math.max(10, STITCH_CELL_W + stitchGap);
  const stepH = Math.max(10, baseCellH + stitchGap);

  const tileW = state.cols * stepW;
  const tileH = state.rows * stepH;

  const baseW = state.repeatX * tileW;
  const baseH = state.repeatY * tileH;

  const ratioMeta = RATIO_OPTIONS.find((r) => r.id === state.ratio);
  let width = baseW;
  let height = baseH;
  let exportWidth = baseW;
  let exportHeight = baseH;

  if (state.ratio === "custom") {
    const cw = Math.max(100, Math.min(8000, Math.round(state.customWidth || 1920)));
    const ch = Math.max(100, Math.min(8000, Math.round(state.customHeight || 1080)));
    const targetAspect = cw / ch;
    const candidateW = Math.round(baseH * targetAspect);
    if (candidateW >= tileW) {
      width = candidateW;
      height = baseH;
    } else {
      width = baseW;
      height = Math.round(baseW / targetAspect);
    }
    exportWidth = cw;
    exportHeight = ch;
  } else if (ratioMeta?.rw && ratioMeta?.rh) {
    const targetAspect = ratioMeta.rw / ratioMeta.rh;
    const candidateW = Math.round(baseH * targetAspect);
    if (candidateW >= tileW) {
      width = candidateW;
      height = baseH;
    } else {
      width = baseW;
      height = Math.round(baseW / targetAspect);
    }
    exportWidth = width;
    exportHeight = height;
  }

  const repeatCols = Math.ceil(width / tileW);
  const repeatRows = Math.ceil(height / tileH);
  const totalSpanW = repeatCols * tileW;
  const offsetX = Math.floor((width - totalSpanW) / 2);

  const colorPathMap = new Map<string, string[]>();
  const placements: RenderedKnitGeometry["placements"] = [];
  const normBg = normalizeHexColor(state.bgColor);
  const baseStitchColor = state.renderBaseStitches ? subtleBaseTint(normBg) : null;

  const startRepR = repeatMode === "half-drop" ? -2 : -1;
  const endRepR = repeatMode === "half-drop" ? repeatRows + 1 : repeatRows;
  const startRepC = repeatMode === "half-brick" ? -2 : -1;
  const endRepC = repeatMode === "half-brick" ? repeatCols + 1 : repeatCols;

  for (let repR = startRepR; repR <= endRepR; repR++) {
    for (let repC = startRepC; repC <= endRepC; repC++) {
      let tileOriginX = offsetX + repC * tileW;
      let tileOriginY = repR * tileH;

      if (repeatMode === "half-drop" && (((repC % 2) + 2) % 2) === 1) {
        tileOriginY += tileH / 2;
      } else if (repeatMode === "half-brick" && (((repR % 2) + 2) % 2) === 1) {
        tileOriginX += tileW / 2;
      }

      for (let r = 0; r < state.rows; r++) {
        for (let c = 0; c < state.cols; c++) {
          const rawColor = state.cells[r * state.cols + c] ?? normBg;
          const cellColor = normalizeHexColor(rawColor);
          const isBg = cellColor === normBg;

          if (isBg && !baseStitchColor) continue;
          const drawColor = isBg && baseStitchColor ? baseStitchColor : cellColor;

          const px = tileOriginX + c * stepW;
          const py = tileOriginY + r * stepH;

          if (
            px + STITCH_CELL_W < -1 ||
            px > width + 1 ||
            py + drawH < -1 ||
            py > height + 1
          ) {
            continue;
          }

          let list = colorPathMap.get(drawColor);
          if (!list) {
            list = [];
            colorPathMap.set(drawColor, list);
          }
          list.push(buildStitchSvgPath(px, py, STITCH_CELL_W, drawH, stitchStyle));
          placements.push({
            x: px,
            y: py,
            cellW: STITCH_CELL_W,
            cellH: drawH,
            color: drawColor,
          });
        }
      }
    }
  }

  const pathsByColor = Array.from(colorPathMap.entries()).map(([color, segments]) => ({
    color,
    svgPath: segments.join(""),
  }));

  return {
    width,
    height,
    exportWidth,
    exportHeight,
    tileWidth: tileW,
    tileHeight: tileH,
    bgColor: normBg,
    pathsByColor,
    placements,
  };
}

/**
 * Returns the minimal seamless rectangular 1:1 master tile state
 * (1x1 for grid, 2x1 for half-drop, 1x2 for half-brick).
 */
export function toMasterTileState(state: KnitChartState): KnitChartState {
  const mode: KnitRepeatMode = state.repeatMode ?? "grid";
  return {
    ...state,
    repeatX: mode === "half-drop" ? 2 : 1,
    repeatY: mode === "half-brick" ? 2 : 1,
    ratio: "auto",
  };
}

/**
 * Builds a clean, 100% pure-vector SVG document ready for Illustrator & stock agencies.
 */
export function buildKnitSvgDocument(
  state: KnitChartState,
  options: { transparentBg?: boolean } = {}
): string {
  const geom = computeKnitGeometry(state);
  const groups = geom.pathsByColor
    .map(({ color, svgPath }) => `    <path d="${svgPath}" fill="${color}" />`)
    .join("\n");

  const bgRect = options.transparentBg
    ? ""
    : `\n  <rect x="0" y="0" width="${geom.width}" height="${geom.height}" fill="${geom.bgColor}" />`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${geom.width} ${geom.height}" width="${geom.exportWidth}" height="${geom.exportHeight}">
  <defs>
    <clipPath id="knit-artboard-clip">
      <rect x="0" y="0" width="${geom.width}" height="${geom.height}" />
    </clipPath>
  </defs>${bgRect}
  <g clip-path="url(#knit-artboard-clip)">
${groups}
  </g>
</svg>
`;
}

/**
 * Builds a 100% pure-vector PostScript EPS (EPSF-3.0) document with closed cubic Bezier paths.
 * Compatible with Adobe Illustrator, Shutterstock, Adobe Stock, and Freepik vector requirements.
 */
export function buildKnitEpsDocument(state: KnitChartState): string {
  const geom = computeKnitGeometry(state);
  const stitchStyle: KnitStitchStyle = state.stitchStyle ?? "tulip";
  const w = geom.width;
  const h = geom.height;
  const outW = geom.exportWidth;
  const outH = geom.exportHeight;
  const sx = outW / Math.max(1, w);
  const sy = outH / Math.max(1, h);
  const [bgR, bgG, bgB] = hexToRgbUnit(geom.bgColor);

  const chunks: string[] = [
    "%!PS-Adobe-3.0 EPSF-3.0",
    "%%Creator: MCUSTOCK AI - KnitCraft Studio",
    `%%Title: KnitCraft Seamless Pattern (${state.cols}x${state.rows})`,
    `%%BoundingBox: 0 0 ${Math.ceil(outW)} ${Math.ceil(outH)}`,
    `%%HiResBoundingBox: 0.00 0.00 ${outW.toFixed(2)} ${outH.toFixed(2)}`,
    "%%LanguageLevel: 2",
    "%%Pages: 1",
    "%%DocumentData: Clean7Bit",
    "%%EndComments",
    "%%Page: 1 1",
    "gsave",
    `0 0 ${outW.toFixed(2)} ${outH.toFixed(2)} rectclip`,
    `${sx.toFixed(6)} ${sy.toFixed(6)} scale`,
    `${bgR.toFixed(4)} ${bgG.toFixed(4)} ${bgB.toFixed(4)} setrgbcolor`,
    `0 0 ${w.toFixed(2)} ${h.toFixed(2)} rectfill`,
  ];

  let currentColor = "";
  for (const item of geom.placements) {
    if (item.color !== currentColor) {
      currentColor = item.color;
      const [r, g, b] = hexToRgbUnit(currentColor);
      chunks.push(`${r.toFixed(4)} ${g.toFixed(4)} ${b.toFixed(4)} setrgbcolor`);
    }
    chunks.push(buildStitchEpsPath(item.x, item.y, item.cellW, item.cellH, h, stitchStyle));
  }

  chunks.push("grestore", "showpage", "%%EOF", "");
  return chunks.join("\n");
}

/**
 * Rasterizes the vector knit pattern onto a high-resolution PNG Blob.
 */
export async function renderKnitToPngBlob(
  state: KnitChartState,
  options: { targetWidth?: number; transparentBg?: boolean } = {}
): Promise<Blob> {
  const geom = computeKnitGeometry(state);
  const useCustom = state.ratio === "custom" && options.targetWidth === undefined;
  const targetW = useCustom ? geom.exportWidth : (options.targetWidth ?? 3000);
  const targetH = useCustom
    ? geom.exportHeight
    : Math.max(1, Math.round((targetW * geom.height) / Math.max(1, geom.width)));
  const svg = buildKnitSvgDocument(state, { transparentBg: options.transparentBg });
  const svgUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Unable to rasterize vector knit SVG."));
      el.src = svgUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");

    ctx.drawImage(img, 0, 0, targetW, targetH);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob) reject(new Error("Failed to encode PNG image."));
        else resolve(blob);
      }, "image/png");
    });
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
