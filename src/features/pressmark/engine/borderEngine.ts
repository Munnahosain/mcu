import { clamp, clamp255, computeEDT, fastBlurFloat, fbm2D, hash2D, hexToRgb, smoothstep } from './math';
import { StickerParams } from './types';

export interface BorderCompositeResult {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  padX: number;
  padY: number;
}

/**
 * Computes safe canvas padding around the subject bounds so Layer 2 outline,
 * Layer 3 thick die-cut border, and Layer 4 blurred drop shadow never clip.
 */
export function computeStickerPadding(params: StickerParams, radiusScale: number): {
  outlinePx: number;
  borderPx: number;
  shadowSigma: number;
  offsetX: number;
  offsetY: number;
  padX: number;
  padY: number;
} {
  const outlinePx = params.outlineEnabled ? (params.outlineThickness / 100) * 14 * radiusScale : 0;
  const borderPx = params.borderEnabled ? (params.borderThickness / 100) * 44 * radiusScale : 0;
  const shadowSigma = params.shadowEnabled ? (params.shadowBlur / 100) * 20 * radiusScale : 0;
  const offsetX = params.shadowEnabled ? params.shadowOffsetX * radiusScale : 0;
  const offsetY = params.shadowEnabled ? params.shadowOffsetY * radiusScale : 0;
  const roughPad = (params.edgeRoughness / 100) * 3.5 * radiusScale;
  const stylePad =
    params.borderEnabled && (params.borderStyle === 'torn-paper' || params.borderStyle === 'kraft-cut')
      ? 16 * radiusScale
      : 0;

  const basePad = outlinePx + borderPx + shadowSigma * 2.4 + roughPad + stylePad + 6 * radiusScale;
  const padX = Math.max(4, Math.ceil(basePad + Math.abs(offsetX)));
  const padY = Math.max(4, Math.ceil(basePad + Math.abs(offsetY)));

  return { outlinePx, borderPx, shadowSigma, offsetX, offsetY, padX, padY };
}

/**
 * Stage 4: Multi-layer true silhouette die-cut border & shadow engine.
 * Uses Exact 2D Euclidean Distance Transform for silky, perfectly rounded corners at any width.
 *
 * Layer 4: Subtle external Gaussian drop shadow
 * Layer 3: Thick cream/white die-cut border (with subtle paper tooth if grain > 0)
 * Layer 2: Dark outer illustration outline
 * Layer 1: Processed foreground artwork
 */
