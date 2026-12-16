export type KnitTool = "brush" | "fill" | "eyedropper";

export type KnitViewMode = "split" | "chart" | "preview" | "mockup";

export type KnitStitchStyle = "tulip" | "yarn" | "cross" | "pixel";

export type KnitRepeatMode = "grid" | "half-drop" | "half-brick";

export type AspectRatioId = "16:9" | "1:1" | "4:3" | "3:2" | "4:5" | "custom" | "auto";

export type RepeatOption = {
  id: string;
  label: string;
  x: number;
  y: number;
};

export interface KnitChartState {
  cols: number;
  rows: number;
  /** Row-major flat array of hex colors (length = cols * rows). Row 0 is the top row. */
  cells: string[];
  /** Base / background yarn color (first swatch). */
  bgColor: string;
  /** Available yarn palette colors (includes bgColor at index 0). */
  palette: string[];
  activeColor: string;
  mirrorX: boolean;
  mirrorY: boolean;
  repeatX: number;
  repeatY: number;
  repeatMode: KnitRepeatMode;
  stitchStyle: KnitStitchStyle;
  stitchGap: number;
  ratio: AspectRatioId;
  customWidth: number;
  customHeight: number;
  renderBaseStitches: boolean;
}

export interface KnitPreset {
  id: string;
  name: string;
  category: string;
  cols: number;
  rows: number;
  bgColor: string;
  palette: string[];
  /** ASCII rows where each char maps to a color in legend. */
  pattern: string[];
  legend: Record<string, string>;
}

export interface RenderedKnitGeometry {
  width: number;
  height: number;
  exportWidth: number;
  exportHeight: number;
  tileWidth: number;
  tileHeight: number;
  bgColor: string;
  /** Color hex -> concatenated SVG path d string (for ultra-fast DOM rendering & clean SVG export). */
  pathsByColor: Array<{ color: string; svgPath: string }>;
  /** Individual stitch placements for EPS vector path generation. */
  placements: Array<{ x: number; y: number; cellW: number; cellH: number; color: string }>;
}
