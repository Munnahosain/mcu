import { GradientStop, StackModule } from '../types/shader';
import { deepClone } from './moduleDefs';

export type HarmonyMode =
  | 'complementary'
  | 'triadic'
  | 'analogous'
  | 'split_comp'
  | 'monochromatic'
  | 'neon_cyberpunk';

export interface HarmonyPreset {
  id: HarmonyMode;
  label: string;
  description: string;
}

export const HARMONY_MODES: HarmonyPreset[] = [
  { id: 'complementary', label: 'Complementary', description: 'Opposite hue contrast' },
  { id: 'triadic', label: 'Triadic', description: '120° balanced triad' },
  { id: 'neon_cyberpunk', label: 'Neon Cyberpunk', description: 'Electric cyan & magenta' },
  { id: 'monochromatic', label: 'Monochromatic', description: 'Single-hue tonal ramp' },
  { id: 'analogous', label: 'Analogous', description: 'Smooth adjacent hues' },
  { id: 'split_comp', label: 'Split-Comp', description: 'Dynamic triad tension' },
];

export interface CuratedPalette {
  id: string;
  name: string;
  colors: string[];
}

export const CURATED_PALETTES: CuratedPalette[] = [
  { id: 'noir_gold', name: 'Noir Gold', colors: ['#0a0a0c', '#78350f', '#f59e0b', '#fef3c7'] },
  { id: 'cyber_pulse', name: 'Cyber Pulse', colors: ['#070416', '#3b82f6', '#ec4899', '#22d3ee'] },
  { id: 'arctic_slate', name: 'Arctic Slate', colors: ['#090d16', '#1e3a5f', '#60a5fa', '#e0f2fe'] },
  { id: 'editorial_ember', name: 'Editorial Ember', colors: ['#120908', '#991b1b', '#ea580c', '#fde68a'] },
  { id: 'acid_matrix', name: 'Acid Matrix', colors: ['#050a07', '#065f46', '#10b981', '#bef264'] },
  { id: 'silver_chrome', name: 'Silver Chrome', colors: ['#09090b', '#3f3f46', '#a1a1aa', '#fafafa'] },
  { id: 'velvet_dusk', name: 'Velvet Dusk', colors: ['#11071a', '#6d28d9', '#db2777', '#fda4af'] },
  { id: 'studio_cream', name: 'Studio Cream', colors: ['#1c1917', '#78716c', '#d6d3d1', '#fafaf9'] },
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const clean = (hex || '#000000').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h *= 60;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 100) / 100;
  const light = clamp(l, 0, 100) / 100;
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

