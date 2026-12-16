/**
 * Editable Bézier paths (pen tool), shape conversion and boolean operations.
 * No DOM dependencies, so it can be tested with `node --test`.
 */
import polygonClipping from "polygon-clipping";
import type { PathNode, SubPath, VectorObject } from "./document.ts";
import { circle, flatten, mapContour, pixelSplit, polygon, type Contour, type Cubic, type Pt, type Shape } from "./vector.ts";

/** Anchor and its two handles, in artboard coordinates. */
export interface WorldNode { p: Pt; i: Pt; o: Pt }
export interface WorldSub { nodes: WorldNode[]; closed: boolean }

export const PATH_FILL = "#16c784";

/* --------------------------------------------------------- coordinates */

export function localToWorld(o: VectorObject, [lx, ly]: Pt): Pt {
  const a = (o.rotation * Math.PI) / 180;
  return [o.x + o.width / 2 + lx * Math.cos(a) - ly * Math.sin(a), o.y + o.height / 2 + lx * Math.sin(a) + ly * Math.cos(a)];
}

const unit = (o: VectorObject, x: number, y: number): Pt => localToWorld(o, [(x - 0.5) * o.width, (y - 0.5) * o.height]);

export function worldSubs(o: VectorObject): WorldSub[] {
  return (o.subpaths ?? []).map((sub) => ({
    closed: sub.closed,
    nodes: sub.nodes.map((n) => ({ p: unit(o, n.x, n.y), i: unit(o, n.ix, n.iy), o: unit(o, n.ox, n.oy) })),
  }));
}

/** Stores world-space paths in an object. Rotation is baked in. */
export function withSubs(base: VectorObject, subs: WorldSub[]): VectorObject {
  const all = subs.flatMap((s) => s.nodes.flatMap((n) => [n.p, n.i, n.o]));
  if (!all.length) return { ...base, subpaths: [] };
  const minX = Math.min(...all.map((p) => p[0])), maxX = Math.max(...all.map((p) => p[0]));
  const minY = Math.min(...all.map((p) => p[1])), maxY = Math.max(...all.map((p) => p[1]));
  const width = Math.max(maxX - minX, 1), height = Math.max(maxY - minY, 1);
  const u = (p: Pt): [number, number] => [(p[0] - minX) / width, (p[1] - minY) / height];
  const subpaths: SubPath[] = subs.map((s) => ({
    closed: s.closed,
    nodes: s.nodes.map((n) => {
      const [x, y] = u(n.p), [ix, iy] = u(n.i), [ox, oy] = u(n.o);
      return { x, y, ix, iy, ox, oy };
    }),
  }));
  return { ...base, type: "path", x: minX, y: minY, width, height, rotation: 0, subpaths };
}

/* -------------------------------------------------- nodes <-> outlines */

export function subToContour(sub: WorldSub): Contour {
  const n = sub.nodes.length;
  const count = sub.closed ? n : n - 1;
  const out: Contour = [];
  for (let k = 0; k < count; k++) {
    const a = sub.nodes[k], b = sub.nodes[(k + 1) % n];
    out.push([a.p, a.o, b.i, b.p]);
  }
  return out;
}

export function contourToSub(contour: Contour, closed = true): WorldSub {
  const n = contour.length;
  const nodes: WorldNode[] = contour.map((seg, k) => ({ p: seg[0], o: seg[1], i: contour[(k - 1 + n) % n][2] }));
  if (!closed) {
    const last = contour[n - 1];
    nodes.push({ p: last[3], i: last[2], o: last[3] });
    nodes[0].i = nodes[0].p;
  }
  return { nodes, closed };
}

const star = (o: VectorObject): Pt[] =>
  Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 10;
    const r = i % 2 ? 0.42 : 1;
    return localToWorld(o, [Math.cos(a) * o.width * 0.48 * r, Math.sin(a) * o.height * 0.48 * r]);
  });

