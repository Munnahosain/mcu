import type { VectorObject } from "./document.ts";
import { objectBounds, type Box } from "./paths.ts";

export interface Guide { axis: "x" | "y"; pos: number }
export interface SnapLine { axis: "x" | "y"; pos: number }

export interface SnapSettings {
  on: boolean;
  /** Grid spacing in px; 0 means no grid snapping. */
  grid: number;
  guides: Guide[];
  artboard: { width: number; height: number };
}

/** Lines worth snapping to: artboard edges and centre, guides, edges and centres of other objects. */
export function snapTargets(objects: VectorObject[], excludeIds: string[], s: SnapSettings) {
  const x = [0, s.artboard.width / 2, s.artboard.width];
  const y = [0, s.artboard.height / 2, s.artboard.height];
  for (const g of s.guides) (g.axis === "x" ? x : y).push(g.pos);
  for (const o of objects) {
    if (o.hidden || excludeIds.includes(o.id)) continue;
    const b = objectBounds(o);
    x.push(b.minX, (b.minX + b.maxX) / 2, b.maxX);
    y.push(b.minY, (b.minY + b.maxY) / 2, b.maxY);
  }
  return { x, y };
}

function best(values: number[], targets: number[], grid: number, threshold: number) {
  let pick: { delta: number; pos: number; line: boolean } | null = null;
  for (const v of values) {
    const candidates = targets.map((t) => ({ t, line: true }));
    if (grid > 0) candidates.push({ t: Math.round(v / grid) * grid, line: false });
    for (const { t, line } of candidates) {
      const d = t - v;
      if (Math.abs(d) <= threshold && (!pick || Math.abs(d) < Math.abs(pick.delta))) pick = { delta: d, pos: t, line };
    }
  }
  return pick;
}

/** How far to nudge a box so its edges or centre meet a target. */
export function snapBox(box: Box, targets: { x: number[]; y: number[] }, grid: number, threshold: number) {
  const px = best([box.minX, (box.minX + box.maxX) / 2, box.maxX], targets.x, grid, threshold);
  const py = best([box.minY, (box.minY + box.maxY) / 2, box.maxY], targets.y, grid, threshold);
  const lines: SnapLine[] = [];
  if (px?.line) lines.push({ axis: "x", pos: px.pos });
  if (py?.line) lines.push({ axis: "y", pos: py.pos });
  return { dx: px?.delta ?? 0, dy: py?.delta ?? 0, lines };
}

export function snapPoint(p: { x: number; y: number }, targets: { x: number[]; y: number[] }, grid: number, threshold: number) {
  const r = snapBox({ minX: p.x, maxX: p.x, minY: p.y, maxY: p.y }, targets, grid, threshold);
  return { x: p.x + r.dx, y: p.y + r.dy };
}
