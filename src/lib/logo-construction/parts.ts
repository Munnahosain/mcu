// Splits a parsed logo into its symbol ("mark") and lettering ("text") so that
// grids, patterns and app icons use only the mark, while lockups can use both.

import { type Box, type LogoShape, type ParsedLogo, type Seg, contoursToD, svgToDataUrl } from "./engine";

export type PartRole = "mark" | "text";

export interface LogoComponent {
  id: number;
  shapes: number[];   // indices into parsed.shapes
  box: Box;
  role: PartRole;
  src: string;        // small SVG data URL for the picker
}

export interface LogoParts {
  components: LogoComponent[];
  mark: ParsedLogo | null;
  text: ParsedLogo | null;
  hasText: boolean;
  hasMark: boolean;
}

function segBox(s: Seg, b: { x0: number; y0: number; x1: number; y1: number }) {
  const pts = s.line ? [s.p0, s.p3] : Array.from({ length: 9 }, (_, i) => {
    const t = i / 8, m = 1 - t;
    return {
      x: m * m * m * s.p0.x + 3 * m * m * t * s.c1.x + 3 * m * t * t * s.c2.x + t * t * t * s.p3.x,
      y: m * m * m * s.p0.y + 3 * m * m * t * s.c1.y + 3 * m * t * t * s.c2.y + t * t * t * s.p3.y,
    };
  });
  for (const p of pts) {
    b.x0 = Math.min(b.x0, p.x); b.y0 = Math.min(b.y0, p.y);
    b.x1 = Math.max(b.x1, p.x); b.y1 = Math.max(b.y1, p.y);
  }
}

export function shapeBox(s: LogoShape): Box {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const c of s.contours) for (const seg of c.segs) segBox(seg, b);
  if (!isFinite(b.x0)) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 };
}

const union = (a: Box, b: Box): Box => {
  const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y);
  const x1 = Math.max(a.x + a.w, b.x + b.w), y1 = Math.max(a.y + a.h, b.y + b.h);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};

const gap = (a: Box, b: Box) => {
  const dx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w));
  const dy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
  return Math.hypot(dx, dy);
};

export function subsetLogo(parsed: ParsedLogo, idx: number[]): ParsedLogo | null {
  if (!idx.length) return null;
  const shapes = idx.map((i) => parsed.shapes[i]);
  const box = shapes.map(shapeBox).reduce(union);
  return { shapes, bbox: box, defs: parsed.defs };
}

export function logoToSvg(p: ParsedLogo): string {
  const { x, y, w, h } = p.bbox;
  const body = p.shapes.map((s) => {
    const stroke = s.stroke === "none" ? "" : ` stroke="${s.stroke}" stroke-width="${s.strokeWidth}"`;
    return `<path d="${contoursToD(s.contours)}" fill="${s.fill}" fill-rule="${s.fillRule}"${s.opacity < 1 ? ` opacity="${s.opacity}"` : ""}${stroke}/>`;
  }).join("");
  const defs = p.defs?.length ? `<defs>${p.defs.join("")}</defs>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}">${defs}${body}</svg>`;
}

export const logoToDataUrl = (p: ParsedLogo) => svgToDataUrl(logoToSvg(p));

