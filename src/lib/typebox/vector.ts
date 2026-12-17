/**
 * Vector design engine for Typebox.
 *
 * Everything (text, SVG, traced image) becomes cubic Bézier outlines, and every
 * effect produces more outlines. The canvas preview, the PNG and the SVG file are
 * all painted from the same `Scene`, so what you see is what you download.
 *
 * This file has no DOM dependencies so it can be tested with `node --test`.
 */
import type { GradientStop, LiquifyGesture, TypeboxState } from "./types";

export type Pt = [number, number];
export type Cubic = [Pt, Pt, Pt, Pt];
/** A closed outline. */
export type Contour = Cubic[];
/** One connected piece of the source artwork (a letter, a logo part) with its holes. */
export interface Piece {
  contours: Contour[];
  color: string;
}

export interface Shape {
  contours: Contour[];
  /** Open lines: no closing segment and no fill. */
  open?: boolean;
  /** Two-colour linear gradient over the shape's own box, replacing `fill`. */
  gradient?: { a: string; b: string; angle: number; stops?: GradientStop[]; radial?: boolean };
  /** A picture drawn inside the outline of this shape, which is its rectangle. */
  image?: { el: unknown; src: string; w: number; h: number; rotate: number };
  fill: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
}

export interface Gradient {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stops: string[];
  /** Where each stop sits, 0 to 1. Evenly spaced when missing. */
  positions?: number[];
  /** Radial: the centre is x1, y1. */
  radius?: number;
}

export interface TileInstance {
  x: number;
  y: number;
  rotate: number;
  scale: number;
  flipX: boolean;
  flipY: boolean;
}

export interface Scene {
  /** When set, `shapes` are drawn once for every instance instead of once. */
  tile?: TileInstance[];
  /** Top-left corner of the visible area; the default is 0,0. */
  origin?: [number, number];
  width: number;
  height: number;
  background: string | null;
  gradient: Gradient | null;
  /** More gradients, by id. A fill of `url(#id)` uses one of these. */
  gradients?: Record<string, Gradient>;
  shapes: Shape[];
}

export const GRADIENT_FILL = "url(#tb-gradient)";

/** Every gradient of a scene by id. */
export function sceneGradients(scene: Scene): Record<string, Gradient> {
  return { ...(scene.gradient ? { "tb-gradient": scene.gradient } : {}), ...(scene.gradients ?? {}) };
}

/** The gradient id inside a `url(#tb-gradient...)` fill, or null for a plain colour. */
export function gradientId(fill: string | undefined): string | null {
  const m = fill ? /^url\(#(tb-gradient[\w-]*)\)$/.exec(fill) : null;
  return m ? m[1] : null;
}

export function gradientElement(id: string, g: Gradient): string {
  const tag = g.radius ? "radialGradient" : "linearGradient";
  const geometry = g.radius ? `cx="${num(g.x1)}" cy="${num(g.y1)}" r="${num(g.radius)}"` : `x1="${num(g.x1)}" y1="${num(g.y1)}" x2="${num(g.x2)}" y2="${num(g.y2)}"`;
  const stops = g.stops.map((color, i) => `<stop offset="${num(g.positions?.[i] ?? i / Math.max(1, g.stops.length - 1))}" stop-color="${escapeAttr(color)}"/>`).join("");
  return `<${tag} id="${escapeAttr(id)}" gradientUnits="userSpaceOnUse" ${geometry}>${stops}</${tag}>`;
}
/** Upper bound for repeated elements so a tiny cell size cannot freeze the page. */
const MAX_ELEMENTS = 9000;

/* ------------------------------------------------------------------ basics */

export function random(seed: number) {
  let a = Math.floor(seed * 1000) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const line = (a: Pt, b: Pt): Cubic => [a, lerp(a, b, 1 / 3), lerp(a, b, 2 / 3), b];

export function polygon(points: Pt[]): Contour {
  return points.map((p, i) => line(p, points[(i + 1) % points.length]));
}

function regular(cx: number, cy: number, r: number, sides: number, rotation = 0, innerRatio = 1): Contour {
  const count = innerRatio === 1 ? sides : sides * 2;
  return polygon(
    Array.from({ length: count }, (_, i): Pt => {
      const radius = innerRatio !== 1 && i % 2 ? r * innerRatio : r;
      const a = rotation + (i / count) * Math.PI * 2 - Math.PI / 2;
      return [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius];
    })
  );
}

export function circle(cx: number, cy: number, r: number): Contour {
  const k = 0.5522847498 * r;
  return [
    [[cx + r, cy], [cx + r, cy + k], [cx + k, cy + r], [cx, cy + r]],
    [[cx, cy + r], [cx - k, cy + r], [cx - r, cy + k], [cx - r, cy]],
    [[cx - r, cy], [cx - r, cy - k], [cx - k, cy - r], [cx, cy - r]],
    [[cx, cy - r], [cx + k, cy - r], [cx + r, cy - k], [cx + r, cy]],
  ];
}

export const mapContour = (c: Contour, f: (p: Pt) => Pt): Contour =>
  c.map(([a, b, d, e]) => [f(a), f(b), f(d), f(e)] as Cubic);

export const mapPieces = (pieces: Piece[], f: (p: Pt) => Pt): Piece[] =>
  pieces.map((piece) => ({ ...piece, contours: piece.contours.map((c) => mapContour(c, f)) }));

export function bounds(pieces: { contours: Contour[] }[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const piece of pieces) for (const c of piece.contours) for (const seg of c) for (const [x, y] of seg) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0, w: 0, h: 0, cx: 0, cy: 0 };
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

function cubicAt([a, b, c, d]: Cubic, t: number): Pt {
  const u = 1 - t;
  return [
    u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
    u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1],
  ];
}

function split(seg: Cubic, t: number): [Cubic, Cubic] {
  const [a, b, c, d] = seg;
  const ab = lerp(a, b, t), bc = lerp(b, c, t), cd = lerp(c, d, t);
  const abc = lerp(ab, bc, t), bcd = lerp(bc, cd, t);
  const m = lerp(abc, bcd, t);
  return [[a, ab, abc, m], [m, bcd, cd, d]];
}

const hullLength = ([a, b, c, d]: Cubic) =>
  Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1]) + Math.hypot(d[0] - c[0], d[1] - c[1]);

/** Cuts long segments so a warp can bend them. */
export function subdivide(c: Contour, maxLength: number): Contour {
  const out: Contour = [];
  for (let seg of c) {
    const n = Math.min(32, Math.max(1, Math.ceil(hullLength(seg) / maxLength)));
    for (let i = n; i > 1; i--) {
      const [head, tail] = split(seg, 1 / i);
      out.push(head);
      seg = tail;
    }
    out.push(seg);
  }
  return out;
}

export function flatten(c: Contour): Pt[] {
  const out: Pt[] = [];
  for (const seg of c) {
    const n = Math.min(16, Math.max(1, Math.ceil(hullLength(seg) / 6)));
    const straight = isStraight(seg);
    for (let i = 0; i < (straight ? 1 : n); i++) out.push(i === 0 ? seg[0] : cubicAt(seg, i / n));
  }
  return out;
}

function isStraight([a, b, c, d]: Cubic) {
  const len = Math.hypot(d[0] - a[0], d[1] - a[1]) || 1;
  const off = (p: Pt) => Math.abs((d[0] - a[0]) * (p[1] - a[1]) - (d[1] - a[1]) * (p[0] - a[0])) / len;
  return off(b) < 0.3 && off(c) < 0.3;
}

/* ------------------------------------------------------------- inside tests */

