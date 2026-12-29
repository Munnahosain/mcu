import { createRng } from './math';
import { freshSeed } from './shapes';
import { PatternOverlay, SheetSettings, SplitStyle, TextLayer } from './types';

export interface EditorialSwatchPair {
  id: string;
  label: string;
  primary: string;
  secondary: string;
  tertiary: string;
  patternColor: string;
  mode: 'color' | 'split';
  splitStyle: SplitStyle;
  splitAngle: number;
  splitPosition: number;
}

export const EDITORIAL_SWATCH_PAIRS: EditorialSwatchPair[] = [
  {
    id: 'teal-terracotta',
    label: 'Teal / Clay',
    primary: '#588078',
    secondary: '#C96850',
    tertiary: '#F2E8D5',
    patternColor: '#FFFFFF',
    mode: 'split',
    splitStyle: 'diagonal',
    splitAngle: -20,
    splitPosition: 60,
  },
  {
    id: 'orange-navy',
    label: 'Amber / Navy',
    primary: '#DF7D38',
    secondary: '#1E2C47',
    tertiary: '#F5EFE0',
    patternColor: '#3A2312',
    mode: 'split',
    splitStyle: 'corner',
    splitAngle: 28,
    splitPosition: 68,
  },
  {
    id: 'forest-collage',
    label: 'Forest',
    primary: '#3E5236',
    secondary: '#2A3825',
    tertiary: '#C9B485',
    patternColor: '#E8DEC8',
    mode: 'color',
    splitStyle: 'torn',
    splitAngle: -16,
    splitPosition: 56,
  },
  {
    id: 'charcoal',
    label: 'Charcoal',
    primary: '#181715',
    secondary: '#2F2C27',
    tertiary: '#D97B4A',
    patternColor: '#E8DEC8',
    mode: 'color',
    splitStyle: 'stripes',
    splitAngle: 24,
    splitPosition: 54,
  },
];

const CURATED_HARMONIES: Array<{
  primary: string;
  secondary: string;
  tertiary: string;
  pattern: string;
}> = [
  { primary: '#2D4F4A', secondary: '#E07A5F', tertiary: '#F2CC8F', pattern: '#F4F1DE' },
  { primary: '#1D3557', secondary: '#E63946', tertiary: '#A8DADC', pattern: '#F1FAEE' },
  { primary: '#3D405B', secondary: '#F2CC8F', tertiary: '#81B29A', pattern: '#F4F1DE' },
  { primary: '#4A5759', secondary: '#D58936', tertiary: '#EDAFB8', pattern: '#F7E1D7' },
  { primary: '#283618', secondary: '#DDA15E', tertiary: '#BC6C25', pattern: '#FEFAE0' },
  { primary: '#6D2E46', secondary: '#E8B4BC', tertiary: '#A26769', pattern: '#FAF3DD' },
  { primary: '#0F4C5C', secondary: '#FB8B24', tertiary: '#E36414', pattern: '#FFFFFF' },
  { primary: '#233D4D', secondary: '#FE7F2D', tertiary: '#FCCA46', pattern: '#A1C181' },
  { primary: '#463F3A', secondary: '#E0AFA0', tertiary: '#8A817C', pattern: '#F4F3EE' },
  { primary: '#354F52', secondary: '#CAD2C5', tertiary: '#84A98C', pattern: '#2F3E46' },
  { primary: '#2B2D42', secondary: '#EF233C', tertiary: '#8D99AE', pattern: '#EDF2F4' },
  { primary: '#5F0F40', secondary: '#F7B267', tertiary: '#F4845F', pattern: '#FFF8F0' },
  { primary: '#1F363D', secondary: '#9EC1A3', tertiary: '#40798C', pattern: '#CFE0C3' },
  { primary: '#8F2D56', secondary: '#FBB13C', tertiary: '#218380', pattern: '#FFFFFF' },
];

const SPLIT_STYLES: SplitStyle[] = ['diagonal', 'torn', 'wave', 'corner', 'stripes', 'tri-block'];
const PATTERN_CHOICES: PatternOverlay[] = [
  'none',
  'polka',
  'grid-dots',
  'grid-lines',
  'stripes',
  'crosshatch',
  'confetti',
];