/** Outlines of any object in artboard coordinates. */
export function objectSubs(o: VectorObject): WorldSub[] {
  const { width: w, height: h } = o;
  switch (o.type) {
    case "path": return worldSubs(o);
    case "rectangle": {
      const r = Math.min(o.radius ?? 0, Math.abs(w) / 2, Math.abs(h) / 2);
      if (r > 0.01) {
        const hw = w / 2, hh = h / 2, k = 0.5523;
        const nodes: WorldNode[] = [];
        // Each corner: the point where the curve starts and the point where it ends.
        for (const [sx, sy, entry, exit] of [
          [1, -1, [-r, 0], [0, r]], [1, 1, [0, -r], [-r, 0]], [-1, 1, [r, 0], [0, -r]], [-1, -1, [0, r], [r, 0]],
        ] as [number, number, Pt, Pt][]) {
          const cx = sx * hw, cy = sy * hh;
          const e: Pt = [cx + entry[0], cy + entry[1]], x: Pt = [cx + exit[0], cy + exit[1]];
          const world = (p: Pt) => localToWorld(o, p);
          nodes.push({ p: world(e), i: world(e), o: world([e[0] + (cx - e[0]) * k, e[1] + (cy - e[1]) * k]) });
          nodes.push({ p: world(x), i: world([x[0] + (cx - x[0]) * k, x[1] + (cy - x[1]) * k]), o: world(x) });
        }
        return [{ nodes, closed: true }];
      }
      return [contourToSub(polygon([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map((p) => localToWorld(o, p as Pt))))];
    }
    case "ellipse": return [contourToSub(mapContour(circle(0, 0, 1), ([x, y]) => localToWorld(o, [x * Math.abs(w / 2), y * Math.abs(h / 2)])))];
    case "triangle": return [contourToSub(polygon(Array.from({ length: 3 }, (_, i): Pt => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 3;
      return localToWorld(o, [Math.cos(a) * w * 0.48, Math.sin(a) * h * 0.48]);
    })))];
    case "star": return [contourToSub(polygon(star(o)))];
    default: {
      const a = localToWorld(o, [-w / 2, -h / 2]), b = localToWorld(o, [w / 2, h / 2]);
      return [{ closed: false, nodes: [{ p: a, i: a, o: a }, { p: b, i: b, o: b }] }];
    }
  }
}

/** The object as one editable path. */
export function toPathObject(o: VectorObject): VectorObject {
  return withSubs(o, objectSubs(o));
}

/** Vector shapes ready to paint, for patterns and exports. */
export function objectToShapes(o: VectorObject): Shape[] {
  if (o.hidden) return [];
  const opacity = o.opacity < 1 ? o.opacity : undefined;
  const subs = objectSubs(o);
  const closed = subs.filter((s) => s.closed && s.nodes.length > 1).map(subToContour);
  const out: Shape[] = [];
  if (closed.length) {
    out.push({ contours: closed, fill: o.fill, opacity, ...(o.fill !== "none" && o.gradient ? { gradient: { a: o.gradient.stops[0].color, b: o.gradient.stops[o.gradient.stops.length - 1].color, angle: o.gradient.angle, stops: o.gradient.stops, radial: o.gradient.type === "radial" } } : o.fillB && o.fill !== "none" ? { gradient: { a: o.fill, b: o.fillB, angle: o.gradientAngle ?? 90 } } : {}), ...(o.strokeWidth > 0 ? { stroke: o.stroke, strokeWidth: o.strokeWidth } : {}) });
  }
  for (const s of subs.filter((x) => !x.closed && x.nodes.length > 1)) {
    out.push({ contours: [subToContour(s)], open: true, fill: "none", opacity, stroke: o.stroke, strokeWidth: Math.max(o.strokeWidth, 1) });
  }
  const body = o.split && o.type !== "line" ? pixelSplit(out, o.split) : out;
  if (o.shadow && closed.length) {
    const { x, y, color, opacity: strength } = o.shadow;
    const shadow: Shape = { contours: closed.map((c) => mapContour(c, ([px, py]) => [px + x, py + y])), fill: color, opacity: Math.max(0, Math.min(1, strength)) * o.opacity };
    return [shadow, ...body];
  }
  return body;
}