type Edge = [number, number, number, number];

/** Even-odd inside tests against one piece, bucketed by row so dense patterns stay fast. */
function makeSampler(piece: Piece) {
  const box = bounds([piece]);
  const rows = 64;
  const rowHeight = box.h / rows || 1;
  const buckets: Edge[][] = Array.from({ length: rows }, () => []);
  for (const contour of piece.contours) {
    const pts = flatten(contour);
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      if (y1 === y2) continue;
      const from = Math.max(0, Math.floor((Math.min(y1, y2) - box.minY) / rowHeight));
      const to = Math.min(rows - 1, Math.floor((Math.max(y1, y2) - box.minY) / rowHeight));
      for (let r = from; r <= to; r++) buckets[r].push([x1, y1, x2, y2]);
    }
  }
  const crossings = (y: number): number[] => {
    if (y < box.minY || y > box.maxY) return [];
    const row = buckets[Math.min(rows - 1, Math.max(0, Math.floor((y - box.minY) / rowHeight)))];
    const xs: number[] = [];
    for (const [x1, y1, x2, y2] of row) {
      if (y1 <= y !== y2 <= y) xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
    }
    return xs.sort((a, b) => a - b);
  };
  const inside = (x: number, y: number) => {
    let n = 0;
    for (const cx of crossings(y)) {
      if (cx > x) break;
      n++;
    }
    return n % 2 === 1;
  };
  return { box, crossings, inside };
}

type Sampler = ReturnType<typeof makeSampler>;

/** Share of a square cell that lies inside the piece, 0..1. */
function coverage(s: Sampler, x: number, y: number, size: number) {
  let hit = 0;
  for (const dx of [-0.3, 0, 0.3]) for (const dy of [-0.3, 0, 0.3]) if (s.inside(x + dx * size, y + dy * size)) hit++;
  return hit / 9;
}

/** Grid positions (rotated by `angle`) that fall near the piece. */
function grid(box: ReturnType<typeof bounds>, step: number, angle: number): Pt[] {
  const half = Math.hypot(box.w, box.h) / 2 + step;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const points: Pt[] = [];
  for (let v = -half; v <= half; v += step) {
    for (let u = -half; u <= half; u += step) {
      const x = box.cx + u * cos - v * sin;
      const y = box.cy + u * sin + v * cos;
      if (x >= box.minX - step && x <= box.maxX + step && y >= box.minY - step && y <= box.maxY + step) points.push([x, y]);
    }
  }
  return points;
}

/** Grows the requested cell size until the whole artwork stays under the element budget. */
function safeStep(pieces: Piece[], wanted: number) {
  const area = pieces.reduce((sum, p) => {
    const b = bounds([p]);
    return sum + b.w * b.h;
  }, 0);
  return Math.max(wanted, Math.sqrt(area / MAX_ELEMENTS), 3);
}

/* ---------------------------------------------------------------- liquify */

const MAX_LIQUIFY_STEPS = 4000;

/**
 * Pushes, pinches, bulges or twirls the outlines under a brush, stroke after stroke.
 * Curves are cut into small pieces first so they bend smoothly instead of kinking.
 */
export function liquifyShapes(shapes: Shape[], gestures: LiquifyGesture[]): Shape[] {
  const steps = gestures.flatMap((g) => g.points.map(([x, y, dx, dy]) => ({ mode: g.mode, r: Math.max(2, g.radius), s: g.strength, h: g.hardness, x, y, dx, dy })));
  if (!steps.length) return shapes;
  const used = steps.slice(-MAX_LIQUIFY_STEPS);
  const smallest = Math.min(...used.map((s) => s.r));
  const maxLength = Math.max(2, Math.min(40, smallest / 6));

  const move = (p: Pt, near: typeof used): Pt => {
    let [x, y] = p;
    for (const st of near) {
      const ddx = x - st.x, ddy = y - st.y, d = Math.hypot(ddx, ddy);
      if (d >= st.r) continue;
      const inner = st.r * st.h;
      const t = d <= inner ? 1 : 1 - (d - inner) / (st.r - inner || 1);
      const f = t * t * (3 - 2 * t) * st.s;
      if (st.mode === "push") { x += st.dx * f; y += st.dy * f; }
      else if (st.mode === "pinch") { x -= ddx * f * 0.12; y -= ddy * f * 0.12; }
      else if (st.mode === "bulge") { x += ddx * f * 0.12; y += ddy * f * 0.12; }
      else {
        const a = f * 0.2, cos = Math.cos(a), sin = Math.sin(a);
        x = st.x + ddx * cos - ddy * sin;
        y = st.y + ddx * sin + ddy * cos;
      }
    }
    return [x, y];
  };

  return shapes.map((shape) => {
    const box = bounds([shape]);
    const near = used.filter((s) => s.x + s.r >= box.minX && s.x - s.r <= box.maxX && s.y + s.r >= box.minY && s.y - s.r <= box.maxY);
    if (!near.length) return shape;
    if (shape.image) return shape;
    return { ...shape, contours: shape.contours.map((c) => mapContour(subdivide(c, maxLength), (p) => move(p, near))) };
  });
}

/* ------------------------------------------------------------ pixel split */

export interface PixelSplitOptions {
  cellW: number;
  cellH: number;
  gap: number;
  shift: number;
  rotate: number;
  fade: number;
  seed: number;
}