/**
 * Generates a fresh, unique, microstock-safe harmonic background configuration every time.
 */
export function generateUniqueBackgroundSettings(
  current: SheetSettings,
  keepColors = false
): Partial<SheetSettings> {
  const seed = freshSeed();
  const rng = createRng(seed);
  const palette = CURATED_HARMONIES[Math.floor(rng() * CURATED_HARMONIES.length)];
  const splitStyle = SPLIT_STYLES[Math.floor(rng() * SPLIT_STYLES.length)];
  const patternOverlay = PATTERN_CHOICES[Math.floor(rng() * PATTERN_CHOICES.length)];

  return {
    background: 'split',
    splitStyle,
    splitAngle: Math.round((rng() - 0.5) * 110),
    splitPosition: Math.round(28 + rng() * 44),
    splitSeed: seed,
    ...(keepColors
      ? {}
      : {
          bgColor: palette.primary,
          bgColorSecondary: palette.secondary,
          bgColorTertiary: palette.tertiary,
          patternColor: palette.pattern,
        }),
    patternOverlay,
    patternScale: Math.round(24 + rng() * 48),
    patternOpacity: Math.round(14 + rng() * 26),
    patternRotation: Math.round((rng() - 0.5) * 70),
    patternJitter: patternOverlay === 'confetti' ? Math.round(50 + rng() * 50) : Math.round(rng() * 35),
    patternSeed: freshSeed(),
    speckleEnabled: rng() > 0.15,
    speckleOpacity: Math.round(28 + rng() * 52),
    speckleCount: Math.round(90 + rng() * 240),
    speckleSize: Math.round(70 + rng() * 100),
    speckleSeed: freshSeed(),
  };
}

export interface SpeckleDot {
  x: number;
  y: number;
  r: number;
  a: number;
}

/**
 * Deterministic paint speckle & splatter scatter shared across live preview, PNG export, and SVG export.
 */
export function generateSpeckles(
  width: number,
  height: number,
  seed: number,
  count = 180,
  sizePct = 100
): SpeckleDot[] {
  const rng = createRng(seed + 4321);
  const minDim = Math.min(width, height);
  const sMult = Math.max(0.3, Math.min(3, sizePct / 100));
  const dots: SpeckleDot[] = [];
  for (let i = 0; i < count; i++) {
    const x = rng() * width;
    const y = rng() * height;
    const isBig = rng() > 0.88;
    const r =
      (isBig
        ? minDim * (0.0028 + rng() * 0.0046)
        : minDim * (0.001 + rng() * 0.002)) * sMult;
    const a = 0.25 + rng() * 0.65;
    dots.push({ x, y, r, a });
  }
  return dots;
}

export interface SplitLayerShape {
  points: Array<{ x: number; y: number }>;
  fill: string;
}

/**
 * Returns deterministic polygons for all 6 split background styles:
 * diagonal, torn, wave, corner, stripes, tri-block.
 */
