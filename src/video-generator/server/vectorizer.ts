import { PNG } from 'pngjs';
import type { VectorShape } from '../src/types/studio.ts';

interface Point {
  x: number;
  y: number;
}

interface ColorCluster {
  r: number;
  g: number;
  b: number;
  hex: string;
  count: number;
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function colorDistSq(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return dr * dr + dg * dg + db * db;
}

function perpendicularDistance(pt: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(pt.x - a.x, pt.y - a.y);
  const t = ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq;
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return Math.hypot(pt.x - projX, pt.y - projY);
}

function simplifyRDP(points: Point[], epsilon: number): Point[] {
  if (points.length <= 3) return points;
  let maxDist = 0;
  let idx = 0;
  const start = points[0];
  const end = points[points.length - 1];
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpendicularDistance(points[i], start, end);
    if (d > maxDist) {
      maxDist = d;
      idx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplifyRDP(points.slice(0, idx + 1), epsilon);
    const right = simplifyRDP(points.slice(idx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [start, end];
}

function smoothChaikinClosed(points: Point[], passes = 1): Point[] {
  let pts = points;
  for (let p = 0; p < passes; p++) {
    if (pts.length < 3) break;
    const next: Point[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      next.push({ x: 0.75 * a.x + 0.25 * b.x, y: 0.75 * a.y + 0.25 * b.y });
      next.push({ x: 0.25 * a.x + 0.75 * b.x, y: 0.25 * a.y + 0.75 * b.y });
    }
    pts = next;
  }
  return pts;
}

/**
 * Pure TypeScript Marching Squares contour tracer on a binary grid (w x h).
 */
function traceContours(mask: Uint8Array, w: number, h: number): Point[][] {
  // Pad by 1 pixel of 0 on all sides so every shape forms closed loops cleanly
  const pw = w + 2;
  const ph = h + 2;
  const grid = new Uint8Array(pw * ph);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      grid[(y + 1) * pw + (x + 1)] = mask[y * w + x];
    }
  }

  // Build directed edge segments along cell boundaries using Marching Squares
  // Edge vertices live on integer-half grid; multiply coords by 2 to keep keys integer.
  const adj = new Map<string, Point[]>();
  const keyOf = (x2: number, y2: number) => `${x2},${y2}`;
  const addEdge = (ax2: number, ay2: number, bx2: number, by2: number) => {
    const k = keyOf(ax2, ay2);
    let list = adj.get(k);
    if (!list) {
      list = [];
      adj.set(k, list);
    }
    list.push({ x: bx2, y: by2 });
  };

  for (let y = 0; y < ph - 1; y++) {
    for (let x = 0; x < pw - 1; x++) {
      const tl = grid[y * pw + x] ? 8 : 0;
      const tr = grid[y * pw + (x + 1)] ? 4 : 0;
      const br = grid[(y + 1) * pw + (x + 1)] ? 2 : 0;
      const bl = grid[(y + 1) * pw + x] ? 1 : 0;
      const code = tl | tr | br | bl;
      if (code === 0 || code === 15) continue;

      const x2 = x * 2;
      const y2 = y * 2;
      const top = [x2 + 1, y2] as const;
      const right = [x2 + 2, y2 + 1] as const;
      const bottom = [x2 + 1, y2 + 2] as const;
      const left = [x2, y2 + 1] as const;

      switch (code) {
        case 1:
          addEdge(left[0], left[1], bottom[0], bottom[1]);
          break;
        case 2:
          addEdge(bottom[0], bottom[1], right[0], right[1]);
          break;
        case 3:
          addEdge(left[0], left[1], right[0], right[1]);
          break;
        case 4:
          addEdge(right[0], right[1], top[0], top[1]);
          break;
        case 5:
          addEdge(left[0], left[1], top[0], top[1]);
          addEdge(right[0], right[1], bottom[0], bottom[1]);
          break;
        case 6:
          addEdge(bottom[0], bottom[1], top[0], top[1]);
          break;
        case 7:
          addEdge(left[0], left[1], top[0], top[1]);
          break;
        case 8:
          addEdge(top[0], top[1], left[0], left[1]);
          break;
        case 9:
          addEdge(top[0], top[1], bottom[0], bottom[1]);
          break;
        case 10:
          addEdge(top[0], top[1], right[0], right[1]);
          addEdge(bottom[0], bottom[1], left[0], left[1]);
          break;
        case 11:
          addEdge(top[0], top[1], right[0], right[1]);
          break;
        case 12:
          addEdge(right[0], right[1], left[0], left[1]);
          break;
        case 13:
          addEdge(right[0], right[1], bottom[0], bottom[1]);
          break;
        case 14:
          addEdge(bottom[0], bottom[1], left[0], left[1]);
          break;
      }
    }
  }

  const loops: Point[][] = [];
  for (const [startKey, targets] of adj.entries()) {
    while (targets.length > 0) {
      const [sxStr, syStr] = startKey.split(',');
      const startPt: Point = { x: Number(sxStr), y: Number(syStr) };
      const loop: Point[] = [startPt];
      let curr = targets.pop()!;
      let safety = 0;
      while ((curr.x !== startPt.x || curr.y !== startPt.y) && safety < 50000) {
        safety += 1;
        loop.push(curr);
        const k = keyOf(curr.x, curr.y);
        const nextList = adj.get(k);
        if (!nextList || nextList.length === 0) break;
        curr = nextList.pop()!;
      }
      if (loop.length >= 6) {
        // Convert back from 2x padded coordinates to image coordinates
        loops.push(loop.map((p) => ({ x: p.x / 2 - 1, y: p.y / 2 - 1 })));
      }
    }
  }
  return loops;
}

function downsamplePngIfNeeded(png: PNG, maxDim = 240): {
  w: number;
  h: number;
  scaleX: number;
  scaleY: number;
  rgba: Uint8Array;
} {
  const { width, height, data } = png;
  const maxSide = Math.max(width, height);
  if (maxSide <= maxDim) {
    return { w: width, h: height, scaleX: 1, scaleY: 1, rgba: data };
  }
  const scale = maxDim / maxSide;
  const w = Math.max(16, Math.round(width * scale));
  const h = Math.max(16, Math.round(height * scale));
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(height - 1, Math.floor((y / h) * height));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(width - 1, Math.floor((x / w) * width));
      const si = (sy * width + sx) * 4;
      const di = (y * w + x) * 4;
      rgba[di] = data[si];
      rgba[di + 1] = data[si + 1];
      rgba[di + 2] = data[si + 2];
      rgba[di + 3] = data[si + 3];
    }
  }
  return {
    w,
    h,
    scaleX: width / w,
    scaleY: height / h,
    rgba,
  };
}