function mixHex(a: string, b: string, t: number): string {
  const pa = /^#([0-9a-f]{6})$/i.exec(a), pb = /^#([0-9a-f]{6})$/i.exec(b);
  if (!pa || !pb) return a;
  const x = parseInt(pa[1], 16), y = parseInt(pb[1], 16);
  const k = Math.max(0, Math.min(1, t));
  const mix = (sh: number) => Math.round(((x >> sh) & 255) * (1 - k) + ((y >> sh) & 255) * k);
  return `#${[16, 8, 0].map((sh) => mix(sh).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Cuts every filled shape along a square grid. Each cell keeps the exact piece of the artwork
 * that lies inside it (colours, curves, holes, gradient), so with no gap, shift or turn the
 * picture looks unchanged. Gap, shift, turn and fade then move the cells apart.
 */
export function pixelSplit(shapes: Shape[], o: PixelSplitOptions): Shape[] {
  const closed = shapes.filter((s) => !s.open);
  const lines = shapes.filter((s) => s.open);
  const box = bounds(closed);
  if (!box.w || !box.h) return shapes;

  let cw = Math.max(2, o.cellW), ch = Math.max(2, o.cellH);
  // Keep the number of cells under the element budget by growing the cells when needed.
  const covered = closed.reduce((sum, s) => { const b = bounds([s]); return sum + b.w * b.h; }, 0);
  const grow = Math.sqrt(covered / (cw * ch) / MAX_ELEMENTS);
  if (grow > 1) { cw *= grow; ch *= grow; }

  const gap = Math.max(0, Math.min(o.gap, Math.min(cw, ch) * 0.8));
  // Without a gap the cells overlap a hair so no thin seams show between them.
  const inset = gap > 0 ? gap / 2 : -0.35;
  const out: Shape[] = [];

  for (const shape of closed) {
    const sb = bounds([shape]);
    const polys = shape.contours.map(flatten);
    const grad = shape.gradient ? gradientEnds(shape) : null;
    const c0 = Math.floor((sb.minX - box.minX) / cw), c1 = Math.max(c0, Math.ceil((sb.maxX - box.minX) / cw - 1e-6) - 1);
    const r0 = Math.floor((sb.minY - box.minY) / ch), r1 = Math.max(r0, Math.ceil((sb.maxY - box.minY) / ch - 1e-6) - 1);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const x0 = box.minX + c * cw, x1 = x0 + cw, y0 = box.minY + r * ch, y1 = y0 + ch;
      const planes = [
        { nx: -1, ny: 0, d: -(x0 + inset) }, { nx: 1, ny: 0, d: x1 - inset },
        { nx: 0, ny: -1, d: -(y0 + inset) }, { nx: 0, ny: 1, d: y1 - inset },
      ];
      const clipped = polys.map((pts) => clipPolygon(pts, planes)).filter((pts) => pts.length >= 3);
      if (!clipped.length) continue;

      const key = Math.abs((c * 73856093) ^ (r * 19349663)) % 100003;
      const rand = random(o.seed + key / 7);
      const dx = (rand() * 2 - 1) * o.shift, dy = (rand() * 2 - 1) * o.shift;
      const turn = ((rand() * 2 - 1) * o.rotate * Math.PI) / 180;
      const fade = rand() * (o.fade / 100);
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const cos = Math.cos(turn), sin = Math.sin(turn);
      const move = ([x, y]: Pt): Pt => (turn || dx || dy
        ? [cx + (x - cx) * cos - (y - cy) * sin + dx, cy + (x - cx) * sin + (y - cy) * cos + dy]
        : [x, y]);

      const piece: Shape = { contours: clipped.map((pts) => polygon(pts.map(move))), fill: shape.fill };
      if (shape.gradient && grad) {
        // Give the cell the slice of the gradient that lies under it, so the blend stays smooth.
        const pb = bounds([{ contours: clipped.map((pts) => polygon(pts)) }]);
        const a = (shape.gradient.angle * Math.PI) / 180;
        const dirX = Math.cos(a), dirY = Math.sin(a);
        const half = (Math.abs(dirX) * pb.w + Math.abs(dirY) * pb.h) / 2;
        const len = Math.hypot(grad.x2 - grad.x1, grad.y2 - grad.y1) || 1;
        const at = (px: number, py: number) => ((px - grad.x1) * dirX + (py - grad.y1) * dirY) / len;
        const all = colorStops(shape.gradient);
        if (shape.gradient.radial) {
          // A radial blend cannot be sliced into straight pieces, so each cell takes the colour at its centre.
          const reach = Math.hypot(sb.w, sb.h) / 2 || 1;
          piece.gradient = undefined;
          piece.fill = colorAt(all, Math.hypot(pb.cx - sb.cx, pb.cy - sb.cy) / reach);
        } else {
          const pieceStops = sliceStops(all, at(pb.cx - dirX * half, pb.cy - dirY * half), at(pb.cx + dirX * half, pb.cy + dirY * half));
          piece.gradient = { a: pieceStops[0].color, b: pieceStops[pieceStops.length - 1].color, angle: shape.gradient.angle, stops: pieceStops };
        }
      }
      const opacity = (shape.opacity ?? 1) * (1 - fade);
      if (opacity < 1) piece.opacity = opacity;
      out.push(piece);
    }
  }
  return [...out, ...lines];
}

/* ------------------------------------------------------------------ clipping */

type HalfPlane = { nx: number; ny: number; d: number }; // keeps nx*x + ny*y <= d

export function clipPolygon(points: Pt[], planes: HalfPlane[]): Pt[] {
  let poly = points;
  for (const { nx, ny, d } of planes) {
    const next: Pt[] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const da = nx * a[0] + ny * a[1] - d, db = nx * b[0] + ny * b[1] - d;
      if (da <= 0) next.push(a);
      if (da <= 0 !== db <= 0) next.push(lerp(a, b, da / (da - db)));
    }
    poly = next;
    if (poly.length < 3) return [];
  }
  return poly;
}

/* ------------------------------------------------------------- distortions */

export function warpPieces(pieces: Piece[], warp: TypeboxState["warp"]): Piece[] {
  if (warp.type === "none" || !warp.amount) return pieces;
  const box = bounds(pieces);
  if (!box.w || !box.h) return pieces;
  const k = warp.amount / 100;
  const f = Math.max(0.25, warp.frequency);
  const radius = Math.hypot(box.w, box.h) / 2;
  const unit = Math.min(box.w, box.h);

  const map = ([x, y]: Pt): Pt => {
    const u = (x - box.cx) / (box.w / 2); // -1..1
    const v = (y - box.cy) / (box.h / 2);
    const r = Math.hypot(x - box.cx, y - box.cy) / radius;
    switch (warp.type) {
      case "wave":
        return [x, y + Math.sin(u * Math.PI * f) * unit * 0.22 * k];
      case "flag":
        return [x + Math.sin(v * Math.PI * f) * unit * 0.05 * k, y + Math.sin(u * Math.PI * f) * unit * 0.2 * k * ((u + 1) / 2)];
      case "arch":
        return [x, y - (1 - u * u) * box.w * 0.22 * k];
      case "bulge": {
        const s = 1 + k * Math.max(0, 1 - r * r) * 0.8;
        return [box.cx + (x - box.cx) * s, box.cy + (y - box.cy) * s];
      }
      case "twist": {
        const a = k * Math.PI * 0.6 * Math.max(0, 1 - r) * f * 0.5;
        const dx = x - box.cx, dy = y - box.cy;
        return [box.cx + dx * Math.cos(a) - dy * Math.sin(a), box.cy + dx * Math.sin(a) + dy * Math.cos(a)];
      }
      case "ripple": {
        const s = 1 + Math.sin(r * Math.PI * 2 * f) * 0.12 * k;
        return [box.cx + (x - box.cx) * s, box.cy + (y - box.cy) * s];
      }
      case "melt":
        return [x, y + Math.max(0, v) * unit * 0.35 * k * Math.pow(Math.abs(Math.sin(u * Math.PI * f * 2.3) * Math.cos(u * 5.1 * f)), 2)];
      case "rough": {
        const scale = (f * 8) / unit;
        return [
          x + Math.sin(y * scale * 2.1 + Math.sin(x * scale * 1.3) * 2) * unit * 0.03 * k,
          y + Math.sin(x * scale * 1.7 + Math.sin(y * scale * 1.1) * 2) * unit * 0.03 * k,
        ];
      }
      case "pinch": {
        const s = 1 - k * 0.6 * (1 - Math.abs(u));
        return [x, box.cy + (y - box.cy) * s];
      }
      default:
        return [x, y];
    }
  };

  const maxLength = Math.max(6, unit / (12 * Math.min(4, f)));
  return pieces.map((piece) => ({ ...piece, contours: piece.contours.map((c) => mapContour(subdivide(c, maxLength), map)) }));
}

/* ------------------------------------------------------------------ styles */

export interface StyleContext {
  state: TypeboxState;
  /** Outline of the custom shard SVG, centred on 0,0 with size 1. */
  shard: Contour[] | null;
}

function dotShape(kind: string, x: number, y: number, r: number): Contour[] {
  switch (kind) {
    case "square": return [polygon([[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]])];
    case "diamond": return [regular(x, y, r * 1.25, 4)];
    case "triangle": return [regular(x, y, r * 1.3, 3)];
    case "hexagon": return [regular(x, y, r * 1.1, 6)];
    case "star": return [regular(x, y, r * 1.45, 5, 0, 0.45)];
    case "cross": {
      const t = r * 0.38;
      return [polygon([[x - t, y - r], [x + t, y - r], [x + t, y - t], [x + r, y - t], [x + r, y + t], [x + t, y + t], [x + t, y + r], [x - t, y + r], [x - t, y + t], [x - r, y + t], [x - r, y - t], [x - t, y - t]])];
    }
    case "ring": return [circle(x, y, r), circle(x, y, r * 0.55)];
    default: return [circle(x, y, r)];
  }
}

function halftone(piece: Piece, s: Sampler, step: number, kind: string, scale: number, angle: number): Shape[] {
  const out: Shape[] = [];
  for (const [x, y] of grid(s.box, step, angle)) {
    const c = coverage(s, x, y, step);
    const r = (step / 2) * c * scale;
    if (r > 0.6) out.push({ contours: dotShape(kind, x, y, r), fill: piece.color });
  }
  return out;
}

/**
 * Parallel bands (straight or wavy) clipped to the piece, each returned as one
 * filled outline.
 */
function bands(piece: Piece, thickness: number, period: number, angle: number, offset: number, wave: number, waveLength: number): Shape[] {
  const center = bounds([piece]);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const displace = (x: number) => (wave ? Math.sin((x / waveLength) * Math.PI * 2) * wave : 0);
  // Work in a frame where the bands are horizontal.
  const toFrame = ([x, y]: Pt): Pt => {
    const dx = x - center.cx, dy = y - center.cy;
    const fx = dx * cos + dy * sin;
    return [fx, -dx * sin + dy * cos - displace(fx)];
  };
  const fromFrame = ([x, y]: Pt): Pt => {
    const yy = y + displace(x);
    return [center.cx + x * cos - yy * sin, center.cy + x * sin + yy * cos];
  };
  const flat: Piece = { color: piece.color, contours: piece.contours.map((c) => polygon(flatten(c).map(toFrame))) };
  const s = makeSampler(flat);
  const out: Shape[] = [];
  const start = s.box.minY - period + (((offset % period) + period) % period);
  const step = wave ? Math.max(3, waveLength / 18) : Infinity;

  for (let y = start; y <= s.box.maxY + period && out.length < MAX_ELEMENTS; y += period) {
    const top = s.crossings(y - thickness / 3);
    const mid = s.crossings(y);
    const bottom = s.crossings(y + thickness / 3);
    for (let i = 0; i + 1 < mid.length; i += 2) {
      const x1 = mid[i], x2 = mid[i + 1];
      if (x2 - x1 < 1) continue;
      // Slant the two ends to follow the letter edge when the edge is continuous.
      const edge = (list: number[], index: number, fallback: number) =>
        list.length === mid.length && Math.abs(list[index] - fallback) < thickness * 2 ? list[index] : fallback;
      const tl = edge(top, i, x1), tr = edge(top, i + 1, x2);
      const bl = edge(bottom, i, x1), br = edge(bottom, i + 1, x2);
      const n = Number.isFinite(step) ? Math.max(1, Math.ceil((x2 - x1) / step)) : 1;
      const upper = Array.from({ length: n + 1 }, (_, j): Pt => [tl + ((tr - tl) * j) / n, y - thickness / 2]);
      const lower = Array.from({ length: n + 1 }, (_, j): Pt => [br + ((bl - br) * j) / n, y + thickness / 2]);
      out.push({ contours: [polygon([...upper, ...lower].map(fromFrame))], fill: piece.color });
    }
  }
  return out;
}

/** Runs of points that lie inside the piece, turned into ribbons of the given width. */
function ribbons(piece: Piece, s: Sampler, path: Pt[], width: number): Shape[] {
  const out: Shape[] = [];
  let run: Pt[] = [];
  const flush = () => {
    if (run.length > 1) {
      const left: Pt[] = [], right: Pt[] = [];
      for (let i = 0; i < run.length; i++) {
        const a = run[Math.max(0, i - 1)], b = run[Math.min(run.length - 1, i + 1)];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = (-(b[1] - a[1]) / len) * (width / 2), ny = ((b[0] - a[0]) / len) * (width / 2);
        left.push([run[i][0] + nx, run[i][1] + ny]);
        right.push([run[i][0] - nx, run[i][1] - ny]);
      }
      out.push({ contours: [polygon([...left, ...right.reverse()])], fill: piece.color });
    }
    run = [];
  };
  for (const p of path) {
    if (s.inside(p[0], p[1])) run.push(p);
    else flush();
  }
  flush();
  return out;
}

function voronoi(box: ReturnType<typeof bounds>, count: number, rand: () => number) {
  const cols = Math.max(1, Math.round(Math.sqrt(count * (box.w / (box.h || 1)))));
  const rows = Math.max(1, Math.round(count / cols));
  const seeds: Pt[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    seeds.push([box.minX + ((c + 0.1 + rand() * 0.8) / cols) * box.w, box.minY + ((r + 0.1 + rand() * 0.8) / rows) * box.h]);
  }
  return seeds.map((seed) => {
    const planes: HalfPlane[] = [];
    for (const other of seeds) {
      if (other === seed) continue;
      const dx = other[0] - seed[0], dy = other[1] - seed[1];
      const len = Math.hypot(dx, dy) || 1;
      const nx = dx / len, ny = dy / len;
      planes.push({ nx, ny, d: nx * ((seed[0] + other[0]) / 2) + ny * ((seed[1] + other[1]) / 2) });
    }
    return { seed, planes };
  });
}

export function applyStyle(pieces: Piece[], { state, shard }: StyleContext): Shape[] {
  const effect = state.activeEffect;
  const p = state.pattern;
  const box = bounds(pieces);
  const angle = (p.angle * Math.PI) / 180;
  const solid = (): Shape[] => pieces.map((piece) => ({ contours: piece.contours, fill: piece.color }));
  if (!box.w || !box.h || effect === "type") return solid();

  switch (effect) {
    case "dither": {
      const d = state.dither;
      const step = safeStep(pieces, d.cellSize);
      return pieces.flatMap((piece) => halftone(piece, makeSampler(piece), step, d.shape, d.dotSize, (d.angle * Math.PI) / 180));
    }
    case "line": {
      const l = state.line;
      const period = Math.max(3, l.thickness + l.gap);
      return pieces.flatMap((piece) => bands(piece, l.thickness, period, (l.angle * Math.PI) / 180, l.offset + l.seed * 7, 0, 1));
    }
    case "waves": {
      const size = Math.max(3, p.size);
      return pieces.flatMap((piece) =>
        bands(piece, size * p.weight, size, angle, p.seed, size * (0.3 + p.variation / 60), size * 8)
      );
    }
    case "crosshatch": {
      const size = Math.max(4, p.size);
      return pieces.flatMap((piece) => [
        ...bands(piece, size * p.weight * 0.45, size, angle, 0, 0, 1),
        ...bands(piece, size * p.weight * 0.45, size, angle + Math.PI / 2, 0, 0, 1),
      ]);
    }
    case "rings": {
      const size = safeStep(pieces, p.size);
      const rand = random(p.seed);
      const spread = p.variation / 100;
      const cx = box.cx + (rand() - 0.5) * box.w * spread, cy = box.cy + (rand() - 0.5) * box.h * spread;
      const max = Math.hypot(box.w, box.h);
      return pieces.flatMap((piece) => {
        const s = makeSampler(piece);
        const out: Shape[] = [];
        for (let r = size; r < max && out.length < MAX_ELEMENTS; r += size) {
          const n = Math.max(24, Math.min(720, Math.ceil((Math.PI * 2 * r) / 4)));
          const path = Array.from({ length: n + 1 }, (_, i): Pt => [cx + Math.cos((i / n) * Math.PI * 2) * r, cy + Math.sin((i / n) * Math.PI * 2) * r]);
          out.push(...ribbons(piece, s, path, size * p.weight));
        }
        return out;
      });
    }
    case "rays": {
      const count = Math.max(12, Math.min(240, Math.round(1600 / Math.max(4, p.size))));
      const max = Math.hypot(box.w, box.h);
      const cx = box.cx, cy = box.cy + (box.h * (p.variation - 30)) / 100;
      return pieces.flatMap((piece) => {
        const s = makeSampler(piece);
        const out: Shape[] = [];
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2 + angle;
          const half = (Math.PI / count) * p.weight;
          // A wedge: find the inside runs along the ray and give each the local wedge width.
          let start = -1;
          for (let r = 0; r <= max * 1.5; r += 3) {
            const inside = s.inside(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
            if (inside && start < 0) start = r;
            if (!inside && start >= 0) {
              out.push({ fill: piece.color, contours: [polygon([
                [cx + Math.cos(a - half) * start, cy + Math.sin(a - half) * start],
                [cx + Math.cos(a - half) * r, cy + Math.sin(a - half) * r],
                [cx + Math.cos(a + half) * r, cy + Math.sin(a + half) * r],
                [cx + Math.cos(a + half) * start, cy + Math.sin(a + half) * start],
              ])] });
              start = -1;
            }
          }
        }
        return out;
      });
    }
    case "mosaic": {
      const step = safeStep(pieces, p.size);
      const rand = random(p.seed);
      return pieces.flatMap((piece) => {
        const s = makeSampler(piece);
        return grid(s.box, step, angle).flatMap(([x, y]): Shape[] => {
          if (coverage(s, x, y, step) < 0.5) return [];
          const r = (step / 2) * p.weight * 1.3 * (1 - (rand() * p.variation) / 160);
          const turn = ((rand() - 0.5) * p.variation * Math.PI) / 200 + angle;
          return [{ contours: [regular(x, y, r * 1.3, 4, turn + Math.PI / 4)], fill: piece.color }];
        });
      });
    }
    case "lowpoly": {
      const step = safeStep(pieces, p.size * 1.6);
      const rand = random(p.seed);
      return pieces.flatMap((piece) => {
        const s = makeSampler(piece);
        const cols = Math.ceil(s.box.w / step) + 1, rows = Math.ceil(s.box.h / step) + 1;
        const nodes = Array.from({ length: rows + 1 }, (_, r) =>
          Array.from({ length: cols + 1 }, (_, c): Pt => [
            s.box.minX + (c - 0.5) * step + (rand() - 0.5) * step * (p.variation / 100) + (r % 2 ? step / 2 : 0),
            s.box.minY + (r - 0.5) * step + (rand() - 0.5) * step * (p.variation / 100),
          ])
        );
        const out: Shape[] = [];
        const shrink = 1 - (1 - p.weight) * 0.5;
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const a = nodes[r][c], b = nodes[r][c + 1], d = nodes[r + 1][c], e = nodes[r + 1][c + 1];
          for (const tri of [[a, b, d], [b, e, d]] as Pt[][]) {
            const mx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, my = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
            const opacity = 0.55 + rand() * 0.45;
            if (!s.inside(mx, my)) continue;
            out.push({ contours: [polygon(tri.map(([x, y]): Pt => [mx + (x - mx) * shrink, my + (y - my) * shrink]))], fill: piece.color, opacity });
          }
        }
        return out;
      });
    }
    case "truchet": {
      const step = safeStep(pieces, p.size * 1.5);
      const rand = random(p.seed);
      return pieces.flatMap((piece) => {
        const s = makeSampler(piece);
        return grid(s.box, step, 0).flatMap(([x, y]) => {
          const flip = rand() > 0.5 ? 1 : -1;
          return [-1, 1].flatMap((side) => {
            const cornerX = x + (side * step) / 2, cornerY = y + (side * flip * step) / 2;
            const from = Math.atan2(y - cornerY, x - cornerX) - Math.PI / 4;
            const arc = Array.from({ length: 13 }, (_, i): Pt => {
              const a = from + (i / 12) * (Math.PI / 2);
              return [cornerX + (Math.cos(a) * step) / 2, cornerY + (Math.sin(a) * step) / 2];
            });
            return ribbons(piece, s, arc, step * p.weight * 0.35);
          });
        });
      });
    }
    case "confetti": {
      const step = safeStep(pieces, p.size);
      const rand = random(p.seed);
      const kinds = ["dot", "square", "triangle", "star", "cross", "ring", "hexagon"];
      return pieces.flatMap((piece) => {
        const s = makeSampler(piece);
        return grid(s.box, step, angle).flatMap(([x, y]): Shape[] => {
          const jx = x + ((rand() - 0.5) * step * p.variation) / 100;
          const jy = y + ((rand() - 0.5) * step * p.variation) / 100;
          const kind = kinds[Math.floor(rand() * kinds.length)];
          const r = step * p.weight * (0.4 + rand() * 0.45);
          if (!s.inside(jx, jy)) return [];
          return [{ contours: dotShape(kind, jx, jy, r), fill: piece.color }];
        });
      });
    }
    case "slice": {
      const c = state.slice;
      const count = Math.max(2, Math.round(c.pieces));
      const height = box.h / count;
      const rand = random(c.seed);
      const shifts = Array.from({ length: count }, (_, i) =>
        c.mode === "alternate" ? (i % 2 ? -1 : 1) * c.offset : (rand() * 2 - 1) * c.offset
      );
      return pieces.flatMap((piece) => {
        const polys = piece.contours.map(flatten);
        return shifts.flatMap((shift, i): Shape[] => {
          const top = box.minY + i * height, bottom = top + height - Math.min(height * 0.12, 3);
          const contours = polys
            .map((pts) => clipPolygon(pts, [{ nx: 0, ny: -1, d: -top }, { nx: 0, ny: 1, d: bottom }]))
            .filter((pts) => pts.length)
            .map((pts) => polygon(pts.map(([x, y]): Pt => [x + shift, y])));
          return contours.length ? [{ contours, fill: piece.color }] : [];
        });
      });
    }
    case "pixel":
      return pixelSplit(solid(), state.pixel);
    case "crack": {
      const c = state.crack;
      const rand = random(c.seed);
      const cells = voronoi(box, Math.max(4, c.pieces), rand).map(({ seed, planes }) => {
        const dx = (rand() * 2 - 1) * c.scatter, dy = (rand() * 2 - 1) * c.scatter;
        const a = ((rand() * 2 - 1) * c.spread * 0.25 * Math.PI) / 180;
        const move = ([x, y]: Pt): Pt => {
          const rx = x - seed[0], ry = y - seed[1];
          return [seed[0] + rx * Math.cos(a) - ry * Math.sin(a) + dx, seed[1] + rx * Math.sin(a) + ry * Math.cos(a) + dy];
        };
        return { planes: planes.map((pl) => ({ ...pl, d: pl.d - c.gap / 2 })), move };
      });
      return pieces.flatMap((piece) => {
        const polys = piece.contours.map(flatten);
        return cells.flatMap(({ planes, move }): Shape[] => {
          const contours = polys
            .map((pts) => clipPolygon(pts, planes))
            .filter((pts) => pts.length)
            .map((pts) => polygon(pts.map(move)));
          return contours.length ? [{ contours, fill: piece.color }] : [];
        });
      });
    }
    case "boom": {
      const b = state.boom;
      const size = Math.max(2, b.shardSize);
      const step = safeStep(pieces, size * 0.9);
      const rand = random(b.seed);
      const originFor = (own: ReturnType<typeof bounds>): Pt => {
        if (b.origin === "glyph") return [own.cx, own.cy];
        const x = b.origin.includes("left") ? box.minX : b.origin.includes("right") ? box.maxX : box.cx;
        const y = b.origin.startsWith("top") ? box.minY : b.origin.startsWith("bottom") ? box.maxY : box.cy;
        return [x, y];
      };
      return pieces.flatMap((piece) => {
        const s = makeSampler(piece);
        const [ox, oy] = originFor(s.box);
        return grid(s.box, step, 0).flatMap(([x, y]): Shape[] => {
          if (!s.inside(x, y)) return [];
          const a = rand(), c = rand(), turn = rand() * Math.PI * 2;
          const dist = Math.hypot(x - ox, y - oy) || 1;
          const push = a * a * b.spread;
          const px = x + ((x - ox) / dist) * push + (c - 0.5) * b.spread * 0.3;
          const py = y + ((y - oy) / dist) * push + (a - 0.5) * b.spread * 0.3;
          const s2 = size * (0.6 + c * 0.8);
          const contours =
            b.shape === "svg" && shard
              ? shard.map((contour) =>
                  mapContour(contour, ([ux, uy]) => [
                    px + (ux * Math.cos(turn) - uy * Math.sin(turn)) * s2,
                    py + (ux * Math.sin(turn) + uy * Math.cos(turn)) * s2,
                  ])
                )
              : b.shape === "square"
                ? [regular(px, py, s2 * 0.7, 4, turn)]
                : b.shape === "triangle"
                  ? [regular(px, py, s2 * 0.65, 3, turn)]
                  : [circle(px, py, s2 / 2)];
          return [{ contours, fill: piece.color }];
        });
      });
    }
    default:
      return solid();
  }
}

/* ------------------------------------------------------------------- depth */

export function shade(hex: string, amount: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const mix = (v: number) => Math.round(amount < 0 ? v * (1 + amount) : v + (255 - v) * amount);
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((v) => mix(v).toString(16).padStart(2, "0")).join("")}`;
}

