import { clamp, colorDistance, hexToRgb, luminance, RGB } from './math';
import { computeStickerPadding } from './borderEngine';
import { buildForegroundAlpha } from './masking';
import { runIllustrationColorStage } from './illustration';
import { MaskSettings, StickerParams } from './types';

interface Pt {
  x: number;
  y: number;
}

/**
 * Deterministic Douglas-Peucker polyline simplification.
 * Minimizes unnecessary anchor points for clean Illustrator editing.
 */
function simplifyClosedRing(points: Pt[], epsilon: number): Pt[] {
  const n = points.length;
  if (n <= 4 || epsilon <= 0.01) return points;

  // Find farthest point from index 0 to split the closed ring cleanly into two open chains
  let maxDist = 0;
  let splitIdx = Math.floor(n / 2);
  for (let i = 1; i < n; i++) {
    const d = Math.hypot(points[i].x - points[0].x, points[i].y - points[0].y);
    if (d > maxDist) {
      maxDist = d;
      splitIdx = i;
    }
  }

  const dpOpen = (pts: Pt[]): Pt[] => {
    if (pts.length <= 2) return pts;
    const first = pts[0];
    const last = pts[pts.length - 1];
    const dx = last.x - first.x;
    const dy = last.y - first.y;
    const segLenSq = dx * dx + dy * dy;

    let bestDist = 0;
    let bestIdx = 0;

    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i];
      let d: number;
      if (segLenSq < 1e-6) {
        d = Math.hypot(p.x - first.x, p.y - first.y);
      } else {
        const t = clamp(((p.x - first.x) * dx + (p.y - first.y) * dy) / segLenSq, 0, 1);
        d = Math.hypot(p.x - (first.x + t * dx), p.y - (first.y + t * dy));
      }
      if (d > bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }

    if (bestDist > epsilon) {
      const left = dpOpen(pts.slice(0, bestIdx + 1));
      const right = dpOpen(pts.slice(bestIdx));
      return left.slice(0, -1).concat(right);
    }
    return [first, last];
  };

  const c1 = dpOpen(points.slice(0, splitIdx + 1));
  const c2 = dpOpen(points.slice(splitIdx).concat([points[0]]));
  const merged = c1.slice(0, -1).concat(c2.slice(0, -1));
  return merged.length >= 3 ? merged : points.slice(0, 3);
}

/**
 * Signed area of a closed polygon (positive = CW in screen coords, negative = CCW).
 */
