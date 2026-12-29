import {
  boxBlurRGBMasked,
  clamp,
  clamp255,
  colorDistance,
  createRng,
  fbm2D,
  gaussianBlurFloat,
  hash2D,
  hexToRgb,
  luminance,
  RGB,
  smoothstep,
} from './math';
import { BUILT_IN_PALETTES } from './presets';
import { StickerParams } from './types';

interface ColorBox {
  indices: number[];
  rMin: number;
  rMax: number;
  gMin: number;
  gMax: number;
  bMin: number;
  bMax: number;
}

/**
 * Deterministic Median-Cut color quantization operating on opaque foreground pixels only.
 * Preserves key highlights/shadows and never shifts colors randomly.
 */
function medianCutPalette(
  pixels: Uint8ClampedArray,
  alpha: Uint8Array,
  colorCount: number
): RGB[] {
  const k = clamp(Math.round(colorCount), 2, 32);
  const sampleStride = Math.max(1, Math.floor((pixels.length / 4) / 22000));
  const samples: number[] = [];

  for (let i = 0; i < alpha.length; i += sampleStride) {
    if (alpha[i] >= 120) {
      samples.push(i * 4);
    }
  }

  if (samples.length === 0) return [{ r: 128, g: 128, b: 128 }];
  if (samples.length <= k) {
    return samples.map((p) => ({ r: pixels[p], g: pixels[p + 1], b: pixels[p + 2] }));
  }

  const makeBox = (indices: number[]): ColorBox => {
    let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
    for (let i = 0; i < indices.length; i++) {
      const p = indices[i];
      const r = pixels[p], g = pixels[p + 1], b = pixels[p + 2];
      if (r < rMin) rMin = r;
      if (r > rMax) rMax = r;
      if (g < gMin) gMin = g;
      if (g > gMax) gMax = g;
      if (b < bMin) bMin = b;
      if (b > bMax) bMax = b;
    }
    return { indices, rMin, rMax, gMin, gMax, bMin, bMax };
  };

  const boxes: ColorBox[] = [makeBox(samples)];

  while (boxes.length < k) {
    let bestIdx = -1;
    let bestRange = -1;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.indices.length < 2) continue;
      const range = Math.max(b.rMax - b.rMin, b.gMax - b.gMin, b.bMax - b.bMin);
      if (range > bestRange) {
        bestRange = range;
        bestIdx = i;
      }
    }
    if (bestIdx === -1 || bestRange <= 1) break;

    const target = boxes.splice(bestIdx, 1)[0];
    const rRange = target.rMax - target.rMin;
    const gRange = target.gMax - target.gMin;
    const bRange = target.bMax - target.bMin;
    const chOffset = rRange >= gRange && rRange >= bRange ? 0 : gRange >= bRange ? 1 : 2;

    target.indices.sort((a, b) => pixels[a + chOffset] - pixels[b + chOffset]);
    const mid = target.indices.length >> 1;
    boxes.push(makeBox(target.indices.slice(0, mid)));
    boxes.push(makeBox(target.indices.slice(mid)));
  }

  return boxes.map((box) => {
    let sr = 0, sg = 0, sb = 0;
    for (let i = 0; i < box.indices.length; i++) {
      const p = box.indices[i];
      sr += pixels[p];
      sg += pixels[p + 1];
      sb += pixels[p + 2];
    }
    const n = box.indices.length || 1;
    return { r: Math.round(sr / n), g: Math.round(sg / n), b: Math.round(sb / n) };
  });
}

function getActivePalette(params: StickerParams): RGB[] | null {
  if (params.paletteMode === 'original') return null;
  if (params.paletteMode === 'custom') {
    const valid = params.customPalette.filter(Boolean).map(hexToRgb);
    return valid.length >= 2 ? valid : null;
  }
  return BUILT_IN_PALETTES[params.paletteMode].map(hexToRgb);
}

/**
 * Stage 2: Illustration pre-smoothing, saturation & contrast grading,
 * deterministic median-cut color quantization, posterization, and vintage palette grading.
 */