/* ------------------------------------------------------------- editing */

/** Soft handles from the neighbouring points. */
export function smoothNode(sub: WorldSub, index: number): WorldNode {
  const n = sub.nodes.length;
  const node = sub.nodes[index];
  const prev = sub.nodes[sub.closed ? (index - 1 + n) % n : Math.max(0, index - 1)].p;
  const next = sub.nodes[sub.closed ? (index + 1) % n : Math.min(n - 1, index + 1)].p;
  const dx = (next[0] - prev[0]) / 6, dy = (next[1] - prev[1]) / 6;
  return { p: node.p, i: [node.p[0] - dx, node.p[1] - dy], o: [node.p[0] + dx, node.p[1] + dy] };
}

export const isCorner = (n: WorldNode) => n.i[0] === n.p[0] && n.i[1] === n.p[1] && n.o[0] === n.p[0] && n.o[1] === n.p[1];

/* ------------------------------------------------------------ booleans */

export type BooleanOp = "union" | "subtract" | "intersect" | "exclude";

type Ring = [number, number][];

function regionOf(o: VectorObject): polygonClipping.MultiPolygon {
  const rings: Ring[] = objectSubs(o)
    .filter((s) => s.closed && s.nodes.length > 2)
    .map((s) => flatten(subToContour(s)).map((p): [number, number] => [p[0], p[1]]));
  if (!rings.length) return [];
  // Several outlines in one object follow the even-odd rule, like the fill does.
  const [first, ...rest] = rings.map((ring) => [[ring]] as polygonClipping.MultiPolygon);
  return rest.length ? polygonClipping.xor(first, ...rest) : first;
}

/**
 * Combines `top` with the object below it. Subtract cuts `top` out of `below`.
 * Curves become straight segments of a few pixels each.
 */
export function booleanObjects(op: BooleanOp, top: VectorObject, below: VectorObject): VectorObject | null {
  const a = regionOf(below), b = regionOf(top);
  if (!a.length || !b.length) return null;
  const result =
    op === "union" ? polygonClipping.union(a, b)
    : op === "subtract" ? polygonClipping.difference(a, b)
    : op === "intersect" ? polygonClipping.intersection(a, b)
    : polygonClipping.xor(a, b);
  const subs: WorldSub[] = result.flatMap((polygon) =>
    polygon.map((ring) => {
      const points = ring.slice(0, ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? -1 : undefined);
      return { closed: true, nodes: points.map(([x, y]): WorldNode => ({ p: [x, y], i: [x, y], o: [x, y] })) };
    })
  );
  if (!subs.length) return null;
  return withSubs({ ...below, name: "Combined", type: "path" }, subs);
}

/* --------------------------------------------- selection, align, distribute */

export interface Box { minX: number; minY: number; maxX: number; maxY: number }

export function objectBounds(o: VectorObject): Box {
  const pts = objectSubs(o).flatMap((s) => flatten(subToContour(s)));
  if (!pts.length) return { minX: o.x, minY: o.y, maxX: o.x + o.width, maxY: o.y + o.height };
  return {
    minX: Math.min(...pts.map((p) => p[0])), maxX: Math.max(...pts.map((p) => p[0])),
    minY: Math.min(...pts.map((p) => p[1])), maxY: Math.max(...pts.map((p) => p[1])),
  };
}

/** Ids to select when `id` is clicked: its whole group, and with `additive` the current selection too. */
export function expandSelection(objects: VectorObject[], current: string[], id: string, additive: boolean): string[] {
  const target = objects.find((o) => o.id === id);
  const ids = target?.groupId ? objects.filter((o) => o.groupId === target.groupId).map((o) => o.id) : [id];
  if (!additive) return ids;
  const all = ids.every((x) => current.includes(x));
  return all ? current.filter((x) => !ids.includes(x)) : [...current.filter((x) => !ids.includes(x)), ...ids];
}

export type AlignMode = "left" | "centerX" | "right" | "top" | "centerY" | "bottom";

