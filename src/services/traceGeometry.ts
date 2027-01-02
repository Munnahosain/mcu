/**
 * Geometric clean-up for traced outlines: pixel edges wobble, real icons are
 * built from true circles and dead-straight horizontal / vertical lines.
 */

export interface Pt { x: number; y: number }
export type OutSeg = { type: 'L'; to: Pt } | { type: 'C'; c1: Pt; c2: Pt; to: Pt };
export interface Outline { start: Pt; segs: OutSeg[] }

/** Lines within this angle of horizontal / vertical are made exact. */
const SNAP_RAD = (3 * Math.PI) / 180;
const KAPPA = 0.5522847498;

/**
 * Returns four Bézier arcs when a dense closed polyline is really a circle or an
 * upright ellipse, otherwise `null`. `minTol` is the allowed wobble in polyline units.
 */
export function asEllipse(pts: Pt[], minTol: number): Outline | null {
  if (pts.length < 12) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  let rx = (maxX - minX) / 2, ry = (maxY - minY) / 2;
  const small = Math.min(rx, ry);
  if (small < minTol * 3 || Math.max(rx, ry) / small > 4) return null;

  const tol = Math.max(minTol, small * 0.018);
  let sum = 0;
  for (const p of pts) {
    const dev = Math.abs(Math.hypot((p.x - cx) / rx, (p.y - cy) / ry) - 1) * small;
    if (dev > tol) return null;
    sum += dev;
  }
  if (sum / pts.length > tol * 0.5) return null;

  if (Math.abs(rx - ry) <= tol) rx = ry = (rx + ry) / 2;
  const kx = rx * KAPPA, ky = ry * KAPPA;
  const arc = (c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): OutSeg =>
    ({ type: 'C', c1: { x: c1x, y: c1y }, c2: { x: c2x, y: c2y }, to: { x, y } });
  return {
    start: { x: cx + rx, y: cy },
    segs: [
      arc(cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry),
      arc(cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy),
      arc(cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry),
      arc(cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy),
    ],
  };
}

/**
 * Returns exact lines and quarter arcs when a dense closed polyline is really an
 * upright rectangle, rounded rectangle or capsule (dash, pill), otherwise `null`.
 */
export function asRoundedRect(pts: Pt[], minTol: number): Outline | null {
  if (pts.length < 12) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const hw = (maxX - minX) / 2, hh = (maxY - minY) / 2;
  const small = Math.min(hw, hh);
  if (small < minTol * 2) return null;
  const tol = Math.max(minTol, small * 0.02);

  // Best corner radius: the one with the smallest total distance to the outline.
  const error = (r: number) => {
    let max = 0, sum = 0;
    for (const p of pts) {
      const qx = Math.abs(p.x - cx) - (hw - r), qy = Math.abs(p.y - cy) - (hh - r);
      const dev = Math.abs(Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r);
      if (dev > max) max = dev;
      sum += dev;
    }
    return { max, mean: sum / pts.length };
  };
  let r = 0, best = error(0);
  for (let k = 1; k <= 40; k++) {
    const e = error((small * k) / 40);
    if (e.mean < best.mean) { best = e; r = (small * k) / 40; }
  }
  if (best.max > tol * 1.4 || best.mean > tol * 0.45) return null;

  if (r < tol * 1.5) r = 0;
  if (small - r < tol) r = small; // capsule: no stub edges
  const k = r * KAPPA;
  const x0 = minX, x1 = maxX, y0 = minY, y1 = maxY;
  const segs: OutSeg[] = [];
  let at: Pt = { x: x0 + r, y: y0 };
  const line = (x: number, y: number) => {
    if (Math.hypot(x - at.x, y - at.y) > 1e-6) segs.push({ type: 'L', to: (at = { x, y }) });
  };
  const arc = (c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number) => {
    if (r) segs.push({ type: 'C', c1: { x: c1x, y: c1y }, c2: { x: c2x, y: c2y }, to: (at = { x, y }) });
  };
  line(x1 - r, y0);
  arc(x1 - r + k, y0, x1, y0 + r - k, x1, y0 + r);
  line(x1, y1 - r);
  arc(x1, y1 - r + k, x1 - r + k, y1, x1 - r, y1);
  line(x0 + r, y1);
  arc(x0 + r - k, y1, x0, y1 - r + k, x0, y1 - r);
  line(x0, y0 + r);
  arc(x0, y0 + r - k, x0 + r - k, y0, x0 + r, y0);
  return { start: { x: x0 + r, y: y0 }, segs };
}

/** Circle, ellipse, (rounded) rectangle or capsule. */
export function asPrimitive(pts: Pt[], minTol: number): Outline | null {
  return asEllipse(pts, minTol) ?? asRoundedRect(pts, minTol);
}

/**
 * Makes nearly horizontal / vertical lines exact. Neighbouring curve handles move
 * with their anchor, so curves stay tangent. Mutates and returns `outline`.
 */
export function snapAxes(outline: Outline, closed: boolean): Outline {
  const { start, segs } = outline;
  if (!segs.length) return outline;
  // Anchor i is the start of segment i. On closed paths the last end point is anchor 0.
  const anchors: Pt[] = [{ ...start }, ...segs.map((s) => ({ ...s.to }))];
  const n = anchors.length;
  const wraps = closed && Math.hypot(anchors[n - 1].x - anchors[0].x, anchors[n - 1].y - anchors[0].y) < 1e-6;
  const id = (i: number) => (wraps && i === n - 1 ? 0 : i);

  const snap = (axis: 'x' | 'y') => {
    const other = axis === 'x' ? 'y' : 'x';
    const parent = anchors.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const join = (a: number, b: number) => {
      const from = anchors[a], to = anchors[b];
      const across = Math.abs(to[axis] - from[axis]), along = Math.abs(to[other] - from[other]);
      if (along > 1e-6 && Math.atan2(across, along) <= SNAP_RAD) parent[find(id(a))] = find(id(b));
    };
    segs.forEach((s, i) => { if (s.type === 'L') join(i, i + 1); });
    // A closed path with an implicit closing edge (last anchor → start).
    if (closed && !wraps) join(n - 1, 0);

    const sums = new Map<number, { total: number; count: number }>();
    anchors.forEach((p, i) => {
      if (id(i) !== i) return;
      const root = find(i);
      const s = sums.get(root) ?? { total: 0, count: 0 };
      s.total += p[axis]; s.count++;
      sums.set(root, s);
    });
    return anchors.map((p, i) => {
      const s = sums.get(find(id(i)))!;
      return s.total / s.count - p[axis];
    });
  };

  const dx = snap('x'), dy = snap('y');
  const move = (p: Pt, i: number): Pt => ({ x: p.x + dx[i], y: p.y + dy[i] });
  return {
    start: move(start, 0),
    segs: segs.map((s, i) => (s.type === 'L'
      ? { type: 'L', to: move(s.to, i + 1) }
      : { type: 'C', c1: move(s.c1, i), c2: move(s.c2, i + 1), to: move(s.to, i + 1) })),
  };
}
