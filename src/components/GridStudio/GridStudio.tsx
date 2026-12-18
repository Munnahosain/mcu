"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowLeftRight,
  Box,
  Circle,
  Code,
  Copy,
  Crosshair,
  FileText,
  Grid,
  Layers,
  LayoutGrid,
  Lock,
  Palette,
  RotateCcw,
  Ruler,
  Save,
  Sparkles,
  Unlock,
  Upload,
  X,
  Zap,
  type IconGlyph,
} from "@/components/ui/kit-icons";
import { motion, AnimatePresence } from "framer-motion";
import {
  IconButton,
  NumberInput,
  SettingsSearch,
  SettingsSection,
  SliderRow,
  TabbedPanel,
  ToggleRow,
  type SettingsSearchItem,
} from "@/components/ui/SettingsKit";
import { usePersistentState } from "@/lib/usePersistentState";
import StudioWorkspace from "@/components/studio/StudioWorkspace";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import { GridConfig, GridType, BgMode, CompositionScores, LayoutGuideZone, ReferenceAnalysis } from "@/lib/grid/types";
import { GRID_COLOR_PALETTES } from "@/lib/grid/presets";
import { downloadText, downloadBlob } from "@/lib/downloadHelper";
import { itemId, payForDownload } from "@/lib/feature-credits";
import {
  createDefaultConfig,
  generateSeed,
  seedToFloat,
  calculateCompositionScores,
  buildGridSvg,
  analyzeComposition,
  generateCssGridCode,
} from "@/lib/grid/engine";

const GRID_TYPE_ITEMS: { id: GridType; label: string; desc: string; Icon: IconGlyph }[] = [
  { id: "smart", label: "Smart Grid", desc: "Adaptive modular system with auto-harmony", Icon: Sparkles },
  { id: "golden", label: "Golden Ratio", desc: "Phi 1.618 logarithmic spiral & whirling squares", Icon: Circle },
  { id: "fibonacci", label: "Fibonacci", desc: "Harmonic recursive progression arcs", Icon: Ruler },
  { id: "thirds", label: "Rule of Thirds", desc: "3×3 power grid with 4 focal vertices", Icon: Crosshair },
  { id: "modular", label: "Modular Grid", desc: "Custom rows, columns, and gutter tracks", Icon: Grid },
  { id: "columns", label: "Column System", desc: "12 / 16-column editorial web framework", Icon: LayoutGrid },
  { id: "isometric", label: "Isometric Mesh", desc: "30° isometric lattice for 3D & iconography", Icon: Box },
  { id: "diagonal", label: "Dynamic Symmetry", desc: "Root harmonics and reciprocal diagonals", Icon: Zap },
  { id: "baseline", label: "Baseline Grid", desc: "Typographic vertical rhythm guides", Icon: FileText },
];

const ASPECT_RATIO_PRESETS = [
  { label: "1:1", name: "Square", w: 1080, h: 1080 },
  { label: "16:9", name: "Landscape", w: 1920, h: 1080 },
  { label: "9:16", name: "Story / Reel", w: 1080, h: 1920 },
  { label: "4:5", name: "Portrait", w: 1080, h: 1350 },
  { label: "4:3", name: "Standard", w: 1600, h: 1200 },
  { label: "21:9", name: "Ultrawide", w: 2560, h: 1080 },
  { label: "A4", name: "Print Doc", w: 1240, h: 1754 },
];

type LayoutZone = LayoutGuideZone;

type LayoutBlueprint = {
  name: string;
  summary: string;
  rules: string[];
  zones: LayoutZone[];
};