function signedArea(pts: Pt[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area * 0.5;
}

/**
 * Extracts exact closed vector contour rings from a binary mask using pixel-boundary edge tracing.
 * Guaranteed closed, watertight, hole-preserving (works cleanly with SVG fill-rule="evenodd").
 */
function traceBinaryContours(
  mask: Uint8Array,
  width: number,
  height: number,
  minAreaPx = 8
): Pt[][] {
  // Collect directed unit grid boundary edges separating inside (1) from outside (0).
  // Convention: inside pixel is always on the RIGHT side of the directed edge.
  const outgoing = new Map<number, number[]>();
  const key = (x: number, y: number) => y * (width + 1) + x;

  const addEdge = (x1: number, y1: number, x2: number, y2: number) => {
    const k1 = key(x1, y1);
    const k2 = key(x2, y2);
    const list = outgoing.get(k1);
    if (list) list.push(k2);
    else outgoing.set(k1, [k2]);
  };

  const at = (x: number, y: number): number => {
    if (x < 0 || y < 0 || x >= width || y >= height) return 0;
    return mask[y * width + x];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!at(x, y)) continue;
      // Top neighbor empty -> edge left-to-right (x,y)->(x+1,y)
      if (!at(x, y - 1)) addEdge(x, y, x + 1, y);
      // Right neighbor empty -> edge top-to-bottom (x+1,y)->(x+1,y+1)
      if (!at(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1);
      // Bottom neighbor empty -> edge right-to-left (x+1,y+1)->(x,y+1)
      if (!at(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1);
      // Left neighbor empty -> edge bottom-to-top (x,y+1)->(x,y)
      if (!at(x - 1, y)) addEdge(x, y + 1, x, y);
    }
  }

  const rings: Pt[][] = [];
  const stride = width + 1;

  // Walk closed loops consuming edges until empty
  for (const [startKey, startList] of outgoing) {
    while (startList.length > 0) {
      const ring: Pt[] = [];
      let curr = startKey;
      let prevX = curr % stride;
      let prevY = Math.floor(curr / stride);
      let next = startList.pop()!;
      ring.push({ x: prevX, y: prevY });

      let safety = 0;
      const maxSteps = (width + height) * 16;

      while (next !== startKey && safety < maxSteps) {
        safety++;
        const nx = next % stride;
        const ny = Math.floor(next / stride);
        const dirX = nx - prevX;
        const dirY = ny - prevY;
        ring.push({ x: nx, y: ny });

        const choices = outgoing.get(next);
        if (!choices || choices.length === 0) break;

        let chosenIdx = choices.length - 1;
        if (choices.length > 1) {
          // Prefer turning right (smallest interior loop) to prevent figure-8 crossings
          let bestScore = -999;
          for (let i = 0; i < choices.length; i++) {
            const c = choices[i];
            const cx = c % stride;
            const cy = Math.floor(c / stride);
            const ndx = cx - nx;
            const ndy = cy - ny;
            // Cross & dot product in screen coordinates (y down):
            // Right turn: dirX*ndy - dirY*ndx > 0
            const cross = dirX * ndy - dirY * ndx;
            const dot = dirX * ndx + dirY * ndy;
            const score = cross > 0 ? 3 : dot > 0 ? 2 : 1;
            if (score > bestScore) {
              bestScore = score;
              chosenIdx = i;
            }
          }
        }

        const picked = choices.splice(chosenIdx, 1)[0];
        prevX = nx;
        prevY = ny;
        curr = next;
        next = picked;
        if (curr === startKey) break;
      }

      if (ring.length >= 4 && Math.abs(signedArea(ring)) >= minAreaPx) {
        rings.push(ring);
      }
    }
  }

  return rings;
}

/**
 * Converts a closed polygon ring into a smooth SVG path `d` string.
 * Uses quadratic Bezier midpoint smoothing for organic curves, or straight polyline segments
 * for crisp geometric "pen-path" faceted feel.
 */
function ringToSvgPath(ring: Pt[], scaleX: number, scaleY: number, offX: number, offY: number, smooth = true): string {
  const n = ring.length;
  if (n < 3) return '';
  const fmt = (v: number) => (Math.round(v * 10) / 10).toString();
  const tx = (x: number) => fmt(offX + x * scaleX);
  const ty = (y: number) => fmt(offY + y * scaleY);

  if (!smooth || n < 5) {
    let d = `M${tx(ring[0].x)} ${ty(ring[0].y)}`;
    for (let i = 1; i < n; i++) {
      d += `L${tx(ring[i].x)} ${ty(ring[i].y)}`;
    }
    return d + 'Z';
  }

  // Quadratic midpoint smoothing produces minimal anchor points & silky Adobe Illustrator curves
  const midX = (i: number) => (ring[i].x + ring[(i + 1) % n].x) * 0.5;
  const midY = (i: number) => (ring[i].y + ring[(i + 1) % n].y) * 0.5;

  let d = `M${tx(midX(n - 1))} ${ty(midY(n - 1))}`;
  for (let i = 0; i < n; i++) {
    const p = ring[i];
    d += `Q${tx(p.x)} ${ty(p.y)} ${tx(midX(i))} ${ty(midY(i))}`;
  }
  return d + 'Z';
}

function rgbToHex(r: number, g: number, b: number): string {
  const h = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

/**
 * Simple deterministic k-means color reduction to create clean, cohesive flat vector color layers.
 */
function buildVectorPalette(
  pixels: Uint8ClampedArray,
  alpha: Uint8Array,
  k: number
): RGB[] {
  const samples: RGB[] = [];
  const step = Math.max(1, Math.floor(alpha.length / 8000));
  for (let i = 0; i < alpha.length; i += step) {
    if (alpha[i] >= 120) {
      const p = i * 4;
      samples.push({ r: pixels[p], g: pixels[p + 1], b: pixels[p + 2] });
    }
  }
  if (samples.length === 0) return [{ r: 40, g: 36, b: 32 }];

  // Deterministic sorted quantile initialization (no random seeding)
  const sorted = [...samples].sort((a, b) => luminance(a.r, a.g, a.b) - luminance(b.r, b.g, b.b));
  const count = clamp(Math.round(k), 2, 24);
  const centers: RGB[] = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(((i + 0.5) / count) * (sorted.length - 1));
    centers.push({ ...sorted[idx] });
  }

  for (let iter = 0; iter < 8; iter++) {
    const sumR = new Float64Array(count);
    const sumG = new Float64Array(count);
    const sumB = new Float64Array(count);
    const cnt = new Int32Array(count);

    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < count; c++) {
        const d = colorDistance(s.r, s.g, s.b, centers[c].r, centers[c].g, centers[c].b);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      sumR[best] += s.r;
      sumG[best] += s.g;
      sumB[best] += s.b;
      cnt[best]++;
    }

    for (let c = 0; c < count; c++) {
      if (cnt[c] > 0) {
        centers[c] = {
          r: sumR[c] / cnt[c],
          g: sumG[c] / cnt[c],
          b: sumB[c] / cnt[c],
        };
      }
    }
  }

  return centers.map((c) => ({
    r: Math.round(c.r),
    g: Math.round(c.g),
    b: Math.round(c.b),
  }));
}

