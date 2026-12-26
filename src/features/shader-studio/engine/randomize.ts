import { GradientStop, StackModule } from '../types/shader';
import { deepClone, MODULE_DEF_MAP } from './moduleDefs';

const HARMONIOUS_PALETTES: string[][] = [
  ['#09090b', '#ef3b2d', '#f7c929', '#2cb3f7'],
  ['#04081a', '#1d4ed8', '#38bdf8', '#e0f2fe'],
  ['#0a0514', '#6d28d9', '#ec4899', '#fde047'],
  ['#02150e', '#059669', '#34d399', '#fef08a'],
  ['#140407', '#be123c', '#fb7185', '#ffedd5'],
  ['#0b0c10', '#4f46e5', '#06b6d4', '#f8fafc'],
  ['#1c1104', '#b45309', '#f59e0b', '#fef9c3'],
  ['#0f172a', '#0284c7', '#6ee7b7', '#f0fdf4'],
  ['#1e1b4b', '#a855f7', '#fb923c', '#fef08a'],
  ['#09090b', '#27272a', '#a1a1aa', '#ffffff'],
  ['#060d18', '#0ea5e9', '#a855f7', '#f43f5e'],
  ['#180912', '#db2777', '#fb7185', '#fed7aa'],
  ['#052e16', '#16a34a', '#a3e635', '#ecfdf5'],
  ['#09070c', '#6366f1', '#14b8a6', '#facc15'],
  ['#110c14', '#7e22ce', '#f43f5e', '#38bdf8'],
  ['#f8fafc', '#e0e7ff', '#fce7f3', '#bae6fd'],
  ['#fff7ed', '#fda4af', '#c4b5fd', '#99f6e4'],
  ['#070709', '#334155', '#e2e8f0', '#f97316'],
];

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const light = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;
  let r = 0, g = 0, b = 0;
  if (hue < 60) { r = c; g = x; }
  else if (hue < 120) { r = x; g = c; }
  else if (hue < 180) { g = c; b = x; }
  else if (hue < 240) { g = x; b = c; }
  else if (hue < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function randomPalette(): GradientStop[] {
  const useCurated = Math.random() < 0.6;
  let colors: string[];
  if (useCurated) {
    const base = HARMONIOUS_PALETTES[Math.floor(Math.random() * HARMONIOUS_PALETTES.length)];
    colors = Math.random() < 0.45 ? [...base].reverse() : [...base];
  } else {
    const baseHue = Math.random() * 360;
    const scheme = Math.floor(Math.random() * 3); // analogous, triadic, split-comp
    const offsets =
      scheme === 0
        ? [0, 28, 56, 88]
        : scheme === 1
        ? [0, 120, 210, 260]
        : [0, 150, 200, 320];
    const isDarkBase = Math.random() < 0.8;
    colors = offsets.map((off, i) => {
      if (i === 0 && isDarkBase) return hslToHex(baseHue + off, 25 + Math.random() * 35, 5 + Math.random() * 8);
      if (i === offsets.length - 1) return hslToHex(baseHue + off, 70 + Math.random() * 25, 65 + Math.random() * 22);
      return hslToHex(baseHue + off, 72 + Math.random() * 25, 44 + Math.random() * 18);
    });
  }

  return colors.map((color, i) => ({
    color,
    position: i === 0 ? 0 : i === colors.length - 1 ? 100 : Math.min(95, Math.max(5, Math.round((i / (colors.length - 1)) * 100 + (Math.random() - 0.5) * 16))),
  }));
}

function randRange(min: number, max: number, step?: number): number {
  const v = min + Math.random() * (max - min);
  if (!step || step <= 0) return v;
  return Math.round(v / step) * step;
}

export type RandomizeScope = 'all' | 'color' | 'motion';

function mutateModule(mod: StackModule, clamped: number, scope: RandomizeScope) {
  const def = MODULE_DEF_MAP[mod.type];
  if (!def) return;

  for (const p of def.params) {
    if (p.key === 'mediaId' || p.key === 'alphaMode' || p.key === 'wrapMode') continue;
    if (p.key === 'blendMode' || p.key === 'mix') continue;
    if (p.type === 'text' || p.key === 'fontFamily' || p.key === 'align' || p.key === 'uppercase') continue;

    if (scope === 'color') {
      if (p.type !== 'gradient' && p.type !== 'color' && p.key !== 'hueShift' && p.key !== 'saturation') continue;
    }
    if (scope === 'motion') {
      if (
        p.type === 'gradient' ||
        p.type === 'color' ||
        (p.type === 'slider' && !['speed', 'phase', 'angle', 'rotate', 'seed', 'frequency', 'amplitude', 'strength', 'amplify', 'spinSpeed', 'rollSpeed', 'shimmer', 'animateSpeed', 'cycleSpeed', 'pulseSpeed'].includes(p.key))
      ) {
        continue;
      }
    }

    if (p.type === 'gradient') {
      if (scope === 'color' || Math.random() < 0.85 * clamped + 0.15) {
        mod.params[p.key] = randomPalette();
      }
      continue;
    }

    if (p.type === 'color') {
      mod.params[p.key] = hslToHex(Math.random() * 360, 45 + Math.random() * 45, p.key.includes('shadow') ? 10 + Math.random() * 14 : 78 + Math.random() * 18);
      continue;
    }

    if (p.type === 'toggle') {
      if (Math.random() < 0.35 * clamped) {
        mod.params[p.key] = !mod.params[p.key];
      }
      continue;
    }

    if (p.type === 'select' && p.options && p.options.length > 1) {
      if (p.key === 'gradientMode' || p.key === 'noiseMode' || p.key === 'contour' || p.key === 'axis') {
        if (Math.random() < 0.65 * clamped) {
          const pick = p.options[Math.floor(Math.random() * p.options.length)];
          mod.params[p.key] = pick.value;
        }
      }
      continue;
    }

    if (p.type === 'slider' && typeof p.min === 'number' && typeof p.max === 'number') {
      const current = typeof mod.params[p.key] === 'number' ? (mod.params[p.key] as number) : (p.defaultValue as number);
      if (p.key === 'seed' || p.key === 'angle' || p.key === 'phase' || p.key === 'rotate') {
        mod.params[p.key] = randRange(p.min, p.max, p.step);
        continue;
      }
      if (p.key === 'radius' && mod.type.startsWith('blur_')) {
        mod.params[p.key] = randRange(p.min, Math.min(p.max, 18), p.step);
        continue;
      }
      if (mod.type === 'effect_vignette' && p.key === 'amount') {
        mod.params[p.key] = randRange(0.15, 0.72, p.step);
        continue;
      }
      if (mod.type === 'effect_film_grain' && p.key === 'grain') {
        mod.params[p.key] = randRange(0.06, 0.24, p.step);
        continue;
      }
      if (mod.type === 'effect_film_grain' && p.key === 'fade') {
        mod.params[p.key] = randRange(0.0, 0.1, p.step);
        continue;
      }
      if (mod.type === 'effect_dispersion' && p.key === 'strength') {
        mod.params[p.key] = randRange(6, 26, p.step);
        continue;
      }
      if (mod.type === 'effect_caustics' && p.key === 'scale') {
        mod.params[p.key] = randRange(3.5, 11, p.step);
        continue;
      }
      if (mod.type === 'effect_kaleidoscope' && p.key === 'segments') {
        const choices = [4, 6, 8, 10, 12, 16];
        mod.params[p.key] = choices[Math.floor(Math.random() * choices.length)];
        continue;
      }
      if (mod.type === 'effect_bloom' && p.key === 'intensity') {
        mod.params[p.key] = randRange(0.35, 1.45, p.step);
        continue;
      }
      if (mod.type === 'effect_bloom' && p.key === 'threshold') {
        mod.params[p.key] = randRange(0.25, 0.72, p.step);
        continue;
      }
      if (mod.type === 'effect_halftone' && p.key === 'density') {
        mod.params[p.key] = randRange(28, 96, p.step);
        continue;
      }
      if (mod.type === 'effect_pixelate' && p.key === 'size') {
        mod.params[p.key] = randRange(6, 32, p.step);
        continue;
      }
      if (p.key === 'brightness') {
        mod.params[p.key] = randRange(-0.18, 0.18, p.step);
        continue;
      }
      if (p.key === 'contrast') {
        mod.params[p.key] = randRange(0.05, 0.65, p.step);
        continue;
      }
      if (p.key === 'saturation') {
        mod.params[p.key] = randRange(0.85, 1.85, p.step);
        continue;
      }
      const safeMin = p.min + (p.max - p.min) * 0.08;
      const safeMax = p.max - (p.max - p.min) * 0.12;
      const target = randRange(safeMin, safeMax, p.step);
      const blended = current + (target - current) * (0.45 + 0.55 * clamped);
      mod.params[p.key] = p.step ? Math.round(blended / p.step) * p.step : blended;
    }
  }
}

/**
 * Randomly mutates every unlocked shader module in the stack while keeping the output
 * aesthetically balanced and ensuring no two generations look identical.
 */
export function randomizeStack(stack: StackModule[], intensity = 1, scope: RandomizeScope = 'all'): StackModule[] {
  const next = deepClone(stack);
  const clamped = Math.max(0.2, Math.min(1, intensity));

  for (const mod of next) {
    if (mod.locked) continue;
    mutateModule(mod, clamped, scope);
  }
  return next;
}

/**
 * Randomizes a single layer without touching any other layer in the stack.
 */
export function randomizeSingleModule(mod: StackModule, intensity = 0.95): StackModule {
  const copy = deepClone(mod);
  mutateModule(copy, Math.max(0.2, Math.min(1, intensity)), 'all');
  return copy;
}

/**
 * Generates N distinct variations from the same base stack.
 */
export function generateVariations(baseStack: StackModule[], count = 6): StackModule[][] {
  return Array.from({ length: count }, (_, idx) => {
    const strength = 0.55 + (idx / Math.max(1, count - 1)) * 0.45;
    return randomizeStack(baseStack, strength);
  });
}
