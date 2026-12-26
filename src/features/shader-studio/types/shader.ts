export type ModuleCategory = 'Fill' | 'Displace' | 'Blur' | 'Color' | 'Effects' | 'Mask';

export type ModuleType =
  | 'fill_media'
  | 'fill_color'
  | 'fill_gradient'
  | 'fill_noise'
  | 'fill_text'
  | 'displace_sine'
  | 'displace_cubic'
  | 'displace_simplex'
  | 'displace_texture'
  | 'blur_gaussian'
  | 'blur_motion'
  | 'blur_bluenoise'
  | 'color_gradient_map'
  | 'color_adjust'
  | 'color_rgb_shift'
  | 'color_luma_bands'
  | 'effect_emboss'
  | 'effect_lens_grid'
  | 'effect_warp_grid'
  | 'effect_ribbed_glass'
  | 'effect_kaleidoscope'
  | 'effect_halftone'
  | 'effect_bloom'
  | 'effect_vignette'
  | 'effect_scanlines'
  | 'effect_pixelate'
  | 'effect_film_grain'
  | 'effect_dispersion'
  | 'effect_caustics'
  | 'mask_media';

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'soft_light'
  | 'hard_light'
  | 'difference'
  | 'exclusion'
  | 'color_dodge'
  | 'add';

export type AlphaMode = 'ignore' | 'preserve' | 'multiply';
export type WrapMode = 'clamp' | 'mirror' | 'repeat' | 'transparent';

export interface GradientStop {
  color: string;
  position: number; // 0..100
}

export type ParamControlType = 'slider' | 'select' | 'color' | 'toggle' | 'gradient' | 'media' | 'text';

export interface ParamSchema {
  key: string;
  label: string;
  type: ParamControlType;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  placeholder?: string;
  options?: { value: string; label: string }[];
  defaultValue: unknown;
  decimals?: number;
}

export interface ModuleDefinition {
  type: ModuleType;
  label: string;
  category: ModuleCategory;
  shortDesc: string;
  params: ParamSchema[];
}

export interface StackModule {
  id: string;
  type: ModuleType;
  enabled: boolean;
  locked?: boolean;
  params: Record<string, unknown>;
}

export type PresetCategory =
  | 'Abstract'
  | 'Liquid Metal'
  | 'Ribbed Glass'
  | 'Typography'
  | 'Media FX'
  | 'Glitch & Noise'
  | 'Saved';

export interface ShaderPreset {
  id: string;
  name: string;
  category: PresetCategory;
  description: string;
  modules: Omit<StackModule, 'id'>[];
  defaultMediaId?: string;
  accentColors?: string[];
  isCustom?: boolean;
}

export interface BrandPaletteKit {
  id: string;
  name: string;
  colors: string[];
}

export interface MediaAsset {
  id: string;
  name: string;
  kind: 'image' | 'video' | 'procedural';
  thumbnailUrl: string;
  sourceUrl?: string;
  width: number;
  height: number;
  element?: HTMLCanvasElement | HTMLImageElement | HTMLVideoElement;
}

export type AspectRatioKey = '16:9' | '1:1' | '4:5' | '9:16' | '4:3' | '21:9';

export interface CanvasConfig {
  ratio: AspectRatioKey;
  scale: 1 | 2 | 3;
  bgBrightness: number; // 0..100
  zoom: 'fit' | '50' | '100';
}

export type MotionCurve = 'linear' | 'ease_in_out' | 'pulse' | 'bounce';

export interface TimelineConfig {
  playing: boolean;
  frame: number;
  duration: number; // seconds
  fps: 24 | 30 | 60;
  loop: boolean;
  curve?: MotionCurve;
  keyframeMin?: number; // 0.2..1.5 speed/amplitude envelope start
  keyframeMax?: number; // 0.2..2.0 speed/amplitude envelope peak
}