function luminance(hex: string): number {
  const clean = (hex || '#000000').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function generateHarmonyPalette(
  mode: HarmonyMode,
  baseHue: number,
  saturation = 82,
  brightness = 56,
  darkAnchor = true
): string[] {
  const s = clamp(saturation, 8, 100);
  const l = clamp(brightness, 22, 82);
  const anchorL = darkAnchor ? 6 : 96;
  const anchorS = darkAnchor ? clamp(s * 0.45, 5, 45) : clamp(s * 0.18, 4, 24);

  switch (mode) {
    case 'complementary':
      return [
        hslToHex(baseHue, anchorS, anchorL),
        hslToHex(baseHue, s, clamp(l - 12, 18, 70)),
        hslToHex(baseHue + 180, clamp(s + 5, 10, 100), l),
        hslToHex(baseHue + 180, clamp(s * 0.7, 15, 90), clamp(l + 24, 55, 94)),
      ];
    case 'triadic':
      return [
        hslToHex(baseHue, anchorS, anchorL),
        hslToHex(baseHue, s, clamp(l - 6, 20, 72)),
        hslToHex(baseHue + 120, clamp(s, 10, 100), l),
        hslToHex(baseHue + 240, clamp(s * 0.9, 10, 100), clamp(l + 18, 48, 92)),
      ];
    case 'analogous':
      return [
        hslToHex(baseHue - 32, anchorS, anchorL),
        hslToHex(baseHue - 18, s, clamp(l - 8, 22, 70)),
        hslToHex(baseHue + 18, clamp(s + 4, 10, 100), l),
        hslToHex(baseHue + 46, clamp(s * 0.8, 10, 95), clamp(l + 22, 56, 94)),
      ];
    case 'split_comp':
      return [
        hslToHex(baseHue, anchorS, anchorL),
        hslToHex(baseHue, s, clamp(l - 8, 20, 68)),
        hslToHex(baseHue + 150, clamp(s + 4, 10, 100), l),
        hslToHex(baseHue + 210, clamp(s * 0.9, 10, 100), clamp(l + 20, 50, 92)),
      ];
    case 'monochromatic':
      return [
        hslToHex(baseHue, clamp(s * 0.4, 5, 45), darkAnchor ? 6 : 95),
        hslToHex(baseHue, clamp(s * 0.7, 8, 85), clamp(l - 22, 16, 48)),
        hslToHex(baseHue, s, l),
        hslToHex(baseHue, clamp(s * 0.65, 8, 85), clamp(l + 28, 65, 94)),
      ];
    case 'neon_cyberpunk': {
      // Shift around electric cyan/magenta/violet neon axis
      const h0 = (baseHue + 260) % 360;
      const neonS = Math.max(s, 88);
      return [
        hslToHex(h0, 55, 5),
        hslToHex(h0 + 18, neonS, 46),
        hslToHex(h0 + 140, neonS, 56),
        hslToHex(h0 + 235, 96, 66),
      ];
    }
  }
}

export function colorsToStops(colors: string[]): GradientStop[] {
  if (colors.length === 0) {
    return [
      { color: '#111114', position: 0 },
      { color: '#ffffff', position: 100 },
    ];
  }
  if (colors.length === 1) {
    return [
      { color: colors[0], position: 0 },
      { color: colors[0], position: 100 },
    ];
  }
  return colors.map((color, i) => ({
    color,
    position: Math.round((i / (colors.length - 1)) * 100),
  }));
}

/**
 * Applies a color palette simultaneously across every gradient, fill, and
 * color-tinted effect module in the shader stack.
 */
export function applyPaletteToStack(stack: StackModule[], colors: string[]): StackModule[] {
  if (!colors || colors.length < 2) return stack;
  const sortedByLuma = [...colors].sort((a, b) => luminance(a) - luminance(b));
  const darkest = sortedByLuma[0];
  const brightest = sortedByLuma[sortedByLuma.length - 1];
  const accent = sortedByLuma[Math.floor(sortedByLuma.length / 2)] || colors[1];
  const stops = colorsToStops(colors);

  return deepClone(stack).map((mod) => {
    switch (mod.type) {
      case 'fill_gradient':
      case 'color_gradient_map':
        return {
          ...mod,
          params: {
            ...mod.params,
            stops: deepClone(stops),
          },
        };
      case 'fill_color':
        return {
          ...mod,
          params: {
            ...mod.params,
            color: accent,
          },
        };
      case 'effect_emboss':
        return {
          ...mod,
          params: {
            ...mod.params,
            highlightColor: brightest,
            shadowColor: darkest,
          },
        };
      case 'effect_halftone':
        return {
          ...mod,
          params: {
            ...mod.params,
            bgColor: darkest,
            inkColor: brightest,
          },
        };
      case 'effect_bloom':
        return {
          ...mod,
          params: {
            ...mod.params,
            tint: brightest,
          },
        };
      case 'effect_vignette':
        return {
          ...mod,
          params: {
            ...mod.params,
            color: darkest,
          },
        };
      case 'effect_film_grain':
        return {
          ...mod,
          params: {
            ...mod.params,
            halationColor: accent,
          },
        };
      case 'effect_caustics':
        return {
          ...mod,
          params: {
            ...mod.params,
            tint: brightest,
          },
        };
      default:
        return mod;
    }
  });
}
