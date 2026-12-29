export type EdgeMode = 'canny' | 'adaptive' | 'combined';
export type TextureStyle =
  | 'paper-grain'
  | 'vintage-print'
  | 'colored-pencil'
  | 'crayon'
  | 'charcoal'
  | 'bw-halftone'
  | 'watercolor'
  | 'marker-scribble'
  | 'bw-cutout'
  | 'combined';
export type PaletteMode =
  | 'original'
  | 'vintage-warm'
  | 'botanical-green'
  | 'retro-muted'
  | 'groovy-70s'
  | 'pop-comic'
  | 'bw-print'
  | 'custom';
export type OutlineStyle = 'solid' | 'pen-path' | 'double' | 'dashed';
export type BorderStyle = 'smooth' | 'torn-paper' | 'kraft-cut';
export type MaskMode = 'preserve' | 'flood-fill' | 'color-key';
export type BrushTool = 'none' | 'restore' | 'erase' | 'sample-flood' | 'sample-key';
export type CanvasBackdrop = 'checkerboard' | 'dark' | 'light';
export type WorkspaceView = 'studio' | 'sheet';
export type LeftTab = 'presets' | 'mask' | 'layers' | 'upload';
export type ExportFormat = 'png' | 'svg-vector' | 'svg-embedded';
export type DesignTool =
  | 'select'
  | 'direct'
  | 'brush'
  | 'pen'
  | 'text'
  | 'speech-bubble'
  | 'banner'
  | 'dry-brush'
  | 'paint-arc'
  | 'rect'
  | 'ellipse'
  | 'star'
  | 'polygon'
  | 'line'
  | 'spray';
export type ShapeKind =
  | 'rect'
  | 'ellipse'
  | 'star'
  | 'polygon'
  | 'line'
  | 'path'
  | 'brush'
  | 'speech-bubble'
  | 'banner'
  | 'dry-brush'
  | 'paint-arc'
  | 'spray';
export type FreehandBrushStyle = 'smooth' | 'tapered' | 'bristle';

export type SplitStyle = 'diagonal' | 'torn' | 'wave' | 'corner' | 'stripes' | 'tri-block';
export type PatternOverlay =
  | 'none'
  | 'polka'
  | 'grid-dots'
  | 'grid-lines'
  | 'stripes'
  | 'crosshatch'
  | 'confetti';
export type TextFontFamily = 'Anton' | 'Oswald' | 'Plus Jakarta Sans';
export type SpraySymbolKind =
  | 'custom'
  | 'circle'
  | 'star'
  | 'diamond'
  | 'triangle'
  | 'plus'
  | 'sparkle';

export interface SprayParticle {
  /** Normalized 0..1 coordinates on the Sheet Artboard */
  x: number;
  y: number;
  /** Size relative to min(width, height) */
  size: number;
  rotation: number; // degrees
  opacity: number; // 0..1
  color: string;
}

export interface SpraySettings {
  symbolKind: SpraySymbolKind;
  sourceShapeId: string | null;
  /** Centered SVG path in -0.5..0.5 normalized coordinate box */
  customPathD: string | null;
  baseColor: string;
  spread: number; // 2..20 (% of min artboard dim)
  sizeMin: number; // 0.6..10 (% of min artboard dim)
  sizeMax: number; // 0.8..16 (% of min artboard dim)
  opacityMin: number; // 10..100
  opacityMax: number; // 10..100
  rotationJitter: number; // 0..180 deg
  colorVariance: number; // 0..50 %
  density: number; // 1..8 stamps per burst
}

export interface ShapePoint {
  /** Normalized 0..1 coordinates on the Sheet Artboard */
  x: number;
  y: number;
}

export interface SheetShape {
  id: string;
  name: string;
  kind: ShapeKind;
  points: ShapePoint[];
  closed: boolean;
  fill: string;
  fillEnabled: boolean;
  stroke: string;
  strokeEnabled: boolean;
  strokeWidth: number;
  opacity: number; // 0..100
  visible: boolean;
  /** Optional editorial shadow & halftone decoration */
  shadowEnabled?: boolean;
  shadowColor?: string;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  halftoneOverlay?: boolean;
  halftoneScale?: number; // 6..28 px relative
  halftoneOpacity?: number; // 5..45 %
  tailSide?: 'left' | 'right';
  seed?: number;
  /** Reference bounding box so clicking Variant/Shuffle generates fresh geometry in place */
  bounds?: { minX: number; minY: number; maxX: number; maxY: number };
  /** Spray layer particles & symbol definition */
  spraySymbolKind?: SpraySymbolKind;
  sprayCustomPathD?: string | null;
  sprayParticles?: SprayParticle[];
  /** Freehand brush stroke rendering style */
  brushStyle?: FreehandBrushStyle;
}

export interface TextLayer {
  id: string;
  name: string;
  text: string;
  /** Normalized 0..1 anchor point on the Sheet Artboard */
  x: number;
  y: number;
  /** Font size scaled against artboard height (in px at artboard resolution) */
  fontSize: number;
  fontFamily: TextFontFamily;
  color: string;
  align: 'left' | 'center' | 'right';
  letterSpacing: number;
  lineHeight: number;
  rotation: number;
  shadowEnabled: boolean;
  shadowColor: string;
  shadowOffsetX: number;
  shadowOffsetY: number;
  opacity: number; // 0..100
  visible: boolean;
}