/** Extrusion, shadows, echoes and outlines, drawn behind the styled artwork. */
export function applyDepth(shapes: Shape[], source: Piece[], state: TypeboxState): Shape[] {
  const d = state.depth;
  if (d.type === "none" || !d.distance) return shapes;
  const a = (d.angle * Math.PI) / 180;
  const move = (contours: Contour[], k: number) =>
    contours.map((c) => mapContour(c, ([x, y]) => [x + Math.cos(a) * k, y + Math.sin(a) * k]));
  const silhouette = source.flatMap((piece) => piece.contours);
  const nodes = silhouette.reduce((n, c) => n + c.length, 0);
  const behind: Shape[] = [];
  const copy = (k: number, fill: string, opacity?: number) =>
    source.forEach((piece) => behind.push({ contours: move(piece.contours, k), fill, opacity }));

  if (d.type === "shadow") copy(d.distance, d.color, 0.45);
  else if (d.type === "extrude") {
    // Keep the file light: fewer layers when the outline itself is heavy.
    const steps = Math.max(2, Math.min(Math.ceil(d.distance / 2), Math.ceil(24000 / Math.max(1, nodes))));
    for (let i = steps; i >= 1; i--) copy((d.distance * i) / steps, i === steps ? shade(d.color, -0.35) : d.color);
  } else if (d.type === "echo") {
    const count = Math.max(2, Math.round(d.copies));
    for (let i = count; i >= 1; i--) copy(d.distance * i, d.color, 1 - (i - 1) / (count + 0.5));
  } else if (d.type === "outline") {
    const count = Math.max(1, Math.round(d.copies));
    const gapColor = state.color.transparent ? "#ffffff" : state.color.bgColor;
    for (let i = count; i >= 1; i--) {
      for (const [width, color] of [[d.distance * i * 2, d.color], [d.distance * (i * 2 - 1), gapColor]] as const) {
        source.forEach((piece) => behind.push({ contours: piece.contours, fill: color, stroke: color, strokeWidth: width }));
      }
    }
  }
  return [...behind, ...shapes];
}

