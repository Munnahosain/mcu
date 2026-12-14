import { DEFAULT_DETECT, DEFAULT_RENDER, type DetectOptions, type RenderOptions } from "./engine";

export type DetailLevel = "essential" | "balanced" | "full";

export const DETAIL_PRESETS: Record<DetailLevel, { label: string; detect: DetectOptions; render: Partial<RenderOptions> }> = {
  essential: {
    label: "Essential",
    detect: { circleTolerance: 20, maxCircles: 3, gridSensitivity: 2, maxDiagonals: 2, maxGridLines: 2 },
    render: {
      layers: { gridlines: true, circles: true, diagonals: true, outlines: false, anchors: false, handles: false, clearspace: false },
      logoDisplay: "filled",
      strokeWidth: 0.8,
      accent: "#5B6270",
    },
  },
  balanced: {
    label: "Balanced",
    detect: { circleTolerance: 25, maxCircles: 6, gridSensitivity: 2, maxDiagonals: 6, maxGridLines: 5 },
    render: {
      layers: { gridlines: true, circles: true, diagonals: true, outlines: true, anchors: true, handles: false, clearspace: false },
      logoDisplay: "faded",
      strokeWidth: 1,
    },
  },
  full: {
    label: "Full",
    detect: { ...DEFAULT_DETECT, maxDiagonals: 16, maxGridLines: 24 },
    render: { layers: DEFAULT_RENDER.layers, logoDisplay: "faded", strokeWidth: 1 },
  },
};

export const DEFAULT_DETAIL: DetailLevel = "essential";
export const initialDetect = (): DetectOptions => ({ ...DETAIL_PRESETS[DEFAULT_DETAIL].detect });
export const initialRender = (): RenderOptions => ({ ...DEFAULT_RENDER, ...DETAIL_PRESETS[DEFAULT_DETAIL].render } as RenderOptions);