/** Heuristic split. `overrides` maps component id -> forced role. */
export function analyzeParts(parsed: ParsedLogo, overrides: Record<number, PartRole> = {}): LogoParts {
  const boxes = parsed.shapes.map(shapeBox);
  const n = boxes.length;
  const whole = boxes.reduce(union, boxes[0] ?? { x: 0, y: 0, w: 1, h: 1 });
  const thr = Math.max(whole.w, whole.h) * 0.025;

  // 1. connected components by bbox proximity
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (gap(boxes[i], boxes[j]) <= thr) parent[find(i)] = find(j);
  const byRoot = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    byRoot.set(r, [...(byRoot.get(r) ?? []), i]);
  }
  // specks (tiny next to the whole logo) join the nearest component instead of becoming parts of their own
  const wholeArea = whole.w * whole.h;
  const groups = [...byRoot.values()];
  const bigGroups = groups.filter((g) => g.map((i) => boxes[i]).reduce(union).w * g.map((i) => boxes[i]).reduce(union).h >= wholeArea * 0.003);
  if (bigGroups.length) {
    for (const g of groups) {
      if (bigGroups.includes(g)) continue;
      const gb = g.map((i) => boxes[i]).reduce(union);
      let near = bigGroups[0], nd = Infinity;
      for (const bgp of bigGroups) {
        const d = gap(gb, bgp.map((i) => boxes[i]).reduce(union));
        if (d < nd) { nd = d; near = bgp; }
      }
      near.push(...g);
    }
    byRoot.clear();
    bigGroups.forEach((g, i) => byRoot.set(i, g));
  }
  const comps = [...byRoot.values()].map((shapes, id) => {
    const box = shapes.map((i) => boxes[i]).reduce(union);
    return { id, shapes, box, area: box.w * box.h, role: "mark" as PartRole };
  }).sort((a, b) => a.box.x - b.box.x);
  comps.forEach((c, i) => (c.id = i));

  // 2. find a row of similar, letter-like components = lettering
  const cy = (c: { box: Box }) => c.box.y + c.box.h / 2;
  let best: typeof comps = [];
  for (const seed of comps) {
    const grp = comps.filter((c) => Math.abs(c.box.h - seed.box.h) < 0.4 * seed.box.h && Math.abs(cy(c) - cy(seed)) < 0.3 * seed.box.h && c.box.w / Math.max(c.box.h, 1) < 1.7);
    if (grp.length > best.length || (grp.length === best.length && grp.reduce((s, c) => s + c.area, 0) > best.reduce((s, c) => s + c.area, 0))) best = grp;
  }
  let textSet = new Set<number>();
  if (best.length >= 2) {
    // a big compact symbol next to letters is the mark, not a letter
    const med = [...best].map((c) => c.area).sort((a, b) => a - b)[Math.floor(best.length / 2)];
    const trimmed = best.filter((c) => !(c.area > 1.8 * med && c.shapes.length >= 1 && best.length >= 3 && c.area === Math.max(...best.map((x) => x.area)) && c.box.w / c.box.h > 0.7 && c.box.w / c.box.h < 1.4));
    if (trimmed.length >= 2) {
      const rowBox = trimmed.map((c) => c.box).reduce(union);
      textSet = new Set(trimmed.map((c) => c.id));
      // dots, accents, small bits inside the lettering band
      const band = { x: rowBox.x - rowBox.h * 0.2, y: rowBox.y - rowBox.h * 0.3, w: rowBox.w + rowBox.h * 0.4, h: rowBox.h * 1.6 };
      for (const c of comps) {
        const mx = c.box.x + c.box.w / 2, my = c.box.y + c.box.h / 2;
        if (!textSet.has(c.id) && c.area < med * 0.35 && mx > band.x && mx < band.x + band.w && my > band.y && my < band.y + band.h) textSet.add(c.id);
      }
    }
  }
  const everythingIsText = textSet.size === comps.length;
  for (const c of comps) c.role = textSet.has(c.id) && !everythingIsText ? "text" : "mark";
  for (const c of comps) if (overrides[c.id]) c.role = overrides[c.id];

  const markIdx = comps.filter((c) => c.role === "mark").flatMap((c) => c.shapes);
  const textIdx = comps.filter((c) => c.role === "text").flatMap((c) => c.shapes);
  const components: LogoComponent[] = comps.map((c) => ({
    id: c.id, shapes: c.shapes, box: c.box, role: c.role,
    src: logoToDataUrl(subsetLogo(parsed, c.shapes) as ParsedLogo),
  }));
  return {
    components,
    mark: subsetLogo(parsed, markIdx),
    text: subsetLogo(parsed, textIdx),
    hasMark: markIdx.length > 0,
    hasText: textIdx.length > 0,
  };
}