export function getSplitLayerShapes(sheet: SheetSettings): SplitLayerShape[] {
  const { width, height } = sheet;
  const style: SplitStyle = sheet.splitStyle || 'diagonal';
  const angleDeg = sheet.splitAngle;
  const positionPct = sheet.splitPosition;
  const seed = sheet.splitSeed ?? 2026;
  const secondary = sheet.bgColorSecondary || '#C96850';
  const tertiary = sheet.bgColorTertiary || '#F2E8D5';

  const cx = (Math.max(10, Math.min(90, positionPct)) / 100) * width;
  const rad = (angleDeg * Math.PI) / 180;
  const tan = Math.tan(rad);
  const maxShift = width * 1.4;
  const shift = Math.max(-maxShift, Math.min(maxShift, tan * (height * 0.5)));
  const topX = cx + shift;
  const botX = cx - shift;

  if (style === 'torn') {
    const rng = createRng(seed + 19);
    const steps = 28;
    const amp = width * 0.022;
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const baseX = topX + (botX - topX) * t;
      const jag = (rng() - 0.5) * amp * 2 + Math.sin(t * 21 + seed) * (amp * 0.45);
      pts.push({ x: baseX + jag, y: t * height });
    }
    pts.push({ x: width + 4, y: height }, { x: width + 4, y: 0 });
    return [{ points: pts, fill: secondary }];
  }

  if (style === 'wave') {
    const rng = createRng(seed + 37);
    const steps = 36;
    const amp = width * (0.045 + rng() * 0.04);
    const freq = 1.6 + rng() * 2.2;
    const phase = rng() * Math.PI * 2;
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const baseX = topX + (botX - topX) * t;
      const wave = Math.sin(t * Math.PI * freq + phase) * amp;
      pts.push({ x: baseX + wave, y: t * height });
    }
    pts.push({ x: width + 4, y: height }, { x: width + 4, y: 0 });
    return [{ points: pts, fill: secondary }];
  }

  if (style === 'corner') {
    const cut = (Math.max(15, Math.min(85, positionPct)) / 100);
    return [
      {
        points: [
          { x: 0, y: 0 },
          { x: width * (0.28 + cut * 0.35), y: 0 },
          { x: 0, y: height * (0.35 + (angleDeg + 90) / 300) },
        ],
        fill: secondary,
      },
      {
        points: [
          { x: width, y: height },
          { x: width * (1 - cut * 0.55), y: height },
          { x: width, y: height * 0.32 },
        ],
        fill: tertiary,
      },
    ];
  }

  if (style === 'stripes') {
    const bandW = width * 0.14;
    return [
      {
        points: [
          { x: topX - bandW, y: 0 },
          { x: topX + bandW * 0.3, y: 0 },
          { x: botX + bandW * 0.3, y: height },
          { x: botX - bandW, y: height },
        ],
        fill: tertiary,
      },
      {
        points: [
          { x: topX + bandW * 0.3, y: 0 },
          { x: width + 4, y: 0 },
          { x: width + 4, y: height },
          { x: botX + bandW * 0.3, y: height },
        ],
        fill: secondary,
      },
    ];
  }

  if (style === 'tri-block') {
    const midY = height * (0.32 + ((seed % 35) / 100));
    return [
      {
        points: [
          { x: topX, y: 0 },
          { x: width + 4, y: 0 },
          { x: width + 4, y: midY },
          { x: cx, y: midY },
        ],
        fill: secondary,
      },
      {
        points: [
          { x: cx, y: midY },
          { x: width + 4, y: midY },
          { x: width + 4, y: height },
          { x: botX, y: height },
        ],
        fill: tertiary,
      },
    ];
  }

  // Default clean diagonal split
  return [
    {
      points: [
        { x: topX, y: 0 },
        { x: width + 4, y: 0 },
        { x: width + 4, y: height },
        { x: botX, y: height },
      ],
      fill: secondary,
    },
  ];
}

