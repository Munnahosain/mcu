import { createRng } from './math';
import {
  ShapeKind,
  ShapePoint,
  SheetShape,
  SprayParticle,
  SpraySettings,
  SpraySymbolKind,
} from './types';

export function freshSeed(): number {
  return (Math.floor(Math.random() * 900000) + 100000) ^ (Date.now() & 0xfffff);
}

export const DEFAULT_SPRAY_SETTINGS: SpraySettings = {
  symbolKind: 'star',
  sourceShapeId: null,
  customPathD: null,
  baseColor: '#F5EFE0',
  spread: 8,
  sizeMin: 1.4,
  sizeMax: 4.8,
  opacityMin: 35,
  opacityMax: 100,
  rotationJitter: 180,
  colorVariance: 16,
  density: 3,
};

function starVertices(
  cx: number,
  cy: number,
  outerRx: number,
  outerRy: number,
  seed: number
): ShapePoint[] {
  const rng = createRng(seed + 19);
  const spikes = 4 + Math.floor(rng() * 5); // 4..8 spikes
  const innerRatio = 0.3 + rng() * 0.28; // 0.30..0.58
  const rotOffset = (rng() - 0.5) * 0.55;
  const wobble = rng() * 0.08;
  const pts: ShapePoint[] = [];
  const step = Math.PI / spikes;
  for (let i = 0; i < spikes * 2; i++) {
    const isOuter = i % 2 === 0;
    const jitter = 1 + (rng() - 0.5) * wobble * 2;
    const rX = (isOuter ? outerRx : outerRx * innerRatio) * jitter;
    const rY = (isOuter ? outerRy : outerRy * innerRatio) * jitter;
    const angle = i * step - Math.PI / 2 + rotOffset;
    pts.push({
      x: cx + Math.cos(angle) * rX,
      y: cy + Math.sin(angle) * rY,
    });
  }
  return pts;
}

function polygonVertices(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed: number
): ShapePoint[] {
  const rng = createRng(seed + 41);
  const sides = 3 + Math.floor(rng() * 6); // 3..8 sides
  const rotOffset = rng() * Math.PI * 2;
  const organic = rng() > 0.45 ? 0.08 + rng() * 0.1 : 0;
  const pts: ShapePoint[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = (i / sides) * Math.PI * 2 + rotOffset;
    const j = 1 + (rng() - 0.5) * organic * 2;
    pts.push({
      x: cx + Math.cos(angle) * rx * j,
      y: cy + Math.sin(angle) * ry * j,
    });
  }
  return pts;
}

/**
 * Generates genuinely unique, seed-driven speech bubble silhouettes inside [minX..maxX, minY..maxY].
 * Each seed varies bevel count, slant angles, asymmetry, tail side, tail width/length, and jagged edge feel.
 */
function speechBubbleVertices(
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  seed: number,
  forcedTailSide?: 'left' | 'right'
): ShapePoint[] {
  const rng = createRng(seed + 71);
  const w = Math.max(0.06, maxX - minX);
  const h = Math.max(0.06, maxY - minY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  const tailSide = forcedTailSide ?? (rng() > 0.5 ? 'left' : 'right');
  const style = Math.floor(rng() * 3); // 0: angular comic, 1: slanted poster, 2: starburst burst
  const skewX = (rng() - 0.5) * 0.14;
  const skewY = (rng() - 0.5) * 0.12;

  let pts: ShapePoint[];
  if (style === 2) {
    // Bold jagged shout / burst bubble
    const count = 9 + Math.floor(rng() * 6);
    const tailIdx = Math.floor(count * (tailSide === 'left' ? 0.62 : 0.38));
    pts = [];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 - Math.PI * 0.8;
      const isTail = i === tailIdx;
      const rx = w * (isTail ? 0.58 + rng() * 0.08 : 0.39 + (i % 2 === 0 ? 0.12 : 0.02) + (rng() - 0.5) * 0.08);
      const ry = h * (isTail ? 0.56 + rng() * 0.08 : 0.35 + (i % 2 === 0 ? 0.12 : 0.01) + (rng() - 0.5) * 0.08);
      pts.push({
        x: cx + Math.cos(ang) * rx,
        y: cy + Math.sin(ang) * ry,
      });
    }
    return pts;
  }

  // Angular beveled editorial bubble (never the same twice!)
  const topLeftX = 0.06 + rng() * 0.12;
  const topPeakX = 0.32 + rng() * 0.36;
  const topPeakY = rng() * 0.09;
  const topRightX = 0.82 + rng() * 0.12;
  const topRightY = 0.06 + rng() * 0.14;
  const rightMidY = 0.42 + rng() * 0.24;
  const botRightY = 0.72 + rng() * 0.14;
  const botMidX = 0.4 + rng() * 0.24;
  const botMidY = 0.84 + rng() * 0.1;

  const tailDrop = 0.96 + rng() * 0.06;
  const tailReach = (rng() - 0.35) * 0.12;
  const tailBaseStart = 0.26 + rng() * 0.12;
  const tailBaseEnd = 0.12 + rng() * 0.08;

  // Build normalized local (0..1) vertices with tail on the left, then mirror if right
  const local: ShapePoint[] = [
    { x: topLeftX, y: 0.14 + rng() * 0.12 },
    { x: topPeakX, y: topPeakY },
    { x: topRightX, y: topRightY },
    { x: 0.96 + rng() * 0.04, y: rightMidY },
    { x: 0.86 + rng() * 0.1, y: botRightY },
    { x: botMidX, y: botMidY },
    { x: tailBaseStart, y: 0.78 + rng() * 0.08 },
    { x: Math.max(0, 0.03 + tailReach), y: tailDrop },
    { x: tailBaseEnd, y: 0.64 + rng() * 0.08 },
    { x: rng() * 0.06, y: 0.38 + rng() * 0.14 },
  ];

  if (style === 1) {
    // Insert 1–2 subtle extra facet vertices for a custom hand-cut poster card feel
    const extraY = 0.22 + rng() * 0.18;
    local.splice(3, 0, { x: 0.92 + rng() * 0.07, y: extraY });
  }

  return local.map((p) => {
    const lx = tailSide === 'right' ? 1 - p.x : p.x;
    const skewedX = lx + (p.y - 0.5) * skewX;
    const skewedY = p.y + (lx - 0.5) * skewY;
    return {
      x: minX + skewedX * w,
      y: minY + skewedY * h,
    };
  });
}

