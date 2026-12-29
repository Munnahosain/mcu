import { compositeDieCutSticker } from './borderEngine';
import { runIllustrationColorStage, runIllustrationTextureStage } from './illustration';
import { buildForegroundAlpha } from './masking';
import { PipelineInput, PipelineOutput } from './types';

interface StageCache {
  itemKey: string;
  stage1Key: string;
  alpha: Uint8Array | null;
  subjectCoverage: number;
  stage2Key: string;
  stage2Pixels: Uint8ClampedArray | null;
  stage3Key: string;
  stage3Pixels: Uint8ClampedArray | null;
}

const cache: StageCache = {
  itemKey: '',
  stage1Key: '',
  alpha: null,
  subjectCoverage: 0,
  stage2Key: '',
  stage2Pixels: null,
  stage3Key: '',
  stage3Pixels: null,
};

function quickHashBytes(buf: Uint8Array | Uint8ClampedArray | null): number {
  if (!buf || buf.length === 0) return 0;
  let h = 2166136261 >>> 0;
  const step = Math.max(1, Math.floor(buf.length / 2048));
  for (let i = 0; i < buf.length; i += step) {
    h ^= buf[i];
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= buf.length;
  return h >>> 0;
}

/**
 * Runs the 4-stage deterministic sticker pipeline with per-stage caching.
 * Tweaking border/shadow skips Stages 1–3; tweaking textures/hatching skips Stages 1–2.
 */
export function runStickerPipeline(
  input: PipelineInput,
  itemKey = 'default',
  useCache = true
): PipelineOutput {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const { srcPixels, width, height, manualMask, maskSettings, params, radiusScale, showMaskOnly } =
    input;

  const srcHash = quickHashBytes(srcPixels);
  const manualHash = quickHashBytes(manualMask);
  const fullItemKey = `${itemKey}:${width}x${height}:${radiusScale.toFixed(3)}:${srcHash}`;

  const stage1Key = `${fullItemKey}:${JSON.stringify(maskSettings)}:${manualHash}`;
  const stage2Key = `${stage1Key}:${params.illustrationStrength}:${params.colorReduction}:${params.posterizeLevels}:${params.colorSaturation}:${params.contrast}:${params.paletteMode}:${params.paletteStrength}:${params.customPalette.join(',')}`;
  const stage3Key = `${stage2Key}:${params.edgeMode}:${params.edgeIntensity}:${params.edgeThreshold}:${params.edgeRoughness}:${params.crossHatchIntensity}:${params.crossHatchDensity}:${params.crossHatchAngle}:${params.textureStyle}:${params.textureIntensity}:${params.paperGrain}:${params.outlineColor}:${params.seed}`;

  if (useCache && cache.itemKey !== fullItemKey) {
    cache.itemKey = fullItemKey;
    cache.stage1Key = '';
    cache.stage2Key = '';
    cache.stage3Key = '';
  }

  // Stage 1: Alpha Mask & Background Removal
  let alpha: Uint8Array;
  let subjectCoverage = 0;
  if (useCache && cache.stage1Key === stage1Key && cache.alpha) {
    alpha = cache.alpha;
    subjectCoverage = cache.subjectCoverage;
  } else {
    alpha = buildForegroundAlpha(srcPixels, width, height, maskSettings, manualMask, radiusScale);
    let fgCount = 0;
    for (let i = 0; i < alpha.length; i++) {
      if (alpha[i] >= 128) fgCount++;
    }
    subjectCoverage = alpha.length > 0 ? Math.round((fgCount / alpha.length) * 1000) / 10 : 0;
    if (useCache) {
      cache.stage1Key = stage1Key;
      cache.alpha = alpha;
      cache.subjectCoverage = subjectCoverage;
      cache.stage2Key = '';
      cache.stage3Key = '';
    }
  }

  // Optional raw mask inspection output
  if (showMaskOnly) {
    const maskOut = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < alpha.length; i++) {
      const v = alpha[i];
      const p = i * 4;
      maskOut[p] = v;
      maskOut[p + 1] = Math.round(v * 0.97);
      maskOut[p + 2] = Math.round(v * 0.9);
      maskOut[p + 3] = 255;
    }
    const elapsedMs = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) * 10) / 10;
    return {
      pixels: maskOut,
      width,
      height,
      padX: 0,
      padY: 0,
      elapsedMs,
      subjectCoverage,
    };
  }

  // Bypass all stylization when every effect is off (e.g. "None" preset) so user gets exact original image
  const isPureOriginal =
    params.illustrationStrength === 0 &&
    params.paletteMode === 'original' &&
    params.colorSaturation === 50 &&
    params.contrast === 50 &&
    params.edgeIntensity === 0 &&
    params.crossHatchIntensity === 0 &&
    params.textureIntensity === 0 &&
    params.paperGrain === 0 &&
    !params.outlineEnabled &&
    !params.borderEnabled &&
    !params.shadowEnabled;

  if (isPureOriginal) {
    const rawOut = new Uint8ClampedArray(srcPixels.length);
    for (let i = 0; i < alpha.length; i++) {
      const p = i * 4;
      rawOut[p] = srcPixels[p];
      rawOut[p + 1] = srcPixels[p + 1];
      rawOut[p + 2] = srcPixels[p + 2];
      rawOut[p + 3] = alpha[i];
    }
    const elapsedMs =
      Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) * 10) / 10;
    return {
      pixels: rawOut,
      width,
      height,
      padX: 0,
      padY: 0,
      elapsedMs,
      subjectCoverage,
    };
  }

  // Stage 2: Color Grading, Quantization & Posterization
  let stage2Pixels: Uint8ClampedArray;
  if (useCache && cache.stage2Key === stage2Key && cache.stage2Pixels) {
    stage2Pixels = cache.stage2Pixels;
  } else {
    stage2Pixels = runIllustrationColorStage(srcPixels, alpha, width, height, params, radiusScale);
    if (useCache) {
      cache.stage2Key = stage2Key;
      cache.stage2Pixels = stage2Pixels;
      cache.stage3Key = '';
    }
  }

  // Stage 3: Edges, Cross-Hatching, Vintage Textures & Paper Grain
  let stage3Pixels: Uint8ClampedArray;
  if (useCache && cache.stage3Key === stage3Key && cache.stage3Pixels) {
    stage3Pixels = cache.stage3Pixels;
  } else {
    stage3Pixels = runIllustrationTextureStage(stage2Pixels, alpha, width, height, params, radiusScale);
    if (useCache) {
      cache.stage3Key = stage3Key;
      cache.stage3Pixels = stage3Pixels;
    }
  }

  // Stage 4: Exact 2D EDT Multi-Layer Die-Cut Border & Drop Shadow
  const composited = compositeDieCutSticker(stage3Pixels, alpha, width, height, params, radiusScale);
  const elapsedMs =
    Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) * 10) / 10;

  return {
    pixels: composited.pixels,
    width: composited.width,
    height: composited.height,
    padX: composited.padX,
    padY: composited.padY,
    elapsedMs,
    subjectCoverage,
  };
}

export function clearPipelineCache(): void {
  cache.itemKey = '';
  cache.stage1Key = '';
  cache.alpha = null;
  cache.stage2Key = '';
  cache.stage2Pixels = null;
  cache.stage3Key = '';
  cache.stage3Pixels = null;
}
