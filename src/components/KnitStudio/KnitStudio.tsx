"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  ArrowUpDown,
  ChevronDown,
  Download,
  Eye,
  FlipHorizontal,
  FlipVertical,
  Grid as Grid3X3,
  ImagePlus,
  LayoutGrid as Layout,
  Minus,
  Palette,
  Pencil,
  Pipette,
  Plus,
  Redo2,
  RotateCcw,
  Shirt,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "@/components/ui/kit-icons";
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
import { downloadBlob, downloadText } from "@/lib/downloadHelper";
import { chargeDownload, itemId } from "@/lib/feature-credits";
import { useGeneratorState } from "@/app/dashboard/GeneratorStateContext";
import {
  AspectRatioId,
  KnitChartState,
  KnitPreset,
  KnitRepeatMode,
  KnitStitchStyle,
  KnitTool,
  KnitViewMode,
} from "@/lib/knit/types";
import {
  MAX_GRID_SIZE,
  MIN_GRID_SIZE,
  RATIO_OPTIONS,
  REPEAT_MODE_OPTIONS,
  REPEAT_OPTIONS,
  STITCH_STYLE_OPTIONS,
  buildKnitEpsDocument,
  buildKnitSvgDocument,
  buildStitchSvgPath,
  computeKnitGeometry,
  createDefaultKnitState,
  flipKnitCells,
  floodFillCells,
  invertKnitCells,
  normalizeHexColor,
  renderKnitToPngBlob,
  resizeKnitGrid,
  shiftKnitCells,
  toMasterTileState,
} from "@/lib/knit/engine";
import {
  KNIT_PRESETS,
  YARN_PALETTES,
  type YarnPalettePreset,
  instantiatePreset,
} from "@/lib/knit/presets";
import { convertImageFileToKnit } from "@/lib/knit/imageToKnit";
import { stampTextToKnitGrid } from "@/lib/knit/pixelFont";
import KnitMockupView from "./KnitMockupView";

const STORAGE_KEY = "mcustock_knitcraft_studio_v1";
const MAX_HISTORY = 40;
const DEFAULT_KNIT_STATE = createDefaultKnitState();

function PaintBucketIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M19 11L11 3L3.6 10.4a2 2 0 0 0 0 2.8l5.2 5.2a2 2 0 0 0 2.8 0L19 11Z" />
      <path d="M5 12h12" />
      <path d="M20 14.5c0 1.4-1.5 2.5-1.5 3.8a1.5 1.5 0 0 0 3 0c0-1.3-1.5-2.4-1.5-3.8Z" />
    </svg>
  );
}

const PresetMiniGrid = React.memo(function PresetMiniGrid({
  preset,
}: {
  preset: KnitPreset;
}) {
  const data = useMemo(() => instantiatePreset(preset), [preset]);
  return (
    <svg
      viewBox={`0 0 ${data.cols} ${data.rows}`}
      className="h-9 w-9 shrink-0 rounded-md border border-foreground/15 bg-white"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect width={data.cols} height={data.rows} fill={data.bgColor} />
      {data.cells.map((color, idx) => {
        if (color === data.bgColor) return null;
        const x = idx % data.cols;
        const y = Math.floor(idx / data.cols);
        return <rect key={idx} x={x} y={y} width={1} height={1} fill={color} />;
      })}
    </svg>
  );
});

const StitchPreviewIcon = React.memo(function StitchPreviewIcon({
  styleKind,
}: {
  styleKind: KnitStitchStyle;
}) {
  const d = useMemo(() => buildStitchSvgPath(2, 2, 20, 20, styleKind), [styleKind]);
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path d={d} fill="currentColor" />
    </svg>
  );
});

