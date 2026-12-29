import { clamp, clamp255, colorDistance, computeEDT, fastBlurFloat, hexToRgb, smoothstep } from './math';
import { MaskSettings } from './types';

/**
 * Stage 1: Deterministic local background removal and alpha mask refinement.
 * Combines native PNG transparency, flood-fill BFS, color key distance,
 * morphological hole fill / edge refine via EDT, feathering, and manual brush/eraser mask.
 */
export function buildForegroundAlpha(
  srcPixels: Uint8ClampedArray,
  width: number,
  height: number,
  settings: MaskSettings,
  manualMask: Uint8Array | null,
  radiusScale: number
): Uint8Array {
  const len = width * height;
  const alpha = new Float32Array(len);

  // Start with native image alpha (0..255)
  for (let i = 0; i < len; i++) {
    alpha[i] = srcPixels[i * 4 + 3];
  }

  // Automatic or click-based background removal modes
  if (settings.mode === 'flood-fill') {
    // Map tolerance 0..100 to weighted perceptual RGB distance (approx 0..240)
    const maxDist = 4 + (settings.tolerance / 100) * 235;
    const softnessBand = Math.max(2, (settings.softness / 100) * 70);
    const seeds: Array<{ x: number; y: number }> = [];

    if (settings.autoCorners) {
      seeds.push(
        { x: 0, y: 0 },
        { x: width - 1, y: 0 },
        { x: 0, y: height - 1 },
        { x: width - 1, y: height - 1 }
      );
    }
    for (const pt of settings.samplePoints) {
      seeds.push({
        x: clamp(Math.floor(pt.x * width), 0, width - 1),
        y: clamp(Math.floor(pt.y * height), 0, height - 1),
      });
    }

    if (seeds.length > 0) {
      if (settings.contiguous) {
        const visited = new Uint8Array(len);
        const queueX = new Int32Array(len);
        const queueY = new Int32Array(len);

        for (const seed of seeds) {
          const sIdx = seed.y * width + seed.x;
          const sp = sIdx * 4;
          // If seed is already transparent, still allow BFS through transparent pixels to reach neighbors
          const sr = srcPixels[sp];
          const sg = srcPixels[sp + 1];
          const sb = srcPixels[sp + 2];

          let head = 0;
          let tail = 0;
          if (!visited[sIdx]) {
            visited[sIdx] = 1;
            queueX[tail] = seed.x;
            queueY[tail] = seed.y;
            tail++;
          }

          while (head < tail) {
            const x = queueX[head];
            const y = queueY[head];
            head++;
            const idx = y * width + x;
            const p = idx * 4;
            const dist = colorDistance(srcPixels[p], srcPixels[p + 1], srcPixels[p + 2], sr, sg, sb);
            const isTransparent = srcPixels[p + 3] < 24;

            if (isTransparent) {
              alpha[idx] = 0;
            } else if (dist <= maxDist) {
              alpha[idx] = 0;
            } else if (dist < maxDist + softnessBand) {
              const keep = smoothstep(maxDist, maxDist + softnessBand, dist);
              alpha[idx] = Math.min(alpha[idx], keep * 255);
              continue;
            } else {
              continue;
            }

            // 4-connected neighbors
            if (x > 0 && !visited[idx - 1]) {
              visited[idx - 1] = 1;
              queueX[tail] = x - 1;
              queueY[tail] = y;
              tail++;
            }
            if (x < width - 1 && !visited[idx + 1]) {
              visited[idx + 1] = 1;
              queueX[tail] = x + 1;
              queueY[tail] = y;
              tail++;
            }
            if (y > 0 && !visited[idx - width]) {
              visited[idx - width] = 1;
              queueX[tail] = x;
              queueY[tail] = y - 1;
              tail++;
            }
            if (y < height - 1 && !visited[idx + width]) {
              visited[idx + width] = 1;
              queueX[tail] = x;
              queueY[tail] = y + 1;
              tail++;
            }
          }
        }
      } else {
        // Non-contiguous flood fill: remove pixels matching any seed color anywhere
        const seedColors = seeds.map((s) => {
          const p = (s.y * width + s.x) * 4;
          return { r: srcPixels[p], g: srcPixels[p + 1], b: srcPixels[p + 2], a: srcPixels[p + 3] };
        });
        for (let i = 0; i < len; i++) {
          if (alpha[i] <= 0) continue;
          const p = i * 4;
          let minDist = Infinity;
          for (let s = 0; s < seedColors.length; s++) {
            if (seedColors[s].a < 24) continue;
            const d = colorDistance(
              srcPixels[p],
              srcPixels[p + 1],
              srcPixels[p + 2],
              seedColors[s].r,
              seedColors[s].g,
              seedColors[s].b
            );
            if (d < minDist) minDist = d;
          }
          if (minDist <= maxDist) {
            alpha[i] = 0;
          } else if (minDist < maxDist + softnessBand) {
            const keep = smoothstep(maxDist, maxDist + softnessBand, minDist);
            alpha[i] = Math.min(alpha[i], keep * 255);
          }
        }
      }
    }
  } else if (settings.mode === 'color-key') {
    const key = hexToRgb(settings.keyColor);
    const maxDist = 4 + (settings.tolerance / 100) * 260;
    const softnessBand = Math.max(2, (settings.softness / 100) * 80);

    for (let i = 0; i < len; i++) {
      if (alpha[i] <= 0) continue;
      const p = i * 4;
      const d = colorDistance(srcPixels[p], srcPixels[p + 1], srcPixels[p + 2], key.r, key.g, key.b);
      if (d <= maxDist) {
        alpha[i] = 0;
      } else if (d < maxDist + softnessBand) {
        const keep = smoothstep(maxDist, maxDist + softnessBand, d);
        alpha[i] = Math.min(alpha[i], keep * 255);
      }
    }
  }

  // Apply non-destructive manual brush/eraser mask overrides (128 = neutral, >128 restore, <128 erase)
  if (manualMask && manualMask.length === len) {
    for (let i = 0; i < len; i++) {
      const m = manualMask[i];
      if (m === 128) continue;
      if (m > 128) {
        const weight = (m - 128) / 127;
        alpha[i] = alpha[i] + (255 - alpha[i]) * weight;
      } else {
        const weight = (128 - m) / 128;
        alpha[i] = alpha[i] * (1 - weight);
      }
    }
  }

  // Optional hole fill (closes interior transparent gaps below area threshold via border flood fill)
  if (settings.holeFill > 0) {
    const maxHoleArea = Math.floor(((settings.holeFill / 100) * 0.08) * len);
    if (maxHoleArea > 0) {
      const outside = new Uint8Array(len);
      const qx = new Int32Array(len);
      const qy = new Int32Array(len);
      let head = 0;
      let tail = 0;

      const pushIfBg = (x: number, y: number) => {
        const idx = y * width + x;
        if (!outside[idx] && alpha[idx] < 128) {
          outside[idx] = 1;
          qx[tail] = x;
          qy[tail] = y;
          tail++;
        }
      };

      for (let x = 0; x < width; x++) {
        pushIfBg(x, 0);
        pushIfBg(x, height - 1);
      }
      for (let y = 0; y < height; y++) {
        pushIfBg(0, y);
        pushIfBg(width - 1, y);
      }

      while (head < tail) {
        const x = qx[head];
        const y = qy[head];
        head++;
        if (x > 0) pushIfBg(x - 1, y);
        if (x < width - 1) pushIfBg(x + 1, y);
        if (y > 0) pushIfBg(x, y - 1);
        if (y < height - 1) pushIfBg(x, y + 1);
      }

      // Any interior transparent pixel not reachable from the canvas border: fill if small component
      const visited = new Uint8Array(len);
      const comp: number[] = [];
      for (let i = 0; i < len; i++) {
        if (outside[i] || visited[i] || alpha[i] >= 128) continue;
        comp.length = 0;
        let cHead = 0;
        let cTail = 0;
        visited[i] = 1;
        qx[cTail] = i % width;
        qy[cTail] = Math.floor(i / width);
        cTail++;
        comp.push(i);
        while (cHead < cTail) {
          const x = qx[cHead];
          const y = qy[cHead];
          cHead++;
          const neighbors = [
            x > 0 ? y * width + x - 1 : -1,
            x < width - 1 ? y * width + x + 1 : -1,
            y > 0 ? (y - 1) * width + x : -1,
            y < height - 1 ? (y + 1) * width + x : -1,
          ];
          for (let n = 0; n < 4; n++) {
            const ni = neighbors[n];
            if (ni >= 0 && !outside[ni] && !visited[ni] && alpha[ni] < 128) {
              visited[ni] = 1;
              comp.push(ni);
              qx[cTail] = ni % width;
              qy[cTail] = Math.floor(ni / width);
              cTail++;
            }
          }
        }
        if (comp.length <= maxHoleArea) {
          for (let c = 0; c < comp.length; c++) {
            alpha[comp[c]] = 255;
          }
        }
      }
    }
  }

  // Edge choke/expand via exact 2D EDT
  if (Math.abs(settings.edgeRefine) >= 1) {
    const shift = (settings.edgeRefine / 50) * 6 * radiusScale;
    const fg = new Uint8Array(len);
    const bg = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      if (alpha[i] >= 128) fg[i] = 1;
      else bg[i] = 1;
    }

    if (shift < 0) {
      // Choke inward
      const distIn = computeEDT(bg, width, height);
      const thr = -shift;
      for (let i = 0; i < len; i++) {
        if (distIn[i] <= thr) {
          alpha[i] = Math.min(alpha[i], smoothstep(thr - 0.8, thr + 0.8, distIn[i]) * 255);
        }
      }
    } else {
      // Expand outward
      const distOut = computeEDT(fg, width, height);
      for (let i = 0; i < len; i++) {
        if (distOut[i] <= shift) {
          const v = (1 - smoothstep(shift - 0.8, shift + 0.8, distOut[i])) * 255;
          alpha[i] = Math.max(alpha[i], v);
        }
      }
    }
  }

  // Feathering (Gaussian blur applied cleanly to alpha mask edges)
  let finalFloat: Float32Array<ArrayBufferLike> = alpha;
  if (settings.feather > 0) {
    const sigma = (settings.feather / 100) * 3.8 * radiusScale;
    if (sigma > 0.25) {
      finalFloat = fastBlurFloat(alpha, width, height, sigma);
    }
  }

  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = clamp255(Math.round(finalFloat[i]));
  }
  return out;
}

