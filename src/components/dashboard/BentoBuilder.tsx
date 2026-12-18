"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import * as htmlToImage from 'html-to-image';
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import { itemId, payForDownload } from "@/lib/feature-credits";
import {
  type BrandLogo,
  type BrandTheme,
  type CellContent,
  CELL_CONTENT_OPTIONS,
  SVG_DEFS,
  autoAssignContent,
  cellBackground,
  cellContentSvg,
  typeSpecimenSvg,
  deriveTheme,
  extractLogoColors,
  readFileAsDataUrl,
  readableOn,
  luminance,
  boardInk,
  boardSwatches,
  BOARD_FONT,
} from "./bentoLogo";
import { ensureLockupFonts } from "./lockupType";
import { IconButton, SettingsSearch, SettingsSection, SliderRow, TabbedPanel, type SettingsSearchItem, type TabbedPanelTab } from "@/components/ui/SettingsKit";
import { LayoutGrid, Move, RotateCcw, SlidersHorizontal } from "@/components/ui/kit-icons";
import StudioWorkspace, { StudioActiveContext } from "@/components/studio/StudioWorkspace";
import LogoGridView from "./LogoGridView";
import { isAutosaveEnabled } from "@/lib/studio-prefs";
import IconAuditView from "./IconAuditView";
import LockupView from "./LockupView";
import GridMakerView from "./GridMakerView";
import ExportKitView from "./ExportKitView";
import PatternView from "./PatternView";
import GuidelinesView from "./GuidelinesView";
import GridRevealView from "./GridRevealView";
import InflateView from "./InflateView";
import { useParsedLogo } from "@/lib/logo-construction/useParsedLogo";
import { initialDetect, initialRender } from "@/lib/logo-construction/presets";
import { analyzeParts, logoToDataUrl, subsetLogo, type PartRole } from "@/lib/logo-construction/parts";
import { iconShapeIndexes, whiteLogoUrl, type IconFocus } from "@/lib/logo-construction/icon-focus";
import type { ParsedLogo } from "@/lib/logo-construction/engine";
import { suggestFonts } from "@/lib/logo-construction/font-match";
import { inlineSvgImages } from '@/lib/inline-svg-images';
import IconFocusPicker from "./IconFocusPicker";
import {
  type DetectOptions,
  type RenderOptions,
  DEFAULT_DETECT,
  DEFAULT_RENDER,
  detectConstruction,
  renderConstructionSvg,
  svgToDataUrl,
} from "@/lib/logo-construction/engine";

const STORAGE_KEY = "bento_layout_v6_pro";

type StudioMode = "bento" | "grid" | "maker" | "icons" | "lockup" | "export" | "pattern" | "guide" | "reveal" | "inflate";

interface WidgetInstance {
  id: string;
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  content?: CellContent;
}

const APPLE_PRESET: WidgetInstance[] = [
  { id: 'left-1', type: 'empty-light', x: 0, y: 0, w: 1, h: 2 },
  { id: 'left-2', type: 'empty-med', x: 0, y: 2, w: 1, h: 1 },
  { id: 'center-1', type: 'empty-dark', x: 1, y: 0, w: 2, h: 2 },
  { id: 'bottom-1', type: 'empty-light', x: 1, y: 2, w: 1, h: 1 },
  { id: 'bottom-2', type: 'empty-med', x: 2, y: 2, w: 1, h: 1 },
  { id: 'right-1', type: 'empty-dark', x: 3, y: 0, w: 1, h: 3 },
];

// PiixGrid-style client presentation board: big lockup, app icons, pencil sketch,
// stacked mini lockup, swatches and a type specimen on a brand-coloured frame.
const BRAND_BOARD: WidgetInstance[] = [
  { id: 'bb-lockup', type: 'empty-light', x: 0, y: 0, w: 3, h: 2, content: 'lockup' },
  { id: 'bb-icons', type: 'empty-light', x: 3, y: 0, w: 1, h: 1, content: 'icons' },
  { id: 'bb-sketch', type: 'empty-light', x: 3, y: 1, w: 1, h: 1, content: 'sketch' },
  { id: 'bb-logo', type: 'empty-light', x: 0, y: 2, w: 1, h: 1, content: 'logo' },
  { id: 'bb-swatches', type: 'empty-light', x: 1, y: 2, w: 2, h: 1, content: 'swatches' },
  { id: 'bb-type', type: 'empty-light', x: 3, y: 2, w: 1, h: 1, content: 'type' },
];

const BRAND_BOARD_SETTINGS = { canvasWidth: 880, canvasHeight: 600, cols: 4, rows: 3, gap: 14, margins: 18, radius: 18 };

const GRID_STYLES = [
  "Bento", "Uniform", "Abstract", "Mondrian", "Fibonacci",
  "Recursive", "Masonry", "Mosaic", "Partition", "Rectangles"
];

const COLORS = {
  light: 'var(--neutral-800)',
  med: 'var(--neutral-700)',
  dark: 'var(--neutral-600)',
  accent: 'var(--primary)'
};

function adjustLayoutForGridSize(currentWidgets: WidgetInstance[], newCols: number, newRows: number): WidgetInstance[] {
  const adjustedWidgets = currentWidgets
    .filter(w => w.x < newCols && w.y < newRows)
    .map(w => ({
      ...w,
      w: Math.min(w.w, newCols - w.x),
      h: Math.min(w.h, newRows - w.y)
    }));

  const occupied = Array.from({ length: newRows }, () => Array(newCols).fill(false));
  adjustedWidgets.forEach(w => {
    for (let y = w.y; y < w.y + w.h; y++) {
      for (let x = w.x; x < w.x + w.w; x++) {
        if (y < newRows && x < newCols) occupied[y][x] = true;
      }
    }
  });

  const types = ['empty-light', 'empty-med', 'empty-dark'];
  let idCounter = Date.now();
  const newWidgets: WidgetInstance[] = [];

  for (let y = 0; y < newRows; y++) {
    for (let x = 0; x < newCols; x++) {
      if (!occupied[y][x]) {
        newWidgets.push({
          id: `w-auto-${idCounter++}-${x}-${y}`,
          type: types[Math.floor(Math.random() * types.length)],
          x, y, w: 1, h: 1
        });
      }
    }
  }

  return [...adjustedWidgets, ...newWidgets];
}

interface BentoSettings {
  canvasWidth: number;
  canvasHeight: number;
  cols: number;
  rows: number;
  gap: number;
  margins: number;
  radius: number;
  complexity: number;
  hBias: number;
  maxColSpan: number;
  maxRowSpan: number;
  gridStyle: string;
}

const DEFAULT_SETTINGS: BentoSettings = {
  canvasWidth: 400,
  canvasHeight: 300,
  cols: 4,
  rows: 3,
  gap: 8,
  margins: 20,
  radius: 8,
  complexity: 46,
  hBias: 46,
  maxColSpan: 4,
  maxRowSpan: 4,
  gridStyle: "Bento"
};