const LAYOUT_BLUEPRINTS: LayoutBlueprint[][] = [
  [
    {
      name: "Asymmetric Feature",
      summary: "Headline leads; image carries the right-side weight.",
      rules: ["Keep the headline to 2–3 lines.", "Align copy and CTA to the same left edge.", "Leave the image area free of text."],
      zones: [
        { label: "HEADLINE", x: 8, y: 9, width: 43, height: 19, kind: "text" },
        { label: "SUPPORTING COPY", x: 8, y: 34, width: 32, height: 20, kind: "text" },
        { label: "VISUAL", x: 49, y: 24, width: 43, height: 53, kind: "visual" },
        { label: "CTA", x: 8, y: 68, width: 24, height: 10, kind: "action" },
      ],
    },
    {
      name: "Centered Stack",
      summary: "A centered headline sets the hierarchy above one strong visual.",
      rules: ["Center-align the title and supporting copy.", "Use one clear focal image.", "Keep the CTA below the image with generous breathing room."],
      zones: [
        { label: "HEADLINE", x: 14, y: 8, width: 72, height: 17, kind: "text" },
        { label: "VISUAL", x: 13, y: 29, width: 74, height: 43, kind: "visual" },
        { label: "SUPPORTING COPY", x: 17, y: 75, width: 66, height: 8, kind: "text" },
        { label: "CTA", x: 36, y: 87, width: 28, height: 8, kind: "action" },
      ],
    },
    {
      name: "Editorial Rail",
      summary: "A compact text rail balances a large, quiet image field.",
      rules: ["Keep all text on one vertical alignment rail.", "Let the image occupy the largest area.", "Use the CTA as the final stop in the reading path."],
      zones: [
        { label: "VISUAL", x: 8, y: 12, width: 53, height: 72, kind: "visual" },
        { label: "HEADLINE", x: 66, y: 16, width: 26, height: 23, kind: "text" },
        { label: "SUPPORTING COPY", x: 66, y: 45, width: 26, height: 20, kind: "text" },
        { label: "CTA", x: 66, y: 74, width: 26, height: 10, kind: "action" },
      ],
    },
    {
      name: "Lower Image / Header",
      summary: "A bold top headline gives way to an image-led lower half.",
      rules: ["Keep the headline to one or two short lines.", "Use the image as the main proof or mood setter.", "Keep supporting copy and CTA together at the bottom."],
      zones: [
        { label: "EYEBROW", x: 8, y: 7, width: 52, height: 7, kind: "text" },
        { label: "HEADLINE", x: 8, y: 17, width: 76, height: 19, kind: "text" },
        { label: "VISUAL", x: 8, y: 40, width: 84, height: 38, kind: "visual" },
        { label: "SUPPORTING COPY", x: 8, y: 82, width: 54, height: 10, kind: "text" },
        { label: "CTA", x: 70, y: 82, width: 22, height: 10, kind: "action" },
      ],
    },
    {
      name: "Diagonal Energy",
      summary: "A diagonal reading path connects a compact title to a bold visual.",
      rules: ["Place the title in the upper-left safe area.", "Keep the main visual dominant and offset.", "Anchor the CTA opposite the visual's lower edge."],
      zones: [
        { label: "HEADLINE", x: 8, y: 9, width: 45, height: 20, kind: "text" },
        { label: "VISUAL", x: 37, y: 28, width: 55, height: 47, kind: "visual" },
        { label: "SUPPORTING COPY", x: 8, y: 43, width: 27, height: 22, kind: "text" },
        { label: "CTA", x: 8, y: 78, width: 28, height: 10, kind: "action" },
      ],
    },
    {
      name: "Framed Centerpiece",
      summary: "A quiet frame gives one centered visual room to breathe.",
      rules: ["Keep the headline and visual centered on one axis.", "Use a short supporting line beneath the visual.", "Treat the outer edge as protected negative space."],
      zones: [
        { label: "EYEBROW", x: 25, y: 9, width: 50, height: 7, kind: "text" },
        { label: "HEADLINE", x: 14, y: 19, width: 72, height: 17, kind: "text" },
        { label: "VISUAL", x: 22, y: 39, width: 56, height: 37, kind: "visual" },
        { label: "SUPPORTING COPY", x: 20, y: 79, width: 60, height: 8, kind: "text" },
        { label: "CTA", x: 36, y: 89, width: 28, height: 7, kind: "action" },
      ],
    },
  ],
  [
    {
      name: "Text-First Split",
      summary: "A strong left column gives the message a clear entry point.",
      rules: ["Align title, copy, and CTA to one left edge.", "Keep the title visibly larger than supporting text.", "Reserve the right side for a single visual."],
      zones: [
        { label: "HEADLINE", x: 8, y: 14, width: 38, height: 22, kind: "text" },
        { label: "SUPPORTING COPY", x: 8, y: 42, width: 32, height: 19, kind: "text" },
        { label: "CTA", x: 8, y: 72, width: 22, height: 10, kind: "action" },
        { label: "VISUAL", x: 52, y: 13, width: 40, height: 74, kind: "visual" },
      ],
    },
    {
      name: "Visual-First Split",
      summary: "The image draws attention first; the right rail explains and converts.",
      rules: ["Keep title and copy aligned on the right rail.", "Use a short headline to preserve a clear hierarchy.", "Place the CTA after the supporting copy."],
      zones: [
        { label: "VISUAL", x: 8, y: 14, width: 47, height: 72, kind: "visual" },
        { label: "HEADLINE", x: 62, y: 16, width: 30, height: 21, kind: "text" },
        { label: "SUPPORTING COPY", x: 62, y: 43, width: 28, height: 20, kind: "text" },
        { label: "CTA", x: 62, y: 73, width: 24, height: 10, kind: "action" },
      ],
    },
    {
      name: "Topline Editorial",
      summary: "A broad title anchors two aligned columns below it.",
      rules: ["Use the title as the first and widest read.", "Align the copy rail and CTA to each other.", "Keep a consistent gap between the two columns."],
      zones: [
        { label: "HEADLINE", x: 10, y: 9, width: 80, height: 19, kind: "text" },
        { label: "VISUAL", x: 8, y: 35, width: 49, height: 51, kind: "visual" },
        { label: "SUPPORTING COPY", x: 63, y: 39, width: 29, height: 21, kind: "text" },
        { label: "CTA", x: 63, y: 71, width: 24, height: 10, kind: "action" },
      ],
    },
    {
      name: "Split Poster",
      summary: "A strong upper image hands off to a clear title and action below.",
      rules: ["Give the visual the first read across the canvas.", "Keep the title on one line when possible.", "Align details and CTA on one shared baseline."],
      zones: [
        { label: "VISUAL", x: 6, y: 8, width: 88, height: 53, kind: "visual" },
        { label: "EYEBROW", x: 8, y: 66, width: 24, height: 7, kind: "text" },
        { label: "HEADLINE", x: 8, y: 76, width: 54, height: 15, kind: "text" },
        { label: "SUPPORTING COPY", x: 65, y: 76, width: 18, height: 12, kind: "text" },
        { label: "CTA", x: 84, y: 76, width: 10, height: 12, kind: "action" },
      ],
    },
    {
      name: "Wide Side Rail",
      summary: "A tall visual balances a concise headline and details rail.",
      rules: ["Keep the visual on the left two-thirds.", "Use the right rail for title, details, and CTA.", "Align all text to a single vertical edge."],
      zones: [
        { label: "VISUAL", x: 6, y: 10, width: 62, height: 80, kind: "visual" },
        { label: "EYEBROW", x: 74, y: 14, width: 20, height: 7, kind: "text" },
        { label: "HEADLINE", x: 74, y: 25, width: 20, height: 22, kind: "text" },
        { label: "SUPPORTING COPY", x: 74, y: 53, width: 20, height: 19, kind: "text" },
        { label: "CTA", x: 74, y: 80, width: 20, height: 10, kind: "action" },
      ],
    },
    {
      name: "Split Headline",
      summary: "A full-width headline sets the theme before a balanced image-and-copy row.",
      rules: ["Keep the headline bold and compact.", "Use the image as the left anchor.", "Give supporting copy and CTA a clean right-side reading path."],
      zones: [
        { label: "EYEBROW", x: 8, y: 8, width: 34, height: 7, kind: "text" },
        { label: "HEADLINE", x: 8, y: 18, width: 84, height: 19, kind: "text" },
        { label: "VISUAL", x: 8, y: 44, width: 48, height: 44, kind: "visual" },
        { label: "SUPPORTING COPY", x: 62, y: 48, width: 30, height: 22, kind: "text" },
        { label: "CTA", x: 62, y: 78, width: 24, height: 10, kind: "action" },
      ],
    },
  ],
];

const LAYOUT_VARIANTS_PER_ORIENTATION = LAYOUT_BLUEPRINTS[0].length;

function getLayoutBlueprint(width: number, height: number, index: number): LayoutBlueprint {
  const options = width / Math.max(height, 1) > 1.05 ? LAYOUT_BLUEPRINTS[1] : LAYOUT_BLUEPRINTS[0];
  return options[index % options.length];
}

function alignFocalPointToVisual(config: GridConfig, blueprint: LayoutBlueprint): GridConfig {
  const visualZone = blueprint.zones.find((zone) => zone.kind === "visual");
  if (!visualZone) return config;
  return {
    ...config,
    focalX: Math.round(visualZone.x + visualZone.width / 2),
    focalY: Math.round(visualZone.y + visualZone.height / 2),
  };
}