/* ---------------------------------------------------------------- backdrop */

export function backdropShapes(state: TypeboxState): Shape[] {
  const { type, color, density, seed } = state.backdrop;
  if (type === "none") return [];
  const w = state.artboardWidth, h = state.artboardHeight;
  const cx = w / 2 + state.transform.x, cy = h / 2 + state.transform.y;
  const rand = random(seed);
  const reach = Math.hypot(w, h);
  const amount = Math.max(1, Math.min(10, density));
  const out: Shape[] = [];

  if (type === "sunburst") {
    const rays = 8 + amount * 4;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2, half = Math.PI / rays / 2;
      out.push({ fill: color, contours: [polygon([[cx, cy], [cx + Math.cos(a - half) * reach, cy + Math.sin(a - half) * reach], [cx + Math.cos(a + half) * reach, cy + Math.sin(a + half) * reach]])] });
    }
  } else if (type === "rings") {
    const gap = Math.min(w, h) / (amount * 2 + 4);
    for (let r = gap * (amount * 2 + 3); r > gap; r -= gap * 2) out.push({ fill: color, contours: [circle(cx, cy, r), circle(cx, cy, r - gap)] });
  } else if (type === "dots") {
    const step = Math.min(w, h) / (8 + amount * 4);
    for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) out.push({ fill: color, contours: [circle(x, y, step * 0.12)] });
  } else if (type === "confetti") {
    for (let i = 0; i < amount * 28; i++) {
      const x = rand() * w, y = rand() * h, r = Math.min(w, h) * (0.006 + rand() * 0.012);
      const kind = ["dot", "triangle", "square", "star", "ring"][Math.floor(rand() * 5)];
      out.push({ fill: color, contours: dotShape(kind, x, y, r) });
    }
  } else if (type === "blobs") {
    for (let i = 0; i < amount; i++) {
      const bx = rand() * w, by = rand() * h, r = Math.min(w, h) * (0.08 + rand() * 0.16);
      const points = Array.from({ length: 8 }, (_, j): Pt => {
        const a = (j / 8) * Math.PI * 2, rr = r * (0.65 + rand() * 0.7);
        return [bx + Math.cos(a) * rr, by + Math.sin(a) * rr];
      });
      out.push({ fill: color, opacity: 0.6, contours: [smooth(points)] });
    }
  }
  return out;
}

