// Chooses which part of a logo becomes the app icon / pattern motif.
// A full lockup (symbol + wordmark + tagline) is never a good icon, so we pick a
// focal element automatically and let the user override it with a marquee.

import { type Box, type LogoShape, type ParsedLogo, contoursToD, svgToDataUrl } from "./engine";
import { type LogoParts, shapeBox, subsetLogo } from "./parts";

export interface IconRect { x0: number; y0: number; x1: number; y1: number } // normalised to the logo bbox

export type IconFocus = { kind: "auto" } | { kind: "all" } | { kind: "rect"; rect: IconRect };

const union = (a: Box, b: Box): Box => {
  const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y);
  return { x: x0, y: y0, w: Math.max(a.x + a.w, b.x + b.w) - x0, h: Math.max(a.y + a.h, b.y + b.h) - y0 };
};
const gapOf = (a: Box, b: Box) => Math.hypot(
  Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w)),
  Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h)),
);

/** Shapes whose centre falls inside the marquee (like an Illustrator selection box). */
export function shapesInRect(parsed: ParsedLogo, r: IconRect): number[] {
  const { x, y, w, h } = parsed.bbox;
  const out: number[] = [];
  parsed.shapes.forEach((s: LogoShape, i) => {
    const b = shapeBox(s);
    const cx = (b.x + b.w / 2 - x) / w, cy = (b.y + b.h / 2 - y) / h;
    if (cx >= Math.min(r.x0, r.x1) && cx <= Math.max(r.x0, r.x1) && cy >= Math.min(r.y0, r.y1) && cy <= Math.max(r.y0, r.y1)) out.push(i);
  });
  return out;
}

/** Best guess at the icon-worthy element of a logo. */
export function autoIconShapes(parsed: ParsedLogo, parts: LogoParts | null): number[] {
  const all = parsed.shapes.map((_, i) => i);
  if (all.length <= 1) return all;

  // A clean symbol next to separate lettering: the symbol is the icon.
  if (parts && parts.hasMark && parts.hasText) {
    return parts.components.filter((c) => c.role === "mark").flatMap((c) => c.shapes);
  }

  // Otherwise group touching shapes tightly and score the groups.
  const boxes = parsed.shapes.map(shapeBox);
  const whole = parsed.bbox;
  const wholeArea = whole.w * whole.h;
  const thr = Math.max(whole.w, whole.h) * 0.006;
  const parent = all.map((i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (gapOf(boxes[i], boxes[j]) <= thr) parent[find(i)] = find(j);
  const map = new Map<number, number[]>();
  all.forEach((i) => map.set(find(i), [...(map.get(find(i)) ?? []), i]));
  const groups = [...map.values()].map((idx) => ({ idx, box: idx.map((i) => boxes[i]).reduce(union) }));

  // everything is one blob: nothing to focus on
  const top = groups.reduce((a, b) => (b.box.w * b.box.h > a.box.w * a.box.h ? b : a));
  if (groups.length === 1 || (top.box.w * top.box.h) / wholeArea > 0.7) return all;

  let best = groups[0], bestScore = -Infinity;
  for (const g of groups) {
    const a = (g.box.w * g.box.h) / wholeArea;
    if (a < 0.015) continue;
    const aspect = Math.max(g.box.w, g.box.h) / Math.max(1e-6, Math.min(g.box.w, g.box.h));
    const pos = ((g.box.x + g.box.w / 2 - whole.x) / whole.w) * 0.6 + ((g.box.y + g.box.h / 2 - whole.y) / whole.h) * 0.4;
    const score = (Math.sqrt(a) * (1 - 0.6 * pos)) / (aspect > 2.2 ? aspect / 2.2 : 1);
    if (score > bestScore) { bestScore = score; best = g; }
  }
  // pull in groups that sit inside the chosen one (eyes, shines, counters drawn separately)
  const out = new Set(best.idx);
  for (const g of groups) {
    if (g === best) continue;
    const c = { x: g.box.x + g.box.w / 2, y: g.box.y + g.box.h / 2 };
    if (c.x >= best.box.x && c.x <= best.box.x + best.box.w && c.y >= best.box.y && c.y <= best.box.y + best.box.h) g.idx.forEach((i) => out.add(i));
  }
  return [...out];
}

export function iconShapeIndexes(parsed: ParsedLogo, parts: LogoParts | null, focus: IconFocus): number[] {
  if (focus.kind === "all") return parsed.shapes.map((_, i) => i);
  if (focus.kind === "rect") {
    const idx = shapesInRect(parsed, focus.rect);
    if (idx.length) return idx;
  }
  return autoIconShapes(parsed, parts);
}

const lightness = (c: string) => {
  const m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/.exec(c);
  if (m) return (0.2126 * +m[1] + 0.7152 * +m[2] + 0.0722 * +m[3]) / 255;
  const h = /^#([0-9a-f]{6})$/i.exec(c.trim());
  if (h) { const n = parseInt(h[1], 16); return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; }
  return /^(white|#fff)$/i.test(c.trim()) ? 1 : 0.3;
};

/**
 * White version of a logo for coloured tiles, as an SVG data URL. Shapes that were
 * almost white in the original (eyes, highlights, counters) are knocked out with a mask,
 * so interior detail survives instead of becoming one flat blob.
 */
export function whiteLogoUrl(p: ParsedLogo): string {
  const { x, y, w, h } = p.bbox;
  const body = p.shapes.map((s) => {
    const fill = s.fill === "none" ? "none" : lightness(s.fill) > 0.88 ? "#000" : "#fff";
    const stroke = s.stroke === "none" ? "" : ` stroke="${lightness(s.stroke) > 0.88 ? "#000" : "#fff"}" stroke-width="${s.strokeWidth}"`;
    return `<path d="${contoursToD(s.contours)}" fill="${fill}" fill-rule="${s.fillRule}"${s.opacity < 1 ? ` opacity="${s.opacity}"` : ""}${stroke}/>`;
  }).join("");
  const pd = Math.max(w, h) * 0.02;
  const bx = x - pd, by = y - pd, bw = w + pd * 2, bh = h + pd * 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bx} ${by} ${bw} ${bh}" width="${bw}" height="${bh}"><defs><mask id="k" maskUnits="userSpaceOnUse" x="${bx}" y="${by}" width="${bw}" height="${bh}">${body}</mask></defs><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="#fff" mask="url(#k)"/></svg>`;
  return svgToDataUrl(svg);
}

export { subsetLogo };
