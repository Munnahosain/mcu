export type SourceMode = "text" | "svg" | "image";

export type TextAlign = "left" | "center" | "right";

export type FontFamily = string;

export type FontWeight = "100" | "300" | "400" | "500" | "600" | "700" | "900";

export type EffectType =
  | "type" | "dither" | "line" | "slice" | "boom" | "crack" | "pixel"
  | "waves" | "crosshatch" | "rings" | "rays" | "mosaic" | "lowpoly" | "truchet" | "confetti";

export type DitherShape = "dot" | "square" | "diamond" | "triangle" | "hexagon" | "star" | "cross" | "ring";

export type WarpType = "none" | "wave" | "flag" | "arch" | "bulge" | "pinch" | "twist" | "ripple" | "melt" | "rough";
export type DepthType = "none" | "shadow" | "extrude" | "echo" | "outline";
export type BackdropType = "none" | "sunburst" | "rings" | "dots" | "confetti" | "blobs";
export type PaintMode = "solid" | "gradient" | "palette" | "source";

export interface WarpSettings {
  type: WarpType;
  amount: number; // -100 to 100
  frequency: number; // 0.5 to 4
}

/** Shared by the pattern fills added in the vector engine. */
export interface PatternSettings {
  size: number; // 4 to 60
  weight: number; // 0.15 to 1
  angle: number; // 0 to 180
  variation: number; // 0 to 100
  seed: number;
}

export interface DepthSettings {
  type: DepthType;
  distance: number;
  angle: number;
  copies: number;
  color: string;
}

export interface BackdropSettings {
  type: BackdropType;
  color: string;
  density: number; // 1 to 10
  seed: number;
}

export interface GradientStop {
  pos: number; // 0 to 1
  color: string;
}

/** A Photoshop-style gradient: any number of colour stops, linear or radial. */
export interface GradientSpec {
  type: "linear" | "radial";
  angle: number; // linear only
  stops: GradientStop[];
}

export interface PaintSettings {
  /** Custom gradient for the "gradient" paint mode. Without it the three colours are used. */
  gradient?: GradientSpec;
  mode: PaintMode;
  colorB: string;
  colorC: string;
  angle: number;
}

export type TileLayout = "grid" | "halfdrop" | "brick" | "mirror" | "scatter";

export interface TileSettings {
  enabled: boolean;
  layout: TileLayout;
  scale: number; // 0.2 to 2
  gapX: number; // px between copies
  gapY: number;
  rotateVar: number; // degrees of random rotation
  scaleVar: number; // percent of random size change
  seed: number;
}

export interface TextPathSettings {
  enabled: boolean;
  /** Shape or pen path the text follows. */
  objectId: string | null;
  offset: number; // 0 to 100, % along the path
  flip: boolean;
}

export interface TraceSettings {
  colors: number; // 2 to 12, used when the original colours are kept
  smoothness: number;
  corners: number;
}

export type SliceMode = "alternate" | "random";

export type BoomOrigin = 
  | "glyph" 
  | "center" 
  | "top" 
  | "bottom" 
  | "left" 
  | "right" 
  | "top-left" 
  | "top-right" 
  | "bottom-left" 
  | "bottom-right";

export type BoomShape = "dot" | "square" | "triangle" | "svg";

export interface TransformSettings {
  x: number; // -500 to 500
  y: number; // -500 to 500
  rotate: number; // -180 to 180
  perspectiveV: number; // -100 to 100
  perspectiveH: number; // -100 to 100
}

export interface ColorSettings {
  textColor: string;
  bgColor: string;
  transparent: boolean;
}

export interface DitherSettings {
  shape: DitherShape;
  cellSize: number; // 4 to 50
  dotSize: number; // 0.1 to 1.5
  angle: number; // 0 to 360
}

export interface LineSettings {
  thickness: number; // 1 to 30
  gap: number; // 1 to 40
  angle: number; // 0 to 360
  offset: number; // 0 to 100
  seed: number;
}

export interface SliceSettings {
  pieces: number; // 2 to 50
  offset: number; // -200 to 200
  mode: SliceMode;
  seed: number;
}

export interface BoomSettings {
  origin: BoomOrigin;
  shape: BoomShape;
  shardSize: number; // 2 to 60
  spread: number; // 0 to 200
  shardSvgContent: string | null;
  shardSvgName: string | null;
  seed: number;
}

export interface CrackSettings {
  pieces: number; // 5 to 80
  gap: number; // 0 to 30
  scatter: number; // 0 to 100
  spread: number; // 0 to 100
  seed: number;
}

/** Cuts the artwork into square cells that keep their own piece of the picture. */
export interface PixelSettings {
  cellW: number; // 2 to 400
  cellH: number; // 2 to 400
  gap: number; // 0 to 40
  shift: number; // 0 to 80, random move of every cell
  rotate: number; // 0 to 45, random turn in degrees
  fade: number; // 0 to 80, random transparency in percent
  seed: number;
}

/** An extra piece of text with its own look. Effect settings other than the style are shared. */
export interface TextLayer {
  id: string;
  name: string;
  text: string;
  fontFamily: FontFamily;
  fontWeight: FontWeight;
  fontSize: number;
  textAlign: TextAlign;
  letterSpacing: number;
  lineHeight: number;
  color: string;
  effect: EffectType;
  x: number;
  y: number;
  rotate: number;
  hidden?: boolean;
}

export type LiquifyMode = "push" | "pinch" | "bulge" | "twirl";

/** One brush stroke. Each point is x, y and how far the brush moved since the last point. */
export interface LiquifyGesture {
  mode: LiquifyMode;
  radius: number;
  strength: number; // 0.05 to 1
  hardness: number; // 0 to 1
  points: [number, number, number, number][];
}

export interface LiquifySettings {
  gestures: LiquifyGesture[];
}

export interface ArtboardPreset {
  id: string;
  label: string;
  category: "sns" | "print";
  width: number;
  height: number;
}

export interface TypeboxState {
  // Source
  sourceMode: SourceMode;
  text: string;
  textAlign: TextAlign;
  svgContent: string | null;
  svgFileName: string | null;
  svgScale: number; // 0.1 to 3.0
  imageContent: string | null; // data URL
  imageFileName: string | null;

  // Font
  fontFamily: FontFamily;
  customFontName: string | null;
  customFontUrl: string | null;
  fontWeight: FontWeight;
  fontSize: number; // 10 to 300
  letterSpacing: number; // -20 to 100
  lineHeight: number; // 0.8 to 3.0

  // Transform
  transform: TransformSettings;

  // Color
  color: ColorSettings;

  // Effect
  activeEffect: EffectType;
  dither: DitherSettings;
  line: LineSettings;
  slice: SliceSettings;
  boom: BoomSettings;
  crack: CrackSettings;
  pixel: PixelSettings;
  textLayers: TextLayer[];
  liquify: LiquifySettings;
  warp: WarpSettings;
  pattern: PatternSettings;
  depth: DepthSettings;
  backdrop: BackdropSettings;
  paint: PaintSettings;
  trace: TraceSettings;
  tile: TileSettings;
  textPath: TextPathSettings;

  // Artboard
  artboardWidth: number;
  artboardHeight: number;

  // Export
  exportScale: 1 | 2 | 3 | 4;

  // Language
  language: "en" | "ko";
}