export function runIllustrationColorStage(
  srcPixels: Uint8ClampedArray,
  alpha: Uint8Array,
  width: number,
  height: number,
  params: StickerParams,
  radiusScale: number
): Uint8ClampedArray {
  const len = width * height;

  // 1. Pre-smoothing proportional to illustrationStrength (reduces photographic noise before quantizing)
  const smoothRadius =
    params.illustrationStrength > 10
      ? Math.round((params.illustrationStrength / 100) * 3.2 * radiusScale)
      : 0;
  const working =
    smoothRadius >= 1
      ? boxBlurRGBMasked(srcPixels, alpha, width, height, smoothRadius)
      : new Uint8ClampedArray(srcPixels);

  // 2. Contrast & saturation adjustment (50 = neutral)
  const satFactor = (params.colorSaturation / 50); // 0..2
  const contrastOffset = (params.contrast - 50) * 2.1; // -105..105
  const contrastFactor = (259 * (contrastOffset + 255)) / (255 * (259 - contrastOffset));

  const postLevels = clamp(Math.round(params.posterizeLevels), 2, 16);
  const postBlend = params.illustrationStrength / 100;

  for (let i = 0; i < len; i++) {
    const a = alpha[i];
    const p = i * 4;
    if (a === 0) {
      working[p] = 0;
      working[p + 1] = 0;
      working[p + 2] = 0;
      working[p + 3] = 0;
      continue;
    }

    let r = working[p];
    let g = working[p + 1];
    let b = working[p + 2];

    // Contrast around midpoint 128
    r = clamp255(contrastFactor * (r - 128) + 128);
    g = clamp255(contrastFactor * (g - 128) + 128);
    b = clamp255(contrastFactor * (b - 128) + 128);

    // Saturation around perceptual luminance
    const luma = luminance(r, g, b);
    r = clamp255(luma + (r - luma) * satFactor);
    g = clamp255(luma + (g - luma) * satFactor);
    b = clamp255(luma + (b - luma) * satFactor);

    // Posterization: crisp flat color bands when illustrationStrength is high
    if (postLevels < 16 && postBlend > 0.01) {
      const step = 255 / (postLevels - 1);
      const pr = Math.round(r / step) * step;
      const pg = Math.round(g / step) * step;
      const pb = Math.round(b / step) * step;
      const w = clamp(postBlend * 0.92, 0, 1);
      r = r + (pr - r) * w;
      g = g + (pg - g) * w;
      b = b + (pb - b) * w;
    }

    working[p] = clamp255(r);
    working[p + 1] = clamp255(g);
    working[p + 2] = clamp255(b);
    working[p + 3] = a;
  }

  // 3. Deterministic median-cut color quantization
  const k = clamp(Math.round(params.colorReduction), 2, 32);
  if (k < 32) {
    const palette = medianCutPalette(working, alpha, k);
    const quantBlend = clamp(0.42 + (params.illustrationStrength / 100) * 0.58, 0.4, 1);

    for (let i = 0; i < len; i++) {
      if (alpha[i] === 0) continue;
      const p = i * 4;
      const r = working[p], g = working[p + 1], b = working[p + 2];

      let best = palette[0];
      let bestDist = Infinity;
      for (let c = 0; c < palette.length; c++) {
        const pc = palette[c];
        const d = colorDistance(r, g, b, pc.r, pc.g, pc.b);
        if (d < bestDist) {
          bestDist = d;
          best = pc;
        }
      }

      working[p] = clamp255(r + (best.r - r) * quantBlend);
      working[p + 1] = clamp255(g + (best.g - g) * quantBlend);
      working[p + 2] = clamp255(b + (best.b - b) * quantBlend);
    }
  }

  // 4. Hard-snap / vintage palette grading
  const gradePalette = getActivePalette(params);
  if (gradePalette && params.paletteStrength > 0) {
    const strength = clamp(params.paletteStrength / 100, 0, 1);
    const isHardGraphic =
      params.paletteMode === 'groovy-70s' ||
      params.paletteMode === 'pop-comic' ||
      strength >= 0.82;
    const sorted = [...gradePalette].sort(
      (a, b) => luminance(a.r, a.g, a.b) - luminance(b.r, b.g, b.b)
    );
    const darkInk = sorted[0];
    const lightPaper = sorted[sorted.length - 1];

    for (let i = 0; i < len; i++) {
      if (alpha[i] === 0) continue;
      const p = i * 4;
      const r = working[p], g = working[p + 1], b = working[p + 2];

      // Closest palette swatch by perceptual color + luminance balance
      let best = gradePalette[0];
      let bestDist = Infinity;
      const lSrc = luminance(r, g, b);
      for (let c = 0; c < gradePalette.length; c++) {
        const pc = gradePalette[c];
        const lPal = luminance(pc.r, pc.g, pc.b);
        const d = isHardGraphic
          ? colorDistance(r, g, b, pc.r, pc.g, pc.b) * 0.65 + Math.abs(lSrc - lPal) * 0.9
          : colorDistance(r, g, b, pc.r, pc.g, pc.b);
        if (d < bestDist) {
          bestDist = d;
          best = pc;
        }
      }

      const lNorm = lSrc / 255;
      const toneR = darkInk.r + (lightPaper.r - darkInk.r) * lNorm;
      const toneG = darkInk.g + (lightPaper.g - darkInk.g) * lNorm;
      const toneB = darkInk.b + (lightPaper.b - darkInk.b) * lNorm;

      const swatchW = isHardGraphic ? 0.96 : 0.72;
      const targetR = best.r * swatchW + toneR * (1 - swatchW);
      const targetG = best.g * swatchW + toneG * (1 - swatchW);
      const targetB = best.b * swatchW + toneB * (1 - swatchW);

      working[p] = clamp255(r + (targetR - r) * strength);
      working[p + 1] = clamp255(g + (targetG - g) * strength);
      working[p + 2] = clamp255(b + (targetB - b) * strength);
    }
  }

  return working;
}