export function compositeDieCutSticker(
  artPixels: Uint8ClampedArray,
  artAlpha: Uint8Array,
  srcW: number,
  srcH: number,
  params: StickerParams,
  radiusScale: number
): BorderCompositeResult {
  const { outlinePx, borderPx, shadowSigma, offsetX, offsetY, padX, padY } = computeStickerPadding(
    params,
    radiusScale
  );

  const outW = srcW + padX * 2;
  const outH = srcH + padY * 2;
  const outLen = outW * outH;

  // Build padded foreground binary mask and padded alpha
  const fgBinary = new Uint8Array(outLen);
  const paddedAlpha = new Float32Array(outLen);

  for (let y = 0; y < srcH; y++) {
    const srcRow = y * srcW;
    const dstRow = (y + padY) * outW + padX;
    for (let x = 0; x < srcW; x++) {
      const a = artAlpha[srcRow + x];
      paddedAlpha[dstRow + x] = a;
      if (a >= 110) {
        fgBinary[dstRow + x] = 1;
      }
    }
  }

  // Exact Euclidean Distance Transform from silhouette boundary outward
  const needEdt = outlinePx > 0.1 || borderPx > 0.1 || params.shadowEnabled;
  const distOut = needEdt ? computeEDT(fgBinary, outW, outH) : null;

  const totalBorderDist = outlinePx + borderPx;
  const aaWidth = Math.max(0.85, 0.95 * radiusScale);
  const roughAmt = (params.edgeRoughness / 100) * 2.2 * radiusScale;

  // Prepare Layer 4 shadow source mask from the outermost die-cut silhouette
  const isHardShadow = params.shadowEnabled && params.shadowBlur <= 6;
  let shadowField: Float32Array | null = null;
  if (params.shadowEnabled && params.shadowOpacity > 0 && distOut) {
    const rawShadow = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      if (totalBorderDist > 0.1) {
        const edge = 1 - smoothstep(totalBorderDist - aaWidth, totalBorderDist + aaWidth, distOut[i]);
        rawShadow[i] = Math.max(edge, paddedAlpha[i] / 255);
      } else {
        rawShadow[i] = paddedAlpha[i] / 255;
      }
    }
    shadowField =
      !isHardShadow && shadowSigma > 0.2
        ? fastBlurFloat(rawShadow, outW, outH, shadowSigma)
        : rawShadow;
  }

  const outlineRgb = hexToRgb(params.outlineColor || '#231F1B');
  const borderRgb = hexToRgb(params.borderColor || '#F5EFE0');
  const shadowRgb = hexToRgb(params.shadowColor || '#0E0D0B');
  const shadowMaxAlpha = clamp(params.shadowOpacity / 100, 0, 1);
  const shiftX = Math.round(offsetX);
  const shiftY = Math.round(offsetY);
  const grainInt = clamp(params.paperGrain / 100, 0, 1);
  const isTorn = params.borderStyle === 'torn-paper';
  const isKraft = params.borderStyle === 'kraft-cut';
  const tearScale = Math.max(0.45, radiusScale);
  const centerX = outW * 0.5;
  const centerY = outH * 0.5;

  const out = new Uint8ClampedArray(outLen * 4);

  // Porter-Duff source-over premultiplied compositing
  for (let y = 0; y < outH; y++) {
    const row = y * outW;
    for (let x = 0; x < outW; x++) {
      const idx = row + x;

      // Accumulate in straight-to-premultiplied float
      let accR = 0;
      let accG = 0;
      let accB = 0;
      let accA = 0;

      // Layer 4: Drop Shadow (shifted by offsetX, offsetY)
      if (shadowField) {
        const sy = y - shiftY;
        const sx = x - shiftX;
        if (sx >= 0 && sx < outW && sy >= 0 && sy < outH) {
          const rawS = shadowField[sy * outW + sx];
          const sA = (isHardShadow ? (rawS > 0.4 ? 1 : 0) : rawS) * shadowMaxAlpha;
          if (sA > 0.001) {
            accR = shadowRgb.r * sA;
            accG = shadowRgb.g * sA;
            accB = shadowRgb.b * sA;
            accA = sA;
          }
        }
      }

      // Compute contour displacement depending on borderStyle
      let dWobble = 0;
      let tornEdgeFactor = 0;
      if (distOut && roughAmt > 0.05 && distOut[idx] <= totalBorderDist + roughAmt + aaWidth + 2) {
        dWobble = (fbm2D(x * 0.055, y * 0.055, params.seed + 88, 2) - 0.5) * 2 * roughAmt;
      }

      let dBorder = distOut ? distOut[idx] + dWobble : 0;
      if (borderPx > 0.1 && distOut && distOut[idx] <= totalBorderDist + 14 * tearScale) {
        if (isTorn) {
          // Multi-octave jagged deckled tear with sharp ridged notches
          const coarse = fbm2D(x * (0.032 / tearScale), y * (0.032 / tearScale), params.seed + 131, 3);
          const mid = fbm2D(x * (0.11 / tearScale), y * (0.11 / tearScale), params.seed + 257, 2);
          const ridged = 1 - Math.abs(mid * 2 - 1);
          const fine = fbm2D(x * (0.31 / tearScale), y * (0.31 / tearScale), params.seed + 419, 2);
          const tearAmp = (6.8 + (params.borderThickness / 100) * 6.5) * tearScale;
          const tearDisp =
            (coarse - 0.5) * tearAmp * 1.15 +
            (ridged - 0.52) * tearAmp * 0.95 +
            (fine - 0.5) * tearAmp * 0.55;
          dBorder = distOut[idx] + tearDisp;
          // Subtle paper-fiber rim near tear edge
          const edgeDist = Math.abs(totalBorderDist - dBorder);
          if (edgeDist < 2.6 * tearScale) {
            tornEdgeFactor = 1 - edgeDist / (2.6 * tearScale);
          }
        } else if (isKraft) {
          // Angular scissor-cut faceted perimeter (quantized directional cut planes)
          const ang = Math.atan2(y - centerY, x - centerX);
          const facets = 14;
          const q = (ang + Math.PI) / ((Math.PI * 2) / facets);
          const fIdx = Math.floor(q);
          const fFrac = q - fIdx;
          const h0 = hash2D(fIdx, 19, params.seed + 711) - 0.5;
          const h1 = hash2D((fIdx + 1) % facets, 19, params.seed + 711) - 0.5;
          // Straight linear chord between sharp scissor corners instead of curved wave
          const facetWave = h0 + (h1 - h0) * fFrac;
          const triNotch = (Math.abs(fFrac - 0.5) * 2 - 0.5) * 0.85;
          const cutAmp = (9.5 + (params.borderThickness / 100) * 5.0) * tearScale;
          const cutShift = (facetWave * 0.9 + triNotch * 0.55) * cutAmp;
          dBorder = distOut[idx] + cutShift;
        }
      }

      // Layer 3: Die-Cut Border (Smooth Vinyl / Jagged Torn-Paper / Angular Kraft-Cut)
      if (borderPx > 0.1 && distOut) {
        const edgeAA = isTorn ? Math.max(0.55, 0.72 * radiusScale) : isKraft ? Math.max(0.45, 0.6 * radiusScale) : aaWidth;
        const borderA = 1 - smoothstep(totalBorderDist - edgeAA, totalBorderDist + edgeAA, dBorder);
        if (borderA > 0.001) {
          let br = borderRgb.r;
          let bg = borderRgb.g;
          let bb = borderRgb.b;

          if (isKraft) {
            // Warm fibrous kraft paper grain streaks inside tan scissor-cut border
            const fiber = fbm2D((x * 0.9 + y * 0.25) * 0.06, (-x * 0.25 + y * 0.9) * 0.24, params.seed + 823, 2);
            const speck = hash2D(x, y, params.seed + 947);
            const mod = (fiber - 0.5) * 26 + (speck > 0.986 ? -36 : (speck - 0.5) * 16);
            br = clamp255(br + mod);
            bg = clamp255(bg + mod * 0.9);
            bb = clamp255(bb + mod * 0.75);
          } else if (isTorn) {
            // Crisp white cotton paper tooth + slight warm exposed fiber tint right on the rip line
            const tooth = (hash2D(x, y, params.seed + 911) - 0.5) * 14;
            const ripTint = tornEdgeFactor * 18;
            br = clamp255(br + tooth - ripTint * 0.35);
            bg = clamp255(bg + tooth - ripTint * 0.6);
            bb = clamp255(bb + tooth - ripTint * 0.95);
          } else if (grainInt > 0.02) {
            const gVal = (hash2D(x, y, params.seed + 911) - 0.5) * 16 * grainInt;
            br = clamp255(br + gVal);
            bg = clamp255(bg + gVal * 0.96);
            bb = clamp255(bb + gVal * 0.9);
          }

          const inv = 1 - borderA;
          accR = br * borderA + accR * inv;
          accG = bg * borderA + accG * inv;
          accB = bb * borderA + accB * inv;
          accA = borderA + accA * inv;
        }
      }

      // Layer 2: Dark Outer Illustration Outline (supports Solid, Pen Path, Double, Dashed)
      if (outlinePx > 0.1 && distOut) {
        const style = params.outlineStyle || 'solid';
        let outA = 0;

        if (style === 'dashed') {
          const d = distOut[idx] + dWobble * 0.5;
          const band = 1 - smoothstep(outlinePx - aaWidth, outlinePx + aaWidth, d);
          if (band > 0.01) {
            const innerBand = smoothstep(Math.max(0, outlinePx * 0.25) - aaWidth, Math.max(0.5, outlinePx * 0.25) + aaWidth, d);
            // Approximate arc-length dash pattern along radial contour using deterministic low-frequency angle/position wave
            const dashPeriod = Math.max(10, outlinePx * 2.6 + 8 * radiusScale);
            const proj = (x * 0.72 + y * 0.69) + fbm2D(x * 0.02, y * 0.02, params.seed + 19, 2) * dashPeriod * 0.65;
            const wave = Math.sin((proj / dashPeriod) * Math.PI * 2);
            const dashMask = smoothstep(-0.18, 0.22, wave);
            outA = Math.max(band * (1 - innerBand) * 0.2, band * dashMask);
          }
        } else if (style === 'double') {
          const d = distOut[idx] + dWobble * 0.55;
          const r1 = outlinePx * 0.42;
          const gapEnd = outlinePx * 0.78;
          const r2 = outlinePx * 1.12;
          const innerStroke = 1 - smoothstep(r1 - aaWidth, r1 + aaWidth, d);
          const outerRing =
            smoothstep(gapEnd - aaWidth, gapEnd + aaWidth, d) *
            (1 - smoothstep(r2 - aaWidth, r2 + aaWidth, d));
          outA = Math.max(innerStroke, outerRing);
        } else if (style === 'pen-path') {
          // Hand-plotted pen-tool path feel: crisp thin primary contour + subtle offset second draft line + delicate node ticks
          const dRaw = distOut[idx];
          const pathWobble =
            (fbm2D(x * 0.045, y * 0.045, params.seed + 313, 2) - 0.5) * 2.6 * radiusScale;
          const d1 = dRaw + pathWobble * 0.55;
          const lineW = Math.max(1.25 * radiusScale, outlinePx * 0.48);
          const primaryStroke =
            1 - smoothstep(lineW - aaWidth * 0.8, lineW + aaWidth * 0.8, d1);

          // Crisp thin secondary pen-trace pass slightly offset outward with natural broken cadence
          const penOff = Math.max(2.6 * radiusScale, outlinePx * 0.92);
          const d2 = dRaw + (fbm2D(x * 0.032 + 4.1, y * 0.032 + 1.7, params.seed + 617, 2) - 0.5) * 3.8 * radiusScale;
          const strokeHalf = Math.max(0.85 * radiusScale, outlinePx * 0.16);
          const secondaryBand =
            smoothstep(penOff - strokeHalf - aaWidth * 0.6, penOff - strokeHalf + aaWidth * 0.6, d2) *
            (1 - smoothstep(penOff + strokeHalf - aaWidth * 0.6, penOff + strokeHalf + aaWidth * 0.6, d2));
          const cadence = smoothstep(0.18, 0.55, fbm2D(x * 0.055, y * 0.055, params.seed + 907, 2));
          outA = Math.max(primaryStroke, secondaryBand * cadence * 0.82);
        } else {
          const d = distOut[idx] + dWobble * 0.7;
          outA = 1 - smoothstep(outlinePx - aaWidth, outlinePx + aaWidth, d);
        }

        if (outA > 0.001) {
          const inv = 1 - outA;
          accR = outlineRgb.r * outA + accR * inv;
          accG = outlineRgb.g * outA + accG * inv;
          accB = outlineRgb.b * outA + accB * inv;
          accA = outA + accA * inv;
        }
      }

      // Layer 1: Original / Processed Artwork
      const ax = x - padX;
      const ay = y - padY;
      if (ax >= 0 && ax < srcW && ay >= 0 && ay < srcH) {
        const sp = (ay * srcW + ax) * 4;
        const artA = artAlpha[ay * srcW + ax] / 255;
        if (artA > 0.001) {
          const inv = 1 - artA;
          accR = artPixels[sp] * artA + accR * inv;
          accG = artPixels[sp + 1] * artA + accG * inv;
          accB = artPixels[sp + 2] * artA + accB * inv;
          accA = artA + accA * inv;
        }
      }

      const dp = idx * 4;
      if (accA > 0.001) {
        out[dp] = clamp255(Math.round(accR / accA));
        out[dp + 1] = clamp255(Math.round(accG / accA));
        out[dp + 2] = clamp255(Math.round(accB / accA));
        out[dp + 3] = clamp255(Math.round(accA * 255));
      }
    }
  }

  return { pixels: out, width: outW, height: outH, padX, padY };
}
