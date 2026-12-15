/**
 * Editable Bézier paths (pen tool), shape conversion and boolean operations.
 * No DOM dependencies, so it can be tested with `node --test`.
 */
import polygonClipping from "polygon-clipping";
import type { PathNode, SubPath, VectorObject } from "./document.ts";
import { circle, flatten, mapContour, polygon, type Contour, type Cubic, type Pt, type Shape } from "./vector.ts";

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
    case "rectangle": return [contourToSub(polygon([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map((p) => localToWorld(o, p as Pt))))];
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
    out.push({ contours: closed, fill: o.fill, opacity, ...(o.strokeWidth > 0 ? { stroke: o.stroke, strokeWidth: o.strokeWidth } : {}) });
  }
  for (const s of subs.filter((x) => !x.closed && x.nodes.length > 1)) {
    out.push({ contours: [subToContour(s)], open: true, fill: "none", opacity, stroke: o.stroke, strokeWidth: Math.max(o.strokeWidth, 1) });
  }
  return out;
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