export interface SamplePoint {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface MaskSettings {
  mode: MaskMode;
  samplePoints: SamplePoint[];
  autoCorners: boolean;
  keyColor: string;
  tolerance: number; // 0..100
  softness: number; // 0..100
  contiguous: boolean;
  edgeRefine: number; // -50..50 (choke negative, expand positive)
  feather: number; // 0..100
  holeFill: number; // 0..100
}

export interface StickerParams {
  // Core illustration & color controls (explicit 0-100 / 2-32 ranges)
  illustrationStrength: number; // 0..100
  colorReduction: number; // 2..32
  posterizeLevels: number; // 2..16
  colorSaturation: number; // 0..100 (50 = neutral)
  contrast: number; // 0..100 (50 = neutral)
  paletteMode: PaletteMode;
  paletteStrength: number; // 0..100
  customPalette: string[];

  // Edge detection & inner linework
  edgeMode: EdgeMode;
  edgeIntensity: number; // 0..100
  edgeThreshold: number; // 0..100
  edgeRoughness: number; // 0..100

  // Cross-hatching & engraving
  crossHatchIntensity: number; // 0..100
  crossHatchDensity: number; // 0..100
  crossHatchAngle: number; // -90..90 degrees

  // Artistic texture & grain
  textureStyle: TextureStyle;
  textureIntensity: number; // 0..100
  paperGrain: number; // 0..100

  // Layer 2: Dark outer illustration outline
  outlineEnabled: boolean;
  outlineStyle: OutlineStyle;
  outlineThickness: number; // 0..100
  outlineColor: string;

  // Layer 3: Thick cream/white die-cut border
  borderEnabled: boolean;
  borderStyle: BorderStyle;
  borderThickness: number; // 0..100
  borderColor: string;

  // Layer 4: Subtle drop shadow
  shadowEnabled: boolean;
  shadowBlur: number; // 0..100
  shadowOpacity: number; // 0..100
  shadowOffsetX: number; // -40..40
  shadowOffsetY: number; // -40..40
  shadowColor: string;

  // Deterministic texture seed
  seed: number;
}

export interface Preset {
  id: string;
  name: string;
  category: string;
  description: string;
  builtIn: boolean;
  params: StickerParams;
}

export interface HistorySnapshot {
  params: StickerParams;
  maskSettings: MaskSettings;
  manualMask: Uint8Array | null;
}

export interface StickerItem {
  id: string;
  name: string;
  mimeType: string;
  originalWidth: number;
  originalHeight: number;
  /** Downsampled preview pixels for fast interactive editing */
  previewWidth: number;
  previewHeight: number;
  /** Full-resolution source blob URL or data URL kept non-destructively */
  sourceUrl: string;
  sourceFile?: File;
  /** Pre-decoded RGBA preview buffer */
  previewPixels: Uint8ClampedArray;
  /** Non-destructive manual override mask (preview resolution): 128 = neutral, 255 = force restore, 0 = force erase */
  manualMask: Uint8Array;
  maskSettings: MaskSettings;
  params: StickerParams;
  activePresetId: string | null;
  visible: boolean;
  history: HistorySnapshot[];
  historyIndex: number;
  thumbnailUrl?: string;
}

export interface SheetPlacement {
  itemId: string;
  /** Normalized center position (0..1) on the artboard */
  x: number;
  y: number;
  /** Relative scale multiplier (0.25..2.5) */
  scale: number;
  /** Rotation angle in degrees (-35..35) */
  rotation: number;
}

export interface SheetSettings {
  width: number;
  height: number;
  preset: 'a4' | 'letter' | 'square' | 'wide' | '4k' | 'custom';
  gap: number;
  scale: number; // global scale 30..180%
  background: 'transparent' | 'color' | 'split' | 'image';
  bgColor: string;
  bgColorSecondary: string;
  bgColorTertiary?: string;
  splitStyle?: SplitStyle;
  splitAngle: number; // -85..85 degrees
  splitPosition: number; // 15..85 percent across width
  splitSeed?: number;
  bgImageUrl: string | null;
  bgImageFit: 'cover' | 'contain';
  patternOverlay: PatternOverlay;
  patternColor: string;
  patternScale: number; // 18..96 px
  patternOpacity: number; // 5..85 percent
  patternRotation?: number; // -45..45 degrees
  patternJitter?: number; // 0..100 %
  patternSeed?: number;
  speckleEnabled: boolean;
  speckleOpacity: number; // 10..100 percent
  speckleCount?: number; // 60..420
  speckleSize?: number; // 50..200 %
  speckleSeed: number;
  paperTexture: boolean;
  showGrid: boolean;
}

export interface ExportOptions {
  format: ExportFormat;
  sizePreset: '1024' | '2048' | '4096' | 'custom';
  customWidth: number;
  customHeight: number;
  keepAspectRatio: boolean;
  paddingPercent: number; // 0..20
  vectorColors: number; // 2..24
  vectorSmoothness: number; // 0..100
  microstockSafe?: boolean; // strips <filter>/<feDropShadow> and drop shadows for microstock EPS/SVG
}

export interface PipelineInput {
  srcPixels: Uint8ClampedArray;
  width: number;
  height: number;
  manualMask: Uint8Array | null;
  maskSettings: MaskSettings;
  params: StickerParams;
  /** Scale factor applied to pixel-space radii (outline, border, shadow, hatch spacing). 1.0 = preview ~768px */
  radiusScale: number;
  /** Optional raw mask preview mode (returns grayscale mask visualization) */
  showMaskOnly?: boolean;
}

export interface PipelineOutput {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  /** Padding added around original image bounds so borders/shadows never clip */
  padX: number;
  padY: number;
  /** Elapsed deterministic processing time in ms */
  elapsedMs: number;
  /** True foreground coverage percentage (0..100) */
  subjectCoverage: number;
}

export interface WorkerRequest {
  type: 'process';
  jobId: number;
  itemId: string;
  payload: PipelineInput;
}

export interface WorkerResponse {
  type: 'result' | 'error';
  jobId: number;
  itemId: string;
  result?: PipelineOutput;
  error?: string;
}