export function polygonPtsToSvg(pts: Array<{ x: number; y: number }>): string {
  return pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

export interface PatternInstance {
  kind: 'dot' | 'diamond' | 'rect' | 'line';
  x: number;
  y: number;
  r: number;
  rot: number;
  color?: string;
}

/**
 * Generates deterministic organic scatter elements for 'confetti' pattern overlay.
 */
export function generateConfettiPattern(
  width: number,
  height: number,
  scale: number,
  seed: number,
  jitterPct: number
): PatternInstance[] {
  const rng = createRng(seed + 881);
  const step = Math.max(24, Math.round((scale / 1000) * Math.max(width, height) * 1.8));
  const jitter = (jitterPct / 100) * step * 0.9;
  const out: PatternInstance[] = [];
  for (let y = step * 0.5; y < height + step * 0.5; y += step) {
    for (let x = step * 0.5; x < width + step * 0.5; x += step) {
      if (rng() < 0.22) continue;
      const pick = rng();
      const kind: PatternInstance['kind'] =
        pick < 0.4 ? 'dot' : pick < 0.7 ? 'diamond' : pick < 0.88 ? 'rect' : 'line';
      out.push({
        kind,
        x: x + (rng() - 0.5) * jitter * 2,
        y: y + (rng() - 0.5) * jitter * 2,
        r: step * (0.09 + rng() * 0.14),
        rot: Math.round(rng() * 180),
      });
    }
  }
  return out;
}

/**
 * Draws customizable pattern overlay (including rotation, jitter, seed!) and paint speckles on Canvas 2D.
 */
export function drawSheetOverlaysOnCanvas(
  ctx: CanvasRenderingContext2D,
  sheet: SheetSettings
): void {
  const { width, height } = sheet;
  const pSeed = sheet.patternSeed ?? 101;
  const pRot = sheet.patternRotation ?? 0;
  const pJitter = sheet.patternJitter ?? 0;
  const pColor = sheet.patternColor || '#FFFFFF';

  if (sheet.patternOverlay !== 'none' && sheet.patternOpacity > 0) {
    const step = Math.max(16, Math.round((sheet.patternScale / 1000) * Math.max(width, height)));
    ctx.save();
    ctx.globalAlpha = Math.max(0.03, Math.min(0.9, sheet.patternOpacity / 100));

    if (sheet.patternOverlay === 'confetti') {
      const items = generateConfettiPattern(width, height, sheet.patternScale, pSeed, Math.max(30, pJitter));
      ctx.fillStyle = pColor;
      ctx.strokeStyle = pColor;
      ctx.lineWidth = Math.max(2, step * 0.08);
      for (const it of items) {
        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.rotate(((it.rot + pRot) * Math.PI) / 180);
        if (it.kind === 'dot') {
          ctx.beginPath();
          ctx.arc(0, 0, it.r, 0, Math.PI * 2);
          ctx.fill();
        } else if (it.kind === 'diamond') {
          ctx.beginPath();
          ctx.moveTo(0, -it.r * 1.2);
          ctx.lineTo(it.r * 0.85, 0);
          ctx.lineTo(0, it.r * 1.2);
          ctx.lineTo(-it.r * 0.85, 0);
          ctx.closePath();
          ctx.fill();
        } else if (it.kind === 'rect') {
          ctx.fillRect(-it.r * 1.3, -it.r * 0.45, it.r * 2.6, it.r * 0.9);
        } else {
          ctx.beginPath();
          ctx.moveTo(-it.r * 1.4, 0);
          ctx.lineTo(it.r * 1.4, 0);
          ctx.stroke();
        }
        ctx.restore();
      }
    } else {
      // Rotate around canvas center so rotated patterns cover corners cleanly
      const pad = Math.hypot(width, height) * 0.6;
      const cx = width / 2;
      const cy = height / 2;
      ctx.translate(cx, cy);
      if (Math.abs(pRot) > 0.2) ctx.rotate((pRot * Math.PI) / 180);

      if (sheet.patternOverlay === 'polka' || sheet.patternOverlay === 'grid-dots') {
        const rng = createRng(pSeed + 51);
        const r =
          sheet.patternOverlay === 'polka'
            ? Math.max(2, step * 0.14)
            : Math.max(1.5, step * 0.08);
        ctx.fillStyle = pColor;
        const jAmp = (pJitter / 100) * step * 0.45;
        let rowIdx = 0;
        for (let y = -pad; y < pad; y += step) {
          const stagger = sheet.patternOverlay === 'polka' && rowIdx % 2 === 1 ? step * 0.5 : 0;
          for (let x = -pad + stagger; x < pad; x += step) {
            const jx = jAmp > 0 ? (rng() - 0.5) * jAmp * 2 : 0;
            const jy = jAmp > 0 ? (rng() - 0.5) * jAmp * 2 : 0;
            ctx.beginPath();
            ctx.arc(x + jx, y + jy, r, 0, Math.PI * 2);
            ctx.fill();
          }
          rowIdx++;
        }
      } else if (sheet.patternOverlay === 'grid-lines' || sheet.patternOverlay === 'crosshatch') {
        ctx.strokeStyle = pColor;
        ctx.lineWidth = Math.max(1, Math.min(width, height) / 900);
        if (sheet.patternOverlay === 'crosshatch') ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        for (let x = -pad; x < pad; x += step) {
          ctx.moveTo(x, -pad);
          ctx.lineTo(x, pad);
        }
        for (let y = -pad; y < pad; y += step) {
          ctx.moveTo(-pad, y);
          ctx.lineTo(pad, y);
        }
        ctx.stroke();
      } else if (sheet.patternOverlay === 'stripes') {
        ctx.fillStyle = pColor;
        for (let x = -pad; x < pad; x += step) {
          ctx.fillRect(x, -pad, step * 0.36, pad * 2);
        }
      }
    }
    ctx.restore();
  }

  if (sheet.speckleEnabled && sheet.speckleOpacity > 0) {
    const dots = generateSpeckles(
      width,
      height,
      sheet.speckleSeed || 404,
      sheet.speckleCount ?? 180,
      sheet.speckleSize ?? 100
    );
    const op = Math.max(0.05, Math.min(1, sheet.speckleOpacity / 100));
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      ctx.globalAlpha = d.a * op;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * Generates editable SVG elements for Sheet split layers, rotatable pattern overlays, confetti, and speckles.
 */
export function buildSheetBackgroundSvgElements(sheet: SheetSettings): string[] {
  const { width, height } = sheet;
  const parts: string[] = [];
  const pSeed = sheet.patternSeed ?? 101;
  const pRot = sheet.patternRotation ?? 0;
  const pJitter = sheet.patternJitter ?? 0;
  const pColor = sheet.patternColor || '#FFFFFF';

  if (sheet.background === 'split') {
    parts.push(`  <rect id="bg-primary" width="${width}" height="${height}" fill="${sheet.bgColor}" />`);
    const layers = getSplitLayerShapes(sheet);
    layers.forEach((l, i) => {
      parts.push(
        `  <polygon id="bg-split-${i + 1}" points="${polygonPtsToSvg(l.points)}" fill="${l.fill}" />`
      );
    });
  } else if (sheet.background === 'color' && sheet.bgColor) {
    parts.push(`  <rect id="background-fill" width="${width}" height="${height}" fill="${sheet.bgColor}" />`);
  }

  if (sheet.patternOverlay !== 'none' && sheet.patternOpacity > 0) {
    const step = Math.max(16, Math.round((sheet.patternScale / 1000) * Math.max(width, height)));
    const op = Math.max(0.03, Math.min(0.9, sheet.patternOpacity / 100)).toFixed(2);
    const pTrans = Math.abs(pRot) > 0.2 ? ` patternTransform="rotate(${pRot})"` : '';

    if (sheet.patternOverlay === 'confetti') {
      const items = generateConfettiPattern(width, height, sheet.patternScale, pSeed, Math.max(30, pJitter));
      const sw = Math.max(2, step * 0.08).toFixed(1);
      const els = items
        .map((it) => {
          const t = `translate(${it.x.toFixed(1)}, ${it.y.toFixed(1)}) rotate(${it.rot + pRot})`;
          if (it.kind === 'dot') {
            return `<circle r="${it.r.toFixed(1)}" transform="${t}" fill="${pColor}" fill-opacity="${op}" />`;
          }
          if (it.kind === 'diamond') {
            const ry = (it.r * 1.2).toFixed(1);
            const rx = (it.r * 0.85).toFixed(1);
            return `<polygon points="0,-${ry} ${rx},0 0,${ry} -${rx},0" transform="${t}" fill="${pColor}" fill-opacity="${op}" />`;
          }
          if (it.kind === 'rect') {
            const w = (it.r * 2.6).toFixed(1);
            const h = (it.r * 0.9).toFixed(1);
            return `<rect x="${(-it.r * 1.3).toFixed(1)}" y="${(-it.r * 0.45).toFixed(1)}" width="${w}" height="${h}" transform="${t}" fill="${pColor}" fill-opacity="${op}" />`;
          }
          const half = (it.r * 1.4).toFixed(1);
          return `<line x1="-${half}" y1="0" x2="${half}" y2="0" transform="${t}" stroke="${pColor}" stroke-opacity="${op}" stroke-width="${sw}" stroke-linecap="round" />`;
        })
        .join('');
      parts.push(`  <g id="bg-pattern-confetti">${els}</g>`);
    } else if (sheet.patternOverlay === 'polka' || sheet.patternOverlay === 'grid-dots') {
      if (pJitter > 5) {
        // Emit individually jittered vector circles so microstock exports stay crisp & unique
        const rng = createRng(pSeed + 51);
        const r = (
          sheet.patternOverlay === 'polka' ? Math.max(2, step * 0.14) : Math.max(1.5, step * 0.08)
        ).toFixed(2);
        const jAmp = (pJitter / 100) * step * 0.45;
        const circles: string[] = [];
        let rowIdx = 0;
        for (let y = step * 0.5; y < height + step; y += step) {
          const stagger = sheet.patternOverlay === 'polka' && rowIdx % 2 === 1 ? step * 0.5 : 0;
          for (let x = step * 0.5 - step + stagger; x < width + step; x += step) {
            const jx = (rng() - 0.5) * jAmp * 2;
            const jy = (rng() - 0.5) * jAmp * 2;
            circles.push(
              `<circle cx="${(x + jx).toFixed(1)}" cy="${(y + jy).toFixed(1)}" r="${r}" fill="${pColor}" fill-opacity="${op}" />`
            );
          }
          rowIdx++;
        }
        parts.push(`  <g id="bg-pattern-dots">${circles.join('')}</g>`);
      } else if (sheet.patternOverlay === 'polka') {
        const r = Math.max(2, step * 0.14).toFixed(2);
        parts.push(
          `  <defs><pattern id="pm-polka" width="${step}" height="${step * 2}" patternUnits="userSpaceOnUse"${pTrans}><circle cx="${(step * 0.5).toFixed(1)}" cy="${(step * 0.5).toFixed(1)}" r="${r}" fill="${pColor}" fill-opacity="${op}" /><circle cx="0" cy="${(step * 1.5).toFixed(1)}" r="${r}" fill="${pColor}" fill-opacity="${op}" /><circle cx="${step}" cy="${(step * 1.5).toFixed(1)}" r="${r}" fill="${pColor}" fill-opacity="${op}" /></pattern></defs>`,
          `  <rect id="bg-pattern-polka" width="${width}" height="${height}" fill="url(#pm-polka)" />`
        );
      } else {
        const r = Math.max(1.5, step * 0.08).toFixed(2);
        parts.push(
          `  <defs><pattern id="pm-grid-dots" width="${step}" height="${step}" patternUnits="userSpaceOnUse"${pTrans}><circle cx="${(step * 0.5).toFixed(1)}" cy="${(step * 0.5).toFixed(1)}" r="${r}" fill="${pColor}" fill-opacity="${op}" /></pattern></defs>`,
          `  <rect id="bg-pattern-dots" width="${width}" height="${height}" fill="url(#pm-grid-dots)" />`
        );
      }
    } else if (sheet.patternOverlay === 'grid-lines' || sheet.patternOverlay === 'crosshatch') {
      const sw = Math.max(1, Math.min(width, height) / 900).toFixed(2);
      const effRot = sheet.patternOverlay === 'crosshatch' ? pRot + 45 : pRot;
      const tAttr = Math.abs(effRot) > 0.2 ? ` patternTransform="rotate(${effRot})"` : '';
      parts.push(
        `  <defs><pattern id="pm-grid-lines" width="${step}" height="${step}" patternUnits="userSpaceOnUse"${tAttr}><path d="M ${step} 0 L 0 0 0 ${step}" fill="none" stroke="${pColor}" stroke-opacity="${op}" stroke-width="${sw}" /></pattern></defs>`,
        `  <rect id="bg-pattern-grid" width="${width}" height="${height}" fill="url(#pm-grid-lines)" />`
      );
    } else if (sheet.patternOverlay === 'stripes') {
      const sw = (step * 0.36).toFixed(1);
      parts.push(
        `  <defs><pattern id="pm-stripes" width="${step}" height="${step}" patternUnits="userSpaceOnUse"${pTrans}><rect width="${sw}" height="${step}" fill="${pColor}" fill-opacity="${op}" /></pattern></defs>`,
        `  <rect id="bg-pattern-stripes" width="${width}" height="${height}" fill="url(#pm-stripes)" />`
      );
    }
  }

  if (sheet.speckleEnabled && sheet.speckleOpacity > 0) {
    const dots = generateSpeckles(
      width,
      height,
      sheet.speckleSeed || 404,
      sheet.speckleCount ?? 180,
      sheet.speckleSize ?? 100
    );
    const op = Math.max(0.05, Math.min(1, sheet.speckleOpacity / 100));
    const circles = dots
      .map(
        (d) =>
          `<circle cx="${d.x.toFixed(1)}" cy="${d.y.toFixed(1)}" r="${d.r.toFixed(2)}" fill="#FFFFFF" fill-opacity="${(d.a * op).toFixed(2)}" />`
      )
      .join('');
    parts.push(`  <g id="bg-paint-speckles">${circles}</g>`);
  }

  return parts;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Draws an editable TextLayer with crisp hard 3D offset shadow onto Canvas 2D (PNG export).
 */
export function drawTextLayerOnCanvas(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  width: number,
  height: number
): void {
  if (!layer.visible || !layer.text.trim()) return;
  const x = layer.x * width;
  const y = layer.y * height;
  const scaleFactor = height / 1440;
  const fontSize = Math.max(16, layer.fontSize * scaleFactor);
  const weight = layer.fontFamily === 'Anton' ? '400' : '700';
  const lines = layer.text.split('\n');
  const lineH = fontSize * layer.lineHeight;
  const totalH = lines.length * lineH;
  const startY = -totalH / 2 + lineH / 2;

  ctx.save();
  ctx.translate(x, y);
  if (Math.abs(layer.rotation) > 0.05) {
    ctx.rotate((layer.rotation * Math.PI) / 180);
  }
  ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
  ctx.font = `${weight} ${fontSize}px "${layer.fontFamily}", sans-serif`;
  ctx.textAlign = layer.align;
  ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${layer.letterSpacing * scaleFactor}px`;
  }

  const drawPass = (dx: number, dy: number, fill: string) => {
    ctx.fillStyle = fill;
    lines.forEach((line, idx) => {
      ctx.fillText(line, dx, startY + idx * lineH + dy);
    });
  };

  if (layer.shadowEnabled) {
    drawPass(layer.shadowOffsetX * scaleFactor, layer.shadowOffsetY * scaleFactor, layer.shadowColor);
  }
  drawPass(0, 0, layer.color);
  ctx.restore();
}

/**
 * Serializes a TextLayer into live, editable SVG `<text>` elements (with optional hard offset shadow layer).
 */
export function textLayerToSvgElement(
  layer: TextLayer,
  width: number,
  height: number,
  index: number
): string {
  if (!layer.visible || !layer.text.trim()) return '';
  const x = layer.x * width;
  const y = layer.y * height;
  const scaleFactor = height / 1440;
  const fontSize = Math.max(16, layer.fontSize * scaleFactor);
  const weight = layer.fontFamily === 'Anton' ? '400' : '700';
  const anchor = layer.align === 'left' ? 'start' : layer.align === 'right' ? 'end' : 'middle';
  const lines = layer.text.split('\n');
  const lineH = fontSize * layer.lineHeight;
  const startY = -(lines.length - 1) * (lineH / 2);
  const op = (layer.opacity / 100).toFixed(2);
  const ls = (layer.letterSpacing * scaleFactor).toFixed(1);
  const safeId = layer.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || `text_${index + 1}`;
  const transform =
    Math.abs(layer.rotation) > 0.05
      ? `translate(${x.toFixed(1)}, ${y.toFixed(1)}) rotate(${layer.rotation.toFixed(1)})`
      : `translate(${x.toFixed(1)}, ${y.toFixed(1)})`;

  const buildTextBlock = (dx: number, dy: number, fill: string) => {
    const tspans = lines
      .map(
        (ln, i) =>
          `<tspan x="${dx.toFixed(1)}" y="${(startY + i * lineH + dy).toFixed(1)}">${escapeXml(ln)}</tspan>`
      )
      .join('');
    return `<text font-family="${layer.fontFamily}, sans-serif" font-weight="${weight}" font-size="${fontSize.toFixed(1)}" letter-spacing="${ls}" text-anchor="${anchor}" dominant-baseline="central" fill="${fill}">${tspans}</text>`;
  };

  const shadowEl = layer.shadowEnabled
    ? buildTextBlock(layer.shadowOffsetX * scaleFactor, layer.shadowOffsetY * scaleFactor, layer.shadowColor)
    : '';
  const mainEl = buildTextBlock(0, 0, layer.color);
  return `  <g id="text_${index + 1}_${safeId}" transform="${transform}" opacity="${op}">${shadowEl}${mainEl}</g>`;
}
