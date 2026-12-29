import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bookmark,
  Brush,
  Circle,
  Diamond,
  FlipHorizontal2,
  Grid3x3,
  Hexagon,
  LayoutGrid,
  MessageSquare,
  Minus,
  MousePointer,
  MousePointer2,
  Orbit,
  Paintbrush,
  PenTool,
  Plus,
  RotateCw,
  Shuffle,
  Sparkles,
  SprayCan,
  Square,
  Star,
  Trash2,
  Triangle,
  Type,
} from 'lucide-react';
import { pressmarkHidden } from '../visible';
import {
  generateConfettiPattern,
  generateSpeckles,
  getSplitLayerShapes,
  polygonPtsToSvg,
} from '../engine/sheetDecor';
import { createRng } from '../engine/math';
import {
  buildPrimitivePoints,
  buildShapeSvgPath,
  buildSpraySymbolPath,
  createSprayBurst,
  DEFAULT_SPRAY_SETTINGS,
  flipBubblePointsHorizontally,
  freshSeed,
  getPointsBounds,
  normalizeShapeForSpray,
  regenerateShapeVariant,
  translateShapePoints,
  translateSprayParticles,
} from '../engine/shapes';
import {
  DesignTool,
  FreehandBrushStyle,
  ShapePoint,
  SheetPlacement,
  SheetSettings,
  SheetShape,
  SprayParticle,
  SpraySettings,
  SpraySymbolKind,
  StickerItem,
  TextFontFamily,
  TextLayer,
} from '../engine/types';

const ARTBOARD_PRESETS: Array<{
  id: SheetSettings['preset'];
  label: string;
  width: number;
  height: number;
}> = [
  { id: 'wide', label: '16:9', width: 2560, height: 1440 },
  { id: 'a4', label: 'A4', width: 2480, height: 3508 },
  { id: 'letter', label: 'Letter', width: 2550, height: 3300 },
  { id: 'square', label: '2048', width: 2048, height: 2048 },
];

interface ToolItem {
  id: DesignTool;
  label: string;
  key: string;
  icon: React.ReactNode;
}

interface ToolGroup {
  id: string;
  label: string;
  tools: ToolItem[];
}

const TOOL_GROUPS: ToolGroup[] = [
  {
    id: 'move',
    label: 'Selection',
    tools: [
      { id: 'select', label: 'Move', key: 'V', icon: <MousePointer2 className="w-4 h-4" strokeWidth={1.7} /> },
      { id: 'direct', label: 'Direct Select', key: 'A', icon: <MousePointer className="w-4 h-4" strokeWidth={1.7} /> },
    ],
  },
  {
    id: 'shapes',
    label: 'Shapes',
    tools: [
      { id: 'rect', label: 'Rectangle', key: 'R', icon: <Square className="w-4 h-4" strokeWidth={1.7} /> },
      { id: 'ellipse', label: 'Ellipse', key: 'O', icon: <Circle className="w-4 h-4" strokeWidth={1.7} /> },
      { id: 'star', label: 'Star (Unique)', key: 'S', icon: <Star className="w-4 h-4" strokeWidth={1.7} /> },
      { id: 'polygon', label: 'Polygon (Unique)', key: 'G', icon: <Hexagon className="w-4 h-4" strokeWidth={1.7} /> },
      { id: 'speech-bubble', label: 'Speech Bubble', key: 'B', icon: <MessageSquare className="w-4 h-4" strokeWidth={1.7} /> },
      { id: 'banner', label: 'Banner Ribbon', key: 'N', icon: <Bookmark className="w-4 h-4 -rotate-90" strokeWidth={1.7} /> },
    ],
  },
  {
    id: 'draw',
    label: 'Brush & Pen',
    tools: [
      { id: 'brush', label: 'Freehand Brush', key: 'F', icon: <Paintbrush className="w-4 h-4" strokeWidth={1.7} /> },
      { id: 'pen', label: 'Pen Tool', key: 'P', icon: <PenTool className="w-4 h-4" strokeWidth={1.7} /> },
      { id: 'dry-brush', label: 'Dry Swipe Stamp', key: 'D', icon: <Brush className="w-4 h-4" strokeWidth={1.7} /> },
      { id: 'paint-arc', label: 'Paint Arc Stamp', key: 'C', icon: <Orbit className="w-4 h-4" strokeWidth={1.7} /> },
      { id: 'line', label: 'Line', key: 'L', icon: <Minus className="w-4 h-4" strokeWidth={1.7} /> },
    ],
  },
  {
    id: 'text',
    label: 'Type',
    tools: [
      { id: 'text', label: 'Text Tool', key: 'T', icon: <Type className="w-4 h-4" strokeWidth={1.8} /> },
    ],
  },
  {
    id: 'spray',
    label: 'Sprayer',
    tools: [
      { id: 'spray', label: 'Symbol Sprayer', key: 'Y', icon: <SprayCan className="w-4 h-4" strokeWidth={1.7} /> },
    ],
  },
];

const SPRAY_SYMBOLS: Array<{ id: Exclude<SpraySymbolKind, 'custom'>; label: string; icon: React.ReactNode }> = [
  { id: 'circle', label: 'Dot', icon: <Circle className="w-3.5 h-3.5" strokeWidth={1.8} /> },
  { id: 'star', label: 'Star', icon: <Star className="w-3.5 h-3.5" strokeWidth={1.8} /> },
  { id: 'diamond', label: 'Diamond', icon: <Diamond className="w-3.5 h-3.5" strokeWidth={1.8} /> },
  { id: 'triangle', label: 'Triangle', icon: <Triangle className="w-3.5 h-3.5" strokeWidth={1.8} /> },
  { id: 'plus', label: 'Plus', icon: <Plus className="w-3.5 h-3.5" strokeWidth={2} /> },
  { id: 'sparkle', label: 'Sparkle', icon: <Sparkles className="w-3.5 h-3.5" strokeWidth={1.8} /> },
];

type PrimitiveDrawableTool = Exclude<DesignTool, 'select' | 'direct' | 'brush' | 'pen' | 'text' | 'spray'>;

const DRAWABLE_SHAPES: PrimitiveDrawableTool[] = [
  'speech-bubble',
  'banner',
  'dry-brush',
  'paint-arc',
  'rect',
  'ellipse',
  'star',
  'polygon',
  'line',
];

function isDrawableShape(t: DesignTool): t is PrimitiveDrawableTool {
  return (DRAWABLE_SHAPES as string[]).includes(t);
}

interface SheetArtboardProps {
  items: StickerItem[];
  shapes: SheetShape[];
  textLayers: TextLayer[];
  layerOrder: string[];
  thumbnails: Record<string, string>;
  placements: SheetPlacement[];
  settings: SheetSettings;
  activeId: string | null;
  activeShapeId: string | null;
  activeTextId: string | null;
  busyLabel: string | null;
  onSettingsChange: (patch: Partial<SheetSettings>) => void;
  onAutoLayout: () => void;
  onRandomizeLayout: () => void;
  onShuffleAll: () => void;
  onMovePlacement: (itemId: string, x: number, y: number) => void;
  onUpdatePlacement: (itemId: string, patch: Partial<SheetPlacement>) => void;
  onSelectItem: (id: string | null) => void;
  onSelectShape: (id: string | null) => void;
  onSelectText: (id: string | null) => void;
  onAddShape: (shape: SheetShape) => void;
  onUpdateShape: (id: string, patch: Partial<SheetShape>) => void;
  onDeleteShape: (id: string) => void;
  onAddText: (layer: TextLayer) => void;
  onUpdateText: (id: string, patch: Partial<TextLayer>) => void;
  onDeleteText: (id: string) => void;
  onOpenInStudio: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onFilesSelected: (files: FileList | File[]) => void;
}