/**
 * Generates genuinely unique, seed-driven editorial headline ribbon / torn banner silhouettes.
 */
function bannerVertices(
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  seed: number
): ShapePoint[] {
  const rng = createRng(seed + 113);
  const w = Math.max(0.08, maxX - minX);
  const h = Math.max(0.06, maxY - minY);
  const variant = Math.floor(rng() * 3); // 0: jagged chevron ribbon, 1: slanted torn strip, 2: stepped headline card
  const tilt = (rng() - 0.5) * 0.18;
  const notchL = 0.05 + rng() * 0.08;
  const notchR = 0.05 + rng() * 0.09;

  let local: ShapePoint[];
  if (variant === 1) {
    // Deckled slanted headline banner strip
    const topPts: ShapePoint[] = [];
    const botPts: ShapePoint[] = [];
    const segs = 4 + Math.floor(rng() * 4);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      topPts.push({
        x: t * (0.94 + rng() * 0.06),
        y: 0.04 + (rng() - 0.5) * 0.12 + (t - 0.5) * tilt,
      });
      botPts.unshift({
        x: t * (0.94 + rng() * 0.06),
        y: 0.92 + (rng() - 0.5) * 0.12 + (t - 0.5) * tilt,
      });
    }
    local = [
      ...topPts,
      { x: 1 - notchR, y: 0.45 + (rng() - 0.5) * 0.2 },
      ...botPts,
      { x: notchL, y: 0.52 + (rng() - 0.5) * 0.2 },
    ];
  } else if (variant === 2) {
    // Asymmetric stepped double-deck headline card
    const stepX = 0.22 + rng() * 0.26;
    const stepDrop = 0.16 + rng() * 0.12;
    local = [
      { x: 0.02 + rng() * 0.04, y: 0.08 + rng() * 0.08 },
      { x: stepX + 0.35 + rng() * 0.12, y: 0.01 + rng() * 0.06 },
      { x: stepX + 0.38, y: stepDrop },
      { x: 0.94 + rng() * 0.06, y: stepDrop + (rng() - 0.5) * 0.06 },
      { x: 1 - notchR * 0.8, y: 0.54 + (rng() - 0.5) * 0.12 },
      { x: 0.97, y: 0.88 + rng() * 0.09 },
      { x: stepX + 0.1, y: 0.96 - rng() * 0.05 },
      { x: stepX, y: 0.82 - rng() * 0.06 },
      { x: 0.02 + rng() * 0.05, y: 0.86 - rng() * 0.08 },
      { x: notchL, y: 0.48 + (rng() - 0.5) * 0.12 },
    ];
  } else {
    // Classic swallowtail jagged editorial ribbon with unique angles each seed
    const peak1 = 0.18 + rng() * 0.18;
    const dip1 = peak1 + 0.08 + rng() * 0.08;
    const peak2 = 0.65 + rng() * 0.18;
    local = [
      { x: 0.01 + rng() * 0.04, y: 0.12 + rng() * 0.12 },
      { x: peak1, y: rng() * 0.08 },
      { x: dip1, y: 0.08 + rng() * 0.08 },
      { x: 0.9 + rng() * 0.07, y: 0.03 + rng() * 0.1 },
      { x: 0.99, y: 0.3 + rng() * 0.14 },
      { x: 1 - notchR, y: 0.5 + (rng() - 0.5) * 0.12 },
      { x: 0.96 + rng() * 0.04, y: 0.82 + rng() * 0.12 },
      { x: peak2, y: 0.94 + rng() * 0.06 },
      { x: 0.12 + rng() * 0.12, y: 0.88 + rng() * 0.08 },
      { x: 0.01, y: 0.72 + rng() * 0.12 },
      { x: notchL, y: 0.48 + (rng() - 0.5) * 0.14 },
    ];
  }

  return local.map((p) => ({
    x: minX + Math.max(-0.04, Math.min(1.04, p.x)) * w,
    y: minY + Math.max(-0.04, Math.min(1.04, p.y + (p.x - 0.5) * tilt * 0.6)) * h,
  }));
}