/** One object aligns to the artboard, several align to each other. */
export function alignObjects(objects: VectorObject[], ids: string[], mode: AlignMode, artboard: { width: number; height: number }): VectorObject[] {
  const chosen = objects.filter((o) => ids.includes(o.id) && !o.locked);
  if (!chosen.length) return objects;
  const boxes = new Map(chosen.map((o) => [o.id, objectBounds(o)]));
  const all = [...boxes.values()];
  const target: Box = chosen.length === 1
    ? { minX: 0, minY: 0, maxX: artboard.width, maxY: artboard.height }
    : { minX: Math.min(...all.map((b) => b.minX)), minY: Math.min(...all.map((b) => b.minY)), maxX: Math.max(...all.map((b) => b.maxX)), maxY: Math.max(...all.map((b) => b.maxY)) };
  return objects.map((o) => {
    const b = boxes.get(o.id);
    if (!b) return o;
    const dx = mode === "left" ? target.minX - b.minX : mode === "right" ? target.maxX - b.maxX : mode === "centerX" ? (target.minX + target.maxX) / 2 - (b.minX + b.maxX) / 2 : 0;
    const dy = mode === "top" ? target.minY - b.minY : mode === "bottom" ? target.maxY - b.maxY : mode === "centerY" ? (target.minY + target.maxY) / 2 - (b.minY + b.maxY) / 2 : 0;
    return { ...o, x: o.x + dx, y: o.y + dy };
  });
}

/** Equal gaps between three or more objects along one axis. */
export function distributeObjects(objects: VectorObject[], ids: string[], axis: "x" | "y"): VectorObject[] {
  const chosen = objects.filter((o) => ids.includes(o.id) && !o.locked);
  if (chosen.length < 3) return objects;
  const lo = axis === "x" ? "minX" : "minY", hi = axis === "x" ? "maxX" : "maxY";
  const items = chosen.map((o) => ({ o, b: objectBounds(o) })).sort((a, b) => a.b[lo] - b.b[lo]);
  const span = items[items.length - 1].b[hi] - items[0].b[lo];
  const gap = (span - items.reduce((sum, i) => sum + (i.b[hi] - i.b[lo]), 0)) / (items.length - 1);
  const shift = new Map<string, number>();
  let cursor = items[0].b[lo];
  for (const { o, b } of items) {
    shift.set(o.id, cursor - b[lo]);
    cursor += b[hi] - b[lo] + gap;
  }
  return objects.map((o) => shift.has(o.id) ? { ...o, [axis]: o[axis] + shift.get(o.id)! } : o);
}

/* ------------------------------------------------- add and remove points */

const mix = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Closest place on the outline to `p`: which segment and how far along it. */
export function nearestOnSub(sub: WorldSub, p: Pt): { seg: number; t: number; dist: number } | null {
  let best: { seg: number; t: number; dist: number } | null = null;
  subToContour(sub).forEach(([a, b, c, d], seg) => {
    for (let i = 0; i <= 32; i++) {
      const t = i / 32, u = 1 - t;
      const x = u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0];
      const y = u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1];
      const dist = Math.hypot(x - p[0], y - p[1]);
      if (!best || dist < best.dist) best = { seg, t, dist };
    }
  });
  return best;
}

/** Adds a point on a segment without changing the shape of the curve. */
export function insertNode(sub: WorldSub, seg: number, t: number): WorldSub {
  const a = sub.nodes[seg], b = sub.nodes[(seg + 1) % sub.nodes.length];
  const ab = mix(a.p, a.o, t), bc = mix(a.o, b.i, t), cd = mix(b.i, b.p, t);
  const abc = mix(ab, bc, t), bcd = mix(bc, cd, t);
  const m = mix(abc, bcd, t);
  const nodes = sub.nodes.map((n) => ({ ...n }));
  nodes[seg] = { ...a, o: ab };
  nodes[(seg + 1) % nodes.length] = { ...b, i: cd };
  nodes.splice(seg + 1, 0, { p: m, i: abc, o: bcd });
  return { ...sub, nodes };
}

