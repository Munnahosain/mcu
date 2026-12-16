"use client";

import { isAutosaveEnabled } from "@/lib/studio-prefs";
import React, { useState, useEffect, useRef, useCallback, useLayoutEffect } from "react";
import StudioWorkspace from "@/components/studio/StudioWorkspace";
import {
  RotateCcw,
  Sparkles,
  Shuffle,
  Maximize2,
  Upload,
  Layers,
  Palette,
  Check,
  Move,
  X,
} from "@/components/ui/icon-compat";
import Icon from "@/components/ui/Icon";
import { downloadBlob, downloadDataUrl, downloadText } from "@/lib/downloadHelper";
import { itemId, payForDownload } from "@/lib/feature-credits";
import { usePersistentState } from "@/lib/usePersistentState";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import LocalFontPicker from "@/components/ui/LocalFontPicker";
import ThemedSelect from "@/components/ui/ThemedSelect";
import { MousePointer2, Square, Circle, Triangle, Star, Minus, PenTool, Spline } from "lucide-react";
import { duplicateObjects, expandGroups, expandSelection, groupObjects, reorderObjects, ungroupObjects, withSubs, type WorldSub } from "@/lib/typebox/paths";
import { importSvg } from "@/lib/typebox/svg-import";
import {
  TypeboxState,
  SourceMode,
  TextAlign,
  FontFamily,
  FontWeight,
  EffectType,
  DitherShape,
  SliceMode,
  BoomOrigin,
  BoomShape,
} from "@/lib/typebox/types";
import {
  DEFAULT_TYPEBOX_STATE,
  ARTBOARD_PRESETS,
} from "@/lib/typebox/presets";
import {
  createScene,
  drawScene,
  generateSvgExport,
  loadSourcePieces,
  textGuide,
} from "@/lib/typebox/engine";
import { randomDesign } from "@/lib/typebox/random";
import { sceneToEps, sceneToPdf } from "@/lib/typebox/vector-files";
import StudioSlider from "@/components/dashboard/TypeboxSlider";
import LiquifyLayer, { type Brush } from "@/components/dashboard/TypeboxLiquifyLayer";
import { LiquifySection, TextLayersSection, PatternControls, PixelControls, PatternSection, TextPathControls, RandomDesignSection, ShapeAndDepthSections, STYLE_OPTIONS } from "@/components/dashboard/TypeboxDesignPanel";
import JSZip from "jszip";
import TypeboxRulers, { RULER_THICKNESS } from "@/components/dashboard/TypeboxRulers";
import type { Guide } from "@/lib/typebox/snap";
import VectorObjectLayer from "@/components/dashboard/VectorObjectLayer";
import VectorObjectsPanel from "@/components/dashboard/VectorObjectsPanel";
import { createVectorObject, drawVectorObjects, isVectorDocumentV1, vectorObjectsToSvg, type VectorDocumentV1, type VectorObject, type VectorShapeKind } from "@/lib/typebox/document";

const TYPEBOX_COLOR_PRESETS = [
  { name: "Neon Emerald", textColor: "#16c784", bgColor: "#051610" },
  { name: "Cyber Cyan", textColor: "#00f2fe", bgColor: "#041525" },
  { name: "Sunset Orange", textColor: "#ff6b4a", bgColor: "#1f0904" },
  { name: "Electric Purple", textColor: "#c084fc", bgColor: "#17062e" },
  { name: "Solar Gold", textColor: "#f5c451", bgColor: "#1c1402" },
  { name: "Acid Lime", textColor: "#ccff00", bgColor: "#0f1c02" },
  { name: "Hot Pink", textColor: "#ff007f", bgColor: "#20030c" },
  { name: "Pure White", textColor: "#ffffff", bgColor: "#09090b" },
  { name: "Monochrome Light", textColor: "#09090b", bgColor: "#f4f4f5" },
  { name: "Sky Blue", textColor: "#38bdf8", bgColor: "#071a2e" },
  { name: "Fire Coral", textColor: "#ff4757", bgColor: "#1f0507" },
  { name: "Pastel Lavender", textColor: "#e0e7ff", bgColor: "#1e1b4b" },
];
const NO_OBJECTS: VectorObject[] = [];
const TYPEBOX_SETTINGS_KEY = "mcustock_typebox_settings";
const VECTOR_TOOL_ITEMS = [
  { tool: "select", label: "Selection Tool", Icon: MousePointer2 },
  { tool: "rectangle", label: "Rectangle Tool", Icon: Square },
  { tool: "ellipse", label: "Ellipse Tool", Icon: Circle },
  { tool: "triangle", label: "Triangle Tool", Icon: Triangle },
  { tool: "star", label: "Star Tool", Icon: Star },
  { tool: "line", label: "Line Tool", Icon: Minus },
  { tool: "pen", label: "Pen Tool", Icon: PenTool },
  { tool: "node", label: "Edit Points Tool", Icon: Spline },
] as const;

type TypeboxUploadedAssets = {
  svgContent: string | null;
  svgFileName: string | null;
  imageContent?: string | null;
  imageFileName?: string | null;
  shardSvgContent: string | null;
  shardSvgName: string | null;
  customFontData: ArrayBuffer | null;
  customFontName: string | null;
  customFontUrl: string | null;
};

const EMPTY_TYPEBOX_ASSETS: TypeboxUploadedAssets = {
  svgContent: null,
  svgFileName: null,
  shardSvgContent: null,
  shardSvgName: null,
  customFontData: null,
  customFontName: null,
  customFontUrl: null,
};