export interface VectorizeOptions {
  targetWidth: number;
  targetHeight: number;
  colors?: number; // 2..24
  smoothness?: number; // 0..100 (controls anchor point simplification)
  paddingPercent?: number;
  title?: string;
}

export interface VectorizeResult {
  svgString: string;
  innerSvg: string;
  width: number;
  height: number;
  pathCount: number;
  colorCount: number;
}

/**
 * Converts a sticker's source pixels + deterministic settings into a TRUE editable Vector SVG
 * with separate named Illustrator layers:
 *   - die-cut-border (clean smooth closed path)
 *   - outer-outline  (editable stroke matching solid / pen-path / double / dashed!)
 *   - artwork        (flat quantized editable color-region vector paths with zero embedded PNG!)
 */
export function buildTrueVectorSvg(
  srcPixels: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  manualMask: Uint8Array | null,
  maskSettings: MaskSettings,
  params: StickerParams,
  options: VectorizeOptions
): VectorizeResult {
  // Trace at compact resolution (max 360px) for clean Illustrator paths without bloat
  const traceMax = 340;
  const traceScale = Math.min(1, traceMax / Math.max(srcW, srcH));
  const w = Math.max(24, Math.round(srcW * traceScale));
  const h = Math.max(24, Math.round(srcH * traceScale));

  const traceCanvas = document.createElement('canvas');
  traceCanvas.width = w;
  traceCanvas.height = h;
  const tmpCanvas = document.createElement('canvas');
  tmpCanvas.width = srcW;
  tmpCanvas.height = srcH;
  const tCtx = tmpCanvas.getContext('2d');
  const dCtx = traceCanvas.getContext('2d', { willReadFrequently: true });
  if (!tCtx || !dCtx) throw new Error('Canvas unavailable for vector tracing.');

  tCtx.putImageData(new ImageData(new Uint8ClampedArray(srcPixels), srcW, srcH), 0, 0);
  dCtx.imageSmoothingEnabled = true;
  dCtx.imageSmoothingQuality = 'high';
  dCtx.drawImage(tmpCanvas, 0, 0, w, h);
  const smallPixels = dCtx.getImageData(0, 0, w, h).data;

  // Resample manual mask
  let smallMask: Uint8Array | null = null;
  if (manualMask && manualMask.length === srcW * srcH) {
    smallMask = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const sy = Math.min(srcH - 1, Math.floor((y / h) * srcH));
      for (let x = 0; x < w; x++) {
        const sx = Math.min(srcW - 1, Math.floor((x / w) * srcW));
        smallMask[y * w + x] = manualMask[sy * srcW + sx];
      }
    }
  }

  const radiusScale = Math.max(w, h) / 640;
  const alpha = buildForegroundAlpha(smallPixels, w, h, maskSettings, smallMask, radiusScale);
  const colored = runIllustrationColorStage(smallPixels, alpha, w, h, params, radiusScale);

  const padInfo = computeStickerPadding(params, radiusScale);
  const fullW = w + padInfo.padX * 2;
  const fullH = h + padInfo.padY * 2;

  const targetW = options.targetWidth || 1024;
  const targetH = options.targetHeight || 1024;
  const padFrac = clamp((options.paddingPercent ?? 4) / 100, 0, 0.25);
  const availW = targetW * (1 - padFrac * 2);
  const availH = targetH * (1 - padFrac * 2);
  const fitScale = Math.min(availW / fullW, availH / fullH);
  const offX = (targetW - fullW * fitScale) * 0.5 + padInfo.padX * fitScale;
  const offY = (targetH - fullH * fitScale) * 0.5 + padInfo.padY * fitScale;

  const smoothNorm = clamp((options.smoothness ?? 55) / 100, 0, 1);
  const isPenPath = params.outlineStyle === 'pen-path';
  const epsilon = isPenPath ? 1.8 + smoothNorm * 2.2 : 0.7 + smoothNorm * 1.9;
  const useCurves = !isPenPath;

  // Binary silhouette mask
  const fgBin = new Uint8Array(w * h);
  for (let i = 0; i < alpha.length; i++) fgBin[i] = alpha[i] >= 120 ? 1 : 0;

  // Extract clean subject silhouette rings (used for die-cut border & outer stroke)
  const rawSilhouette = traceBinaryContours(fgBin, w, h, 24);
  const silhouetteRings = rawSilhouette.map((r) => simplifyClosedRing(r, epsilon));
  const silhouettePathD = silhouetteRings
    .map((r) => ringToSvgPath(r, fitScale, fitScale, offX, offY, useCurves))
    .filter(Boolean)
    .join(' ');

  let pathCount = 0;
  const layers: string[] = [];

  // Layer 1: Editable thick cream/white die-cut border (stroke around silhouette!)
  const borderStrokePx = params.borderEnabled
    ? (padInfo.outlinePx + padInfo.borderPx) * 2 * fitScale
    : 0;
  if (params.borderEnabled && borderStrokePx > 0.5 && silhouettePathD) {
    const borderD = silhouettePathD;
    const shadowAttr =
      params.shadowEnabled && params.shadowOpacity > 2
        ? ' filter="url(#pm-shadow)"'
        : '';
    layers.push(
      `  <g id="die-cut-border"${shadowAttr}>` +
        `<path d="${borderD}" fill="${params.borderColor}" stroke="${params.borderColor}" stroke-width="${borderStrokePx.toFixed(2)}" stroke-linejoin="${isPenPath ? 'miter' : 'round'}" stroke-linecap="round" fill-rule="evenodd" />` +
        `</g>`
    );
    pathCount++;
  }

  // Layer 2: Editable artwork color regions (true vector paths — ZERO embedded PNG!)
  const paletteK = clamp(Math.round(options.colors ?? params.colorReduction), 2, 24);
  const palette = buildVectorPalette(colored, alpha, paletteK);
  const labels = new Int16Array(w * h);
  labels.fill(-1);

  for (let i = 0; i < alpha.length; i++) {
    if (!fgBin[i]) continue;
    const p = i * 4;
    let best = 0;
    let bestD = Infinity;
    for (let c = 0; c < palette.length; c++) {
      const d = colorDistance(
        colored[p],
        colored[p + 1],
        colored[p + 2],
        palette[c].r,
        palette[c].g,
        palette[c].b
      );
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    labels[i] = best;
  }

  // Build base fill silhouette matching dominant color so vector regions never show hairline gaps
  const colorPaths: string[] = [];
  let usedColors = 0;

  // Sort layers darkest-to-lightest / largest area first for crisp Illustrator stacking
  const counts = new Int32Array(palette.length);
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] >= 0) counts[labels[i]]++;
  }
  const order = palette
    .map((c, idx) => ({ idx, count: counts[idx], hex: rgbToHex(c.r, c.g, c.b) }))
    .filter((entry) => entry.count >= 16)
    .sort((a, b) => b.count - a.count);

  if (order.length > 0 && silhouettePathD) {
    colorPaths.push(
      `    <path d="${silhouettePathD}" fill="${order[0].hex}" fill-rule="evenodd" />`
    );
    pathCount++;
    usedColors++;
  }

  for (let o = 1; o < order.length; o++) {
    const entry = order[o];
    const regionMask = new Uint8Array(w * h);
    for (let i = 0; i < labels.length; i++) {
      if (labels[i] === entry.idx) regionMask[i] = 1;
    }
    const rings = traceBinaryContours(regionMask, w, h, 14);
    if (rings.length === 0) continue;

    const d = rings
      .map((r) => ringToSvgPath(simplifyClosedRing(r, epsilon * 0.9), fitScale, fitScale, offX, offY, useCurves))
      .filter(Boolean)
      .join(' ');
    if (!d) continue;

    colorPaths.push(
      `    <path d="${d}" fill="${entry.hex}" stroke="${entry.hex}" stroke-width="${(0.65 * fitScale).toFixed(2)}" stroke-linejoin="round" fill-rule="evenodd" />`
    );
    pathCount++;
    usedColors++;
  }

  if (colorPaths.length > 0) {
    layers.push(`  <g id="artwork">\n${colorPaths.join('\n')}\n  </g>`);
  }

  // Layer 3: Editable Outer Outline matching Solid / Pen-Path / Double / Dashed style
  if (params.outlineEnabled && padInfo.outlinePx > 0.2 && silhouettePathD) {
    const outW = padInfo.outlinePx * 2 * fitScale;
    const style = params.outlineStyle || 'solid';
    const join = style === 'pen-path' ? 'bevel' : 'round';

    if (style === 'dashed') {
      const dashLen = Math.max(4, outW * 2.2).toFixed(1);
      const gapLen = Math.max(3, outW * 1.6).toFixed(1);
      layers.push(
        `  <g id="outer-outline"><path d="${silhouettePathD}" fill="none" stroke="${params.outlineColor}" stroke-width="${outW.toFixed(2)}" stroke-dasharray="${dashLen} ${gapLen}" stroke-linecap="round" stroke-linejoin="round" /></g>`
      );
      pathCount++;
    } else if (style === 'double') {
      const thin = Math.max(1.2, outW * 0.34);
      const outer = Math.max(2.6, outW * 1.15);
      layers.push(
        `  <g id="outer-outline">` +
          `<path d="${silhouettePathD}" fill="none" stroke="${params.outlineColor}" stroke-width="${outer.toFixed(2)}" stroke-linejoin="round" />` +
          `<path d="${silhouettePathD}" fill="none" stroke="${params.borderColor}" stroke-width="${(outer * 0.48).toFixed(2)}" stroke-linejoin="round" />` +
          `<path d="${silhouettePathD}" fill="none" stroke="${params.outlineColor}" stroke-width="${thin.toFixed(2)}" stroke-linejoin="round" />` +
          `</g>`
      );
      pathCount += 3;
    } else if (style === 'pen-path') {
      // Crisp geometric pen-tool contour stroke with subtle drafting dash accent
      layers.push(
        `  <g id="outer-outline">` +
          `<path d="${silhouettePathD}" fill="none" stroke="${params.outlineColor}" stroke-width="${Math.max(1.5, outW * 0.72).toFixed(2)}" stroke-linejoin="miter" stroke-miterlimit="3" stroke-linecap="square" />` +
          `</g>`
      );
      pathCount++;
    } else {
      layers.push(
        `  <g id="outer-outline"><path d="${silhouettePathD}" fill="none" stroke="${params.outlineColor}" stroke-width="${outW.toFixed(2)}" stroke-linejoin="${join}" stroke-linecap="round" /></g>`
      );
      pathCount++;
    }
  }

  // Optional SVG drop shadow filter (true native SVG filter, still 100% vector!)
  const defs =
    params.shadowEnabled && params.shadowOpacity > 2
      ? [
          `  <defs>`,
          `    <filter id="pm-shadow" x="-25%" y="-25%" width="150%" height="150%">`,
          `      <feDropShadow dx="${(padInfo.offsetX * fitScale).toFixed(1)}" dy="${(padInfo.offsetY * fitScale).toFixed(1)}" stdDeviation="${Math.max(1, padInfo.shadowSigma * fitScale).toFixed(1)}" flood-color="${params.shadowColor}" flood-opacity="${(params.shadowOpacity / 100).toFixed(2)}" />`,
          `    </filter>`,
          `  </defs>`,
        ].join('\n')
      : '';

  const safeTitle = (options.title || 'Pressmark Sticker').replace(/[<>&'"]/g, '');
  const innerSvg = layers.join('\n');
  const svgString = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${targetW}" height="${targetH}" viewBox="0 0 ${targetW} ${targetH}">`,
    `  <title>${safeTitle}</title>`,
    defs,
    innerSvg,
    `</svg>`,
  ]
    .filter(Boolean)
    .join('\n');

  return { svgString, innerSvg, width: targetW, height: targetH, pathCount, colorCount: usedColors };
}