export default function GridStudio() {
  const [referenceFile, setReferenceFile] = usePersistentState<File | null>("mcustock_grid_reference_file", null);
  const [mode, setMode] = useState<"generate" | "analyze">("generate");
  const [width, setWidth] = useState(1080);
  const [height, setHeight] = useState(1080);
  const [widthInput, setWidthInput] = useState("1080");
  const [heightInput, setHeightInput] = useState("1080");
  const [isAspectLocked, setIsAspectLocked] = useState(false);
  const [config, setConfig] = useState<GridConfig>(() => {
    const initial = createDefaultConfig("smart");
    const initialLayoutIndex = Math.floor(seedToFloat(initial.seed, 9) * LAYOUT_VARIANTS_PER_ORIENTATION);
    return alignFocalPointToVisual(initial, getLayoutBlueprint(1080, 1080, initialLayoutIndex));
  });
  const [layoutIndex, setLayoutIndex] = useState(() => Math.floor(seedToFloat(config.seed, 9) * LAYOUT_VARIANTS_PER_ORIENTATION));
  const [zoom, setZoom] = useState(1.0);
  const [transparentPng, setTransparentPng] = useState(true);
  const [showLayoutGuides, setShowLayoutGuides] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [savedGrids, setSavedGrids] = useState<{ id: string; seed: string; width: number; height: number; config: GridConfig; layoutIndex?: number; createdAt: string }[]>([]);
  const [inspectorTab, setInspectorTab] = useState<"create" | "layout" | "effects" | "style" | "analyze">("create");

  const searchItems: SettingsSearchItem[] = useMemo(
    () => [
      { id: "grid-system", label: "Grid System", tabId: "create", tabLabel: "Create", keywords: "smart golden fibonacci thirds modular columns isometric diagonal baseline" },
      { id: "saved-presets", label: "Saved Presets", tabId: "create", tabLabel: "Create", keywords: "save bookmark preset" },
      { id: "aspect-ratio", label: "Aspect Ratio & Size", tabId: "layout", tabLabel: "Layout", keywords: "width height dimensions 16:9 1:1 lock flip" },
      { id: "columns", label: "Columns", tabId: "layout", tabLabel: "Layout", keywords: "tracks geometry" },
      { id: "rows", label: "Rows", tabId: "layout", tabLabel: "Layout", keywords: "tracks geometry" },
      { id: "margin", label: "Margin", tabId: "layout", tabLabel: "Layout", keywords: "padding safe area" },
      { id: "gutter", label: "Gutter", tabId: "layout", tabLabel: "Layout", keywords: "spacing gap" },
      { id: "overlays-basic", label: "Grid Overlays", tabId: "effects", tabLabel: "Effects", keywords: "columns rows margins thirds focal" },
      { id: "overlays-advanced", label: "Harmonic Spirals & Baseline", tabId: "effects", tabLabel: "Effects", keywords: "golden fibonacci diagonals baseline phi" },
      { id: "palettes", label: "Color Palettes", tabId: "style", tabLabel: "Style", keywords: "theme color" },
      { id: "opacity", label: "Opacity", tabId: "style", tabLabel: "Style", keywords: "alpha transparency" },
      { id: "line-width", label: "Line Width", tabId: "style", tabLabel: "Style", keywords: "stroke thickness" },
      { id: "background", label: "Canvas Background", tabId: "style", tabLabel: "Style", keywords: "dark light clear transparent" },
      { id: "composition-score", label: "Composition Score", tabId: "analyze", tabLabel: "Analyze", keywords: "harmony hierarchy balance phi" },
      { id: "layout-blueprint", label: "Layout Blueprint", tabId: "analyze", tabLabel: "Analyze", keywords: "zones rules focal" },
    ],
    []
  );

  // Reference image state (Analyze mode)
  const [referenceImg, setReferenceImg] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<ReferenceAnalysis | null>(null);
  const [refBlendMode, setRefBlendMode] = useState<"screen" | "multiply" | "overlay" | "normal">("screen");
  const [refGridOpacity] = useState(0.85);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const canvasFrameRef = useRef<HTMLDivElement>(null);
  const [previewSize, setPreviewSize] = useState({ width: 0, height: 0 });
  const [isDraggingFocal, setIsDraggingFocal] = useState(false);

  // Sync inputs with state
  useEffect(() => {
    setWidthInput(String(width));
    setHeightInput(String(height));
  }, [width, height]);

  // Load saved grids from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem("mcustock_saved_smart_grids");
      if (raw) setSavedGrids(JSON.parse(raw));
    } catch {
      // ignore
    }
  }, []);

  // Mouse Wheel Zoom on Preview Panel
  useEffect(() => {
    const container = canvasContainerRef.current;
    if (!container) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const zoomStep = e.deltaY < 0 ? 0.08 : -0.08;
      setZoom((prev) => Math.min(3.0, Math.max(0.2, Number((prev + zoomStep).toFixed(2)))));
    };

    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => container.removeEventListener("wheel", handleWheel);
  }, []);

  useEffect(() => {
    const container = canvasContainerRef.current;
    if (!container) return;

    const updatePreviewSize = () => {
      setPreviewSize({
        width: Math.max(0, container.clientWidth - 48),
        height: Math.max(0, container.clientHeight - 48),
      });
    };

    const observer = new ResizeObserver(updatePreviewSize);
    observer.observe(container);
    updatePreviewSize();
    return () => observer.disconnect();
  }, []);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  // Helper update config
  const updateConfig = <K extends keyof GridConfig>(key: K, value: GridConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  // Aspect Ratio & Dimension Handlers
  const handleWidthChange = (valStr: string) => {
    setWidthInput(valStr);
    const parsed = parseInt(valStr, 10);
    if (!isNaN(parsed) && parsed > 0) {
      const oldW = width;
      const oldH = height;
      setWidth(parsed);
      if (isAspectLocked && oldW > 0) {
        const newH = Math.max(1, Math.round((parsed * oldH) / oldW));
        setHeight(newH);
        setHeightInput(String(newH));
      }
    }
  };

  const handleHeightChange = (valStr: string) => {
    setHeightInput(valStr);
    const parsed = parseInt(valStr, 10);
    if (!isNaN(parsed) && parsed > 0) {
      const oldW = width;
      const oldH = height;
      setHeight(parsed);
      if (isAspectLocked && oldH > 0) {
        const newW = Math.max(1, Math.round((parsed * oldW) / oldH));
        setWidth(newW);
        setWidthInput(String(newW));
      }
    }
  };

  const handleApplyRatio = (w: number, h: number, label: string) => {
    setWidth(w);
    setHeight(h);
    setWidthInput(String(w));
    setHeightInput(String(h));
    notify(`Applied ${label} (${w}×${h}px)`);
  };

  const handleFlipOrientation = () => {
    const prevW = width;
    const prevH = height;
    setWidth(prevH);
    setHeight(prevW);
    setWidthInput(String(prevH));
    setHeightInput(String(prevW));
    notify(`Flipped canvas: ${prevH}×${prevW}px`);
  };

  // Generate new grid seed
  const handleGenerateNew = (type?: GridType) => {
    const nextType = type || config.type;
    const nextConfig = createDefaultConfig(nextType, generateSeed());
    const nextLayoutIndex = (layoutIndex + 1) % LAYOUT_VARIANTS_PER_ORIENTATION;
    const nextBlueprint = getLayoutBlueprint(width, height, nextLayoutIndex);
    setLayoutIndex(nextLayoutIndex);
    setConfig((prev) => ({
      ...alignFocalPointToVisual(nextConfig, nextBlueprint),
      gridColor: prev.gridColor,
      accentColor: prev.accentColor,
      bgMode: prev.bgMode,
      bgColor: prev.bgColor,
      opacity: prev.opacity,
      lineWidth: prev.lineWidth,
    }));
    notify(`Generated ${nextBlueprint.name} · ${nextType.toUpperCase()} grid`);
  };

  const handleReset = () => {
    const initial = createDefaultConfig("smart");
    const idx = Math.floor(seedToFloat(initial.seed, 9) * LAYOUT_VARIANTS_PER_ORIENTATION);
    setWidth(1080); setHeight(1080); setWidthInput("1080"); setHeightInput("1080");
    setLayoutIndex(idx);
    setConfig(alignFocalPointToVisual(initial, getLayoutBlueprint(1080, 1080, idx)));
    notify("Grid reset");
  };

  // Calculate scores
  const scores: CompositionScores = useMemo(() => {
    return calculateCompositionScores(config, width, height);
  }, [config, width, height]);

  // Build SVG string
  const svgOutput = useMemo(() => {
    return buildGridSvg(config, width, height);
  }, [config, width, height]);

  // Interactive Focal Point Dragging on Live Canvas
  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!config.showFocal) return;
    const rect = canvasFrameRef.current?.getBoundingClientRect();
    if (!rect || e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return;
    const clickX = ((e.clientX - rect.left) / rect.width) * 100;
    const clickY = ((e.clientY - rect.top) / rect.height) * 100;

    updateConfig("focalX", Math.max(0, Math.min(100, Math.round(clickX))));
    updateConfig("focalY", Math.max(0, Math.min(100, Math.round(clickY))));
    setIsDraggingFocal(true);
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDraggingFocal || !config.showFocal) return;
    const rect = canvasFrameRef.current?.getBoundingClientRect();
    if (!rect) return;
    const clickX = ((e.clientX - rect.left) / rect.width) * 100;
    const clickY = ((e.clientY - rect.top) / rect.height) * 100;

    updateConfig("focalX", Math.max(0, Math.min(100, Math.round(clickX))));
    updateConfig("focalY", Math.max(0, Math.min(100, Math.round(clickY))));
  };

  const handleCanvasMouseUp = () => {
    setIsDraggingFocal(false);
  };

  // Reference Image Upload Handler
  const handleUploadReference = (file: File) => {
    if (!file.type.startsWith("image/")) {
      notify("Please select an image file (PNG, JPG, WebP)");
      return;
    }
    setReferenceFile(file);
  };

  useEffect(() => {
    if (!referenceFile) return;

    let active = true;
    const url = URL.createObjectURL(referenceFile);
    const img = new Image();
    img.onload = () => {
      if (!active) return;
      setReferenceImg(url);
      setWidth(img.width);
      setHeight(img.height);
      const res = analyzeComposition(img.width, img.height);
      setAnalysis(res);
      setMode("analyze");
      notify(`Analyzed ${img.width}×${img.height} reference composition`);
    };
    img.src = url;
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [referenceFile]);

  // Export SVG vector file
  const handleExportSvg = async () => {
    if (!(await payForDownload("grid_generation", [itemId(config, width, height, showLayoutGuides, layoutIndex)]))) return;
    const fullSvg = buildGridSvg(config, width, height, {
      isExport: true,
      layoutGuides: showLayoutGuides ? getLayoutBlueprint(width, height, layoutIndex).zones : undefined,
    });
    const filename = `poster-grid-${config.type}-${width}x${height}-${config.seed.toLowerCase()}.svg`;
    downloadText(fullSvg, filename, "image/svg+xml;charset=utf-8");
    notify("Vector SVG exported successfully");
  };

  // Copy SVG to clipboard
  const handleCopySvg = async () => {
    try {
      if (!(await payForDownload("grid_generation", [itemId(config, width, height, showLayoutGuides, layoutIndex)]))) return;
      const fullSvg = buildGridSvg(config, width, height, {
        isExport: true,
        layoutGuides: showLayoutGuides ? getLayoutBlueprint(width, height, layoutIndex).zones : undefined,
      });
      await navigator.clipboard.writeText(fullSvg);
      notify("SVG vector code copied to clipboard!");
    } catch {
      notify("Failed to copy to clipboard");
    }
  };

  // Export high-res PNG
  const handleExportPng = async () => {
    try {
      if (!(await payForDownload("grid_generation", [itemId(config, width, height, showLayoutGuides, layoutIndex)]))) return;
      const pngConfig = transparentPng ? { ...config, bgMode: "transparent" as const } : config;
      const fullSvg = buildGridSvg(pngConfig, width, height, {
        isExport: true,
        layoutGuides: showLayoutGuides ? getLayoutBlueprint(width, height, layoutIndex).zones : undefined,
      });
      const svgBlob = new Blob([fullSvg], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();
      img.crossOrigin = "anonymous";

      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            URL.revokeObjectURL(url);
            notify("Canvas context error");
            return;
          }

          if (pngConfig.bgMode === "dark") {
            ctx.fillStyle = pngConfig.bgColor || "#0c131a";
            ctx.fillRect(0, 0, width, height);
          } else if (pngConfig.bgMode === "light") {
            ctx.fillStyle = "#f4f7f6";
            ctx.fillRect(0, 0, width, height);
          } else if (pngConfig.bgMode === "custom") {
            ctx.fillStyle = pngConfig.bgColor;
            ctx.fillRect(0, 0, width, height);
          }

          ctx.drawImage(img, 0, 0, width, height);
          URL.revokeObjectURL(url);

          canvas.toBlob((blob) => {
            if (!blob) {
              notify("PNG blob creation failed");
              return;
            }
            const filename = `poster-grid-${config.type}-${width}x${height}-${config.seed.toLowerCase()}.png`;
            downloadBlob(blob, filename);
            notify("High-res PNG exported!");
          }, "image/png");
        } catch (canvasErr) {
          URL.revokeObjectURL(url);
          notify(canvasErr instanceof Error ? canvasErr.message : "Failed to generate PNG");
        }
      };

      img.onerror = () => {
        URL.revokeObjectURL(url);
        notify("Unable to rasterize SVG to PNG");
      };

      img.src = url;
    } catch (err) {
      notify(err instanceof Error ? err.message : "Unable to export PNG");
    }
  };

  // Save grid preset
  const handleSaveGrid = () => {
    const item = {
      id: `${config.seed}-${Date.now()}`,
      seed: config.seed,
      width,
      height,
      config,
      layoutIndex,
      createdAt: new Date().toLocaleTimeString(),
    };
    const next = [item, ...savedGrids.slice(0, 19)];
    setSavedGrids(next);
    localStorage.setItem("mcustock_saved_smart_grids", JSON.stringify(next));
    notify("Grid configuration saved!");
  };

  const handleRestoreGrid = (saved: typeof savedGrids[0]) => {
    setConfig(saved.config);
    setWidth(saved.width);
    setHeight(saved.height);
    setLayoutIndex(saved.layoutIndex ?? Math.floor(seedToFloat(saved.seed, 9) * LAYOUT_VARIANTS_PER_ORIENTATION));
    notify(`Restored ${saved.config.type.toUpperCase()} grid (${saved.seed})`);
  };

  const codeSnippets = useMemo(() => {
    return generateCssGridCode(config, width, height);
  }, [config, width, height]);

  const layoutBlueprint = useMemo(() => {
    return getLayoutBlueprint(width, height, layoutIndex);
  }, [layoutIndex, width, height]);
  const canvasAspectRatio = width / height;
  const canvasDisplayWidth = Math.min(
    820,
    previewSize.width || 820,
    (previewSize.height || 532) * canvasAspectRatio
  );
  const canvasDisplayHeight = canvasDisplayWidth / canvasAspectRatio;
  const visualZone = layoutBlueprint.zones.find((zone) => zone.kind === "visual");
  const focalPointIsAligned = visualZone
    ? config.focalX === Math.round(visualZone.x + visualZone.width / 2) &&
      config.focalY === Math.round(visualZone.y + visualZone.height / 2)
    : false;

  return (
    <>
      <StudioWorkspace
        canvasClassName={mode === "analyze" && !referenceImg ? "studio-empty-canvas" : mode === "generate" ? "select-none cursor-crosshair" : ""}
        badge={<span className="studio-chip">{width} × {height} · {(width / height).toFixed(2)}:1</span>}
        centerActions={
          <>
            <button type="button" className="studio-btn-primary !h-8 !px-3 !py-1" onClick={() => handleGenerateNew()} title="Generate Random Harmonized Grid">Regenerate Seed</button>
            <button type="button" className="studio-hbtn" onClick={handleReset}>Reset</button>
            <button type="button" className="studio-hbtn" aria-pressed={showLayoutGuides} data-active={showLayoutGuides} onClick={() => setShowLayoutGuides((visible) => !visible)}>Layout Guides</button>
            <button type="button" className="studio-hbtn" onClick={() => setShowCodeModal(true)} title="View & Copy CSS Grid Code">Copy CSS Grid</button>
            <button type="button" className="studio-hbtn" onClick={handleCopySvg} title="Copy SVG to Clipboard">Copy SVG</button>
          </>
        }
        exportOptions={[
          { label: "Export SVG", onClick: handleExportSvg },
          { label: "Export PNG", onClick: handleExportPng },
        ]}
        canvasRef={canvasContainerRef}
        canvasProps={mode === "generate" ? { onMouseDown: handleCanvasMouseDown, onMouseMove: handleCanvasMouseMove, onMouseUp: handleCanvasMouseUp, onMouseLeave: handleCanvasMouseUp } : undefined}
        hudLeft={
          <>
            <span className="studio-hud-label">Composition</span>
            <span className="studio-chip text-[var(--s-on-surface)]">{config.seed}</span>
            <span className="studio-mono hidden text-[12px] tabular-nums text-[var(--primary)] sm:inline">Harmony {scores.overallScore}%</span>
          </>
        }
        hudRight={
          <>
            <SegmentedToggle<"generate" | "analyze">
              options={[
                { id: "generate", label: "Generate" },
                { id: "analyze", label: "Analyze" },
              ]}
              value={mode}
              onChange={(val) => setMode(val)}
              size="sm"
              className="studio-hud-toggle"
              ariaLabel="Grid studio mode"
            />
            {mode === "generate" ? (
              <div className="flex items-center gap-1 rounded-[8px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-1">
                <button type="button" onClick={() => setZoom((z) => Math.max(0.2, Number((z - 0.1).toFixed(2))))} className="studio-hbtn !border-0 !bg-transparent !px-1.5" aria-label="Zoom out">-</button>
                <span className="studio-mono w-10 text-center text-[12px] tabular-nums text-[var(--s-on-surface)]">{Math.round(zoom * 100)}%</span>
                <button type="button" onClick={() => setZoom((z) => Math.min(3.0, Number((z + 0.1).toFixed(2))))} className="studio-hbtn !border-0 !bg-transparent !px-1.5" aria-label="Zoom in">+</button>
                <button type="button" onClick={() => setZoom(1.0)} className="studio-hbtn !border-0 !bg-transparent !px-1.5 !text-[var(--primary)]">Fit</button>
              </div>
            ) : null}
          </>
        }
        inspectorChip="Smart Grid"
        inspector={
          <div className="mono-icons space-y-2.5">
            <SettingsSearch
              items={searchItems}
              onNavigate={(item) => setInspectorTab(item.tabId as typeof inspectorTab)}
            />
            <TabbedPanel
              activeId={inspectorTab}
              onChange={(id) => setInspectorTab(id as typeof inspectorTab)}
              headerRight={
                <IconButton label="Reset Grid" onClick={handleReset}>
                  <RotateCcw className="h-3.5 w-3.5" />
                </IconButton>
              }
              tabs={[
                {
                  id: "create",
                  label: "Create",
                  icon: <Grid className="h-4 w-4" />,
                  content: (
                    <div className="space-y-3 pt-1">
                      <SettingsSection
                        title="Grid System"
                        onReset={() => {
                          updateConfig("type", "smart");
                          handleGenerateNew("smart");
                        }}
                      >
                        <SegmentedToggle<GridType>
                          options={GRID_TYPE_ITEMS.map(({ id, label, desc, Icon: ItemIcon }) => ({
                            id,
                            label,
                            icon: <ItemIcon className="h-4 w-4" />,
                            ariaLabel: desc,
                          }))}
                          value={config.type}
                          onChange={(val) => {
                            updateConfig("type", val);
                            handleGenerateNew(val);
                          }}
                          columns={3}
                          size="sm"
                          className="w-full"
                          ariaLabel="Grid system"
                        />
                      </SettingsSection>

                      <SettingsSection title={`Saved Presets (${savedGrids.length})`} defaultOpen={savedGrids.length > 0}>
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={handleSaveGrid}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-[13px] font-semibold text-primary hover:bg-primary/20 transition-colors"
                          >
                            <Save className="h-3.5 w-3.5" />
                            Save Current
                          </button>
                        </div>
                        {savedGrids.length > 0 ? (
                          <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1 custom-scrollbar">
                            {savedGrids.map((g) => (
                              <button
                                key={g.id}
                                type="button"
                                onClick={() => handleRestoreGrid(g)}
                                className="flex w-full items-center justify-between rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] px-2.5 py-1.5 text-left hover:border-primary/40 transition-colors"
                              >
                                <span className="min-w-0 truncate text-xs font-semibold text-primary">
                                  {g.seed} ({g.config.type})
                                </span>
                                <span className="shrink-0 font-mono text-[12px] text-[var(--text-muted)]">
                                  {g.width}×{g.height}
                                </span>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <p className="py-1 text-center text-[13px] text-[var(--text-muted)]">No saved grids yet</p>
                        )}
                      </SettingsSection>
                    </div>
                  ),
                },
                {
                  id: "layout",
                  label: "Layout",
                  icon: <LayoutGrid className="h-4 w-4" />,
                  content: (
                    <div className="space-y-3 pt-1">
                      <SettingsSection
                        title="Canvas Size"
                        onReset={() => {
                          handleApplyRatio(1080, 1080, "Square");
                          setIsAspectLocked(false);
                        }}
                      >
                        <div className="flex flex-wrap gap-1.5">
                          {ASPECT_RATIO_PRESETS.map((p) => {
                            const isActive = width === p.w && height === p.h;
                            return (
                              <button
                                key={p.label}
                                type="button"
                                onClick={() => handleApplyRatio(p.w, p.h, p.name)}
                                className={`rounded-lg border px-2 py-1 text-[13px] font-semibold transition-colors ${
                                  isActive
                                    ? "border-primary bg-primary/15 text-primary"
                                    : "border-[var(--card-border)] text-[var(--text-secondary)] hover:border-primary/40 hover:text-foreground"
                                }`}
                              >
                                {p.label}
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex items-end gap-1.5">
                          <div className="flex-1">
                            <NumberInput
                              label="Width"
                              value={Number(widthInput) || width}
                              min={1}
                              max={8192}
                              unit="px"
                              onChange={(v) => handleWidthChange(String(v))}
                            />
                          </div>
                          <IconButton
                            label={isAspectLocked ? "Unlock Aspect Ratio" : "Lock Aspect Ratio"}
                            active={isAspectLocked}
                            onClick={() => setIsAspectLocked((prev) => !prev)}
                          >
                            {isAspectLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                          </IconButton>
                          <div className="flex-1">
                            <NumberInput
                              label="Height"
                              value={Number(heightInput) || height}
                              min={1}
                              max={8192}
                              unit="px"
                              onChange={(v) => handleHeightChange(String(v))}
                            />
                          </div>
                          <IconButton label="Swap Width & Height" onClick={handleFlipOrientation}>
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                          </IconButton>
                        </div>
                      </SettingsSection>

                      <SettingsSection
                        title="Geometry & Tracks"
                        onReset={() => {
                          const d = createDefaultConfig(config.type, config.seed);
                          updateConfig("columns", d.columns);
                          updateConfig("rows", d.rows);
                          updateConfig("margin", d.margin);
                          updateConfig("gutter", d.gutter);
                        }}
                      >
                        <SliderRow
                          label="Columns"
                          value={config.columns}
                          min={1}
                          max={32}
                          step={1}
                          onChange={(val) => updateConfig("columns", val)}
                        />
                        <SliderRow
                          label="Rows"
                          value={config.rows}
                          min={1}
                          max={24}
                          step={1}
                          onChange={(val) => updateConfig("rows", val)}
                        />
                        <SliderRow
                          label="Margin"
                          value={config.margin}
                          min={0}
                          max={30}
                          step={1}
                          unit="%"
                          onChange={(val) => updateConfig("margin", val)}
                        />
                        <SliderRow
                          label="Gutter"
                          value={config.gutter}
                          min={0}
                          max={60}
                          step={2}
                          unit="px"
                          onChange={(val) => updateConfig("gutter", val)}
                        />
                      </SettingsSection>
                    </div>
                  ),
                },
                {
                  id: "effects",
                  label: "Effects",
                  icon: <Layers className="h-4 w-4" />,
                  content: (
                    <div className="space-y-3 pt-1">
                      <SettingsSection
                        title="Grid Overlays"
                        onReset={() => {
                          const d = createDefaultConfig(config.type, config.seed);
                          updateConfig("showColumns", d.showColumns);
                          updateConfig("showRows", d.showRows);
                          updateConfig("showMargins", d.showMargins);
                          updateConfig("showThirds", d.showThirds);
                          updateConfig("showFocal", d.showFocal);
                          updateConfig("showGoldenSpiral", d.showGoldenSpiral);
                          updateConfig("showFibonacciSpiral", d.showFibonacciSpiral);
                          updateConfig("showDiagonals", d.showDiagonals);
                          updateConfig("showBaseline", d.showBaseline);
                        }}
                      >
                        <ToggleRow label="Columns & Tracks" checked={config.showColumns} onChange={(v) => updateConfig("showColumns", v)} />
                        <ToggleRow label="Rows & Guides" checked={config.showRows} onChange={(v) => updateConfig("showRows", v)} />
                        <ToggleRow label="Margin Boundaries" checked={config.showMargins} onChange={(v) => updateConfig("showMargins", v)} />
                        <ToggleRow label="Rule of Thirds (3×3)" checked={config.showThirds} onChange={(v) => updateConfig("showThirds", v)} />
                        <ToggleRow label="Focal Target Point" checked={config.showFocal} onChange={(v) => updateConfig("showFocal", v)} />
                      </SettingsSection>

                      <SettingsSection title="Advanced" defaultOpen={false}>
                        <ToggleRow label="Golden Ratio Spiral (Phi)" checked={config.showGoldenSpiral} onChange={(v) => updateConfig("showGoldenSpiral", v)} />
                        <ToggleRow label="Fibonacci Spiral" checked={config.showFibonacciSpiral} onChange={(v) => updateConfig("showFibonacciSpiral", v)} />
                        <ToggleRow label="Dynamic Diagonals" checked={config.showDiagonals} onChange={(v) => updateConfig("showDiagonals", v)} />
                        <ToggleRow label="Typographic Baseline" checked={config.showBaseline} onChange={(v) => updateConfig("showBaseline", v)} />
                      </SettingsSection>
                    </div>
                  ),
                },
                {
                  id: "style",
                  label: "Style",
                  icon: <Palette className="h-4 w-4" />,
                  content: (
                    <div className="space-y-3 pt-1">
                      <SettingsSection
                        title="Color & Stroke"
                        onReset={() => {
                          const d = createDefaultConfig(config.type, config.seed);
                          updateConfig("gridColor", d.gridColor);
                          updateConfig("accentColor", d.accentColor);
                          updateConfig("bgColor", d.bgColor);
                          updateConfig("opacity", d.opacity);
                          updateConfig("lineWidth", d.lineWidth);
                          updateConfig("bgMode", d.bgMode);
                        }}
                      >
                        <div className="grid grid-cols-3 gap-1.5">
                          {GRID_COLOR_PALETTES.map((pal) => (
                            <button
                              key={pal.name}
                              type="button"
                              onClick={() => {
                                updateConfig("gridColor", pal.grid);
                                updateConfig("accentColor", pal.accent);
                                updateConfig("bgColor", pal.bg);
                              }}
                              className="flex items-center gap-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] px-2 py-1.5 text-left hover:border-primary/40 transition-colors"
                            >
                              <span
                                className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/20"
                                style={{ background: pal.grid }}
                              />
                              <span className="truncate text-[12px] font-semibold">{pal.name}</span>
                            </button>
                          ))}
                        </div>
                        <SegmentedToggle<BgMode>
                          options={([
                            { id: "dark", label: "Dark" },
                            { id: "transparent", label: "Clear" },
                            { id: "light", label: "Light" },
                          ] as const)}
                          value={config.bgMode}
                          onChange={(val) => updateConfig("bgMode", val)}
                          size="sm"
                          className="w-full"
                          ariaLabel="Canvas background"
                        />
                        <SliderRow
                          label="Opacity"
                          value={Math.round(config.opacity * 100)}
                          min={10}
                          max={100}
                          step={5}
                          unit="%"
                          onChange={(val) => updateConfig("opacity", val / 100)}
                        />
                        <SliderRow
                          label="Line Width"
                          value={config.lineWidth}
                          min={0.5}
                          max={5}
                          step={0.5}
                          unit="px"
                          onChange={(val) => updateConfig("lineWidth", val)}
                        />
                      </SettingsSection>
                    </div>
                  ),
                },
                {
                  id: "analyze",
                  label: "Analyze",
                  icon: <Activity className="h-4 w-4" />,
                  content: (
                    <div className="space-y-3 pt-1">
                      <SettingsSection title="Composition Score">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[var(--text-secondary)]">Overall Harmony</span>
                          <span className="rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 font-mono text-sm font-bold text-primary">
                            {scores.overallScore}%
                          </span>
                        </div>
                        <div className="space-y-2 pt-1">
                          <ScoreProgress label="Visual Hierarchy" value={scores.hierarchy} />
                          <ScoreProgress label="Golden Ratio (Phi)" value={scores.goldenMatch} accent />
                          <ScoreProgress label="Rule of Thirds" value={scores.thirdsMatch} />
                          <ScoreProgress label="Equilibrium / Balance" value={scores.balance} />
                          <ScoreProgress label="Alignment Rhythm" value={scores.alignment} />
                          <ScoreProgress label="Negative Space" value={scores.negativeSpace} />
                        </div>
                      </SettingsSection>

                      <SettingsSection title={`Blueprint · ${layoutBlueprint.name}`} defaultOpen={false}>
                        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{layoutBlueprint.summary}</p>
                        <ol className="space-y-1.5 border-t border-[var(--card-border)] pt-2">
                          {layoutBlueprint.rules.map((rule, index) => (
                            <li key={rule} className="flex gap-2 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                              <span className="font-mono font-semibold text-primary">0{index + 1}</span>
                              <span>{rule}</span>
                            </li>
                          ))}
                        </ol>
                        <div className="space-y-1 border-t border-[var(--card-border)] pt-2 text-[12px]">
                          {layoutBlueprint.zones.map((zone) => (
                            <div key={zone.label} className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-foreground">{zone.label}</span>
                              <span className="font-mono text-[var(--text-muted)]">
                                {zone.x}%, {zone.y}% · {zone.width}×{zone.height}%
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="border-t border-[var(--card-border)] pt-2 text-[12px] text-[var(--text-muted)]">
                          Focal: <span className="font-mono text-primary">{config.focalX}%, {config.focalY}%</span>
                          <span> · {focalPointIsAligned ? "centered on visual zone" : "custom"}</span>
                        </div>
                      </SettingsSection>
                    </div>
                  ),
                },
              ]}
            />
          </div>
        }
        canvas={
          mode === "generate" ? (
            <div className="flex flex-col items-center gap-3">
                {/* Scaled Responsive Canvas Box */}
                <div
                  ref={canvasFrameRef}
                  style={{
                    width: `${canvasDisplayWidth}px`,
                    height: `${canvasDisplayHeight}px`,
                    transform: `scale(${zoom})`,
                    transformOrigin: "center center",
                    transition: isDraggingFocal ? "none" : "transform 0.1s ease-out",
                  }}
                  className="relative shadow-2xl rounded-lg overflow-hidden shrink-0 flex items-center justify-center"
                >
                  <div className="absolute inset-0" dangerouslySetInnerHTML={{ __html: svgOutput }} />
                  {showLayoutGuides && (
                    <div className="absolute inset-0 pointer-events-none" aria-label={`${layoutBlueprint.name} content placement guide`}>
                      {layoutBlueprint.zones.map((zone) => {
                        const zoneStyle = zone.kind === "visual"
                          ? "border-[#f5c451]/80 bg-[#f5c451]/[0.07] text-[#f5c451]"
                          : zone.kind === "action"
                            ? "border-white/70 bg-white/[0.09] text-white"
                            : "border-[#27e39a]/80 bg-[#27e39a]/[0.07] text-[#27e39a]";
                        return (
                          <div
                            key={zone.label}
                            className={`absolute rounded-sm border border-dashed ${zoneStyle}`}
                            style={{ left: `${zone.x}%`, top: `${zone.y}%`, width: `${zone.width}%`, height: `${zone.height}%` }}
                          >
                            <span className="absolute left-1 top-1 rounded-sm bg-black/75 px-1 py-0.5 text-[12px] font-extrabold leading-none tracking-wide">
                              {zone.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 studio-mono text-[12px] text-[var(--s-on-surface-variant)]">
                <span>Focal {config.focalX}% / {config.focalY}%</span>
                <span>Margins {config.margin}%</span>
                <span>Gutters {config.gutter}px</span>
                <button type="button" onClick={handleSaveGrid} className="studio-hbtn">Save Preset</button>
                <label className="flex cursor-pointer items-center gap-1.5" title="Export PNG with a transparent background">
                  <input type="checkbox" checked={transparentPng} onChange={(event) => setTransparentPng(event.target.checked)} className="accent-[var(--primary)]" />
                  Transparent PNG
                </label>
              </div>
            </div>
          ) : (
<div className={`w-full space-y-4 ${referenceImg ? "max-w-5xl rounded-[12px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] p-5" : ""}`}>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handleUploadReference(e.target.files[0])}
              />

              {referenceImg ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-extrabold text-sm text-foreground">
                        Image Composition Analyzer
                      </h3>
                      <p className="text-xs text-foreground/50">
                        {width} × {height} px · Aspect Ratio: {analysis?.aspectRatio}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={refBlendMode}
                        onChange={(e) => setRefBlendMode(e.target.value as "screen" | "multiply" | "overlay" | "normal")}
                        className="!h-8 !px-2.5 !rounded-lg !bg-foreground/[0.06] !border !border-foreground/10 !text-xs !font-bold"
                      >
                        <option value="screen">Blend: Screen</option>
                        <option value="overlay">Blend: Overlay</option>
                        <option value="multiply">Blend: Multiply</option>
                        <option value="normal">Blend: Normal</option>
                      </select>
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-xl border border-primary/30 bg-primary/10 text-primary text-xs font-bold hover:bg-primary/20 transition-all"
                      >
                        Replace Image
                      </button>
                    </div>
                  </div>

                  {/* Overlaid Image Viewport */}
                  <div className="relative flex min-h-[540px] max-h-[680px] items-center justify-center overflow-hidden rounded-2xl bg-black/40 p-4 border border-foreground/10">
                    <img
                      src={referenceImg}
                      alt="Uploaded Reference"
                      className="max-h-[620px] max-w-full object-contain rounded-lg shadow-xl"
                    />
                    <div
                      className="pointer-events-none absolute inset-4 flex items-center justify-center"
                      style={{
                        mixBlendMode: refBlendMode,
                        opacity: refGridOpacity,
                      }}
                      dangerouslySetInnerHTML={{ __html: svgOutput }}
                    />
                  </div>

                  {/* Recommendations */}
                  {analysis && (
                    <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 space-y-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5" /> AI Composition Feedback
                      </span>
                      <p className="text-xs font-semibold text-foreground/90">
                        Dominant Structure: <b className="text-primary">{analysis.dominantComposition}</b>
                      </p>
                      <ul className="text-xs text-foreground/70 space-y-1 list-disc pl-4">
                        {analysis.recommendations.map((rec, i) => (
                          <li key={i}>{rec}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                /* Dropzone placeholder */
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => { event.preventDefault(); const file = event.dataTransfer.files[0]; if (file) void handleUploadReference(file); }}
                  className="studio-empty-preview flex min-h-[min(62vh,560px)] w-full cursor-pointer flex-col items-center justify-center p-8 text-center transition-colors"
                >
                  <Upload className="mb-3 h-9 w-9 text-primary" />
                  <h3 className="text-sm font-semibold text-[var(--s-on-surface)]">Upload or drop an image</h3>
                  <p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">PNG · JPG · WebP · SVG</p>
                </div>
              )}
            </div>
          )
        }
      />

      {/* 3. CSS & TAILWIND CODE MODAL */}
      <AnimatePresence>
        {showCodeModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-2xl rounded-3xl border border-primary/30 bg-[var(--card-bg)] p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Code className="h-5 w-5 text-primary" />
                  <h3 className="font-extrabold text-base text-foreground">
                    CSS Grid & Tailwind Code Exporter
                  </h3>
                </div>
                <button
                  onClick={() => setShowCodeModal(false)}
                  className="p-1 rounded-lg hover:bg-foreground/10 text-foreground/60"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Standard CSS */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold text-foreground/70">
                  <span>Standard CSS Grid</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(codeSnippets.css);
                      notify("CSS copied!");
                    }}
                    className="text-primary hover:underline flex items-center gap-1"
                  >
                    <Copy className="h-3 w-3" /> Copy CSS
                  </button>
                </div>
                <pre className="p-3.5 rounded-xl bg-black/60 border border-foreground/10 font-mono text-xs text-primary/90 overflow-x-auto">
                  {codeSnippets.css}
                </pre>
              </div>

              {/* Tailwind CSS */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold text-foreground/70">
                  <span>Tailwind CSS Framework</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(codeSnippets.tailwind);
                      notify("Tailwind code copied!");
                    }}
                    className="text-primary hover:underline flex items-center gap-1"
                  >
                    <Copy className="h-3 w-3" /> Copy Tailwind
                  </button>
                </div>
                <pre className="p-3.5 rounded-xl bg-black/60 border border-foreground/10 font-mono text-xs text-primary/90 overflow-x-auto">
                  {codeSnippets.tailwind}
                </pre>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* TOAST POPUP */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-2xl bg-foreground text-background px-4 py-2.5 text-xs font-extrabold shadow-2xl flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" /> {toast}
        </div>
      )}

    </>
  );
}

function ScoreProgress({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs font-bold">
        <span className={accent ? "text-[#f5c451]" : "text-foreground/70"}>{label}</span>
        <span className={accent ? "text-[#f5c451] font-mono" : "text-primary font-mono"}>{value}%</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-foreground/10 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${accent ? "bg-[#f5c451]" : "bg-primary"}`}
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}