/**
 * Resample a Uint8Array mask cleanly using bilinear interpolation (for full-res exports).
 */
export function resampleMask(
  src: Uint8Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number
): Uint8Array {
  if (srcW === dstW && srcH === dstH) return new Uint8Array(src);
  const dst = new Uint8Array(dstW * dstH);
  const sxScale = srcW / dstW;
  const syScale = srcH / dstH;

  for (let y = 0; y < dstH; y++) {
    const sy = clamp((y + 0.5) * syScale - 0.5, 0, srcH - 1);
    const y0 = Math.floor(sy);
    const y1 = Math.min(srcH - 1, y0 + 1);
    const fy = sy - y0;

    for (let x = 0; x < dstW; x++) {
      const sx = clamp((x + 0.5) * sxScale - 0.5, 0, srcW - 1);
      const x0 = Math.floor(sx);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const fx = sx - x0;

      const v00 = src[y0 * srcW + x0];
      const v10 = src[y0 * srcW + x1];
      const v01 = src[y1 * srcW + x0];
      const v11 = src[y1 * srcW + x1];
      const top = v00 + (v10 - v00) * fx;
      const bot = v01 + (v11 - v01) * fx;
      dst[y * dstW + x] = clamp255(Math.round(top + (bot - top) * fy));
    }
  }
  return dst;
}
