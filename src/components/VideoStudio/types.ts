export type EffectTemplateId = 'sketch_reveal' | 'draw_on' | 'liquid_fill' | 'glitch_in' | 'kinetic_shatter' | 'neon_pulse' | 'extrude_orbit' | 'particles_coalesce' | 'chromatic_split' | 'volumetric_backdrop' | 'fade_in' | 'free_form';
export type BackdropArchetype = 'volumetric_nebula' | 'liquid_chrome' | 'ocean_caustics' | 'architectural_monoliths' | 'silk_waves' | 'bokeh_particles' | 'geometric_prism' | 'aurora_mesh' | 'harmonic_ribbons' | 'smoke_plumes';
export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:3';
export type VideoResolution = '480p' | '540p' | '720p' | '1080p' | '4k';

export interface VectorShape {
  id: string; tag: 'path' | 'circle' | 'rect' | 'ellipse' | 'polygon' | 'polyline' | 'line' | 'text';
  d: string; fill: string; stroke: string; strokeWidth: number; opacity: number; approxLength: number;
  cx: number; cy: number; bbox: { x: number; y: number; width: number; height: number };
  textContent?: string; fontSize?: number;
}

export interface AssetSummary {
  sourceType: 'svg' | 'png' | 'jpg' | 'pdf' | 'ai'; fileName: string; shapeCount: number; pathCount: number;
  colors: string[]; gradients: string[]; hasText: boolean;
  viewBox: { x: number; y: number; width: number; height: number }; totalPathLength: number;
  complexity: 'simple' | 'medium' | 'detailed';
}

export interface ProceduralParams {
  effect: EffectTemplateId; durationSec: number; strokeWidth: number; hatchGap: number; hatchAngleDeg: number;
  fillAngleDeg: number; staggerRatio: number; drawPhaseRatio: number; glowIntensity: number; particleDensity: number;
  motionCurve: 'easeInOutCubic' | 'easeOutExpo' | 'springSoft' | 'linearLoop';
  cameraDrift: 'none' | 'slow_push' | 'gentle_orbit' | 'parallax_float' | 'micro_drift';
  backgroundStyle: { mode: 'dark_studio' | 'light_clean' | 'gradient_depth' | 'volumetric_mesh'; bgPrimary: string; bgSecondary: string; accentColor: string; secondaryColor: string; grainAmount: number };
  palette: [string, string, string, string, string]; backdropArchetype: BackdropArchetype;
  variationSeed: number; variationMutation: { hueShiftDeg: number; angleOffsetDeg: number; phaseOffset: number; scaleJitter: number; frequencyScale: number };
  freeFormCanvasCode?: string;
}
