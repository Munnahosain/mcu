"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CanvasWorkspace } from './components/CanvasWorkspace';
import { ExportModal } from './components/ExportModal';
import { LeftSidebar } from './components/LeftSidebar';
import { RightInspector } from './components/RightInspector';
import { SheetArtboard } from './components/SheetArtboard';
import { TopBar } from './components/TopBar';
import { decodeImagePixels } from './engine/exporter';
import { runStickerPipeline } from './engine/pipeline';
import {
  BUILT_IN_PRESETS,
  DEFAULT_MASK_SETTINGS,
  DEFAULT_PARAMS,
  loadCustomPresets,
  saveCustomPresets,
} from './engine/presets';
import { PreviewWorkerRequest, PreviewWorkerResponse } from './engine/previewWorker';
import { generateSampleBlob } from './engine/samples';
import { generateUniqueBackgroundSettings } from './engine/sheetDecor';
import {
  regenerateShapeVariant,
  translateShapePoints,
  translateSprayParticles,
} from './engine/shapes';
import '@fontsource/anton/400.css';
import '@fontsource/oswald/500.css';
import '@fontsource/oswald/600.css';
import '@fontsource/oswald/700.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './pressmark.css';
import { pressmarkHidden } from './visible';
import {
  BrushTool,
  CanvasBackdrop,
  HistorySnapshot,
  LeftTab,
  MaskSettings,
  PipelineOutput,
  Preset,
  SheetPlacement,
  SheetSettings,
  SheetShape,
  StickerItem,
  StickerParams,
  TextLayer,
  WorkerRequest,
  WorkerResponse,
  WorkspaceView,
} from './engine/types';

const PREVIEW_MAX_DIM = 640;
const PRESET_THUMB_DIM = 128;
const MAX_HISTORY = 24;

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function makeNeutralMask(width: number, height: number): Uint8Array {
  const m = new Uint8Array(width * height);
  m.fill(128);
  return m;
}

function makeSnapshot(item: StickerItem): HistorySnapshot {
  return {
    params: { ...item.params, customPalette: [...item.params.customPalette] },
    maskSettings: {
      ...item.maskSettings,
      samplePoints: item.maskSettings.samplePoints.map((p) => ({ ...p })),
    },
    manualMask: new Uint8Array(item.manualMask),
  };
}

function downsamplePreview(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  maxDim: number
): { pixels: Uint8ClampedArray; width: number; height: number } {
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));
  const tmp = document.createElement('canvas');
  tmp.width = srcW;
  tmp.height = srcH;
  const tCtx = tmp.getContext('2d');
  if (!tCtx) return { pixels: src, width: srcW, height: srcH };
  tCtx.putImageData(new ImageData(new Uint8ClampedArray(src), srcW, srcH), 0, 0);

  const dst = document.createElement('canvas');
  dst.width = width;
  dst.height = height;
  const dCtx = dst.getContext('2d', { willReadFrequently: true });
  if (!dCtx) return { pixels: src, width: srcW, height: srcH };
  dCtx.imageSmoothingEnabled = true;
  dCtx.imageSmoothingQuality = 'high';
  dCtx.drawImage(tmp, 0, 0, width, height);
  return { pixels: dCtx.getImageData(0, 0, width, height).data, width, height };
}

function resampleMaskSimple(
  src: Uint8Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number
): Uint8Array {
  const out = new Uint8Array(dstW * dstH);
  for (let y = 0; y < dstH; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y / dstH) * srcH));
    for (let x = 0; x < dstW; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x / dstW) * srcW));
      out[y * dstW + x] = src[sy * srcW + sx];
    }
  }
  return out;
}