/**
 * Generates deterministic edge ink mask (0..1) using Canny-style gradient + NMS + hysteresis
 * and/or adaptive local mean thresholding.
 */
function computeEdgeMask(
  luma: Float32Array,
  alpha: Uint8Array,
  width: number,
  height: number,
  params: StickerParams,
  radiusScale: number
): Float32Array {
  const len = width * height;
  const result = new Float32Array(len);
  if (params.edgeIntensity <= 0) return result;

  const smoothed = gaussianBlurFloat(luma, width, height, Math.max(0.7, 1.0 * radiusScale));
  const useCanny = params.edgeMode === 'canny' || params.edgeMode === 'combined';
  const useAdaptive = params.edgeMode === 'adaptive' || params.edgeMode === 'combined';

  if (useCanny) {
    const mag = new Float32Array(len);
    const dir = new Float32Array(len);

    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const idx = row + x;
        if (alpha[idx] < 128) continue;

        const tl = smoothed[idx - width - 1];
        const tc = smoothed[idx - width];
        const tr = smoothed[idx - width + 1];
        const ml = smoothed[idx - 1];
        const mr = smoothed[idx + 1];
        const bl = smoothed[idx + width - 1];
        const bc = smoothed[idx + width];
        const br = smoothed[idx + width + 1];

        const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
        const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
        mag[idx] = Math.hypot(gx, gy);
        dir[idx] = Math.atan2(gy, gx);
      }
    }

    // Thresholds mapped from 0..100 slider (higher threshold = fewer lines)
    const highThr = 28 + (params.edgeThreshold / 100) * 145;
    const lowThr = highThr * 0.42;
    const canny = new Float32Array(len);

    // Non-maximum suppression
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const idx = row + x;
        const m = mag[idx];
        if (m < lowThr) continue;

        let angle = (dir[idx] * 180) / Math.PI;
        if (angle < 0) angle += 180;

        let n1 = 0;
        let n2 = 0;
        if (angle < 22.5 || angle >= 157.5) {
          n1 = mag[idx - 1];
          n2 = mag[idx + 1];
        } else if (angle < 67.5) {
          n1 = mag[idx - width + 1];
          n2 = mag[idx + width - 1];
        } else if (angle < 112.5) {
          n1 = mag[idx - width];
          n2 = mag[idx + width];
        } else {
          n1 = mag[idx - width - 1];
          n2 = mag[idx + width + 1];
        }

        if (m >= n1 && m >= n2) {
          if (m >= highThr) canny[idx] = 1;
          else canny[idx] = 0.5;
        }
      }
    }

    // One-pass hysteresis promotion
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const idx = row + x;
        if (canny[idx] === 0.5) {
          let connected = false;
          for (let dy = -1; dy <= 1 && !connected; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (canny[idx + dy * width + dx] === 1) {
                connected = true;
                break;
              }
            }
          }
          canny[idx] = connected ? 0.85 : 0;
        }
      }
    }

    // Slight softening for pleasing ink stroke weight
    const softCanny = gaussianBlurFloat(canny, width, height, Math.max(0.55, 0.72 * radiusScale));
    for (let i = 0; i < len; i++) {
      result[i] = Math.max(result[i], clamp(softCanny[i] * 1.45, 0, 1));
    }
  }

  if (useAdaptive) {
    const localMean = gaussianBlurFloat(smoothed, width, height, Math.max(2.5, 4.5 * radiusScale));
    const bias = 4 + (params.edgeThreshold / 100) * 18;
    const weight = params.edgeMode === 'combined' ? 0.7 : 1.0;

    for (let i = 0; i < len; i++) {
      if (alpha[i] < 128) continue;
      const diff = localMean[i] - smoothed[i];
      if (diff > bias) {
        const ink = smoothstep(bias, bias + 14, diff) * weight;
        result[i] = Math.max(result[i], ink);
      }
    }
  }

  // Optional hand-drawn roughness jitter on internal ink lines
  if (params.edgeRoughness > 4) {
    const rough = params.edgeRoughness / 100;
    const maxShift = rough * 2.4 * radiusScale;
    const warped = new Float32Array(len);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const dx = (fbm2D(x * 0.06, y * 0.06, params.seed + 11, 2) - 0.5) * 2 * maxShift;
        const dy = (fbm2D(x * 0.06, y * 0.06, params.seed + 53, 2) - 0.5) * 2 * maxShift;
        const sx = clamp(Math.round(x + dx), 0, width - 1);
        const sy = clamp(Math.round(y + dy), 0, height - 1);
        const nBreak = 0.75 + 0.5 * fbm2D(x * 0.12, y * 0.12, params.seed + 99, 2);
        warped[idx] = clamp(result[sy * width + sx] * nBreak, 0, 1);
      }
    }
    return warped;
  }

  return result;
}