export function getPointsBounds(points: ShapePoint[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  if (!Number.isFinite(minX)) return { minX: 0.2, minY: 0.2, maxX: 0.8, maxY: 0.8 };
  return { minX, minY, maxX, maxY };
}

/**
 * Generates normalized (0..1) vertices for draggable primitives so every creation is unique.
 */
export function buildPrimitivePoints(
  kind: Exclude<ShapeKind, 'path' | 'spray' | 'brush'>,
  start: ShapePoint,
  end: ShapePoint,
  seed?: number,
  tailSide?: 'left' | 'right'
): ShapePoint[] {
  const s = seed ?? freshSeed();
  if (kind === 'line' || kind === 'dry-brush') {
    return [start, end];
  }
  const minX = Math.min(start.x, end.x);
  const maxX = Math.max(start.x, end.x);
  const minY = Math.min(start.y, end.y);
  const maxY = Math.max(start.y, end.y);

  if (kind === 'rect') {
    return [
      { x: minX, y: minY },
      { x: maxX, y: minY },
      { x: maxX, y: maxY },
      { x: minX, y: maxY },
    ];
  }
  if (kind === 'star') {
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    return starVertices(cx, cy, Math.max(0.02, (maxX - minX) / 2), Math.max(0.02, (maxY - minY) / 2), s);
  }
  if (kind === 'polygon') {
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    return polygonVertices(cx, cy, Math.max(0.02, (maxX - minX) / 2), Math.max(0.02, (maxY - minY) / 2), s);
  }
  if (kind === 'speech-bubble') {
    return speechBubbleVertices(minX, minY, maxX, maxY, s, tailSide);
  }
  if (kind === 'banner') {
    return bannerVertices(minX, minY, maxX, maxY, s);
  }
  // ellipse and paint-arc stored as bounding corners [min, max]
  return [
    { x: minX, y: minY },
    { x: maxX, y: maxY },
  ];
}

/**
 * Generates deterministic multi-bristle dry-brush stroke paths with seed-driven curvature & splits.
 */
function buildDryBrushSubpaths(
  p0: ShapePoint,
  p1: ShapePoint,
  width: number,
  height: number,
  strokeWidth: number,
  seed = 77
): string[] {
  const x0 = p0.x * width;
  const y0 = p0.y * height;
  const x1 = p1.x * width;
  const y1 = p1.y * height;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.max(20, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const rng = createRng(seed + 131);
  const baseThick = Math.max(14, strokeWidth * (Math.min(width, height) / 300));
  const curveAmp = (rng() - 0.5) * len * 0.18;
  const paths: string[] = [];

  const bristles = 7 + Math.floor(rng() * 7); // 7..13 bristles
  for (let b = 0; b < bristles; b++) {
    const frac = b / Math.max(1, bristles - 1) - 0.5;
    // Occasional dry gap splits
    if (rng() < 0.08) continue;
    const offset = frac * baseThick * (0.8 + rng() * 0.45);
    const startT = rng() * 0.14;
    const endT = 0.8 + rng() * 0.2;
    const halfW = (baseThick / bristles) * (0.75 + rng() * 0.95);
    const segs = 12;
    const topPts: string[] = [];
    const botPts: string[] = [];

    for (let s = 0; s <= segs; s++) {
      const t = startT + (s / segs) * (endT - startT);
      const arch = Math.sin(t * Math.PI) * curveAmp;
      const taper = Math.sin(Math.min(1, s / segs) * Math.PI);
      const jitter = (rng() - 0.5) * halfW * 1.1;
      const hw = halfW * (0.28 + taper * 0.82);
      const cx = x0 + dx * t + nx * (offset + arch + jitter);
      const cy = y0 + dy * t + ny * (offset + arch + jitter);
      topPts.push(`${s === 0 ? 'M' : 'L'} ${(cx + nx * hw).toFixed(1)} ${(cy + ny * hw).toFixed(1)}`);
      botPts.unshift(`L ${(cx - nx * hw).toFixed(1)} ${(cy - ny * hw).toFixed(1)}`);
    }
    paths.push(`${topPts.join(' ')} ${botPts.join(' ')} Z`);
  }
  return paths;
}

/**
 * Generates deterministic hand-drawn curved open ring paint arc with seed-driven sweep, angle & roughness.
 */
function buildPaintArcPath(
  p0: ShapePoint,
  p1: ShapePoint,
  width: number,
  height: number,
  thickness: number,
  seed = 33
): string {
  const x0 = Math.min(p0.x, p1.x) * width;
  const x1 = Math.max(p0.x, p1.x) * width;
  const y0 = Math.min(p0.y, p1.y) * height;
  const y1 = Math.max(p0.y, p1.y) * height;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const rx = Math.max(20, (x1 - x0) / 2);
  const ry = Math.max(20, (y1 - y0) / 2);
  const rng = createRng(seed + 505);
  const steps = 44;
  const startAng = rng() * Math.PI * 2;
  const sweep = (0.8 + rng() * 0.85) * Math.PI * (rng() > 0.35 ? 1 : -1); // 144°..297°
  const wobbleFreq = 9 + Math.floor(rng() * 14);
  const wobbleAmp = 0.008 + rng() * 0.022;
  const taperPower = 0.35 + rng() * 0.55;
  const baseW = Math.max(6, thickness * (Math.min(width, height) / 560));

  const outer: string[] = [];
  const inner: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = startAng + t * sweep;
    const taper = Math.pow(Math.sin(t * Math.PI), taperPower);
    const wobble = (Math.sin(t * wobbleFreq + seed) * wobbleAmp + (rng() - 0.5) * wobbleAmp) * Math.max(rx, ry);
    const half = baseW * 0.5 * (0.22 + taper * 0.95);
    const ox = cx + Math.cos(ang) * (rx + wobble + half);
    const oy = cy + Math.sin(ang) * (ry + wobble + half);
    const ix = cx + Math.cos(ang) * (rx + wobble - half);
    const iy = cy + Math.sin(ang) * (ry + wobble - half);
    outer.push(`${i === 0 ? 'M' : 'L'} ${ox.toFixed(1)} ${oy.toFixed(1)}`);
    inner.unshift(`L ${ix.toFixed(1)} ${iy.toFixed(1)}`);
  }
  return `${outer.join(' ')} ${inner.join(' ')} Z`;
}

/**
 * Converts a sequence of normalized freehand drag points into a smooth quadratic Bézier SVG path string.
 */
export function buildSmoothBrushStrokePath(
  pts: ShapePoint[],
  width: number,
  height: number
): string {
  if (pts.length < 2) return '';
  const x = (i: number) => pts[i].x * width;
  const y = (i: number) => pts[i].y * height;
  if (pts.length === 2) {
    return `M ${x(0).toFixed(1)} ${y(0).toFixed(1)} L ${x(1).toFixed(1)} ${y(1).toFixed(1)}`;
  }
  const cmds: string[] = [`M ${x(0).toFixed(1)} ${y(0).toFixed(1)}`];
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (x(i) + x(i + 1)) * 0.5;
    const my = (y(i) + y(i + 1)) * 0.5;
    cmds.push(`Q ${x(i).toFixed(1)} ${y(i).toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`);
  }
  const last = pts.length - 1;
  cmds.push(`L ${x(last).toFixed(1)} ${y(last).toFixed(1)}`);
  return cmds.join(' ');
}