export function vectorizePngBufferToShapes(pngBuffer: Buffer): {
  width: number;
  height: number;
  shapes: VectorShape[];
  colors: string[];
  normalizedSvg: string;
} {
  const png = PNG.sync.read(pngBuffer);
  const { w, h, scaleX, scaleY, rgba } = downsamplePngIfNeeded(png, 220);

  // Detect background color from border pixels when image is opaque
  let transparentCount = 0;
  for (let i = 0; i < w * h; i++) {
    if (rgba[i * 4 + 3] < 40) transparentCount++;
  }
  const hasTransparency = transparentCount > w * h * 0.05;

  let bgR = 255;
  let bgG = 255;
  let bgB = 255;
  if (!hasTransparency) {
    // Average corners to identify solid backdrop color to strip
    const corners = [
      0,
      (w - 1) * 4,
      ((h - 1) * w) * 4,
      ((h - 1) * w + (w - 1)) * 4,
    ];
    let sr = 0,
      sg = 0,
      sb = 0;
    for (const idx of corners) {
      sr += rgba[idx];
      sg += rgba[idx + 1];
      sb += rgba[idx + 2];
    }
    bgR = Math.round(sr / 4);
    bgG = Math.round(sg / 4);
    bgB = Math.round(sb / 4);
  }

  // Collect foreground pixels
  const fgIndices: number[] = [];
  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    const a = rgba[idx + 3];
    if (a < 64) continue;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    if (!hasTransparency && colorDistSq(r, g, b, bgR, bgG, bgB) < 900) {
      continue;
    }
    fgIndices.push(i);
  }

  // Fallback if image fills entire canvas tightly
  if (fgIndices.length < 16) {
    for (let i = 0; i < w * h; i++) {
      if (rgba[i * 4 + 3] >= 64) fgIndices.push(i);
    }
  }

  // Quantize foreground colors into up to 6 distinct clusters
  const buckets = new Map<string, { sr: number; sg: number; sb: number; count: number }>();
  for (const i of fgIndices) {
    const idx = i * 4;
    const qr = Math.round(rgba[idx] / 36) * 36;
    const qg = Math.round(rgba[idx + 1] / 36) * 36;
    const qb = Math.round(rgba[idx + 2] / 36) * 36;
    const k = `${qr},${qg},${qb}`;
    const b = buckets.get(k);
    if (b) {
      b.sr += rgba[idx];
      b.sg += rgba[idx + 1];
      b.sb += rgba[idx + 2];
      b.count += 1;
    } else {
      buckets.set(k, { sr: rgba[idx], sg: rgba[idx + 1], sb: rgba[idx + 2], count: 1 });
    }
  }

  const sortedBuckets = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
  const clusters: ColorCluster[] = [];
  for (const b of sortedBuckets) {
    const r = Math.round(b.sr / b.count);
    const g = Math.round(b.sg / b.count);
    const bl = Math.round(b.sb / b.count);
    const existing = clusters.find((c) => colorDistSq(c.r, c.g, c.b, r, g, bl) < 2800);
    if (existing) {
      const total = existing.count + b.count;
      existing.r = Math.round((existing.r * existing.count + r * b.count) / total);
      existing.g = Math.round((existing.g * existing.count + g * b.count) / total);
      existing.b = Math.round((existing.b * existing.count + bl * b.count) / total);
      existing.hex = rgbToHex(existing.r, existing.g, existing.b);
      existing.count = total;
    } else if (clusters.length < 6) {
      clusters.push({ r, g, b: bl, hex: rgbToHex(r, g, bl), count: b.count });
    }
  }

  if (clusters.length === 0) {
    clusters.push({ r: 79, g: 107, b: 255, hex: '#4f6bff', count: 1 });
  }

  // Assign each foreground pixel to its nearest cluster
  const clusterMasks = clusters.map(() => new Uint8Array(w * h));
  for (const i of fgIndices) {
    const idx = i * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let c = 0; c < clusters.length; c++) {
      const d = colorDistSq(r, g, b, clusters[c].r, clusters[c].g, clusters[c].b);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = c;
      }
    }
    clusterMasks[bestIdx][i] = 1;
  }

  const shapes: VectorShape[] = [];
  const usedColors: string[] = [];

  for (let c = 0; c < clusters.length; c++) {
    const loops = traceContours(clusterMasks[c], w, h);
    if (loops.length === 0) continue;

    // Sort largest contours first and cap noisy micro-specks
    const scored = loops
      .map((pts) => {
        let minX = Infinity,
          minY = Infinity,
          maxX = -Infinity,
          maxY = -Infinity;
        for (const p of pts) {
          if (p.x < minX) minX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.x > maxX) maxX = p.x;
          if (p.y > maxY) maxY = p.y;
        }
        return { pts, areaApprox: (maxX - minX) * (maxY - minY) };
      })
      .filter((item) => item.areaApprox >= 4)
      .sort((a, b) => b.areaApprox - a.areaApprox)
      .slice(0, 28);

    if (scored.length === 0) continue;
    usedColors.push(clusters[c].hex);

    for (const item of scored) {
      const simplified = simplifyRDP(item.pts, 1.15);
      const smoothed = smoothChaikinClosed(simplified, 1);
      if (smoothed.length < 3) continue;

      const scaledPts = smoothed.map((p) => ({
        x: Number((p.x * scaleX).toFixed(2)),
        y: Number((p.y * scaleY).toFixed(2)),
      }));

      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
      let length = 0;
      for (let i = 0; i < scaledPts.length; i++) {
        const p = scaledPts[i];
        const next = scaledPts[(i + 1) % scaledPts.length];
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
        length += Math.hypot(next.x - p.x, next.y - p.y);
      }

      const dParts = scaledPts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`);
      dParts.push('Z');
      const d = dParts.join(' ');

      shapes.push({
        id: `vec_${shapes.length + 1}`,
        tag: 'path',
        d,
        fill: clusters[c].hex,
        stroke: clusters[c].hex,
        strokeWidth: Math.max(1.5, Number((Math.max(png.width, png.height) * 0.004).toFixed(2))),
        opacity: 1,
        approxLength: Math.round(length),
        cx: Number(((minX + maxX) / 2).toFixed(2)),
        cy: Number(((minY + maxY) / 2).toFixed(2)),
        bbox: {
          x: Number(minX.toFixed(2)),
          y: Number(minY.toFixed(2)),
          width: Number(Math.max(1, maxX - minX).toFixed(2)),
          height: Number(Math.max(1, maxY - minY).toFixed(2)),
        },
      });
    }
  }

  const svgPaths = shapes
    .map(
      (s) =>
        `  <path id="${s.id}" d="${s.d}" fill="${s.fill}" stroke="${s.stroke}" stroke-width="${s.strokeWidth}" stroke-linejoin="round" />`
    )
    .join('\n');

  const normalizedSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${png.width} ${png.height}" width="${png.width}" height="${png.height}">\n${svgPaths}\n</svg>`;

  return {
    width: png.width,
    height: png.height,
    shapes,
    colors: usedColors,
    normalizedSvg,
  };
}

