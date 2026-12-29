/**
 * Pure deterministic math, PRNG, noise, color, blur, and exact 2D EDT utilities.
 * Zero external dependencies, safe for Web Workers.
 */

export const INF_DIST = 1e20;

/** Mulberry32 seeded PRNG: fast, deterministic, 32-bit state. */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic integer hash to [0, 1]. */
export function hash2D(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth 2D value noise in [0, 1]. */
export function valueNoise2D(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const aa = hash2D(xi, yi, seed);
  const ba = hash2D(xi + 1, yi, seed);
  const ab = hash2D(xi, yi + 1, seed);
  const bb = hash2D(xi + 1, yi + 1, seed);

  const x1 = aa + u * (ba - aa);
  const x2 = ab + u * (bb - ab);
  return x1 + v * (x2 - x1);
}

/** Fractal Brownian Motion (2-3 octaves) for paper tooth and organic edge wobble. */
export function fbm2D(x: number, y: number, seed: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq, seed + i * 97);
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): RGB {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return {
      r: Number.isNaN(r) ? 0 : r,
      g: Number.isNaN(g) ? 0 : g,
      b: Number.isNaN(b) ? 0 : b,
    };
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(num)) return { r: 246, g: 240, b: 225 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

/** Perceptual weighted RGB distance (redmean approximation), returned in 0..765 scale. */
export function colorDistance(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const rMean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(
    (2 + rMean / 256) * dr * dr +
    4 * dg * dg +
    (2 + (255 - rMean) / 256) * db * db
  );
}

/** sRGB luminance (0..255). */
export function luminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/**
 * 1D squared Euclidean distance transform (Felzenszwalb & Huttenlocher).
 */
function edt1d(
  f: Float32Array,
  n: number,
  v: Int32Array,
  z: Float32Array,
  out: Float32Array
): void {
  let k = 0;
  v[0] = 0;
  z[0] = -INF_DIST;
  z[1] = INF_DIST;

  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF_DIST;
  }

  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const dx = q - v[k];
    out[q] = dx * dx + f[v[k]];
  }
}

/**
 * Exact 2D Euclidean Distance Transform in O(W * H).
 * For every pixel where `binary[i] === 0`, computes distance in pixels to nearest pixel where `binary[i] === 1`.
 */
export function computeEDT(binary: Uint8Array, width: number, height: number): Float32Array {
  const maxDim = Math.max(width, height);
  const f = new Float32Array(maxDim);
  const out = new Float32Array(maxDim);
  const v = new Int32Array(maxDim);
  const z = new Float32Array(maxDim + 1);
  const grid = new Float32Array(width * height);

  // Initialize: 0 for feature pixels, INF for background
  for (let i = 0; i < binary.length; i++) {
    grid[i] = binary[i] ? 0 : INF_DIST;
  }

  // Pass 1: columns
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      f[y] = grid[y * width + x];
    }
    edt1d(f, height, v, z, out);
    for (let y = 0; y < height; y++) {
      grid[y * width + x] = out[y];
    }
  }

  // Pass 2: rows
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      f[x] = grid[rowOff + x];
    }
    edt1d(f, width, v, z, out);
    for (let x = 0; x < width; x++) {
      grid[rowOff + x] = Math.sqrt(out[x]);
    }
  }

  return grid;
}

/**
 * Fast separable Gaussian blur on a single-channel Float32Array (0..255 or 0..1).
 */
export function gaussianBlurFloat(
  src: Float32Array,
  width: number,
  height: number,
  sigma: number
): Float32Array {
  if (sigma <= 0.15) return new Float32Array(src);

  const radius = Math.min(80, Math.max(1, Math.ceil(sigma * 2.5)));
  const size = radius * 2 + 1;
  const kernel = new Float32Array(size);
  const denom = 2 * sigma * sigma;
  let kSum = 0;
  for (let i = -radius; i <= radius; i++) {
    const val = Math.exp(-(i * i) / denom);
    kernel[i + radius] = val;
    kSum += val;
  }
  for (let i = 0; i < size; i++) kernel[i] /= kSum;

  const tmp = new Float32Array(width * height);
  const dst = new Float32Array(width * height);

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        const sx = clamp(x + k, 0, width - 1);
        acc += src[row + sx] * kernel[k + radius];
      }
      tmp[row + x] = acc;
    }
  }

  // Vertical pass
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        const sy = clamp(y + k, 0, height - 1);
        acc += tmp[sy * width + x] * kernel[k + radius];
      }
      dst[y * width + x] = acc;
    }
  }

  return dst;
}