/** Closed Catmull-Rom curve through the points. */
function smooth(points: Pt[]): Contour {
  const n = points.length;
  return points.map((p, i) => {
    const prev = points[(i - 1 + n) % n], next = points[(i + 1) % n], after = points[(i + 2) % n];
    return [p, [p[0] + (next[0] - prev[0]) / 6, p[1] + (next[1] - prev[1]) / 6], [next[0] - (after[0] - p[0]) / 6, next[1] - (after[1] - p[1]) / 6], next] as Cubic;
  });
}

/* ------------------------------------------------------------------- scene */

export function placePieces(source: Piece[], state: TypeboxState): Piece[] {
  const t = state.transform;
  const cx = state.artboardWidth / 2, cy = state.artboardHeight / 2;
  const rot = (t.rotate * Math.PI) / 180;
  const skewX = Math.tan((t.perspectiveH * Math.PI) / 360);
  const skewY = Math.tan((t.perspectiveV * Math.PI) / 360);
  if (!t.x && !t.y && !rot && !skewX && !skewY) return source;
  return mapPieces(source, ([x, y]) => {
    const dx = x - cx, dy = y - cy;
    const sx = dx + skewX * dy, sy = skewY * dx + dy;
    return [cx + t.x + sx * Math.cos(rot) - sy * Math.sin(rot), cy + t.y + sx * Math.sin(rot) + sy * Math.cos(rot)];
  });
}