/**
 * Computes structural similarity (0..100) between a rendered final PNG and reference PNG
 * by resizing both into a fast 64x64 luminance+RGB comparison grid.
 */
export function computePngSimilarityScore(renderedPng: Buffer, referencePng: Buffer): number {
  const a = PNG.sync.read(renderedPng);
  const b = PNG.sync.read(referencePng);
  const size = 64;
  let sqSum = 0;
  const total = size * size * 3;
  for (let y = 0; y < size; y++) {
    const ay = Math.min(a.height - 1, Math.floor((y / size) * a.height));
    const by = Math.min(b.height - 1, Math.floor((y / size) * b.height));
    for (let x = 0; x < size; x++) {
      const ax = Math.min(a.width - 1, Math.floor((x / size) * a.width));
      const bx = Math.min(b.width - 1, Math.floor((x / size) * b.width));
      const ai = (ay * a.width + ax) * 4;
      const bi = (by * b.width + bx) * 4;
      // Alpha-blend over dark studio bg if alpha differs
      const aa = a.data[ai + 3] / 255;
      const ba = b.data[bi + 3] / 255;
      const ar = a.data[ai] * aa;
      const ag = a.data[ai + 1] * aa;
      const ab = a.data[ai + 2] * aa;
      const br = b.data[bi] * ba;
      const bg = b.data[bi + 1] * ba;
      const bb = b.data[bi + 2] * ba;
      sqSum += (ar - br) ** 2 + (ag - bg) ** 2 + (ab - bb) ** 2;
    }
  }
  const rmse = Math.sqrt(sqSum / total) / 255;
  return Math.max(0, Math.min(100, Math.round((1 - rmse) * 100)));
}
