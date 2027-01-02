/**
 * Centreline tracing: turns line-art into real strokes (one path down the middle
 * of every line, with a stroke width) instead of filled outlines, so the weight
 * stays editable in Illustrator / Figma. Solid shapes are reported back so the
 * caller can trace them as normal fills.
 */
import { asPrimitive, snapAxes, type Outline, type OutSeg, type Pt } from './traceGeometry';

export interface StrokeFitters {
  /** Fits smooth cubic curves through an open polyline. */
  open: (pts: Pt[]) => OutSeg[];
  /** Fits a closed polyline, keeping its corners. */
  closed: (pts: Pt[]) => Outline | null;
}

export interface CentrelineResult {
  strokes: { outline: Outline; closed: boolean }[];
  /** Stroke width shared by all strokes of the icon, in mask pixels. */
  width: number;
  /** Pixels belonging to solid shapes, which cannot be drawn as strokes. */
  solid: Uint8Array;
}

const RING = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

/** Approximate Euclidean distance from each foreground pixel to the background. */
function distanceField(mask: Uint8Array, W: number, H: number): Float32Array {
  const d = new Float32Array(W * H);
  for (let i = 0; i < d.length; i++) d[i] = mask[i] ? 1e9 : 0;
  const relax = (i: number, j: number, cost: number) => { if (d[j] + cost < d[i]) d[i] = d[j] + cost; };
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    if (!d[i]) continue;
    relax(i, i - 1, 1); relax(i, i - W, 1); relax(i, i - W - 1, Math.SQRT2); relax(i, i - W + 1, Math.SQRT2);
  }
  for (let y = H - 2; y > 0; y--) for (let x = W - 2; x > 0; x--) {
    const i = y * W + x;
    if (!d[i]) continue;
    relax(i, i + 1, 1); relax(i, i + W, 1); relax(i, i + W + 1, Math.SQRT2); relax(i, i + W - 1, Math.SQRT2);
  }
  return d;
}

/** Zhang–Suen thinning. The mask must have an empty 1px border. */
function thin(mask: Uint8Array, W: number): Uint8Array {
  const img = Uint8Array.from(mask);
  let live: number[] = [];
  for (let i = 0; i < img.length; i++) if (img[i]) live.push(i);
  const off = RING.map(([dx, dy]) => dy * W + dx);
  const p = new Array<number>(8);
  for (let changed = true; changed;) {
    changed = false;
    for (let pass = 0; pass < 2; pass++) {
      const drop: number[] = [];
      for (const i of live) {
        let b = 0, a = 0;
        for (let k = 0; k < 8; k++) { p[k] = img[i + off[k]]; b += p[k]; }
        if (b < 2 || b > 6) continue;
        for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) % 8]) a++;
        if (a !== 1) continue;
        // p[0]=N, p[2]=E, p[4]=S, p[6]=W
        const ok = pass === 0 ? !(p[0] && p[2] && p[4]) && !(p[2] && p[4] && p[6]) : !(p[0] && p[2] && p[6]) && !(p[0] && p[4] && p[6]);
        if (ok) drop.push(i);
      }
      if (drop.length) {
        changed = true;
        for (const i of drop) img[i] = 0;
        live = live.filter((i) => img[i]);
      }
    }
  }
  return img;
}

const median = (values: number[]) => {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/** 8-connected regions of the mask. */
function regions(mask: Uint8Array, W: number): number[][] {
  const seen = new Uint8Array(mask.length);
  const out: number[][] = [];
  const off = RING.map(([dx, dy]) => dy * W + dx);
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || seen[i]) continue;
    const region = [i];
    seen[i] = 1;
    for (let h = 0; h < region.length; h++) {
      for (const o of off) {
        const j = region[h] + o;
        if (mask[j] && !seen[j]) { seen[j] = 1; region.push(j); }
      }
    }
    out.push(region);
  }
  return out;
}

interface Edge { a: number; b: number; pts: Pt[]; dead?: boolean }