export default function TypeboxStudio() {
  const [state, setState] = useState<TypeboxState>({
    ...DEFAULT_TYPEBOX_STATE,
    language: "en",
  });
  const [settingsHydrated, setSettingsHydrated] = useState(false);
  const [uploadedAssets, setUploadedAssets, uploadedAssetsHydrated] = usePersistentState<TypeboxUploadedAssets>(
    "mcustock_typebox_uploaded_assets",
    EMPTY_TYPEBOX_ASSETS
  );
  const [zoom, setZoom] = useState<number>(0.85);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [copiedNotification, setCopiedNotification] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [fontStylesVersion, setFontStylesVersion] = useState(0);
  const [vectorDocument, setVectorDocument] = useState<VectorDocumentV1>({ version: 1, objects: [] });
  const [vectorDocumentHydrated, setVectorDocumentHydrated] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedObjectId = selectedIds[selectedIds.length - 1] ?? null;
  const setSelectedObjectId = useCallback((id: string | null) => setSelectedIds(id ? [id] : []), []);
  const [shapeTool, setShapeTool] = useState<"select" | "pen" | "node" | VectorShapeKind>("select");
  const [objectHistory, setObjectHistory] = useState<VectorObject[][]>([]);
  const [objectRedo, setObjectRedo] = useState<VectorObject[][]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewBoxRef = useRef<HTMLDivElement | null>(null);
  const customFontInputRef = useRef<HTMLInputElement | null>(null);
  const svgInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const [designHistory, setDesignHistory] = useState<TypeboxState[]>([]);
  const [batchProgress, setBatchProgress] = useState<string | null>(null);
  const [renderNote, setRenderNote] = useState<string | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [snapOn, setSnapOn] = useState(true);
  const [gridSize, setGridSize] = useState(0);
  const [showRulers, setShowRulers] = useState(true);
  const artboardRef = useRef<HTMLDivElement | null>(null);
  const shardSvgInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    const fontStyles = [
      {
        id: "typebox-google-fonts",
        href: "https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;700;900&family=Orbitron:wght@400;700;900&family=Outfit:wght@400;600;700;900&family=Caveat:wght@600;700&family=Oswald:wght@500;700&display=swap",
      },
      {
        id: "typebox-pretendard-font",
        href: "https://cdn.jsdelivr.net/gh/orioncactus/pretendard/dist/web/static/pretendard.css",
      },
    ];

    for (const { id, href } of fontStyles) {
      let link = document.getElementById(id) as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement("link");
        link.id = id;
        link.rel = "stylesheet";
        link.href = href;
        document.head.appendChild(link);
      }

      if (link.dataset.loaded === "true" || link.sheet) {
        link.dataset.loaded = "true";
        setFontStylesVersion((version) => version + 1);
        continue;
      }

      link.onload = () => {
        link!.dataset.loaded = "true";
        if (active) setFontStylesVersion((version) => version + 1);
      };
      link.onerror = () => {
        console.error(`Unable to load Typebox font stylesheet: ${href}`);
        if (active) setFontStylesVersion((version) => version + 1);
      };
    }

    return () => {
      active = false;
      for (const { id } of fontStyles) {
        const link = document.getElementById(id) as HTMLLinkElement | null;
        if (link) {
          link.onload = null;
          link.onerror = null;
        }
      }
    };
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("mcustock_typebox_document_v1");
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (isVectorDocumentV1(parsed)) setVectorDocument(parsed);
      }
    } catch {
      // Ignore malformed optional document data and keep the legacy Typebox settings.
    } finally {
      setVectorDocumentHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!vectorDocumentHydrated) return;
    try { localStorage.setItem("mcustock_typebox_document_v1", JSON.stringify(vectorDocument)); } catch { /* storage can be full */ }
  }, [vectorDocument, vectorDocumentHydrated]);

  const commitObjectHistory = useCallback((before: VectorObject[]) => {
    setObjectHistory((history) => [...history.slice(-49), before]);
    setObjectRedo([]);
  }, []);
  const updateVectorObjects = useCallback((objects: VectorObject[]) => setVectorDocument((doc) => ({ ...doc, objects })), []);
  const undoObjectChange = useCallback(() => {
    const previous = objectHistory[objectHistory.length - 1];
    if (!previous) return;
    setObjectHistory(objectHistory.slice(0, -1));
    setObjectRedo([...objectRedo, vectorDocument.objects]);
    updateVectorObjects(previous);
  }, [objectHistory, objectRedo, updateVectorObjects, vectorDocument.objects]);
  const redoObjectChange = useCallback(() => {
    const next = objectRedo[objectRedo.length - 1];
    if (!next) return;
    setObjectRedo(objectRedo.slice(0, -1));
    setObjectHistory([...objectHistory, vectorDocument.objects]);
    updateVectorObjects(next);
  }, [objectHistory, objectRedo, updateVectorObjects, vectorDocument.objects]);
  const addVectorObject = useCallback((type: VectorShapeKind, x?: number, y?: number, width?: number, height?: number) => {
    const object = createVectorObject(type, x ?? state.artboardWidth / 2 - 90, y ?? state.artboardHeight / 2 - 60, width, height);
    commitObjectHistory(vectorDocument.objects);
    setVectorDocument((doc) => ({ ...doc, objects: [...doc.objects, object] }));
    setSelectedObjectId(object.id);
    setShapeTool("select");
  }, [commitObjectHistory, state.artboardHeight, state.artboardWidth, vectorDocument.objects]);

  const addPath = useCallback((subs: WorldSub[]) => {
    const base = createVectorObject("rectangle", 0, 0);
    const open = subs.every((sub) => !sub.closed);
    const object = withSubs({ ...base, name: `Path ${base.id.slice(-4)}`, type: "path", fill: open ? "none" : base.fill, strokeWidth: open ? 4 : 2 }, subs);
    commitObjectHistory(vectorDocument.objects);
    setVectorDocument((doc) => ({ ...doc, objects: [...doc.objects, object] }));
    setSelectedObjectId(object.id);
    setShapeTool("node");
  }, [commitObjectHistory, vectorDocument.objects]);

  const clipboardRef = useRef<VectorObject[]>([]);

  // Hold Space and drag to pan; Ctrl or Cmd with the wheel zooms.
  useEffect(() => {
    let spaceDown = false;
    let pan: { x: number; y: number; scroller: HTMLElement; left: number; top: number } | null = null;
    const typing = (target: EventTarget | null) => { const el = target as HTMLElement | null; return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable); };
    const scrollerOf = (el: HTMLElement | null): HTMLElement | null => {
      for (let node = el; node; node = node.parentElement) {
        const overflow = getComputedStyle(node).overflow + getComputedStyle(node).overflowY;
        if (/(auto|scroll)/.test(overflow) && (node.scrollHeight > node.clientHeight || node.scrollWidth > node.clientWidth)) return node;
      }
      return null;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" || typing(event.target) || (event.target as HTMLElement | null)?.tagName === "BUTTON") return;
      event.preventDefault();
      spaceDown = true;
      document.body.style.cursor = "grab";
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== "Space") return;
      spaceDown = false;
      pan = null;
      document.body.style.cursor = "";
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!spaceDown || !artboardRef.current) return;
      const scroller = scrollerOf(artboardRef.current);
      if (!scroller || !scroller.contains(event.target as Node)) return;
      event.preventDefault();
      event.stopPropagation();
      pan = { x: event.clientX, y: event.clientY, scroller, left: scroller.scrollLeft, top: scroller.scrollTop };
      document.body.style.cursor = "grabbing";
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!pan) return;
      pan.scroller.scrollLeft = pan.left - (event.clientX - pan.x);
      pan.scroller.scrollTop = pan.top - (event.clientY - pan.y);
    };
    const onPointerUp = () => { if (pan) { pan = null; document.body.style.cursor = spaceDown ? "grab" : ""; } };
    const onWheel = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !artboardRef.current) return;
      const scroller = scrollerOf(artboardRef.current);
      if (!scroller || !scroller.contains(event.target as Node)) return;
      event.preventDefault();
      setZoom((z) => Math.min(2.5, Math.max(0.15, Number((z * (event.deltaY < 0 ? 1.1 : 1 / 1.1)).toFixed(2)))));
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("wheel", onWheel);
      document.body.style.cursor = "";
    };
  }, []);

  const importSvgCode = useCallback((text: string) => {
    const imported = importSvg(text, state.artboardWidth, state.artboardHeight);
    if (!imported.length) { alert("That SVG has nothing the editor can use."); return false; }
    commitObjectHistory(vectorDocument.objects);
    setVectorDocument((doc) => ({ ...doc, objects: [...doc.objects, ...imported] }));
    setSelectedIds(imported.map((o) => o.id));
    return true;
  }, [commitObjectHistory, state.artboardWidth, state.artboardHeight, vectorDocument.objects]);

  // Pasted SVG code becomes editable layers.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (!/<svg[\s>]/i.test(text)) return;
      event.preventDefault();
      importSvgCode(text);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [importSvgCode]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.matches("input, textarea, select, [contenteditable='true']")) return;
      const objects = vectorDocument.objects;
      const chosen = objects.filter((object) => selectedIds.includes(object.id));
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const apply = (next: VectorObject[], ids: string[] = selectedIds) => { commitObjectHistory(objects); updateVectorObjects(next); setSelectedIds(ids); };

      if (mod && (key === "z" || key === "y")) {
        const redo = key === "y" || event.shiftKey;
        const source = redo ? objectRedo : objectHistory;
        const snapshot = source[source.length - 1];
        if (snapshot) {
          if (redo) setObjectRedo(source.slice(0, -1)); else setObjectHistory(source.slice(0, -1));
          if (redo) setObjectHistory((history) => [...history, objects]); else setObjectRedo((history) => [...history, objects]);
          updateVectorObjects(snapshot);
        }
        event.preventDefault(); return;
      }
      if (mod && key === "a" && objects.length) { event.preventDefault(); setSelectedIds(objects.filter((o) => !o.hidden && !o.locked).map((o) => o.id)); return; }
      if (mod && key === "g" && chosen.length) {
        event.preventDefault();
        apply(event.shiftKey ? ungroupObjects(objects, selectedIds) : groupObjects(objects, selectedIds, `group-${Date.now()}`));
        return;
      }
      if (mod && (event.key === "]" || event.key === "[" || event.key === "}" || event.key === "{") && chosen.length) {
        event.preventDefault();
        const front = event.key === "]" || event.key === "}";
        apply(reorderObjects(objects, selectedIds, event.shiftKey ? (front ? "front" : "back") : (front ? "forward" : "backward")));
        return;
      }
      if (mod && (key === "c" || key === "x") && chosen.length) {
        event.preventDefault();
        clipboardRef.current = chosen;
        if (key === "x") { apply(objects.filter((o) => !selectedIds.includes(o.id)), []); }
        return;
      }
      if (mod && key === "v" && clipboardRef.current.length) {
        event.preventDefault();
        const pasted = duplicateObjects(clipboardRef.current, clipboardRef.current.map((o) => o.id), 16);
        apply([...objects, ...pasted.objects.slice(clipboardRef.current.length)], pasted.ids);
        // Pasting again moves the next copy a little further.
        clipboardRef.current = pasted.objects.slice(clipboardRef.current.length);
        return;
      }
      if (mod && key === "d" && chosen.length) {
        event.preventDefault();
        const copy = duplicateObjects(objects, selectedIds, 16);
        apply(copy.objects, copy.ids);
        return;
      }
      if ((event.key === "Delete" || event.key === "Backspace") && chosen.length) {
        event.preventDefault();
        apply(objects.filter((o) => !selectedIds.includes(o.id)), []);
        return;
      }
      if (event.key === "Escape") { setSelectedIds([]); return; }
      if (chosen.length && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
        const delta = event.shiftKey ? 10 : 1;
        const dx = event.key === "ArrowLeft" ? -delta : event.key === "ArrowRight" ? delta : 0;
        const dy = event.key === "ArrowUp" ? -delta : event.key === "ArrowDown" ? delta : 0;
        apply(objects.map((o) => selectedIds.includes(o.id) && !o.locked ? { ...o, x: o.x + dx, y: o.y + dy } : o));
        event.preventDefault();
        return;
      }
      if (!mod && !event.altKey) {
        const tools: Record<string, typeof shapeTool> = { v: "select", a: "node", p: "pen", r: "rectangle", e: "ellipse", y: "triangle", s: "star", l: "line" };
        if (tools[key]) setShapeTool(tools[key]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commitObjectHistory, objectHistory, objectRedo, selectedIds, updateVectorObjects, vectorDocument.objects]);

  useEffect(() => {
    try {
      const saved = isAutosaveEnabled() ? localStorage.getItem(TYPEBOX_SETTINGS_KEY) : null;
      if (saved) {
        const restored = { ...DEFAULT_TYPEBOX_STATE, ...JSON.parse(saved) as Partial<TypeboxState> };
        restored.transform = { ...DEFAULT_TYPEBOX_STATE.transform, ...restored.transform };
        restored.color = { ...DEFAULT_TYPEBOX_STATE.color, ...restored.color };
        restored.dither = { ...DEFAULT_TYPEBOX_STATE.dither, ...restored.dither };
        restored.line = { ...DEFAULT_TYPEBOX_STATE.line, ...restored.line };
        restored.slice = { ...DEFAULT_TYPEBOX_STATE.slice, ...restored.slice };
        restored.boom = { ...DEFAULT_TYPEBOX_STATE.boom, ...restored.boom };
        restored.crack = { ...DEFAULT_TYPEBOX_STATE.crack, ...restored.crack };
        restored.pixel = { ...DEFAULT_TYPEBOX_STATE.pixel, ...restored.pixel };
        restored.textLayers = Array.isArray(restored.textLayers) ? restored.textLayers : [];
        restored.liquify = { gestures: Array.isArray(restored.liquify?.gestures) ? restored.liquify.gestures : [] };
        restored.warp = { ...DEFAULT_TYPEBOX_STATE.warp, ...restored.warp };
        restored.pattern = { ...DEFAULT_TYPEBOX_STATE.pattern, ...restored.pattern };
        restored.depth = { ...DEFAULT_TYPEBOX_STATE.depth, ...restored.depth };
        restored.backdrop = { ...DEFAULT_TYPEBOX_STATE.backdrop, ...restored.backdrop };
        restored.paint = { ...DEFAULT_TYPEBOX_STATE.paint, ...restored.paint };
        restored.trace = { ...DEFAULT_TYPEBOX_STATE.trace, ...restored.trace };
        restored.textPath = { ...DEFAULT_TYPEBOX_STATE.textPath, ...restored.textPath };
        restored.tile = { ...DEFAULT_TYPEBOX_STATE.tile, ...restored.tile };
        restored.imageContent = null;
        restored.imageFileName = null;
        restored.svgContent = null;
        restored.svgFileName = null;
        restored.customFontUrl = null;
        restored.customFontName = null;
        restored.boom.shardSvgContent = null;
        restored.boom.shardSvgName = null;
        setState(restored);
      }
    } catch {
    } finally {
      setSettingsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!settingsHydrated) return;
    const settings = {
      ...state,
      svgContent: null,
      svgFileName: null,
      imageContent: null,
      imageFileName: null,
      customFontUrl: null,
      customFontName: null,
      boom: { ...state.boom, shardSvgContent: null, shardSvgName: null },
    };
    try {
      localStorage.setItem(TYPEBOX_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
    }
  }, [state, settingsHydrated]);

  useEffect(() => {
    if (!uploadedAssetsHydrated) return;
    setState((current) => ({
      ...current,
      ...(uploadedAssets.svgContent ? {
        svgContent: uploadedAssets.svgContent,
        svgFileName: uploadedAssets.svgFileName,
      } : {}),
      ...(uploadedAssets.imageContent ? {
        imageContent: uploadedAssets.imageContent,
        imageFileName: uploadedAssets.imageFileName ?? null,
      } : {}),
      ...(uploadedAssets.customFontData ? {
        customFontName: uploadedAssets.customFontName,
        customFontUrl: uploadedAssets.customFontUrl,
      } : {}),
      boom: {
        ...current.boom,
        ...(uploadedAssets.shardSvgContent ? {
          shardSvgContent: uploadedAssets.shardSvgContent,
          shardSvgName: uploadedAssets.shardSvgName,
        } : {}),
      },
    }));

    if (uploadedAssets.customFontData && uploadedAssets.customFontName) {
      void new FontFace(uploadedAssets.customFontName, uploadedAssets.customFontData)
        .load()
        .then((fontFace) => document.fonts.add(fontFace));
    }
  }, [uploadedAssets, uploadedAssetsHydrated]);

  // Drag interaction tracking
  const dragStartRef = useRef<{ clientX: number; clientY: number; initialX: number; initialY: number }>({
    clientX: 0,
    clientY: 0,
    initialX: 0,
    initialY: 0,
  });
  const overlayBackgroundStartRef = useRef({ x: 0, y: 0 });
  const [activeTextId, setActiveTextId] = useState<string | null>(null);
  const [liquifyOn, setLiquifyOn] = useState(false);
  const [brush, setBrush] = useState<Brush>({ mode: "push", size: 160, strength: 70, hardness: 20 });

  // State Updaters
  const updateState = useCallback(<K extends keyof TypeboxState>(key: K, value: TypeboxState[K]) => {
    setState((prev) => ({ ...prev, [key]: value }));
  }, []);

  const updateNested = useCallback(<K extends keyof TypeboxState, N extends keyof TypeboxState[K]>(
    key: K,
    nestedKey: N,
    val: TypeboxState[K][N]
  ) => {
    setState((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] as object),
        [nestedKey]: val,
      },
    }));
  }, []);

  const clearSvgSource = () => {
    setState((prev) => ({ ...prev, svgContent: null, svgFileName: null }));
    setUploadedAssets((prev) => ({ ...prev, svgContent: null, svgFileName: null }));
    if (svgInputRef.current) svgInputRef.current.value = "";
  };

  // Shapes join the artwork only while the pattern repeats it.
  const sceneObjects = state.tile.enabled || state.textPath.enabled ? vectorDocument.objects : NO_OBJECTS;

  // Real-time canvas render. A newer change cancels the drawing of an older one.
  useEffect(() => {
    let active = true;
    const canvas = canvasRef.current;
    if (!canvas) return;

    createScene(state, sceneObjects)
      .then((scene) => {
        if (!active) return;
        drawScene(canvas, scene);
        setRenderNote(null);
      })
      .catch((err) => {
        if (!active) return;
        console.error("Canvas render error:", err);
        setRenderNote(err instanceof Error ? err.message : "Unable to draw this design.");
      });

    return () => {
      active = false;
    };
  }, [state, sceneObjects, fontStylesVersion]);

  // Fit canvas to preview box
  const handleFitToScreen = useCallback(() => {
    if (!previewBoxRef.current) return;
    const { clientWidth, clientHeight } = previewBoxRef.current;
    if (clientWidth > 0 && clientHeight > 0) {
      const padding = 60;
      const availableW = clientWidth - padding - 52;
      const availableH = clientHeight - padding;
      const scaleX = availableW / state.artboardWidth;
      const scaleY = availableH / state.artboardHeight;
      const fitScale = Math.min(scaleX, scaleY, 1);
      setZoom(Math.max(0.15, Number(fitScale.toFixed(2))));
    }
  }, [state.artboardWidth, state.artboardHeight]);

  useLayoutEffect(() => {
    if (!settingsHydrated) return;
    handleFitToScreen();
  }, [handleFitToScreen, settingsHydrated]);

  useEffect(() => {
    if (!settingsHydrated || !previewBoxRef.current) return;
    const observer = new ResizeObserver(handleFitToScreen);
    observer.observe(previewBoxRef.current);
    return () => observer.disconnect();
  }, [handleFitToScreen, settingsHydrated]);

  // Mouse drag handlers on canvas to move position (X, Y)
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    setIsDragging(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      initialX: state.transform.x,
      initialY: state.transform.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDragging) return;
    const deltaX = (e.clientX - dragStartRef.current.clientX) / zoom;
    const deltaY = (e.clientY - dragStartRef.current.clientY) / zoom;
    
    setState((prev) => ({
      ...prev,
      transform: {
        ...prev.transform,
        x: Math.round(dragStartRef.current.initialX + deltaX),
        y: Math.round(dragStartRef.current.initialY + deltaY),
      },
    }));
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // Touch drag handlers for mobile / tablet
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 1) {
      setIsDragging(true);
      const touch = e.touches[0];
      dragStartRef.current = {
        clientX: touch.clientX,
        clientY: touch.clientY,
        initialX: state.transform.x,
        initialY: state.transform.y,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDragging || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const deltaX = (touch.clientX - dragStartRef.current.clientX) / zoom;
    const deltaY = (touch.clientY - dragStartRef.current.clientY) / zoom;

    setState((prev) => ({
      ...prev,
      transform: {
        ...prev.transform,
        x: Math.round(dragStartRef.current.initialX + deltaX),
        y: Math.round(dragStartRef.current.initialY + deltaY),
      },
    }));
  };

  // Custom Font Upload
  const handleCustomFontUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const fontName = `UserFont_${Date.now()}`;
    const reader = new FileReader();
    reader.onload = async (event) => {
      const arrayBuffer = event.target?.result as ArrayBuffer;
      if (!arrayBuffer) return;

      try {
        const fontFace = new FontFace(fontName, arrayBuffer);
        const loadedFace = await fontFace.load();
        document.fonts.add(loadedFace);

        setState((prev) => ({
          ...prev,
          fontFamily: "Custom",
          customFontName: fontName,
          customFontUrl: file.name,
        }));
        setUploadedAssets((prev) => ({
          ...prev,
          customFontData: arrayBuffer,
          customFontName: fontName,
          customFontUrl: file.name,
        }));
      } catch (err) {
        alert("Failed to parse font file: " + (err instanceof Error ? err.message : "Unknown error"));
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // SVG Main Source Upload
  const handleSvgUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (text) {
        setState((prev) => ({
          ...prev,
          sourceMode: "svg",
          svgContent: text,
          svgFileName: file.name,
        }));
        setUploadedAssets((prev) => ({ ...prev, svgContent: text, svgFileName: file.name }));
      }
    };
    reader.readAsText(file);
  };

  // Picture to vector
  const handleImageFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const data = event.target?.result as string;
      if (!data) return;
      setState((prev) => ({ ...prev, sourceMode: "image", imageContent: data, imageFileName: file.name }));
      setUploadedAssets((prev) => ({ ...prev, imageContent: data, imageFileName: file.name }));
    };
    reader.readAsDataURL(file);
  };

  const clearImageSource = () => {
    setState((prev) => ({ ...prev, imageContent: null, imageFileName: null }));
    setUploadedAssets((prev) => ({ ...prev, imageContent: null, imageFileName: null }));
    if (imageInputRef.current) imageInputRef.current.value = "";
  };

  const handleSurprise = (keepColors: boolean) => {
    setDesignHistory((history) => [...history.slice(-29), state]);
    setState(randomDesign(state, Math.random() * 1e6, keepColors));
  };

  const handlePreviousDesign = () => {
    const previous = designHistory[designHistory.length - 1];
    if (!previous) return;
    setDesignHistory(designHistory.slice(0, -1));
    setState(previous);
  };

  const patchSettings = <K extends "warp" | "pattern" | "depth" | "backdrop" | "paint">(key: K, patch: Partial<TypeboxState[K]>) => {
    setState((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));
  };

  // Many different designs of the same artwork, as one ZIP of SVG files.
  const handleBatch = async (count: number, keepColors: boolean) => {
    try {
      setBatchProgress("Preparing…");
      if (!(await loadSourcePieces(state, textGuide(state, vectorDocument.objects))).length) throw new Error("Add some text, an SVG or an image first.");
      const zip = new JSZip();
      const ids: string[] = [];
      const extra = vectorObjectsToSvg(vectorDocument.objects);
      const base = Math.random() * 1e6;
      for (let i = 0; i < count; i++) {
        setBatchProgress(`Creating ${i + 1} of ${count}…`);
        const design = randomDesign(state, base + i * 7919, keepColors);
        ids.push(itemId({ ...design, exportScale: 0 }));
        zip.file(`design-${String(i + 1).padStart(2, "0")}-${design.activeEffect}.svg`, await generateSvgExport(design, extra, vectorDocument.objects));
        await new Promise((resolve) => setTimeout(resolve));
      }
      setBatchProgress("Zipping…");
      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
      // Credits are only taken once every file has been made.
      if (!(await payForDownload("typebox_generation", ids))) return;
      downloadBlob(blob, `typebox-${count}-designs.zip`);
    } catch (err) {
      alert("Batch export failed: " + (err instanceof Error ? err.message : "Unknown error"));
    } finally {
      setBatchProgress(null);
    }
  };

  // Custom Shard SVG Upload (Boom effect)
  const handleShardSvgUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (text) {
        setState((prev) => ({
          ...prev,
          boom: {
            ...prev.boom,
            shape: "svg",
            shardSvgContent: text,
            shardSvgName: file.name,
          },
        }));
        setUploadedAssets((prev) => ({ ...prev, shardSvgContent: text, shardSvgName: file.name }));
      }
    };
    reader.readAsText(file);
  };

  // Reset Transform
  const handleResetTransform = () => {
    setState((prev) => ({
      ...prev,
      transform: {
        x: 0,
        y: 0,
        rotate: 0,
        perspectiveV: 0,
        perspectiveH: 0,
      },
    }));
  };

  // PNG at 1x, 2x and 4x in one ZIP, for sites that ask for several sizes.
  const handleSavePngPack = async () => {
    setIsExporting(true);
    try {
      if (!(await payForDownload("typebox_generation", [itemId({ ...state, exportScale: 0, pack: true })]))) return;
      const scene = await createScene(state, sceneObjects);
      const zip = new JSZip();
      for (const scale of [1, 2, 4]) {
        const canvas = document.createElement("canvas");
        drawScene(canvas, scene, scale);
        const context = canvas.getContext("2d");
        if (context && !state.tile.enabled) drawVectorObjects(context, vectorDocument.objects, scale);
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
        if (!blob) throw new Error("The image could not be made.");
        zip.file(`typebox-${state.artboardWidth * scale}x${state.artboardHeight * scale}@${scale}x.png`, blob);
      }
      downloadBlob(await zip.generateAsync({ type: "blob" }), `typebox-${state.activeEffect}-png-sizes.zip`);
    } catch (err) {
      alert("Export failed: " + (err instanceof Error ? err.message : "Unknown error"));
    } finally {
      setIsExporting(false);
    }
  };

  // Save PNG Export
  const handleSavePng = async () => {
    setIsExporting(true);
    try {
      if (!(await payForDownload("typebox_generation", [itemId({ ...state, exportScale: 0 })]))) return;
      const exportCanvas = document.createElement("canvas");
      drawScene(exportCanvas, await createScene(state, sceneObjects), state.exportScale);
      const exportContext = exportCanvas.getContext("2d");
      if (exportContext && !state.tile.enabled) drawVectorObjects(exportContext, vectorDocument.objects, state.exportScale);

      const dataUrl = exportCanvas.toDataURL("image/png");
      const filename = `typebox-${state.activeEffect}-${state.artboardWidth}x${state.artboardHeight}@${state.exportScale}x.png`;
      downloadDataUrl(dataUrl, filename);

      setCopiedNotification("PNG exported successfully!");
      setTimeout(() => setCopiedNotification(null), 3000);
    } catch (err) {
      alert("Export failed: " + (err instanceof Error ? err.message : "Unknown error"));
    } finally {
      setIsExporting(false);
    }
  };

  // One repeat of the pattern that joins up on all four sides.
  const handleSaveTile = async () => {
    try {
      const svg = await generateSvgExport(state, "", vectorDocument.objects, true);
      if (!(await payForDownload("typebox_generation", [itemId({ ...state, exportScale: 0, seamless: true, objects: vectorDocument.objects })]))) return;
      downloadText(svg, `typebox-seamless-${state.tile.layout}.svg`, "image/svg+xml;charset=utf-8");
    } catch (err) {
      alert("Seamless tile failed: " + (err instanceof Error ? err.message : "Unknown error"));
    }
  };

  // PDF and EPS hold the same outlines, with the shapes on top.
  const handleSaveVectorFile = async (kind: "pdf" | "eps") => {
    try {
      const scene = await createScene(state, vectorDocument.objects, false, true);
      if (!(await payForDownload("typebox_generation", [itemId({ ...state, exportScale: 0, file: kind, objects: vectorDocument.objects })]))) return;
      const name = `typebox-${state.sourceMode === "svg" ? "vector" : state.activeEffect}.${kind}`;
      if (kind === "pdf") downloadBlob(new Blob([sceneToPdf(scene) as BlobPart], { type: "application/pdf" }), name);
      else downloadText(sceneToEps(scene), name, "application/postscript");
      setCopiedNotification(`${kind.toUpperCase()} exported successfully!`);
      setTimeout(() => setCopiedNotification(null), 3000);
    } catch (err) {
      setCopiedNotification(`${kind.toUpperCase()} export error: ` + (err instanceof Error ? err.message : "Unable to export"));
      setTimeout(() => setCopiedNotification(null), 4000);
    }
  };

  // Save SVG Vector Export
  const handleSaveSvg = async () => {
    try {
      if (!(await payForDownload("typebox_generation", [itemId({ ...state, exportScale: 0 })]))) return;
      const svgStr = await generateSvgExport(state, vectorObjectsToSvg(vectorDocument.objects), vectorDocument.objects);
      const filename = `typebox-${state.sourceMode === "svg" ? "vector" : state.activeEffect}.svg`;
      downloadText(svgStr, filename, "image/svg+xml;charset=utf-8");

      setCopiedNotification("SVG vector exported successfully!");
      setTimeout(() => setCopiedNotification(null), 3000);
    } catch (err) {
      setCopiedNotification("SVG export error: " + (err instanceof Error ? err.message : "Unable to export SVG"));
      setTimeout(() => setCopiedNotification(null), 4000);
    }
  };

  return (
    <>
    <StudioWorkspace
      badge={<span className="studio-chip">{state.artboardWidth}×{state.artboardHeight}</span>}
      centerActions={
        <>
          <div className="contents">
            <button
              onClick={() => {
                setState((prev) => ({
                  ...prev,
                  activeEffect: "dither",
                  color: { textColor: "#16c784", bgColor: "#090a0f", transparent: false },
                  dither: { shape: "dot", cellSize: 14, dotSize: 0.95, angle: 45 },
                  fontSize: 110,
                }));
              }}
              className="studio-hbtn" data-active={state.activeEffect === "dither"}
            >
              Halftone
            </button>
            <button
              onClick={() => {
                setState((prev) => ({
                  ...prev,
                  activeEffect: "slice",
                  color: { textColor: "#ec4899", bgColor: "#050505", transparent: false },
                  slice: { pieces: 16, offset: 32, mode: "alternate", seed: Math.random() * 100 },
                  fontSize: 120,
                }));
              }}
              className="studio-hbtn"
            >
              Glitch Slice
            </button>
            <button
              onClick={() => {
                setState((prev) => ({
                  ...prev,
                  activeEffect: "boom",
                  color: { textColor: "#f97316", bgColor: "#121212", transparent: false },
                  boom: { ...prev.boom, shape: "triangle", spread: 80, shardSize: 16, seed: Math.random() * 100 },
                }));
              }}
              className="studio-hbtn"
            >
              Shard Boom
            </button>
          </div>
        </>
      }
      exportOptions={[
        { label: isExporting ? "Rendering..." : `Download PNG (${state.exportScale}×)`, onClick: handleSavePng },
        { label: "Download PNG 1×, 2×, 4× (ZIP)", onClick: handleSavePngPack },
        { label: "Download Vector SVG", onClick: handleSaveSvg },
        { label: "Download PDF", onClick: () => handleSaveVectorFile("pdf") },
        { label: "Download EPS", onClick: () => handleSaveVectorFile("eps") },
      ]}
      exportDisabled={isExporting}
      isExporting={isExporting}
      canvasClassName="typebox-vector-workspace"
      canvasRef={previewBoxRef}
      hudLeft={
        <>
          <span className="studio-hud-label">Live Preview</span>
          <span className="studio-chip text-[var(--s-on-surface)]">{STYLE_OPTIONS.find((o) => o.value === state.activeEffect)?.label}</span>
          <span className="studio-mono hidden text-[12px] tabular-nums text-[var(--primary)] sm:inline">X: {state.transform.x}px | Y: {state.transform.y}px</span>
        </>
      }
      hudRight={
        <div className="flex items-center gap-1 rounded-[8px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-1">
          <button type="button" onClick={() => setZoom((z) => Math.max(0.15, Number((z - 0.1).toFixed(2))))} className="studio-hbtn !border-0 !bg-transparent !px-1.5" aria-label="Zoom out">-</button>
          <span className="studio-mono w-10 text-center text-[12px] tabular-nums text-[var(--s-on-surface)]">{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.1).toFixed(2))))} className="studio-hbtn !border-0 !bg-transparent !px-1.5" aria-label="Zoom in">+</button>
          <button type="button" onClick={handleFitToScreen} className="studio-hbtn !border-0 !bg-transparent !px-1.5 !text-[var(--primary)]">Fit</button>
        </div>
      }
      inspectorChip="Typebox"
      inspector={
        <div className="studio-legacy">
          <VectorObjectsPanel
            onImportSvg={importSvgCode}
            objects={vectorDocument.objects}
            selectedId={selectedObjectId}
            selectedIds={selectedIds}
            artboard={{ width: state.artboardWidth, height: state.artboardHeight }}
            canUndo={objectHistory.length > 0}
            canRedo={objectRedo.length > 0}
            onSelect={(id, additive) => { setSelectedIds((current) => expandSelection(vectorDocument.objects, current, id, !!additive)); setShapeTool("select"); }}
            onChange={updateVectorObjects}
            onCommit={commitObjectHistory}
            onUndo={undoObjectChange}
            onRedo={redoObjectChange}
          />
          <RandomDesignSection
            onSurprise={handleSurprise}
            onBack={handlePreviousDesign}
            canBack={designHistory.length > 0}
            onBatch={handleBatch}
            busy={batchProgress}
          />
          {/* SECTION 1: SOURCE */}
          <section className="rounded-[24px] border border-[var(--card-border)] bg-[var(--card-bg)] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold flex items-center gap-2">
                  <Layers className="h-4 w-4 text-primary" /> Source Input
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">Text, SVG or picture</p>
              </div>
              <SegmentedToggle<SourceMode>
                options={[
                  { id: "text", label: "Text" },
                  { id: "svg", label: "SVG" },
                  { id: "image", label: "Image" },
                ]}
                value={state.sourceMode}
                onChange={(val) => updateState("sourceMode", val)}
                size="sm"
                className="w-auto min-w-[180px]"
                ariaLabel="Typebox source"
              />
            </div>

            {state.sourceMode === "text" ? (
              <div className="space-y-3.5">
                <div className="flex justify-end">
                  <button type="button" className="studio-hbtn !px-2 !py-1" onClick={() => updateState("text", "")} disabled={!state.text}>
                    <X className="h-3.5 w-3.5" />Clear text
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={state.text}
                  onChange={(e) => updateState("text", e.target.value)}
                  placeholder="Enter typography text..."
                  className="w-full bg-[var(--input-bg)] border border-[var(--card-border)] rounded-2xl p-3 text-sm text-foreground font-mono focus:border-primary outline-none resize-y"
                />

                <TextPathControls
                  state={state}
                  update={(patch) => setState((prev) => ({ ...prev, textPath: { ...prev.textPath, ...patch } }))}
                  selectedId={selectedObjectId}
                  selectedName={vectorDocument.objects.find((o) => o.id === selectedObjectId)?.name ?? null}
                />

                {/* Alignment */}
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-bold">
                  <span>TEXT ALIGN</span>
                  <SegmentedToggle<TextAlign>
                    options={([
                      { id: "left", label: "Left" },
                      { id: "center", label: "Center" },
                      { id: "right", label: "Right" },
                    ] as const)}
                    value={state.textAlign}
                    onChange={(val) => updateState("textAlign", val)}
                    size="sm"
                    className="w-auto min-w-[200px]"
                    ariaLabel="Text alignment"
                  />
                </div>

                {/* Font Selector */}
                <div className="space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                    Font Family
                  </span>
                  <LocalFontPicker
                    value={state.fontFamily}
                    onChange={(val) => updateState("fontFamily", val as FontFamily)}
                    ariaLabel="Font family"
                    className="w-full"
                    builtInOptions={[
                      { value: "Pretendard", label: "Pretendard" },
                      { value: "Myungjo", label: "Myungjo" },
                      { value: "Inter", label: "Inter" },
                      { value: "Outfit", label: "Outfit" },
                      { value: "Orbitron", label: "Orbitron" },
                      { value: "Oswald", label: "Oswald" },
                      { value: "Caveat", label: "Caveat" },
                      { value: "Custom", label: "My Font (upload)" },
                    ]}
                  />
                </div>

                {/* Custom Font Loader */}
                {state.fontFamily === "Custom" && (
                  <div className="p-3 rounded-2xl bg-[var(--input-bg)] border border-[var(--card-border)] space-y-2">
                    <input
                      type="file"
                      ref={customFontInputRef}
                      accept=".ttf,.otf,.woff,.woff2"
                      onChange={handleCustomFontUpload}
                      className="hidden"
                    />
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--text-secondary)] font-bold">Custom Font File:</span>
                      <button
                        onClick={() => customFontInputRef.current?.click()}
                        className="px-3 py-1 rounded-xl bg-primary/15 text-primary hover:bg-primary/25 border border-primary/30 font-bold text-xs"
                      >
                        Load Font
                      </button>
                    </div>
                    <div className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                      {state.customFontUrl ? `Loaded: ${state.customFontUrl}` : "None selected (System fallback)"}
                    </div>
                  </div>
                )}

                {/* Weight Dropdown */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                    Weight
                  </label>
                  <ThemedSelect
                    value={state.fontWeight}
                    onChange={(value) => updateState("fontWeight", value as FontWeight)}
                    ariaLabel="Font weight"
                    options={[
                      ["100", "Thin 100"], ["300", "Light 300"], ["400", "Regular 400"], ["500", "Medium 500"],
                      ["600", "SemiBold 600"], ["700", "Bold 700"], ["900", "Black 900"],
                    ].map(([value, label]) => ({ value, label }))}
                  />
                </div>

                {/* Typography Sliders */}
                <StudioSlider
                  label="Font Size"
                  value={state.fontSize}
                  min={10}
                  max={280}
                  step={1}
                  suffix="px"
                  onChange={(val) => updateState("fontSize", val)}
                />
                <StudioSlider
                  label="Letter Spacing"
                  value={state.letterSpacing}
                  min={-30}
                  max={80}
                  step={1}
                  suffix="px"
                  onChange={(val) => updateState("letterSpacing", val)}
                />
                <StudioSlider
                  label="Line Height"
                  value={state.lineHeight}
                  min={0.6}
                  max={2.5}
                  step={0.05}
                  onChange={(val) => updateState("lineHeight", val)}
                />
              </div>
            ) : state.sourceMode === "image" ? (
              <div className="space-y-3.5">
                <input
                  type="file"
                  ref={imageInputRef}
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handleImageFile(e.target.files?.[0])}
                  className="hidden"
                />
                <button
                  onClick={() => imageInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); handleImageFile(e.dataTransfer.files[0]); }}
                  className="w-full py-4 px-4 rounded-2xl bg-primary/10 hover:bg-primary/20 border border-dashed border-primary/50 text-primary font-bold text-xs flex flex-col items-center justify-center gap-2 transition-all"
                >
                  <Upload className="h-6 w-6" />
                  <span>Choose or drop a PNG, JPG or WEBP</span>
                </button>
                {state.imageFileName && (
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] p-2.5 text-xs font-mono text-foreground">
                    <span className="min-w-0 flex-1 truncate">{state.imageFileName}</span>
                    <button type="button" className="studio-hbtn shrink-0 !px-2 !py-1" onClick={clearImageSource}><X className="h-3.5 w-3.5" />Clear image</button>
                  </div>
                )}
                <p className="text-[11px] text-[var(--text-muted)]">Best with logos, icons and line art on a plain background. Set Colouring to Original colours to keep the picture&apos;s colours.</p>
                <StudioSlider label="Image Scale" value={state.svgScale} min={0.1} max={1.6} step={0.05} suffix="x" onChange={(val) => updateState("svgScale", val)} />
                <StudioSlider label="Smoothness" value={state.trace.smoothness} min={0} max={100} step={1} onChange={(val) => updateNested("trace", "smoothness", val)} />
                <StudioSlider label="Corner Sharpness" value={state.trace.corners} min={0} max={100} step={1} onChange={(val) => updateNested("trace", "corners", val)} />
                {state.paint.mode === "source" && (
                  <StudioSlider label="Colours" value={state.trace.colors} min={2} max={12} step={1} onChange={(val) => updateNested("trace", "colors", val)} />
                )}
              </div>
            ) : (
              <div className="space-y-3.5">
                <input
                  type="file"
                  ref={svgInputRef}
                  accept=".svg"
                  onChange={handleSvgUpload}
                  className="hidden"
                />
                <button
                  onClick={() => svgInputRef.current?.click()}
                  className="w-full py-4 px-4 rounded-2xl bg-primary/10 hover:bg-primary/20 border border-dashed border-primary/50 text-primary font-bold text-xs flex flex-col items-center justify-center gap-2 transition-all"
                >
                  <Upload className="h-6 w-6" />
                  <span>Choose SVG file or upload logo</span>
                </button>
                {state.svgFileName && (
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] p-2.5 text-xs font-mono text-foreground">
                    <span className="min-w-0 flex-1 truncate"><Icon name="file-text" palette="blue" className="mr-1 inline h-4 w-4" /> {state.svgFileName}</span>
                    <button type="button" className="studio-hbtn shrink-0 !px-2 !py-1" onClick={clearSvgSource}><X className="h-3.5 w-3.5" />Clear SVG</button>
                  </div>
                )}
                <StudioSlider
                  label="SVG Scale"
                  value={state.svgScale}
                  min={0.1}
                  max={3.0}
                  step={0.05}
                  suffix="x"
                  onChange={(val) => updateState("svgScale", val)}
                />
              </div>
            )}
          </section>

          {/* SECTION 2: TRANSFORM & POSITION */}
          <section className="rounded-[24px] border border-[var(--card-border)] bg-[var(--card-bg)] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold flex items-center gap-2">
                  <Move className="h-4 w-4 text-primary" /> Transform & Position
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">Drag preview or adjust sliders</p>
              </div>
              <button
                onClick={handleResetTransform}
                className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <StudioSlider
                label="X Position"
                value={state.transform.x}
                min={-600}
                max={600}
                step={1}
                suffix="px"
                onChange={(val) => updateNested("transform", "x", val)}
              />
              <StudioSlider
                label="Y Position"
                value={state.transform.y}
                min={-600}
                max={600}
                step={1}
                suffix="px"
                onChange={(val) => updateNested("transform", "y", val)}
              />
            </div>

            <StudioSlider
              label="Rotation"
              value={state.transform.rotate}
              min={-180}
              max={180}
              step={1}
              suffix="°"
              onChange={(val) => updateNested("transform", "rotate", val)}
            />

            <div className="grid grid-cols-2 gap-3">
              <StudioSlider
                label="Perspective V"
                value={state.transform.perspectiveV}
                min={-70}
                max={70}
                step={1}
                onChange={(val) => updateNested("transform", "perspectiveV", val)}
              />
              <StudioSlider
                label="Perspective H"
                value={state.transform.perspectiveH}
                min={-70}
                max={70}
                step={1}
                onChange={(val) => updateNested("transform", "perspectiveH", val)}
              />
            </div>
          </section>

          {/* SECTION 3: COLOR */}
          <section className="rounded-[24px] border border-[var(--card-border)] bg-[var(--card-bg)] p-5 space-y-4 shadow-xl">
            <h2 className="text-base font-extrabold flex items-center gap-2">
              <Palette className="h-4 w-4 text-primary" /> Color Management
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {/* Foreground / Text */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                  Graphic Color
                </label>
                <div className="flex gap-2">
                  <input
                    type="color"
                    value={state.color.textColor}
                    onChange={(e) => updateNested("color", "textColor", e.target.value)}
                    className="h-10 w-12 rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] p-1 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={state.color.textColor}
                    onChange={(e) => updateNested("color", "textColor", e.target.value)}
                    className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] px-2.5 text-xs font-bold uppercase font-mono outline-none focus:border-primary"
                  />
                </div>
              </div>

              {/* Background */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                  Background Color
                </label>
                <div className="flex gap-2">
                  <input
                    type="color"
                    value={state.color.bgColor}
                    disabled={state.color.transparent}
                    onChange={(e) => updateNested("color", "bgColor", e.target.value)}
                    className="h-10 w-12 rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] p-1 cursor-pointer disabled:opacity-30"
                  />
                  <input
                    type="text"
                    value={state.color.bgColor}
                    disabled={state.color.transparent}
                    onChange={(e) => updateNested("color", "bgColor", e.target.value)}
                    className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] px-2.5 text-xs font-bold uppercase font-mono outline-none focus:border-primary disabled:opacity-30"
                  />
                </div>
              </div>
            </div>

            {/* Preset Color Samples */}
            <div className="space-y-2 pt-1 border-t border-[var(--card-border)]">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                Color Palette Samples
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {TYPEBOX_COLOR_PRESETS.map((preset) => {
                  const isSelected = state.color.textColor === preset.textColor;
                  return (
                    <button
                      key={preset.name}
                      onClick={() => {
                        setState((prev) => ({
                          ...prev,
                          color: {
                            ...prev.color,
                            textColor: preset.textColor,
                            bgColor: preset.bgColor,
                          },
                        }));
                      }}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-xl border text-[11px] font-bold transition-all ${
                        isSelected
                          ? "border-2 border-primary bg-primary/20 text-primary shadow-sm"
                          : "border-[var(--card-border)] bg-[var(--input-bg)] text-[var(--text-secondary)] hover:text-foreground"
                      }`}
                      title={`${preset.name}: Text ${preset.textColor} / BG ${preset.bgColor}`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-white/20 shrink-0"
                        style={{ backgroundColor: preset.textColor }}
                      />
                      <span className="truncate">{preset.name.split(" ")[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* SECTION 4: VISUAL EFFECT */}
          <section className="rounded-[24px] border border-[var(--card-border)] bg-[var(--card-bg)] p-5 space-y-4 shadow-xl">
            <h2 className="text-base font-extrabold flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" /> Fill style
            </h2>

            <ThemedSelect
              value={state.activeEffect}
              options={STYLE_OPTIONS}
              onChange={(val) => updateState("activeEffect", val as EffectType)}
              ariaLabel="Fill style"
            />

            {/* Dynamic Effect Parameters */}
            <div className="p-4 rounded-2xl bg-[var(--input-bg)] border border-[var(--card-border)] space-y-3.5">
              {state.activeEffect === "type" && (
                <p className="text-xs text-[var(--text-secondary)] text-center py-1">
                  Clean solid shapes.
                </p>
              )}

              {/* Dither */}
              {state.activeEffect === "dither" && (
                <div className="space-y-3">
                  <div className="space-y-1.5 text-xs font-bold">
                    <span className="text-[var(--text-secondary)]">DOT SHAPE</span>
                    <SegmentedToggle<DitherShape>
                      options={(["dot", "square", "diamond", "triangle", "hexagon", "star", "cross", "ring"] as const).map((shape) => ({ id: shape, label: shape }))}
                      columns={4}
                      value={state.dither.shape}
                      onChange={(val) => updateNested("dither", "shape", val)}
                      size="sm"
                      className="w-full"
                      ariaLabel="Dither dot shape"
                    />
                  </div>
                  <StudioSlider
                    label="Cell Size"
                    value={state.dither.cellSize}
                    min={3}
                    max={45}
                    step={1}
                    suffix="px"
                    onChange={(val) => updateNested("dither", "cellSize", val)}
                  />
                  <StudioSlider
                    label="Dot Size"
                    value={state.dither.dotSize}
                    min={0.1}
                    max={1.5}
                    step={0.05}
                    onChange={(val) => updateNested("dither", "dotSize", val)}
                  />
                  <StudioSlider
                    label="Angle"
                    value={state.dither.angle}
                    min={0}
                    max={360}
                    step={1}
                    suffix="°"
                    onChange={(val) => updateNested("dither", "angle", val)}
                  />
                </div>
              )}

              {/* Line */}
              {state.activeEffect === "line" && (
                <div className="space-y-3">
                  <div className="flex justify-end">
                    <button
                      onClick={() => updateNested("line", "seed", Math.random() * 1000)}
                      className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
                    >
                      <Shuffle className="h-3.5 w-3.5" /> Shuffle Line Pattern
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <StudioSlider
                      label="Thickness"
                      value={state.line.thickness}
                      min={1}
                      max={30}
                      step={1}
                      suffix="px"
                      onChange={(val) => updateNested("line", "thickness", val)}
                    />
                    <StudioSlider
                      label="Gap"
                      value={state.line.gap}
                      min={1}
                      max={40}
                      step={1}
                      suffix="px"
                      onChange={(val) => updateNested("line", "gap", val)}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <StudioSlider
                      label="Angle"
                      value={state.line.angle}
                      min={0}
                      max={360}
                      step={1}
                      suffix="°"
                      onChange={(val) => updateNested("line", "angle", val)}
                    />
                    <StudioSlider
                      label="Offset"
                      value={state.line.offset}
                      min={0}
                      max={100}
                      step={1}
                      onChange={(val) => updateNested("line", "offset", val)}
                    />
                  </div>
                </div>
              )}

              {["waves", "crosshatch", "rings", "rays", "mosaic", "lowpoly", "truchet", "confetti"].includes(state.activeEffect) && (
                <PatternControls state={state} update={patchSettings} />
              )}

              {/* Slice */}
              {state.activeEffect === "slice" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <SegmentedToggle<SliceMode>
                      options={([
                        { id: "alternate", label: "Alternate" },
                        { id: "random", label: "Random" },
                      ] as const)}
                      value={state.slice.mode}
                      onChange={(val) => updateNested("slice", "mode", val)}
                      size="sm"
                      className="w-auto min-w-[180px]"
                      ariaLabel="Slice mode"
                    />
                    <button
                      onClick={() => updateNested("slice", "seed", Math.random() * 1000)}
                      className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
                    >
                      <Shuffle className="h-3.5 w-3.5" /> Shuffle
                    </button>
                  </div>
                  <StudioSlider
                    label="Pieces"
                    value={state.slice.pieces}
                    min={2}
                    max={60}
                    step={1}
                    onChange={(val) => updateNested("slice", "pieces", val)}
                  />
                  <StudioSlider
                    label="Offset Shift"
                    value={state.slice.offset}
                    min={-180}
                    max={180}
                    step={1}
                    suffix="px"
                    onChange={(val) => updateNested("slice", "offset", val)}
                  />
                </div>
              )}

              {/* Boom */}
              {state.activeEffect === "boom" && (
                <div className="space-y-3">
                  <input
                    type="file"
                    ref={shardSvgInputRef}
                    accept=".svg"
                    onChange={handleShardSvgUpload}
                    className="hidden"
                  />
                  <div className="flex items-center gap-2">
                    <div className="flex-1 space-y-1">
                      <label className="text-[11px] font-bold text-[var(--text-secondary)]">ORIGIN</label>
                      <ThemedSelect
                        value={state.boom.origin}
                        onChange={(value) => updateNested("boom", "origin", value as BoomOrigin)}
                        ariaLabel="Boom origin"
                        options={[
                          ["center", "Center"], ["glyph", "Per glyph"], ["top", "Top"], ["bottom", "Bottom"],
                          ["left", "Left"], ["right", "Right"], ["top-left", "Top left"], ["top-right", "Top right"],
                          ["bottom-left", "Bottom left"], ["bottom-right", "Bottom right"],
                        ].map(([value, label]) => ({ value, label }))}
                      />
                    </div>
                    <button
                      onClick={() => updateNested("boom", "seed", Math.random() * 1000)}
                      className="mt-4 px-3 py-1.5 rounded-xl bg-[var(--card-bg)] border border-[var(--card-border)] text-xs font-bold text-primary flex items-center gap-1"
                    >
                      <Shuffle className="h-3.5 w-3.5" /> Shuffle
                    </button>
                  </div>

                  {/* Shard Shape */}
                  <SegmentedToggle<BoomShape>
                    options={(["dot", "square", "triangle", "svg"] as BoomShape[]).map((shp) => ({
                      id: shp,
                      label: shp,
                    }))}
                    value={state.boom.shape}
                    onChange={(val) => updateNested("boom", "shape", val)}
                    size="sm"
                    className="w-full"
                    ariaLabel="Boom shard shape"
                  />

                  {state.boom.shape === "svg" && (
                    <div className="p-2.5 bg-[var(--card-bg)] rounded-xl border border-[var(--card-border)] space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[var(--text-secondary)] font-bold">Shard SVG:</span>
                        <button
                          onClick={() => shardSvgInputRef.current?.click()}
                          className="px-2.5 py-0.5 rounded-lg bg-primary/15 text-primary font-bold text-[11px]"
                        >
                          Load SVG
                        </button>
                      </div>
                      <div className="text-[10px] font-mono text-[var(--text-muted)] truncate">
                        {state.boom.shardSvgName ? `Loaded: ${state.boom.shardSvgName}` : "Dots until loaded"}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <StudioSlider
                      label="Shard Size"
                      value={state.boom.shardSize}
                      min={2}
                      max={50}
                      step={1}
                      suffix="px"
                      onChange={(val) => updateNested("boom", "shardSize", val)}
                    />
                    <StudioSlider
                      label="Spread"
                      value={state.boom.spread}
                      min={0}
                      max={200}
                      step={1}
                      onChange={(val) => updateNested("boom", "spread", val)}
                    />
                  </div>
                </div>
              )}

              {/* Crack */}
              {state.activeEffect === "crack" && (
                <div className="space-y-3">
                  <div className="flex justify-end">
                    <button
                      onClick={() => updateNested("crack", "seed", Math.random() * 1000)}
                      className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
                    >
                      <Shuffle className="h-3.5 w-3.5" /> Shuffle Fracture
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <StudioSlider
                      label="Pieces"
                      value={state.crack.pieces}
                      min={4}
                      max={80}
                      step={1}
                      onChange={(val) => updateNested("crack", "pieces", val)}
                    />
                    <StudioSlider
                      label="Gap"
                      value={state.crack.gap}
                      min={0}
                      max={30}
                      step={1}
                      suffix="px"
                      onChange={(val) => updateNested("crack", "gap", val)}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <StudioSlider
                      label="Scatter"
                      value={state.crack.scatter}
                      min={0}
                      max={100}
                      step={1}
                      onChange={(val) => updateNested("crack", "scatter", val)}
                    />
                    <StudioSlider
                      label="Spread"
                      value={state.crack.spread}
                      min={0}
                      max={100}
                      step={1}
                      onChange={(val) => updateNested("crack", "spread", val)}
                    />
                  </div>
                </div>
              )}

              {state.activeEffect === "pixel" && (
                <PixelControls value={state.pixel} onChange={(patch) => setState((prev) => ({ ...prev, pixel: { ...prev.pixel, ...patch } }))} />
              )}
            </div>
          </section>

          <LiquifySection state={state} setState={setState} brush={brush} setBrush={setBrush} on={liquifyOn} setOn={setLiquifyOn} />
          <TextLayersSection state={state} setState={setState} activeId={activeTextId} setActiveId={setActiveTextId} />
          <ShapeAndDepthSections state={state} update={patchSettings} />
          <PatternSection state={state} update={(patch) => setState((prev) => ({ ...prev, tile: { ...prev.tile, ...patch } }))} onSeamless={handleSaveTile} />

          {/* SECTION 5: ARTBOARD PRESETS & RESOLUTION */}
          <section className="rounded-[24px] border border-[var(--card-border)] bg-[var(--card-bg)] p-5 space-y-4 shadow-xl">
            <h2 className="text-base font-extrabold flex items-center gap-2">
              <Maximize2 className="h-4 w-4 text-primary" /> Artboard Dimensions
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--text-secondary)]">WIDTH (PX)</label>
                <input
                  type="number"
                  value={state.artboardWidth}
                  onChange={(e) => updateState("artboardWidth", Math.max(200, parseInt(e.target.value) || 200))}
                  className="w-full bg-[var(--input-bg)] border border-[var(--card-border)] rounded-xl px-3 py-2 text-xs font-bold text-foreground font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--text-secondary)]">HEIGHT (PX)</label>
                <input
                  type="number"
                  value={state.artboardHeight}
                  onChange={(e) => updateState("artboardHeight", Math.max(200, parseInt(e.target.value) || 200))}
                  className="w-full bg-[var(--input-bg)] border border-[var(--card-border)] rounded-xl px-3 py-2 text-xs font-bold text-foreground font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {ARTBOARD_PRESETS.map((p) => {
                const isSelected = state.artboardWidth === p.width && state.artboardHeight === p.height;
                return (
                  <button
                    key={p.id}
                    onClick={() => {
                      setState((prev) => ({
                        ...prev,
                        artboardWidth: p.width,
                        artboardHeight: p.height,
                      }));
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                      isSelected
                        ? "border-2 border-primary bg-primary/20 text-primary shadow-[0_0_10px_rgba(22,199,132,0.2)]"
                        : "border-[var(--card-border)] bg-[var(--input-bg)] text-[var(--text-secondary)] hover:text-foreground"
                    }`}
                  >
                    {p.id} ({p.label})
                  </button>
                );
              })}
            </div>
          </section>

          <div className="p-4">
            <label className="studio-row-btn cursor-pointer">
              <span>Transparent Background</span>
              <input type="checkbox" checked={state.color.transparent} onChange={(e) => updateNested("color", "transparent", e.target.checked)} className="accent-[var(--primary)]" />
            </label>
          </div>
        </div>
      }
      canvas={
        <div className="flex w-full items-start justify-center gap-3 p-4" style={{ visibility: settingsHydrated && vectorDocumentHydrated ? "visible" : "hidden" }}>
          <div role="toolbar" aria-label="Vector shape tools" className="sticky top-3 z-10 flex shrink-0 flex-col gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-1 shadow-sm">
            {VECTOR_TOOL_ITEMS.map(({ tool, label, Icon: ToolIcon }) => (
              <button key={tool} type="button" onClick={() => setShapeTool(tool)} aria-label={label} title={label} aria-pressed={shapeTool === tool} className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${shapeTool === tool ? "bg-primary text-[var(--s-on-accent)]" : "text-[var(--text-secondary)] hover:bg-[var(--input-bg)] hover:text-foreground"}`}>
                <ToolIcon className="h-4 w-4" strokeWidth={1.8} />
              </button>
            ))}
          </div>
          <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
            <div className="relative" style={{ paddingTop: showRulers ? RULER_THICKNESS : 0, paddingLeft: showRulers ? RULER_THICKNESS : 0 }}>
            {showRulers && <TypeboxRulers width={state.artboardWidth} height={state.artboardHeight} zoom={zoom} artboardRef={artboardRef} onAddGuide={(guide) => setGuides((current) => [...current, guide])} />}
            <div
              ref={artboardRef}
              className={`transition-shadow duration-150 relative overflow-hidden flex items-center justify-center rounded-xl shadow-2xl cursor-grab ${
                isDragging ? "cursor-grabbing ring-2 ring-primary" : "cursor-grab hover:ring-1 hover:ring-primary/40"
              }`}
              style={{
                width: `${state.artboardWidth * zoom}px`,
                height: `${state.artboardHeight * zoom}px`,
              }}
            >
              <canvas
                ref={canvasRef}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleMouseUp}
                style={{
                  width: `${state.artboardWidth * zoom}px`,
                  height: `${state.artboardHeight * zoom}px`,
                }}
                className="block select-none"
              />
              {liquifyOn && <LiquifyLayer
                width={state.artboardWidth} height={state.artboardHeight} zoom={zoom} brush={brush}
                onStart={(gesture) => setState((current) => ({ ...current, liquify: { gestures: [...current.liquify.gestures, gesture] } }))}
                onPoint={(point) => setState((current) => {
                  const gestures = current.liquify.gestures;
                  if (!gestures.length) return current;
                  const lastGesture = gestures[gestures.length - 1];
                  return { ...current, liquify: { gestures: [...gestures.slice(0, -1), { ...lastGesture, points: [...lastGesture.points, point] }] } };
                })}
              />}
              <VectorObjectLayer width={state.artboardWidth} height={state.artboardHeight} zoom={zoom} objects={state.tile.enabled ? NO_OBJECTS : vectorDocument.objects} selectedId={selectedObjectId} selectedIds={selectedIds} tool={shapeTool} onSelect={(id, additive) => setSelectedIds((current) => id ? expandSelection(vectorDocument.objects, current, id, !!additive) : [])} onChange={updateVectorObjects} onCommit={commitObjectHistory} onLegacyDragStart={() => { const layer = state.textLayers.find((l) => l.id === activeTextId); overlayBackgroundStartRef.current = layer ? { x: layer.x, y: layer.y } : { x: state.transform.x, y: state.transform.y }; }} onLegacyDragMove={(deltaX, deltaY) => setState((current) => { const x = Math.round(overlayBackgroundStartRef.current.x + deltaX), y = Math.round(overlayBackgroundStartRef.current.y + deltaY); return current.textLayers.some((l) => l.id === activeTextId) ? { ...current, textLayers: current.textLayers.map((l) => (l.id === activeTextId ? { ...l, x, y } : l)) } : { ...current, transform: { ...current.transform, x, y } }; })} onCreate={addVectorObject} onCreatePath={addPath} snap={{ on: snapOn, grid: gridSize, guides, artboard: { width: state.artboardWidth, height: state.artboardHeight } }} onGuides={setGuides} onSelectIds={(ids) => setSelectedIds(expandGroups(vectorDocument.objects, ids))} />
            </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 text-[12px] text-[var(--text-secondary)]">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={snapOn} onChange={(e) => setSnapOn(e.target.checked)} className="accent-[var(--primary)]" /> Snap</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={showRulers} onChange={(e) => setShowRulers(e.target.checked)} className="accent-[var(--primary)]" /> Rulers</label>
              <label className="flex items-center gap-1.5">Grid <select value={gridSize} onChange={(e) => setGridSize(Number(e.target.value))} className="rounded-md border border-[var(--card-border)] bg-[var(--input-bg)] px-1 py-0.5"><option value={0}>Off</option><option value={10}>10 px</option><option value={20}>20 px</option><option value={50}>50 px</option><option value={100}>100 px</option></select></label>
              {guides.length > 0 && <button type="button" className="studio-hbtn !px-2 !py-0.5" onClick={() => setGuides([])}>Clear {guides.length} guide{guides.length > 1 ? "s" : ""}</button>}
            </div>
          {shapeTool === "pen" && <span className="text-[12px] text-[var(--text-secondary)]">Click to add a point, drag to curve it, click the first point to close. Enter finishes an open line, Esc cancels.</span>}
          {shapeTool === "node" && <span className="text-[12px] text-[var(--text-secondary)]">Select a path, drag its points or handles. Click the outline to add a point, Alt-click a point to remove it. Double click a point to switch corner and smooth. Alt while dragging a handle keeps handles independent.</span>}
          {renderNote && <span role="alert" className="text-[12px] text-[var(--error,#ef4444)]">{renderNote}</span>}
          <span className="studio-mono text-[12px] text-[var(--s-on-surface-variant)]">Artboard: {state.artboardWidth} × {state.artboardHeight} px ({state.exportScale}× Output: {state.artboardWidth * state.exportScale} × {state.artboardHeight * state.exportScale} px)</span>
          {selectedIds.length === 1 && (() => { const o = vectorDocument.objects.find((item) => item.id === selectedIds[0]); return o ? <span className="studio-mono text-[12px] text-[var(--s-on-surface-variant)]" aria-label="Selected size">Selected: {Math.round(Math.abs(o.width))} × {Math.round(Math.abs(o.height))} px at {Math.round(o.x)}, {Math.round(o.y)}{o.rotation ? `, ${Math.round(o.rotation)}°` : ""}</span> : null; })()}
          </div>
        </div>
      }
    />
    {copiedNotification && (
      <div className="fixed bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-[8px] bg-[var(--primary)] px-4 py-2 text-[12px] font-semibold text-[var(--s-on-accent)] shadow-xl">
        <Check className="h-4 w-4" />
        {copiedNotification}
      </div>
    )}
    </>
  );
}