/**
 * Converts a freehand drag path into a closed, calligraphic tapered ribbon silhouette following the exact mouse curve.
 */
function buildTaperedFreehandPath(
  pts: ShapePoint[],
  width: number,
  height: number,
  strokeWidth: number
): string {
  if (pts.length < 2) return '';
  const baseHalf = Math.max(4, strokeWidth * (Math.min(width, height) / 720));
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const dx = (next.x - prev.x) * width;
    const dy = (next.y - prev.y) * height;
    const len = Math.max(0.001, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const t = i / Math.max(1, pts.length - 1);
    const taper = 0.25 + Math.sin(t * Math.PI) * 0.85;
    const hw = baseHalf * taper;
    const cx = p.x * width;
    const cy = p.y * height;
    left.push(`${i === 0 ? 'M' : 'L'} ${(cx + nx * hw).toFixed(1)} ${(cy + ny * hw).toFixed(1)}`);
    right.unshift(`L ${(cx - nx * hw).toFixed(1)} ${(cy - ny * hw).toFixed(1)}`);
  }
  return `${left.join(' ')} ${right.join(' ')} Z`;
}

/**
 * Converts a freehand mouse path into organic multi-bristle streaks that actually follow the user's drawn curve.
 */
function buildBristleFreehandPath(
  pts: ShapePoint[],
  width: number,
  height: number,
  strokeWidth: number,
  seed = 17
): string {
  if (pts.length < 2) return '';
  const rng = createRng(seed + 211);
  const totalW = Math.max(10, strokeWidth * (Math.min(width, height) / 380));
  const bristles = 5;
  const subpaths: string[] = [];

  for (let b = 0; b < bristles; b++) {
    const frac = b / (bristles - 1) - 0.5;
    const offset = frac * totalW * (0.85 + rng() * 0.25);
    const wJitter = (totalW / bristles) * (0.55 + rng() * 0.6);
    const startIdx = Math.floor(rng() * Math.min(2, Math.floor(pts.length * 0.15)));
    const endIdx = Math.max(startIdx + 1, pts.length - 1 - Math.floor(rng() * Math.min(2, Math.floor(pts.length * 0.15))));
    const left: string[] = [];
    const right: string[] = [];

    for (let i = startIdx; i <= endIdx; i++) {
      const p = pts[i];
      const prev = pts[Math.max(startIdx, i - 1)];
      const next = pts[Math.min(endIdx, i + 1)];
      const dx = (next.x - prev.x) * width;
      const dy = (next.y - prev.y) * height;
      const len = Math.max(0.001, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const t = (i - startIdx) / Math.max(1, endIdx - startIdx);
      const taper = 0.2 + Math.sin(t * Math.PI) * 0.9;
      const hw = wJitter * 0.5 * taper;
      const cx = p.x * width + nx * offset;
      const cy = p.y * height + ny * offset;
      left.push(`${i === startIdx ? 'M' : 'L'} ${(cx + nx * hw).toFixed(1)} ${(cy + ny * hw).toFixed(1)}`);
      right.unshift(`L ${(cx - nx * hw).toFixed(1)} ${(cy - ny * hw).toFixed(1)}`);
    }
    subpaths.push(`${left.join(' ')} ${right.join(' ')} Z`);
  }
  return subpaths.join(' ');
}

/**
 * Centered SVG symbol path definitions in -0.5..0.5 box for the Illustrator-style Symbol Sprayer tool.
 */
export function buildSpraySymbolPath(
  kind: SpraySymbolKind,
  customPathD?: string | null
): string {
  if (kind === 'custom' && customPathD) return customPathD;
  if (kind === 'circle') {
    return 'M -0.45 0 A 0.45 0.45 0 1 0 0.45 0 A 0.45 0.45 0 1 0 -0.45 0 Z';
  }
  if (kind === 'diamond') {
    return 'M 0 -0.48 L 0.38 0 L 0 0.48 L -0.38 0 Z';
  }
  if (kind === 'triangle') {
    return 'M 0 -0.45 L 0.45 0.38 L -0.45 0.38 Z';
  }
  if (kind === 'plus') {
    return 'M -0.14 -0.46 L 0.14 -0.46 L 0.14 -0.14 L 0.46 -0.14 L 0.46 0.14 L 0.14 0.14 L 0.14 0.46 L -0.14 0.46 L -0.14 0.14 L -0.46 0.14 L -0.46 -0.14 L -0.14 -0.14 Z';
  }
  if (kind === 'sparkle') {
    return 'M 0 -0.48 Q 0.08 -0.08 0.48 0 Q 0.08 0.08 0 0.48 Q -0.08 0.08 -0.48 0 Q -0.08 -0.08 0 -0.48 Z';
  }
  // Default star
  return 'M 0 -0.48 L 0.13 -0.15 L 0.48 -0.14 L 0.2 0.08 L 0.3 0.44 L 0 0.22 L -0.3 0.44 L -0.2 0.08 L -0.48 -0.14 L -0.13 -0.15 Z';
}

/**
 * Converts any SheetShape into a centered -0.5..0.5 SVG path string so users can sample ANY shape into the Spray tool.
 */
export function normalizeShapeForSpray(
  shape: SheetShape,
  width: number,
  height: number
): string | null {
  if (shape.kind === 'spray') {
    return buildSpraySymbolPath(shape.spraySymbolKind || 'star', shape.sprayCustomPathD);
  }
  if (shape.points.length < 2) return null;

  if (shape.kind === 'ellipse') {
    return buildSpraySymbolPath('circle');
  }
  if (shape.kind === 'dry-brush' || shape.kind === 'paint-arc') {
    // Use simplified star/diamond fallback? Better: normalize endpoints into a crisp tilted stroke inside -0.5..0.5
    const b = getPointsBounds(shape.points);
    const w = Math.max(0.01, b.maxX - b.minX);
    const h = Math.max(0.01, b.maxY - b.minY);
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    const norm = (p: ShapePoint) => ({
      x: (p.x - cx) / Math.max(w, h),
      y: (p.y - cy) / Math.max(w, h),
    });
    if (shape.kind === 'dry-brush') {
      const n0 = norm(shape.points[0]);
      const n1 = norm(shape.points[1]);
      return buildDryBrushSubpaths(
        { x: n0.x + 0.5, y: n0.y + 0.5 },
        { x: n1.x + 0.5, y: n1.y + 0.5 },
        1,
        1,
        shape.strokeWidth || 16,
        shape.seed || 77
      ).join(' ');
    }
    return buildPaintArcPath(
      { x: 0.08, y: 0.08 },
      { x: 0.92, y: 0.92 },
      1,
      1,
      shape.strokeWidth || 14,
      shape.seed || 33
    );
  }

  // Polygon/path/rect/star/speech-bubble/banner/line
  const b = getPointsBounds(shape.points);
  const pw = Math.max(1, (b.maxX - b.minX) * width);
  const ph = Math.max(1, (b.maxY - b.minY) * height);
  const cx = ((b.minX + b.maxX) / 2) * width;
  const cy = ((b.minY + b.maxY) / 2) * height;
  const maxDim = Math.max(pw, ph);

  const parts = shape.points.map((p, i) => {
    const nx = (p.x * width - cx) / maxDim;
    const ny = (p.y * height - cy) / maxDim;
    return `${i === 0 ? 'M' : 'L'} ${nx.toFixed(3)} ${ny.toFixed(3)}`;
  });
  if (shape.closed && shape.kind !== 'line') parts.push('Z');
  return parts.join(' ');
}

function shiftHexColor(hex: string, amountPct: number, rng: () => number): string {
  if (amountPct <= 0) return hex;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const delta = (rng() - 0.5) * 2 * (amountPct / 100) * 110;
  const warmShift = (rng() - 0.5) * (amountPct / 100) * 42;
  const nr = Math.max(0, Math.min(255, Math.round(r + delta + warmShift)));
  const ng = Math.max(0, Math.min(255, Math.round(g + delta)));
  const nb = Math.max(0, Math.min(255, Math.round(b + delta - warmShift)));
  const h = (n: number) => n.toString(16).padStart(2, '0');
  return `#${h(nr)}${h(ng)}${h(nb)}`.toUpperCase();
}

/**
 * Generates randomized vector symbol stamps around normalized cursor point (cx, cy).
 */
export function createSprayBurst(
  cx: number,
  cy: number,
  settings: SpraySettings,
  seed: number,
  count?: number
): SprayParticle[] {
  const rng = createRng(seed);
  const stamps = Math.max(1, count ?? settings.density);
  const spreadNorm = Math.max(0.01, settings.spread / 100);
  const sMin = Math.min(settings.sizeMin, settings.sizeMax) / 100;
  const sMax = Math.max(settings.sizeMin, settings.sizeMax) / 100;
  const oMin = Math.min(settings.opacityMin, settings.opacityMax) / 100;
  const oMax = Math.max(settings.opacityMin, settings.opacityMax) / 100;

  const out: SprayParticle[] = [];
  for (let i = 0; i < stamps; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * spreadNorm;
    const x = Math.max(-0.08, Math.min(1.08, cx + Math.cos(ang) * dist));
    const y = Math.max(-0.08, Math.min(1.08, cy + Math.sin(ang) * dist));
    const size = Math.max(0.008, sMin + rng() * Math.max(0.002, sMax - sMin));
    const rotation = Math.round((rng() - 0.5) * 2 * settings.rotationJitter);
    const opacity = Number(Math.max(0.08, Math.min(1, oMin + rng() * Math.max(0.02, oMax - oMin))).toFixed(2));
    const color = shiftHexColor(settings.baseColor, settings.colorVariance, rng);
    out.push({ x, y, size, rotation, opacity, color });
  }
  return out;
}

/**
 * Regenerates a completely fresh unique variant of any procedural shape or spray layer in place.
 */
export function regenerateShapeVariant(shape: SheetShape, customSeed?: number): Partial<SheetShape> {
  const nextSeed = customSeed ?? freshSeed();
  if (shape.kind === 'spray') {
    const existing = shape.sprayParticles || [];
    if (existing.length === 0) return { seed: nextSeed };
    const rng = createRng(nextSeed);
    const b = getPointsBounds(existing.map((p) => ({ x: p.x, y: p.y })));
    const w = Math.max(0.08, b.maxX - b.minX);
    const h = Math.max(0.08, b.maxY - b.minY);
    const sizes = existing.map((p) => p.size);
    const minS = Math.min(...sizes);
    const maxS = Math.max(...sizes);
    const nextParticles: SprayParticle[] = existing.map((p) => ({
      ...p,
      x: Math.max(0, Math.min(1, b.minX + rng() * w)),
      y: Math.max(0, Math.min(1, b.minY + rng() * h)),
      size: Math.max(0.008, minS + rng() * Math.max(0.006, maxS - minS)),
      rotation: Math.round((rng() - 0.5) * 360),
      opacity: Number((0.25 + rng() * 0.75).toFixed(2)),
    }));
    return { seed: nextSeed, sprayParticles: nextParticles };
  }

  if (shape.kind === 'dry-brush' || shape.kind === 'paint-arc') {
    return { seed: nextSeed };
  }

  if (
    shape.kind === 'speech-bubble' ||
    shape.kind === 'banner' ||
    shape.kind === 'star' ||
    shape.kind === 'polygon'
  ) {
    const bounds = shape.bounds || getPointsBounds(shape.points);
    return {
      seed: nextSeed,
      bounds,
      points: buildPrimitivePoints(
        shape.kind,
        { x: bounds.minX, y: bounds.minY },
        { x: bounds.maxX, y: bounds.maxY },
        nextSeed
      ),
    };
  }

  return { seed: nextSeed };
}

/**
 * Returns an SVG path `d` string in artboard pixel space (width × height).
 */
export function buildShapeSvgPath(shape: SheetShape, width: number, height: number): string {
  if (shape.kind === 'spray') {
    return buildSpraySymbolPath(shape.spraySymbolKind || 'star', shape.sprayCustomPathD);
  }
  const pts = shape.points;
  if (pts.length < 2) return '';

  if (shape.kind === 'ellipse') {
    const x0 = Math.min(pts[0].x, pts[1].x) * width;
    const x1 = Math.max(pts[0].x, pts[1].x) * width;
    const y0 = Math.min(pts[0].y, pts[1].y) * height;
    const y1 = Math.max(pts[0].y, pts[1].y) * height;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const rx = Math.max(1, (x1 - x0) / 2);
    const ry = Math.max(1, (y1 - y0) / 2);
    return [
      `M ${(cx - rx).toFixed(2)} ${cy.toFixed(2)}`,
      `A ${rx.toFixed(2)} ${ry.toFixed(2)} 0 1 0 ${(cx + rx).toFixed(2)} ${cy.toFixed(2)}`,
      `A ${rx.toFixed(2)} ${ry.toFixed(2)} 0 1 0 ${(cx - rx).toFixed(2)} ${cy.toFixed(2)}`,
      'Z',
    ].join(' ');
  }

  if (shape.kind === 'brush') {
    const bStyle = shape.brushStyle || 'smooth';
    if (bStyle === 'tapered') {
      return buildTaperedFreehandPath(pts, width, height, shape.strokeWidth || 18);
    }
    if (bStyle === 'bristle') {
      return buildBristleFreehandPath(pts, width, height, shape.strokeWidth || 18, shape.seed || 17);
    }
    return buildSmoothBrushStrokePath(pts, width, height);
  }

  if (shape.kind === 'dry-brush') {
    return buildDryBrushSubpaths(pts[0], pts[1], width, height, shape.strokeWidth || 16, shape.seed || 77).join(' ');
  }

  if (shape.kind === 'paint-arc') {
    return buildPaintArcPath(pts[0], pts[1], width, height, shape.strokeWidth || 12, shape.seed || 33);
  }

  const parts = pts.map((p, i) => {
    const px = (p.x * width).toFixed(2);
    const py = (p.y * height).toFixed(2);
    return `${i === 0 ? 'M' : 'L'} ${px} ${py}`;
  });
  if (shape.closed && shape.kind !== 'line') {
    parts.push('Z');
  }
  return parts.join(' ');
}

function isFilledBrushKind(shape: SheetShape): boolean {
  if (shape.kind === 'dry-brush' || shape.kind === 'paint-arc') return true;
  if (shape.kind === 'brush' && (shape.brushStyle === 'tapered' || shape.brushStyle === 'bristle')) {
    return true;
  }
  return false;
}

/**
 * Renders a SheetShape (including spray vector layers!) cleanly onto a 2D Canvas context (PNG export).
 */
export function drawShapeOnCanvas(
  ctx: CanvasRenderingContext2D,
  shape: SheetShape,
  width: number,
  height: number
): void {
  if (!shape.visible) return;
  const minDim = Math.min(width, height);

  if (shape.kind === 'spray') {
    const particles = shape.sprayParticles || [];
    if (particles.length === 0) return;
    const symD = buildSpraySymbolPath(shape.spraySymbolKind || 'star', shape.sprayCustomPathD);
    const symPath = new Path2D(symD);
    ctx.save();
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const sz = Math.max(4, p.size * minDim);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.opacity * (shape.opacity / 100)));
      ctx.translate(p.x * width, p.y * height);
      if (p.rotation) ctx.rotate((p.rotation * Math.PI) / 180);
      ctx.scale(sz, sz);
      ctx.fillStyle = p.color || shape.fill || '#FFFFFF';
      ctx.fill(symPath);
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  if (shape.points.length < 2) return;
  const d = buildShapeSvgPath(shape, width, height);
  if (!d) return;

  const path = new Path2D(d);
  const scaleFactor = height / 1440;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, shape.opacity / 100));

  if (shape.shadowEnabled && shape.kind !== 'line') {
    const sx = (shape.shadowOffsetX ?? 16) * scaleFactor;
    const sy = (shape.shadowOffsetY ?? 18) * scaleFactor;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = shape.shadowColor || '#1E2C47';
    ctx.fill(path);
    ctx.restore();
  }

  if (shape.kind === 'brush' && (shape.brushStyle || 'smooth') === 'smooth') {
    ctx.strokeStyle = shape.stroke || shape.fill || '#FFFFFF';
    ctx.lineWidth = Math.max(2, shape.strokeWidth * (minDim / 640));
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke(path);
  } else if (isFilledBrushKind(shape)) {
    ctx.fillStyle = shape.fill || shape.stroke || '#FFFFFF';
    ctx.fill(path);
  } else {
    if (shape.fillEnabled && shape.kind !== 'line') {
      ctx.fillStyle = shape.fill;
      ctx.fill(path);

      if (shape.halftoneOverlay) {
        ctx.save();
        ctx.clip(path);
        const step = Math.max(8, Math.round((shape.halftoneScale ?? 16) * scaleFactor));
        const htOp = (shape.halftoneOpacity ?? 14) / 100;
        ctx.fillStyle = shape.shadowColor || '#1E2C47';
        ctx.globalAlpha = Math.max(0.04, Math.min(0.45, (shape.opacity / 100) * htOp));
        for (let y = 0; y < height; y += step) {
          const stagger = ((y / step) % 2) * (step * 0.5);
          for (let x = -step + stagger; x < width + step; x += step) {
            ctx.beginPath();
            ctx.arc(x, y, step * 0.18, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }
    }
    if (shape.strokeEnabled && shape.strokeWidth > 0) {
      ctx.strokeStyle = shape.stroke;
      ctx.lineWidth = shape.strokeWidth;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke(path);
    }
  }
  ctx.restore();
}

export function translateShapePoints(
  points: ShapePoint[],
  dx: number,
  dy: number
): ShapePoint[] {
  return points.map((p) => ({
    x: Math.max(-0.25, Math.min(1.25, p.x + dx)),
    y: Math.max(-0.25, Math.min(1.25, p.y + dy)),
  }));
}

export function translateSprayParticles(
  particles: SprayParticle[],
  dx: number,
  dy: number
): SprayParticle[] {
  return particles.map((p) => ({
    ...p,
    x: Math.max(-0.15, Math.min(1.15, p.x + dx)),
    y: Math.max(-0.15, Math.min(1.15, p.y + dy)),
  }));
}

export function flipBubblePointsHorizontally(points: ShapePoint[]): ShapePoint[] {
  if (points.length === 0) return points;
  let minX = Infinity;
  let maxX = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
  }
  return points.map((p) => ({ x: minX + maxX - p.x, y: p.y }));
}

export function shapeToSvgElement(
  shape: SheetShape,
  width: number,
  height: number,
  index: number
): string {
  const safeId = shape.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || `shape_${index + 1}`;
  const opacity = (shape.opacity / 100).toFixed(2);
  const scaleFactor = height / 1440;
  const minDim = Math.min(width, height);

  if (shape.kind === 'spray') {
    const particles = shape.sprayParticles || [];
    if (particles.length === 0) return '';
    const symD = buildSpraySymbolPath(shape.spraySymbolKind || 'star', shape.sprayCustomPathD);
    const nodes = particles
      .map((p) => {
        const px = (p.x * width).toFixed(1);
        const py = (p.y * height).toFixed(1);
        const sz = Math.max(4, p.size * minDim).toFixed(2);
        return `    <path d="${symD}" transform="translate(${px}, ${py}) rotate(${p.rotation}) scale(${sz})" fill="${p.color}" fill-opacity="${p.opacity.toFixed(2)}" />`;
      })
      .join('\n');
    return `  <g id="spray_${index + 1}_${safeId}" opacity="${opacity}">\n${nodes}\n  </g>`;
  }

  const d = buildShapeSvgPath(shape, width, height);
  if (!d) return '';

  if (shape.kind === 'brush' && (shape.brushStyle || 'smooth') === 'smooth') {
    const brushStroke = shape.stroke || shape.fill || '#FFFFFF';
    const sw = Math.max(2, shape.strokeWidth * (minDim / 640)).toFixed(2);
    return `  <path id="brush_${index + 1}_${safeId}" d="${d}" fill="none" stroke="${brushStroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}" />`;
  }

  if (isFilledBrushKind(shape)) {
    const brushFill = shape.fill || shape.stroke || '#FFFFFF';
    return `  <path id="shape_${index + 1}_${safeId}" d="${d}" fill="${brushFill}" stroke="none" opacity="${opacity}" />`;
  }

  const fill = shape.fillEnabled && shape.kind !== 'line' ? shape.fill : 'none';
  const stroke = shape.strokeEnabled && shape.strokeWidth > 0 ? shape.stroke : 'none';
  const parts: string[] = [];

  if (shape.shadowEnabled && shape.kind !== 'line') {
    const sx = ((shape.shadowOffsetX ?? 16) * scaleFactor).toFixed(1);
    const sy = ((shape.shadowOffsetY ?? 18) * scaleFactor).toFixed(1);
    parts.push(
      `    <path d="${d}" transform="translate(${sx}, ${sy})" fill="${shape.shadowColor || '#1E2C47'}" stroke="none" />`
    );
  }

  parts.push(
    `    <path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${shape.strokeWidth}" stroke-linejoin="round" stroke-linecap="round" />`
  );

  if (shape.halftoneOverlay && shape.fillEnabled && shape.kind !== 'line') {
    const step = Math.max(8, Math.round((shape.halftoneScale ?? 16) * scaleFactor));
    const r = (step * 0.18).toFixed(2);
    const htOp = ((shape.halftoneOpacity ?? 14) / 100).toFixed(2);
    const patId = `pm-shape-ht-${index + 1}`;
    const clipId = `pm-shape-clip-${index + 1}`;
    const dotColor = shape.shadowColor || '#1E2C47';
    parts.push(
      `    <defs><clipPath id="${clipId}"><path d="${d}" /></clipPath><pattern id="${patId}" width="${step}" height="${step}" patternUnits="userSpaceOnUse"><circle cx="${(step * 0.5).toFixed(1)}" cy="${(step * 0.5).toFixed(1)}" r="${r}" fill="${dotColor}" fill-opacity="${htOp}" /></pattern></defs>`,
      `    <rect width="${width}" height="${height}" fill="url(#${patId})" clip-path="url(#${clipId})" />`
    );
  }

  return `  <g id="shape_${index + 1}_${safeId}" opacity="${opacity}">\n${parts.join('\n')}\n  </g>`;
}
