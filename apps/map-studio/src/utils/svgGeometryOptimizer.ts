export type Pt = [number, number];

// Cohen-Sutherland outcode bits
const INSIDE = 0;
const LEFT = 1;
const RIGHT = 2;
const BOTTOM = 4;
const TOP = 8;

function outCode(x: number, y: number, minX: number, minY: number, maxX: number, maxY: number): number {
  let code = INSIDE;
  if (x < minX) code |= LEFT;
  else if (x > maxX) code |= RIGHT;
  if (y < minY) code |= TOP;
  else if (y > maxY) code |= BOTTOM;
  return code;
}

function clipSegment(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): [Pt, Pt] | null {
  let c0 = outCode(x0, y0, minX, minY, maxX, maxY);
  let c1 = outCode(x1, y1, minX, minY, maxX, maxY);

  while (true) {
    if ((c0 | c1) === 0) {
      return [
        [x0, y0],
        [x1, y1],
      ];
    }
    if ((c0 & c1) !== 0) {
      return null;
    }

    const cOut = c0 !== 0 ? c0 : c1;
    let x = 0;
    let y = 0;

    if (cOut & TOP) {
      x = x0 + ((x1 - x0) * (minY - y0)) / (y1 - y0);
      y = minY;
    } else if (cOut & BOTTOM) {
      x = x0 + ((x1 - x0) * (maxY - y0)) / (y1 - y0);
      y = maxY;
    } else if (cOut & RIGHT) {
      y = y0 + ((y1 - y0) * (maxX - x0)) / (x1 - x0);
      x = maxX;
    } else if (cOut & LEFT) {
      y = y0 + ((y1 - y0) * (minX - x0)) / (x1 - x0);
      x = minX;
    }

    if (cOut === c0) {
      x0 = x;
      y0 = y;
      c0 = outCode(x0, y0, minX, minY, maxX, maxY);
    } else {
      x1 = x;
      y1 = y;
      c1 = outCode(x1, y1, minX, minY, maxX, maxY);
    }
  }
}

export function clipPolylineToRect(
  pts: Pt[],
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): Pt[][] {
  if (pts.length < 2) return [];
  const chains: Pt[][] = [];
  let current: Pt[] = [];

  for (let i = 0; i < pts.length - 1; i++) {
    const seg = clipSegment(
      pts[i][0],
      pts[i][1],
      pts[i + 1][0],
      pts[i + 1][1],
      minX,
      minY,
      maxX,
      maxY
    );
    if (!seg) {
      if (current.length >= 2) chains.push(current);
      current = [];
      continue;
    }
    if (current.length === 0) {
      current.push(seg[0], seg[1]);
    } else {
      const last = current[current.length - 1];
      if (Math.abs(last[0] - seg[0][0]) < 0.05 && Math.abs(last[1] - seg[0][1]) < 0.05) {
        current.push(seg[1]);
      } else {
        if (current.length >= 2) chains.push(current);
        current = [seg[0], seg[1]];
      }
    }
  }
  if (current.length >= 2) chains.push(current);
  return chains;
}

// Sutherland-Hodgman polygon clipping to rectangle
export function clipPolygonToRect(
  ring: Pt[],
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): Pt[] {
  if (ring.length < 3) return [];

  // Fast reject if entire bbox is outside rect
  let rMinX = Infinity;
  let rMinY = Infinity;
  let rMaxX = -Infinity;
  let rMaxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < rMinX) rMinX = x;
    if (y < rMinY) rMinY = y;
    if (x > rMaxX) rMaxX = x;
    if (y > rMaxY) rMaxY = y;
  }
  if (rMaxX < minX || rMinX > maxX || rMaxY < minY || rMinY > maxY) {
    return [];
  }
  if (rMinX >= minX && rMaxX <= maxX && rMinY >= minY && rMaxY <= maxY) {
    return ring;
  }

  let output = ring;
  // Remove duplicate closing point before clipping
  if (
    output.length > 2 &&
    Math.abs(output[0][0] - output[output.length - 1][0]) < 0.01 &&
    Math.abs(output[0][1] - output[output.length - 1][1]) < 0.01
  ) {
    output = output.slice(0, -1);
  }

  const clipEdge = (
    pts: Pt[],
    inside: (p: Pt) => boolean,
    intersect: (a: Pt, b: Pt) => Pt
  ): Pt[] => {
    if (pts.length === 0) return [];
    const res: Pt[] = [];
    let prev = pts[pts.length - 1];
    let prevIn = inside(prev);
    for (const curr of pts) {
      const currIn = inside(curr);
      if (currIn) {
        if (!prevIn) res.push(intersect(prev, curr));
        res.push(curr);
      } else if (prevIn) {
        res.push(intersect(prev, curr));
      }
      prev = curr;
      prevIn = currIn;
    }
    return res;
  };

  output = clipEdge(
    output,
    (p) => p[0] >= minX,
    (a, b) => [minX, a[1] + ((b[1] - a[1]) * (minX - a[0])) / (b[0] - a[0] || 1e-9)]
  );
  output = clipEdge(
    output,
    (p) => p[0] <= maxX,
    (a, b) => [maxX, a[1] + ((b[1] - a[1]) * (maxX - a[0])) / (b[0] - a[0] || 1e-9)]
  );
  output = clipEdge(
    output,
    (p) => p[1] >= minY,
    (a, b) => [a[0] + ((b[0] - a[0]) * (minY - a[1])) / (b[1] - a[1] || 1e-9), minY]
  );
  output = clipEdge(
    output,
    (p) => p[1] <= maxY,
    (a, b) => [a[0] + ((b[0] - a[0]) * (maxY - a[1])) / (b[1] - a[1] || 1e-9), maxY]
  );

  return output.length >= 3 ? output : [];
}

// Ramer-Douglas-Peucker simplification to drastically shrink SVG/EPS node count
function perpDistSq(p: Pt, a: Pt, b: Pt): number {
  let dx = b[0] - a[0];
  let dy = b[1] - a[1];
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      dx = p[0] - b[0];
      dy = p[1] - b[1];
      return dx * dx + dy * dy;
    }
    if (t > 0) {
      const px = a[0] + dx * t;
      const py = a[1] + dy * t;
      dx = p[0] - px;
      dy = p[1] - py;
      return dx * dx + dy * dy;
    }
  }
  dx = p[0] - a[0];
  dy = p[1] - a[1];
  return dx * dx + dy * dy;
}

export function simplifyPoints(pts: Pt[], tolerance: number): Pt[] {
  if (tolerance <= 0 || pts.length <= 2) return pts;
  const sqTol = tolerance * tolerance;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;

  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop()!;
    let maxDist = 0;
    let index = 0;
    for (let i = first + 1; i < last; i++) {
      const d = perpDistSq(pts[i], pts[first], pts[last]);
      if (d > maxDist) {
        index = i;
        maxDist = d;
      }
    }
    if (maxDist > sqTol) {
      keep[index] = 1;
      if (index - first > 1) stack.push([first, index]);
      if (last - index > 1) stack.push([index, last]);
    }
  }

  const out: Pt[] = [];
  for (let i = 0; i < pts.length; i++) {
    if (keep[i]) out.push(pts[i]);
  }
  return out;
}

export function formatSvgPathD(pts: Pt[], closePath: boolean): string {
  if (pts.length === 0) return '';
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    d += `L${pts[i][0].toFixed(1)},${pts[i][1].toFixed(1)}`;
  }
  if (closePath) d += 'Z';
  return d;
}
