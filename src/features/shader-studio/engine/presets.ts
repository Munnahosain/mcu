import { GradientStop, PresetCategory, ShaderPreset } from '../types/shader';
import { getDefaultParams } from './moduleDefs';

function gStops(colors: string[]): GradientStop[] {
  if (colors.length === 1) return [{ color: colors[0], position: 0 }, { color: colors[0], position: 100 }];
  return colors.map((color, i) => ({
    color,
    position: Math.round((i / (colors.length - 1)) * 100),
  }));
}

function m(type: ShaderPreset['modules'][number]['type'], overrides: Record<string, unknown> = {}) {
  return {
    type,
    enabled: true,
    params: {
      ...getDefaultParams(type),
      ...overrides,
    },
  };
}

function makePreset(
  id: string,
  name: string,
  category: PresetCategory,
  description: string,
  accentColors: string[],
  modules: ShaderPreset['modules']
): ShaderPreset {
  return { id, name, category, description, accentColors, modules };
}

export const PRESET_CATEGORIES: ('All' | PresetCategory)[] = [
  'All',
  'Abstract',
  'Liquid Metal',
  'Ribbed Glass',
  'Typography',
  'Media FX',
  'Glitch & Noise',
  'Saved',
];

export const BUILTIN_PRESETS: ShaderPreset[] = [
  // === 1. HERO / FEATURED (ScreenshotExact) ===
  makePreset(
    'gradient_plating',
    'Gradient Plating',
    'Typography',
    'Sculpted simplex-displaced spectral gradient with embossed typography & film grain.',
    ['#18181b', '#ef3b2d', '#f7c929', '#2cb3f7'],
    [
      m('fill_gradient', {
        gradientMode: 'linear',
        angle: 40,
        scale: 1,
        stops: [
          { color: '#14151a', position: 0 },
          { color: '#ef3b2d', position: 35 },
          { color: '#f7c929', position: 70 },
          { color: '#2cb3f7', position: 100 },
        ],
        animateSpeed: 0.25,
      }),
      m('displace_simplex', { noiseMode: '2d', amplify: 26, octaves: 2, frequency: 3.5, speed: 25, seed: 12 }),
      m('fill_media', { blendMode: 'difference', mix: 0.85, mediaId: 'proc_typography', scale: 95, wrapMode: 'transparent' }),
      m('blur_gaussian', { radius: 4, aspect: 0 }),
      m('color_adjust', { brightness: 0, contrast: 0.35, saturation: 1.35 }),
      m('effect_emboss', {
        heightFrom: 'luma', depth: 42, offset: 1.4, softness: 0.25, contour: 'linear',
        altitude: 32, angle: 235, colorMode: 'colored', highlightColor: '#ffffff',
        highlightOpacity: 0.9, shadowColor: '#1e293b', shadowOpacity: 0.75,
      }),
      m('color_luma_bands', { blendMode: 'overlay', mix: 0.65, lumaWeight: 3.2, animRange: 0.35, frequency: 1, phaseAnim: 0.8, contrast: 1.3 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.14, contrast: 1.2, size: 1.2, fps: 24 }),
    ]
  ),
  makePreset(
    'hyper_ink',
    'Hyper Ink',
    'Abstract',
    'High-saturation cobalt and magenta ink pooling through turbulent displacement.',
    ['#070814', '#1d4ed8', '#ec4899', '#fbbf24'],
    [
      m('fill_gradient', { gradientMode: 'radial', scale: 1.15, stops: gStops(['#070814', '#1d4ed8', '#ec4899', '#fbbf24']), animateSpeed: 0.4 }),
      m('displace_simplex', { noiseMode: 'curl', amplify: 52, octaves: 3, frequency: 2.8, speed: 30, seed: 7 }),
      m('color_luma_bands', { blendMode: 'soft_light', mix: 0.8, lumaWeight: 4.5, frequency: 1.3, phaseAnim: 1.1, contrast: 1.4 }),
      m('effect_emboss', { depth: 24, offset: 1.2, colorMode: 'colored', highlightOpacity: 0.65, shadowOpacity: 0.6, angle: 120 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.12 }),
    ]
  ),
  makePreset(
    'chroma_modulation',
    'Chroma Modulation',
    'Glitch & Noise',
    'Chromatic RGB fringe ribbons over harmonic sine-wave interference.',
    ['#05070d', '#06b6d4', '#a855f7', '#f43f5e'],
    [
      m('fill_gradient', { gradientMode: 'conic', angle: 90, stops: gStops(['#05070d', '#06b6d4', '#a855f7', '#f43f5e', '#05070d']), animateSpeed: 0.65 }),
      m('displace_sine', { axis: 'both', amplitude: 38, frequency: 8.5, speed: 1.2, twist: 1.1 }),
      m('color_rgb_shift', { amount: 18, angle: 28, radial: 0.6, pulseSpeed: 0.9 }),
      m('color_adjust', { contrast: 0.25, saturation: 1.5 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.16, colorNoise: true }),
    ]
  ),
  makePreset(
    'avant_garde_mirrors',
    'Avant-Garde Mirrors',
    'Media FX',
    'Mirrored cubic glass blocks refracting stark silver-indigo light fields.',
    ['#090a10', '#475569', '#e2e8f0', '#6366f1'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 135, stops: gStops(['#090a10', '#334155', '#e2e8f0', '#6366f1']), animateSpeed: 0.3 }),
      m('displace_cubic', { cellSize: 9, strength: 44, roundness: 0.15, angle: 15, speed: 0.5, seed: 3 }),
      m('effect_emboss', { depth: 36, offset: 1.5, colorMode: 'chrome', altitude: 40, angle: 45 }),
      m('color_rgb_shift', { amount: 6, angle: 0, radial: 0.2 }),
    ]
  ),
  makePreset(
    'magic_branding',
    'Magic Branding',
    'Typography',
    'Vibrant editorial poster wash blended cleanly with uploaded brand artwork.',
    ['#1e1b4b', '#7c3aed', '#f97316', '#fef08a'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 125, stops: gStops(['#1e1b4b', '#7c3aed', '#f97316', '#fef08a']), animateSpeed: 0.35 }),
      m('displace_simplex', { noiseMode: 'ridge', amplify: 28, octaves: 2, frequency: 2.6, speed: 18, seed: 22 }),
      m('fill_media', { blendMode: 'screen', mix: 0.9, mediaId: 'proc_typography', scale: 90 }),
      m('color_rgb_shift', { amount: 7, angle: 45, radial: 0.25 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.1 }),
    ]
  ),
  makePreset(
    'deadline_flexing',
    'Deadline Flexing',
    'Abstract',
    'Kinetic diagonal motion blur stretching neon ember arcs.',
    ['#0f0a0a', '#dc2626', '#fb923c', '#fde047'],
    [
      m('fill_gradient', { gradientMode: 'diamond', angle: 35, scale: 1.4, stops: gStops(['#0f0a0a', '#dc2626', '#fb923c', '#fde047']), animateSpeed: 0.7 }),
      m('displace_simplex', { noiseMode: 'turbulence', amplify: 48, octaves: 3, frequency: 3.1, speed: 42, seed: 9 }),
      m('blur_motion', { distance: 26, angle: 28 }),
      m('color_adjust', { contrast: 0.4, saturation: 1.4 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.13 }),
    ]
  ),
  makePreset(
    'bubble_wrap',
    'Bubble Wrap',
    'Abstract',
    'Spherical microlens array refracting pastel prismatic waves.',
    ['#0f172a', '#38bdf8', '#f472b6', '#fef08a'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 55, stops: gStops(['#0f172a', '#38bdf8', '#f472b6', '#fef08a']), animateSpeed: 0.45 }),
      m('displace_sine', { axis: 'both', amplitude: 18, frequency: 3.5, speed: 0.8 }),
      m('effect_lens_grid', { columns: 11, rows: 6, curvature: 0.92, aberration: 0.35, specular: 0.65, speed: 0.3 }),
      m('color_adjust', { contrast: 0.18, saturation: 1.25 }),
    ]
  ),
  makePreset(
    'printed_memories',
    'Printed Memories',
    'Glitch & Noise',
    'Warm analog film print with textured paper relief and muted tones.',
    ['#1c1917', '#78350f', '#d97706', '#fde68a'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 160, stops: gStops(['#1c1917', '#78350f', '#d97706', '#fde68a']), animateSpeed: 0.15 }),
      m('displace_texture', { mediaId: 'proc_waves', strengthX: 22, strengthY: 16, scale: 1.2 }),
      m('blur_gaussian', { radius: 5 }),
      m('color_gradient_map', { stops: gStops(['#171312', '#5b3a2e', '#d98a4e', '#f7e9cb']), contrast: 1.15 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.28, size: 1.6, contrast: 1.6 }),
    ]
  ),
  makePreset(
    'corrosive_spectrum_wave',
    'Corrosive Spectrum Wave',
    'Glitch & Noise',
    'Acid neon wave contours pulsing through ridge displacement.',
    ['#020617', '#10b981', '#facc15', '#ec4899'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 15, stops: gStops(['#020617', '#10b981', '#facc15', '#ec4899']), animateSpeed: 0.8 }),
      m('displace_simplex', { noiseMode: 'ridge', amplify: 64, octaves: 4, frequency: 4.2, speed: 45, seed: 31 }),
      m('color_luma_bands', { blendMode: 'difference', mix: 0.72, lumaWeight: 6.5, frequency: 1.6, phaseAnim: 1.6, contrast: 1.8 }),
      m('color_rgb_shift', { amount: 11, angle: 90, radial: 0.4 }),
    ]
  ),
  makePreset(
    'mosaic_reflection',
    'Mosaic Reflection',
    'Abstract',
    'Crisp crystalline mosaic panes mirroring electric ocean hues.',
    ['#020617', '#0284c7', '#2dd4bf', '#f8fafc'],
    [
      m('fill_gradient', { gradientMode: 'conic', stops: gStops(['#020617', '#0284c7', '#2dd4bf', '#f8fafc', '#020617']), animateSpeed: 0.35 }),
      m('displace_cubic', { cellSize: 18, strength: 36, roundness: 0.1, angle: 45, speed: 0.45, seed: 19 }),
      m('effect_emboss', { depth: 28, offset: 1.1, colorMode: 'chrome', highlightOpacity: 0.8 }),
    ]
  ),
  makePreset(
    'metaphysics_pool',
    'Metaphysics Pool',
    'Abstract',
    'Deep meditative indigo pool with slow luminous ripples.',
    ['#030712', '#1e3a8a', '#06b6d4', '#e0f2fe'],
    [
      m('fill_gradient', { gradientMode: 'radial', scale: 1.0, stops: gStops(['#e0f2fe', '#06b6d4', '#1e3a8a', '#030712']), animateSpeed: 0.3 }),
      m('displace_sine', { axis: 'radial', amplitude: 32, frequency: 9.0, speed: 0.75, twist: 0.8 }),
      m('effect_emboss', { depth: 22, softness: 0.4, colorMode: 'colored', highlightColor: '#bae6fd', shadowColor: '#020617' }),
      m('blur_gaussian', { radius: 2 }),
    ]
  ),
  makePreset(
    'temporal_portrait',
    'Temporal Portrait',
    'Media FX',
    'Mask uploaded photos through flowing liquid apertures with rim glow.',
    ['#09090b', '#e11d48', '#fb923c', '#f8fafc'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 70, stops: gStops(['#09090b', '#e11d48', '#fb923c', '#f8fafc']), animateSpeed: 0.4 }),
      m('displace_simplex', { noiseMode: '2d', amplify: 30, frequency: 3.0, speed: 20, seed: 55 }),
      m('fill_media', { blendMode: 'overlay', mix: 0.95, mediaId: 'proc_orbs', scale: 110 }),
      m('color_adjust', { contrast: 0.25, saturation: 1.2 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.14 }),
    ]
  ),
  makePreset(
    'soft_errors',
    'Soft Errors',
    'Glitch & Noise',
    'Pastel signal drift blending warp grids with delicate RGB split.',
    ['#0f172a', '#818cf8', '#f9a8d4', '#a7f3d0'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 110, stops: gStops(['#0f172a', '#818cf8', '#f9a8d4', '#a7f3d0']), animateSpeed: 0.5 }),
      m('effect_warp_grid', { density: 14, warp: 0.75, twirl: 0.9, lineOverlay: 0.22, speed: 0.65 }),
      m('blur_bluenoise', { radius: 7, jitter: 1.1 }),
      m('color_rgb_shift', { amount: 12, angle: 0, radial: 0.35 }),
    ]
  ),
  makePreset(
    'toxic_atmosphere',
    'Toxic Atmosphere',
    'Abstract',
    'Volcanic acid-lime mist billowing over deep obsidian.',
    ['#050805', '#14532d', '#84cc16', '#facc15'],
    [
      m('fill_gradient', { gradientMode: 'radial', scale: 1.3, stops: gStops(['#facc15', '#84cc16', '#14532d', '#050805']), animateSpeed: 0.35 }),
      m('displace_simplex', { noiseMode: 'turbulence', amplify: 58, octaves: 4, frequency: 2.9, speed: 28, seed: 88 }),
      m('blur_gaussian', { radius: 6 }),
      m('color_luma_bands', { blendMode: 'overlay', mix: 0.55, lumaWeight: 4.0, contrast: 1.5 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.16 }),
    ]
  ),
  makePreset(
    'radiant_plastique',
    'Radiant Plastique',
    'Abstract',
    'Glossy inflated polymer folds catching studio specular highlights.',
    ['#1e1b4b', '#ec4899', '#38bdf8', '#ffffff'],
    [
      m('fill_gradient', { gradientMode: 'conic', angle: 20, stops: gStops(['#1e1b4b', '#ec4899', '#38bdf8', '#ffffff', '#1e1b4b']), animateSpeed: 0.3 }),
      m('displace_simplex', { noiseMode: '2d', amplify: 44, octaves: 2, frequency: 2.1, speed: 16, seed: 15 }),
      m('effect_emboss', { depth: 62, offset: 2.2, softness: 0.45, contour: 'gaussian', altitude: 42, angle: 310, highlightOpacity: 0.95 }),
      m('color_adjust', { contrast: 0.2, saturation: 1.3 }),
    ]
  ),
  makePreset(
    'plasma_drift',
    'Plasma Drift',
    'Abstract',
    'Slow hypnotic plasma currents in violet, tangerine, and teal.',
    ['#0b041c', '#6d28d9', '#f97316', '#2dd4bf'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 145, stops: gStops(['#0b041c', '#6d28d9', '#f97316', '#2dd4bf']), animateSpeed: 0.45 }),
      m('displace_simplex', { noiseMode: 'curl', amplify: 66, octaves: 3, frequency: 2.0, speed: 24, seed: 61 }),
      m('blur_gaussian', { radius: 8 }),
      m('color_adjust', { saturation: 1.45, contrast: 0.2 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.1 }),
    ]
  ),
  makePreset(
    'rad_workflow',
    'Rad Workflow',
    'Glitch & Noise',
    'Punchy editorial warp lines with bold magenta-yellow contrast.',
    ['#111827', '#db2777', '#facc15', '#38bdf8'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 60, stops: gStops(['#111827', '#db2777', '#facc15', '#38bdf8']), animateSpeed: 0.6 }),
      m('effect_warp_grid', { density: 10, warp: 0.85, twirl: -1.2, lineOverlay: 0.35, speed: 0.8 }),
      m('color_rgb_shift', { amount: 10, angle: 60, radial: 0.3 }),
      m('color_adjust', { contrast: 0.3, saturation: 1.35 }),
    ]
  ),
  makePreset(
    'braindance_loop',
    'Braindance Loop',
    'Glitch & Noise',
    'Hypnotic conic loop with layered contour interference and shimmer.',
    ['#05050a', '#7c3aed', '#06b6d4', '#f43f5e'],
    [
      m('fill_gradient', { gradientMode: 'conic', angle: 0, stops: gStops(['#05050a', '#7c3aed', '#06b6d4', '#f43f5e', '#05050a']), animateSpeed: 0.85 }),
      m('displace_sine', { axis: 'radial', amplitude: 40, frequency: 14, speed: 1.5, twist: 1.6 }),
      m('color_luma_bands', { blendMode: 'screen', mix: 0.65, lumaWeight: 5.5, frequency: 1.8, phaseAnim: 2.0 }),
      m('color_rgb_shift', { amount: 14, angle: 120, radial: 0.7 }),
    ]
  ),
  makePreset(
    'noir_carbon_imprint',
    'Noir Carbon Imprint',
    'Media FX',
    'Tactile matte charcoal relief ideal for minimal dark hero banners.',
    ['#09090b', '#18181b', '#3f3f46', '#71717a'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 130, stops: gStops(['#09090b', '#18181b', '#3f3f46', '#09090b']), animateSpeed: 0.15 }),
      m('displace_simplex', { noiseMode: 'ridge', amplify: 32, octaves: 4, frequency: 4.5, speed: 10, seed: 7 }),
      m('effect_emboss', { depth: 48, offset: 1.6, colorMode: 'mono', highlightOpacity: 0.5, shadowOpacity: 0.9, angle: 210 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.24, contrast: 1.5 }),
    ]
  ),
  makePreset(
    'clay_rainbow_aesthetics',
    'Clay Rainbow Aesthetics',
    'Abstract',
    'Matte sculpted rainbow strata with soft ceramic shading.',
    ['#f43f5e', '#f59e0b', '#10b981', '#6366f1'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 90, stops: gStops(['#f43f5e', '#f59e0b', '#10b981', '#38bdf8', '#6366f1']), animateSpeed: 0.25 }),
      m('displace_simplex', { noiseMode: '2d', amplify: 34, octaves: 2, frequency: 2.4, speed: 12, seed: 33 }),
      m('effect_emboss', { depth: 50, offset: 2.0, softness: 0.65, contour: 'gaussian', highlightOpacity: 0.55, shadowOpacity: 0.45 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.12 }),
    ]
  ),
  makePreset(
    'uv_alloy',
    'UV Alloy',
    'Liquid Metal',
    'Ultraviolet metallic sheen flowing over dark brushed aluminum.',
    ['#090418', '#4c1d95', '#a855f7', '#e0e7ff'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 45, stops: gStops(['#090418', '#4c1d95', '#a855f7', '#e0e7ff']), animateSpeed: 0.4 }),
      m('displace_simplex', { noiseMode: 'curl', amplify: 48, octaves: 3, frequency: 3.1, speed: 22, seed: 40 }),
      m('effect_emboss', { depth: 56, offset: 1.8, contour: 'ring', colorMode: 'chrome', altitude: 38, angle: 245 }),
      m('color_adjust', { contrast: 0.3, saturation: 1.25 }),
    ]
  ),
  makePreset(
    'molten_scars_relief',
    'Molten Scars Relief',
    'Liquid Metal',
    'Deep embossed molten cracks glowing with amber and obsidian.',
    ['#0a0505', '#7f1d1d', '#ea580c', '#fde047'],
    [
      m('fill_gradient', { gradientMode: 'radial', scale: 1.1, stops: gStops(['#fde047', '#ea580c', '#7f1d1d', '#0a0505']), animateSpeed: 0.25 }),
      m('displace_simplex', { noiseMode: 'ridge', amplify: 62, octaves: 4, frequency: 3.8, speed: 18, seed: 71 }),
      m('effect_emboss', { heightFrom: 'edge', depth: 72, offset: 1.6, contour: 'double', colorMode: 'colored', highlightColor: '#fed7aa', shadowColor: '#0c0a09' }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.14 }),
    ]
  ),
  makePreset(
    'bioplastic_cell',
    'Bioplastic Cell',
    'Abstract',
    'Translucent botanical cellular membranes glowing softly from within.',
    ['#052e16', '#10b981', '#a3e635', '#ecfdf5'],
    [
      m('fill_gradient', { gradientMode: 'radial', scale: 1.25, stops: gStops(['#ecfdf5', '#a3e635', '#10b981', '#052e16']), animateSpeed: 0.3 }),
      m('displace_simplex', { noiseMode: 'ridge', amplify: 38, octaves: 3, frequency: 4.5, speed: 20, seed: 94 }),
      m('effect_lens_grid', { columns: 8, rows: 5, curvature: 0.55, aberration: 0.15, specular: 0.55 }),
      m('blur_gaussian', { radius: 2 }),
    ]
  ),
  makePreset(
    'blazing_box',
    'Blazing Box',
    'Abstract',
    'Geometric diamond core radiating incandescent orange-gold heat.',
    ['#090504', '#9a3412', '#f97316', '#fef08a'],
    [
      m('fill_gradient', { gradientMode: 'diamond', scale: 1.0, angle: 45, stops: gStops(['#fef08a', '#f97316', '#9a3412', '#090504']), animateSpeed: 0.45 }),
      m('displace_cubic', { cellSize: 16, strength: 18, roundness: 0.35, speed: 0.35, seed: 11 }),
      m('effect_emboss', { depth: 32, offset: 1.4, colorMode: 'colored', highlightColor: '#fff7ed' }),
      m('blur_motion', { distance: 12, angle: 45 }),
    ]
  ),
  makePreset(
    'reflective_stack',
    'Reflective Stack',
    'Liquid Metal',
    'Stacked specular chrome horizons with crisp silver contours.',
    ['#09090b', '#334155', '#cbd5e1', '#ffffff'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 0, stops: gStops(['#09090b', '#334155', '#cbd5e1', '#09090b', '#ffffff']), animateSpeed: 0.3 }),
      m('displace_sine', { axis: 'vertical', amplitude: 26, frequency: 7.5, speed: 0.75, twist: 0.2 }),
      m('effect_emboss', { depth: 60, offset: 1.5, contour: 'double', colorMode: 'chrome', altitude: 35, angle: 270 }),
      m('color_adjust', { contrast: 0.32 }),
    ]
  ),

  // === 2. LIQUID METAL STREAM SERIES (Exact Screenshot Names) ===
  makePreset(
    'soft_metal_stream',
    'Soft Metal Stream',
    'Liquid Metal',
    'Brushed pewter satin folds gliding smoothly in low studio light.',
    ['#18181b', '#52525b', '#a1a1aa', '#f4f4f5'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 135, stops: gStops(['#18181b', '#52525b', '#a1a1aa', '#f4f4f5']), animateSpeed: 0.25 }),
      m('displace_simplex', { noiseMode: '2d', amplify: 48, octaves: 3, frequency: 2.2, speed: 16, seed: 101 }),
      m('effect_emboss', { depth: 52, offset: 2.0, softness: 0.55, contour: 'gaussian', colorMode: 'chrome', altitude: 36, angle: 230 }),
      m('blur_gaussian', { radius: 2 }),
    ]
  ),
  makePreset(
    'liquid_chrome_stream',
    'Liquid Chrome Stream',
    'Liquid Metal',
    'Mirror-finished mercury liquid with sharp ring-contour highlights.',
    ['#09090b', '#27272a', '#d4d4d8', '#ffffff'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 120, stops: gStops(['#09090b', '#27272a', '#d4d4d8', '#18181b', '#ffffff']), animateSpeed: 0.3 }),
      m('displace_simplex', { noiseMode: 'curl', amplify: 56, octaves: 3, frequency: 2.6, speed: 20, seed: 102 }),
      m('effect_emboss', { depth: 75, offset: 1.9, softness: 0.15, contour: 'ring', colorMode: 'chrome', altitude: 28, angle: 215 }),
      m('color_adjust', { contrast: 0.45, saturation: 0.15 }),
    ]
  ),
  makePreset(
    'solar_gold_stream',
    'Solar Gold Stream',
    'Liquid Metal',
    'Molten 24k bullion streams with warm specular bronze shadows.',
    ['#1c1104', '#78350f', '#f59e0b', '#fef08a'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 130, stops: gStops(['#1c1104', '#78350f', '#f59e0b', '#fef08a']), animateSpeed: 0.28 }),
      m('displace_simplex', { noiseMode: 'curl', amplify: 54, octaves: 3, frequency: 2.4, speed: 18, seed: 103 }),
      m('effect_emboss', { depth: 70, offset: 1.8, contour: 'double', colorMode: 'chrome', highlightColor: '#fef9c3', shadowColor: '#451a03' }),
      m('color_adjust', { contrast: 0.3, saturation: 1.25 }),
    ]
  ),
  makePreset(
    'iridescent_oil_stream',
    'Iridescent Oil Stream',
    'Liquid Metal',
    'Pearlescent oil-slick chrome shimmering through prism luma bands.',
    ['#09090b', '#6366f1', '#14b8a6', '#f43f5e'],
    [
      m('fill_gradient', { gradientMode: 'conic', angle: 30, stops: gStops(['#09090b', '#6366f1', '#14b8a6', '#facc15', '#f43f5e']), animateSpeed: 0.38 }),
      m('displace_simplex', { noiseMode: 'curl', amplify: 60, octaves: 3, frequency: 2.8, speed: 22, seed: 106 }),
      m('color_luma_bands', { blendMode: 'overlay', mix: 0.72, lumaWeight: 5.0, frequency: 1.5, phaseAnim: 1.0, contrast: 1.6 }),
      m('effect_emboss', { depth: 64, offset: 1.8, contour: 'ring', colorMode: 'chrome' }),
    ]
  ),

  // === 3. RIBBED GLASS SERIES (Exact Screenshot Names) ===
  makePreset(
    'ribbed_glass_neon_prism',
    'Ribbed Glass: Neon Prism',
    'Ribbed Glass',
    'Fluted vertical glass scattering vibrant electric prism streaks.',
    ['#090418', '#3b82f6', '#ec4899', '#facc15'],
    [
      m('fill_gradient', { gradientMode: 'radial', scale: 1.15, stops: gStops(['#facc15', '#ec4899', '#3b82f6', '#090418']), animateSpeed: 0.45 }),
      m('displace_simplex', { noiseMode: '2d', amplify: 38, frequency: 2.1, speed: 20, seed: 201 }),
      m('effect_ribbed_glass', { ribs: 36, angle: 0, refraction: 0.85, dispersion: 0.72, specular: 0.48, speed: 0.4 }),
      m('color_adjust', { contrast: 0.2, saturation: 1.3 }),
    ]
  ),
  makePreset(
    'ribbed_glass_amber_chrome',
    'Ribbed Glass: Amber Chrome',
    'Ribbed Glass',
    'Warm sunset amber glowing through fluted industrial glass panes.',
    ['#0c0a09', '#b45309', '#fbbf24', '#f8fafc'],
    [
      m('fill_gradient', { gradientMode: 'radial', scale: 1.3, stops: gStops(['#fef3c7', '#fbbf24', '#b45309', '#0c0a09']), animateSpeed: 0.3 }),
      m('displace_simplex', { noiseMode: '2d', amplify: 28, frequency: 2.0, speed: 15, seed: 203 }),
      m('effect_ribbed_glass', { ribs: 30, angle: -8, refraction: 0.9, dispersion: 0.38, specular: 0.55, speed: 0.25 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.1 }),
    ]
  ),

  // === 4. ADDITIONAL ABSTRACT BACKGROUND TEMPLATES (To Reach 66 Total!) ===
  makePreset(
    'aurora_borealis',
    'Aurora Borealis',
    'Abstract',
    'Curtains of emerald and arctic cyan rippling softly across midnight sky.',
    ['#020617', '#064e3b', '#10b981', '#38bdf8'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 180, stops: gStops(['#020617', '#064e3b', '#10b981', '#38bdf8', '#020617']), animateSpeed: 0.35 }),
      m('displace_sine', { axis: 'horizontal', amplitude: 48, frequency: 4.5, speed: 0.75, twist: 0.9 }),
      m('blur_motion', { distance: 22, angle: 90 }),
      m('blur_gaussian', { radius: 8 }),
    ]
  ),
  makePreset(
    'sunset_silk',
    'Sunset Silk',
    'Abstract',
    'Velvety coral, rose, and twilight indigo folds made for hero headers.',
    ['#1e1b4b', '#be185d', '#fb7185', '#fde68a'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 140, stops: gStops(['#1e1b4b', '#be185d', '#fb7185', '#fde68a']), animateSpeed: 0.22 }),
      m('displace_simplex', { noiseMode: '2d', amplify: 42, octaves: 2, frequency: 1.8, speed: 12, seed: 301 }),
      m('blur_gaussian', { radius: 14 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.09 }),
    ]
  ),
  makePreset(
    'midnight_mesh_aura',
    'Midnight Mesh Aura',
    'Abstract',
    'Subtle SaaS dark-mode mesh glow in slate, indigo, and soft teal.',
    ['#05070c', '#1e293b', '#4f46e5', '#0d9488'],
    [
      m('fill_gradient', { gradientMode: 'radial', centerX: -0.25, centerY: -0.2, scale: 1.4, stops: gStops(['#4f46e5', '#0d9488', '#1e293b', '#05070c']), animateSpeed: 0.2 }),
      m('displace_simplex', { noiseMode: '2d', amplify: 44, octaves: 2, frequency: 1.5, speed: 10, seed: 302 }),
      m('blur_gaussian', { radius: 18 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.08 }),
    ]
  ),
  makePreset(
    'opal_horizon',
    'Opal Horizon',
    'Abstract',
    'Airy pearl-white editorial backdrop with delicate lavender-mint mist.',
    ['#f8fafc', '#e0e7ff', '#fce7f3', '#ccfbf1'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 120, stops: gStops(['#f8fafc', '#e0e7ff', '#fce7f3', '#ccfbf1']), animateSpeed: 0.2 }),
      m('displace_simplex', { noiseMode: '2d', amplify: 36, octaves: 2, frequency: 1.6, speed: 10, seed: 303 }),
      m('blur_gaussian', { radius: 16 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.07 }),
    ]
  ),
  makePreset(
    'obsidian_caustics',
    'Obsidian Caustics',
    'Liquid Metal',
    'Razor-sharp silver water caustics dancing on pitch black glass.',
    ['#020204', '#18181b', '#71717a', '#f8fafc'],
    [
      m('fill_gradient', { gradientMode: 'radial', stops: gStops(['#f8fafc', '#71717a', '#18181b', '#020204']), animateSpeed: 0.35 }),
      m('displace_simplex', { noiseMode: 'ridge', amplify: 68, octaves: 4, frequency: 3.6, speed: 25, seed: 304 }),
      m('color_luma_bands', { blendMode: 'screen', mix: 0.78, lumaWeight: 5.2, frequency: 1.4, phaseAnim: 0.9, contrast: 1.8 }),
      m('color_adjust', { contrast: 0.45, saturation: 0.1 }),
    ]
  ),
  makePreset(
    'electric_cobalt_wave',
    'Electric Cobalt Wave',
    'Abstract',
    'Layered ultramarine sine ridges with crisp architectural depth.',
    ['#020617', '#1d4ed8', '#06b6d4', '#e0f2fe'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 90, stops: gStops(['#020617', '#1d4ed8', '#06b6d4', '#e0f2fe']), animateSpeed: 0.3 }),
      m('displace_sine', { axis: 'horizontal', amplitude: 40, frequency: 6.5, speed: 0.9, twist: 0.5 }),
      m('effect_emboss', { depth: 44, offset: 1.4, contour: 'linear', colorMode: 'colored', highlightColor: '#bae6fd', shadowColor: '#020617' }),
    ]
  ),
  makePreset(
    'frosted_emerald_glass',
    'Frosted Emerald Glass',
    'Ribbed Glass',
    'Translucent botanical glass with wide vertical refraction ribs.',
    ['#022c22', '#059669', '#6ee7b7', '#f0fdfa'],
    [
      m('fill_gradient', { gradientMode: 'radial', scale: 1.25, stops: gStops(['#f0fdfa', '#6ee7b7', '#059669', '#022c22']), animateSpeed: 0.3 }),
      m('effect_ribbed_glass', { ribs: 22, angle: 5, refraction: 0.92, dispersion: 0.42, specular: 0.5, speed: 0.3 }),
      m('blur_bluenoise', { radius: 6, jitter: 0.6 }),
    ]
  ),
  makePreset(
    'titanium_ripple',
    'Titanium Ripple',
    'Liquid Metal',
    'Concentric dark titanium rings echoing crisp metallic highlights.',
    ['#09090b', '#3f3f46', '#94a3b8', '#f1f5f9'],
    [
      m('fill_gradient', { gradientMode: 'radial', stops: gStops(['#f1f5f9', '#3f3f46', '#09090b']), animateSpeed: 0.3 }),
      m('displace_sine', { axis: 'radial', amplitude: 36, frequency: 12, speed: 0.9, twist: 0.3 }),
      m('effect_emboss', { depth: 58, offset: 1.5, contour: 'ring', colorMode: 'chrome' }),
    ]
  ),
  makePreset(
    'chrome_poster_fx',
    'Chrome Poster FX',
    'Typography',
    'Extrude uploaded typography or logos into shiny 3D liquid chrome.',
    ['#09090b', '#52525b', '#e4e4e7', '#38bdf8'],
    [
      m('fill_media', { mediaId: 'proc_typography', scale: 95, wrapMode: 'clamp' }),
      m('blur_gaussian', { radius: 3 }),
      m('effect_emboss', { depth: 78, offset: 1.9, contour: 'double', colorMode: 'chrome', highlightColor: '#ffffff', shadowColor: '#09090b' }),
      m('color_luma_bands', { blendMode: 'overlay', mix: 0.45, lumaWeight: 3.5, phaseAnim: 0.6 }),
      m('color_rgb_shift', { amount: 4, radial: 0.2 }),
    ]
  ),
  makePreset(
    'acid_type_warp',
    'Acid Type Warp',
    'Typography',
    'Bend bold graphics through high-contrast sine waves and neon tint.',
    ['#050505', '#84cc16', '#06b6d4', '#f8fafc'],
    [
      m('fill_media', { mediaId: 'proc_typography', scale: 95, wrapMode: 'clamp' }),
      m('displace_sine', { axis: 'both', amplitude: 28, frequency: 7.5, speed: 1.1, twist: 0.8 }),
      m('color_gradient_map', { stops: gStops(['#050505', '#06b6d4', '#84cc16', '#fef08a']), contrast: 1.3 }),
      m('color_rgb_shift', { amount: 9, angle: 20 }),
    ]
  ),
  makePreset(
    'prism_relief_type',
    'Prism Relief Type',
    'Typography',
    'Stamp typography softly into an animated holographic backdrop.',
    ['#1e1b4b', '#ec4899', '#38bdf8', '#fde047'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 30, stops: gStops(['#1e1b4b', '#ec4899', '#38bdf8', '#fde047']), animateSpeed: 0.4 }),
      m('fill_media', { blendMode: 'screen', mix: 0.85, mediaId: 'proc_typography', scale: 90 }),
      m('effect_emboss', { depth: 48, offset: 1.4, contour: 'linear', colorMode: 'colored' }),
      m('effect_ribbed_glass', { mix: 0.45, ribs: 40, refraction: 0.4, dispersion: 0.6, speed: 0.3 }),
    ]
  ),
  makePreset(
    'brutalist_contour_type',
    'Brutalist Contour Type',
    'Typography',
    'Monochrome topographic lines carved around high-contrast headlines.',
    ['#09090b', '#27272a', '#a1a1aa', '#ffffff'],
    [
      m('fill_gradient', { gradientMode: 'radial', stops: gStops(['#ffffff', '#71717a', '#09090b']), animateSpeed: 0.2 }),
      m('fill_media', { blendMode: 'difference', mix: 1.0, mediaId: 'proc_typography', scale: 96 }),
      m('color_luma_bands', { blendMode: 'overlay', mix: 0.9, lumaWeight: 7.0, frequency: 1.4, contrast: 2.0 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.16 }),
    ]
  ),
  makePreset(
    'thermal_vision',
    'Thermal Vision',
    'Media FX',
    'Infrared heat-map color grading applied live to photos or video.',
    ['#09041c', '#7c3aed', '#ef4444', '#fde047'],
    [
      m('fill_media', { mediaId: 'proc_orbs', scale: 100, wrapMode: 'clamp' }),
      m('displace_simplex', { noiseMode: '2d', amplify: 12, frequency: 3.0, speed: 18 }),
      m('color_gradient_map', { stops: gStops(['#09041c', '#2563eb', '#9333ea', '#ef4444', '#fde047', '#ffffff']), contrast: 1.25 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.14 }),
    ]
  ),
  makePreset(
    'halftone_dream_wash',
    'Halftone Dream Wash',
    'Media FX',
    'Soft lens-grid diffusion over uploaded photography and artwork.',
    ['#0f172a', '#e11d48', '#f59e0b', '#fef3c7'],
    [
      m('fill_media', { mediaId: 'proc_orbs', scale: 105 }),
      m('color_gradient_map', { stops: gStops(['#0f172a', '#be123c', '#f59e0b', '#fef3c7']), contrast: 1.15 }),
      m('effect_lens_grid', { columns: 28, rows: 16, curvature: 0.65, aberration: 0.18, specular: 0.35 }),
    ]
  ),
  makePreset(
    'masked_aura_portal',
    'Masked Aura Portal',
    'Media FX',
    'Animated glowing gradient revealed cleanly through a circular mask.',
    ['#09090b', '#38bdf8', '#a855f7', '#f43f5e'],
    [
      m('fill_gradient', { gradientMode: 'conic', stops: gStops(['#38bdf8', '#a855f7', '#f43f5e', '#facc15', '#38bdf8']), animateSpeed: 0.65 }),
      m('displace_simplex', { noiseMode: 'curl', amplify: 42, frequency: 2.5, speed: 24 }),
      m('mask_media', { mediaId: 'proc_orbs', threshold: 0.28, feather: 0.22, scale: 110 }),
      m('effect_emboss', { depth: 20, colorMode: 'colored', highlightOpacity: 0.7 }),
    ]
  ),
  makePreset(
    'glass_photo_refract',
    'Glass Photo Refract',
    'Media FX',
    'Turn any uploaded image into a moody fluted glass editorial visual.',
    ['#0c0a09', '#64748b', '#e2e8f0', '#f8fafc'],
    [
      m('fill_media', { mediaId: 'proc_prism', scale: 105 }),
      m('effect_ribbed_glass', { ribs: 34, angle: 0, refraction: 0.85, dispersion: 0.55, specular: 0.45, speed: 0.28 }),
      m('color_adjust', { contrast: 0.18, saturation: 1.15 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.1 }),
    ]
  ),
  makePreset(
    'digital_noise_storm',
    'Digital Noise Storm',
    'Glitch & Noise',
    'Heavy analog static sliced by kinetic displacement and RGB shift.',
    ['#050507', '#3f3f46', '#e4e4e7', '#ef4444'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 90, stops: gStops(['#050507', '#27272a', '#ef4444', '#f4f4f5']), animateSpeed: 0.5 }),
      m('displace_cubic', { cellSize: 28, strength: 34, roundness: 0, speed: 1.4, seed: 404 }),
      m('color_rgb_shift', { amount: 22, angle: 0, radial: 0.25, pulseSpeed: 1.5 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.38, colorNoise: true, size: 1.4, fps: 30 }),
    ]
  ),
  makePreset(
    'vhs_tracking_drift',
    'VHS Tracking Drift',
    'Glitch & Noise',
    'Nostalgic horizontal tape warp with cyan-red chromatic bleed.',
    ['#0b1020', '#2563eb', '#ec4899', '#fef08a'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 165, stops: gStops(['#0b1020', '#2563eb', '#ec4899', '#fef08a']), animateSpeed: 0.35 }),
      m('displace_sine', { axis: 'horizontal', amplitude: 16, frequency: 22, speed: 2.2, twist: 0.1 }),
      m('blur_motion', { distance: 10, angle: 0 }),
      m('color_rgb_shift', { amount: 15, angle: 0, radial: 0.1, pulseSpeed: 1.1 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.25, size: 1.8, fps: 24 }),
    ]
  ),
  makePreset(
    'topo_wireframe_flow',
    'Topo Wireframe Flow',
    'Glitch & Noise',
    'Glowing contour rings drifting across deep charcoal terrain.',
    ['#050709', '#0f766e', '#2dd4bf', '#ccfbf1'],
    [
      m('fill_gradient', { gradientMode: 'radial', stops: gStops(['#0f766e', '#050709']), animateSpeed: 0.25 }),
      m('displace_simplex', { noiseMode: '2d', amplify: 58, octaves: 3, frequency: 2.8, speed: 16, seed: 412 }),
      m('color_luma_bands', { blendMode: 'screen', mix: 0.95, lumaWeight: 9.0, frequency: 1.8, phaseAnim: 0.8, contrast: 2.2 }),
      m('color_gradient_map', { stops: gStops(['#050709', '#0f766e', '#2dd4bf', '#ccfbf1']), contrast: 1.3 }),
    ]
  ),
  makePreset(
    'neon_lattice_warp',
    'Neon Lattice Warp',
    'Glitch & Noise',
    'Curved glowing wireframe lattice pulsing over midnight violet.',
    ['#090414', '#4c1d95', '#06b6d4', '#f472b6'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 45, stops: gStops(['#090414', '#4c1d95', '#06b6d4', '#f472b6']), animateSpeed: 0.4 }),
      m('effect_warp_grid', { density: 18, warp: 0.95, twirl: 1.4, lineOverlay: 0.55, speed: 0.65 }),
      m('color_rgb_shift', { amount: 8, radial: 0.5 }),
    ]
  ),
  makePreset(
    'copper_terracotta_dune',
    'Copper Terracotta Dune',
    'Abstract',
    'Sculpted desert sand ridges lit by golden low-angle sunlight.',
    ['#1c110d', '#9a3412', '#d97706', '#fde68a'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 120, stops: gStops(['#1c110d', '#9a3412', '#d97706', '#fde68a']), animateSpeed: 0.18 }),
      m('displace_sine', { axis: 'both', amplitude: 30, frequency: 4.0, speed: 0.4, twist: 0.6 }),
      m('effect_emboss', { depth: 56, offset: 2.0, softness: 0.4, colorMode: 'colored', highlightColor: '#fef3c7', shadowColor: '#29120b', altitude: 25, angle: 140 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.14 }),
    ]
  ),
  makePreset(
    'holographic_foil_card',
    'Holographic Foil Card',
    'Liquid Metal',
    'Shimmering trading-card foil shifting dynamically across hues.',
    ['#0f172a', '#38bdf8', '#c084fc', '#fde047'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 50, stops: gStops(['#38bdf8', '#c084fc', '#f472b6', '#fde047', '#34d399', '#38bdf8']), animateSpeed: 0.55 }),
      m('displace_sine', { axis: 'both', amplitude: 14, frequency: 6.0, speed: 0.85, twist: 0.9 }),
      m('color_luma_bands', { blendMode: 'overlay', mix: 0.75, lumaWeight: 4.5, frequency: 1.8, phaseAnim: 1.3, contrast: 1.5 }),
      m('effect_emboss', { depth: 36, offset: 1.2, contour: 'double', colorMode: 'chrome' }),
    ]
  ),
  // === 5. NEW EFFECTS SHOWCASE PRESETS ===
  makePreset(
    'prism_kaleidoscope',
    'Prism Kaleidoscope',
    'Abstract',
    'Hypnotic 8-fold radial mirror symmetry with luminous bloom.',
    ['#09090b', '#0ea5e9', '#a855f7', '#fbbf24'],
    [
      m('fill_gradient', { gradientMode: 'conic', stops: gStops(['#09090b', '#0ea5e9', '#a855f7', '#fbbf24', '#09090b']), animateSpeed: 0.4 }),
      m('displace_simplex', { noiseMode: 'curl', amplify: 44, octaves: 3, frequency: 2.8, speed: 22, seed: 501 }),
      m('effect_kaleidoscope', { segments: 8, zoom: 1.05, spinSpeed: 0.25 }),
      m('effect_bloom', { threshold: 0.38, intensity: 0.85, radius: 14 }),
      m('effect_vignette', { amount: 0.42, radius: 0.65 }),
    ]
  ),
  makePreset(
    'silver_mandala_bloom',
    'Silver Mandala Bloom',
    'Liquid Metal',
    'Metallic brushed symmetry radiating soft arctic glow.',
    ['#0a0a0d', '#3f3f46', '#d4d4d8', '#7dd3fc'],
    [
      m('fill_gradient', { gradientMode: 'radial', stops: gStops(['#f4f4f5', '#7dd3fc', '#3f3f46', '#0a0a0d']), animateSpeed: 0.28 }),
      m('displace_sine', { axis: 'both', amplitude: 24, frequency: 5.5, speed: 0.65 }),
      m('effect_kaleidoscope', { segments: 12, zoom: 1.2, spinSpeed: 0.2 }),
      m('effect_emboss', { depth: 46, offset: 1.5, contour: 'ring', colorMode: 'chrome' }),
      m('effect_bloom', { threshold: 0.5, intensity: 0.7, radius: 12, tint: '#e0f2fe' }),
    ]
  ),
  makePreset(
    'editorial_halftone_wave',
    'Editorial Halftone Wave',
    'Abstract',
    'Swiss print-inspired color halftone dots drifting over ocean waves.',
    ['#0f172a', '#2563eb', '#fb923c', '#fef3c7'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 135, stops: gStops(['#0f172a', '#2563eb', '#fb923c', '#fef3c7']), animateSpeed: 0.35 }),
      m('displace_simplex', { noiseMode: '2d', amplify: 38, octaves: 2, frequency: 2.2, speed: 18, seed: 505 }),
      m('effect_halftone', { density: 58, angle: 24, contrast: 1.3, preserveColor: true, bgColor: '#0c0c0f' }),
    ]
  ),
  makePreset(
    'mono_halftone_relief',
    'Mono Halftone Relief',
    'Glitch & Noise',
    'Minimal brutalist ink dot screen over dark contoured forms.',
    ['#0a0a0b', '#52525b', '#e4e4e7'],
    [
      m('fill_gradient', { gradientMode: 'radial', stops: gStops(['#ffffff', '#71717a', '#0a0a0b']), animateSpeed: 0.25 }),
      m('displace_simplex', { noiseMode: 'ridge', amplify: 52, octaves: 3, frequency: 2.8, speed: 16, seed: 508 }),
      m('effect_halftone', { density: 48, angle: 45, contrast: 1.45, preserveColor: false, inkColor: '#f4f4f5', bgColor: '#0e0e10' }),
    ]
  ),
  makePreset(
    'velvet_glow_aurora',
    'Velvet Glow Aurora',
    'Abstract',
    'Deep slate-indigo silk ribbon kissed with cinematic highlight bloom.',
    ['#07090e', '#1e3a8a', '#0d9488', '#bae6fd'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 120, stops: gStops(['#07090e', '#1e3a8a', '#0d9488', '#bae6fd']), animateSpeed: 0.3 }),
      m('displace_simplex', { noiseMode: 'curl', amplify: 58, octaves: 3, frequency: 1.9, speed: 15, seed: 511 }),
      m('blur_gaussian', { radius: 12 }),
      m('effect_bloom', { threshold: 0.36, intensity: 1.05, radius: 22, tint: '#e0f2fe' }),
      m('effect_vignette', { amount: 0.55, radius: 0.6 }),
      m('fill_noise', { blendMode: 'overlay', mix: 0.08 }),
    ]
  ),
  makePreset(
    'crt_neon_horizon',
    'CRT Neon Horizon',
    'Glitch & Noise',
    'Retro monitor scanlines with phosphor bloom and RGB edge drift.',
    ['#05060b', '#06b6d4', '#ec4899', '#facc15'],
    [
      m('fill_gradient', { gradientMode: 'linear', angle: 180, stops: gStops(['#05060b', '#ec4899', '#facc15', '#06b6d4', '#05060b']), animateSpeed: 0.4 }),
      m('displace_sine', { axis: 'horizontal', amplitude: 18, frequency: 6.0, speed: 0.8 }),
      m('color_rgb_shift', { amount: 10, angle: 0, radial: 0.25 }),
      m('effect_scanlines', { density: 180, strength: 0.6, rollSpeed: 0.45 }),
      m('effect_bloom', { threshold: 0.4, intensity: 0.9, radius: 14 }),
      m('effect_vignette', { amount: 0.5, radius: 0.68 }),
    ]
  ),
  makePreset(
    'led_matrix_mosaic',
    'LED Matrix Mosaic',
    'Glitch & Noise',
    'Rounded glowing LED pixels displaying drifting gradient waves.',
    ['#050507', '#10b981', '#0ea5e9', '#f59e0b'],
    [
      m('fill_gradient', { gradientMode: 'conic', stops: gStops(['#10b981', '#0ea5e9', '#a855f7', '#f59e0b', '#10b981']), animateSpeed: 0.45 }),
      m('displace_simplex', { noiseMode: '2d', amplify: 40, frequency: 2.4, speed: 22, seed: 515 }),
      m('effect_pixelate', { size: 16, roundness: 0.85, gap: 0.22 }),
      m('effect_bloom', { threshold: 0.35, intensity: 0.85, radius: 10 }),
    ]
  ),
  makePreset(
    'cyber_silk_ribbed',
    'Cyber Silk Ribbed',
    'Ribbed Glass',
    'Sleek fluted obsidian-violet glass with bloomed prism highlights.',
    ['#06060b', '#4338ca', '#c084fc', '#e0f2fe'],
    [
      m('fill_gradient', { gradientMode: 'radial', scale: 1.2, stops: gStops(['#e0f2fe', '#c084fc', '#4338ca', '#06060b']), animateSpeed: 0.3 }),
      m('displace_simplex', { noiseMode: 'curl', amplify: 38, frequency: 2.2, speed: 16, seed: 518 }),
      m('effect_ribbed_glass', { ribs: 38, angle: 8, refraction: 0.82, dispersion: 0.55, specular: 0.5, speed: 0.3 }),
      m('effect_bloom', { threshold: 0.48, intensity: 0.72, radius: 16 }),
      m('effect_vignette', { amount: 0.48, radius: 0.65 }),
    ]
  ),
];

// Curated abstract hero preset IDs so every app launch opens on a fresh, stunning background
export const STARTUP_HERO_IDS: string[] = [
  'velvet_glow_aurora',
  'liquid_chrome_stream',
  'cyber_silk_ribbed',
  'prism_kaleidoscope',
  'obsidian_caustics',
  'iridescent_oil_stream',
  'ribbed_glass_amber_chrome',
  'silver_mandala_bloom',
  'editorial_halftone_wave',
  'midnight_mesh_aura',
];

export const TOTAL_PRESET_COUNT = BUILTIN_PRESETS.length;