function paint(pieces: Piece[], state: TypeboxState): Piece[] {
  const { colorB, colorC } = state.paint;
  // Text has no colours of its own.
  const mode = state.paint.mode === "source" && state.sourceMode === "text" ? "solid" : state.paint.mode;
  if (mode === "source") return pieces;
  if (mode === "gradient") return pieces.map((p) => ({ ...p, color: GRADIENT_FILL }));
  if (mode === "palette") {
    const palette = [state.color.textColor, colorB, colorC];
    // Left to right, so neighbouring letters take different colours.
    const order = pieces.map((p, i) => [bounds([p]).cx, i]).sort((a, b) => a[0] - b[0]);
    const colors = new Array<string>(pieces.length);
    order.forEach(([, i], rank) => (colors[i] = palette[rank % palette.length]));
    return pieces.map((p, i) => ({ ...p, color: colors[i] }));
  }
  return pieces.map((p) => ({ ...p, color: state.color.textColor }));
}

/** `source` is the artwork at its natural place in the middle of the artboard. */
export function buildScene(source: Piece[], state: TypeboxState, shard: Contour[] | null = null): Scene {
  const pieces = paint(warpPieces(placePieces(source, state), state.warp), state);
  const styled = applyStyle(pieces, { state, shard });
  const shapes = [...backdropShapes(state), ...applyDepth(styled, pieces, state)];

  let gradient: Gradient | null = null;
  if (state.paint.mode === "gradient") {
    const box = bounds(pieces);
    const a = (state.paint.angle * Math.PI) / 180;
    const half = (Math.abs(Math.cos(a)) * box.w + Math.abs(Math.sin(a)) * box.h) / 2;
    const spec = state.paint.gradient;
    const sorted = spec ? [...spec.stops].sort((p, q) => p.pos - q.pos) : null;
    const angle = spec ? (spec.angle * Math.PI) / 180 : a;
    const reach = spec ? (Math.abs(Math.cos(angle)) * box.w + Math.abs(Math.sin(angle)) * box.h) / 2 : half;
    gradient = {
      x1: box.cx - Math.cos(angle) * reach, y1: box.cy - Math.sin(angle) * reach,
      x2: box.cx + Math.cos(angle) * reach, y2: box.cy + Math.sin(angle) * reach,
      stops: sorted ? sorted.map((s) => s.color) : [state.color.textColor, state.paint.colorB, state.paint.colorC],
      ...(sorted ? { positions: sorted.map((s) => s.pos) } : {}),
      ...(spec?.type === "radial" ? { x1: box.cx, y1: box.cy, radius: Math.hypot(box.w, box.h) / 2 || 1 } : {}),
    };
  }

  return {
    width: state.artboardWidth,
    height: state.artboardHeight,
    background: state.color.transparent ? null : state.color.bgColor,
    gradient,
    shapes,
  };
}

/* ------------------------------------------------------------------ output */

const num = (v: number) => (Math.round(v * 100) / 100).toString();

export function pathData(contours: Contour[], open = false): string {
  let d = "";
  for (const c of contours) {
    if (!c.length) continue;
    d += `M${num(c[0][0][0])} ${num(c[0][0][1])}`;
    for (const seg of c) {
      const [a, b, e, f] = seg;
      const isLine = isStraight(seg) && Math.hypot(b[0] - lerp(a, f, 1 / 3)[0], b[1] - lerp(a, f, 1 / 3)[1]) < 0.5;
      d += isLine
        ? `L${num(f[0])} ${num(f[1])}`
        : `C${num(b[0])} ${num(b[1])} ${num(e[0])} ${num(e[1])} ${num(f[0])} ${num(f[1])}`;
    }
    if (!open) d += "Z";
  }
  return d;
}

const escapeAttr = (v: string) => v.replace(/[<>"&]/g, "");

export function gradientEnds(shape: Shape) {
  const box = bounds([shape]);
  const a = ((shape.gradient?.angle ?? 0) * Math.PI) / 180;
  const half = (Math.abs(Math.cos(a)) * box.w + Math.abs(Math.sin(a)) * box.h) / 2 || 1;
  return { x1: box.cx - Math.cos(a) * half, y1: box.cy - Math.sin(a) * half, x2: box.cx + Math.cos(a) * half, y2: box.cy + Math.sin(a) * half };
}

/** Canvas fill for a shape: its own gradient, or the colour. */
export function shapeFill(ctx: CanvasRenderingContext2D, shape: Shape, fallback: string | CanvasGradient): string | CanvasGradient {
  if (!shape.gradient) return fallback;
  const box = bounds([shape]);
  const e = gradientEnds(shape);
  const g = shape.gradient.radial
    ? ctx.createRadialGradient(box.cx, box.cy, 0, box.cx, box.cy, Math.hypot(box.w, box.h) / 2 || 1)
    : ctx.createLinearGradient(e.x1, e.y1, e.x2, e.y2);
  for (const stop of colorStops(shape.gradient)) g.addColorStop(Math.max(0, Math.min(1, stop.pos)), stop.color);
  return g;
}

/** The colour stops of a shape gradient, sorted. Two colours when no custom stops are set. */
export function colorStops(g: { a: string; b: string; stops?: GradientStop[] }): GradientStop[] {
  return g.stops?.length ? [...g.stops].sort((p, q) => p.pos - q.pos) : [{ pos: 0, color: g.a }, { pos: 1, color: g.b }];
}

/** Colour of a stop list at position t (clamped). */
export function colorAt(stops: GradientStop[], t: number): string {
  if (t <= stops[0].pos) return stops[0].color;
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i].pos) {
      const span = stops[i].pos - stops[i - 1].pos || 1;
      return mixHex(stops[i - 1].color, stops[i].color, (t - stops[i - 1].pos) / span);
    }
  }
  return stops[stops.length - 1].color;
}

/** The part of a stop list between ta and tb, stretched back to 0..1. */
export function sliceStops(stops: GradientStop[], ta: number, tb: number): GradientStop[] {
  const span = tb - ta || 1;
  return [
    { pos: 0, color: colorAt(stops, ta) },
    ...stops.filter((s) => s.pos > ta && s.pos < tb).map((s) => ({ pos: (s.pos - ta) / span, color: s.color })),
    { pos: 1, color: colorAt(stops, tb) },
  ];
}

/** SVG for shapes; gradients go to `defs` with ids that start with `idPrefix`. */
export function shapesToSvg(shapes: Shape[], idPrefix: string): { defs: string; body: string } {
  let defs = "";
  const body = shapes.map((s, i) => {
    if (!s.gradient || s.open) return shapeToSvg(s);
    const e = gradientEnds(s), id = `${idPrefix}${i}`;
    const stops = colorStops(s.gradient).map((stop) => `<stop offset="${num(Math.max(0, Math.min(1, stop.pos)))}" stop-color="${escapeAttr(stop.color)}"/>`).join("");
    if (s.gradient.radial) {
      const box = bounds([s]);
      defs += `<radialGradient id="${escapeAttr(id)}" gradientUnits="userSpaceOnUse" cx="${num(box.cx)}" cy="${num(box.cy)}" r="${num(Math.hypot(box.w, box.h) / 2 || 1)}">${stops}</radialGradient>`;
    } else {
      defs += `<linearGradient id="${escapeAttr(id)}" gradientUnits="userSpaceOnUse" x1="${num(e.x1)}" y1="${num(e.y1)}" x2="${num(e.x2)}" y2="${num(e.y2)}">${stops}</linearGradient>`;
    }
    return shapeToSvg({ ...s, fill: `url(#${id})` });
  }).join("\n");
  return { defs, body };
}