/** Skeleton pixels → graph of polylines between end points / junctions, plus free loops. */
function skeletonGraph(skel: Uint8Array, pixels: number[], W: number) {
  const pos = (i: number): Pt => ({ x: i % W, y: Math.floor(i / W) });
  const neighbours = (i: number) => {
    const out: number[] = [];
    for (let k = 0; k < 8; k++) {
      const [dx, dy] = RING[k];
      const j = i + dy * W + dx;
      if (!skel[j]) continue;
      // A diagonal step that can be walked orthogonally is not a separate link.
      if (dx && dy && (skel[i + dx] || skel[i + dy * W])) continue;
      out.push(j);
    }
    return out;
  };
  const adj = new Map<number, number[]>();
  for (const i of pixels) if (skel[i]) adj.set(i, neighbours(i));

  // Nodes: end pixels, and clusters of touching junction pixels.
  const nodeOf = new Map<number, number>();
  const nodes: Pt[] = [];
  for (const [i, n] of adj) {
    if (n.length === 2 || nodeOf.has(i)) continue;
    const id = nodes.length;
    const cluster = [i];
    nodeOf.set(i, id);
    if (n.length > 2) {
      for (let h = 0; h < cluster.length; h++) {
        for (const j of adj.get(cluster[h])!) {
          if (!nodeOf.has(j) && adj.get(j)!.length > 2) { nodeOf.set(j, id); cluster.push(j); }
        }
      }
    }
    const c = cluster.reduce((s, j) => ({ x: s.x + pos(j).x, y: s.y + pos(j).y }), { x: 0, y: 0 });
    nodes.push({ x: c.x / cluster.length, y: c.y / cluster.length });
  }

  const edges: Edge[] = [];
  const used = new Set<number>(); // interior pixels already walked
  const links = new Set<string>();
  for (const [i, id] of nodeOf) {
    for (const first of adj.get(i)!) {
      if (nodeOf.get(first) === id) continue;
      if (nodeOf.has(first)) {
        const other = nodeOf.get(first)!;
        const key = id < other ? `${id}:${other}` : `${other}:${id}`;
        if (!links.has(key)) { links.add(key); edges.push({ a: id, b: other, pts: [nodes[id], nodes[other]] }); }
        continue;
      }
      if (used.has(first)) continue;
      const pts = [nodes[id]];
      let prev = i, cur = first;
      while (!nodeOf.has(cur)) {
        used.add(cur);
        pts.push(pos(cur));
        const next = adj.get(cur)!.find((j) => j !== prev);
        if (next === undefined) break;
        prev = cur; cur = next;
      }
      const end = nodeOf.get(cur);
      if (end === undefined) continue;
      pts.push(nodes[end]);
      edges.push({ a: id, b: end, pts });
    }
  }

  const loops: Pt[][] = [];
  for (const [i, n] of adj) {
    if (n.length !== 2 || used.has(i) || nodeOf.has(i)) continue;
    const pts: Pt[] = [];
    let prev = -1, cur = i;
    while (!used.has(cur)) {
      used.add(cur);
      pts.push(pos(cur));
      const next = adj.get(cur)!.find((j) => j !== prev && !used.has(j));
      if (next === undefined) break;
      prev = cur; cur = next;
    }
    if (pts.length > 3) loops.push(pts);
  }
  return { nodes, edges, loops };
}

const pathLength = (pts: Pt[]) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0), 0);