export const SheetArtboard: React.FC<SheetArtboardProps> = ({
  items,
  shapes,
  textLayers,
  layerOrder,
  thumbnails,
  placements,
  settings,
  activeId,
  activeShapeId,
  activeTextId,
  busyLabel,
  onSettingsChange,
  onAutoLayout,
  onRandomizeLayout,
  onShuffleAll,
  onMovePlacement,
  onUpdatePlacement,
  onSelectItem,
  onSelectShape,
  onSelectText,
  onAddShape,
  onUpdateShape,
  onDeleteShape,
  onAddText,
  onUpdateText,
  onDeleteText,
  onOpenInStudio,
  onDeleteItem,
  onFilesSelected,
}) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<DesignTool>('select');
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const [groupActiveTool, setGroupActiveTool] = useState<Record<string, DesignTool>>({
    move: 'select',
    shapes: 'speech-bubble',
    draw: 'brush',
    text: 'text',
    spray: 'spray',
  });
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [boardPxH, setBoardPxH] = useState(500);
  const [spraySettings, setSpraySettings] = useState<SpraySettings>(DEFAULT_SPRAY_SETTINGS);
  const [activeSprayStrokeId, setActiveSprayStrokeId] = useState<string | null>(null);
  const lastSprayPtRef = useRef<ShapePoint | null>(null);
  const liveSprayParticlesRef = useRef<SprayParticle[]>([]);

  // Freehand vector brush state
  const [brushColor, setBrushColor] = useState('#F6F4EF');
  const [brushWidth, setBrushWidth] = useState(18);
  const [brushOpacity, setBrushOpacity] = useState(100);
  const [brushStyle, setBrushStyle] = useState<FreehandBrushStyle>('smooth');
  const [isDrawingBrush, setIsDrawingBrush] = useState(false);
  const [liveBrushPoints, setLiveBrushPoints] = useState<ShapePoint[]>([]);
  const liveBrushPointsRef = useRef<ShapePoint[]>([]);

  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const h = entries[0]?.contentRect.height;
      if (h && h > 40) setBoardPxH(h);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Close flyout menu when clicking outside
  useEffect(() => {
    if (!openGroupId) return;
    const close = () => setOpenGroupId(null);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [openGroupId]);

  // Sticker drag
  const [draggingStickerId, setDraggingStickerId] = useState<string | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });

  // Shape draw / move / vertex edit
  const [drawStart, setDrawStart] = useState<ShapePoint | null>(null);
  const [drawCurr, setDrawCurr] = useState<ShapePoint | null>(null);
  const [drawSeed, setDrawSeed] = useState<number>(() => freshSeed());
  const [penPoints, setPenPoints] = useState<ShapePoint[]>([]);
  const [cursorPt, setCursorPt] = useState<ShapePoint | null>(null);
  const [draggingShapeId, setDraggingShapeId] = useState<string | null>(null);
  const shapeDragStartRef = useRef<{
    pt: ShapePoint;
    origPoints: ShapePoint[];
    origParticles?: SprayParticle[];
    origBounds?: SheetShape['bounds'];
  } | null>(null);
  const [draggingVertex, setDraggingVertex] = useState<{ shapeId: string; index: number } | null>(null);

  // Text drag
  const [draggingTextId, setDraggingTextId] = useState<string | null>(null);
  const textDragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });

  const visibleItems = items.filter((it) => it.visible !== false);
  const aspectRatio = settings.width / Math.max(1, settings.height);
  const cols = Math.max(
    1,
    Math.ceil(Math.sqrt((Math.max(1, visibleItems.length) * settings.width) / settings.height))
  );
  const stickerPctW = Math.max(
    11,
    Math.min(
      68,
      ((Math.min(settings.width, settings.height) / Math.max(1.6, cols * 0.92)) / settings.width) *
        100 *
        (settings.scale / 100)
    )
  );

  const selectedPlacement =
    !activeShapeId && !activeTextId
      ? placements.find((p) => p.itemId === activeId) || null
      : null;
  // With "All" on, the slider grows or shrinks every sticker by the same amount, so their mix stays.
  const [sizeAll, setSizeAll] = useState(false);
  const resizeSticker = (from: SheetPlacement, scale: number) => {
    if (!sizeAll) return onUpdatePlacement(from.itemId, { scale });
    const factor = scale / from.scale;
    for (const p of placements) {
      onUpdatePlacement(p.itemId, {
        scale: p.itemId === from.itemId ? scale : Math.min(2.2, Math.max(0.35, p.scale * factor)),
      });
    }
  };
  const selectedShape = activeShapeId ? shapes.find((s) => s.id === activeShapeId) || null : null;
  const selectedText = activeTextId ? textLayers.find((t) => t.id === activeTextId) || null : null;

  const speckles = useMemo(
    () =>
      settings.speckleEnabled
        ? generateSpeckles(
            settings.width,
            settings.height,
            settings.speckleSeed || 404,
            settings.speckleCount ?? 180,
            settings.speckleSize ?? 100
          )
        : [],
    [
      settings.speckleEnabled,
      settings.speckleSeed,
      settings.speckleCount,
      settings.speckleSize,
      settings.width,
      settings.height,
    ]
  );

  const confettiItems = useMemo(
    () =>
      settings.patternOverlay === 'confetti'
        ? generateConfettiPattern(
            settings.width,
            settings.height,
            settings.patternScale,
            settings.patternSeed ?? 101,
            Math.max(30, settings.patternJitter ?? 45)
          )
        : [],
    [
      settings.patternOverlay,
      settings.width,
      settings.height,
      settings.patternScale,
      settings.patternSeed,
      settings.patternJitter,
    ]
  );

  const jitteredDots = useMemo(() => {
    const j = settings.patternJitter ?? 0;
    if (
      j <= 5 ||
      (settings.patternOverlay !== 'polka' && settings.patternOverlay !== 'grid-dots')
    ) {
      return [];
    }
    const step = Math.max(
      16,
      Math.round((settings.patternScale / 1000) * Math.max(settings.width, settings.height))
    );
    const rng = createRng((settings.patternSeed ?? 101) + 51);
    const r =
      settings.patternOverlay === 'polka' ? Math.max(2, step * 0.14) : Math.max(1.5, step * 0.08);
    const jAmp = (j / 100) * step * 0.45;
    const out: Array<{ x: number; y: number; r: number }> = [];
    let rowIdx = 0;
    for (let y = step * 0.5; y < settings.height + step; y += step) {
      const stagger = settings.patternOverlay === 'polka' && rowIdx % 2 === 1 ? step * 0.5 : 0;
      for (let x = step * 0.5 - step + stagger; x < settings.width + step; x += step) {
        out.push({
          x: x + (rng() - 0.5) * jAmp * 2,
          y: y + (rng() - 0.5) * jAmp * 2,
          r,
        });
      }
      rowIdx++;
    }
    return out;
  }, [
    settings.patternOverlay,
    settings.patternScale,
    settings.patternJitter,
    settings.patternSeed,
    settings.width,
    settings.height,
  ]);

  const splitLayers = useMemo(
    () => (settings.background === 'split' ? getSplitLayerShapes(settings) : []),
    [settings]
  );

  const selectTool = (nextTool: DesignTool, groupId?: string) => {
    if (tool === 'pen' && penPoints.length >= 2) commitPenPath(false);
    setTool(nextTool);
    if (isDrawableShape(nextTool)) setDrawSeed(freshSeed());
    if (groupId) {
      setGroupActiveTool((prev) => ({ ...prev, [groupId]: nextTool }));
    }
    setOpenGroupId(null);
  };

  const commitPenPath = (closed: boolean) => {
    if (penPoints.length >= 2) {
      const id = `shp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      onAddShape({
        id,
        name: `Path ${shapes.length + 1}`,
        kind: 'path',
        points: penPoints,
        closed,
        fill: '#E8DEC8',
        fillEnabled: closed,
        stroke: '#1C1B19',
        strokeEnabled: true,
        strokeWidth: 8,
        opacity: 100,
        visible: true,
        seed: freshSeed(),
      });
      onSelectShape(id);
      setTool('select');
    }
    setPenPoints([]);
  };

  const captureShapeIntoSpray = (shape: SheetShape) => {
    const normD = normalizeShapeForSpray(shape, settings.width, settings.height);
    if (!normD) return;
    setSpraySettings((prev) => ({
      ...prev,
      symbolKind: 'custom',
      sourceShapeId: shape.id,
      customPathD: normD,
      baseColor: shape.fillEnabled ? shape.fill : shape.stroke || prev.baseColor,
    }));
    selectTool('spray', 'spray');
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pressmarkHidden()) return;
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && !typing && placements.length) {
        e.preventDefault();
        setTool('select');
        setSizeAll(true);
        if (!selectedPlacement) onSelectItem(placements[0].itemId);
        return;
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'v') selectTool('select', 'move');
      else if (k === 'a') selectTool('direct', 'move');
      else if (k === 'r') selectTool('rect', 'shapes');
      else if (k === 'o') selectTool('ellipse', 'shapes');
      else if (k === 's') selectTool('star', 'shapes');
      else if (k === 'g') selectTool('polygon', 'shapes');
      else if (k === 'b') selectTool('speech-bubble', 'shapes');
      else if (k === 'n') selectTool('banner', 'shapes');
      else if (k === 'f') selectTool('brush', 'draw');
      else if (k === 'p') selectTool('pen', 'draw');
      else if (k === 'd') selectTool('dry-brush', 'draw');
      else if (k === 'c') selectTool('paint-arc', 'draw');
      else if (k === 'l') selectTool('line', 'draw');
      else if (k === 't') selectTool('text', 'text');
      else if (k === 'y') selectTool('spray', 'spray');
      else if (e.key === 'Enter' && tool === 'pen' && penPoints.length >= 2) {
        e.preventDefault();
        commitPenPath(false);
      } else if (e.key === 'Escape') {
        if (editingTextId) {
          setEditingTextId(null);
        } else if (openGroupId) {
          setOpenGroupId(null);
        } else if (penPoints.length >= 2) {
          commitPenPath(false);
        } else {
          setPenPoints([]);
          setDrawStart(null);
          setDrawCurr(null);
          setIsDrawingBrush(false);
          setLiveBrushPoints([]);
          liveBrushPointsRef.current = [];
          setTool('select');
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedShape) onDeleteShape(selectedShape.id);
        else if (selectedText) onDeleteText(selectedText.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const getNormPt = (e: React.PointerEvent | React.MouseEvent): ShapePoint | null => {
    const board = boardRef.current;
    if (!board) return null;
    const rect = board.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleBoardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = getNormPt(e);
    if (!pt) return;
    setOpenGroupId(null);

    if (tool === 'spray') {
      const burst = createSprayBurst(pt.x, pt.y, spraySettings, freshSeed(), spraySettings.density);
      // Append onto currently selected matching spray layer or start a fresh one
      if (
        selectedShape &&
        selectedShape.kind === 'spray' &&
        selectedShape.spraySymbolKind === spraySettings.symbolKind &&
        selectedShape.sprayCustomPathD === spraySettings.customPathD
      ) {
        const merged = [...(selectedShape.sprayParticles || []), ...burst];
        liveSprayParticlesRef.current = merged;
        setActiveSprayStrokeId(selectedShape.id);
        onUpdateShape(selectedShape.id, { sprayParticles: merged });
      } else {
        const id = `spr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        liveSprayParticlesRef.current = burst;
        setActiveSprayStrokeId(id);
        onAddShape({
          id,
          name: `Spray ${shapes.length + 1}`,
          kind: 'spray',
          points: [pt],
          closed: false,
          fill: spraySettings.baseColor,
          fillEnabled: true,
          stroke: 'none',
          strokeEnabled: false,
          strokeWidth: 0,
          opacity: 100,
          visible: true,
          seed: freshSeed(),
          spraySymbolKind: spraySettings.symbolKind,
          sprayCustomPathD: spraySettings.customPathD,
          sprayParticles: burst,
        });
        onSelectShape(id);
      }
      lastSprayPtRef.current = pt;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (tool === 'text') {
      const id = `txt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const fonts: TextFontFamily[] = ['Anton', 'Oswald', 'Plus Jakarta Sans'];
      const accentColor =
        settings.background === 'split'
          ? settings.bgColorSecondary
          : settings.bgColor.toUpperCase() === '#FFFFFF'
            ? '#1E2C47'
            : '#FFFFFF';
      const shadowCol = settings.background === 'split' ? settings.bgColor : '#1E2C47';
      const newLayer: TextLayer = {
        id,
        name: `Text ${textLayers.length + 1}`,
        text: 'YOUR\nTITLE',
        x: pt.x,
        y: pt.y,
        fontSize: 158,
        fontFamily: fonts[textLayers.length % fonts.length],
        color: accentColor,
        align: 'center',
        letterSpacing: 3,
        lineHeight: 0.96,
        rotation: Math.round((Math.random() - 0.5) * 10),
        shadowEnabled: true,
        shadowColor: shadowCol,
        shadowOffsetX: 11,
        shadowOffsetY: 11,
        opacity: 100,
        visible: true,
      };
      onAddText(newLayer);
      onSelectText(id);
      setEditingTextId(id);
      setTool('select');
      return;
    }

    if (tool === 'brush') {
      const startPts = [pt];
      liveBrushPointsRef.current = startPts;
      setLiveBrushPoints(startPts);
      setIsDrawingBrush(true);
      onSelectShape(null);
      onSelectText(null);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (tool === 'pen') {
      if (penPoints.length >= 3) {
        const first = penPoints[0];
        if (Math.hypot(pt.x - first.x, pt.y - first.y) < 0.03) {
          commitPenPath(true);
          return;
        }
      }
      setPenPoints((prev) => [...prev, pt]);
      return;
    }

    if (isDrawableShape(tool)) {
      setDrawSeed(freshSeed());
      setDrawStart(pt);
      setDrawCurr(pt);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    setEditingTextId(null);
    onSelectShape(null);
    onSelectText(null);
  };

  const handleBoardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = getNormPt(e);
    if (pt) setCursorPt(pt);

    if (isDrawingBrush && pt) {
      const pts = liveBrushPointsRef.current;
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 0.004) {
        const nextPts = [...pts, pt];
        liveBrushPointsRef.current = nextPts;
        setLiveBrushPoints(nextPts);
      }
      return;
    }

    if (activeSprayStrokeId && lastSprayPtRef.current && pt) {
      const dist = Math.hypot(pt.x - lastSprayPtRef.current.x, pt.y - lastSprayPtRef.current.y);
      if (dist >= 0.025) {
        const burst = createSprayBurst(pt.x, pt.y, spraySettings, freshSeed(), spraySettings.density);
        const merged = [...liveSprayParticlesRef.current, ...burst];
        // Cap per layer to 350 particles so vector SVG remains fast and Illustrator-friendly
        const capped = merged.length > 350 ? merged.slice(merged.length - 350) : merged;
        liveSprayParticlesRef.current = capped;
        lastSprayPtRef.current = pt;
        onUpdateShape(activeSprayStrokeId, { sprayParticles: capped });
      }
      return;
    }

    if (draggingVertex && pt) {
      const target = shapes.find((s) => s.id === draggingVertex.shapeId);
      if (target) {
        const nextPts = target.points.map((op, i) => (i === draggingVertex.index ? pt : op));
        onUpdateShape(target.id, { points: nextPts, bounds: getPointsBounds(nextPts) });
      }
      return;
    }

    if (draggingShapeId && shapeDragStartRef.current && pt) {
      const dx = pt.x - shapeDragStartRef.current.pt.x;
      const dy = pt.y - shapeDragStartRef.current.pt.y;
      const origBounds = shapeDragStartRef.current.origBounds;
      onUpdateShape(draggingShapeId, {
        points: translateShapePoints(shapeDragStartRef.current.origPoints, dx, dy),
        ...(shapeDragStartRef.current.origParticles
          ? { sprayParticles: translateSprayParticles(shapeDragStartRef.current.origParticles, dx, dy) }
          : {}),
        ...(origBounds
          ? {
              bounds: {
                minX: origBounds.minX + dx,
                maxX: origBounds.maxX + dx,
                minY: origBounds.minY + dy,
                maxY: origBounds.maxY + dy,
              },
            }
          : {}),
      });
      return;
    }

    if (draggingTextId && pt) {
      const nx = Math.max(0.04, Math.min(0.96, pt.x + textDragOffsetRef.current.dx));
      const ny = Math.max(0.04, Math.min(0.96, pt.y + textDragOffsetRef.current.dy));
      onUpdateText(draggingTextId, { x: nx, y: ny });
      return;
    }

    if (draggingStickerId && pt) {
      const nx = Math.max(0.05, Math.min(0.95, pt.x + dragOffsetRef.current.dx));
      const ny = Math.max(0.05, Math.min(0.95, pt.y + dragOffsetRef.current.dy));
      onMovePlacement(draggingStickerId, nx, ny);
      return;
    }

    if (drawStart && pt) {
      setDrawCurr(pt);
    }
  };

  const handleBoardPointerUp = () => {
    if (isDrawingBrush) {
      const pts = liveBrushPointsRef.current;
      setIsDrawingBrush(false);
      liveBrushPointsRef.current = [];
      setLiveBrushPoints([]);
      if (pts.length >= 2) {
        const id = `brk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const uniqueSeed = freshSeed();
        onAddShape({
          id,
          name: `Brush ${shapes.length + 1}`,
          kind: 'brush',
          brushStyle,
          points: pts,
          bounds: getPointsBounds(pts),
          closed: false,
          fill: brushColor,
          fillEnabled: brushStyle !== 'smooth',
          stroke: brushColor,
          strokeEnabled: brushStyle === 'smooth',
          strokeWidth: brushWidth,
          opacity: brushOpacity,
          visible: true,
          seed: uniqueSeed,
        });
      }
      return;
    }
    if (activeSprayStrokeId) {
      setActiveSprayStrokeId(null);
      lastSprayPtRef.current = null;
      return;
    }
    if (draggingVertex) {
      setDraggingVertex(null);
      return;
    }
    if (draggingShapeId) {
      setDraggingShapeId(null);
      shapeDragStartRef.current = null;
      return;
    }
    if (draggingTextId) {
      setDraggingTextId(null);
      return;
    }
    if (draggingStickerId) {
      setDraggingStickerId(null);
      return;
    }
    if (drawStart && drawCurr && isDrawableShape(tool)) {
      const dist = Math.hypot(drawCurr.x - drawStart.x, drawCurr.y - drawStart.y);
      let p0 = drawStart;
      let p1 = drawCurr;
      if (
        dist <= 0.025 &&
        (tool === 'speech-bubble' ||
          tool === 'banner' ||
          tool === 'paint-arc' ||
          tool === 'dry-brush' ||
          tool === 'star' ||
          tool === 'polygon')
      ) {
        if (tool === 'dry-brush') {
          p0 = { x: Math.max(0.05, drawStart.x - 0.13), y: drawStart.y + 0.05 };
          p1 = { x: Math.min(0.95, drawStart.x + 0.13), y: drawStart.y - 0.05 };
        } else {
          const rx = tool === 'banner' ? 0.22 : tool === 'speech-bubble' ? 0.16 : 0.09;
          const ry = tool === 'banner' ? 0.15 : tool === 'speech-bubble' ? 0.2 : 0.14;
          p0 = { x: Math.max(0.04, drawStart.x - rx), y: Math.max(0.04, drawStart.y - ry) };
          p1 = { x: Math.min(0.96, drawStart.x + rx), y: Math.min(0.96, drawStart.y + ry) };
        }
      }
      if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > 0.02) {
        const id = `shp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const uniqueSeed = freshSeed();
        const labels: Record<typeof tool, string> = {
          'speech-bubble': 'Bubble',
          banner: 'Banner',
          'dry-brush': 'Dry Swipe',
          'paint-arc': 'Paint Arc',
          rect: 'Rectangle',
          ellipse: 'Ellipse',
          star: 'Star',
          polygon: 'Polygon',
          line: 'Line',
        };
        const isEditorialCard = tool === 'speech-bubble' || tool === 'banner';
        const isBrush = tool === 'dry-brush' || tool === 'paint-arc';
        const defaultFill =
          tool === 'speech-bubble' || tool === 'banner' || isBrush
            ? '#F6F4EF'
            : tool === 'star'
              ? '#F5C438'
              : tool === 'polygon'
                ? '#C96850'
                : tool === 'ellipse'
                  ? '#C96850'
                  : '#E8DEC8';

        const pts = buildPrimitivePoints(tool, p0, p1, uniqueSeed);
        const bounds = {
          minX: Math.min(p0.x, p1.x),
          maxX: Math.max(p0.x, p1.x),
          minY: Math.min(p0.y, p1.y),
          maxY: Math.max(p0.y, p1.y),
        };

        onAddShape({
          id,
          name: `${labels[tool]} ${shapes.length + 1}`,
          kind: tool,
          points: pts,
          bounds,
          closed: tool !== 'line',
          fill: defaultFill,
          fillEnabled: tool !== 'line',
          stroke: '#1C1B19',
          strokeEnabled: tool === 'line',
          strokeWidth:
            tool === 'dry-brush' ? 16 : tool === 'paint-arc' ? 11 : tool === 'line' ? 10 : 6,
          opacity: 100,
          visible: true,
          shadowEnabled: isEditorialCard,
          shadowColor: settings.background === 'split' ? settings.bgColorSecondary : '#1E2C47',
          shadowOffsetX: 12 + (uniqueSeed % 10),
          shadowOffsetY: 14 + ((uniqueSeed >> 3) % 10),
          halftoneOverlay: isEditorialCard,
          halftoneScale: 13 + (uniqueSeed % 9),
          halftoneOpacity: 12 + (uniqueSeed % 10),
          tailSide: uniqueSeed % 2 === 0 ? 'left' : 'right',
          seed: uniqueSeed,
        });
        onSelectShape(id);
      }
      setDrawStart(null);
      setDrawCurr(null);
      setTool('select');
    }
  };

  const handleStickerPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    p: SheetPlacement
  ) => {
    if (tool !== 'select') return;
    e.stopPropagation();
    const pt = getNormPt(e);
    if (!pt) return;
    dragOffsetRef.current = { dx: p.x - pt.x, dy: p.y - pt.y };
    setDraggingStickerId(p.itemId);
    onSelectShape(null);
    onSelectText(null);
    onSelectItem(p.itemId);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleShapePointerDown = (
    e: React.PointerEvent<SVGElement>,
    shape: SheetShape
  ) => {
    if (tool !== 'select' && tool !== 'direct') return;
    e.stopPropagation();
    onSelectText(null);
    onSelectShape(shape.id);
    if (tool === 'select') {
      const pt = getNormPt(e);
      if (!pt) return;
      setDraggingShapeId(shape.id);
      shapeDragStartRef.current = {
        pt,
        origPoints: shape.points,
        origParticles: shape.sprayParticles,
        origBounds: shape.bounds,
      };
    }
  };

  const handleTextPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    layer: TextLayer
  ) => {
    if (tool !== 'select' || editingTextId === layer.id) return;
    e.stopPropagation();
    const pt = getNormPt(e);
    if (!pt) return;
    textDragOffsetRef.current = { dx: layer.x - pt.x, dy: layer.y - pt.y };
    setDraggingTextId(layer.id);
    onSelectShape(null);
    onSelectText(layer.id);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const itemMap = new Map(items.map((it) => [it.id, it]));
  const shapeMap = new Map(shapes.map((sh) => [sh.id, sh]));
  const textMap = new Map(textLayers.map((tx) => [tx.id, tx]));
  const orderedIds =
    layerOrder.length > 0
      ? layerOrder.filter((id) => itemMap.has(id) || shapeMap.has(id) || textMap.has(id))
      : [
          ...shapes.map((s) => s.id),
          ...items.map((i) => i.id),
          ...textLayers.map((t) => t.id),
        ];

  const boardStyle: React.CSSProperties = {
    aspectRatio: `${aspectRatio}`,
    height: aspectRatio >= 1 ? 'auto' : 'min(72vh, 660px)',
    width: aspectRatio >= 1 ? 'min(88%, 840px)' : 'auto',
    maxWidth: '94%',
    maxHeight: '76vh',
    backgroundColor:
      settings.background === 'color' || settings.background === 'split'
        ? settings.bgColor
        : undefined,
  };

  const previewScaleFactor = boardPxH / 1440;
  const minArtDim = Math.min(settings.width, settings.height);

  let draftShapePath = '';
  if (drawStart && drawCurr && isDrawableShape(tool)) {
    draftShapePath = buildShapeSvgPath(
      {
        id: 'draft',
        name: 'draft',
        kind: tool,
        points: buildPrimitivePoints(tool, drawStart, drawCurr, drawSeed),
        closed: tool !== 'line',
        fill: '#E8DEC8',
        fillEnabled: tool !== 'line',
        stroke: '#E8DEC8',
        strokeEnabled: true,
        strokeWidth: tool === 'dry-brush' ? 16 : tool === 'paint-arc' ? 11 : 4,
        opacity: 80,
        visible: true,
        seed: drawSeed,
      },
      settings.width,
      settings.height
    );
  }

  let liveBrushPath = '';
  if (isDrawingBrush && liveBrushPoints.length >= 2) {
    liveBrushPath = buildShapeSvgPath(
      {
        id: 'draft-brush',
        name: 'draft-brush',
        kind: 'brush',
        brushStyle,
        points: liveBrushPoints,
        closed: false,
        fill: brushColor,
        fillEnabled: brushStyle !== 'smooth',
        stroke: brushColor,
        strokeEnabled: brushStyle === 'smooth',
        strokeWidth: brushWidth,
        opacity: brushOpacity,
        visible: true,
        seed: 707,
      },
      settings.width,
      settings.height
    );
  }

  const cursorClass =
    tool === 'select' || tool === 'direct' ? 'cursor-default' : 'cursor-crosshair';

  const patternStepArt = Math.max(
    16,
    Math.round((settings.patternScale / 1000) * Math.max(settings.width, settings.height))
  );
  const pRot = settings.patternRotation ?? 0;
  const pTrans = Math.abs(pRot) > 0.2 ? `rotate(${pRot})` : undefined;

  return (
    <main className="flex-1 min-w-0 relative overflow-hidden rounded-2xl border border-pm-line/[0.06] canvas-dot-grid select-none">
      {/* Top-Center Floating Artboard Capsule */}
      <div className="floating-capsule absolute top-3 left-1/2 -translate-x-1/2 z-40 rounded-2xl px-2.5 py-1.5 flex items-center gap-2 max-w-[96%] overflow-x-auto studio-scroll">
        <select
          aria-label="Canvas size preset"
          value={settings.preset}
          onChange={(e) => {
            const nextPreset = e.target.value as SheetSettings['preset'];
            const matched = ARTBOARD_PRESETS.find((ap) => ap.id === nextPreset);
            if (matched) {
              onSettingsChange({
                preset: matched.id,
                width: matched.width,
                height: matched.height,
              });
            } else {
              onSettingsChange({ preset: 'custom' });
            }
          }}
          className="input-well px-2.5 py-1 rounded-xl text-[11px] font-semibold text-pm-text cursor-pointer outline-none shrink-0"
        >
          {ARTBOARD_PRESETS.map((ap) => (
            <option key={ap.id} value={ap.id} className="bg-pm-surface text-pm-text">
              {ap.label} ({ap.width}×{ap.height})
            </option>
          ))}
          <option value="custom" className="bg-pm-surface text-pm-text">
            Custom Size
          </option>
        </select>

        <div className="flex items-center gap-1 text-[11px] font-mono tabular-nums text-pm-muted shrink-0">
          <input
            type="number"
            min={512}
            max={8192}
            value={settings.width}
            onChange={(e) =>
              onSettingsChange({
                preset: 'custom',
                width: Math.max(512, Math.min(8192, Number(e.target.value) || 2048)),
              })
            }
            aria-label="Width"
            className="input-well w-[52px] px-1 py-1 rounded-lg text-pm-text text-center text-[10.5px]"
          />
          <span className="text-pm-dim">×</span>
          <input
            type="number"
            min={512}
            max={8192}
            value={settings.height}
            onChange={(e) =>
              onSettingsChange({
                preset: 'custom',
                height: Math.max(512, Math.min(8192, Number(e.target.value) || 2048)),
              })
            }
            aria-label="Height"
            className="input-well w-[52px] px-1 py-1 rounded-lg text-pm-text text-center text-[10.5px]"
          />
        </div>

        <button
          type="button"
          title="Toggle grid"
          onClick={() => onSettingsChange({ showGrid: !settings.showGrid })}
          className={`p-1.5 rounded-lg border cursor-pointer transition-colors shrink-0 ${
            settings.showGrid
              ? 'bg-pm-accent text-pm-accent-ink border-pm-accent'
              : 'bg-pm-surface/70 text-pm-muted border-pm-line/[0.08] hover:text-pm-text'
          }`}
        >
          <Grid3x3 className="w-3.5 h-3.5" strokeWidth={1.7} />
        </button>

        <span className="h-4 w-px bg-pm-line/[0.08] shrink-0" />

        {/* Right: Anti-Duplicate Shuffle All & Arrange Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            title="Generate fresh unique variation for background, shapes, sprays & layout"
            onClick={onShuffleAll}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-pm-accent text-pm-accent-ink text-[11px] font-semibold hover:bg-pm-accent-hover shadow-[0_4px_14px_color-mix(in_srgb,_var(--pm-accent)_32%,_transparent)] cursor-pointer whitespace-nowrap transition-colors"
          >
            <Shuffle className="w-3.5 h-3.5" strokeWidth={2} />
            Shuffle All
          </button>

          <button
            type="button"
            disabled={visibleItems.length === 0}
            onClick={onRandomizeLayout}
            title="Randomize sticker positions"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl border border-pm-line/[0.08] bg-pm-surface/70 text-[11px] font-medium text-pm-text hover:bg-pm-elevated disabled:opacity-35 cursor-pointer whitespace-nowrap"
          >
            Scatter
          </button>

          <button
            type="button"
            disabled={visibleItems.length === 0}
            onClick={onAutoLayout}
            title="Auto Grid"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl border border-pm-line/[0.08] bg-pm-surface/70 text-[11px] font-medium text-pm-text hover:bg-pm-elevated disabled:opacity-35 cursor-pointer whitespace-nowrap"
          >
            <LayoutGrid className="w-3.5 h-3.5" strokeWidth={1.7} />
            Grid
          </button>
        </div>
      </div>

      {/* Floating Slim Grouped Tool Rail with Flyouts (References 1 & 3) */}
      <div className="floating-capsule absolute left-3 top-1/2 -translate-y-1/2 z-40 rounded-2xl p-1.5 flex flex-col items-center gap-1.5">
        {TOOL_GROUPS.map((group) => {
          const rememberedId = groupActiveTool[group.id] || group.tools[0].id;
          const currentTool = group.tools.find((t) => t.id === rememberedId) || group.tools[0];
          const isGroupActive = group.tools.some((t) => t.id === tool);
          const hasMultiple = group.tools.length > 1;
          const isFlyoutOpen = openGroupId === group.id;

          return (
            <div
              key={group.id}
              className="relative"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                title={
                  hasMultiple
                    ? `${currentTool.label} (${currentTool.key}) — click again for more ${group.label}`
                    : `${currentTool.label} (${currentTool.key})`
                }
                onClick={() => {
                  if (hasMultiple && isGroupActive) {
                    setOpenGroupId(isFlyoutOpen ? null : group.id);
                  } else {
                    selectTool(currentTool.id, group.id);
                  }
                }}
                onContextMenu={(e) => {
                  if (hasMultiple) {
                    e.preventDefault();
                    setOpenGroupId(isFlyoutOpen ? null : group.id);
                  }
                }}
                className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                  isGroupActive
                    ? 'bg-pm-accent text-pm-accent-ink shadow-[0_6px_16px_color-mix(in_srgb,_var(--pm-accent)_34%,_transparent)]'
                    : 'text-pm-muted hover:text-pm-text hover:bg-pm-line/[0.06]'
                }`}
              >
                {currentTool.icon}
                {hasMultiple && (
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenGroupId(isFlyoutOpen ? null : group.id);
                    }}
                    className={`absolute bottom-[4px] right-[4px] w-0 h-0 border-l-[4px] border-l-transparent border-b-[4px] ${
                      isGroupActive ? 'border-b-pm-accent-ink/80' : 'border-b-pm-dim'
                    }`}
                  />
                )}
              </button>

              {/* Floating Flyout sub-tool popover */}
              {hasMultiple && isFlyoutOpen && (
                <div className="floating-panel absolute left-12 top-0 min-w-[172px] p-1.5 rounded-xl z-50 space-y-0.5">
                  <div className="px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-wider text-pm-dim">
                    {group.label}
                  </div>
                  {group.tools.map((sub) => {
                    const subActive = tool === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => selectTool(sub.id, group.id)}
                        className={`w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-lg text-[11.5px] cursor-pointer transition-colors ${
                          subActive
                            ? 'bg-pm-accent text-pm-accent-ink font-semibold'
                            : 'text-pm-text hover:bg-pm-line/[0.06]'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          {sub.icon}
                          <span>{sub.label}</span>
                        </span>
                        <span
                          className={`text-[10px] font-mono ${
                            subActive ? 'text-pm-accent-ink/75' : 'text-pm-dim'
                          }`}
                        >
                          {sub.key}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Full-Bleed Artboard Viewport */}
      <div
        className="w-full h-full overflow-auto studio-scroll pt-16 pb-16 pl-16 pr-6 flex items-center justify-center relative"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files?.length) onFilesSelected(e.dataTransfer.files);
        }}
      >
          <div
            ref={boardRef}
            onPointerDown={handleBoardPointerDown}
            onPointerMove={handleBoardPointerMove}
            onPointerUp={handleBoardPointerUp}
            onDoubleClick={() => {
              if (tool === 'pen' && penPoints.length >= 2) commitPenPath(false);
            }}
            className={`relative shadow-2xl border border-pm-border-strong overflow-hidden shrink-0 ${cursorClass} ${
              settings.background === 'transparent' ? 'canvas-checkerboard' : ''
            }`}
            style={boardStyle}
          >
            {/* Background SVG Layer: 6 Split Geometries + 7 Rotatable/Jitterable Patterns + Speckles */}
            {(settings.background === 'split' ||
              settings.patternOverlay !== 'none' ||
              settings.speckleEnabled) && (
              <svg
                viewBox={`0 0 ${settings.width} ${settings.height}`}
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
                style={{ zIndex: 0 }}
              >
                <defs>
                  {settings.patternOverlay === 'polka' && (settings.patternJitter ?? 0) <= 5 && (
                    <pattern
                      id="live-polka"
                      width={patternStepArt}
                      height={patternStepArt * 2}
                      patternUnits="userSpaceOnUse"
                      patternTransform={pTrans}
                    >
                      <circle
                        cx={patternStepArt * 0.5}
                        cy={patternStepArt * 0.5}
                        r={Math.max(2, patternStepArt * 0.14)}
                        fill={settings.patternColor || '#FFFFFF'}
                        fillOpacity={settings.patternOpacity / 100}
                      />
                      <circle
                        cx={0}
                        cy={patternStepArt * 1.5}
                        r={Math.max(2, patternStepArt * 0.14)}
                        fill={settings.patternColor || '#FFFFFF'}
                        fillOpacity={settings.patternOpacity / 100}
                      />
                      <circle
                        cx={patternStepArt}
                        cy={patternStepArt * 1.5}
                        r={Math.max(2, patternStepArt * 0.14)}
                        fill={settings.patternColor || '#FFFFFF'}
                        fillOpacity={settings.patternOpacity / 100}
                      />
                    </pattern>
                  )}
                  {settings.patternOverlay === 'grid-dots' && (settings.patternJitter ?? 0) <= 5 && (
                    <pattern
                      id="live-grid-dots"
                      width={patternStepArt}
                      height={patternStepArt}
                      patternUnits="userSpaceOnUse"
                      patternTransform={pTrans}
                    >
                      <circle
                        cx={patternStepArt * 0.5}
                        cy={patternStepArt * 0.5}
                        r={Math.max(1.5, patternStepArt * 0.08)}
                        fill={settings.patternColor || '#FFFFFF'}
                        fillOpacity={settings.patternOpacity / 100}
                      />
                    </pattern>
                  )}
                  {(settings.patternOverlay === 'grid-lines' ||
                    settings.patternOverlay === 'crosshatch') && (
                    <pattern
                      id="live-grid-lines"
                      width={patternStepArt}
                      height={patternStepArt}
                      patternUnits="userSpaceOnUse"
                      patternTransform={`rotate(${
                        settings.patternOverlay === 'crosshatch' ? pRot + 45 : pRot
                      })`}
                    >
                      <path
                        d={`M ${patternStepArt} 0 L 0 0 0 ${patternStepArt}`}
                        fill="none"
                        stroke={settings.patternColor || '#F5EFE0'}
                        strokeOpacity={settings.patternOpacity / 100}
                        strokeWidth={Math.max(1, Math.min(settings.width, settings.height) / 900)}
                      />
                    </pattern>
                  )}
                  {settings.patternOverlay === 'stripes' && (
                    <pattern
                      id="live-stripes"
                      width={patternStepArt}
                      height={patternStepArt}
                      patternUnits="userSpaceOnUse"
                      patternTransform={pTrans}
                    >
                      <rect
                        width={patternStepArt * 0.36}
                        height={patternStepArt}
                        fill={settings.patternColor || '#FFFFFF'}
                        fillOpacity={settings.patternOpacity / 100}
                      />
                    </pattern>
                  )}
                </defs>

                {settings.background === 'split' &&
                  splitLayers.map((sl, i) => (
                    <polygon key={i} points={polygonPtsToSvg(sl.points)} fill={sl.fill} />
                  ))}

                {settings.patternOverlay === 'polka' &&
                  ((settings.patternJitter ?? 0) <= 5 ? (
                    <rect width={settings.width} height={settings.height} fill="url(#live-polka)" />
                  ) : (
                    jitteredDots.map((d, i) => (
                      <circle
                        key={i}
                        cx={d.x}
                        cy={d.y}
                        r={d.r}
                        fill={settings.patternColor || '#FFFFFF'}
                        fillOpacity={settings.patternOpacity / 100}
                      />
                    ))
                  ))}
                {settings.patternOverlay === 'grid-dots' &&
                  ((settings.patternJitter ?? 0) <= 5 ? (
                    <rect
                      width={settings.width}
                      height={settings.height}
                      fill="url(#live-grid-dots)"
                    />
                  ) : (
                    jitteredDots.map((d, i) => (
                      <circle
                        key={i}
                        cx={d.x}
                        cy={d.y}
                        r={d.r}
                        fill={settings.patternColor || '#FFFFFF'}
                        fillOpacity={settings.patternOpacity / 100}
                      />
                    ))
                  ))}
                {(settings.patternOverlay === 'grid-lines' ||
                  settings.patternOverlay === 'crosshatch') && (
                  <rect
                    width={settings.width}
                    height={settings.height}
                    fill="url(#live-grid-lines)"
                  />
                )}
                {settings.patternOverlay === 'stripes' && (
                  <rect width={settings.width} height={settings.height} fill="url(#live-stripes)" />
                )}
                {settings.patternOverlay === 'confetti' &&
                  confettiItems.map((it, i) => {
                    const tr = `translate(${it.x}, ${it.y}) rotate(${it.rot + pRot})`;
                    const op = settings.patternOpacity / 100;
                    const pColor = settings.patternColor || '#FFFFFF';
                    if (it.kind === 'dot') {
                      return <circle key={i} r={it.r} transform={tr} fill={pColor} fillOpacity={op} />;
                    }
                    if (it.kind === 'diamond') {
                      return (
                        <polygon
                          key={i}
                          points={`0,${-it.r * 1.2} ${it.r * 0.85},0 0,${it.r * 1.2} ${-it.r * 0.85},0`}
                          transform={tr}
                          fill={pColor}
                          fillOpacity={op}
                        />
                      );
                    }
                    if (it.kind === 'rect') {
                      return (
                        <rect
                          key={i}
                          x={-it.r * 1.3}
                          y={-it.r * 0.45}
                          width={it.r * 2.6}
                          height={it.r * 0.9}
                          transform={tr}
                          fill={pColor}
                          fillOpacity={op}
                        />
                      );
                    }
                    return (
                      <line
                        key={i}
                        x1={-it.r * 1.4}
                        y1={0}
                        x2={it.r * 1.4}
                        y2={0}
                        transform={tr}
                        stroke={pColor}
                        strokeOpacity={op}
                        strokeWidth={Math.max(2, patternStepArt * 0.08)}
                        strokeLinecap="round"
                      />
                    );
                  })}

                {settings.speckleEnabled &&
                  speckles.map((d, i) => (
                    <circle
                      key={i}
                      cx={d.x}
                      cy={d.y}
                      r={d.r}
                      fill="#FFFFFF"
                      fillOpacity={d.a * (settings.speckleOpacity / 100)}
                    />
                  ))}
              </svg>
            )}

            {/* Custom Background Image */}
            {settings.background === 'image' && settings.bgImageUrl && (
              <img
                src={settings.bgImageUrl}
                alt="Background"
                draggable={false}
                className={`absolute inset-0 w-full h-full pointer-events-none ${
                  settings.bgImageFit === 'contain' ? 'object-contain' : 'object-cover'
                }`}
                style={{ zIndex: 0 }}
              />
            )}

            {/* Paper texture overlay */}
            {settings.background !== 'transparent' && settings.paperTexture && (
              <div
                className="absolute inset-0 pointer-events-none opacity-25 mix-blend-overlay"
                style={{
                  zIndex: 0,
                  backgroundImage:
                    'radial-gradient(rgba(255,255,255,0.22) 1px, transparent 1px), radial-gradient(rgba(0,0,0,0.35) 1px, transparent 1px)',
                  backgroundSize: '9px 9px, 13px 13px',
                  backgroundPosition: '0 0, 4px 6px',
                }}
              />
            )}

            {settings.showGrid && (
              <div
                className="absolute inset-0 pointer-events-none opacity-20"
                style={{
                  zIndex: 0,
                  backgroundImage:
                    'linear-gradient(to right, rgba(245,239,224,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(245,239,224,0.6) 1px, transparent 1px)',
                  backgroundSize: '64px 64px',
                }}
              />
            )}

            {/* Unified Interleaved Layer Rendering (Shapes + Spray Layers + Stickers + Text) */}
            {orderedIds.map((id, idx) => {
              const shape = shapeMap.get(id);
              if (shape && shape.visible) {
                const isSelected = activeShapeId === shape.id;

                if (shape.kind === 'spray') {
                  const symD = buildSpraySymbolPath(
                    shape.spraySymbolKind || 'star',
                    shape.sprayCustomPathD
                  );
                  const particles = shape.sprayParticles || [];
                  return (
                    <svg
                      key={shape.id}
                      viewBox={`0 0 ${settings.width} ${settings.height}`}
                      preserveAspectRatio="none"
                      className="absolute inset-0 w-full h-full pointer-events-none"
                      style={{ zIndex: idx + 1 }}
                    >
                      <g
                        opacity={shape.opacity / 100}
                        className={
                          tool === 'select' || tool === 'direct'
                            ? 'pointer-events-auto cursor-move'
                            : 'pointer-events-none'
                        }
                        onPointerDown={(e) => handleShapePointerDown(e, shape)}
                      >
                        {particles.map((p, pi) => {
                          const sz = Math.max(4, p.size * minArtDim);
                          return (
                            <path
                              key={pi}
                              d={symD}
                              transform={`translate(${p.x * settings.width}, ${p.y * settings.height}) rotate(${p.rotation}) scale(${sz})`}
                              fill={p.color}
                              fillOpacity={p.opacity}
                              stroke={isSelected ? '#E8DEC8' : 'none'}
                              strokeWidth={isSelected ? 0.04 : 0}
                            />
                          );
                        })}
                      </g>
                    </svg>
                  );
                }

                const d = buildShapeSvgPath(shape, settings.width, settings.height);
                const isSmoothFreehand =
                  shape.kind === 'brush' && (shape.brushStyle || 'smooth') === 'smooth';
                const isBrush =
                  shape.kind === 'dry-brush' ||
                  shape.kind === 'paint-arc' ||
                  (shape.kind === 'brush' && !isSmoothFreehand);
                const scaledBrushStrokeW = Math.max(2, shape.strokeWidth * (minArtDim / 640));
                const htStep = Math.max(
                  8,
                  Math.round((shape.halftoneScale ?? 16) * (settings.height / 1440))
                );
                const htOp = (shape.halftoneOpacity ?? 14) / 100;
                const htId = `ht-${shape.id}`;
                const clipId = `clip-${shape.id}`;
                return (
                  <svg
                    key={shape.id}
                    viewBox={`0 0 ${settings.width} ${settings.height}`}
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    style={{ zIndex: idx + 1 }}
                  >
                    {shape.halftoneOverlay && shape.fillEnabled && !isBrush && !isSmoothFreehand && (
                      <defs>
                        <clipPath id={clipId}>
                          <path d={d} />
                        </clipPath>
                        <pattern id={htId} width={htStep} height={htStep} patternUnits="userSpaceOnUse">
                          <circle
                            cx={htStep * 0.5}
                            cy={htStep * 0.5}
                            r={htStep * 0.18}
                            fill={shape.shadowColor || '#1E2C47'}
                            fillOpacity={htOp}
                          />
                        </pattern>
                      </defs>
                    )}
                    {shape.shadowEnabled && !isBrush && !isSmoothFreehand && shape.kind !== 'line' && (
                      <path
                        d={d}
                        transform={`translate(${shape.shadowOffsetX ?? 16}, ${shape.shadowOffsetY ?? 18})`}
                        fill={shape.shadowColor || '#1E2C47'}
                        opacity={shape.opacity / 100}
                      />
                    )}
                    <path
                      d={d}
                      fill={
                        isSmoothFreehand
                          ? 'none'
                          : isBrush
                            ? shape.fill || '#FFFFFF'
                            : shape.fillEnabled && shape.kind !== 'line'
                              ? shape.fill
                              : 'none'
                      }
                      stroke={
                        isSmoothFreehand
                          ? shape.stroke || shape.fill || '#F6F4EF'
                          : isBrush
                            ? isSelected
                              ? 'var(--pm-accent)'
                              : 'none'
                            : shape.strokeEnabled
                              ? shape.stroke
                              : isSelected
                                ? '#E8DEC8'
                                : 'none'
                      }
                      strokeWidth={
                        isSmoothFreehand
                          ? scaledBrushStrokeW
                          : isBrush
                            ? isSelected
                              ? 5
                              : 0
                            : shape.strokeEnabled
                              ? shape.strokeWidth
                              : isSelected
                                ? Math.max(4, settings.width * 0.002)
                                : 0
                      }
                      strokeDasharray={
                        (isBrush || (!shape.strokeEnabled && !isSmoothFreehand)) && isSelected
                          ? '14 10'
                          : undefined
                      }
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      opacity={shape.opacity / 100}
                      className={
                        tool === 'select' || tool === 'direct'
                          ? 'pointer-events-auto cursor-move'
                          : 'pointer-events-none'
                      }
                      onPointerDown={(e) => handleShapePointerDown(e, shape)}
                    />
                    {isSmoothFreehand && isSelected && (
                      <path
                        d={d}
                        fill="none"
                        stroke="var(--pm-accent)"
                        strokeWidth={Math.max(4, settings.width * 0.002)}
                        strokeDasharray="14 10"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        className="pointer-events-none"
                      />
                    )}
                    {shape.halftoneOverlay && shape.fillEnabled && !isBrush && !isSmoothFreehand && (
                      <rect
                        width={settings.width}
                        height={settings.height}
                        fill={`url(#${htId})`}
                        clipPath={`url(#${clipId})`}
                      />
                    )}
                  </svg>
                );
              }

              const textLayer = textMap.get(id);
              if (textLayer && textLayer.visible) {
                const isSelected = activeTextId === textLayer.id;
                const isEditing = editingTextId === textLayer.id;
                const fontPx = Math.max(12, textLayer.fontSize * previewScaleFactor);
                const shX = textLayer.shadowOffsetX * previewScaleFactor;
                const shY = textLayer.shadowOffsetY * previewScaleFactor;
                return (
                  <div
                    key={textLayer.id}
                    onPointerDown={(e) => handleTextPointerDown(e, textLayer)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onSelectText(textLayer.id);
                      setEditingTextId(textLayer.id);
                    }}
                    className={`absolute whitespace-pre px-2 py-1 ${
                      tool === 'select' ? 'pointer-events-auto cursor-move' : 'pointer-events-none'
                    } ${isSelected ? 'ring-1 ring-pm-accent' : 'hover:ring-1 hover:ring-pm-accent/45'}`}
                    style={{
                      left: `${textLayer.x * 100}%`,
                      top: `${textLayer.y * 100}%`,
                      zIndex: idx + 1,
                      opacity: textLayer.opacity / 100,
                      transform: `translate(-50%, -50%) rotate(${textLayer.rotation}deg)`,
                      fontFamily: `"${textLayer.fontFamily}", sans-serif`,
                      fontWeight: textLayer.fontFamily === 'Anton' ? 400 : 700,
                      fontSize: `${fontPx}px`,
                      lineHeight: textLayer.lineHeight,
                      letterSpacing: `${textLayer.letterSpacing * previewScaleFactor}px`,
                      textAlign: textLayer.align,
                      color: textLayer.color,
                      textShadow: textLayer.shadowEnabled
                        ? `${shX}px ${shY}px 0px ${textLayer.shadowColor}`
                        : undefined,
                    }}
                  >
                    {isEditing ? (
                      <textarea
                        autoFocus
                        value={textLayer.text}
                        rows={Math.max(1, textLayer.text.split('\n').length)}
                        onChange={(e) => onUpdateText(textLayer.id, { text: e.target.value })}
                        onBlur={() => setEditingTextId(null)}
                        onPointerDown={(e) => e.stopPropagation()}
                        className="bg-transparent border-0 outline-none resize-none text-inherit font-inherit leading-inherit tracking-inherit text-center min-w-[120px]"
                        style={{ textShadow: 'inherit', textAlign: textLayer.align }}
                      />
                    ) : (
                      textLayer.text
                    )}
                  </div>
                );
              }

              const item = itemMap.get(id);
              if (!item || item.visible === false) return null;
              const p = placements.find((pl) => pl.itemId === item.id);
              if (!p) return null;
              const isSelected = !activeShapeId && !activeTextId && activeId === item.id;

              return (
                <div
                  key={item.id}
                  onPointerDown={(e) => handleStickerPointerDown(e, p)}
                  onDoubleClick={() => onOpenInStudio(item.id)}
                  className={`group absolute transition-shadow ${
                    tool === 'select' ? 'cursor-move pointer-events-auto' : 'pointer-events-none'
                  } ${
                    isSelected ? 'ring-1 ring-pm-accent' : 'hover:ring-1 hover:ring-pm-accent/50'
                  }`}
                  style={{
                    left: `${p.x * 100}%`,
                    top: `${p.y * 100}%`,
                    width: `${stickerPctW * p.scale}%`,
                    aspectRatio: '1 / 1',
                    zIndex: idx + 1,
                    transform: `translate(-50%, -50%) rotate(${p.rotation || 0}deg)`,
                  }}
                >
                  <img
                    src={thumbnails[item.id] || item.sourceUrl}
                    alt={item.name}
                    draggable={false}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain pointer-events-none"
                  />
                  {tool === 'select' && (
                    <button
                      type="button"
                      title="Remove"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteItem(item.id);
                      }}
                      className="absolute -top-2 -right-2 p-1 rounded-full bg-pm-panel border border-pm-border-strong text-pm-muted hover:text-pm-text opacity-0 group-hover:opacity-100 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" strokeWidth={1.8} />
                    </button>
                  )}
                </div>
              );
            })}

            {/* Spray brush cursor radius guide */}
            {tool === 'spray' && cursorPt && (
              <svg
                viewBox={`0 0 ${settings.width} ${settings.height}`}
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
                style={{ zIndex: orderedIds.length + 12 }}
              >
                <circle
                  cx={cursorPt.x * settings.width}
                  cy={cursorPt.y * settings.height}
                  r={(spraySettings.spread / 100) * minArtDim}
                  fill="rgba(232,222,200,0.06)"
                  stroke="#E8DEC8"
                  strokeWidth={Math.max(3, settings.width * 0.0018)}
                  strokeDasharray="14 10"
                />
              </svg>
            )}

            {/* Live Draft Shape / Freehand Brush / Pen Path Overlay */}
            {(draftShapePath || liveBrushPath || penPoints.length > 0) && (
              <svg
                viewBox={`0 0 ${settings.width} ${settings.height}`}
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
                style={{ zIndex: orderedIds.length + 10 }}
              >
                {liveBrushPath && (
                  <path
                    d={liveBrushPath}
                    fill={brushStyle === 'smooth' ? 'none' : brushColor}
                    stroke={brushStyle === 'smooth' ? brushColor : 'none'}
                    strokeWidth={
                      brushStyle === 'smooth'
                        ? Math.max(2, brushWidth * (minArtDim / 640))
                        : 0
                    }
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={brushOpacity / 100}
                  />
                )}
                {draftShapePath && (
                  <path
                    d={draftShapePath}
                    fill="rgba(232,222,200,0.22)"
                    stroke="#E8DEC8"
                    strokeWidth={Math.max(4, settings.width * 0.0025)}
                    strokeDasharray="16 10"
                  />
                )}
                {penPoints.length > 0 && (
                  <>
                    <path
                      d={
                        penPoints
                          .map(
                            (pt, i) =>
                              `${i === 0 ? 'M' : 'L'} ${(pt.x * settings.width).toFixed(1)} ${(pt.y * settings.height).toFixed(1)}`
                          )
                          .join(' ') +
                        (cursorPt
                          ? ` L ${(cursorPt.x * settings.width).toFixed(1)} ${(cursorPt.y * settings.height).toFixed(1)}`
                          : '')
                      }
                      fill="none"
                      stroke="#E8DEC8"
                      strokeWidth={Math.max(4, settings.width * 0.0025)}
                      strokeDasharray="14 8"
                    />
                    {penPoints.map((pt, i) => (
                      <circle
                        key={i}
                        cx={pt.x * settings.width}
                        cy={pt.y * settings.height}
                        r={Math.max(10, settings.width * 0.006)}
                        fill={i === 0 ? '#E8DEC8' : '#1C1B19'}
                        stroke="#E8DEC8"
                        strokeWidth={Math.max(3, settings.width * 0.0018)}
                      />
                    ))}
                  </>
                )}
              </svg>
            )}

            {/* Direct Select Anchor Node Handles */}
            {tool === 'direct' && selectedShape && selectedShape.kind !== 'spray' && (
              <svg
                viewBox={`0 0 ${settings.width} ${settings.height}`}
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
                style={{ zIndex: orderedIds.length + 20 }}
              >
                {selectedShape.points.map((pt, i) => (
                  <circle
                    key={i}
                    cx={pt.x * settings.width}
                    cy={pt.y * settings.height}
                    r={Math.max(12, settings.width * 0.007)}
                    fill="#E8DEC8"
                    stroke="#1C1B19"
                    strokeWidth={Math.max(4, settings.width * 0.002)}
                    className="pointer-events-auto cursor-pointer"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setDraggingVertex({ shapeId: selectedShape.id, index: i });
                    }}
                  />
                ))}
              </svg>
            )}
          </div>

          {/* Floating Pen Finish Chip */}
          {tool === 'pen' && penPoints.length >= 2 && (
            <div className="floating-capsule absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-2xl text-[11px]">
              <button
                type="button"
                onClick={() => commitPenPath(true)}
                className="px-2.5 py-1 rounded-xl bg-pm-accent text-pm-accent-ink font-semibold cursor-pointer"
              >
                Close Shape
              </button>
              <button
                type="button"
                onClick={() => commitPenPath(false)}
                className="px-2.5 py-1 rounded-xl border border-pm-line/[0.1] text-pm-text hover:bg-pm-line/[0.06] cursor-pointer"
              >
                Finish Line
              </button>
            </div>
          )}

          {/* Contextual Bar: Active Freehand Brush Tool */}
          {tool === 'brush' && (
            <div className="floating-capsule absolute bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[96%] flex flex-wrap items-center justify-center gap-2.5 px-3 py-1.5 rounded-2xl text-[11px]">
              <span className="text-[10.5px] font-semibold text-pm-text flex items-center gap-1.5 pr-1 border-r border-pm-line/[0.08]">
                <Paintbrush className="w-3.5 h-3.5 text-pm-accent" strokeWidth={1.8} />
                Brush
              </span>

              <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-pm-well border border-pm-border">
                {(
                  [
                    { id: 'smooth', label: 'Smooth' },
                    { id: 'tapered', label: 'Tapered' },
                    { id: 'bristle', label: 'Bristle' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setBrushStyle(st.id)}
                    className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium cursor-pointer transition-colors ${
                      brushStyle === st.id
                        ? 'bg-pm-accent text-pm-accent-ink'
                        : 'text-pm-muted hover:text-pm-text'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <input
                type="color"
                title="Brush color"
                className="studio-color w-5 h-5"
                value={brushColor}
                onChange={(e) => setBrushColor(e.target.value)}
              />

              <div className="flex items-center gap-1.5">
                <span className="text-pm-muted">Size</span>
                <input
                  type="range"
                  className="studio-slider w-16"
                  min={4}
                  max={64}
                  value={brushWidth}
                  onChange={(e) => setBrushWidth(Number(e.target.value))}
                />
                <span className="font-mono tabular-nums text-[10px] text-pm-text w-6">
                  {brushWidth}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-pm-muted">Alpha</span>
                <input
                  type="range"
                  className="studio-slider w-14"
                  min={15}
                  max={100}
                  value={brushOpacity}
                  onChange={(e) => setBrushOpacity(Number(e.target.value))}
                />
                <span className="font-mono tabular-nums text-[10px] text-pm-text w-7">
                  {brushOpacity}%
                </span>
              </div>

              <button
                type="button"
                onClick={() => selectTool('select', 'move')}
                className="px-2.5 py-1 rounded-lg bg-pm-surface border border-pm-border text-pm-text hover:text-pm-accent text-[10.5px] font-medium cursor-pointer"
              >
                Done
              </button>
            </div>
          )}

          {/* Contextual Bar: Active Symbol Sprayer Tool */}
          {tool === 'spray' && (
            <div className="floating-capsule absolute bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[96%] flex flex-wrap items-center justify-center gap-2.5 px-3 py-1.5 rounded-2xl text-[11px]">
              <div className="flex items-center gap-0.5 p-0.5 rounded bg-pm-well border border-pm-border">
                {SPRAY_SYMBOLS.map((sym) => (
                  <button
                    key={sym.id}
                    type="button"
                    title={sym.label}
                    onClick={() =>
                      setSpraySettings((prev) => ({
                        ...prev,
                        symbolKind: sym.id,
                        sourceShapeId: null,
                        customPathD: null,
                      }))
                    }
                    className={`p-1 rounded-sm cursor-pointer ${
                      spraySettings.symbolKind === sym.id
                        ? 'bg-pm-accent text-pm-accent-ink'
                        : 'text-pm-muted hover:text-pm-text'
                    }`}
                  >
                    {sym.icon}
                  </button>
                ))}
                {spraySettings.customPathD && (
                  <button
                    type="button"
                    title="Custom sampled shape"
                    onClick={() => setSpraySettings((prev) => ({ ...prev, symbolKind: 'custom' }))}
                    className={`px-1.5 py-0.5 rounded-sm text-[10px] font-medium cursor-pointer ${
                      spraySettings.symbolKind === 'custom'
                        ? 'bg-pm-accent text-pm-accent-ink'
                        : 'text-pm-muted hover:text-pm-text'
                    }`}
                  >
                    Custom
                  </button>
                )}
              </div>

              <input
                type="color"
                title="Spray color"
                className="studio-color w-5 h-5"
                value={spraySettings.baseColor}
                onChange={(e) =>
                  setSpraySettings((prev) => ({ ...prev, baseColor: e.target.value }))
                }
              />

              <div className="flex items-center gap-1">
                <span className="text-pm-muted">Spread</span>
                <input
                  type="range"
                  className="studio-slider w-12"
                  min={2}
                  max={22}
                  value={spraySettings.spread}
                  onChange={(e) =>
                    setSpraySettings((prev) => ({ ...prev, spread: Number(e.target.value) }))
                  }
                />
              </div>

              <div className="flex items-center gap-1">
                <span className="text-pm-muted">Size</span>
                <input
                  type="range"
                  className="studio-slider w-12"
                  min={1}
                  max={14}
                  step={0.5}
                  value={spraySettings.sizeMax}
                  onChange={(e) => {
                    const maxV = Number(e.target.value);
                    setSpraySettings((prev) => ({
                      ...prev,
                      sizeMax: maxV,
                      sizeMin: Math.max(0.6, Number((maxV * 0.28).toFixed(1))),
                    }));
                  }}
                />
              </div>

              <div className="flex items-center gap-1">
                <span className="text-pm-muted">Alpha</span>
                <input
                  type="range"
                  className="studio-slider w-12"
                  min={10}
                  max={90}
                  value={spraySettings.opacityMin}
                  onChange={(e) =>
                    setSpraySettings((prev) => ({ ...prev, opacityMin: Number(e.target.value) }))
                  }
                />
              </div>

              <div className="flex items-center gap-1">
                <span className="text-pm-muted">Hue</span>
                <input
                  type="range"
                  className="studio-slider w-10"
                  min={0}
                  max={50}
                  value={spraySettings.colorVariance}
                  onChange={(e) =>
                    setSpraySettings((prev) => ({ ...prev, colorVariance: Number(e.target.value) }))
                  }
                />
              </div>

              <div className="flex items-center gap-1">
                <span className="text-pm-muted">Count</span>
                <input
                  type="range"
                  className="studio-slider w-10"
                  min={1}
                  max={8}
                  value={spraySettings.density}
                  onChange={(e) =>
                    setSpraySettings((prev) => ({ ...prev, density: Number(e.target.value) }))
                  }
                />
              </div>

              <button
                type="button"
                onClick={() => selectTool('select', 'move')}
                className="px-2 py-0.5 rounded bg-pm-surface border border-pm-border text-pm-text hover:text-pm-accent text-[10px] font-medium cursor-pointer"
              >
                Done
              </button>
            </div>
          )}

          {/* Contextual Bar: Selected Sticker */}
          {selectedPlacement && !selectedShape && !selectedText && tool === 'select' && (
            <div className="floating-capsule absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-1.5 rounded-2xl text-[11px]">
              <div className="flex items-center gap-1.5">
                <span className="text-pm-muted">Size</span>
                <input
                  type="range"
                  className="studio-slider w-20"
                  min={0.35}
                  max={2.2}
                  step={0.05}
                  value={selectedPlacement.scale}
                  onChange={(e) => resizeSticker(selectedPlacement, parseFloat(e.target.value))}
                />
                <span className="font-mono tabular-nums text-pm-text w-9">
                  {Math.round(selectedPlacement.scale * 100)}%
                </span>
                {placements.length > 1 && (
                  <button
                    type="button"
                    aria-pressed={sizeAll}
                    title="Resize every sticker together (Ctrl+A)"
                    onClick={() => setSizeAll((on) => !on)}
                    className={`px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${
                      sizeAll
                        ? 'bg-pm-accent border-pm-accent text-pm-accent-ink'
                        : 'bg-pm-surface border-pm-border text-pm-text hover:text-pm-accent'
                    }`}
                  >
                    All
                  </button>
                )}
              </div>
              <span className="h-3.5 w-px bg-pm-line/[0.1]" />
              <div className="flex items-center gap-1.5">
                <RotateCw className="w-3 h-3 text-pm-muted" strokeWidth={1.8} />
                <input
                  type="range"
                  className="studio-slider w-20"
                  min={-35}
                  max={35}
                  step={1}
                  value={selectedPlacement.rotation || 0}
                  onChange={(e) =>
                    onUpdatePlacement(selectedPlacement.itemId, {
                      rotation: parseFloat(e.target.value),
                    })
                  }
                />
                <span className="font-mono tabular-nums text-pm-text w-8">
                  {Math.round(selectedPlacement.rotation || 0)}°
                </span>
              </div>
            </div>
          )}

          {/* Contextual Bar: Selected Text Layer */}
          {selectedText && tool !== 'pen' && tool !== 'spray' && (
            <div className="floating-capsule absolute bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[96%] flex flex-wrap items-center justify-center gap-2.5 px-3 py-1.5 rounded-2xl text-[11px]">
              <select
                value={selectedText.fontFamily}
                onChange={(e) =>
                  onUpdateText(selectedText.id, { fontFamily: e.target.value as TextFontFamily })
                }
                className="px-1.5 py-0.5 rounded bg-pm-well border border-pm-border text-pm-text text-[11px]"
              >
                <option value="Anton">Anton</option>
                <option value="Oswald">Oswald</option>
                <option value="Plus Jakarta Sans">Sans</option>
              </select>

              <input
                type="color"
                title="Text color"
                className="studio-color w-5 h-5"
                value={selectedText.color}
                onChange={(e) => onUpdateText(selectedText.id, { color: e.target.value })}
              />

              <div className="flex items-center gap-1">
                <span className="text-pm-muted">Size</span>
                <input
                  type="range"
                  className="studio-slider w-16"
                  min={48}
                  max={340}
                  value={selectedText.fontSize}
                  onChange={(e) =>
                    onUpdateText(selectedText.id, { fontSize: Number(e.target.value) })
                  }
                />
              </div>

              <div className="flex items-center gap-1">
                <RotateCw className="w-3 h-3 text-pm-muted" strokeWidth={1.7} />
                <input
                  type="range"
                  className="studio-slider w-12"
                  min={-30}
                  max={30}
                  value={selectedText.rotation}
                  onChange={(e) =>
                    onUpdateText(selectedText.id, { rotation: Number(e.target.value) })
                  }
                />
              </div>

              <div className="flex items-center gap-0.5">
                {(['left', 'center', 'right'] as const).map((al) => (
                  <button
                    key={al}
                    type="button"
                    onClick={() => onUpdateText(selectedText.id, { align: al })}
                    className={`p-1 rounded cursor-pointer ${
                      selectedText.align === al
                        ? 'bg-pm-accent text-pm-accent-ink'
                        : 'text-pm-muted hover:text-pm-text'
                    }`}
                  >
                    {al === 'left' ? (
                      <AlignLeft className="w-3 h-3" />
                    ) : al === 'right' ? (
                      <AlignRight className="w-3 h-3" />
                    ) : (
                      <AlignCenter className="w-3 h-3" />
                    )}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateText(selectedText.id, { shadowEnabled: !selectedText.shadowEnabled })
                  }
                  className={`px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-pointer ${
                    selectedText.shadowEnabled
                      ? 'bg-pm-accent text-pm-accent-ink border-pm-accent'
                      : 'text-pm-muted border-pm-border'
                  }`}
                >
                  3D
                </button>
                {selectedText.shadowEnabled && (
                  <input
                    type="color"
                    title="Shadow color"
                    className="studio-color w-5 h-5"
                    value={selectedText.shadowColor}
                    onChange={(e) =>
                      onUpdateText(selectedText.id, { shadowColor: e.target.value })
                    }
                  />
                )}
              </div>

              <button
                type="button"
                title="Delete text"
                onClick={() => onDeleteText(selectedText.id)}
                className="p-1 text-pm-muted hover:text-pm-text cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.7} />
              </button>
            </div>
          )}

          {/* Contextual Bar: Selected Shape / Bubble / Banner / Brush / Spray */}
          {selectedShape && tool !== 'pen' && tool !== 'spray' && (
            <div className="floating-capsule absolute bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[96%] flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 rounded-2xl text-[11px]">
              {/* Instant Anti-Duplicate Variant Shuffle button */}
              {(selectedShape.kind === 'speech-bubble' ||
                selectedShape.kind === 'banner' ||
                selectedShape.kind === 'star' ||
                selectedShape.kind === 'polygon' ||
                selectedShape.kind === 'dry-brush' ||
                selectedShape.kind === 'paint-arc' ||
                selectedShape.kind === 'spray') && (
                <button
                  type="button"
                  title="Generate a fresh unique shape variation"
                  onClick={() =>
                    onUpdateShape(selectedShape.id, regenerateShapeVariant(selectedShape))
                  }
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-pm-accent text-pm-accent-ink text-[10px] font-semibold hover:bg-pm-accent-hover cursor-pointer"
                >
                  <Shuffle className="w-3 h-3" strokeWidth={2} />
                  Variant
                </button>
              )}

              {/* Load ANY selected shape right into the Illustrator-style Symbol Sprayer */}
              {selectedShape.kind !== 'spray' && (
                <button
                  type="button"
                  title="Use this shape as a Spray brush"
                  onClick={() => captureShapeIntoSpray(selectedShape)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-pm-border bg-pm-surface text-pm-text hover:text-pm-accent text-[10px] font-medium cursor-pointer"
                >
                  <SprayCan className="w-3 h-3" strokeWidth={1.8} />
                  Spray
                </button>
              )}

              {selectedShape.kind === 'spray' && (
                <button
                  type="button"
                  title="Continue spraying with this symbol"
                  onClick={() => {
                    setSpraySettings((prev) => ({
                      ...prev,
                      symbolKind: selectedShape.spraySymbolKind || 'star',
                      customPathD: selectedShape.sprayCustomPathD || null,
                      baseColor: selectedShape.fill || prev.baseColor,
                    }));
                    selectTool('spray', 'spray');
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-pm-border bg-pm-surface text-pm-text hover:text-pm-accent text-[10px] font-medium cursor-pointer"
                >
                  <SprayCan className="w-3 h-3" strokeWidth={1.8} />
                  Add More
                </button>
              )}

              {selectedShape.kind !== 'line' &&
                selectedShape.kind !== 'spray' &&
                selectedShape.kind !== 'brush' && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateShape(selectedShape.id, { fillEnabled: !selectedShape.fillEnabled })
                      }
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-pointer ${
                        selectedShape.fillEnabled
                          ? 'bg-pm-accent text-pm-accent-ink border-pm-accent'
                          : 'text-pm-muted border-pm-border'
                      }`}
                    >
                      Fill
                    </button>
                    <input
                      type="color"
                      className="studio-color w-5 h-5"
                      value={selectedShape.fill}
                      onChange={(e) =>
                        onUpdateShape(selectedShape.id, { fill: e.target.value, fillEnabled: true })
                      }
                    />
                  </div>
                )}

              {selectedShape.kind === 'brush' && (
                <>
                  <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-pm-well border border-pm-border">
                    {(
                      [
                        { id: 'smooth', label: 'Smooth' },
                        { id: 'tapered', label: 'Tapered' },
                        { id: 'bristle', label: 'Bristle' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() =>
                          onUpdateShape(selectedShape.id, {
                            brushStyle: st.id,
                            fillEnabled: st.id !== 'smooth',
                            strokeEnabled: st.id === 'smooth',
                          })
                        }
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                          (selectedShape.brushStyle || 'smooth') === st.id
                            ? 'bg-pm-accent text-pm-accent-ink'
                            : 'text-pm-muted hover:text-pm-text'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="color"
                    title="Brush stroke color"
                    className="studio-color w-5 h-5"
                    value={selectedShape.stroke || selectedShape.fill}
                    onChange={(e) =>
                      onUpdateShape(selectedShape.id, {
                        fill: e.target.value,
                        stroke: e.target.value,
                      })
                    }
                  />
                </>
              )}

              {(selectedShape.kind === 'brush' ||
                selectedShape.kind === 'dry-brush' ||
                selectedShape.kind === 'paint-arc') && (
                <div className="flex items-center gap-1">
                  <span className="text-pm-muted">Width</span>
                  <input
                    type="range"
                    className="studio-slider w-14"
                    min={4}
                    max={64}
                    value={selectedShape.strokeWidth}
                    onChange={(e) =>
                      onUpdateShape(selectedShape.id, { strokeWidth: Number(e.target.value) })
                    }
                  />
                </div>
              )}

              {(selectedShape.kind === 'speech-bubble' || selectedShape.kind === 'banner') && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateShape(selectedShape.id, {
                        halftoneOverlay: !selectedShape.halftoneOverlay,
                      })
                    }
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-pointer ${
                      selectedShape.halftoneOverlay
                        ? 'bg-pm-accent text-pm-accent-ink border-pm-accent'
                        : 'text-pm-muted border-pm-border'
                    }`}
                  >
                    Dots
                  </button>
                  {selectedShape.halftoneOverlay && (
                    <input
                      type="range"
                      title="Halftone dot scale"
                      className="studio-slider w-10"
                      min={8}
                      max={28}
                      value={selectedShape.halftoneScale ?? 16}
                      onChange={(e) =>
                        onUpdateShape(selectedShape.id, { halftoneScale: Number(e.target.value) })
                      }
                    />
                  )}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateShape(selectedShape.id, {
                          shadowEnabled: !selectedShape.shadowEnabled,
                        })
                      }
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-pointer ${
                        selectedShape.shadowEnabled
                          ? 'bg-pm-accent text-pm-accent-ink border-pm-accent'
                          : 'text-pm-muted border-pm-border'
                      }`}
                    >
                      Shadow
                    </button>
                    {selectedShape.shadowEnabled && (
                      <input
                        type="color"
                        className="studio-color w-5 h-5"
                        value={selectedShape.shadowColor || '#1E2C47'}
                        onChange={(e) =>
                          onUpdateShape(selectedShape.id, { shadowColor: e.target.value })
                        }
                      />
                    )}
                  </div>
                  <button
                    type="button"
                    title="Flip horizontally"
                    onClick={() =>
                      onUpdateShape(selectedShape.id, {
                        points: flipBubblePointsHorizontally(selectedShape.points),
                      })
                    }
                    className="p-1 text-pm-muted hover:text-pm-accent cursor-pointer"
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" strokeWidth={1.7} />
                  </button>
                </>
              )}

              {selectedShape.kind !== 'brush' &&
                selectedShape.kind !== 'dry-brush' &&
                selectedShape.kind !== 'paint-arc' &&
                selectedShape.kind !== 'spray' && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateShape(selectedShape.id, {
                          strokeEnabled: !selectedShape.strokeEnabled,
                        })
                      }
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-pointer ${
                        selectedShape.strokeEnabled
                          ? 'bg-pm-accent text-pm-accent-ink border-pm-accent'
                          : 'text-pm-muted border-pm-border'
                      }`}
                    >
                      Stroke
                    </button>
                    <input
                      type="color"
                      className="studio-color w-5 h-5"
                      value={selectedShape.stroke}
                      onChange={(e) =>
                        onUpdateShape(selectedShape.id, {
                          stroke: e.target.value,
                          strokeEnabled: true,
                        })
                      }
                    />
                  </div>
                )}

              <div className="flex items-center gap-1">
                <span className="text-pm-muted">Alpha</span>
                <input
                  type="range"
                  className="studio-slider w-12"
                  min={15}
                  max={100}
                  value={selectedShape.opacity}
                  onChange={(e) =>
                    onUpdateShape(selectedShape.id, { opacity: Number(e.target.value) })
                  }
                />
              </div>

              <button
                type="button"
                title="Delete"
                onClick={() => onDeleteShape(selectedShape.id)}
                className="p-1 text-pm-muted hover:text-pm-text cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.7} />
              </button>
            </div>
          )}

          {busyLabel && (
            <div className="floating-capsule absolute top-16 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-xl text-[11.5px] font-mono text-pm-accent-muted z-40">
              {busyLabel}
            </div>
          )}
      </div>
    </main>
  );
};