export default function KnitStudio() {
  const router = useRouter();
  const { setImages } = useGeneratorState();

  const [state, setState] = usePersistentState<KnitChartState>(
    STORAGE_KEY,
    DEFAULT_KNIT_STATE
  );
  const [viewMode, setViewMode] = useState<KnitViewMode>("split");
  const [inspectorTab, setInspectorTab] = useState<"style" | "layout" | "effects" | "create">("style");
  const [tool, setTool] = useState<KnitTool>("brush");
  const [zoom, setZoom] = useState<number>(100);
  const [undoStack, setUndoStack] = useState<KnitChartState[]>([]);
  const [redoStack, setRedoStack] = useState<KnitChartState[]>([]);
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const [sendingMetadata, setSendingMetadata] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" } | null>(null);
  const [editingSwatchIdx, setEditingSwatchIdx] = useState<number | null>(null);
  const [pickerColor, setPickerColor] = useState<string>("#3B82F6");

  const searchItems: SettingsSearchItem[] = useMemo(
    () => [
      { id: "yarn-swatches", label: "Yarn Swatches", tabId: "style", tabLabel: "Style", keywords: "color palette swatch bg" },
      { id: "stitch-style", label: "Stitch Style", tabId: "style", tabLabel: "Style", keywords: "tulip cross rib knit" },
      { id: "yarn-palettes", label: "Yarn Palettes", tabId: "style", tabLabel: "Style", keywords: "preset colors theme" },
      { id: "repeat-mode", label: "Repeat Mode & Grid", tabId: "layout", tabLabel: "Layout", keywords: "tile seamless brick drop" },
      { id: "aspect-ratio", label: "Aspect Ratio & Size", tabId: "layout", tabLabel: "Layout", keywords: "width height custom ratio" },
      { id: "stitch-gap", label: "Stitch Gap", tabId: "effects", tabLabel: "Effects", keywords: "spacing gap" },
      { id: "base-texture", label: "Knit Base Texture", tabId: "effects", tabLabel: "Effects", keywords: "base stitches texture" },
      { id: "pattern-templates", label: "Pattern Templates", tabId: "create", tabLabel: "Create", keywords: "presets templates snowflake reindeer" },
    ],
    []
  );

  // Image converter modal
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewImgUrl, setPreviewImgUrl] = useState<string | null>(null);
  const [maxImageColors, setMaxImageColors] = useState<number>(4);
  const [bgSensitivity, setBgSensitivity] = useState<number>(28);
  const [convertingImg, setConvertingImg] = useState(false);

  // Text to knit modal
  const [textModalOpen, setTextModalOpen] = useState(false);
  const [knitTextInput, setKnitTextInput] = useState("KNIT");
  const [autoFitText, setAutoFitText] = useState(true);

  const colorPickerRef = useRef<HTMLInputElement>(null);
  const colorCommitTimerRef = useRef<number | null>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewPaneRef = useRef<HTMLElement>(null);
  const [previewBox, setPreviewBox] = useState<{ w: number; h: number }>({ w: 540, h: 400 });

  // Pointer drag painting refs
  const isPaintingRef = useRef(false);
  const paintEraseRef = useRef(false);
  const strokeSnapshotRef = useRef<KnitChartState | null>(null);
  const strokeChangedRef = useRef(false);

  const activeStitchStyle: KnitStitchStyle = state.stitchStyle ?? "tulip";
  const activeRepeatMode: KnitRepeatMode = state.repeatMode ?? "grid";

  const notify = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    return () => {
      if (colorCommitTimerRef.current !== null) {
        window.clearTimeout(colorCommitTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  useEffect(() => {
    const el = previewPaneRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setPreviewBox({
          w: Math.max(200, rect.width - 72),
          h: Math.max(160, rect.height - 112),
        });
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [viewMode]);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewImgUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewImgUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const commitChange = useCallback(
    (updater: (prev: KnitChartState) => KnitChartState) => {
      setState((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        setUndoStack((hist) => [...hist.slice(-(MAX_HISTORY - 1)), prev]);
        setRedoStack([]);
        return next;
      });
    },
    [setState]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((hist) => {
      if (hist.length === 0) return hist;
      const previous = hist[hist.length - 1];
      setState((current) => {
        setRedoStack((r) => [...r.slice(-(MAX_HISTORY - 1)), current]);
        return previous;
      });
      return hist.slice(0, -1);
    });
  }, [setState]);

  const handleRedo = useCallback(() => {
    setRedoStack((hist) => {
      if (hist.length === 0) return hist;
      const nextState = hist[hist.length - 1];
      setState((current) => {
        setUndoStack((u) => [...u.slice(-(MAX_HISTORY - 1)), current]);
        return nextState;
      });
      return hist.slice(0, -1);
    });
  }, [setState]);

  const handleShift = useCallback(
    (dx: number, dy: number) => {
      commitChange((prev) => ({
        ...prev,
        cells: shiftKnitCells(prev.cells, prev.cols, prev.rows, dx, dy),
      }));
    },
    [commitChange]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleShift(-1, 0);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleShift(1, 0);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        handleShift(0, -1);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        handleShift(0, 1);
      } else if (e.key.toLowerCase() === "b") {
        setTool("brush");
      } else if (e.key.toLowerCase() === "g") {
        setTool("fill");
      } else if (e.key.toLowerCase() === "i") {
        setTool("eyedropper");
      } else if (e.key.toLowerCase() === "h") {
        setState((prev) => ({ ...prev, mirrorX: !prev.mirrorX }));
      } else if (e.key.toLowerCase() === "v") {
        setState((prev) => ({ ...prev, mirrorY: !prev.mirrorY }));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleRedo, handleShift, handleUndo, setState]);

  useEffect(() => {
    const endStroke = () => {
      if (isPaintingRef.current && strokeChangedRef.current && strokeSnapshotRef.current) {
        const snap = strokeSnapshotRef.current;
        setUndoStack((hist) => [...hist.slice(-(MAX_HISTORY - 1)), snap]);
        setRedoStack([]);
      }
      isPaintingRef.current = false;
      paintEraseRef.current = false;
      strokeSnapshotRef.current = null;
      strokeChangedRef.current = false;
    };
    window.addEventListener("pointerup", endStroke);
    window.addEventListener("pointercancel", endStroke);
    return () => {
      window.removeEventListener("pointerup", endStroke);
      window.removeEventListener("pointercancel", endStroke);
    };
  }, []);

  const paintCellWithSymmetry = useCallback(
    (row: number, col: number, colorToApply: string) => {
      setState((prev) => {
        const { cols, rows, cells, mirrorX, mirrorY } = prev;
        const targets: Array<[number, number]> = [[row, col]];
        if (mirrorX) targets.push([row, cols - 1 - col]);
        if (mirrorY) targets.push([rows - 1 - row, col]);
        if (mirrorX && mirrorY) targets.push([rows - 1 - row, cols - 1 - col]);

        let changed = false;
        const nextCells = [...cells];
        const norm = normalizeHexColor(colorToApply);
        for (const [r, c] of targets) {
          if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
          const idx = r * cols + c;
          if (normalizeHexColor(nextCells[idx]) !== norm) {
            nextCells[idx] = norm;
            changed = true;
          }
        }
        if (!changed) return prev;
        strokeChangedRef.current = true;
        return { ...prev, cells: nextCells };
      });
    },
    [setState]
  );

  const handleCellPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    row: number,
    col: number
  ) => {
    e.preventDefault();
    const isRightClick = e.button === 2 || e.altKey;

    if (tool === "eyedropper") {
      const picked = state.cells[row * state.cols + col] ?? state.bgColor;
      const norm = normalizeHexColor(picked);
      setState((prev) => ({
        ...prev,
        activeColor: norm,
        palette: prev.palette.includes(norm) ? prev.palette : [...prev.palette, norm],
      }));
      setTool("brush");
      notify(`Picked yarn ${norm}`);
      return;
    }

    if (tool === "fill") {
      const fillCol = isRightClick ? state.bgColor : state.activeColor;
      commitChange((prev) => {
        const filled = floodFillCells(prev.cells, prev.cols, prev.rows, row, col, fillCol);
        if (filled === prev.cells) return prev;
        return { ...prev, cells: filled };
      });
      return;
    }

    isPaintingRef.current = true;
    paintEraseRef.current = isRightClick;
    strokeSnapshotRef.current = state;
    strokeChangedRef.current = false;
    paintCellWithSymmetry(row, col, isRightClick ? state.bgColor : state.activeColor);
  };

  const handleCellPointerEnter = (row: number, col: number) => {
    if (!isPaintingRef.current || tool !== "brush") return;
    paintCellWithSymmetry(row, col, paintEraseRef.current ? state.bgColor : state.activeColor);
  };

  const handleResize = (deltaCols: number, deltaRows: number) => {
    commitChange((prev) => {
      const nextCols = Math.max(MIN_GRID_SIZE, Math.min(MAX_GRID_SIZE, prev.cols + deltaCols));
      const nextRows = Math.max(MIN_GRID_SIZE, Math.min(MAX_GRID_SIZE, prev.rows + deltaRows));
      if (nextCols === prev.cols && nextRows === prev.rows) return prev;
      return {
        ...prev,
        cols: nextCols,
        rows: nextRows,
        cells: resizeKnitGrid(prev.cells, prev.cols, prev.rows, nextCols, nextRows, prev.bgColor),
      };
    });
  };

  const handleFlipChart = (axis: "horizontal" | "vertical") => {
    commitChange((prev) => ({
      ...prev,
      cells: flipKnitCells(prev.cells, prev.cols, prev.rows, axis),
    }));
  };

  const handleInvertChart = () => {
    const fg =
      normalizeHexColor(state.activeColor) !== normalizeHexColor(state.bgColor)
        ? state.activeColor
        : state.palette.find((c) => normalizeHexColor(c) !== normalizeHexColor(state.bgColor)) ??
          state.activeColor;
    commitChange((prev) => ({
      ...prev,
      cells: invertKnitCells(prev.cells, prev.bgColor, fg),
    }));
  };

  const handleClearCanvas = () => {
    const hasPainted = state.cells.some(
      (c) => normalizeHexColor(c) !== normalizeHexColor(state.bgColor)
    );
    if (!hasPainted) return;
    commitChange((prev) => ({
      ...prev,
      cells: new Array(prev.cols * prev.rows).fill(prev.bgColor),
    }));
    notify("Stitch chart cleared");
  };

  const openColorPickerForNewSwatch = () => {
    const fallbackHues = [
      "#3B82F6",
      "#10B981",
      "#F59E0B",
      "#8B5CF6",
      "#EC4899",
      "#06B6D4",
      "#EF4444",
      "#111111",
    ];
    const existing = new Set(state.palette.map((c) => normalizeHexColor(c)));
    const initialHex = fallbackHues.find((c) => !existing.has(normalizeHexColor(c))) ?? "#6366F1";

    const newIndex = state.palette.length;
    commitChange((prev) => ({
      ...prev,
      palette: [...prev.palette, initialHex],
      activeColor: initialHex,
    }));
    setEditingSwatchIdx(newIndex);
    setPickerColor(initialHex);
    window.requestAnimationFrame(() => colorPickerRef.current?.click());
  };

  const openColorPickerForSwatch = (idx: number) => {
    const targetHex = normalizeHexColor(state.palette[idx] ?? state.activeColor);
    setEditingSwatchIdx(idx);
    setPickerColor(targetHex);
    setState((prev) => ({ ...prev, activeColor: targetHex }));
    window.requestAnimationFrame(() => colorPickerRef.current?.click());
  };

  const applySwatchColorAtIdx = useCallback(
    (rawHex: string, targetIdx: number | null) => {
      const nextNorm = normalizeHexColor(rawHex);
      setState((prev) => {
        const idx =
          targetIdx !== null && targetIdx < prev.palette.length
            ? targetIdx
            : prev.palette.findIndex(
                (c) => normalizeHexColor(c) === normalizeHexColor(prev.activeColor)
              );
        if (idx < 0) return prev;

        const oldNorm = normalizeHexColor(prev.palette[idx]);
        if (oldNorm === nextNorm) return prev;

        const nextPalette = [...prev.palette];
        nextPalette[idx] = nextNorm;

        const hadMatchingCells = prev.cells.some((c) => normalizeHexColor(c) === oldNorm);
        const nextCells = hadMatchingCells
          ? prev.cells.map((c) => (normalizeHexColor(c) === oldNorm ? nextNorm : c))
          : prev.cells;

        return {
          ...prev,
          bgColor: idx === 0 ? nextNorm : prev.bgColor,
          palette: nextPalette,
          activeColor: nextNorm,
          cells: nextCells,
        };
      });
    },
    [setState]
  );

  const handleLiveSwatchColorChange = (rawHex: string) => {
    const nextNorm = normalizeHexColor(rawHex);
    setPickerColor(nextNorm);

    if (colorCommitTimerRef.current !== null) {
      window.clearTimeout(colorCommitTimerRef.current);
    }
    const targetIdx = editingSwatchIdx;
    colorCommitTimerRef.current = window.setTimeout(() => {
      colorCommitTimerRef.current = null;
      applySwatchColorAtIdx(nextNorm, targetIdx);
    }, 140);
  };

  const handleColorPickerBlur = () => {
    if (colorCommitTimerRef.current !== null) {
      window.clearTimeout(colorCommitTimerRef.current);
      colorCommitTimerRef.current = null;
      applySwatchColorAtIdx(pickerColor, editingSwatchIdx);
    }
    setEditingSwatchIdx(null);
  };

  const handleCleanUnusedSwatches = () => {
    const used = new Set(state.cells.map((c) => normalizeHexColor(c)));
    used.add(normalizeHexColor(state.bgColor));
    used.add(normalizeHexColor(state.activeColor));
    setState((prev) => ({
      ...prev,
      palette: prev.palette.filter((c) => used.has(normalizeHexColor(c))),
    }));
    notify("Removed unused swatches");
  };

  const handleRemoveSwatch = (idxToRemove: number) => {
    if (idxToRemove === 0 || state.palette.length <= 2) return;
    const removedNorm = normalizeHexColor(state.palette[idxToRemove] ?? "");
    setState((prev) => {
      const filtered = prev.palette.filter((_, idx) => idx !== idxToRemove);
      const nextActive =
        normalizeHexColor(prev.activeColor) === removedNorm
          ? filtered[Math.min(idxToRemove, filtered.length - 1)] ?? prev.bgColor
          : prev.activeColor;
      return { ...prev, palette: filtered, activeColor: nextActive };
    });
  };

  const handleApplyPreset = (preset: KnitPreset) => {
    const data = instantiatePreset(preset);
    commitChange((prev) => ({
      ...prev,
      cols: data.cols,
      rows: data.rows,
      cells: data.cells,
      bgColor: data.bgColor,
      palette: data.palette,
      activeColor: data.activeColor,
    }));
    notify(`Loaded "${preset.name}"`);
  };

  const handleApplyYarnPalette = (yarnPalette: YarnPalettePreset) => {
    const [newBg, ...newAccents] = yarnPalette.colors;
    commitChange((prev) => {
      const oldBg = normalizeHexColor(prev.bgColor);
      const oldAccents: string[] = [];
      for (const p of prev.palette) {
        const norm = normalizeHexColor(p);
        if (norm !== oldBg && !oldAccents.includes(norm)) oldAccents.push(norm);
      }
      for (const c of prev.cells) {
        const norm = normalizeHexColor(c);
        if (norm !== oldBg && !oldAccents.includes(norm)) oldAccents.push(norm);
      }

      const colorMap = new Map<string, string>();
      colorMap.set(oldBg, newBg);
      oldAccents.forEach((oldCol, idx) => {
        colorMap.set(oldCol, newAccents[idx % newAccents.length]);
      });

      const nextCells = prev.cells.map((c) => {
        const norm = normalizeHexColor(c);
        return colorMap.get(norm) ?? newBg;
      });

      return {
        ...prev,
        bgColor: newBg,
        palette: [...yarnPalette.colors],
        activeColor: newAccents[0],
        cells: nextCells,
      };
    });
    notify(`Applied "${yarnPalette.name}" palette`);
  };

  const handleConvertImage = async () => {
    if (!selectedFile) return;
    setConvertingImg(true);
    try {
      const result = await convertImageFileToKnit(selectedFile, {
        cols: state.cols,
        rows: state.rows,
        maxColors: maxImageColors,
        bgThreshold: bgSensitivity,
        bgColor: state.bgColor,
      });
      commitChange((prev) => ({
        ...prev,
        cells: result.cells,
        palette: result.palette,
        activeColor: result.palette.find((c) => c !== result.bgColor) ?? prev.activeColor,
      }));
      setImageModalOpen(false);
      setSelectedFile(null);
      notify(`Converted image to ${state.cols}×${state.rows} stitch chart`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Image conversion failed", "err");
    } finally {
      setConvertingImg(false);
    }
  };

  const handleStampText = () => {
    if (!knitTextInput.trim()) return;
    const fg =
      normalizeHexColor(state.activeColor) !== normalizeHexColor(state.bgColor)
        ? state.activeColor
        : state.palette.find((c) => normalizeHexColor(c) !== normalizeHexColor(state.bgColor)) ??
          "#111111";

    commitChange((prev) => {
      const stamped = stampTextToKnitGrid(
        knitTextInput,
        prev.cols,
        prev.rows,
        prev.bgColor,
        fg,
        { autoFit: autoFitText }
      );
      return {
        ...prev,
        cols: stamped.cols,
        rows: stamped.rows,
        cells: stamped.cells,
      };
    });
    setTextModalOpen(false);
    notify(`Stamped "${knitTextInput.trim().toUpperCase()}" onto chart`);
  };

  const handleSendToMetadata = async () => {
    if (sendingMetadata) return;
    setSendingMetadata(true);
    try {
      const blob = await renderKnitToPngBlob(state, { targetWidth: 1200, transparentBg: false });
      const file = new File([blob], `knitcraft-pattern-${state.cols}x${state.rows}.png`, {
        type: "image/png",
      });
      const previewUrl = URL.createObjectURL(blob);
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
        reader.onerror = () => resolve("");
        reader.readAsDataURL(blob);
      });

      setImages((prev) => [
        ...prev,
        {
          id:
            typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          file,
          preview: previewUrl,
          previewDataUrl: dataUrl || undefined,
          isVideo: false,
          status: "pending",
        },
      ]);
      router.push("/dashboard/generator");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Unable to send pattern to Metadata", "err");
      setSendingMetadata(false);
    }
  };

  const handleExportAction = async (
    kind: "svg" | "eps" | "png" | "png-transparent" | "tile-svg" | "tile-eps"
  ) => {
    if (isExporting) return;
    setExportMenuOpen(false);
    setIsExporting(kind);
    try {
      const designId = itemId(
        state.cols,
        state.rows,
        state.cells,
        state.bgColor,
        state.repeatX,
        state.repeatY,
        activeRepeatMode,
        activeStitchStyle,
        state.stitchGap ?? 0,
        state.ratio,
        state.renderBaseStitches,
        kind.startsWith("tile-") ? "tile" : "full"
      );
      await chargeDownload("knit_generation", [designId]);
      const dateStr = new Date().toISOString().slice(0, 10);
      const base = `knitcraft-${state.cols}x${state.rows}-${activeStitchStyle}-${dateStr}`;

      if (kind === "svg") {
        downloadText(buildKnitSvgDocument(state), `${base}.svg`, "image/svg+xml;charset=utf-8");
        notify("Pure Vector SVG exported (1 credit)");
      } else if (kind === "eps") {
        downloadText(
          buildKnitEpsDocument(state),
          `${base}.eps`,
          "application/postscript;charset=utf-8"
        );
        notify("Pure Vector EPS exported (1 credit)");
      } else if (kind === "png" || kind === "png-transparent") {
        const transparentBg = kind === "png-transparent";
        const blob = await renderKnitToPngBlob(state, {
          targetWidth: state.ratio === "custom" ? undefined : 3000,
          transparentBg,
        });
        const sizeLabel =
          state.ratio === "custom"
            ? `${state.customWidth ?? 1920}x${state.customHeight ?? 1080}px`
            : "3000px";
        downloadBlob(blob, `${base}${transparentBg ? "-transparent" : ""}-${sizeLabel}.png`);
        notify(`High-res PNG${transparentBg ? " (transparent)" : ""} exported (1 credit)`);
      } else if (kind === "tile-svg") {
        const master = toMasterTileState(state);
        downloadText(
          buildKnitSvgDocument(master),
          `${base}-master-tile.svg`,
          "image/svg+xml;charset=utf-8"
        );
        notify("1:1 Master Seamless Tile SVG exported (1 credit)");
      } else if (kind === "tile-eps") {
        const master = toMasterTileState(state);
        downloadText(
          buildKnitEpsDocument(master),
          `${base}-master-tile.eps`,
          "application/postscript;charset=utf-8"
        );
        notify("1:1 Master Seamless Tile EPS exported (1 credit)");
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Export failed", "err");
    } finally {
      setIsExporting(null);
    }
  };

  const geometry = useMemo(
    () => computeKnitGeometry(state),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      state.cols,
      state.rows,
      state.cells,
      state.bgColor,
      state.repeatX,
      state.repeatY,
      state.repeatMode,
      state.stitchStyle,
      state.stitchGap,
      state.ratio,
      state.customWidth,
      state.customHeight,
      state.renderBaseStitches,
    ]
  );

  const previewCardSize = useMemo(() => {
    const aspect = geometry.width / Math.max(1, geometry.height);
    let baseW = previewBox.w;
    let baseH = baseW / aspect;
    if (baseH > previewBox.h) {
      baseH = previewBox.h;
      baseW = baseH * aspect;
    }
    const factor = zoom / 100;
    return {
      width: Math.max(120, Math.round(baseW * factor)),
      height: Math.max(90, Math.round(baseH * factor)),
    };
  }, [geometry.width, geometry.height, previewBox.w, previewBox.h, zoom]);

  const chartCellPx = useMemo(() => {
    const maxDim = Math.max(state.cols, state.rows);
    if (maxDim <= 14) return 22;
    if (maxDim <= 22) return 17;
    if (maxDim <= 32) return 13;
    return 10;
  }, [state.cols, state.rows]);

  return (
    <div className="mono-icons flex min-h-[560px] flex-1 min-w-0 w-full flex-col overflow-hidden bg-background text-foreground select-none">
      {/* Clean Minimal Studio Header */}
      <header className="relative z-40 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-foreground/10 bg-background px-4 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
            <Grid3X3 className="h-4 w-4" />
          </span>
          <h1 className="truncate text-sm font-bold tracking-tight text-foreground">
            KnitCraft Studio
          </h1>
        </div>

        {/* Center Workspace View Switch */}
        <div
          role="tablist"
          aria-label="Workspace view mode"
          className="flex items-center rounded-xl border border-foreground/12 bg-foreground/[0.03] p-0.5"
        >
          {(
            [
              { id: "split", label: "Split", IconComp: Layout },
              { id: "chart", label: "Chart", IconComp: Grid3X3 },
              { id: "preview", label: "Preview", IconComp: Eye },
              { id: "mockup", label: "Mockup", IconComp: Shirt },
            ] as const
          ).map(({ id, label, IconComp }) => {
            const active = viewMode === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setViewMode(id)}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? "bg-primary text-background shadow-sm"
                    : "text-foreground/65 hover:text-foreground"
                }`}
              >
                <IconComp className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Right Primary Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTextModalOpen(true)}
            className="flex h-8 items-center gap-1.5 rounded-xl border border-foreground/15 bg-foreground/[0.03] px-2.5 text-xs font-semibold text-foreground/85 transition hover:border-foreground/30 hover:bg-foreground/[0.06]"
          >
            <Type className="h-3.5 w-3.5 text-primary" />
            <span>Text</span>
          </button>

          <button
            type="button"
            onClick={() => setImageModalOpen(true)}
            className="flex h-8 items-center gap-1.5 rounded-xl border border-foreground/15 bg-foreground/[0.03] px-2.5 text-xs font-semibold text-foreground/85 transition hover:border-foreground/30 hover:bg-foreground/[0.06]"
          >
            <ImagePlus className="h-3.5 w-3.5 text-primary" />
            <span>From Image</span>
          </button>

          <button
            type="button"
            disabled={sendingMetadata}
            onClick={handleSendToMetadata}
            title="Send pattern directly to AI Metadata Generator"
            className="flex h-8 items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-2.5 text-xs font-semibold text-primary transition hover:bg-primary/15 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {sendingMetadata ? "Sending..." : "To Metadata"}
            </span>
          </button>

          <button
            type="button"
            disabled={isExporting !== null}
            onClick={() => handleExportAction("eps")}
            title="Export Pure Vector EPS (1 credit)"
            className="hidden md:flex h-8 items-center gap-1.5 rounded-xl border border-foreground/15 bg-foreground/[0.04] px-3 text-xs font-semibold text-foreground transition hover:border-primary/40 hover:bg-primary/10 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isExporting === "eps" ? "Exporting..." : "EPS"}</span>
          </button>

          {/* Unified Export Dropdown */}
          <div ref={exportMenuRef} className="relative">
            <div className="flex items-center overflow-hidden rounded-xl bg-primary text-background shadow-sm">
              <button
                type="button"
                disabled={isExporting !== null}
                onClick={() => handleExportAction("svg")}
                title="Export Pure Vector SVG (1 credit)"
                className="flex h-8 items-center gap-1.5 px-3 text-xs font-bold transition hover:opacity-90 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{isExporting ? "Exporting..." : "Export SVG"}</span>
              </button>
              <div className="h-5 w-px bg-background/25" />
              <button
                type="button"
                disabled={isExporting !== null}
                onClick={() => setExportMenuOpen((o) => !o)}
                aria-label="More export formats"
                className="flex h-8 items-center px-2 transition hover:opacity-85 disabled:opacity-50"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>

            {exportMenuOpen && (
              <div className="absolute right-0 top-full z-[110] mt-2 w-56 overflow-hidden rounded-2xl border border-foreground/15 bg-background p-1.5 shadow-2xl">
                <div className="px-2.5 py-1 text-[12px] font-bold uppercase tracking-wider text-foreground/45">
                  Vector &amp; Raster (1 credit)
                </div>
                {(
                  [
                    { id: "svg", label: "Pure Vector SVG (Full)" },
                    { id: "eps", label: "Pure Vector EPS (Full)" },
                    { id: "png", label: "High-Res PNG (3000px)" },
                    { id: "png-transparent", label: "Transparent PNG (3000px)" },
                    { id: "tile-svg", label: "1:1 Master Tile SVG" },
                    { id: "tile-eps", label: "1:1 Master Tile EPS" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleExportAction(item.id)}
                    className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-foreground/85 transition hover:bg-foreground/[0.06]"
                  >
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main 3-Zone Studio Body */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row overflow-hidden">
        {/* Left & Center Workspace Panes */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col xl:flex-row overflow-hidden">
          {/* Chart Editor Pane */}
          {(viewMode === "split" || viewMode === "chart") && (
            <section
              aria-label="Stitch chart editor"
              className={`flex min-h-[260px] min-w-0 flex-1 flex-col overflow-hidden bg-foreground/[0.015] ${
                viewMode === "split"
                  ? "border-b xl:border-b-0 xl:border-r border-foreground/10"
                  : ""
              }`}
            >
              {/* Inline Chart Tool, Nudge & Grid Dimension Bar */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-foreground/10 bg-background/60 px-3 py-2">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setTool("brush")}
                    title="Draw Stitch (B)"
                    aria-label="Draw Stitch"
                    className={`flex h-7 items-center gap-1 rounded-lg px-2 text-[13px] font-semibold transition ${
                      tool === "brush"
                        ? "bg-foreground text-background"
                        : "text-foreground/70 hover:bg-foreground/[0.07]"
                    }`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Draw</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTool("fill")}
                    title="Flood Fill (G)"
                    aria-label="Flood Fill"
                    className={`flex h-7 items-center gap-1 rounded-lg px-2 text-[13px] font-semibold transition ${
                      tool === "fill"
                        ? "bg-foreground text-background"
                        : "text-foreground/70 hover:bg-foreground/[0.07]"
                    }`}
                  >
                    <PaintBucketIcon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Fill</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTool("eyedropper")}
                    title="Eyedropper (I)"
                    aria-label="Eyedropper"
                    className={`flex h-7 items-center gap-1 rounded-lg px-2 text-[13px] font-semibold transition ${
                      tool === "eyedropper"
                        ? "bg-foreground text-background"
                        : "text-foreground/70 hover:bg-foreground/[0.07]"
                    }`}
                  >
                    <Pipette className="h-3.5 w-3.5" />
                  </button>

                  <div className="mx-1 h-4 w-px bg-foreground/12" />

                  <button
                    type="button"
                    onClick={() => setState((prev) => ({ ...prev, mirrorX: !prev.mirrorX }))}
                    title="Live Horizontal Symmetry (H)"
                    aria-label="Horizontal Symmetry"
                    aria-pressed={state.mirrorX}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                      state.mirrorX
                        ? "bg-primary/15 text-primary ring-1 ring-primary/40"
                        : "text-foreground/65 hover:bg-foreground/[0.07]"
                    }`}
                  >
                    <FlipHorizontal className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setState((prev) => ({ ...prev, mirrorY: !prev.mirrorY }))}
                    title="Live Vertical Symmetry (V)"
                    aria-label="Vertical Symmetry"
                    aria-pressed={state.mirrorY}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                      state.mirrorY
                        ? "bg-primary/15 text-primary ring-1 ring-primary/40"
                        : "text-foreground/65 hover:bg-foreground/[0.07]"
                    }`}
                  >
                    <FlipVertical className="h-3.5 w-3.5" />
                  </button>

                  <div className="mx-1 h-4 w-px bg-foreground/12" />

                  <button
                    type="button"
                    onClick={() => handleFlipChart("horizontal")}
                    title="Flip Chart Horizontally"
                    aria-label="Flip Chart Horizontally"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-foreground/65 hover:bg-foreground/[0.07]"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFlipChart("vertical")}
                    title="Flip Chart Vertically"
                    aria-label="Flip Chart Vertically"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-foreground/65 hover:bg-foreground/[0.07]"
                  >
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleInvertChart}
                    title="Invert Background & Active Yarn"
                    aria-label="Invert Colors"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-foreground/65 hover:bg-foreground/[0.07]"
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                  </button>

                  <div className="mx-1 h-4 w-px bg-foreground/12" />

                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={undoStack.length === 0}
                    title="Undo (Ctrl+Z)"
                    aria-label="Undo"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-foreground/70 transition hover:bg-foreground/[0.07] disabled:opacity-25"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={redoStack.length === 0}
                    title="Redo (Ctrl+Y)"
                    aria-label="Redo"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-foreground/70 transition hover:bg-foreground/[0.07] disabled:opacity-25"
                  >
                    <Redo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleClearCanvas}
                    title="Clear chart"
                    aria-label="Clear chart"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-foreground/55 transition hover:bg-red-500/10 hover:text-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Integrated Grid Size Steppers */}
                <div className="flex items-center gap-2 rounded-lg border border-foreground/12 bg-background px-2 py-0.5">
                  <div className="flex items-center gap-1">
                    <span className="text-[12px] font-bold uppercase text-foreground/50">W</span>
                    <button
                      type="button"
                      onClick={() => handleResize(-1, 0)}
                      disabled={state.cols <= MIN_GRID_SIZE}
                      aria-label="Decrease columns"
                      className="flex h-5 w-5 items-center justify-center rounded text-foreground/70 hover:bg-foreground/10 disabled:opacity-30"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-5 text-center font-mono text-[13px] font-bold tabular-nums">
                      {state.cols}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleResize(1, 0)}
                      disabled={state.cols >= MAX_GRID_SIZE}
                      aria-label="Increase columns"
                      className="flex h-5 w-5 items-center justify-center rounded text-foreground/70 hover:bg-foreground/10 disabled:opacity-30"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  <span className="text-foreground/25">×</span>
                  <div className="flex items-center gap-1">
                    <span className="text-[12px] font-bold uppercase text-foreground/50">H</span>
                    <button
                      type="button"
                      onClick={() => handleResize(0, -1)}
                      disabled={state.rows <= MIN_GRID_SIZE}
                      aria-label="Decrease rows"
                      className="flex h-5 w-5 items-center justify-center rounded text-foreground/70 hover:bg-foreground/10 disabled:opacity-30"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-5 text-center font-mono text-[13px] font-bold tabular-nums">
                      {state.rows}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleResize(0, 1)}
                      disabled={state.rows >= MAX_GRID_SIZE}
                      aria-label="Increase rows"
                      className="flex h-5 w-5 items-center justify-center rounded text-foreground/70 hover:bg-foreground/10 disabled:opacity-30"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Centered Stitch Grid */}
              <div className="flex flex-1 min-h-0 items-center justify-center overflow-auto p-5">
                <div className="m-auto flex flex-col items-center">
                  <div
                    className="mb-1 flex items-center"
                    style={{ paddingLeft: 22, paddingRight: 22 }}
                  >
                    {Array.from({ length: state.cols }, (_, c) => (
                      <span
                        key={`tc-${c}`}
                        style={{ width: chartCellPx }}
                        className="text-center font-mono text-[12px] font-medium text-foreground/45"
                      >
                        {state.cols - c}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center">
                    <div className="mr-1.5 flex flex-col" style={{ width: 16 }}>
                      {Array.from({ length: state.rows }, (_, r) => (
                        <span
                          key={`lr-${r}`}
                          style={{ height: chartCellPx }}
                          className="flex items-center justify-end font-mono text-[12px] font-medium text-foreground/45"
                        >
                          {state.rows - r}
                        </span>
                      ))}
                    </div>

                    <div
                      role="grid"
                      aria-label="Knit stitch grid"
                      onContextMenu={(e) => e.preventDefault()}
                      className="relative grid overflow-hidden border border-foreground/25 shadow-md"
                      style={{
                        gridTemplateColumns: `repeat(${state.cols}, ${chartCellPx}px)`,
                        gridTemplateRows: `repeat(${state.rows}, ${chartCellPx}px)`,
                        borderRadius: "2px",
                      }}
                    >
                      {state.cells.map((cellColor, idx) => {
                        const r = Math.floor(idx / state.cols);
                        const c = idx % state.cols;
                        return (
                          <div
                            key={idx}
                            role="gridcell"
                            onPointerDown={(e) => handleCellPointerDown(e, r, c)}
                            onPointerEnter={() => handleCellPointerEnter(r, c)}
                            aria-label={`Row ${state.rows - r}, Stitch ${state.cols - c}`}
                            className="cursor-crosshair border-b border-r border-black/15"
                            style={{
                              width: chartCellPx,
                              height: chartCellPx,
                              backgroundColor: cellColor,
                              borderRadius: 0,
                            }}
                          />
                        );
                      })}

                      {state.mirrorX && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 border-l border-dashed border-primary/80"
                        />
                      )}
                      {state.mirrorY && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 border-t border-dashed border-primary/80"
                        />
                      )}
                    </div>

                    <div className="ml-1.5 flex flex-col" style={{ width: 16 }}>
                      {Array.from({ length: state.rows }, (_, r) => (
                        <span
                          key={`rr-${r}`}
                          style={{ height: chartCellPx }}
                          className="flex items-center justify-start font-mono text-[12px] font-medium text-foreground/45"
                        >
                          {state.rows - r}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div
                    className="mt-1 flex items-center"
                    style={{ paddingLeft: 22, paddingRight: 22 }}
                  >
                    {Array.from({ length: state.cols }, (_, c) => (
                      <span
                        key={`bc-${c}`}
                        style={{ width: chartCellPx }}
                        className="text-center font-mono text-[12px] font-medium text-foreground/45"
                      >
                        {state.cols - c}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Live Vector Knit Preview Pane */}
          {(viewMode === "split" || viewMode === "preview") && (
            <section
              ref={previewPaneRef}
              aria-label="Pure vector seamless knit preview"
              className="relative flex min-h-[260px] min-w-0 flex-1 flex-col overflow-hidden bg-background"
              style={{
                backgroundImage:
                  "radial-gradient(circle, color-mix(in srgb, var(--foreground) 10%, transparent) 1px, transparent 1px)",
                backgroundSize: "18px 18px",
              }}
            >
              {/* Preview Top Bar */}
              <div className="flex shrink-0 items-center justify-between border-b border-foreground/10 bg-background/85 px-3 py-2 backdrop-blur-sm">
                <span className="text-[13px] font-semibold uppercase tracking-wider text-foreground/55">
                  Seamless Knit Preview
                </span>
                <div className="flex items-center gap-1 rounded-lg border border-foreground/12 bg-background px-1.5 py-0.5">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(50, z - 25))}
                    aria-label="Zoom out preview"
                    className="flex h-5 w-5 items-center justify-center rounded text-foreground/70 hover:bg-foreground/10"
                  >
                    <ZoomOut className="h-3 w-3" />
                  </button>
                  <span className="w-9 text-center font-mono text-[13px] font-semibold tabular-nums">
                    {zoom}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(250, z + 25))}
                    aria-label="Zoom in preview"
                    className="flex h-5 w-5 items-center justify-center rounded text-foreground/70 hover:bg-foreground/10"
                  >
                    <ZoomIn className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom(100)}
                    title="Reset zoom"
                    aria-label="Reset zoom"
                    className="flex h-5 w-5 items-center justify-center rounded text-foreground/70 hover:bg-foreground/10"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="flex flex-1 min-h-0 min-w-0 overflow-auto p-6">
                <div
                  className="m-auto shrink-0 overflow-hidden rounded-2xl border border-foreground/15 shadow-2xl"
                  style={{
                    width: previewCardSize.width,
                    height: previewCardSize.height,
                  }}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox={`0 0 ${geometry.width} ${geometry.height}`}
                    className="block h-full w-full"
                    role="img"
                    aria-label="Seamless knitted stitch pattern preview"
                  >
                    <defs>
                      <clipPath id="knit-preview-clip">
                        <rect x="0" y="0" width={geometry.width} height={geometry.height} />
                      </clipPath>
                    </defs>
                    <rect
                      x="0"
                      y="0"
                      width={geometry.width}
                      height={geometry.height}
                      fill={geometry.bgColor}
                    />
                    <g clipPath="url(#knit-preview-clip)">
                      {geometry.pathsByColor.map(({ color, svgPath }, idx) => (
                        <path key={`${color}-${idx}`} d={svgPath} fill={color} />
                      ))}
                    </g>
                  </svg>
                </div>
              </div>
            </section>
          )}

          {/* Product Mockup Mode */}
          {viewMode === "mockup" && <KnitMockupView state={state} />}
        </div>

        {/* Right Dedicated MCUSTOCK Inspector Panel */}
        <aside className="mono-icons flex w-full shrink-0 flex-col border-t lg:border-t-0 lg:border-l border-foreground/10 bg-background lg:w-[300px] overflow-y-auto custom-scrollbar">
          <div className="space-y-2.5 p-3">
            <SettingsSearch
              items={searchItems}
              onNavigate={(item) => setInspectorTab(item.tabId as typeof inspectorTab)}
            />
            <TabbedPanel
              activeId={inspectorTab}
              onChange={(id) => setInspectorTab(id as typeof inspectorTab)}
              headerRight={
                <IconButton
                  label="Reset Knit Settings"
                  onClick={() => {
                    commitChange(() => createDefaultKnitState());
                    notify("Reset to default knit chart");
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </IconButton>
              }
              tabs={[
                {
                  id: "style",
                  label: "Style",
                  icon: <Palette className="h-4 w-4" />,
                  content: (
                    <div className="space-y-3 pt-1">
                      <SettingsSection title="Yarn Swatches">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] text-[var(--text-muted)]">Active yarn</span>
                          <div className="flex items-center gap-2">
                            {state.palette.length > 6 && (
                              <button
                                type="button"
                                onClick={handleCleanUnusedSwatches}
                                className="text-[12px] font-semibold text-primary hover:underline"
                              >
                                Clean
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const activeIdx = state.palette.findIndex(
                                  (c) => normalizeHexColor(c) === normalizeHexColor(state.activeColor)
                                );
                                openColorPickerForSwatch(activeIdx >= 0 ? activeIdx : 0);
                              }}
                              title="Click to edit selected swatch color"
                              className="rounded border border-foreground/12 px-1.5 py-0.5 font-mono text-[12px] font-semibold text-foreground/75 hover:border-primary/50 hover:text-primary"
                            >
                              {editingSwatchIdx !== null ? pickerColor : state.activeColor} ✎
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {state.palette.map((color, idx) => {
                            const isEditingThis = editingSwatchIdx === idx;
                            const norm = isEditingThis ? pickerColor : normalizeHexColor(color);
                            const isSelected =
                              isEditingThis ||
                              (editingSwatchIdx === null && normalizeHexColor(state.activeColor) === norm);
                            const isBg = idx === 0;
                            return (
                              <div key={`${norm}-${idx}`} className="group relative">
                                <div
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => setState((prev) => ({ ...prev, activeColor: norm }))}
                                  onDoubleClick={() => openColorPickerForSwatch(idx)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      setState((prev) => ({ ...prev, activeColor: norm }));
                                    }
                                  }}
                                  onContextMenu={(e) => {
                                    e.preventDefault();
                                    handleRemoveSwatch(idx);
                                  }}
                                  title={
                                    isBg
                                      ? `Base Yarn (${norm}) — Double-click to edit`
                                      : `Yarn ${norm} — Double-click to edit, Right-click to remove`
                                  }
                                  aria-label={`Select color ${norm}`}
                                  className={`h-8 w-8 cursor-pointer rounded-lg border ${
                                    isSelected
                                      ? "ring-2 ring-primary ring-offset-2 ring-offset-background border-foreground/40"
                                      : "border-foreground/20"
                                  }`}
                                  style={{ backgroundColor: norm }}
                                />
                                {isBg && (
                                  <span className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-foreground px-1 text-[12px] font-bold uppercase text-background">
                                    BG
                                  </span>
                                )}
                                {!isBg && state.palette.length > 2 && (
                                  <span
                                    role="button"
                                    tabIndex={0}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleRemoveSwatch(idx);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter" || e.key === " ") {
                                        e.preventDefault();
                                        handleRemoveSwatch(idx);
                                      }
                                    }}
                                    aria-label={`Remove ${norm}`}
                                    className="absolute -right-1.5 -top-1.5 z-10 hidden h-4 w-4 cursor-pointer items-center justify-center rounded-full bg-foreground text-[12px] font-bold leading-none text-background shadow group-hover:flex"
                                  >
                                    ×
                                  </span>
                                )}
                              </div>
                            );
                          })}

                          <button
                            type="button"
                            onClick={openColorPickerForNewSwatch}
                            title="Add new yarn color"
                            aria-label="Add new yarn color"
                            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-dashed border-foreground/25 bg-foreground/[0.03] text-foreground/65 hover:border-primary/60 hover:text-primary"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>

                          <input
                            ref={colorPickerRef}
                            type="color"
                            value={pickerColor}
                            onChange={(e) => handleLiveSwatchColorChange(e.target.value)}
                            onBlur={handleColorPickerBlur}
                            className="sr-only"
                            aria-label="Yarn color picker"
                          />
                        </div>
                      </SettingsSection>

                      <SettingsSection
                        title="Stitch Style"
                        onReset={() => setState((prev) => ({ ...prev, stitchStyle: "tulip" }))}
                      >
                        <div className="grid grid-cols-2 gap-1.5">
                          {STITCH_STYLE_OPTIONS.map((opt) => {
                            const active = activeStitchStyle === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setState((prev) => ({ ...prev, stitchStyle: opt.id }))}
                                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                                  active
                                    ? "border-primary bg-primary/15 text-primary"
                                    : "border-foreground/12 bg-foreground/[0.02] text-foreground/80 hover:bg-foreground/[0.06]"
                                }`}
                              >
                                <StitchPreviewIcon styleKind={opt.id} />
                                <span className="truncate">{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </SettingsSection>

                      <SettingsSection title="Yarn Palettes" defaultOpen={false}>
                        <div className="space-y-1.5">
                          {YARN_PALETTES.map((yp) => (
                            <button
                              key={yp.id}
                              type="button"
                              onClick={() => handleApplyYarnPalette(yp)}
                              className="flex w-full items-center justify-between gap-2 rounded-xl border border-foreground/12 bg-foreground/[0.02] px-3 py-2 text-left transition hover:border-primary/40 hover:bg-foreground/[0.05]"
                            >
                              <span className="truncate text-xs font-semibold text-foreground">{yp.name}</span>
                              <span className="flex shrink-0 items-center gap-1" aria-hidden="true">
                                {yp.colors.map((hex) => (
                                  <span
                                    key={hex}
                                    className="h-3.5 w-3.5 rounded-full border border-foreground/15"
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </span>
                            </button>
                          ))}
                        </div>
                      </SettingsSection>
                    </div>
                  ),
                },
                {
                  id: "layout",
                  label: "Layout",
                  icon: <Layout className="h-4 w-4" />,
                  content: (
                    <div className="space-y-3 pt-1">
                      <SettingsSection
                        title="Tile & Repeat"
                        onReset={() =>
                          setState((prev) => ({
                            ...prev,
                            repeatMode: "grid",
                            repeatX: DEFAULT_KNIT_STATE.repeatX,
                            repeatY: DEFAULT_KNIT_STATE.repeatY,
                          }))
                        }
                      >
                        <div className="space-y-1.5">
                          <span className="text-[13px] font-medium text-foreground/70">Repeat Mode</span>
                          <div className="grid grid-cols-3 gap-1">
                            {REPEAT_MODE_OPTIONS.map((opt) => {
                              const active = activeRepeatMode === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() =>
                                    setState((prev) => ({ ...prev, repeatMode: opt.id as KnitRepeatMode }))
                                  }
                                  className={`rounded-lg border py-1.5 text-[13px] font-semibold transition ${
                                    active
                                      ? "border-primary bg-primary/15 text-primary"
                                      : "border-foreground/12 bg-foreground/[0.02] text-foreground/75 hover:bg-foreground/[0.06]"
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-[13px] font-medium text-foreground/70">Repeat Grid</span>
                          <div className="grid grid-cols-5 gap-1">
                            {REPEAT_OPTIONS.map((opt) => {
                              const active = state.repeatX === opt.x && state.repeatY === opt.y;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() =>
                                    setState((prev) => ({ ...prev, repeatX: opt.x, repeatY: opt.y }))
                                  }
                                  className={`rounded-lg border py-1.5 text-[13px] font-semibold transition ${
                                    active
                                      ? "border-primary bg-primary/15 text-primary"
                                      : "border-foreground/12 bg-foreground/[0.02] text-foreground/75 hover:bg-foreground/[0.06]"
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </SettingsSection>

                      <SettingsSection
                        title="Aspect Ratio"
                        onReset={() =>
                          setState((prev) => ({
                            ...prev,
                            ratio: DEFAULT_KNIT_STATE.ratio,
                            customWidth: 1920,
                            customHeight: 1080,
                          }))
                        }
                      >
                        <div className="grid grid-cols-3 gap-1">
                          {RATIO_OPTIONS.map((opt) => {
                            const active = state.ratio === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  setState((prev) => ({
                                    ...prev,
                                    ratio: opt.id as AspectRatioId,
                                    customWidth: prev.customWidth ?? 1920,
                                    customHeight: prev.customHeight ?? 1080,
                                  }))
                                }
                                className={`rounded-lg border py-1.5 text-[13px] font-semibold transition ${
                                  active
                                    ? "border-primary bg-primary/15 text-primary"
                                    : "border-foreground/12 bg-foreground/[0.02] text-foreground/75 hover:bg-foreground/[0.06]"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>

                        {state.ratio === "custom" && (
                          <div className="mt-2 flex items-end gap-1.5">
                            <div className="min-w-0 flex-1">
                              <NumberInput
                                label="Width"
                                value={state.customWidth ?? 1920}
                                min={100}
                                max={8000}
                                unit="px"
                                onChange={(v) => setState((prev) => ({ ...prev, customWidth: v }))}
                              />
                            </div>
                            <IconButton
                              label="Swap width and height"
                              onClick={() =>
                                setState((prev) => ({
                                  ...prev,
                                  customWidth: prev.customHeight ?? 1080,
                                  customHeight: prev.customWidth ?? 1920,
                                }))
                              }
                            >
                              <ArrowLeftRight className="h-3.5 w-3.5" />
                            </IconButton>
                            <div className="min-w-0 flex-1">
                              <NumberInput
                                label="Height"
                                value={state.customHeight ?? 1080}
                                min={100}
                                max={8000}
                                unit="px"
                                onChange={(v) => setState((prev) => ({ ...prev, customHeight: v }))}
                              />
                            </div>
                          </div>
                        )}
                      </SettingsSection>
                    </div>
                  ),
                },
                {
                  id: "effects",
                  label: "Effects",
                  icon: <SlidersHorizontal className="h-4 w-4" />,
                  content: (
                    <div className="space-y-3 pt-1">
                      <SettingsSection
                        title="Stitch Spacing & Texture"
                        onReset={() =>
                          setState((prev) => ({
                            ...prev,
                            stitchGap: 0,
                            renderBaseStitches: DEFAULT_KNIT_STATE.renderBaseStitches,
                          }))
                        }
                      >
                        <SliderRow
                          label="Stitch Gap"
                          value={state.stitchGap ?? 0}
                          min={-4}
                          max={10}
                          step={0.5}
                          unit="px"
                          onChange={(v) => setState((prev) => ({ ...prev, stitchGap: v }))}
                        />
                        <ToggleRow
                          label="Knit Base Texture"
                          checked={state.renderBaseStitches}
                          onChange={(v) => setState((prev) => ({ ...prev, renderBaseStitches: v }))}
                        />
                      </SettingsSection>
                    </div>
                  ),
                },
                {
                  id: "create",
                  label: "Create",
                  icon: <Grid3X3 className="h-4 w-4" />,
                  content: (
                    <div className="space-y-3 pt-1">
                      <SettingsSection title="Pattern Templates">
                        <div className="grid grid-cols-2 gap-2">
                          {KNIT_PRESETS.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => handleApplyPreset(preset)}
                              className="flex items-center gap-2 rounded-xl border border-foreground/12 bg-foreground/[0.02] p-2 text-left transition hover:border-primary/40 hover:bg-foreground/[0.05]"
                            >
                              <PresetMiniGrid preset={preset} />
                              <span className="line-clamp-2 text-[13px] font-semibold leading-tight text-foreground">
                                {preset.name}
                              </span>
                            </button>
                          ))}
                        </div>
                      </SettingsSection>
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </aside>
      </div>

      {/* Text to Knit Modal */}
      {textModalOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-foreground/15 bg-background p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-foreground/10 pb-3">
              <div className="flex items-center gap-2">
                <Type className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-bold text-foreground">Text to Knit Chart</h2>
              </div>
              <button
                type="button"
                onClick={() => setTextModalOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-foreground/60 hover:bg-foreground/10"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground/80">
                  Word or Monogram (A–Z, 0–9, * = Heart)
                </label>
                <input
                  type="text"
                  value={knitTextInput}
                  onChange={(e) => setKnitTextInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleStampText();
                  }}
                  maxLength={12}
                  placeholder="LOVE * 2027"
                  className="!w-full !rounded-xl !border !border-foreground/20 !bg-foreground/[0.03] !px-3 !py-2 !font-mono !text-sm !font-bold uppercase !text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="rounded-xl border border-foreground/12 bg-foreground/[0.02] px-3 py-1">
                <ToggleRow
                  label="Auto-expand grid width to fit text"
                  checked={autoFitText}
                  onChange={setAutoFitText}
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setTextModalOpen(false)}
                  className="rounded-xl border border-foreground/15 px-3.5 py-2 text-xs font-semibold text-foreground/80 hover:bg-foreground/[0.06]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!knitTextInput.trim()}
                  onClick={handleStampText}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-background shadow-sm transition hover:opacity-90 disabled:opacity-40"
                >
                  Apply Text
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* From Image Modal */}
      {imageModalOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-foreground/15 bg-background p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-foreground/10 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-bold text-foreground">
                  Convert Image to Knit Chart
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setImageModalOpen(false);
                  setSelectedFile(null);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-foreground/60 hover:bg-foreground/10"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-foreground/25 bg-foreground/[0.02] px-4 py-6 text-center transition hover:border-primary/50 hover:bg-primary/5"
              >
                {previewImgUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewImgUrl}
                    alt="Selected reference"
                    className="max-h-36 rounded-lg object-contain"
                  />
                ) : (
                  <>
                    <Upload className="h-6 w-6 text-primary" />
                    <span className="text-xs font-semibold text-foreground">
                      Click to upload PNG, JPG, WebP, or SVG
                    </span>
                    <span className="text-[13px] text-foreground/50">
                      Auto-mapped to {state.cols} × {state.rows} stitches
                    </span>
                  </>
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />

              <div className="space-y-3 rounded-xl border border-foreground/10 bg-foreground/[0.02] p-3">
                <SliderRow
                  label="Max Yarn Colors"
                  value={maxImageColors}
                  min={2}
                  max={8}
                  step={1}
                  onChange={setMaxImageColors}
                />
                <SliderRow
                  label="Background Cleanup Threshold"
                  value={bgSensitivity}
                  min={5}
                  max={80}
                  step={1}
                  onChange={setBgSensitivity}
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setImageModalOpen(false);
                    setSelectedFile(null);
                  }}
                  className="rounded-xl border border-foreground/15 px-3.5 py-2 text-xs font-semibold text-foreground/80 hover:bg-foreground/[0.06]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!selectedFile || convertingImg}
                  onClick={handleConvertImage}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-background shadow-sm transition hover:opacity-90 disabled:opacity-40"
                >
                  {convertingImg ? "Converting..." : "Apply to Chart"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Banner */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-[130] rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-xl backdrop-blur-md ${
            toast.tone === "err"
              ? "border-red-500/30 bg-red-500/15 text-red-400"
              : "border-primary/30 bg-background/95 text-foreground"
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