export default function App() {
  const [view, setView] = useState<WorkspaceView>('studio');
  const [leftTab, setLeftTab] = useState<LeftTab>('presets');
  const [backdrop, setBackdrop] = useState<CanvasBackdrop>('checkerboard');
  const [showOriginal, setShowOriginal] = useState(false);

  const [items, setItems] = useState<StickerItem[]>([]);
  const [shapes, setShapes] = useState<SheetShape[]>([]);
  const [textLayers, setTextLayers] = useState<TextLayer[]>([]);
  const [layerOrder, setLayerOrder] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeShapeId, setActiveShapeId] = useState<string | null>(null);
  const [activeTextId, setActiveTextId] = useState<string | null>(null);
  // Stored separately from `items` so updating thumbnails NEVER re-triggers the processing worker!
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [presetPreviews, setPresetPreviews] = useState<Record<string, string>>({});
  const [defaultSampleSource, setDefaultSampleSource] = useState<{
    pixels: Uint8ClampedArray;
    width: number;
    height: number;
  } | null>(null);

  const [customPresets, setCustomPresets] = useState<Preset[]>(() => loadCustomPresets());
  const allPresets = useMemo(() => [...BUILT_IN_PRESETS, ...customPresets], [customPresets]);

  const [brushTool, setBrushTool] = useState<BrushTool>('none');
  const [brushSize, setBrushSize] = useState(26);
  const [brushHardness, setBrushHardness] = useState(75);
  const [showMaskOnly, setShowMaskOnly] = useState(false);

  // Pair every processed buffer with the EXACT itemId it belongs to (prevents cross-item blink/overwrite!)
  const [processedState, setProcessedState] = useState<{
    itemId: string;
    output: PipelineOutput;
  } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [sheetSettings, setSheetSettings] = useState<SheetSettings>({
    width: 2560,
    height: 1440,
    preset: 'wide',
    gap: 24,
    scale: 95,
    background: 'color',
    bgColor: '#3E5236',
    bgColorSecondary: '#C96850',
    bgColorTertiary: '#F2E8D5',
    splitStyle: 'diagonal',
    splitAngle: -20,
    splitPosition: 60,
    splitSeed: 2026,
    bgImageUrl: null,
    bgImageFit: 'cover',
    patternOverlay: 'none',
    patternColor: '#FFFFFF',
    patternScale: 38,
    patternOpacity: 24,
    patternRotation: 0,
    patternJitter: 0,
    patternSeed: 101,
    speckleEnabled: false,
    speckleOpacity: 48,
    speckleCount: 180,
    speckleSize: 100,
    speckleSeed: 404,
    paperTexture: false,
    showGrid: false,
  });
  const [sheetPlacements, setSheetPlacements] = useState<SheetPlacement[]>([]);

  const workerRef = useRef<Worker | null>(null);
  const previewWorkerRef = useRef<Worker | null>(null);
  const jobCounterRef = useRef(0);
  const previewJobCounterRef = useRef(0);
  const debounceTimerRef = useRef<number | null>(null);
  const processingShowTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const sliderHistoryTimerRef = useRef<number | null>(null);

  const activeItem = useMemo(
    () => items.find((i) => i.id === activeId) || null,
    [items, activeId]
  );

  // Extract narrow references so thumbnail or history metadata updates never re-trigger worker
  const activeItemId = activeItem?.id ?? null;
  const activePreviewPixels = activeItem?.previewPixels ?? null;
  const activePreviewWidth = activeItem?.previewWidth ?? 0;
  const activePreviewHeight = activeItem?.previewHeight ?? 0;
  const activeParams = activeItem?.params ?? null;
  const activeMaskSettings = activeItem?.maskSettings ?? null;
  const activeManualMask = activeItem?.manualMask ?? null;

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Load one tiny sample illustration in-memory to render real preset card previews before upload
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const blob = await generateSampleBlob('alpine-compass', 160);
        const url = URL.createObjectURL(blob);
        try {
          const decoded = await decodeImagePixels(url, PRESET_THUMB_DIM);
          if (!cancelled) {
            setDefaultSampleSource({
              pixels: decoded.pixels,
              width: decoded.width,
              height: decoded.height,
            });
          }
        } finally {
          URL.revokeObjectURL(url);
        }
      } catch {
        // Silent fallback
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Boot primary Web Worker for deterministic live canvas rendering
  useEffect(() => {
    const worker = new Worker(new URL('./engine/stickerWorker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      if (msg.jobId !== jobCounterRef.current) return;
      if (processingShowTimerRef.current) {
        window.clearTimeout(processingShowTimerRef.current);
        processingShowTimerRef.current = null;
      }
      setProcessing(false);
      if (msg.type === 'result' && msg.result) {
        setProcessedState({ itemId: msg.itemId, output: msg.result });
      } else if (msg.type === 'error') {
        notify(msg.error || 'Processing error occurred.');
      }
    };

    workerRef.current = worker;
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [notify]);

  // Boot dedicated lightweight Web Worker for real visual preset thumbnail previews
  useEffect(() => {
    const worker = new Worker(new URL('./engine/previewWorker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (event: MessageEvent<PreviewWorkerResponse>) => {
      const msg = event.data;
      if (msg.jobId !== previewJobCounterRef.current) return;
      const canvas = document.createElement('canvas');
      canvas.width = msg.width;
      canvas.height = msg.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.putImageData(
        new ImageData(new Uint8ClampedArray(msg.pixels), msg.width, msg.height),
        0,
        0
      );
      const dataUrl = canvas.toDataURL('image/png');
      setPresetPreviews((prev) => ({ ...prev, [msg.presetId]: dataUrl }));
    };

    previewWorkerRef.current = worker;
    return () => {
      worker.terminate();
      previewWorkerRef.current = null;
    };
  }, []);

  // Render real mini sticker previews for every preset card when image or mask changes
  useEffect(() => {
    const worker = previewWorkerRef.current;
    if (!worker) return;

    const timer = window.setTimeout(() => {
      let srcPixels: Uint8ClampedArray | null = null;
      let width = 0;
      let height = 0;
      let maskSettings: MaskSettings = DEFAULT_MASK_SETTINGS;
      let manualMask: Uint8Array | null = null;

      if (activePreviewPixels && activePreviewWidth > 0 && activeMaskSettings) {
        const ds = downsamplePreview(
          activePreviewPixels,
          activePreviewWidth,
          activePreviewHeight,
          PRESET_THUMB_DIM
        );
        srcPixels = ds.pixels;
        width = ds.width;
        height = ds.height;
        maskSettings = activeMaskSettings;
        if (activeManualMask) {
          manualMask = resampleMaskSimple(
            activeManualMask,
            activePreviewWidth,
            activePreviewHeight,
            width,
            height
          );
        }
      } else if (defaultSampleSource) {
        srcPixels = defaultSampleSource.pixels;
        width = defaultSampleSource.width;
        height = defaultSampleSource.height;
      }

      if (!srcPixels || width === 0 || height === 0) return;

      const jobId = ++previewJobCounterRef.current;
      const req: PreviewWorkerRequest = {
        type: 'generate-previews',
        jobId,
        srcPixels,
        width,
        height,
        maskSettings,
        manualMask,
        presets: allPresets.map((p) => ({ id: p.id, params: p.params })),
      };
      worker.postMessage(req);
    }, 140);

    return () => window.clearTimeout(timer);
  }, [
    activeItemId,
    activePreviewPixels,
    activePreviewWidth,
    activePreviewHeight,
    activeMaskSettings,
    activeManualMask,
    defaultSampleSource,
    allPresets,
  ]);

  // Primary live processing dispatch — strictly keyed on actual pixel/setting inputs (NO infinite loop!)
  useEffect(() => {
    if (!activeItemId || !activePreviewPixels || !activeParams || !activeMaskSettings || !workerRef.current) {
      setProcessedState(null);
      setProcessing(false);
      return;
    }

    if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
    if (processingShowTimerRef.current) window.clearTimeout(processingShowTimerRef.current);

    // Delay showing subtle spinner so fast updates never flicker
    processingShowTimerRef.current = window.setTimeout(() => {
      setProcessing(true);
    }, 220);

    debounceTimerRef.current = window.setTimeout(() => {
      const jobId = ++jobCounterRef.current;
      const req: WorkerRequest = {
        type: 'process',
        jobId,
        itemId: activeItemId,
        payload: {
          srcPixels: activePreviewPixels,
          width: activePreviewWidth,
          height: activePreviewHeight,
          manualMask: activeManualMask,
          maskSettings: activeMaskSettings,
          params: activeParams,
          radiusScale: Math.max(activePreviewWidth, activePreviewHeight) / PREVIEW_MAX_DIM,
          showMaskOnly,
        },
      };
      workerRef.current?.postMessage(req);
    }, 45);

    return () => {
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
      if (processingShowTimerRef.current) {
        window.clearTimeout(processingShowTimerRef.current);
        processingShowTimerRef.current = null;
      }
    };
  }, [
    activeItemId,
    activePreviewPixels,
    activePreviewWidth,
    activePreviewHeight,
    activeParams,
    activeMaskSettings,
    activeManualMask,
    showMaskOnly,
  ]);

  // Store thumbnail strictly under processedState.itemId (NEVER activeId!) to prevent cross-item overwrite bug
  useEffect(() => {
    if (!processedState || showMaskOnly) return;
    const { itemId, output } = processedState;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 220 / Math.max(output.width, output.height));
    canvas.width = Math.max(1, Math.round(output.width * scale));
    canvas.height = Math.max(1, Math.round(output.height * scale));
    const tmp = document.createElement('canvas');
    tmp.width = output.width;
    tmp.height = output.height;
    const tCtx = tmp.getContext('2d');
    const cCtx = canvas.getContext('2d');
    if (!tCtx || !cCtx) return;
    tCtx.putImageData(
      new ImageData(new Uint8ClampedArray(output.pixels), output.width, output.height),
      0,
      0
    );
    cCtx.drawImage(tmp, 0, 0, canvas.width, canvas.height);
    const thumb = canvas.toDataURL('image/png');
    setThumbnails((prev) => ({ ...prev, [itemId]: thumb }));
  }, [processedState, showMaskOnly]);

  const addBlobAsItem = useCallback(async (blob: Blob, name: string, sourceFile?: File) => {
    const url = URL.createObjectURL(blob);
    try {
      const decoded = await decodeImagePixels(url, PREVIEW_MAX_DIM);
      const mask = makeNeutralMask(decoded.width, decoded.height);
      const baseParams: StickerParams = {
        ...DEFAULT_PARAMS,
        customPalette: [...DEFAULT_PARAMS.customPalette],
      };
      const baseMaskSettings: MaskSettings = {
        ...DEFAULT_MASK_SETTINGS,
        samplePoints: [],
      };
      const newItem: StickerItem = {
        id: `stk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name,
        mimeType: blob.type || 'image/png',
        originalWidth: decoded.origW,
        originalHeight: decoded.origH,
        previewWidth: decoded.width,
        previewHeight: decoded.height,
        sourceUrl: url,
        sourceFile,
        previewPixels: decoded.pixels,
        manualMask: mask,
        maskSettings: baseMaskSettings,
        params: baseParams,
        activePresetId: 'vintage-retro',
        visible: true,
        history: [
          {
            params: { ...baseParams, customPalette: [...baseParams.customPalette] },
            maskSettings: { ...baseMaskSettings, samplePoints: [] },
            manualMask: new Uint8Array(mask),
          },
        ],
        historyIndex: 0,
      };

      setItems((prev) => [...prev, newItem]);
      setLayerOrder((prev) => [...prev, newItem.id]);
      setActiveId(newItem.id);
      setActiveShapeId(null);
      setView('studio');
      setShowOriginal(false);
      return newItem;
    } catch (err) {
      URL.revokeObjectURL(url);
      throw err;
    }
  }, []);

  const handleFilesSelected = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files).filter(
        (f) => /\.(png|jpe?g)$/i.test(f.name) || f.type === 'image/png' || f.type === 'image/jpeg'
      );
      if (list.length === 0) {
        notify('PNG / JPG only');
        return;
      }
      let loaded = 0;
      for (const file of list) {
        try {
          await addBlobAsItem(file, file.name, file);
          loaded++;
        } catch {
          notify(`Failed: ${file.name}`);
        }
      }
      if (loaded > 1) notify(`Added ${loaded} images`);
    },
    [addBlobAsItem, notify]
  );

  const handleBgImageSelected = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setSheetSettings((prev) => ({
            ...prev,
            background: 'image',
            bgImageUrl: reader.result as string,
          }));
        }
      };
      reader.onerror = () => notify('Failed to read background image.');
      reader.readAsDataURL(file);
    },
    [notify]
  );

  const handleClearBgImage = useCallback(() => {
    setSheetSettings((prev) => ({
      ...prev,
      background: 'color',
      bgImageUrl: null,
    }));
  }, []);

  const computeAutoPlacements = useCallback(
    (list: StickerItem[], cfg: SheetSettings): SheetPlacement[] => {
      const n = list.length;
      if (n === 0) return [];
      const cols = Math.max(1, Math.ceil(Math.sqrt((n * cfg.width) / Math.max(1, cfg.height))));
      const rows = Math.max(1, Math.ceil(n / cols));
      const padX = 0.08;
      const padY = 0.08;
      const spanX = 1 - padX * 2;
      const spanY = 1 - padY * 2;
      return list.map((it, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        return {
          itemId: it.id,
          x: padX + ((col + 0.5) / cols) * spanX,
          y: padY + ((row + 0.5) / rows) * spanY,
          scale: 1,
          rotation: 0,
        };
      });
    },
    []
  );

  const computeRandomizedPlacements = useCallback(
    (list: StickerItem[], cfg: SheetSettings): SheetPlacement[] => {
      const n = list.length;
      if (n === 0) return [];
      // Shuffle slot indices so every click re-orders where stickers land
      const cols = Math.max(1, Math.ceil(Math.sqrt((n * cfg.width) / Math.max(1, cfg.height))));
      const rows = Math.max(1, Math.ceil(n / cols));
      const slots: Array<{ col: number; row: number }> = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          slots.push({ col: c, row: r });
        }
      }
      for (let i = slots.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = slots[i];
        slots[i] = slots[j];
        slots[j] = tmp;
      }

      const padX = 0.12;
      const padY = 0.14;
      const spanX = 1 - padX * 2;
      const spanY = 1 - padY * 2;
      const cellW = spanX / cols;
      const cellH = spanY / rows;

      return list.map((it, idx) => {
        const slot = slots[idx % slots.length];
        const jx = (Math.random() - 0.5) * cellW * 0.42;
        const jy = (Math.random() - 0.5) * cellH * 0.42;
        const x = Math.max(0.1, Math.min(0.9, padX + (slot.col + 0.5) * cellW + jx));
        const y = Math.max(0.12, Math.min(0.88, padY + (slot.row + 0.5) * cellH + jy));
        // Create organic focal size hierarchy like editorial collages
        const isHero = idx === Math.floor(n / 2) && n >= 3;
        const scale = isHero
          ? Number((1.18 + Math.random() * 0.28).toFixed(2))
          : Number((0.68 + Math.random() * 0.52).toFixed(2));
        const rotation = Math.round((Math.random() - 0.5) * 30);
        return { itemId: it.id, x, y, scale, rotation };
      });
    },
    []
  );

  // Keep sheetPlacements synced cleanly whenever items are added or removed while preserving existing arrangements
  useEffect(() => {
    setSheetPlacements((prev) => {
      const existingIds = new Set(prev.map((p) => p.itemId));
      const itemIds = new Set(items.map((i) => i.id));
      const filtered = prev.filter((p) => itemIds.has(p.itemId));
      const added = items.filter((i) => !existingIds.has(i.id));
      if (added.length === 0) return filtered;
      if (filtered.length === 0) {
        return computeAutoPlacements(items, sheetSettings);
      }
      const next = [...filtered];
      added.forEach((it, idx) => {
        next.push({
          itemId: it.id,
          x: Math.min(0.88, 0.22 + ((filtered.length + idx) * 0.14) % 0.62),
          y: Math.min(0.84, 0.26 + ((filtered.length + idx) * 0.11) % 0.54),
          scale: 1,
          rotation: 0,
        });
      });
      return next;
    });
  }, [items, computeAutoPlacements, sheetSettings]);

  const handleAutoLayoutSheet = useCallback(() => {
    setSheetPlacements(computeAutoPlacements(items, sheetSettings));
  }, [items, sheetSettings, computeAutoPlacements]);

  const handleRandomizeSheet = useCallback(() => {
    const visible = items.filter((it) => it.visible !== false);
    const hidden = items.filter((it) => it.visible === false);
    const randomized = computeRandomizedPlacements(visible, sheetSettings);
    const keptHidden = hidden.map((it) => {
      const existing = sheetPlacements.find((p) => p.itemId === it.id);
      return existing || { itemId: it.id, x: 0.5, y: 0.5, scale: 1, rotation: 0 };
    });
    setSheetPlacements([...randomized, ...keptHidden]);
  }, [items, sheetSettings, sheetPlacements, computeRandomizedPlacements]);

  const handleShuffleAll = useCallback(() => {
    const bgPatch = generateUniqueBackgroundSettings(sheetSettings, false);
    setSheetSettings((prev) => ({ ...prev, ...bgPatch }));
    setShapes((prev) =>
      prev.map((sh) => ({
        ...sh,
        ...regenerateShapeVariant(sh),
      }))
    );
    if (items.length > 0) {
      const visible = items.filter((it) => it.visible !== false);
      const hidden = items.filter((it) => it.visible === false);
      const randomized = computeRandomizedPlacements(visible, sheetSettings);
      const keptHidden = hidden.map((it) => {
        const existing = sheetPlacements.find((p) => p.itemId === it.id);
        return existing || { itemId: it.id, x: 0.5, y: 0.5, scale: 1, rotation: 0 };
      });
      setSheetPlacements([...randomized, ...keptHidden]);
    }
    notify('Generated unique variation');
  }, [items, sheetSettings, sheetPlacements, computeRandomizedPlacements, notify]);

  const handleUpdatePlacement = useCallback((itemId: string, patch: Partial<SheetPlacement>) => {
    setSheetPlacements((prev) =>
      prev.map((p) => (p.itemId === itemId ? { ...p, ...patch } : p))
    );
  }, []);

  const handleAddShape = useCallback((shape: SheetShape) => {
    setShapes((prev) => [...prev, shape]);
    setLayerOrder((prev) => [...prev, shape.id]);
    setActiveShapeId(shape.id);
    setActiveTextId(null);
  }, []);

  const handleUpdateShape = useCallback((id: string, patch: Partial<SheetShape>) => {
    setShapes((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);

  const handleDeleteShape = useCallback(
    (id: string) => {
      setShapes((prev) => prev.filter((s) => s.id !== id));
      setLayerOrder((prev) => prev.filter((lid) => lid !== id));
      if (activeShapeId === id) setActiveShapeId(null);
    },
    [activeShapeId]
  );

  const handleAddText = useCallback((layer: TextLayer) => {
    setTextLayers((prev) => [...prev, layer]);
    setLayerOrder((prev) => [...prev, layer.id]);
    setActiveTextId(layer.id);
    setActiveShapeId(null);
  }, []);

  const handleUpdateText = useCallback((id: string, patch: Partial<TextLayer>) => {
    setTextLayers((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  const handleDeleteText = useCallback(
    (id: string) => {
      setTextLayers((prev) => prev.filter((t) => t.id !== id));
      setLayerOrder((prev) => prev.filter((lid) => lid !== id));
      if (activeTextId === id) setActiveTextId(null);
    },
    [activeTextId]
  );

  const handleDeleteItem = useCallback(
    (id: string) => {
      setItems((prev) => {
        const target = prev.find((i) => i.id === id);
        const next = prev.filter((i) => i.id !== id);
        if (
          target?.sourceUrl.startsWith('blob:') &&
          !next.some((other) => other.sourceUrl === target.sourceUrl)
        ) {
          URL.revokeObjectURL(target.sourceUrl);
        }
        if (activeId === id) setActiveId(next[next.length - 1]?.id || null);
        return next;
      });
      setLayerOrder((prev) => prev.filter((lid) => lid !== id));
      setThumbnails((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    },
    [activeId]
  );

  const handleDeleteLayer = useCallback(
    (id: string) => {
      if (shapes.some((s) => s.id === id)) handleDeleteShape(id);
      else if (textLayers.some((t) => t.id === id)) handleDeleteText(id);
      else handleDeleteItem(id);
    },
    [shapes, textLayers, handleDeleteShape, handleDeleteText, handleDeleteItem]
  );

  const handleToggleLayerVisible = useCallback((id: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, visible: item.visible === false ? true : false } : item))
    );
    setShapes((prev) =>
      prev.map((sh) => (sh.id === id ? { ...sh, visible: !sh.visible } : sh))
    );
    setTextLayers((prev) =>
      prev.map((tx) => (tx.id === id ? { ...tx, visible: !tx.visible } : tx))
    );
  }, []);

  const handleReorderLayers = useCallback((dragId: string, targetId: string) => {
    if (dragId === targetId) return;
    setLayerOrder((prev) => {
      const next = [...prev];
      const fromIdx = next.indexOf(dragId);
      const toIdx = next.indexOf(targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  }, []);

  const handleDuplicateLayer = useCallback(
    (id: string) => {
      const shape = shapes.find((s) => s.id === id);
      if (shape) {
        const newId = `shp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const cloned: SheetShape = {
          ...shape,
          id: newId,
          name: `${shape.name} Copy`,
          points: translateShapePoints(shape.points, 0.03, 0.03),
          ...(shape.sprayParticles
            ? { sprayParticles: translateSprayParticles(shape.sprayParticles, 0.03, 0.03) }
            : {}),
          ...(shape.bounds
            ? {
                bounds: {
                  minX: shape.bounds.minX + 0.03,
                  maxX: shape.bounds.maxX + 0.03,
                  minY: shape.bounds.minY + 0.03,
                  maxY: shape.bounds.maxY + 0.03,
                },
              }
            : {}),
        };
        setShapes((prev) => [...prev, cloned]);
        setLayerOrder((prev) => {
          const idx = prev.indexOf(id);
          const next = [...prev];
          next.splice(idx === -1 ? next.length : idx + 1, 0, newId);
          return next;
        });
        setActiveShapeId(newId);
        setActiveTextId(null);
        return;
      }

      const tx = textLayers.find((t) => t.id === id);
      if (tx) {
        const newId = `txt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const cloned: TextLayer = {
          ...tx,
          id: newId,
          name: `${tx.name} Copy`,
          x: Math.min(0.92, tx.x + 0.03),
          y: Math.min(0.92, tx.y + 0.03),
        };
        setTextLayers((prev) => [...prev, cloned]);
        setLayerOrder((prev) => {
          const idx = prev.indexOf(id);
          const next = [...prev];
          next.splice(idx === -1 ? next.length : idx + 1, 0, newId);
          return next;
        });
        setActiveTextId(newId);
        setActiveShapeId(null);
        return;
      }

      const source = items.find((i) => i.id === id);
      if (!source) return;
      const newId = `stk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const cloned: StickerItem = {
        ...source,
        id: newId,
        name: `${source.name.replace(/\.[^/.]+$/, '')}_copy.png`,
        previewPixels: source.previewPixels,
        manualMask: new Uint8Array(source.manualMask),
        maskSettings: {
          ...source.maskSettings,
          samplePoints: source.maskSettings.samplePoints.map((p) => ({ ...p })),
        },
        params: {
          ...source.params,
          customPalette: [...source.params.customPalette],
        },
        visible: true,
        history: [makeSnapshot(source)],
        historyIndex: 0,
      };
      setItems((prev) => [...prev, cloned]);
      setLayerOrder((prev) => {
        const idx = prev.indexOf(id);
        const next = [...prev];
        next.splice(idx === -1 ? next.length : idx + 1, 0, newId);
        return next;
      });
      if (thumbnails[id]) {
        setThumbnails((prev) => ({ ...prev, [newId]: thumbnails[id] }));
      }
      const existingPlacement = sheetPlacements.find((p) => p.itemId === id);
      setSheetPlacements((prev) => [
        ...prev,
        {
          itemId: newId,
          x: Math.min(0.9, (existingPlacement?.x ?? 0.5) + 0.05),
          y: Math.min(0.9, (existingPlacement?.y ?? 0.5) + 0.05),
          scale: existingPlacement?.scale ?? 1,
          rotation: Math.max(-35, Math.min(35, (existingPlacement?.rotation ?? 0) + 6)),
        },
      ]);
      setActiveId(newId);
      setActiveShapeId(null);
      setActiveTextId(null);
    },
    [items, shapes, textLayers, thumbnails, sheetPlacements]
  );

  const mutateActiveItem = useCallback(
    (updater: (item: StickerItem) => StickerItem, commitHistory: boolean) => {
      if (!activeId) return;
      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== activeId) return item;
          const updated = updater(item);
          if (!commitHistory) return updated;

          const trimmed = updated.history.slice(0, updated.historyIndex + 1);
          const snap = makeSnapshot(updated);
          const nextHistory = [...trimmed, snap].slice(-MAX_HISTORY);
          return {
            ...updated,
            history: nextHistory,
            historyIndex: nextHistory.length - 1,
          };
        })
      );
    },
    [activeId]
  );

  const handleParamsChange = useCallback(
    (patch: Partial<StickerParams>) => {
      mutateActiveItem(
        (item) => ({
          ...item,
          params: { ...item.params, ...patch },
          activePresetId: null,
        }),
        false
      );

      if (sliderHistoryTimerRef.current) window.clearTimeout(sliderHistoryTimerRef.current);
      sliderHistoryTimerRef.current = window.setTimeout(() => {
        mutateActiveItem((item) => item, true);
      }, 420);
    },
    [mutateActiveItem]
  );

  const handleMaskSettingsChange = useCallback(
    (patch: Partial<MaskSettings>, commit = false) => {
      mutateActiveItem(
        (item) => ({
          ...item,
          maskSettings: { ...item.maskSettings, ...patch },
        }),
        commit
      );
      if (!commit) {
        if (sliderHistoryTimerRef.current) window.clearTimeout(sliderHistoryTimerRef.current);
        sliderHistoryTimerRef.current = window.setTimeout(() => {
          mutateActiveItem((item) => item, true);
        }, 420);
      }
    },
    [mutateActiveItem]
  );

  const handleQuickRemoveBg = useCallback(() => {
    if (!activeItem) return;
    const isCutout = activeItem.maskSettings.mode !== 'preserve';
    if (isCutout) {
      handleMaskSettingsChange({ mode: 'preserve' }, true);
    } else {
      handleMaskSettingsChange(
        { mode: 'flood-fill', autoCorners: true, contiguous: true, tolerance: 30 },
        true
      );
    }
  }, [activeItem, handleMaskSettingsChange]);

  // The sheet shows thumbnails, so a change to many images has to redraw all of them.
  const refreshThumbnails = useCallback((list: StickerItem[]) => {
    window.setTimeout(() => {
      const nextThumbs: Record<string, string> = {};
      for (const it of list) {
        const ds = downsamplePreview(it.previewPixels, it.previewWidth, it.previewHeight, 180);
        const dsMask = resampleMaskSimple(it.manualMask, it.previewWidth, it.previewHeight, ds.width, ds.height);
        const out = runStickerPipeline(
          {
            srcPixels: ds.pixels,
            width: ds.width,
            height: ds.height,
            manualMask: dsMask,
            maskSettings: it.maskSettings,
            params: it.params,
            radiusScale: Math.max(ds.width, ds.height) / PREVIEW_MAX_DIM,
          },
          `${it.id}_all`,
          false
        );
        const c = document.createElement('canvas');
        c.width = out.width;
        c.height = out.height;
        const ctx = c.getContext('2d');
        if (!ctx) continue;
        ctx.putImageData(new ImageData(new Uint8ClampedArray(out.pixels), out.width, out.height), 0, 0);
        nextThumbs[it.id] = c.toDataURL('image/png');
      }
      setThumbnails((prev) => ({ ...prev, ...nextThumbs }));
    }, 20);
  }, []);

  // "All images": the cutout of the open image (auto, or a picked colour) goes to every image.
  const allCutout = useMemo<MaskSettings>(
    () =>
      activeMaskSettings && activeMaskSettings.mode !== 'preserve'
        ? activeMaskSettings
        : { ...DEFAULT_MASK_SETTINGS, mode: 'flood-fill', autoCorners: true, contiguous: true, tolerance: 30 },
    [activeMaskSettings]
  );
  const allCutoutDone = useMemo(() => {
    const look = (m: MaskSettings) => JSON.stringify({ ...m, samplePoints: [] });
    return items.every((it) => look(it.maskSettings) === look(allCutout));
  }, [items, allCutout]);

  const handleRemoveBgAll = useCallback(() => {
    const updated = items.map((item) => {
      const maskSettings: MaskSettings = allCutoutDone
        ? { ...item.maskSettings, mode: 'preserve' }
        : // Clicked points belong to the picture they were clicked on.
          { ...allCutout, samplePoints: item.id === activeId ? item.maskSettings.samplePoints : [] };
      const next = { ...item, maskSettings };
      const history = [...item.history.slice(0, item.historyIndex + 1), makeSnapshot(next)].slice(-MAX_HISTORY);
      return { ...next, history, historyIndex: history.length - 1 };
    });
    setItems(updated);
    refreshThumbnails(updated);
    notify(allCutoutDone ? `Background restored on ${items.length} images` : `Background removed from ${items.length} images`);
  }, [items, activeId, allCutout, allCutoutDone, notify, refreshThumbnails]);

  const handleSelectPreset = useCallback(
    (preset: Preset) => {
      if (!activeItem) return;
      mutateActiveItem(
        (item) => ({
          ...item,
          params: {
            ...preset.params,
            customPalette: [...preset.params.customPalette],
          },
          activePresetId: preset.id,
        }),
        true
      );
    },
    [activeItem, mutateActiveItem]
  );

  const handleApplyPresetToAll = useCallback(
    (preset: Preset) => {
      const updatedItems = items.map((item) => {
        const updated: StickerItem = {
          ...item,
          params: {
            ...preset.params,
            customPalette: [...preset.params.customPalette],
          },
          activePresetId: preset.id,
        };
        const snap = makeSnapshot(updated);
        const nextHistory = [...item.history.slice(0, item.historyIndex + 1), snap].slice(
          -MAX_HISTORY
        );
        return { ...updated, history: nextHistory, historyIndex: nextHistory.length - 1 };
      });
      setItems(updatedItems);

      refreshThumbnails(updatedItems);

      notify(`Applied to ${items.length} images`);
    },
    [items, notify, refreshThumbnails]
  );

  const handleSaveCustomPreset = useCallback(
    (name: string) => {
      if (!activeItem) return;
      const newPreset: Preset = {
        id: `custom_${Date.now()}`,
        name,
        category: 'Custom',
        description: '',
        builtIn: false,
        params: {
          ...activeItem.params,
          customPalette: [...activeItem.params.customPalette],
        },
      };
      setCustomPresets((prev) => {
        const next = [...prev, newPreset];
        saveCustomPresets(next);
        return next;
      });
      mutateActiveItem((item) => ({ ...item, activePresetId: newPreset.id }), false);
      notify(`Saved "${name}"`);
    },
    [activeItem, mutateActiveItem, notify]
  );

  const handleDeleteCustomPreset = useCallback(
    (id: string) => {
      setCustomPresets((prev) => {
        const next = prev.filter((p) => p.id !== id);
        saveCustomPresets(next);
        return next;
      });
      setPresetPreviews((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    },
    []
  );

  const handleSamplePoint = useCallback(
    (normX: number, normY: number, tool: 'sample-flood' | 'sample-key') => {
      if (!activeItem) return;
      const px = Math.min(
        activeItem.previewWidth - 1,
        Math.max(0, Math.floor(normX * activeItem.previewWidth))
      );
      const py = Math.min(
        activeItem.previewHeight - 1,
        Math.max(0, Math.floor(normY * activeItem.previewHeight))
      );

      if (tool === 'sample-key') {
        const idx = (py * activeItem.previewWidth + px) * 4;
        const hex = rgbToHex(
          activeItem.previewPixels[idx],
          activeItem.previewPixels[idx + 1],
          activeItem.previewPixels[idx + 2]
        );
        handleMaskSettingsChange({ mode: 'color-key', keyColor: hex }, true);
        setBrushTool('none');
      } else {
        handleMaskSettingsChange(
          {
            mode: 'flood-fill',
            samplePoints: [...activeItem.maskSettings.samplePoints, { x: normX, y: normY }],
          },
          true
        );
      }
    },
    [activeItem, handleMaskSettingsChange]
  );

  const handleApplyBrushStroke = useCallback(
    (nextMask: Uint8Array) => {
      mutateActiveItem((item) => ({ ...item, manualMask: nextMask }), true);
    },
    [mutateActiveItem]
  );

  const handleResetMask = useCallback(() => {
    if (!activeItem) return;
    mutateActiveItem(
      (item) => ({
        ...item,
        manualMask: makeNeutralMask(item.previewWidth, item.previewHeight),
        maskSettings: { ...item.maskSettings, samplePoints: [] },
      }),
      true
    );
  }, [activeItem, mutateActiveItem]);

  const handleUndo = useCallback(() => {
    if (!activeItem || activeItem.historyIndex <= 0) return;
    const targetIdx = activeItem.historyIndex - 1;
    const snap = activeItem.history[targetIdx];
    setItems((prev) =>
      prev.map((item) =>
        item.id !== activeItem.id
          ? item
          : {
              ...item,
              params: { ...snap.params, customPalette: [...snap.params.customPalette] },
              maskSettings: {
                ...snap.maskSettings,
                samplePoints: snap.maskSettings.samplePoints.map((p) => ({ ...p })),
              },
              manualMask: snap.manualMask
                ? new Uint8Array(snap.manualMask)
                : makeNeutralMask(item.previewWidth, item.previewHeight),
              historyIndex: targetIdx,
            }
      )
    );
  }, [activeItem]);

  const handleRedo = useCallback(() => {
    if (!activeItem || activeItem.historyIndex >= activeItem.history.length - 1) return;
    const targetIdx = activeItem.historyIndex + 1;
    const snap = activeItem.history[targetIdx];
    setItems((prev) =>
      prev.map((item) =>
        item.id !== activeItem.id
          ? item
          : {
              ...item,
              params: { ...snap.params, customPalette: [...snap.params.customPalette] },
              maskSettings: {
                ...snap.maskSettings,
                samplePoints: snap.maskSettings.samplePoints.map((p) => ({ ...p })),
              },
              manualMask: snap.manualMask
                ? new Uint8Array(snap.manualMask)
                : makeNeutralMask(item.previewWidth, item.previewHeight),
              historyIndex: targetIdx,
            }
      )
    );
  }, [activeItem]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pressmarkHidden()) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (e.key === 'Escape') {
        setBrushTool('none');
      } else if (e.key.toLowerCase() === 'b' && activeItem) {
        setBrushTool((t) => (t === 'restore' ? 'none' : 'restore'));
      } else if (e.key.toLowerCase() === 'e' && activeItem) {
        setBrushTool((t) => (t === 'erase' ? 'none' : 'erase'));
      } else if (e.key === '[') {
        setBrushSize((s) => Math.max(4, s - 6));
      } else if (e.key === ']') {
        setBrushSize((s) => Math.min(96, s + 6));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeItem, handleRedo, handleUndo]);

  const canUndo = Boolean(activeItem && activeItem.historyIndex > 0);
  const canRedo = Boolean(activeItem && activeItem.historyIndex < activeItem.history.length - 1);
  const isStale = Boolean(activeItem && processedState && processedState.itemId !== activeItem.id);
  const defaultResetPreset =
    BUILT_IN_PRESETS.find((p) => p.id === 'vintage-retro') || BUILT_IN_PRESETS[0];

  return (
    <div className="pm-root h-full w-full relative flex flex-col bg-pm-well canvas-dot-grid text-pm-text overflow-hidden">
      <TopBar
        view={view}
        onViewChange={setView}
        hasImage={Boolean(activeItem || shapes.length > 0 || textLayers.length > 0)}
        onOpenExport={() => setExportOpen(true)}
      />

      <div className="flex-1 min-h-0 flex gap-3 px-3 pb-3 pt-1.5 relative overflow-hidden">
        <LeftSidebar
          activeTab={leftTab}
          onTabChange={setLeftTab}
          items={items}
          shapes={shapes}
          textLayers={textLayers}
          layerOrder={layerOrder}
          thumbnails={thumbnails}
          presetPreviews={presetPreviews}
          activeItem={activeItem}
          activeShapeId={activeShapeId}
          activeTextId={activeTextId}
          onSelectItem={(id) => {
            setActiveId(id);
            setActiveShapeId(null);
            setActiveTextId(null);
          }}
          onSelectShape={(id) => {
            setActiveShapeId(id);
            setActiveTextId(null);
            setView('sheet');
          }}
          onSelectText={(id) => {
            setActiveTextId(id);
            setActiveShapeId(null);
            setView('sheet');
          }}
          onToggleLayerVisible={handleToggleLayerVisible}
          onReorderLayers={handleReorderLayers}
          onDuplicateLayer={handleDuplicateLayer}
          onDeleteLayer={handleDeleteLayer}
          onFilesSelected={handleFilesSelected}
          onBgImageSelected={handleBgImageSelected}
          onClearBgImage={handleClearBgImage}
          onApplyPresetToAll={handleApplyPresetToAll}
          sheetSettings={sheetSettings}
          onSheetSettingsChange={(patch) =>
            setSheetSettings((prev) => ({ ...prev, ...patch }))
          }
          presets={allPresets}
          activePresetId={activeItem?.activePresetId || null}
          onSelectPreset={handleSelectPreset}
          onSaveCustomPreset={handleSaveCustomPreset}
          onDeleteCustomPreset={handleDeleteCustomPreset}
          maskSettings={activeItem?.maskSettings || DEFAULT_MASK_SETTINGS}
          onMaskSettingsChange={handleMaskSettingsChange}
          brushTool={brushTool}
          onBrushToolChange={setBrushTool}
          brushSize={brushSize}
          onBrushSizeChange={setBrushSize}
          brushHardness={brushHardness}
          onBrushHardnessChange={setBrushHardness}
          showMaskOnly={showMaskOnly}
          onToggleShowMaskOnly={() => setShowMaskOnly((v) => !v)}
          onResetMask={handleResetMask}
          onClearSamples={() => handleMaskSettingsChange({ samplePoints: [] }, true)}
        />

        {view === 'sheet' ? (
          <SheetArtboard
            items={items}
            shapes={shapes}
            textLayers={textLayers}
            layerOrder={layerOrder}
            thumbnails={thumbnails}
            placements={sheetPlacements}
            settings={sheetSettings}
            activeId={activeId}
            activeShapeId={activeShapeId}
            activeTextId={activeTextId}
            busyLabel={null}
            onSettingsChange={(patch) =>
              setSheetSettings((prev) => ({ ...prev, ...patch }))
            }
            onAutoLayout={handleAutoLayoutSheet}
            onRandomizeLayout={handleRandomizeSheet}
            onShuffleAll={handleShuffleAll}
            onMovePlacement={(itemId, x, y) =>
              setSheetPlacements((prev) =>
                prev.map((p) => (p.itemId === itemId ? { ...p, x, y } : p))
              )
            }
            onUpdatePlacement={handleUpdatePlacement}
            onSelectItem={setActiveId}
            onSelectShape={setActiveShapeId}
            onSelectText={setActiveTextId}
            onAddShape={handleAddShape}
            onUpdateShape={handleUpdateShape}
            onDeleteShape={handleDeleteShape}
            onAddText={handleAddText}
            onUpdateText={handleUpdateText}
            onDeleteText={handleDeleteText}
            onOpenInStudio={(id) => {
              setActiveId(id);
              setActiveShapeId(null);
              setActiveTextId(null);
              setView('studio');
            }}
            onDeleteItem={handleDeleteItem}
            onFilesSelected={handleFilesSelected}
          />
        ) : (
          <CanvasWorkspace
            view={view}
            activeItem={activeItem}
            processed={processedState?.output || null}
            isStale={isStale}
            processing={processing}
            backdrop={backdrop}
            onBackdropChange={setBackdrop}
            showOriginal={showOriginal}
            onToggleOriginal={setShowOriginal}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={handleUndo}
            onRedo={handleRedo}
            brushTool={brushTool}
            onClearBrushTool={() => setBrushTool('none')}
            brushSize={brushSize}
            brushHardness={brushHardness}
            onApplyBrushStroke={handleApplyBrushStroke}
            onSamplePoint={handleSamplePoint}
            onFilesDropped={handleFilesSelected}
          />
        )}

        <RightInspector
          params={activeItem?.params || DEFAULT_PARAMS}
          onChange={handleParamsChange}
          onResetAll={() => handleSelectPreset(defaultResetPreset)}
          onQuickRemoveBg={handleQuickRemoveBg}
          allImages={items.length > 1 ? { count: items.length, done: allCutoutDone, onClick: handleRemoveBgAll } : undefined}
          bgCutoutActive={Boolean(activeItem && activeItem.maskSettings.mode !== 'preserve')}
          disabled={!activeItem}
        />
      </div>

      <ExportModal
        key={exportOpen ? `open_${view}` : 'closed'}
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        activeItem={activeItem}
        items={items}
        shapes={shapes}
        textLayers={textLayers}
        layerOrder={layerOrder}
        placements={sheetPlacements}
        sheetSettings={sheetSettings}
        defaultTarget={view === 'sheet' ? 'sheet' : 'sticker'}
        onExportComplete={notify}
        onExportError={notify}
      />

      {toast && (
        <div className="floating-capsule fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl text-[12px] font-medium text-pm-text flex items-center gap-2 pointer-events-none">
          <span className="w-2 h-2 rounded-full bg-pm-accent shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