export default function BentoBuilder({ active = true }: { active?: boolean }) {
  const [widgets, setWidgets] = useState<WidgetInstance[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  
  // Merge state for Drag-to-Fill
  const [mergeSourceId, setMergeSourceId] = useState<string | null>(null);
  const [mergeTargetCell, setMergeTargetCell] = useState<{x: number, y: number} | null>(null);

  const [settings, setSettings] = useState<BentoSettings>(DEFAULT_SETTINGS);

  const [logo, setLogo] = useState<BrandLogo | null>(null);
  const [brandName, setBrandName] = useState("Brand");
  const [logoError, setLogoError] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const theme = useMemo(() => (logo ? deriveTheme(logo.colors) : null), [logo]);
  const [mode, setMode] = useState<StudioMode>("bento");
  const [detect, setDetect] = useState<DetectOptions>(initialDetect);
  const [gridRender, setGridRender] = useState<RenderOptions>(initialRender);
  const { parsed: parsedFull, status: parseStatus, error: parseError } = useParsedLogo(logo?.src);

  // Symbol vs lettering. Grids, patterns and app icons use the symbol only.
  const [partOverrides, setPartOverrides] = useState<Record<number, PartRole>>({});
  const logoSrc = logo?.src;
  useEffect(() => { setPartOverrides({}); }, [logoSrc]);
  const parts = useMemo(() => (parsedFull ? analyzeParts(parsedFull, partOverrides) : null), [parsedFull, partOverrides]);
  const parsedLogo = parts?.mark ?? parsedFull;
  // Vector versions of the logo (raster uploads are traced), split into symbol / lettering.
  const [iconFocus, setIconFocus] = useState<IconFocus>({ kind: "auto" });
  useEffect(() => { setIconFocus({ kind: "auto" }); }, [logoSrc]);
  const iconIdx = useMemo(() => (parsedFull ? iconShapeIndexes(parsedFull, parts, iconFocus) : []), [parsedFull, parts, iconFocus]);
  const fullSrcForPicker = useMemo(() => (parsedFull ? logoToDataUrl(parsedFull) : null), [parsedFull]);
  const markLogo = useMemo<BrandLogo | null>(() => {
    if (!logo) return null;
    if (!parsedFull) return logo;
    const isSvg = logo.src.startsWith("data:image/svg");
    const split = !!(parts && parts.mark && parts.hasText);
    // keep the uploaded file untouched wherever possible (colours, gradients, effects)
    const src = split && parts?.mark ? logoToDataUrl(parts.mark) : logo.src;
    const iconParsed = iconIdx.length ? subsetLogo(parsedFull, iconIdx) : null;
    const wholeIcon = !iconParsed || iconIdx.length === parsedFull.shapes.length;
    return {
      ...logo,
      src,
      full: split ? (isSvg ? logo.src : logoToDataUrl(parsedFull)) : undefined,
      text: split && parts?.text ? logoToDataUrl(parts.text) : undefined,
      textWhite: split && parts?.text ? whiteLogoUrl(parts.text) : undefined,
      icon: wholeIcon ? src : logoToDataUrl(iconParsed as ParsedLogo),
      iconWhite: whiteLogoUrl(wholeIcon ? ((split && parts?.mark) || parsedFull) : (iconParsed as ParsedLogo)),
      srcWhite: whiteLogoUrl((split && parts?.mark) || parsedFull),
      font: suggestFonts(split ? parts?.text ?? null : subsetLogo(parsedFull, parsedFull.shapes.map((_, i) => i).filter((i) => !iconIdx.includes(i))) ?? parsedFull, logo.name + brandName),
    };
  }, [logo, parts, parsedFull, iconIdx, brandName]);

  // Construction drawing used inside bento cells (same settings as the Logo Grid view).
  const constructionSrc = useMemo(() => {
    if (!parsedLogo) return null;
    const cellRender: RenderOptions = {
      ...gridRender,
      background: "transparent",
      logoDisplay: gridRender.logoDisplay === "hidden" ? "hidden" : "faded",
      layers: { ...gridRender.layers, clearspace: false },
    };
    return svgToDataUrl(renderConstructionSvg(parsedLogo, detectConstruction(parsedLogo, detect), cellRender));
  }, [parsedLogo, detect, gridRender]);

  // Hand-drawn pencil construction sheet used by the "Pencil sketch" cell.
  const sketchSrc = useMemo(() => {
    if (!parsedLogo) return null;
    const sketchRender: RenderOptions = {
      ...gridRender,
      style: "pencil",
      background: "transparent",
      logoDisplay: "faded",
      layers: { ...gridRender.layers, clearspace: false, anchors: false, handles: false, diagonals: false },
    };
    return svgToDataUrl(renderConstructionSvg(parsedLogo, detectConstruction(parsedLogo, detect), sketchRender));
  }, [parsedLogo, detect, gridRender]);

  const applyBrandBoard = () => {
    setSettings((prev) => ({ ...prev, ...BRAND_BOARD_SETTINGS }));
    setWidgets(BRAND_BOARD.map((w) => ({ ...w })));
    setSelectedId(null);
  };

  useEffect(() => { ensureLockupFonts(); }, []);

  const withAutoContent = (list: WidgetInstance[]) => {
    const assigned = autoAssignContent(list);
    return list.map((w) => ({ ...w, content: assigned.get(w.id) ?? "empty" }));
  };

  const handleLogoUpload = async (file: File) => {
    setLogoError(null);
    if (!/^image\/(svg\+xml|png|jpe?g|webp)$/.test(file.type)) {
      setLogoError("Use an SVG, PNG, JPG or WebP file.");
      return;
    }
    try {
      const src = await readFileAsDataUrl(file);
      const colors = await extractLogoColors(src);
      setLogo({ src, name: file.name, colors });
      if (brandName === "Brand") {
        const base = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
        if (base) setBrandName(base.charAt(0).toUpperCase() + base.slice(1));
      }
      if (!logo) applyBrandBoard();
      else setWidgets((prev) => withAutoContent(prev));
    } catch {
      setLogoError("Could not read this file.");
    }
  };

  const setCellContent = (id: string, content: CellContent) => {
    setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, content } : w)));
  };

  const [bentoTab, setBentoTab] = useState<"layout" | "position" | "customize">("layout");

  const isEditing = true;
  const [zoom, setZoom] = useState(1);
  const gridRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    setMounted(true);
    const saved = isAutosaveEnabled() ? localStorage.getItem(STORAGE_KEY) : null;
    if (saved) {
      try {
        const data = JSON.parse(saved);
        setWidgets(data.widgets || APPLE_PRESET);
        if (data.settings) setSettings(prev => ({ ...prev, ...data.settings }));
      } catch { setWidgets([...APPLE_PRESET]); }
    } else { setWidgets([...APPLE_PRESET]); }
  }, []);

  const updateSetting = <K extends keyof BentoSettings>(key: K, value: BentoSettings[K]) => {
    if (key === 'cols' || key === 'rows') {
      const newCols = key === 'cols' ? (value as number) : settings.cols;
      const newRows = key === 'rows' ? (value as number) : settings.rows;
      setWidgets(prev => adjustLayoutForGridSize(prev, newCols, newRows));
    } else if (['complexity', 'hBias', 'maxColSpan', 'maxRowSpan', 'gridStyle'].includes(key)) {
      const activeSettings = { ...settings, [key]: value };
      generateRandomGrid(activeSettings);
    }
    setSettings(prev => ({ ...prev, [key]: value }));
  };


  const generateRandomGrid = (overrideSettings?: typeof settings) => {
    const activeSettings = overrideSettings || settings;
    const { cols, rows, maxColSpan, maxRowSpan, complexity, hBias, gridStyle } = activeSettings;
    const newWidgets: WidgetInstance[] = [];
    const grid: boolean[][] = Array.from({ length: rows }, () => Array(cols).fill(false));
    
    const occupies = (x: number, y: number, w: number, h: number) => {
      if (x + w > cols || y + h > rows) return true;
      for (let i = y; i < y + h; i++) for (let j = x; j < x + w; j++) if (grid[i][j]) return true;
      return false;
    };
    
    const mark = (x: number, y: number, w: number, h: number) => {
      for (let i = y; i < y + h; i++) for (let j = x; j < x + w; j++) grid[i][j] = true;
    };
    
    const types = ['empty-light', 'empty-med', 'empty-dark'];
    let idCounter = 0;
    
    const getRandomType = () => types[Math.floor(Math.random() * types.length)];

    // ALGORITHM DISPATCHER
    const generateByStyle = () => {
      switch (gridStyle) {
        case "Uniform":
           for (let y = 0; y < rows; y++) {
             for (let x = 0; x < cols; x++) {
               newWidgets.push({ id: `unif-${idCounter++}`, type: getRandomType(), x, y, w: 1, h: 1 });
             }
           }
           break;

        case "Masonry":
          for (let x = 0; x < cols; x++) {
            let y = 0;
            while (y < rows) {
              const h = Math.min(rows - y, Math.floor(Math.random() * maxRowSpan) + 1);
              newWidgets.push({ id: `mas-${idCounter++}`, type: getRandomType(), x, y, w: 1, h });
              y += h;
            }
          }
          break;

        case "Mosaic":
          for (let y = 0; y < rows; y++) {
            let x = 0;
            while (x < cols) {
              const w = Math.min(cols - x, Math.floor(Math.random() * maxColSpan) + 1);
              newWidgets.push({ id: `mos-${idCounter++}`, type: getRandomType(), x, y, w, h: 1 });
              x += w;
            }
          }
          break;

        case "Fibonacci":
          // Simple spiral filling for grid
          let fx = 0, fy = 0, fw = cols, fh = rows;
          while (fw > 0 && fh > 0) {
              // Top row
              for (let i = 0; i < fw; i++) if (!grid[fy][fx+i]) { newWidgets.push({ id: `f-${idCounter++}`, type: getRandomType(), x: fx+i, y: fy, w: 1, h: 1 }); grid[fy][fx+i] = true; }
              fy++; fh--; if (fh <= 0) break;
              // Right col
              for (let i = 0; i < fh; i++) if (!grid[fy+i][fx+fw-1]) { newWidgets.push({ id: `f-${idCounter++}`, type: getRandomType(), x: fx+fw-1, y: fy+i, w: 1, h: 1 }); grid[fy+i][fx+fw-1] = true; }
              fw--; if (fw <= 0) break;
              // Bottom row
              for (let i = fw-1; i >= 0; i--) if (!grid[fy+fh-1][fx+i]) { newWidgets.push({ id: `f-${idCounter++}`, type: getRandomType(), x: fx+i, y: fy+fh-1, w: 1, h: 1 }); grid[fy+fh-1][fx+i] = true; }
              fh--; if (fh <= 0) break;
              // Left col
              for (let i = fh-1; i >= 0; i--) if (!grid[fy+i][fx]) { newWidgets.push({ id: `f-${idCounter++}`, type: getRandomType(), x: fx, y: fy+i, w: 1, h: 1 }); grid[fy+i][fx] = true; }
              fx++; fw--;
          }
          break;

        case "Recursive":
          const split = (sx: number, sy: number, sw: number, sh: number, depth: number) => {
            if (depth > 3 || (sw <= 1 && sh <= 1) || (depth > 1 && Math.random() > 0.7)) {
              if (sw > 0 && sh > 0) newWidgets.push({ id: `rec-${idCounter++}`, type: getRandomType(), x: sx, y: sy, w: sw, h: sh });
              return;
            }
            if (sw > sh) {
              const mid = Math.floor(sw / 2) || 1;
              split(sx, sy, mid, sh, depth + 1);
              split(sx + mid, sy, sw - mid, sh, depth + 1);
            } else {
              const mid = Math.floor(sh / 2) || 1;
              split(sx, sy, sw, mid, depth + 1);
              split(sx, sy + mid, sw, sh - mid, depth + 1);
            }
          };
          split(0, 0, cols, rows, 0);
          break;

        case "Partition":
          const part = (sx: number, sy: number, sw: number, sh: number, depth: number) => {
            if (depth > 4 || (sw <= 1 && sh <= 1) || (depth > 1 && Math.random() > 0.6)) {
              if (sw > 0 && sh > 0) newWidgets.push({ id: `p-${idCounter++}`, type: getRandomType(), x: sx, y: sy, w: sw, h: sh });
              return;
            }
            if (Math.random() > 0.5 && sw > 1) {
              const mid = Math.floor(Math.random() * (sw - 1)) + 1;
              part(sx, sy, mid, sh, depth + 1);
              part(sx + mid, sy, sw - mid, sh, depth + 1);
            } else if (sh > 1) {
              const mid = Math.floor(Math.random() * (sh - 1)) + 1;
              part(sx, sy, sw, mid, depth + 1);
              part(sx, sy + mid, sw, sh - mid, depth + 1);
            } else {
              newWidgets.push({ id: `p-${idCounter++}`, type: getRandomType(), x: sx, y: sy, w: sw, h: sh });
            }
          };
          part(0, 0, cols, rows, 0);
          break;

        case "Rectangles":
           for (let y = 0; y < rows; y++) {
             for (let x = 0; x < cols; x++) {
               if (!grid[y][x]) {
                 let w = 1, h = 1;
                 if (Math.random() > 0.5 && x + 1 < cols && !grid[y][x+1]) w = 2;
                 else if (y + 1 < rows && !grid[y+1][x]) h = 2;
                 newWidgets.push({ id: `rect-${idCounter++}`, type: getRandomType(), x, y, w, h });
                 mark(x, y, w, h);
               }
             }
           }
           break;

        default: // Default Bento/Abstract Logic with variable complexities
          for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
              if (!grid[y][x]) {
                let w = 1, h = 1;
                const roll = Math.random();
                
                // Adjust probabilities based on style
                let largeProb = 1 - (complexity / 110);
                if (gridStyle === "Mondrian") largeProb = 0.9;
                if (gridStyle === "Abstract") largeProb = 0.1;

                if (roll < largeProb) {
                  let maxW = 1; while (x + maxW <= cols && !occupies(x, y, maxW, 1) && maxW <= maxColSpan) maxW++; maxW--;
                  let maxH = 1; while (y + maxH <= rows && !occupies(x, y, 1, maxH) && maxH <= maxRowSpan) maxH++; maxH--;
                  
                  const horizBias = gridStyle === "Partition" ? (Math.random() < 0.5 ? 100 : 0) : hBias;
                  
                  if (Math.random() < (horizBias/100) && maxW > 1) {
                    w = Math.min(maxW, Math.floor(Math.random() * maxW) + 1);
                    h = Math.min(maxH, gridStyle === "Mondrian" ? Math.floor(Math.random() * maxH) + 1 : 1);
                  } else if (maxH > 1) {
                    h = Math.min(maxH, Math.floor(Math.random() * maxH) + 1);
                    w = Math.min(maxW, gridStyle === "Mondrian" ? Math.floor(Math.random() * maxW) + 1 : 1);
                  }
                }
                
                while (w > 1 || h > 1) {
                   if (!occupies(x, y, w, h)) break;
                   if (w > h) w--; else h--;
                }
                
                newWidgets.push({ id: `gen-${idCounter++}-${Date.now()}`, type: getRandomType(), x, y, w, h });
                mark(x, y, w, h);
              }
            }
          }
      }
    };

    generateByStyle();
    setWidgets(logo ? withAutoContent(newWidgets) : newWidgets);
  };

  useEffect(() => {
    if (!active) return;
    const workspace = workspaceRef.current;
    if (!workspace) return;

    const handleWorkspaceWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      setZoom(prev => Math.min(Math.max(prev + delta, 0.2), 3));
    };

    workspace.addEventListener('wheel', handleWorkspaceWheel, { passive: false });
    return () => workspace.removeEventListener('wheel', handleWorkspaceWheel);
  }, [active, mode]);

  const exportLayout = async (format: 'png' | 'jpg' | 'svg') => {
    if (!gridRef.current) return;
    if (!(await payForDownload("bento_generation", [itemId("bento", generateCleanSvg())]))) return;
    setIsExporting(true);
    try {
      let dataUrl = '';
      const isDark = document.documentElement.classList.contains('dark');
      const currentBg = theme ? theme.primary : isDark ? '#090D16' : '#00E5FF';
      if (format === 'png') {
        const options = { backgroundColor: currentBg, style: { transform: 'scale(1)', borderRadius: '0' } };
        dataUrl = await htmlToImage.toPng(gridRef.current, options);
      } else if (format === 'jpg') {
        const options = { backgroundColor: currentBg, style: { transform: 'scale(1)', borderRadius: '0' } };
        dataUrl = await htmlToImage.toJpeg(gridRef.current, { ...options, quality: 0.95 });
      } else if (format === 'svg') {
        // Generate proper Illustrator-compatible SVG
        dataUrl = generateCleanSvg();
      }
      const link = document.createElement('a'); link.download = `bento-layout-${Date.now()}.${format}`; link.href = dataUrl; link.click();
    } catch { alert('Export failed.'); } finally { setIsExporting(false); }
  };

  // Generate clean SVG that Adobe Illustrator can open properly
  const generateCleanSvg = () => {
    const { canvasWidth, canvasHeight, margins, gap, radius, cols, rows } = settings;
    const colWidth = (canvasWidth - 2 * margins - (cols - 1) * gap) / cols;
    const rowHeightVal = (canvasHeight - 2 * margins - (rows - 1) * gap) / rows;

    const isDark = document.documentElement.classList.contains('dark');
    const primaryColor = isDark ? '#00E5FF' : '#090D16';
    const bgColor = theme ? theme.primary : isDark ? '#090D16' : '#00E5FF';

    const colorMap: Record<string, string> = {
      'empty-light': isDark ? 'rgba(0, 229, 255, 0.1)' : 'rgba(9, 13, 22, 0.1)',
      'empty-med': isDark ? 'rgba(0, 229, 255, 0.2)' : 'rgba(9, 13, 22, 0.2)',
      'empty-dark': isDark ? 'rgba(0, 229, 255, 0.4)' : 'rgba(9, 13, 22, 0.4)'
    };

    // Build SVG rectangles for each widget
    const rectangles = widgets.map(w => {
      const x = margins + w.x * (colWidth + gap);
      const y = margins + w.y * (rowHeightVal + gap);
      const width = w.w * colWidth + (w.w - 1) * gap;
      const height = w.h * rowHeightVal + (w.h - 1) * gap;
      const content = w.content ?? 'empty';
      const fill = logo && theme ? cellBackground(content, w.type, theme) : (colorMap[w.type] || primaryColor);
      const rect = `    <rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${width.toFixed(2)}" height="${height.toFixed(2)}" rx="${radius}" ry="${radius}" fill="${fill}" />`;
      if (!logo || !theme || content === 'empty') return rect;
      return `${rect}\n    ${cellContentSvg(w.id, content, { x, y, width, height, radius }, markLogo ?? logo, theme, brandName, constructionSrc, sketchSrc)}`;
    }).join('\n');

    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${canvasWidth}" height="${canvasHeight}" viewBox="0 0 ${canvasWidth} ${canvasHeight}">
  <title>Bento Layout</title>
  <defs>
${SVG_DEFS}
    <style>@import url('https://fonts.googleapis.com/css2?family=Sora:wght@400..800&amp;family=Inter:wght@400..800&amp;family=Manrope:wght@400..800&amp;family=DM+Sans:wght@400..800&amp;family=Space+Grotesk:wght@400..700&amp;family=Montserrat:wght@400..800&amp;family=Poppins:wght@400;500;600;700;800&amp;family=Playfair+Display:wght@400..800&amp;display=swap');</style>
  </defs>
  <rect x="0" y="0" width="${canvasWidth}" height="${canvasHeight}" fill="${bgColor}" />
${rectangles}
</svg>`;

    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(inlineSvgImages(svg));
  };

  const rowHeight = useMemo(() => {
    const { canvasHeight, rows, gap, margins } = settings;
    return Math.max(1, (canvasHeight - (margins * 2) - (gap * (rows - 1))) / rows);
  }, [settings]);

  const getGridCoords = useCallback((clientX: number, clientY: number) => {
    if (!gridRef.current) return null;
    const rect = gridRef.current.getBoundingClientRect();
    const scaleX = settings.canvasWidth / rect.width;
    const scaleY = settings.canvasHeight / rect.height;
    const x = (clientX - rect.left) * scaleX - settings.margins;
    const y = (clientY - rect.top) * scaleY - settings.margins;
    
    const colWidth = (settings.canvasWidth - 2 * settings.margins - (settings.cols - 1) * settings.gap) / settings.cols;
    
    const gridX = Math.floor(x / (colWidth + settings.gap));
    const gridY = Math.floor(y / (rowHeight + settings.gap));
    
    return {
      x: Math.max(0, Math.min(gridX, settings.cols - 1)),
      y: Math.max(0, Math.min(gridY, settings.rows - 1))
    };
  }, [settings, rowHeight]);

  const mergeWidgetsArea = useCallback((sourceId: string, currentCell: {x: number, y: number}) => {
    setWidgets(prev => {
      const source = prev.find(w => w.id === sourceId);
      if (!source) return prev;

      const newX = Math.min(source.x, currentCell.x);
      const newY = Math.min(source.y, currentCell.y);
      const newW = Math.max(source.x + source.w, currentCell.x + 1) - newX;
      const newH = Math.max(source.y + source.h, currentCell.y + 1) - newY;

      const merged: WidgetInstance = {
        ...source,
        x: newX,
        y: newY, 
        w: newW, 
        h: newH 
      };

      const overlaps = (w: WidgetInstance) => {
        if (w.id === source.id) return false;
        return !(w.x >= newX + newW || w.x + w.w <= newX || w.y >= newY + newH || w.y + w.h <= newY);
      };

      const filtered = prev.filter(w => w.id !== source.id && !overlaps(w));
      return [...filtered, merged];
    });
  }, []);

  const mergeSourceIdRef = useRef<string | null>(null);
  const mergeTargetCellRef = useRef<{x: number, y: number} | null>(null);

  useEffect(() => {
    if (!active) return;
    const handleGlobalPointerMove = (e: PointerEvent) => {
      if (mergeSourceIdRef.current) {
        const cell = getGridCoords(e.clientX, e.clientY);
        if (cell) {
          mergeTargetCellRef.current = cell;
          setMergeTargetCell(cell);
        }
      }
    };

    const handleGlobalPointerUp = () => {
      if (mergeSourceIdRef.current && mergeTargetCellRef.current) {
        mergeWidgetsArea(mergeSourceIdRef.current, mergeTargetCellRef.current);
      }
      mergeSourceIdRef.current = null;
      mergeTargetCellRef.current = null;
      setMergeSourceId(null);
      setMergeTargetCell(null);
    };

    window.addEventListener('pointermove', handleGlobalPointerMove);
    window.addEventListener('pointerup', handleGlobalPointerUp);
    return () => {
      window.removeEventListener('pointermove', handleGlobalPointerMove);
      window.removeEventListener('pointerup', handleGlobalPointerUp);
    };
  }, [active, getGridCoords, mergeWidgetsArea]);

  const previewRect = useMemo(() => {
    if (!mergeSourceId || !mergeTargetCell) return null;
    const source = widgets.find(w => w.id === mergeSourceId);
    if (!source) return null;

    const newX = Math.min(source.x, mergeTargetCell.x);
    const newY = Math.min(source.y, mergeTargetCell.y);
    const newW = Math.max(source.x + source.w, mergeTargetCell.x + 1) - newX;
    const newH = Math.max(source.y + source.h, mergeTargetCell.y + 1) - newY;

    const colWidth = (settings.canvasWidth - 2 * settings.margins - (settings.cols - 1) * settings.gap) / settings.cols;
    
    return {
      left: settings.margins + newX * (colWidth + settings.gap),
      top: settings.margins + newY * (rowHeight + settings.gap),
      width: newW * colWidth + (newW - 1) * settings.gap,
      height: newH * rowHeight + (newH - 1) * settings.gap
    };
  }, [mergeSourceId, mergeTargetCell, widgets, settings.canvasWidth, settings.margins, settings.cols, settings.gap, rowHeight]);

  const gridItems = useMemo(() => {
    const colWidth = (settings.canvasWidth - 2 * settings.margins - (settings.cols - 1) * settings.gap) / settings.cols;

    return widgets.map((w) => {
      const isHovered = hoveredId === w.id;
      const isSelected = selectedId === w.id;
      const isMergeSource = mergeSourceId === w.id;

      const left = settings.margins + w.x * (colWidth + settings.gap);
      const top = settings.margins + w.y * (rowHeight + settings.gap);
      const width = w.w * colWidth + (w.w - 1) * settings.gap;
      const height = w.h * rowHeight + (w.h - 1) * settings.gap;

      return (
        <div key={w.id} 
           style={{ 
             position: 'absolute',
             left: `${left}px`,
             top: `${top}px`,
             width: `${width}px`,
             height: `${height}px`,
             pointerEvents: 'auto', 
             borderRadius: `${settings.radius}px`,
             transition: isExporting ? 'none' : 'all 0.3s cubic-bezier(0.19, 1, 0.22, 1)'
           }}
           onPointerDownCapture={(e) => {
             if (!isEditing) return;
             if (e.button === 0) { // Left click
               mergeSourceIdRef.current = w.id;
               setMergeSourceId(w.id);
               const initialCell = getGridCoords(e.clientX, e.clientY);
               if (initialCell) {
                 mergeTargetCellRef.current = initialCell;
                 setMergeTargetCell(initialCell);
               }
               if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                 e.currentTarget.releasePointerCapture(e.pointerId);
               }
             }
           }}
           onMouseEnter={() => setHoveredId(w.id)} 
           onMouseLeave={() => setHoveredId(null)}
           onClick={(e) => { e.stopPropagation(); if (isEditing) setSelectedId(w.id); }}
           className={`group ${isEditing ? 'cursor-crosshair' : 'cursor-pointer'}`}>
          
          {isEditing && (isMergeSource || (isSelected && !mergeSourceId)) && (
            <div className="absolute inset-0 bg-primary/10 border-2 border-primary z-20 rounded-[inherit]" style={{ borderRadius: `${settings.radius}px` }} />
          )}

          {isEditing && isHovered && !mergeSourceId && (
             <div className={`absolute -inset-[1px] border-[1.5px] rounded-[inherit] pointer-events-none z-10 border-primary/20`}
               style={{ borderRadius: `${settings.radius + 1}px` }}>
             </div>
          )}
          {logo && theme ? (
            <div className="relative w-full h-full overflow-hidden transition-all duration-300"
               style={{ borderRadius: `${settings.radius}px`, backgroundColor: cellBackground(w.content ?? 'empty', w.type, theme) }}>
              <CellContentView content={w.content ?? 'empty'} logo={markLogo ?? logo} theme={theme} brandName={brandName} width={width} height={height} constructionSrc={constructionSrc} sketchSrc={sketchSrc} />
            </div>
          ) : (
          <div className="relative w-full h-full overflow-hidden transition-all duration-300"
             style={{ borderRadius: `${settings.radius}px`, backgroundColor: w.type === 'empty-light' ? COLORS.light : w.type === 'empty-med' ? COLORS.med : w.type === 'empty-dark' ? COLORS.dark : COLORS.accent }}>
             <div className="w-full h-full flex items-center justify-center text-primary/10 font-bold uppercase tracking-widest text-[10px]">{w.type.includes('empty') ? '' : w.type}</div>
          </div>
          )}
        </div>
      );
    });
  }, [widgets, hoveredId, selectedId, mergeSourceId, isEditing, settings, rowHeight, getGridCoords, isExporting, logo, markLogo, theme, brandName, constructionSrc, sketchSrc]);

  const selectedWidget = selectedId ? widgets.find(w => w.id === selectedId) : undefined;

  const logoSection = (
  <SettingsSection title="Logo" defaultOpen={true}>
    <div className="space-y-3">
      <input
        ref={logoInputRef}
        type="file"
        accept="image/svg+xml,image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleLogoUpload(file);
          e.target.value = '';
        }}
      />
      {logo ? (
        <div className="studio-well flex items-center gap-3 !p-2">
          <div className="h-10 w-10 shrink-0 rounded-[8px] border border-[var(--s-outline-variant)] bg-white p-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo.src} alt="" className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-medium text-[var(--s-on-surface)]">{logo.name}</p>
            <div className="mt-1 flex gap-1">
              {logo.colors.map((c) => (
                <span key={c} title={c} className="h-2.5 w-2.5 rounded-full border border-[var(--s-outline-variant)]" style={{ backgroundColor: c }} />
              ))}
            </div>
          </div>
          <button type="button" onClick={() => logoInputRef.current?.click()} className="text-[12px] font-medium text-[var(--primary)] hover:underline">Replace</button>
          <button type="button" onClick={() => { setLogo(null); setWidgets(prev => prev.map(w => ({ ...w, content: undefined }))); }} className="text-[12px] font-medium text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)]">Remove</button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => logoInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) handleLogoUpload(f); }}
          className="w-full rounded-[8px] border border-dashed border-[var(--s-outline-variant)] px-4 py-5 text-center transition-colors hover:bg-[var(--s-surface-container)]"
        >
          <span className="block text-[12px] font-semibold text-[var(--s-on-surface)]">Upload logo</span>
          <span className="mt-1 block text-[12px] text-[var(--s-on-surface-variant)]">SVG, PNG, JPG or WebP</span>
        </button>
      )}
      {logoError && <p className="text-[12px] text-red-500">{logoError}</p>}
      {logo && parts && parts.components.length > 1 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="studio-label">Parts</span>
            <button type="button" className="text-[12px] font-medium text-[var(--primary)] hover:underline" onClick={() => setPartOverrides({})}>Auto detect</button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {parts.components.map((c) => (
              <button key={c.id} type="button" title={c.role === "mark" ? "Mark (click to make it text)" : "Text (click to make it mark)"}
                onClick={() => setPartOverrides((p) => ({ ...p, [c.id]: c.role === "mark" ? "text" : "mark" }))}
                className={`relative aspect-square rounded-[8px] border bg-white p-1.5 transition-colors ${c.role === "mark" ? "border-[var(--primary)]" : "border-[var(--s-outline-variant)] opacity-70"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.src} alt="" className="h-full w-full object-contain" />
                <span className={`absolute bottom-0.5 left-0.5 rounded px-1 text-[10px] font-semibold ${c.role === "mark" ? "bg-[var(--primary)] text-white" : "bg-[var(--s-surface-container)] text-[var(--s-on-surface-variant)]"}`}>{c.role === "mark" ? "Mark" : "Text"}</span>
              </button>
            ))}
          </div>
          <p className="studio-hud-label !whitespace-normal">Click a part to switch it between Mark and Text. Grid and lockup use the Mark; icons and patterns use the Icon focus below.</p>
        </div>
      )}
      {logo && parsedFull && fullSrcForPicker && (
        <IconFocusPicker parsed={parsedFull} fullSrc={fullSrcForPicker} selected={iconIdx} focus={iconFocus} onChange={setIconFocus} />
      )}
      {logo && (
        <div className="space-y-1.5">
          <label htmlFor="bento-brand-name" className="studio-label">Brand Name</label>
          <input id="bento-brand-name" value={brandName} onChange={(e) => setBrandName(e.target.value)} className="studio-field" />
        </div>
      )}
    </div>
  </SettingsSection>
  );

  const modeSwitch = (
    <SegmentedToggle<StudioMode>
      options={[{ id: "bento", label: "Bento" }, { id: "grid", label: "Logo Grid" }, { id: "maker", label: "Grid Maker" }, { id: "icons", label: "Icon & Scale" }, { id: "lockup", label: "Lockup" }, { id: "pattern", label: "Pattern" }, { id: "reveal", label: "Grid Reveal" }, { id: "inflate", label: "3D Logo" }, { id: "guide", label: "Guidelines" }, { id: "export", label: "Export Kit" }]}
      value={mode}
      onChange={(v) => setMode(v)}
      columns={2}
      size="md"
      className="w-full"
      ariaLabel="Studio mode"
    />
  );

  if (mode === "icons" || mode === "lockup") {
    return (
      <StudioActiveContext.Provider value={active}>
        {mode === "icons" ? (
          <IconAuditView
            logo={markLogo}
            theme={theme}
            parsed={parsedLogo}
            brandName={brandName}
            onUploadClick={() => logoInputRef.current?.click()}
            modeSwitch={modeSwitch}
            logoSection={logoSection}
          />
        ) : (
          <LockupView
            logo={markLogo}
            theme={theme}
            brandName={brandName}
            setBrandName={setBrandName}
            onUploadClick={() => logoInputRef.current?.click()}
            modeSwitch={modeSwitch}
            logoSection={logoSection}
          />
        )}
      </StudioActiveContext.Provider>
    );
  }

  if (mode === "inflate") {
    return (
      <StudioActiveContext.Provider value={active}>
        <InflateView logo={markLogo} theme={theme} onUploadClick={() => logoInputRef.current?.click()} modeSwitch={modeSwitch} logoSection={logoSection} />
      </StudioActiveContext.Provider>
    );
  }

  if (mode === "reveal") {
    return (
      <StudioActiveContext.Provider value={active}>
        <GridRevealView parsed={parsedLogo} status={parseStatus} error={parseError} hasLogo={!!logo} detect={detect} render={gridRender}
          onUploadClick={() => logoInputRef.current?.click()} modeSwitch={modeSwitch} logoSection={logoSection} />
      </StudioActiveContext.Provider>
    );
  }

  if (mode === "guide") {
    return (
      <StudioActiveContext.Provider value={active}>
        <GuidelinesView logo={markLogo} theme={theme} brandName={brandName} constructionSrc={constructionSrc} sketchSrc={sketchSrc} onUploadClick={() => logoInputRef.current?.click()} modeSwitch={modeSwitch} logoSection={logoSection} />
      </StudioActiveContext.Provider>
    );
  }

  if (mode === "pattern") {
    return (
      <StudioActiveContext.Provider value={active}>
        <PatternView logo={markLogo} theme={theme} onUploadClick={() => logoInputRef.current?.click()} modeSwitch={modeSwitch} logoSection={logoSection} />
      </StudioActiveContext.Provider>
    );
  }

  if (mode === "export") {
    return (
      <StudioActiveContext.Provider value={active}>
        <ExportKitView logo={logo} mark={markLogo ? { ...markLogo, src: markLogo.icon ?? markLogo.src } : markLogo} theme={theme} brandName={brandName} onUploadClick={() => logoInputRef.current?.click()} modeSwitch={modeSwitch} logoSection={logoSection} />
      </StudioActiveContext.Provider>
    );
  }

  if (mode === "maker") {
    return (
      <StudioActiveContext.Provider value={active}>
        <GridMakerView logo={markLogo} modeSwitch={modeSwitch} logoSection={logoSection} />
      </StudioActiveContext.Provider>
    );
  }

  if (mode === "grid") {
    return (
      <StudioActiveContext.Provider value={active}>
        <LogoGridView
          fullParsed={parsedFull}
          parts={parts}
          onTogglePart={(id) => setPartOverrides((p) => {
            const cur = parts?.components.find((c) => c.id === id)?.role ?? "mark";
            return { ...p, [id]: cur === "mark" ? "text" : "mark" };
          })}
          parsed={parsedLogo}
          status={parseStatus}
          error={parseError}
          hasLogo={!!logo}
          onUploadClick={() => logoInputRef.current?.click()}
          detect={detect}
          setDetect={setDetect}
          render={gridRender}
          setRender={setGridRender}
          modeSwitch={modeSwitch}
          logoSection={logoSection}
        />
      </StudioActiveContext.Provider>
    );
  }

  return (
    <StudioWorkspace
      active={active}
      badge={<span className="studio-chip">bento-brand-01</span>}
      centerActions={
        <>
          <button type="button" className="studio-btn-primary !h-8 !px-3 !py-1" onClick={() => generateRandomGrid()}>Randomize Grid</button>
          <button type="button" className="studio-hbtn" onClick={() => { setSettings(DEFAULT_SETTINGS); setWidgets(APPLE_PRESET.map(w => ({ ...w }))); setSelectedId(null); }}>Reset</button>
          {logo ? <button type="button" className="studio-hbtn" onClick={applyBrandBoard}>Brand Board</button> : null}
          {logo ? <button type="button" className="studio-hbtn" onClick={() => setWidgets(prev => withAutoContent(prev))}>Auto Fill Cells</button> : null}
        </>
      }
      exportOptions={(['png', 'jpg', 'svg'] as const).map((fmt) => ({ label: `Download as ${fmt.toUpperCase()}`, onClick: () => exportLayout(fmt) }))}
      isExporting={isExporting}
      canvasRef={workspaceRef}
      hudLeft={
        <>
          <span className="studio-hud-label">Artboard</span>
          <span className="studio-chip tabular-nums text-[var(--s-on-surface)]">{settings.cols} × {settings.rows} · {widgets.length} Cells</span>
          <span className="studio-mono text-[12px] tabular-nums text-[var(--primary)]">{Math.round(zoom * 100)}%</span>
          {selectedWidget ? <span className="studio-chip tabular-nums text-[var(--s-on-surface)]">Selected · {selectedWidget.w}×{selectedWidget.h}</span> : null}
        </>
      }
      hudRight={<span className="studio-hud-label hidden md:inline">Drag across cells to merge</span>}
      inspectorChip="Bento"
      canvas={
        <div style={{ transform: `scale(${zoom})`, transformOrigin: 'center', transition: isExporting ? 'none' : 'transform 0.2s cubic-bezier(0.19, 1, 0.22, 1)' }} className="flex items-center justify-center">
          <div ref={gridRef} onContextMenu={(e) => e.preventDefault()} onClick={() => setSelectedId(null)} className="relative select-none touch-none overflow-hidden rounded-[12px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] shadow-[0_24px_60px_rgba(0,0,0,0.12)]"
            style={{ width: `${settings.canvasWidth}px`, height: `${settings.canvasHeight}px`, backgroundColor: theme ? theme.primary : undefined, transition: 'all 0.4s cubic-bezier(0.19, 1, 0.22, 1)' }}>
            {mounted && (
              <>
                {/* Grid Guides */}
                <div className="pointer-events-none absolute inset-0 opacity-[0.05] dark:opacity-[0.08]" style={{ padding: `${settings.margins}px` }}>
                  <div className="relative h-full w-full">
                    {Array.from({ length: settings.cols - 1 }).map((_, i) => {
                      const colWidth = (settings.canvasWidth - 2 * settings.margins - (settings.cols - 1) * settings.gap) / settings.cols;
                      return (
                        <div key={`col-${i}`} className="absolute bottom-0 top-0 border-r border-dashed border-primary"
                          style={{ left: `${(i + 1) * colWidth + i * settings.gap + settings.gap / 2}px` }} />
                      );
                    })}
                    {Array.from({ length: settings.rows - 1 }).map((_, i) => (
                      <div key={`row-${i}`} className="absolute left-0 right-0 border-b border-dashed border-primary"
                        style={{ top: `${(i + 1) * rowHeight + i * settings.gap + settings.gap / 2}px` }} />
                    ))}
                  </div>
                </div>

                {/* Drag-to-Fill Preview Overlay */}
                <AnimatePresence>
                  {previewRect && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="pointer-events-none absolute z-[60] border-2 border-primary bg-primary/20 transition-all duration-200 ease-out"
                      style={{
                        left: `${previewRect.left}px`,
                        top: `${previewRect.top}px`,
                        width: `${previewRect.width}px`,
                        height: `${previewRect.height}px`,
                        borderRadius: `${settings.radius}px`
                      }}
                    />
                  )}
                </AnimatePresence>

                <div className="absolute inset-0">
                  {gridItems}
                </div>
              </>
            )}
          </div>
        </div>
      }
      inspector={
        <div className="mono-icons">
          <div className="space-y-3 p-4">
            <span className="studio-section-title block">Studio Mode</span>
            {modeSwitch}
          </div>

          {logoSection}

          <TabbedPanel
            activeId={bentoTab}
            onChange={(tabId) => setBentoTab(tabId as "layout" | "position" | "customize")}
            headerRight={
              <SettingsSearch
                items={[
                  { id: "bb-style", label: "Grid style", tabId: "layout", tabLabel: "Layout" },
                  { id: "bb-width", label: "Canvas width & height", tabId: "layout", tabLabel: "Layout" },
                  { id: "bb-cols", label: "Columns & rows", tabId: "position", tabLabel: "Position" },
                  { id: "bb-gap", label: "Gap, margins & radius", tabId: "position", tabLabel: "Position" },
                  ...(logo ? [{ id: "bb-cell", label: "Cell content", tabId: "customize", tabLabel: "Customize" }] : []),
                  { id: "bb-adv", label: "Complexity, bias & span", tabId: "customize", tabLabel: "Customize" },
                ] satisfies SettingsSearchItem[]}
                onNavigate={(item) => setBentoTab(item.tabId as "layout" | "position" | "customize")}
              />
            }
            tabs={[
              {
                id: "layout",
                label: "Layout",
                icon: <LayoutGrid className="h-4 w-4" />,
                content: (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-foreground">Grid &amp; canvas</span>
                      <IconButton
                        label="Reset layout"
                        onClick={() => {
                          setSettings((prev) => ({
                            ...prev,
                            gridStyle: DEFAULT_SETTINGS.gridStyle,
                            canvasWidth: DEFAULT_SETTINGS.canvasWidth,
                            canvasHeight: DEFAULT_SETTINGS.canvasHeight,
                          }));
                        }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </IconButton>
                    </div>
                    <SegmentedToggle<string>
                      options={GRID_STYLES}
                      value={settings.gridStyle}
                      onChange={(val) => updateSetting('gridStyle', val)}
                      columns={2}
                      size="md"
                      className="w-full"
                      ariaLabel="Grid style"
                    />
                    <SliderRow label="Width" value={settings.canvasWidth} min={200} max={1200} step={10} unit="px" onChange={(v) => updateSetting('canvasWidth', v)} />
                    <SliderRow label="Height" value={settings.canvasHeight} min={200} max={1200} step={10} unit="px" onChange={(v) => updateSetting('canvasHeight', v)} />
                  </div>
                ),
              },
              {
                id: "position",
                label: "Position",
                icon: <Move className="h-4 w-4" />,
                content: (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-foreground">Grid &amp; spacing</span>
                      <IconButton
                        label="Reset spacing"
                        onClick={() => {
                          setWidgets((prev) => adjustLayoutForGridSize(prev, DEFAULT_SETTINGS.cols, DEFAULT_SETTINGS.rows));
                          setSettings((prev) => ({
                            ...prev,
                            cols: DEFAULT_SETTINGS.cols,
                            rows: DEFAULT_SETTINGS.rows,
                            gap: DEFAULT_SETTINGS.gap,
                            margins: DEFAULT_SETTINGS.margins,
                            radius: DEFAULT_SETTINGS.radius,
                          }));
                        }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </IconButton>
                    </div>
                    <SliderRow label="Columns" value={settings.cols} min={1} max={12} step={1} onChange={(v) => updateSetting('cols', v)} />
                    <SliderRow label="Rows" value={settings.rows} min={1} max={12} step={1} onChange={(v) => updateSetting('rows', v)} />
                    <SliderRow label="Gap" value={settings.gap} min={0} max={40} step={1} unit="px" onChange={(v) => updateSetting('gap', v)} />
                    <SliderRow label="Margins" value={settings.margins} min={0} max={60} step={1} unit="px" onChange={(v) => updateSetting('margins', v)} />
                    <SliderRow label="Radius" value={settings.radius} min={0} max={60} step={1} unit="px" onChange={(v) => updateSetting('radius', v)} />
                  </div>
                ),
              },
              {
                id: "customize",
                label: "Customize",
                icon: <SlidersHorizontal className="h-4 w-4" />,
                content: (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-foreground">Cell &amp; generation</span>
                      <IconButton
                        label="Reset generation"
                        onClick={() => {
                          const next = {
                            ...settings,
                            complexity: DEFAULT_SETTINGS.complexity,
                            hBias: DEFAULT_SETTINGS.hBias,
                            maxColSpan: DEFAULT_SETTINGS.maxColSpan,
                            maxRowSpan: DEFAULT_SETTINGS.maxRowSpan,
                          };
                          setSettings(next);
                          generateRandomGrid(next);
                        }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </IconButton>
                    </div>
                    {logo ? (
                      selectedWidget ? (
                        <SegmentedToggle<CellContent>
                          options={CELL_CONTENT_OPTIONS}
                          value={selectedWidget.content ?? 'empty'}
                          onChange={(val) => setCellContent(selectedWidget.id, val)}
                          columns={2}
                          size="md"
                          className="w-full"
                          ariaLabel="Cell content"
                        />
                      ) : (
                        <p className="studio-hud-label !whitespace-normal">Select a cell on the canvas to change its content.</p>
                      )
                    ) : null}
                    <SettingsSection title="Advanced" defaultOpen={false}>
                      <SliderRow label="Complexity" value={settings.complexity} min={0} max={100} step={1} onChange={(v) => updateSetting('complexity', v)} />
                      <SliderRow label="Horizontal bias" value={settings.hBias} min={0} max={100} step={1} onChange={(v) => updateSetting('hBias', v)} />
                      <SliderRow label="Max col span" value={settings.maxColSpan} min={1} max={12} step={1} onChange={(v) => updateSetting('maxColSpan', v)} />
                      <SliderRow label="Max row span" value={settings.maxRowSpan} min={1} max={12} step={1} onChange={(v) => updateSetting('maxRowSpan', v)} />
                    </SettingsSection>
                  </div>
                ),
              },
            ] satisfies TabbedPanelTab[]}
          />
        </div>
      }
    />
  );
}

function CellContentView({ content, logo, theme, brandName, width, height, constructionSrc, sketchSrc }: {
  constructionSrc: string | null;
  sketchSrc: string | null;
  content: CellContent;
  logo: BrandLogo;
  theme: BrandTheme;
  brandName: string;
  width: number;
  height: number;
}) {
  const short = Math.min(width, height);
  const kind: CellContent = content === 'construction' && !constructionSrc ? 'logo' : content;

  switch (kind) {
    case 'lockup': {
      if (logo.text && logo.full) {
        return (
          <div className="absolute flex items-center justify-center pointer-events-none" style={{ inset: short * 0.14 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo.full} alt="" draggable={false} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          </div>
        );
      }
      const iconH = Math.min(height * 0.42, width * 0.3);
      const fs = Math.min(iconH * 0.9, (width * 0.6) / Math.max(brandName.length * 0.62, 1));
      return (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ gap: iconH * 0.28 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo.src} alt="" draggable={false} style={{ height: iconH, width: iconH, objectFit: 'contain' }} />
          <span style={{ color: boardInk(theme), fontFamily: BOARD_FONT, fontSize: fs, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1, whiteSpace: 'nowrap' }}>{brandName}</span>
        </div>
      );
    }
    case 'icons': {
      const s = Math.min(height * 0.62, width * 0.4);
      const tile = (bg: string, white: boolean) => (
        <div style={{ width: s, height: s, borderRadius: s * 0.24, backgroundColor: bg, padding: s * 0.2 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={white ? (logo.iconWhite ?? logo.icon ?? logo.src) : (logo.icon ?? logo.src)} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'contain', filter: white && !logo.iconWhite ? 'brightness(0) invert(1)' : undefined }} />
        </div>
      );
      return (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ gap: s * 0.18 }}>
          {tile(theme.primary, luminance(theme.primary) < 0.6)}
          {tile(boardInk(theme), true)}
        </div>
      );
    }
    case 'sketch': {
      const pad = short * 0.08;
      return (
        <div className="absolute pointer-events-none" style={{ inset: pad }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sketchSrc ?? logo.src} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'contain', opacity: sketchSrc ? 1 : 0.35 }} />
        </div>
      );
    }
    case 'swatches': {
      const sw = boardSwatches(logo, theme);
      const pad = short * 0.08;
      return (
        <div className="absolute flex pointer-events-none" style={{ inset: pad, gap: pad }}>
          {sw.map((c) => (
            <div key={c.hex} className="flex flex-1 items-end" style={{ backgroundColor: c.hex, borderRadius: pad * 0.5, padding: 8 }}>
              <span style={{ color: readableOn(c.hex), fontFamily: BOARD_FONT, fontSize: Math.max(7, Math.min(width / sw.length * 0.14, 12)), fontWeight: 600 }}>{c.hex}</span>
            </div>
          ))}
        </div>
      );
    }
    case 'type':
      return (
        <svg className="absolute inset-0 pointer-events-none" width={width} height={height} viewBox={`0 0 ${width} ${height}`}
          dangerouslySetInnerHTML={{ __html: typeSpecimenSvg({ x: 0, y: 0, width, height }, logo, theme) }} />
      );
    case 'construction': {
      const pad = short * 0.06;
      return (
        <div className="absolute pointer-events-none" style={{ inset: pad }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={constructionSrc ?? undefined} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
        </div>
      );
    }
    case 'logo':
    case 'logo-inverted': {
      const s = short * (kind === 'logo' ? 0.55 : 0.5);
      return (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={kind === 'logo-inverted' && logo.srcWhite ? logo.srcWhite : logo.src} alt="" draggable={false} style={{ width: s, height: s, objectFit: 'contain', filter: kind === 'logo-inverted' && !logo.srcWhite ? 'brightness(0) invert(1)' : undefined }} />
        </div>
      );
    }
    case 'icon': {
      const s = short * 0.5;
      return (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div style={{ width: s, height: s, borderRadius: s * 0.22, backgroundColor: '#FFFFFF', padding: s * 0.18, boxShadow: '0 6px 20px rgba(0,0,0,0.12)' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo.icon ?? logo.src} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          </div>
        </div>
      );
    }
    case 'wordmark': {
      if (logo.text) {
        return (
          <div className="absolute flex items-center justify-center pointer-events-none" style={{ inset: short * 0.2 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo.textWhite ?? logo.text} alt="" draggable={false} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', filter: logo.textWhite ? undefined : 'brightness(0) invert(1)' }} />
          </div>
        );
      }
      const size = Math.max(8, Math.min(height * 0.28, (width * 1.6) / Math.max(brandName.length, 1)));
      return (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-2">
          <span style={{ color: theme.light, fontSize: size, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1, whiteSpace: 'nowrap' }}>{brandName}</span>
        </div>
      );
    }
    case 'palette': {
      const colors = logo.colors.length ? logo.colors : [theme.primary];
      const horizontal = width >= height;
      const showLabels = (horizontal ? width / colors.length : width) > 44 && height > 40;
      return (
        <div className={`absolute inset-0 flex pointer-events-none ${horizontal ? 'flex-row' : 'flex-col'}`}>
          {colors.map((c) => (
            <div key={c} className="flex-1 flex items-end p-1.5" style={{ backgroundColor: c }}>
              {showLabels && (
                <span style={{ color: readableOn(c), fontSize: 9, fontWeight: 600, letterSpacing: '0.04em' }}>{c}</span>
              )}
            </div>
          ))}
        </div>
      );
    }
    case 'pattern': {
      const tile = Math.max(16, short / 4);
      return (
        <div className="absolute inset-0 pointer-events-none" style={{
          opacity: 0.18,
          backgroundImage: `url("${logo.icon ?? logo.src}")`,
          backgroundSize: `${tile * 0.5}px ${tile * 0.5}px`,
          backgroundRepeat: 'space',
        }} />
      );
    }
    default:
      return null;
  }
}