/**
 * Stage 3: Applies edge detection outlines, directional engraved cross-hatching,
 * vintage print tooth / halftone / colored-pencil textures, and paper grain.
 */
export function runIllustrationTextureStage(
  stage2Pixels: Uint8ClampedArray,
  alpha: Uint8Array,
  width: number,
  height: number,
  params: StickerParams,
  radiusScale: number
): Uint8ClampedArray {
  const len = width * height;
  const out = new Uint8ClampedArray(stage2Pixels);
  const inkRgb = hexToRgb(params.outlineColor || '#221E1A');

  // Precompute luminance once
  const luma = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const p = i * 4;
    luma[i] = luminance(out[p], out[p + 1], out[p + 2]);
  }

  // 1. Edge linework
  const edges = computeEdgeMask(luma, alpha, width, height, params, radiusScale);
  const edgeStrength = clamp(params.edgeIntensity / 100, 0, 1);

  // 2. Directional engraving cross-hatching parameters (dramatic range: bold woodcut -> razor-fine copperplate)
  const hatchInt = clamp(params.crossHatchIntensity / 100, 0, 1);
  const densityN = clamp(params.crossHatchDensity / 100, 0, 1);
  const spacing = Math.max(2.1, (14.5 - densityN * 11.4) * radiusScale);
  const rad1 = (params.crossHatchAngle * Math.PI) / 180;
  const cos1 = Math.cos(rad1), sin1 = Math.sin(rad1);
  const rad2 = rad1 + Math.PI / 2;
  const cos2 = Math.cos(rad2), sin2 = Math.sin(rad2);
  const rad3 = rad1 + Math.PI / 4;
  const cos3 = Math.cos(rad3), sin3 = Math.sin(rad3);
  const twoPiOverS = (Math.PI * 2) / spacing;
  const twoPiOverS2 = (Math.PI * 2) / (spacing * 1.04);
  const twoPiOverS3 = (Math.PI * 2) / (spacing * 1.24);

  // 3. Texture parameters
  const texInt = clamp(params.textureIntensity / 100, 0, 1);
  const grainInt = clamp(params.paperGrain / 100, 0, 1);
  const rng = createRng(params.seed + 777);
  const speckleThreshold = 0.994 - texInt * 0.015;
  const usePrintDots = params.textureStyle === 'vintage-print' || params.textureStyle === 'combined';
  const usePencil = params.textureStyle === 'colored-pencil' || params.textureStyle === 'combined';
  const usePaperTex = params.textureStyle === 'paper-grain' || params.textureStyle === 'combined';
  const useCrayon = params.textureStyle === 'crayon';
  const useCharcoal = params.textureStyle === 'charcoal';
  const useBwHalftone = params.textureStyle === 'bw-halftone';
  const useWatercolor = params.textureStyle === 'watercolor';
  const useMarkerScribble = params.textureStyle === 'marker-scribble';
  const useBwCutout = params.textureStyle === 'bw-cutout';

  // Precompute blurred luminance map once when watercolor wet-edge pigment pooling is active
  const wcSmoothLuma = useWatercolor
    ? gaussianBlurFloat(luma, width, height, Math.max(2.6, 5.2 * radiusScale))
    : null;

  const dotPeriod = Math.max(3.8, (params.textureStyle === 'vintage-print' ? 7.6 : 6.4) * radiusScale);
  const newsPeriod = Math.max(4.0, 6.2 * radiusScale);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      const a = alpha[idx];
      if (a === 0) continue;

      const p = idx * 4;
      let r = out[p];
      let g = out[p + 1];
      let b = out[p + 2];
      const l = luma[idx];

      // Subtle print tooth / halftone / pencil / crayon / charcoal / watercolor / marker / bw-cutout
      if (texInt > 0.01 || useBwCutout) {
        if (useBwCutout) {
          // Clean high-contrast grayscale editorial portrait cutout (no messy noise)
          const gn = clamp(l / 255, 0, 1);
          // Punchy S-curve for rich dark jacket/hair and clean bright shirt/skin highlights
          const s = gn < 0.5 ? 2 * gn * gn : 1 - Math.pow(-2 * gn + 2, 2) / 2;
          const v = clamp255((s * 0.72 + gn * 0.28) * 255);
          r = v;
          g = v;
          b = clamp255(v - 2);
        }

        if (useWatercolor && wcSmoothLuma) {
          // Translucent wet-edge watercolor wash: blotchy pigment blooms + dark capillary edge pooling
          const bloom = fbm2D(x * 0.025, y * 0.025, params.seed + 193, 3);
          const cotton = fbm2D(x * 0.14, y * 0.14, params.seed + 227, 2);
          const wetEdge = clamp(Math.abs(l - wcSmoothLuma[idx]) / 36, 0, 1);
          const washLift = (0.38 + bloom * 0.34) * texInt;
          // Blend toward warm cold-press cotton paper in highlights for translucent wash feel
          r = r + (248 - r) * washLift * (0.28 + (l / 255) * 0.42);
          g = g + (244 - g) * washLift * (0.28 + (l / 255) * 0.42);
          b = b + (236 - b) * washLift * (0.28 + (l / 255) * 0.42);
          // Slight pigment darkening right along wet boundaries
          const pool = 1 - wetEdge * 0.42 * texInt;
          const tooth = (cotton - 0.5) * 28 * texInt;
          r = clamp255(r * pool + tooth);
          g = clamp255(g * pool + tooth * 0.96);
          b = clamp255(b * pool + tooth * 0.9);
        }

        if (useMarkerScribble) {
          // Stark crushed black & white zine marker scribble with dry-marker gaps
          const streak1 = fbm2D((x * 0.78 + y * 0.62) * 0.032, (-x * 0.62 + y * 0.78) * 0.22, params.seed + 613, 2);
          const streak2 = fbm2D((x * 0.42 - y * 0.91) * 0.04, (x * 0.91 + y * 0.42) * 0.28, params.seed + 709, 2);
          const darkness = 1 - l / 255;
          const dryGap = smoothstep(0.38, 0.7, streak1 * 0.55 + streak2 * 0.45);
          const inkTone = darkness > 0.62 ? 1 : darkness > 0.32 ? dryGap : 0;
          const paperV = 247;
          const val = inkTone > 0.5 ? 16 : paperV;
          const mix = clamp(texInt * 0.96, 0, 1);
          r = r + (val - r) * mix;
          g = g + (val - g) * mix;
          b = b + ((inkTone > 0.5 ? 14 : 242) - b) * mix;
        }

        if (usePaperTex) {
          const weave = fbm2D(x * 0.09, y * 0.09, params.seed + 17, 2);
          const fiber = valueNoise2DHelper(x, y, params.seed + 31);
          const mod = ((weave * 0.65 + fiber * 0.35) - 0.5) * 44 * texInt;
          r += mod;
          g += mod * 0.97;
          b += mod * 0.9;
        }

        if (useBwHalftone) {
          // Sharp vintage B&W newspaper magazine cutout halftone screen (collage style)
          const gray = clamp(l / 255, 0, 1);
          const ux = (x * 0.707 - y * 0.707) / newsPeriod;
          const uy = (x * 0.707 + y * 0.707) / newsPeriod;
          const fx = (ux - Math.floor(ux)) - 0.5;
          const fy = (uy - Math.floor(uy)) - 0.5;
          const d = Math.hypot(fx, fy);
          const darkness = Math.pow(clamp(1 - gray, 0, 1), 0.78);
          const dotR = darkness * 0.64;
          const dot = d < dotR ? 1 - smoothstep(dotR - 0.08, dotR + 0.03, d) : 0;
          const paperVal = 245 - (hash2D(x, y, params.seed + 331) - 0.5) * 14;
          const inkVal = 18;
          const tone = paperVal + (inkVal - paperVal) * dot;
          const mix = clamp(texInt * 0.98, 0, 1);
          r = r + (tone - r) * mix;
          g = g + (tone - g) * mix;
          b = b + ((tone - 1) - b) * mix;
        }

        if (useCrayon) {
          // Aggressive broken pastel wax-crayon chalk tooth showing raw white paper dramatically
          const coarse = fbm2D(x * 0.13, y * 0.13, params.seed + 401, 3);
          const diag = fbm2D((x * 0.75 + y * 0.66) * 0.03, (-x * 0.66 + y * 0.75) * 0.28, params.seed + 463, 2);
          const grit = hash2D(x >> 1, y >> 1, params.seed + 487);
          const tooth = coarse * 0.45 + diag * 0.35 + grit * 0.2;
          const pit = smoothstep(0.42, 0.72, tooth);
          // Lift pits sharply to pure cotton white paper so fills clearly look hand-crayoned
          const lift = (1 - pit) * clamp(texInt * 0.92, 0, 0.95);
          r = r + (252 - r) * lift;
          g = g + (248 - g) * lift;
          b = b + (244 - b) * lift;
        }

        if (useCharcoal) {
          // Heavy grainy dry-brush charcoal grit (kraft sketch style)
          const stroke = fbm2D((x * 0.6 + y * 0.8) * 0.038, (-x * 0.8 + y * 0.6) * 0.22, params.seed + 557, 2);
          const grit = hash2D(x, y, params.seed + 601);
          const darkness = 1 - l / 255;
          const charcoalMask = smoothstep(0.24, 0.72, stroke * 0.5 + grit * 0.28 + darkness * 0.7);
          const mix = charcoalMask * texInt * 0.95;
          const paperV = 230 + (grit - 0.5) * 20;
          const baseV = l > 170 ? paperV : l * 0.62;
          const target = baseV + (16 - baseV) * mix;
          r = r + (target - r) * clamp(texInt * 0.96, 0, 1);
          g = g + (target - g) * clamp(texInt * 0.96, 0, 1);
          b = b + (target - b) * clamp(texInt * 0.96, 0, 1);
        }

        if (usePrintDots) {
          // Punchy rotated vintage Ben-Day / risograph halftone screen in midtones & shadows
          const ux = (x * 0.866 - y * 0.5) / dotPeriod;
          const uy = (x * 0.5 + y * 0.866) / dotPeriod;
          const fx = (ux - Math.floor(ux)) - 0.5;
          const fy = (uy - Math.floor(uy)) - 0.5;
          const d = Math.hypot(fx, fy);
          const darkness = Math.pow(clamp(1 - l / 255, 0, 1), 0.85);
          const dotRadius = clamp(darkness * 0.58, 0, 0.54);
          const dotStrength = params.textureStyle === 'vintage-print' ? 0.68 : 0.42;
          if (d < dotRadius && darkness > 0.1) {
            const dotAmt = (1 - smoothstep(dotRadius - 0.08, dotRadius + 0.04, d)) * texInt * dotStrength;
            r = r + (inkRgb.r - r) * dotAmt;
            g = g + (inkRgb.g - g) * dotAmt;
            b = b + (inkRgb.b - b) * dotAmt;
          }

          // Controlled distressed ink dropouts for authentic letterpress/screenprint tooth
          if (hash2D(x, y, params.seed + 211) > speckleThreshold && l < 185) {
            r += (246 - r) * 0.55 * texInt;
            g += (238 - g) * 0.55 * texInt;
            b += (222 - b) * 0.55 * texInt;
          }
        }

        if (usePencil) {
          // Diagonal directional colored-pencil tooth streaks with vivid paper grain
          const pxCoord = x * 0.8 + y * 0.6;
          const pyCoord = -x * 0.6 + y * 0.8;
          const streak = fbm2D(pxCoord * 0.025, pyCoord * 0.3, params.seed + 307, 2);
          const tooth = (streak - 0.5) * 62 * texInt;
          r += tooth;
          g += tooth * 0.96;
          b += tooth * 0.91;
        }
      }

      // Directional engraved cross-hatching driven by luminance bands (bold woodcut to fine copperplate)
      if (hatchInt > 0.01) {
        const wobble = (fbm2D(x * 0.035, y * 0.035, params.seed + 41, 2) - 0.5) * (0.9 + (1 - densityN) * 0.9);
        const lineThresh = 0.62 - densityN * 0.18;
        let hatch = 0;

        // Pass 1: primary engraved burin lines in midtones (luma < 200)
        if (l < 202) {
          const u1 = x * cos1 + y * sin1 + wobble;
          const wave1 = Math.sin(u1 * twoPiOverS);
          const line1 = smoothstep(lineThresh, lineThresh + 0.24, wave1);
          const fade1 = 1 - smoothstep(110, 202, l);
          hatch = Math.max(hatch, line1 * fade1 * 0.92);
        }

        // Pass 2: perpendicular cross lines in deeper shadows (luma < 138)
        if (l < 138) {
          const u2 = x * cos2 + y * sin2 - wobble * 0.8;
          const wave2 = Math.sin(u2 * twoPiOverS2);
          const line2 = smoothstep(lineThresh + 0.04, lineThresh + 0.26, wave2);
          const fade2 = 1 - smoothstep(62, 138, l);
          hatch = Math.max(hatch, line2 * fade2 * 0.95);
        }

        // Pass 3: dense diagonal third pass in darkest crevices (luma < 78)
        if (l < 78) {
          const u3 = x * cos3 + y * sin3 + wobble * 0.6;
          const wave3 = Math.sin(u3 * twoPiOverS3);
          const line3 = smoothstep(lineThresh - 0.04, lineThresh + 0.22, wave3);
          const fade3 = 1 - smoothstep(20, 78, l);
          hatch = Math.max(hatch, line3 * fade3);
        }

        if (hatch > 0.01) {
          const amt = hatch * hatchInt * 0.92;
          r = r + (inkRgb.r - r) * amt;
          g = g + (inkRgb.g - g) * amt;
          b = b + (inkRgb.b - b) * amt;
        }
      }

      // Edge ink overlay (Layer 1 internal contour lines)
      if (edgeStrength > 0.01 && edges[idx] > 0.02) {
        const inkMix = clamp(edges[idx] * edgeStrength * 0.92, 0, 1);
        r = r + (inkRgb.r - r) * inkMix;
        g = g + (inkRgb.g - g) * inkMix;
        b = b + (inkRgb.b - b) * inkMix;
      }

      // Fine deterministic paper grain across artwork
      if (grainInt > 0.01) {
        const fine = (hash2D(x, y, params.seed + 503) - 0.5) * 38 * grainInt;
        const micro = (rng() - 0.5) * 14 * grainInt;
        const gVal = fine + micro;
        r += gVal;
        g += gVal * 0.98;
        b += gVal * 0.94;
      }

      out[p] = clamp255(r);
      out[p + 1] = clamp255(g);
      out[p + 2] = clamp255(b);
      out[p + 3] = a;
    }
  }

  return out;
}

function valueNoise2DHelper(x: number, y: number, seed: number): number {
  return hash2D(x >> 1, y >> 1, seed) * 0.6 + hash2D(x, y, seed + 13) * 0.4;
}