/** Joins edges that continue into each other, dropping thinning spurs first. */
function chainEdges(edges: Edge[], loops: Pt[][], width: number): { pts: Pt[]; closed: boolean }[] {
  const degree = () => {
    const d = new Map<number, Edge[]>();
    for (const e of edges) {
      if (e.dead) continue;
      for (const n of [e.a, e.b]) { if (!d.has(n)) d.set(n, []); d.get(n)!.push(e); }
    }
    return d;
  };
  // Spurs: short dead ends hanging off a junction.
  const deg = degree();
  for (const e of edges) {
    const ea = deg.get(e.a)!.length, eb = deg.get(e.b)!.length;
    if (((ea === 1 && eb > 2) || (eb === 1 && ea > 2)) && pathLength(e.pts) < width) e.dead = true;
  }

  // At every node, pair the edges that carry straightest on.
  const live = degree();
  const partner = new Map<Edge, Map<number, Edge>>();
  const reach = Math.max(6, Math.round(width * 2.5));
  const heading = (e: Edge, node: number) => {
    const pts = e.a === node ? e.pts : [...e.pts].reverse();
    const far = Math.min(reach, pts.length - 1);
    // Thinning bends a line right next to a junction, so measure beyond that.
    const p = pts[Math.min(Math.round(width * 0.7), Math.floor(far / 2))], q = pts[far];
    const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    return { x: (q.x - p.x) / l, y: (q.y - p.y) / l };
  };
  const link = (e: Edge, node: number, other: Edge) => {
    if (!partner.has(e)) partner.set(e, new Map());
    partner.get(e)!.set(node, other);
  };
  for (const [node, list] of live) {
    const options: { e: Edge; f: Edge; bend: number }[] = [];
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (list[i] === list[j]) continue;
        const u = heading(list[i], node), v = heading(list[j], node);
        const bend = u.x * v.x + u.y * v.y; // -1 = dead straight
        if (list.length === 2 || bend < -0.82) options.push({ e: list[i], f: list[j], bend });
      }
    }
    options.sort((a, b) => a.bend - b.bend);
    for (const { e, f } of options) {
      if (partner.get(e)?.has(node) || partner.get(f)?.has(node)) continue;
      link(e, node, f);
      link(f, node, e);
    }
  }

  const chains = loops.map((pts) => ({ pts, closed: true }));
  const done = new Set<Edge>();
  const walk = (first: Edge, from: number) => {
    const pts: Pt[] = [];
    let e: Edge | undefined = first, node = from;
    while (e && !done.has(e)) {
      done.add(e);
      const forward: boolean = e.a === node;
      const run = forward ? e.pts : [...e.pts].reverse();
      pts.push(...(pts.length ? run.slice(1) : run));
      node = forward ? e.b : e.a;
      e = partner.get(e)?.get(node);
    }
    const closed = e === first && node === from && pts.length > 3;
    chains.push({ pts: closed ? pts.slice(0, -1) : pts, closed });
  };
  for (const e of edges) {
    if (e.dead || done.has(e)) continue;
    for (const end of [e.a, e.b]) if (!done.has(e) && !partner.get(e)?.has(end)) walk(e, end);
  }
  for (const e of edges) if (!e.dead && !done.has(e)) walk(e, e.a);
  return chains;
}

/** Removes the pixel staircase while keeping the end points. */
function smooth(pts: Pt[], closed: boolean, radius: number): Pt[] {
  const n = pts.length;
  return pts.map((p, i) => {
    let x = 0, y = 0, c = 0;
    const r = closed ? radius : Math.min(radius, i, n - 1 - i);
    for (let t = -r; t <= r; t++) {
      const q = pts[(i + t + n) % n];
      x += q.x; y += q.y; c++;
    }
    return c > 1 ? { x: x / c, y: y / c } : p;
  });
}

/** Indices where an open polyline turns sharply (not a gentle arc). */
function corners(pts: Pt[], w: number): number[] {
  const n = pts.length;
  const turn = (i: number, r: number) => {
    const a = pts[Math.max(0, i - r)], b = pts[i], c = pts[Math.min(n - 1, i + r)];
    const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y;
    const l = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    return l ? Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / l))) : 0;
  };
  const out: number[] = [];
  for (let i = w; i < n - w; i++) {
    const t = turn(i, w);
    if (t < 0.65 || turn(i, w * 2) > t * 1.6) continue;
    let best = true;
    for (let j = Math.max(w, i - w); j <= Math.min(n - 1 - w, i + w) && best; j++) {
      const u = turn(j, w);
      if (u > t || (u === t && j < i)) best = false;
    }
    if (best) out.push(i);
  }
  return out;
}

interface Line { p: Pt; d: Pt }

/** Total least squares line through the points. */
function fitLine(pts: Pt[]): Line {
  let mx = 0, my = 0;
  for (const p of pts) { mx += p.x; my += p.y; }
  mx /= pts.length; my /= pts.length;
  let xx = 0, xy = 0, yy = 0;
  for (const p of pts) { xx += (p.x - mx) ** 2; xy += (p.x - mx) * (p.y - my); yy += (p.y - my) ** 2; }
  const a = 0.5 * Math.atan2(2 * xy, xx - yy);
  return { p: { x: mx, y: my }, d: { x: Math.cos(a), y: Math.sin(a) } };
}

const project = (q: Pt, l: Line): Pt => {
  const t = (q.x - l.p.x) * l.d.x + (q.y - l.p.y) * l.d.y;
  return { x: l.p.x + l.d.x * t, y: l.p.y + l.d.y * t };
};

function intersect(a: Line, b: Line): Pt | null {
  const cross = a.d.x * b.d.y - a.d.y * b.d.x;
  if (Math.abs(cross) < 0.2) return null;
  const t = ((b.p.x - a.p.x) * b.d.y - (b.p.y - a.p.y) * b.d.x) / cross;
  return { x: a.p.x + a.d.x * t, y: a.p.y + a.d.y * t };
}