/**
 * Fast 3-pass separable box blur approximation of Gaussian blur for very large shadow radii.
 * Runs in strict O(W * H) time regardless of radius!
 */
export function fastBlurFloat(
  src: Float32Array,
  width: number,
  height: number,
  sigma: number
): Float32Array {
  if (sigma <= 0.2) return new Float32Array(src);
  if (sigma <= 4) return gaussianBlurFloat(src, width, height, sigma);

  const wIdeal = Math.sqrt((12 * sigma * sigma) / 3 + 1);
  let wl = Math.floor(wIdeal);
  if (wl % 2 === 0) wl--;
  const r = Math.max(1, (wl - 1) >> 1);

  let current = new Float32Array(src);
  let next = new Float32Array(width * height);
  let horiz = new Float32Array(width * height);

  for (let pass = 0; pass < 3; pass++) {
    const rr = pass === 2 ? Math.max(1, r) : r;
    const inv = 1 / (rr * 2 + 1);

    // Horizontal sliding sum
    for (let y = 0; y < height; y++) {
      const row = y * width;
      let sum = current[row] * (rr + 1);
      for (let x = 1; x <= rr; x++) {
        sum += current[row + Math.min(x, width - 1)];
      }
      for (let x = 0; x < width; x++) {
        horiz[row + x] = sum * inv;
        const removeIdx = Math.max(0, x - rr);
        const addIdx = Math.min(width - 1, x + rr + 1);
        sum += current[row + addIdx] - current[row + removeIdx];
      }
    }

    // Vertical sliding sum
    for (let x = 0; x < width; x++) {
      let sum = horiz[x] * (rr + 1);
      for (let y = 1; y <= rr; y++) {
        sum += horiz[Math.min(y, height - 1) * width + x];
      }
      for (let y = 0; y < height; y++) {
        next[y * width + x] = sum * inv;
        const removeY = Math.max(0, y - rr);
        const addY = Math.min(height - 1, y + rr + 1);
        sum += horiz[addY * width + x] - horiz[removeY * width + x];
      }
    }

    const swap = current;
    current = next;
    next = swap;
  }

  return current;
}

/**
 * Fast separable box blur on RGBA pixels (only blurs RGB weighted by alpha so transparent fringes stay clean).
 */
export function boxBlurRGBMasked(
  src: Uint8ClampedArray,
  alpha: Uint8Array,
  width: number,
  height: number,
  radius: number
): Uint8ClampedArray {
  if (radius < 1) return new Uint8ClampedArray(src);
  const r = Math.min(12, Math.floor(radius));
  const len = width * height;
  const tmpR = new Float32Array(len);
  const tmpG = new Float32Array(len);
  const tmpB = new Float32Array(len);
  const tmpW = new Float32Array(len);
  const dst = new Uint8ClampedArray(src.length);

  // Horizontal
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sw = 0;
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(width - 1, x + r);
      for (let sx = x0; sx <= x1; sx++) {
        const idx = row + sx;
        const w = alpha[idx] / 255;
        if (w <= 0) continue;
        const p = idx * 4;
        sr += src[p] * w;
        sg += src[p + 1] * w;
        sb += src[p + 2] * w;
        sw += w;
      }
      const outIdx = row + x;
      tmpR[outIdx] = sr;
      tmpG[outIdx] = sg;
      tmpB[outIdx] = sb;
      tmpW[outIdx] = sw;
    }
  }

  // Vertical
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(height - 1, y + r);
    for (let x = 0; x < width; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sw = 0;
      for (let sy = y0; sy <= y1; sy++) {
        const idx = sy * width + x;
        sr += tmpR[idx];
        sg += tmpG[idx];
        sb += tmpB[idx];
        sw += tmpW[idx];
      }
      const outIdx = y * width + x;
      const p = outIdx * 4;
      if (sw > 0.001) {
        dst[p] = clamp255(sr / sw);
        dst[p + 1] = clamp255(sg / sw);
        dst[p + 2] = clamp255(sb / sw);
      } else {
        dst[p] = src[p];
        dst[p + 1] = src[p + 1];
        dst[p + 2] = src[p + 2];
      }
      dst[p + 3] = alpha[outIdx];
    }
  }

  return dst;
}