export function removeNode(sub: WorldSub, index: number): WorldSub {
  const minimum = sub.closed ? 3 : 2;
  if (sub.nodes.length <= minimum) return sub;
  return { ...sub, nodes: sub.nodes.filter((_, i) => i !== index) };
}

/* ------------------------------------------- layer order, groups, copies */

/** `objects` is ordered from back to front. */
export function reorderObjects(objects: VectorObject[], ids: string[], mode: "front" | "back" | "forward" | "backward"): VectorObject[] {
  const chosen = new Set(ids);
  if (mode === "front") return [...objects.filter((o) => !chosen.has(o.id)), ...objects.filter((o) => chosen.has(o.id))];
  if (mode === "back") return [...objects.filter((o) => chosen.has(o.id)), ...objects.filter((o) => !chosen.has(o.id))];
  const out = [...objects];
  if (mode === "forward") {
    for (let i = out.length - 2; i >= 0; i--) if (chosen.has(out[i].id) && !chosen.has(out[i + 1].id)) [out[i], out[i + 1]] = [out[i + 1], out[i]];
  } else {
    for (let i = 1; i < out.length; i++) if (chosen.has(out[i].id) && !chosen.has(out[i - 1].id)) [out[i], out[i - 1]] = [out[i - 1], out[i]];
  }
  return out;
}

/** Drag and drop in the layers list: puts `ids` just above (`after`) or below `targetId`. */
export function moveObjectsTo(objects: VectorObject[], ids: string[], targetId: string, after: boolean): VectorObject[] {
  if (ids.includes(targetId)) return objects;
  const moving = objects.filter((o) => ids.includes(o.id));
  const rest = objects.filter((o) => !ids.includes(o.id));
  const at = rest.findIndex((o) => o.id === targetId);
  if (at < 0) return objects;
  rest.splice(at + (after ? 1 : 0), 0, ...moving);
  return rest;
}

/** The whole group of every id. */
export function expandGroups(objects: VectorObject[], ids: string[]): string[] {
  const groups = new Set(objects.filter((o) => ids.includes(o.id) && o.groupId).map((o) => o.groupId));
  return objects.filter((o) => ids.includes(o.id) || (o.groupId && groups.has(o.groupId))).map((o) => o.id);
}

export const groupObjects = (objects: VectorObject[], ids: string[], groupId: string): VectorObject[] =>
  ids.length < 2 ? objects : objects.map((o) => ids.includes(o.id) ? { ...o, groupId } : o);

export const ungroupObjects = (objects: VectorObject[], ids: string[]): VectorObject[] => {
  const groups = new Set(objects.filter((o) => ids.includes(o.id) && o.groupId).map((o) => o.groupId));
  return objects.map((o) => o.groupId && groups.has(o.groupId) ? { ...o, groupId: undefined } : o);
};

/** Copies placed in front, offset a little; groups stay groups with new ids. */
export function duplicateObjects(objects: VectorObject[], ids: string[], offset = 16, stamp = Date.now()): { objects: VectorObject[]; ids: string[] } {
  const groupIds = new Map<string, string>();
  const copies = objects.filter((o) => ids.includes(o.id)).map((o, i) => {
    let groupId = o.groupId;
    if (groupId) {
      if (!groupIds.has(groupId)) groupIds.set(groupId, `group-${stamp}-${groupIds.size}`);
      groupId = groupIds.get(groupId);
    }
    return { ...o, id: `shape-${stamp}-${i}-${Math.random().toString(36).slice(2, 7)}`, name: `${o.name} copy`, x: o.x + offset, y: o.y + offset, groupId };
  });
  return { objects: [...objects, ...copies], ids: copies.map((c) => c.id) };
}

/** Objects touched by a rectangle, for drag selection. */
export function objectsInRect(objects: VectorObject[], r: Box): string[] {
  return objects.filter((o) => {
    if (o.hidden || o.locked) return false;
    const b = objectBounds(o);
    return b.maxX >= r.minX && b.minX <= r.maxX && b.maxY >= r.minY && b.minY <= r.maxY;
  }).map((o) => o.id);
}