/** Open polyline → straight lines where it is straight, curves elsewhere. */
function fitStroke(pts: Pt[], width: number, fit: StrokeFitters): Outline {
  const w = Math.max(3, Math.round(width * 0.8));
  const cuts = [0, ...corners(pts, w), pts.length - 1];
  const skip = Math.max(1, Math.round(width * 0.6)); // thinning bends the line near its ends
  const tol = Math.max(1, width * 0.12);
  const parts = cuts.slice(0, -1).map((from, k) => {
    const run = pts.slice(from, cuts[k + 1] + 1);
    const trim = Math.min(skip, Math.floor((run.length - 2) / 3));
    const core = run.slice(trim, run.length - trim);
    // Junctions leave small local kinks in a straight line, so judge by the
    // bulk of the points and refit without the outliers.
    const off = (p: Pt, l: Line) => { const q = project(p, l); return Math.hypot(p.x - q.x, p.y - q.y); };
    const first = fitLine(core);
    const inliers = core.filter((p) => off(p, first) <= tol);
    const straight = inliers.length >= core.length * 0.8 && core.every((p) => off(p, first) <= width * 0.45);
    return { run, line: straight ? fitLine(inliers) : null };
  });

  // Anchor between two parts: where the two straight edges really meet.
  const anchors = cuts.map((i, k) => {
    const prev = parts[k - 1]?.line, next = parts[k]?.line;
    if (prev && next) {
      const x = intersect(prev, next);
      if (x && Math.hypot(x.x - pts[i].x, x.y - pts[i].y) <= width * 1.5) return x;
    }
    const line = prev ?? next;
    return line ? project(pts[i], line) : pts[i];
  });

  const segs: OutSeg[] = [];
  parts.forEach(({ run, line }, k) => {
    if (line) segs.push({ type: 'L', to: anchors[k + 1] });
    else segs.push(...fit.open([anchors[k], ...run.slice(1, -1), anchors[k + 1]]));
  });
  return { start: anchors[0], segs };
}

/**
 * `mask` is the binarised artwork of one icon (W × H, empty border).
 */
export function traceCentrelines(mask: Uint8Array, W: number, H: number, fit: StrokeFitters): CentrelineResult {
  const dist = distanceField(mask, W, H);
  const skel = thin(mask, W);
  const size = Math.max(W, H);

  const info = regions(mask, W).map((pixels) => {
    const spine = pixels.filter((i) => skel[i]);
    const widths = spine.map((i) => Math.max(1, 2 * dist[i] - 1));
    const width = median(widths);
    const uniform = widths.filter((v) => Math.abs(v - width) <= width * 0.35).length / (widths.length || 1);
    let thickest = 1;
    for (const i of pixels) thickest = Math.max(thickest, 2 * dist[i] - 1);
    // A line is long compared to its width and about equally thick everywhere.
    // Bounding diagonal, not pixel count: diagonal dashes have fewer pixels per length.
    const xs = spine.map((i) => i % W), ys = spine.map((i) => Math.floor(i / W));
    const extent = spine.length ? Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) : 0;
    const isLine = extent > width * 1.4 && width < size * 0.2 && uniform >= 0.6;
    return { pixels, spine, widths, thickest, isLine };
  });

  const typical = median(info.filter((r) => r.isLine).flatMap((r) => r.widths));
  const solid = new Uint8Array(W * H);
  const strokes: CentrelineResult['strokes'] = [];
  for (const r of info) {
    // Dots and filled parts stay filled shapes.
    if (!r.isLine || r.thickest > typical * 2.2) {
      for (const i of r.pixels) solid[i] = 1;
      continue;
    }
    const { edges, loops } = skeletonGraph(skel, r.spine, W);
    for (const chain of chainEdges(edges, loops, typical)) {
      if (chain.pts.length < 2) continue;
      const pts = smooth(chain.pts, chain.closed, Math.max(2, Math.round(typical * 0.2)));
      const outline = chain.closed
        ? asPrimitive(pts, Math.max(1.2, typical * 0.15)) ?? fit.closed(pts)
        : fitStroke(pts, typical, fit);
      if (outline && outline.segs.length) strokes.push({ outline: snapAxes(outline, chain.closed), closed: chain.closed });
    }
  }
  return { strokes, width: typical, solid };
}