function shapeToSvg(s: Shape): string {
  if (s.image) {
    const b = bounds([s]);
    const href = escapeAttr(s.image.src.replace(/"/g, ""));
    const opacity = s.opacity !== undefined && s.opacity < 1 ? ` opacity="${num(s.opacity)}"` : "";
    return `<image xlink:href="${href}" href="${href}" x="${num(b.cx - s.image.w / 2)}" y="${num(b.cy - s.image.h / 2)}" width="${num(s.image.w)}" height="${num(s.image.h)}" preserveAspectRatio="none" transform="rotate(${num(s.image.rotate)} ${num(b.cx)} ${num(b.cy)})"${opacity}/>`;
  }
  const stroke = s.stroke ? ` stroke="${escapeAttr(s.stroke)}" stroke-width="${num(s.strokeWidth ?? 1)}" stroke-linejoin="round" stroke-linecap="round"` : "";
  const opacity = s.opacity !== undefined && s.opacity < 1 ? ` opacity="${num(s.opacity)}"` : "";
  return `<path d="${pathData(s.contours, s.open)}" fill="${s.open ? "none" : escapeAttr(s.fill)}" fill-rule="evenodd"${stroke}${opacity}/>`;
}

export function instanceTransform(t: TileInstance): string {
  const sx = t.scale * (t.flipX ? -1 : 1), sy = t.scale * (t.flipY ? -1 : 1);
  return `translate(${num(t.x)} ${num(t.y)})${t.rotate ? ` rotate(${num(t.rotate)})` : ""} scale(${num(sx)} ${num(sy)})`;
}

export function sceneToSvg(scene: Scene, extra = ""): string {
  const { width, height, background } = scene;
  const [ox, oy] = scene.origin ?? [0, 0];
  const gradientDef = Object.entries(sceneGradients(scene)).map(([id, g]) => gradientElement(id, g)).join("");
  const { defs: shapeDefs, body: shapes } = shapesToSvg(scene.shapes, "tb-g");
  const defs = gradientDef || shapeDefs || scene.tile ? `<defs>${gradientDef}${shapeDefs}${scene.tile ? `<g id="tb-tile">\n${shapes}\n</g>` : ""}</defs>\n` : "";
  const body = scene.tile
    ? scene.tile.map((t) => `<use xlink:href="#tb-tile" href="#tb-tile" transform="${instanceTransform(t)}"/>`).join("\n")
    : shapes;
  const bg = background ? `<rect x="${num(ox)}" y="${num(oy)}" width="${width}" height="${height}" fill="${escapeAttr(background)}"/>\n` : "";
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="${num(ox)} ${num(oy)} ${width} ${height}">\n${defs}${bg}${body}\n${extra}</svg>`;
}

/* ------------------------------------------------------------------ tiling */

export interface TileOptions {
  layout: "grid" | "halfdrop" | "brick" | "mirror" | "scatter";
  scale: number;
  gapX: number;
  gapY: number;
  rotateVar: number;
  scaleVar: number;
  seed: number;
}

/** Cells per repeat for layouts that can be tiled without a visible seam. */
export function tilePeriod(layout: TileOptions["layout"]): [number, number] | null {
  switch (layout) {
    case "grid": return [1, 1];
    case "halfdrop": return [2, 1];
    case "brick": return [1, 2];
    case "mirror": return [2, 2];
    default: return null;
  }
}

const mod = (n: number, m: number) => ((n % m) + m) % m;

/**
 * Copies that cover `region`. With `period` the random variation repeats every
 * period, so the result can be used as a seamless tile.
 */
export function tileInstances(
  t: TileOptions,
  cellW: number,
  cellH: number,
  region: { x0: number; y0: number; x1: number; y1: number },
  origin: Pt,
  period: [number, number] | null
): TileInstance[] {
  const out: TileInstance[] = [];
  const c0 = Math.floor((region.x0 - origin[0]) / cellW) - 1, c1 = Math.ceil((region.x1 - origin[0]) / cellW) + 1;
  const r0 = Math.floor((region.y0 - origin[1]) / cellH) - 1, r1 = Math.ceil((region.y1 - origin[1]) / cellH) + 1;
  for (let row = r0; row <= r1; row++) {
    for (let col = c0; col <= c1; col++) {
      const kc = period ? mod(col, period[0]) : col, kr = period ? mod(row, period[1]) : row;
      const rand = random(t.seed + kc * 997 + kr * 31 + 1);
      const [a, b, c] = [rand(), rand(), rand()];
      let x = col * cellW, y = row * cellH;
      if (t.layout === "halfdrop" && mod(col, 2) === 1) y += cellH / 2;
      if (t.layout === "brick" && mod(row, 2) === 1) x += cellW / 2;
      let rotate = (b - 0.5) * 2 * t.rotateVar;
      if (t.layout === "scatter") {
        x += (a - 0.5) * cellW * 0.7;
        y += (c - 0.5) * cellH * 0.7;
        rotate += (a - 0.5) * 60;
      }
      out.push({
        x: origin[0] + x,
        y: origin[1] + y,
        rotate,
        scale: t.scale * (1 + (c - 0.5) * 2 * (t.scaleVar / 100)),
        flipX: t.layout === "mirror" && mod(col, 2) === 1,
        flipY: t.layout === "mirror" && mod(row, 2) === 1,
      });
    }
  }
  return out;
}

/**
 * Repeats the whole artwork as a pattern. `seamless` returns one repeat of it,
 * sized so that copies placed side by side join without a seam.
 */
export function tileScene(scene: Scene, t: TileOptions, seamless = false): Scene {
  const box = bounds(scene.shapes);
  if (!box.w || !box.h) return scene;
  const move = ([x, y]: Pt): Pt => [x - box.cx, y - box.cy];
  const shapes = scene.shapes.map((s) => ({ ...s, contours: s.contours.map((c) => mapContour(c, move)) }));
  const shift = (g: Gradient): Gradient => ({ ...g, x1: g.x1 - box.cx, y1: g.y1 - box.cy, x2: g.x2 - box.cx, y2: g.y2 - box.cy });
  const gradient = scene.gradient ? shift(scene.gradient) : null;
  const gradients = scene.gradients ? Object.fromEntries(Object.entries(scene.gradients).map(([id, g]) => [id, shift(g)])) : undefined;
  // At most about fifty copies across, so a tiny motif cannot freeze the page.
  const cellW = Math.max(box.w * t.scale + t.gapX, scene.width / 50, 4);
  const cellH = Math.max(box.h * t.scale + t.gapY, scene.height / 50, 4);

  if (seamless) {
    const period = tilePeriod(t.layout);
    if (!period) throw new Error("Scatter cannot make a seamless tile. Choose Grid, Half drop, Brick or Mirror.");
    const w = cellW * period[0], h = cellH * period[1];
    const origin: Pt = [0, 0];
    return {
      ...scene, shapes, gradient, gradients, width: Math.round(w * 100) / 100, height: Math.round(h * 100) / 100,
      origin: [-cellW / 2, -cellH / 2],
      tile: tileInstances(t, cellW, cellH, { x0: -cellW / 2, y0: -cellH / 2, x1: w - cellW / 2, y1: h - cellH / 2 }, origin, period),
    };
  }
  const region = { x0: 0, y0: 0, x1: scene.width, y1: scene.height };
  return { ...scene, shapes, gradient, gradients, tile: tileInstances(t, cellW, cellH, region, [scene.width / 2, scene.height / 2], null) };
}
