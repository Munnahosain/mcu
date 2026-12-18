import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Map as MapLibreMap, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

setWorkerUrl(`${import.meta.env.BASE_URL}maplibre-gl-worker.mjs`);

import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Circle,
  Globe,
  Hand,
  Hexagon,
  LocateFixed,
  MapPin,
  Minus,
  MousePointer2,
  Pencil,
  PenTool,
  Plus,
  Redo2,
  RotateCcw,
  Square,
  Star,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import { ARTBOARD_DIMENSIONS } from '../constants/themes';
import type {
  ActiveToolStyle,
  AnimationPickMode,
  AnimationProjectState,
  ArtboardRatio,
  LayerColors,
  LayerStyleMap,
  LineStyle,
  MapAnnotation,
  MapDesignConfig,
  MapDetailsConfig,
  MapMode,
  MapViewport,
  PenPathAnnotation,
  ShapeAnnotation,
  ToolMode,
  WorldCountryFeature,
  DataLayerConfig,
} from '../types/map';
import { drawAnimationOverlay } from '../utils/animationEngine';
import { drawDataLayer } from '../utils/dataLayer';
import {
  controlPointFromMidpoint,
  draw3DPinCanvas,
  drawArrowCanvas,
  drawFlatGroundShapeCanvas,
  getGeoShapePoints,
  getQuadraticMidpoint,
  pointInPolygon,
  toCanvasBlendMode,
  type Pt2,
} from '../utils/annotationGeometry';
import { estimateScaleLabel } from '../utils/exportMap';
import { buildMapLibreStyle } from '../utils/maplibreStyle';

interface MapViewportCanvasProps {
  ratio: ArtboardRatio;
  mode: MapMode;
  onToggleMode: () => void;
  viewport: MapViewport;
  onViewportSync: (next: MapViewport) => void;
  onFlyToWorld: () => void;
  onResetView: () => void;
  colors: LayerColors;
  layerStyles: LayerStyleMap;
  design: MapDesignConfig;
  details: MapDetailsConfig;
  tool: ToolMode;
  onChangeTool: (tool: ToolMode) => void;
  toolStyle: ActiveToolStyle;
  onChangeToolStyle: (patch: Partial<ActiveToolStyle>) => void;
  annotations: MapAnnotation[];
  selectedId: string | null;
  onSelectAnnotation: (id: string | null) => void;
  onAddAnnotation: (ann: MapAnnotation) => void;
  onUpdateAnnotation: (id: string, patch: Partial<MapAnnotation>, recordHistory?: boolean) => void;
  onDeleteAnnotation: (id: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onMapReady: (map: MapLibreMap | null) => void;
  flyToTarget: { lon: number; lat: number; zoom: number; seq: number } | null;
  onOpenDesignTab?: () => void;
  animation: AnimationProjectState;
  currentTime: number;
  worldCountries: WorldCountryFeature[];
  dataRegions: WorldCountryFeature[];
  dataLayer: DataLayerConfig;
  textureImage: HTMLImageElement | null;
  animationPickMode: AnimationPickMode;
  onAnimationMapClick: (lon: number, lat: number) => void;
}

type ShapeDropdownTool = 'rect' | 'line' | 'arrow' | 'ellipse' | 'polygon' | 'star';

function distToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function distToQuadratic(px: number, py: number, p0: Pt2, cp: Pt2, p1: Pt2): number {
  let minD = Infinity;
  let prev: Pt2 = p0;
  for (let i = 1; i <= 16; i++) {
    const t = i / 16;
    const mt = 1 - t;
    const x = mt * mt * p0[0] + 2 * mt * t * cp[0] + t * t * p1[0];
    const y = mt * mt * p0[1] + 2 * mt * t * cp[1] + t * t * p1[1];
    minD = Math.min(minD, distToSegment(px, py, prev[0], prev[1], x, y));
    prev = [x, y];
  }
  return minD;
}

function drawSmoothCurve(ctx: CanvasRenderingContext2D, pts: Pt2[], closed = false) {
  if (pts.length < 2) return;
  ctx.moveTo(pts[0][0], pts[0][1]);
  if (pts.length === 2) {
    ctx.lineTo(pts[1][0], pts[1][1]);
    return;
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i === 0 ? (closed ? pts.length - 1 : 0) : i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2 < pts.length ? i + 2 : closed ? (i + 2) % pts.length : pts.length - 1];
    const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
    const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
    const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2[0], p2[1]);
  }
  if (closed) ctx.closePath();
}

function getLineDash(ls: LineStyle, sw: number): number[] {
  if (ls === 'dashed') return [sw * 4, sw * 2.5];
  if (ls === 'dotted') return [sw * 1.1, sw * 2.2];
  return [];
}

function ShapeToolIcon({ tool, className }: { tool: ShapeDropdownTool; className?: string }) {
  switch (tool) {
    case 'rect':
      return <Square className={className} />;
    case 'line':
      return <Minus className={className} />;
    case 'arrow':
      return <ArrowUpRight className={className} />;
    case 'ellipse':
      return <Circle className={className} />;
    case 'polygon':
      return <Hexagon className={className} />;
    case 'star':
      return <Star className={className} />;
  }
}

export function MapViewportCanvas({
  ratio,
  mode,
  onToggleMode,
  viewport,
  onViewportSync,
  onFlyToWorld,
  onResetView,
  colors,
  layerStyles,
  design,
  details,
  tool,
  onChangeTool,
  toolStyle,
  onChangeToolStyle,
  annotations,
  selectedId,
  onSelectAnnotation,
  onAddAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onMapReady,
  flyToTarget,
  onOpenDesignTab,
  animation,
  currentTime,
  worldCountries,
  dataRegions,
  dataLayer,
  textureImage,
  animationPickMode,
  onAnimationMapClick,
}: MapViewportCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapHostRef = useRef<HTMLDivElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);

  const [containerSize, setContainerSize] = useState({ width: 1000, height: 700 });
  const [mapLoaded, setMapLoaded] = useState(false);

  const [lastShapeTool, setLastShapeTool] = useState<ShapeDropdownTool>('rect');
  const [lastPenTool, setLastPenTool] = useState<'pen' | 'pencil'>('pen');
  const [openMenu, setOpenMenu] = useState<'shapes' | 'pen' | null>(null);
  const [hoverInteractive, setHoverInteractive] = useState(false);
  const [hoveredMidPathId, setHoveredMidPathId] = useState<string | null>(null);

  const [activePenPoints, setActivePenPoints] = useState<Pt2[]>([]);
  const [pencilPoints, setPencilPoints] = useState<Pt2[]>([]);
  const pencilPointsRef = useRef<Pt2[]>([]);
  const [hoverLonLat, setHoverLonLat] = useState<Pt2 | null>(null);
  const [shapeDraft, setShapeDraft] = useState<{
    kind: ShapeDropdownTool;
    lon1: number;
    lat1: number;
    lon2: number;
    lat2: number;
  } | null>(null);
  const [textModalPos, setTextModalPos] = useState<{ lon: number; lat: number } | null>(null);
  const [draftText, setDraftText] = useState('Highlight Label');

  const dragRef = useRef<{
    kind: 'move-ann' | 'drag-endpoint' | 'drag-curve-mid' | 'shape' | 'pencil' | null;
    annId?: string;
    pointIndex?: number;
    lastLonLat?: Pt2;
    lastPx?: Pt2;
    overlayCapture?: boolean;
  }>({ kind: null });
  const lineClickPendingRef = useRef(false);
  const drawOverlayRef = useRef<() => void>(() => {});
  const styleAppliedFirstRef = useRef(false);

  const dims = ARTBOARD_DIMENSIONS[ratio];
  const isPosterFooter = details.frameStyle === 'poster-footer';
  const isFullBleed = details.frameStyle === 'full-bleed';
  const framePad = isFullBleed ? 0 : Math.round(Math.min(dims.width, dims.height) * 0.032);
  const footerH = isPosterFooter ? Math.round(dims.height * 0.13) : 0;
  const mapW = dims.width - framePad * 2;
  const mapH = dims.height - framePad * 2 - footerH;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const displayScale = useMemo(() => {
    const availW = Math.max(320, containerSize.width - 110);
    const availH = Math.max(280, containerSize.height - 120);
    return Math.min(1, availW / dims.width, availH / dims.height);
  }, [containerSize, dims.width, dims.height]);

  // Draw overlay Figma annotations synced directly to MapLibre projection
  const drawOverlay = useCallback(() => {
    const canvas = overlayCanvasRef.current;
    const map = mapRef.current;
    if (!canvas || !map) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = mapW;
    const h = mapH;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    if (layerStyles.annotations.visible) {
      for (const ann of annotations) {
        const isSelected = ann.id === selectedId;
        ctx.save();
        ctx.globalAlpha = layerStyles.annotations.opacity;
        ctx.globalCompositeOperation = toCanvasBlendMode(ann.blendMode);

        if (ann.kind === 'path') {
          const pts = ann.points.map((p) => {
            const pr = map.project(p);
            return [pr.x, pr.y] as Pt2;
          });
          if (pts.length >= 2) {
            const sw = ann.strokeWidth * design.strokeScale;
            let cpPx: Pt2 | null = null;
            if (pts.length === 2 && ann.controlPoint) {
              const pr = map.project(ann.controlPoint);
              cpPx = [pr.x, pr.y];
            }

            if (ann.closed && pts.length >= 3) {
              drawFlatGroundShapeCanvas(
                ctx,
                () => {
                  ctx.beginPath();
                  if (ann.smoothCurve && pts.length > 2) {
                    drawSmoothCurve(ctx, pts, true);
                  } else {
                    ctx.moveTo(pts[0][0], pts[0][1]);
                    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
                    ctx.closePath();
                  }
                },
                {
                  fillColor: ann.fillColor ?? ann.color,
                  fillOpacity: ann.fillOpacity ?? 0.2,
                  strokeColor: ann.color,
                  strokeOpacity: ann.strokeOpacity ?? 1,
                  strokeWidth: sw,
                  lineStyle: ann.lineStyle,
                  strokeCap: ann.strokeCap ?? 'round',
                  strokeJoin: ann.strokeJoin ?? 'round',
                  layerOpacity: layerStyles.annotations.opacity,
                }
              );
            } else {
              ctx.save();
              ctx.globalAlpha = (ann.strokeOpacity ?? 1) * layerStyles.annotations.opacity;
              ctx.beginPath();
              let startFrom: Pt2 = pts[1];
              let endFrom: Pt2 = pts[pts.length - 2];

              if (pts.length === 2 && cpPx) {
                ctx.moveTo(pts[0][0], pts[0][1]);
                ctx.quadraticCurveTo(cpPx[0], cpPx[1], pts[1][0], pts[1][1]);
                startFrom = cpPx;
                endFrom = cpPx;
              } else if (ann.smoothCurve && pts.length > 2) {
                drawSmoothCurve(ctx, pts, ann.closed);
              } else {
                ctx.moveTo(pts[0][0], pts[0][1]);
                for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
                if (ann.closed) ctx.closePath();
              }

              ctx.strokeStyle = ann.color;
              ctx.lineWidth = sw;
              ctx.lineCap = ann.strokeCap ?? 'round';
              ctx.lineJoin = ann.strokeJoin ?? 'round';
              ctx.setLineDash(getLineDash(ann.lineStyle, sw));
              ctx.stroke();

              if (ann.startArrow && ann.startArrow !== 'none') {
                drawArrowCanvas(ctx, pts[0], startFrom, ann.startArrow, ann.color, sw);
              }
              if (ann.endArrow && ann.endArrow !== 'none') {
                drawArrowCanvas(ctx, pts[pts.length - 1], endFrom, ann.endArrow, ann.color, sw);
              }
              ctx.restore();
            }

            if (isSelected || (pts.length === 2 && hoveredMidPathId === ann.id)) {
              ctx.save();
              ctx.globalCompositeOperation = 'source-over';
              ctx.globalAlpha = 1;
              ctx.setLineDash([]);

              if (isSelected) {
                for (const [hx, hy] of pts) {
                  ctx.fillStyle = '#FFFFFF';
                  ctx.strokeStyle = '#16C784';
                  ctx.lineWidth = 1.6;
                  ctx.fillRect(hx - 4.5, hy - 4.5, 9, 9);
                  ctx.strokeRect(hx - 4.5, hy - 4.5, 9, 9);
                }
              }

              // Interactive midpoint handle to bend/curve 2-point lines & arrows
              if (pts.length === 2) {
                const mid = getQuadraticMidpoint(pts[0], pts[1], cpPx);
                if (isSelected && cpPx) {
                  ctx.save();
                  ctx.setLineDash([3, 3]);
                  ctx.strokeStyle = 'rgba(22, 199, 132, 0.45)';
                  ctx.lineWidth = 1;
                  ctx.beginPath();
                  ctx.moveTo(pts[0][0], pts[0][1]);
                  ctx.lineTo(cpPx[0], cpPx[1]);
                  ctx.lineTo(pts[1][0], pts[1][1]);
                  ctx.stroke();
                  ctx.restore();
                }
                ctx.beginPath();
                ctx.arc(mid[0], mid[1], 6, 0, Math.PI * 2);
                ctx.fillStyle = '#16C784';
                ctx.fill();
                ctx.lineWidth = 1.8;
                ctx.strokeStyle = '#FFFFFF';
                ctx.stroke();
              }
              ctx.restore();
            }
          }
        } else if (
          ann.kind === 'rect' ||
          ann.kind === 'ellipse' ||
          ann.kind === 'polygon' ||
          ann.kind === 'star'
        ) {
          const pts = getGeoShapePoints(ann.kind, ann.lon1, ann.lat1, ann.lon2, ann.lat2).map(
            (p) => {
              const pr = map.project(p);
              return [pr.x, pr.y] as Pt2;
            }
          );
          const sw = ann.strokeWidth * design.strokeScale;

          drawFlatGroundShapeCanvas(
            ctx,
            () => {
              ctx.beginPath();
              ctx.moveTo(pts[0][0], pts[0][1]);
              for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
              ctx.closePath();
            },
            {
              fillColor: ann.fillColor,
              fillOpacity: ann.fillOpacity,
              strokeColor: ann.color,
              strokeOpacity: ann.strokeOpacity ?? 1,
              strokeWidth: sw,
              lineStyle: ann.lineStyle,
              strokeCap: ann.strokeCap ?? 'round',
              strokeJoin: ann.strokeJoin ?? 'round',
              layerOpacity: layerStyles.annotations.opacity,
            }
          );

          if (isSelected) {
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = 1;
            ctx.setLineDash([4, 3]);
            ctx.strokeStyle = '#16C784';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(pts[0][0], pts[0][1]);
            for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
            ctx.closePath();
            ctx.stroke();
            ctx.restore();
          }
        } else if (ann.kind === 'pin') {
          const pt = map.project([ann.lon, ann.lat]);
          draw3DPinCanvas(ctx, {
            x: pt.x,
            y: pt.y,
            size: ann.size,
            color: ann.color,
            strokeColor: ann.strokeColor,
            strokeWidth: ann.strokeWidth,
            label: ann.label,
            labelColor: colors.labels,
            pitchDeg: map.getPitch(),
          });

          if (isSelected) {
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = 1;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y - ann.size * 0.95, ann.size * 1.35, 0, Math.PI * 2);
            ctx.strokeStyle = '#16C784';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([3, 3]);
            ctx.stroke();
            ctx.restore();
          }
        } else if (ann.kind === 'text') {
          const pt = map.project([ann.lon, ann.lat]);
          ctx.save();
          ctx.font = `700 ${ann.fontSize}px "Space Grotesk", "Plus Jakarta Sans", sans-serif`;
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'center';
          ctx.lineWidth = Math.max(2, ann.fontSize * 0.16);
          ctx.strokeStyle = colors.land;
          ctx.strokeText(ann.text, pt.x, pt.y);
          ctx.fillStyle = ann.color;
          ctx.fillText(ann.text, pt.x, pt.y);

          if (isSelected) {
            const m = ctx.measureText(ann.text);
            ctx.strokeStyle = '#16C784';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([4, 3]);
            ctx.strokeRect(
              pt.x - m.width / 2 - 6,
              pt.y - ann.fontSize / 2 - 4,
              m.width + 12,
              ann.fontSize + 8
            );
          }
          ctx.restore();
        }
        ctx.restore();
      }

      // Live Pen rubber-band preview (with snap-to-close light fill preview)
      if (activePenPoints.length > 0) {
        const pts = activePenPoints.map((p) => {
          const pr = map.project(p);
          return [pr.x, pr.y] as Pt2;
        });
        const hoverPx = hoverLonLat ? map.project(hoverLonLat) : null;
        const snapClose =
          Boolean(hoverPx) &&
          pts.length >= 3 &&
          Math.hypot((hoverPx?.x ?? 0) - pts[0][0], (hoverPx?.y ?? 0) - pts[0][1]) < 14;
        const previewPts = snapClose
          ? pts
          : hoverPx
          ? [...pts, [hoverPx.x, hoverPx.y] as Pt2]
          : pts;

        if (previewPts.length >= 2) {
          ctx.save();
          ctx.beginPath();
          if (toolStyle.smoothCurve && previewPts.length > 2) {
            drawSmoothCurve(ctx, previewPts, snapClose);
          } else {
            ctx.moveTo(previewPts[0][0], previewPts[0][1]);
            for (let i = 1; i < previewPts.length; i++) {
              ctx.lineTo(previewPts[i][0], previewPts[i][1]);
            }
            if (snapClose) ctx.closePath();
          }
          if (snapClose) {
            ctx.save();
            ctx.globalAlpha = toolStyle.fillOpacity > 0 ? toolStyle.fillOpacity : 0.2;
            ctx.fillStyle = toolStyle.fillColor;
            ctx.fill();
            ctx.restore();
          }
          const sw = toolStyle.strokeWidth * design.strokeScale;
          ctx.strokeStyle = toolStyle.color;
          ctx.lineWidth = sw;
          ctx.lineCap = toolStyle.strokeCap;
          ctx.lineJoin = toolStyle.strokeJoin;
          ctx.setLineDash(getLineDash(toolStyle.lineStyle, sw));
          ctx.stroke();
          ctx.restore();
        }

        pts.forEach(([hx, hy], idx) => {
          ctx.beginPath();
          ctx.arc(hx, hy, idx === 0 && snapClose ? 7 : 4.5, 0, Math.PI * 2);
          ctx.fillStyle = idx === 0 && snapClose ? '#16C784' : '#FFFFFF';
          ctx.fill();
          ctx.lineWidth = idx === 0 && snapClose ? 2 : 1.5;
          ctx.strokeStyle = idx === 0 && snapClose ? '#FFFFFF' : toolStyle.color;
          ctx.stroke();
        });
      }

      // Live Pencil freehand preview
      if (pencilPoints.length >= 2) {
        const pts = pencilPoints.map((p) => {
          const pr = map.project(p);
          return [pr.x, pr.y] as Pt2;
        });
        const closeDist = Math.hypot(
          pts[pts.length - 1][0] - pts[0][0],
          pts[pts.length - 1][1] - pts[0][1]
        );
        const willClose = pts.length >= 4 && closeDist < 16;
        ctx.save();
        ctx.beginPath();
        drawSmoothCurve(ctx, pts, willClose);
        if (willClose) {
          ctx.save();
          ctx.globalAlpha = toolStyle.fillOpacity > 0 ? toolStyle.fillOpacity : 0.2;
          ctx.fillStyle = toolStyle.fillColor;
          ctx.fill();
          ctx.restore();
        }
        const sw = toolStyle.strokeWidth * design.strokeScale;
        ctx.strokeStyle = toolStyle.color;
        ctx.lineWidth = sw;
        ctx.lineCap = toolStyle.strokeCap;
        ctx.lineJoin = toolStyle.strokeJoin;
        ctx.setLineDash(getLineDash(toolStyle.lineStyle, sw));
        ctx.stroke();
        ctx.restore();
      }

      // Live Shape / Line / Arrow draft preview
      if (shapeDraft) {
        const p1 = map.project([shapeDraft.lon1, shapeDraft.lat1]);
        const p2 = map.project([shapeDraft.lon2, shapeDraft.lat2]);
        const sw = toolStyle.strokeWidth * design.strokeScale;
        const isClosedDraft =
          shapeDraft.kind !== 'line' && shapeDraft.kind !== 'arrow';
        ctx.save();
        ctx.beginPath();
        if (shapeDraft.kind === 'line' || shapeDraft.kind === 'arrow') {
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
        } else {
          const pts = getGeoShapePoints(
            shapeDraft.kind,
            shapeDraft.lon1,
            shapeDraft.lat1,
            shapeDraft.lon2,
            shapeDraft.lat2
          ).map((p) => {
            const pr = map.project(p);
            return [pr.x, pr.y] as Pt2;
          });
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
          ctx.closePath();
        }
        if (isClosedDraft && toolStyle.fillOpacity > 0) {
          ctx.save();
          ctx.globalAlpha = toolStyle.fillOpacity;
          ctx.fillStyle = toolStyle.fillColor;
          ctx.fill();
          ctx.restore();
        }
        ctx.strokeStyle = toolStyle.color;
        ctx.lineWidth = sw;
        ctx.lineCap = toolStyle.strokeCap;
        ctx.lineJoin = toolStyle.strokeJoin;
        ctx.setLineDash(getLineDash(toolStyle.lineStyle, sw));
        ctx.stroke();

        if (shapeDraft.kind === 'arrow') {
          drawArrowCanvas(
            ctx,
            [p2.x, p2.y],
            [p1.x, p1.y],
            toolStyle.endArrow === 'none' ? 'triangle' : toolStyle.endArrow,
            toolStyle.color,
            sw
          );
        }
        ctx.restore();
      }
    }

    drawDataLayer(
      ctx,
      dataLayer,
      dataRegions,
      (lon, lat) => {
        const pt = map.project([lon, lat]);
        return [pt.x, pt.y];
      },
      { x: 0, y: 0, w, h },
      Math.min(w, h) / 720
    );

    drawAnimationOverlay(
      ctx,
      map,
      w,
      h,
      animation,
      currentTime,
      worldCountries,
      textureImage
    );

    ctx.restore();
  }, [
    mapW,
    mapH,
    layerStyles.annotations.visible,
    layerStyles.annotations.opacity,
    annotations,
    selectedId,
    hoveredMidPathId,
    design.strokeScale,
    colors.labels,
    colors.land,
    activePenPoints,
    pencilPoints,
    hoverLonLat,
    toolStyle,
    shapeDraft,
    animation,
    currentTime,
    worldCountries,
    dataRegions,
    dataLayer,
    textureImage,
  ]);

  drawOverlayRef.current = drawOverlay;

  // Initialize MapLibre GL JS WebGL engine once
  useEffect(() => {
    const host = mapHostRef.current;
    if (!host || mapRef.current) return;

    const initialStyle = buildMapLibreStyle(
      colors,
      layerStyles,
      design,
      mode,
      animation.baseMapStyle
    );
    const map = new MapLibreMap({
      container: host,
      style: initialStyle,
      center: [viewport.centerLon, viewport.centerLat],
      zoom: viewport.zoom,
      pitch: viewport.pitch,
      bearing: viewport.bearing,
      maxZoom: 19.5,
      minZoom: 0.6,
      attributionControl: false,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });

    mapRef.current = map;
    map.scrollZoom.setWheelZoomRate(1 / 250);
    onMapReady(map);

    map.on('load', () => {
      setMapLoaded(true);
      drawOverlayRef.current();
    });

    map.on('render', () => {
      drawOverlayRef.current();
    });

    map.on('move', () => {
      const c = map.getCenter();
      onViewportSync({
        centerLon: c.lng,
        centerLat: c.lat,
        zoom: map.getZoom(),
        pitch: map.getPitch(),
        bearing: map.getBearing(),
      });
    });

    return () => {
      onMapReady(null);
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Resize MapLibre when Artboard Ratio or Frame Style changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    requestAnimationFrame(() => {
      map.resize();
      drawOverlay();
    });
  }, [dims.width, dims.height, details.frameStyle, drawOverlay]);

  // Live GPU style updates (skip redundant initial mount pass)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;
    if (!styleAppliedFirstRef.current) {
      styleAppliedFirstRef.current = true;
      return;
    }

    const nextStyle = buildMapLibreStyle(
      colors,
      layerStyles,
      design,
      mode,
      animation.baseMapStyle
    );
    map.setStyle(nextStyle, { diff: true });
  }, [colors, layerStyles, design, mode, animation.baseMapStyle, mapLoaded]);

  // Smooth camera transition for 2D / 3D toggle
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;
    if (mode === '3d') {
      map.easeTo({ pitch: 56, bearing: -22, duration: 500 });
    } else {
      map.easeTo({ pitch: 0, bearing: 0, duration: 400 });
    }
  }, [mode, mapLoaded]);

  // Navigate to searched location: instant jump for far destinations so z14 alley tiles load immediately
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToTarget) return;
    const c = map.getCenter();
    const degDist = Math.hypot(flyToTarget.lon - c.lng, flyToTarget.lat - c.lat);
    if (degDist > 2.5) {
      map.jumpTo({
        center: [flyToTarget.lon, flyToTarget.lat],
        zoom: flyToTarget.zoom,
      });
    } else {
      map.flyTo({
        center: [flyToTarget.lon, flyToTarget.lat],
        zoom: flyToTarget.zoom,
        duration: 650,
        essential: true,
      });
    }
  }, [flyToTarget]);

  useEffect(() => {
    drawOverlay();
  }, [drawOverlay]);

  const commitPenPath = useCallback(
    (closed = false) => {
      if (activePenPoints.length >= 2) {
        const pathAnn: PenPathAnnotation = {
          id: `path-${Date.now()}`,
          kind: 'path',
          points: activePenPoints,
          controlPoint: null,
          color: toolStyle.color,
          fillColor: closed ? toolStyle.fillColor : undefined,
          fillOpacity: closed ? (toolStyle.fillOpacity > 0 ? toolStyle.fillOpacity : 0.2) : 0,
          strokeOpacity: toolStyle.strokeOpacity,
          strokeWidth: toolStyle.strokeWidth,
          lineStyle: toolStyle.lineStyle,
          strokeCap: toolStyle.strokeCap,
          strokeJoin: toolStyle.strokeJoin,
          startArrow: closed ? 'none' : toolStyle.startArrow,
          endArrow: closed ? 'none' : toolStyle.endArrow,
          blendMode: toolStyle.blendMode,
          smoothCurve: toolStyle.smoothCurve,
          closed,
        };
        onAddAnnotation(pathAnn);
        onSelectAnnotation(pathAnn.id);
      }
      setActivePenPoints([]);
      setHoverLonLat(null);
    },
    [activePenPoints, onAddAnnotation, onSelectAnnotation, toolStyle]
  );

  // Keyboard shortcuts matching screenshot
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) onRedo();
        else onUndo();
        return;
      }
      if (e.key === 'Enter' && tool === 'pen' && activePenPoints.length >= 2) {
        e.preventDefault();
        commitPenPath(false);
        return;
      }
      if (e.key === 'Escape') {
        lineClickPendingRef.current = false;
        dragRef.current = { kind: null };
        setActivePenPoints([]);
        pencilPointsRef.current = [];
        setPencilPoints([]);
        setShapeDraft(null);
        setTextModalPos(null);
        setOpenMenu(null);
        onSelectAnnotation(null);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        onDeleteAnnotation(selectedId);
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'v') onChangeTool('move');
      if (k === 'h') onChangeTool('hand');
      if (k === 'p') {
        if (e.shiftKey) {
          setLastPenTool('pencil');
          onChangeTool('pencil');
        } else {
          setLastPenTool('pen');
          onChangeTool('pen');
        }
      }
      if (k === 't') onChangeTool('text');
      if (k === 'r') {
        setLastShapeTool('rect');
        onChangeTool('rect');
      }
      if (k === 'o') {
        setLastShapeTool('ellipse');
        onChangeTool('ellipse');
      }
      if (k === 'l') {
        if (e.shiftKey) {
          setLastShapeTool('arrow');
          onChangeTool('arrow');
        } else {
          setLastShapeTool('line');
          onChangeTool('line');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    tool,
    activePenPoints,
    selectedId,
    commitPenPath,
    onUndo,
    onRedo,
    onDeleteAnnotation,
    onSelectAnnotation,
    onChangeTool,
  ]);

  const isDrawingTool =
    tool === 'pen' ||
    tool === 'pencil' ||
    tool === 'pin' ||
    tool === 'text' ||
    tool === 'rect' ||
    tool === 'line' ||
    tool === 'arrow' ||
    tool === 'ellipse' ||
    tool === 'polygon' ||
    tool === 'star';

  // Enable/disable MapLibre pan cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (isDrawingTool) {
      map.dragPan.disable();
    } else {
      map.dragPan.enable();
    }
  }, [isDrawingTool]);

  useEffect(() => {
    lineClickPendingRef.current = false;
    dragRef.current = { kind: null };
    setShapeDraft(null);
    pencilPointsRef.current = [];
    setPencilPoints([]);
  }, [tool]);

  const clientToMapXY = (clientX: number, clientY: number): Pt2 | null => {
    const host = mapHostRef.current;
    if (!host) return null;
    const rect = host.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return [
      ((clientX - rect.left) / rect.width) * mapW,
      ((clientY - rect.top) / rect.height) * mapH,
    ];
  };

  const clientToLonLat = (clientX: number, clientY: number): Pt2 | null => {
    const map = mapRef.current;
    const xy = clientToMapXY(clientX, clientY);
    if (!map || !xy) return null;
    const ll = map.unproject(xy);
    return [ll.lng, ll.lat];
  };

  const hitTestSelectedHandles = (
    cx: number,
    cy: number
  ): { kind: 'drag-endpoint' | 'drag-curve-mid'; ann: PenPathAnnotation; pointIndex?: number } | null => {
    const map = mapRef.current;
    if (!map || !selectedId) return null;
    const ann = annotations.find((a) => a.id === selectedId);
    if (!ann || ann.kind !== 'path') return null;

    const pts = ann.points.map((p) => {
      const pr = map.project(p);
      return [pr.x, pr.y] as Pt2;
    });

    if (pts.length === 2) {
      const cpPx: Pt2 | null = ann.controlPoint
        ? (() => {
            const pr = map.project(ann.controlPoint);
            return [pr.x, pr.y] as Pt2;
          })()
        : null;
      const mid = getQuadraticMidpoint(pts[0], pts[1], cpPx);
      if (Math.hypot(cx - mid[0], cy - mid[1]) < 12) {
        return { kind: 'drag-curve-mid', ann };
      }
    }

    for (let i = 0; i < pts.length; i++) {
      if (Math.hypot(cx - pts[i][0], cy - pts[i][1]) < 11) {
        return { kind: 'drag-endpoint', ann, pointIndex: i };
      }
    }
    return null;
  };

  const hitTestAnnotation = (cx: number, cy: number): MapAnnotation | null => {
    const map = mapRef.current;
    if (!map) return null;
    for (let i = annotations.length - 1; i >= 0; i--) {
      const ann = annotations[i];
      if (ann.kind === 'pin') {
        const pt = map.project([ann.lon, ann.lat]);
        if (Math.hypot(cx - pt.x, cy - (pt.y - ann.size * 0.95)) < Math.max(18, ann.size * 1.2)) {
          return ann;
        }
      } else if (ann.kind === 'text') {
        const pt = map.project([ann.lon, ann.lat]);
        if (
          Math.abs(cx - pt.x) < Math.max(40, ann.text.length * ann.fontSize * 0.35) &&
          Math.abs(cy - pt.y) < ann.fontSize
        ) {
          return ann;
        }
      } else if (ann.kind === 'path') {
        const pts = ann.points.map((p) => {
          const pr = map.project(p);
          return [pr.x, pr.y] as Pt2;
        });
        if (pts.length === 2 && ann.controlPoint) {
          const cpPr = map.project(ann.controlPoint);
          if (distToQuadratic(cx, cy, pts[0], [cpPr.x, cpPr.y], pts[1]) < 12) {
            return ann;
          }
        } else {
          if (ann.closed && pts.length >= 3 && pointInPolygon(cx, cy, pts)) {
            return ann;
          }
          for (let j = 0; j < pts.length - 1; j++) {
            if (distToSegment(cx, cy, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]) < 12) {
              return ann;
            }
          }
        }
      } else {
        const poly = getGeoShapePoints(ann.kind, ann.lon1, ann.lat1, ann.lon2, ann.lat2).map(
          (p) => {
            const pr = map.project(p);
            return [pr.x, pr.y] as Pt2;
          }
        );
        if (pointInPolygon(cx, cy, poly)) {
          return ann;
        }
        for (let j = 0; j < poly.length; j++) {
          const next = poly[(j + 1) % poly.length];
          if (distToSegment(cx, cy, poly[j][0], poly[j][1], next[0], next[1]) < 10) {
            return ann;
          }
        }
      }
    }
    return null;
  };

  const hitTestAnyCurveMidpoint = (cx: number, cy: number): PenPathAnnotation | null => {
    const map = mapRef.current;
    if (!map) return null;
    for (let i = annotations.length - 1; i >= 0; i--) {
      const ann = annotations[i];
      if (ann.kind !== 'path' || ann.points.length !== 2) continue;
      const p0Pr = map.project(ann.points[0]);
      const p1Pr = map.project(ann.points[1]);
      const cpPx: Pt2 | null = ann.controlPoint
        ? (() => {
            const pr = map.project(ann.controlPoint);
            return [pr.x, pr.y] as Pt2;
          })()
        : null;
      const mid = getQuadraticMidpoint([p0Pr.x, p0Pr.y], [p1Pr.x, p1Pr.y], cpPx);
      if (Math.hypot(cx - mid[0], cy - mid[1]) < 15) {
        return ann;
      }
    }
    return null;
  };

  // Capture-phase handler on map box so Move mode can select/drag handles & annotations WITHOUT blocking wheel zoom or empty-space pan!
  const handleMapBoxPointerDownCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    setOpenMenu(null);
    if (animationPickMode && e.button === 0) {
      const ll = clientToLonLat(e.clientX, e.clientY);
      if (ll) {
        e.stopPropagation();
        onAnimationMapClick(ll[0], ll[1]);
        return;
      }
    }
    if (tool !== 'move' || e.button !== 0) return;

    const xy = clientToMapXY(e.clientX, e.clientY);
    const ll = clientToLonLat(e.clientX, e.clientY);
    if (!xy || !ll) return;

    const handleHit = hitTestSelectedHandles(xy[0], xy[1]);
    if (handleHit) {
      e.stopPropagation();
      mapRef.current?.dragPan.disable();
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        kind: handleHit.kind,
        annId: handleHit.ann.id,
        pointIndex: handleHit.pointIndex,
        lastLonLat: ll,
      };
      return;
    }

    // Grab the midpoint of ANY 2-point line/arrow directly to curve it in one drag
    const midHit = hitTestAnyCurveMidpoint(xy[0], xy[1]);
    if (midHit) {
      e.stopPropagation();
      onSelectAnnotation(midHit.id);
      mapRef.current?.dragPan.disable();
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        kind: 'drag-curve-mid',
        annId: midHit.id,
        lastLonLat: ll,
      };
      return;
    }

    const hit = hitTestAnnotation(xy[0], xy[1]);
    if (hit) {
      e.stopPropagation();
      onSelectAnnotation(hit.id);
      mapRef.current?.dragPan.disable();
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        kind: 'move-ann',
        annId: hit.id,
        lastLonLat: ll,
      };
    } else {
      onSelectAnnotation(null);
      mapRef.current?.dragPan.enable();
    }
  };

  const handleMapBoxPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const xy = clientToMapXY(e.clientX, e.clientY);
    const ll = clientToLonLat(e.clientX, e.clientY);

    if (tool === 'move' && !dragRef.current.kind && xy) {
      const midAnn = hitTestAnyCurveMidpoint(xy[0], xy[1]);
      if ((midAnn?.id ?? null) !== hoveredMidPathId) {
        setHoveredMidPathId(midAnn?.id ?? null);
      }
      const over = Boolean(
        midAnn || hitTestSelectedHandles(xy[0], xy[1]) || hitTestAnnotation(xy[0], xy[1])
      );
      if (over !== hoverInteractive) setHoverInteractive(over);
    }

    const drag = dragRef.current;
    if (!drag.kind || drag.overlayCapture || !ll || !xy || !mapRef.current) return;

    if (drag.kind === 'drag-curve-mid' && drag.annId) {
      const ann = annotations.find((a) => a.id === drag.annId);
      if (!ann || ann.kind !== 'path' || ann.points.length !== 2) return;
      const p0Pr = mapRef.current.project(ann.points[0]);
      const p1Pr = mapRef.current.project(ann.points[1]);
      const ctrlPx = controlPointFromMidpoint([p0Pr.x, p0Pr.y], [p1Pr.x, p1Pr.y], xy);
      const ctrlLL = mapRef.current.unproject(ctrlPx);
      onUpdateAnnotation(ann.id, { controlPoint: [ctrlLL.lng, ctrlLL.lat] }, false);
      return;
    }

    if (drag.kind === 'drag-endpoint' && drag.annId && drag.pointIndex !== undefined) {
      const ann = annotations.find((a) => a.id === drag.annId);
      if (!ann || ann.kind !== 'path') return;
      const nextPts = ann.points.map((pt, idx) => (idx === drag.pointIndex ? ll : pt));
      onUpdateAnnotation(ann.id, { points: nextPts }, false);
      return;
    }

    if (drag.kind === 'move-ann' && drag.annId && drag.lastLonLat) {
      const dLon = ll[0] - drag.lastLonLat[0];
      const dLat = ll[1] - drag.lastLonLat[1];
      const ann = annotations.find((a) => a.id === drag.annId);
      if (!ann) return;

      if (ann.kind === 'pin' || ann.kind === 'text') {
        onUpdateAnnotation(ann.id, { lon: ann.lon + dLon, lat: ann.lat + dLat }, false);
      } else if (ann.kind === 'path') {
        onUpdateAnnotation(
          ann.id,
          {
            points: ann.points.map(([px, py]) => [px + dLon, py + dLat] as Pt2),
            ...(ann.controlPoint
              ? { controlPoint: [ann.controlPoint[0] + dLon, ann.controlPoint[1] + dLat] as Pt2 }
              : {}),
          },
          false
        );
      } else {
        onUpdateAnnotation(
          ann.id,
          {
            lon1: ann.lon1 + dLon,
            lat1: ann.lat1 + dLat,
            lon2: ann.lon2 + dLon,
            lat2: ann.lat2 + dLat,
          },
          false
        );
      }
      drag.lastLonLat = ll;
    }
  };

  const handleMapBoxPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (
      !drag.overlayCapture &&
      (drag.kind === 'move-ann' ||
        drag.kind === 'drag-endpoint' ||
        drag.kind === 'drag-curve-mid')
    ) {
      mapRef.current?.dragPan.enable();
      dragRef.current = { kind: null };
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleMapBoxDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (tool !== 'move') return;
    const xy = clientToMapXY(e.clientX, e.clientY);
    if (!xy) return;
    const handleHit = hitTestSelectedHandles(xy[0], xy[1]);
    if (handleHit?.kind === 'drag-curve-mid') {
      onUpdateAnnotation(handleHit.ann.id, { controlPoint: null });
    }
  };

  const commitShapeOrLineDraft = (
    draft: {
      kind: ShapeDropdownTool;
      lon1: number;
      lat1: number;
      lon2: number;
      lat2: number;
    }
  ) => {
    if (draft.kind === 'line' || draft.kind === 'arrow') {
      const pathAnn: PenPathAnnotation = {
        id: `path-${Date.now()}`,
        kind: 'path',
        points: [
          [draft.lon1, draft.lat1],
          [draft.lon2, draft.lat2],
        ],
        controlPoint: null,
        color: toolStyle.color,
        strokeOpacity: toolStyle.strokeOpacity,
        strokeWidth: toolStyle.strokeWidth,
        lineStyle: toolStyle.lineStyle,
        strokeCap: toolStyle.strokeCap,
        strokeJoin: toolStyle.strokeJoin,
        startArrow: draft.kind === 'arrow' ? toolStyle.startArrow : 'none',
        endArrow:
          draft.kind === 'arrow'
            ? toolStyle.endArrow === 'none'
              ? 'triangle'
              : toolStyle.endArrow
            : 'none',
        blendMode: toolStyle.blendMode,
        smoothCurve: false,
        closed: false,
      };
      onAddAnnotation(pathAnn);
      onSelectAnnotation(pathAnn.id);
    } else {
      const newShape: ShapeAnnotation = {
        id: `shape-${Date.now()}`,
        kind: draft.kind,
        lon1: draft.lon1,
        lat1: draft.lat1,
        lon2: draft.lon2,
        lat2: draft.lat2,
        color: toolStyle.color,
        fillColor: toolStyle.fillColor,
        fillOpacity: toolStyle.fillOpacity,
        strokeOpacity: toolStyle.strokeOpacity,
        strokeWidth: toolStyle.strokeWidth,
        lineStyle: toolStyle.lineStyle,
        strokeCap: toolStyle.strokeCap,
        strokeJoin: toolStyle.strokeJoin,
        blendMode: toolStyle.blendMode,
      };
      onAddAnnotation(newShape);
      onSelectAnnotation(newShape.id);
    }
  };

  const handleArtboardPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setOpenMenu(null);
    const xy = clientToMapXY(e.clientX, e.clientY);
    const ll = clientToLonLat(e.clientX, e.clientY);
    if (!xy || !ll) return;

    // Allow dragging the midpoint handle right after drawing a line/arrow without switching tools
    if ((tool === 'line' || tool === 'arrow') && !lineClickPendingRef.current) {
      const midHit = hitTestAnyCurveMidpoint(xy[0], xy[1]);
      if (midHit) {
        onSelectAnnotation(midHit.id);
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
          kind: 'drag-curve-mid',
          annId: midHit.id,
          lastLonLat: ll,
          overlayCapture: true,
        };
        return;
      }
    }

    if (tool === 'pen') {
      if (activePenPoints.length >= 2 && mapRef.current) {
        const firstPx = mapRef.current.project(activePenPoints[0]);
        if (Math.hypot(xy[0] - firstPx.x, xy[1] - firstPx.y) < 14) {
          commitPenPath(true);
          return;
        }
      }
      setActivePenPoints((prev) => [...prev, ll]);
      return;
    }

    if (tool === 'pencil') {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { kind: 'pencil', lastPx: xy, overlayCapture: true };
      pencilPointsRef.current = [ll];
      setPencilPoints([ll]);
      return;
    }

    if (tool === 'pin') {
      const pin: MapAnnotation = {
        id: `pin-${Date.now()}`,
        kind: 'pin',
        lon: ll[0],
        lat: ll[1],
        label: 'Location',
        color: toolStyle.color,
        strokeColor: '#FFFFFF',
        strokeWidth: Math.max(1.5, toolStyle.strokeWidth * 0.7),
        size: 16,
        blendMode: toolStyle.blendMode,
      };
      onAddAnnotation(pin);
      onSelectAnnotation(pin.id);
      return;
    }

    if (tool === 'text') {
      setTextModalPos({ lon: ll[0], lat: ll[1] });
      setDraftText('New Map Label');
      return;
    }

    if (
      (tool === 'line' || tool === 'arrow') &&
      lineClickPendingRef.current &&
      shapeDraft &&
      mapRef.current
    ) {
      const p1 = mapRef.current.project([shapeDraft.lon1, shapeDraft.lat1]);
      const distPx = Math.hypot(xy[0] - p1.x, xy[1] - p1.y);
      if (distPx >= 4) {
        commitShapeOrLineDraft({ ...shapeDraft, lon2: ll[0], lat2: ll[1] });
      }
      lineClickPendingRef.current = false;
      dragRef.current = { kind: null };
      setShapeDraft(null);
      return;
    }

    if (
      tool === 'rect' ||
      tool === 'line' ||
      tool === 'arrow' ||
      tool === 'ellipse' ||
      tool === 'polygon' ||
      tool === 'star'
    ) {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { kind: 'shape', overlayCapture: true };
      setShapeDraft({
        kind: tool,
        lon1: ll[0],
        lat1: ll[1],
        lon2: ll[0],
        lat2: ll[1],
      });
    }
  };

  const handleArtboardPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const xy = clientToMapXY(e.clientX, e.clientY);
    const ll = clientToLonLat(e.clientX, e.clientY);
    if (tool === 'pen' && activePenPoints.length > 0 && ll) {
      setHoverLonLat(ll);
    }

    if (dragRef.current.kind === 'drag-curve-mid' && dragRef.current.overlayCapture && dragRef.current.annId && xy && mapRef.current) {
      const ann = annotations.find((a) => a.id === dragRef.current.annId);
      if (!ann || ann.kind !== 'path' || ann.points.length !== 2) return;
      const p0Pr = mapRef.current.project(ann.points[0]);
      const p1Pr = mapRef.current.project(ann.points[1]);
      const ctrlPx = controlPointFromMidpoint([p0Pr.x, p0Pr.y], [p1Pr.x, p1Pr.y], xy);
      const ctrlLL = mapRef.current.unproject(ctrlPx);
      onUpdateAnnotation(ann.id, { controlPoint: [ctrlLL.lng, ctrlLL.lat] }, false);
      return;
    }

    if (dragRef.current.kind === 'pencil' && xy && ll) {
      const lastPx = dragRef.current.lastPx;
      if (!lastPx || Math.hypot(xy[0] - lastPx[0], xy[1] - lastPx[1]) >= 4.5) {
        dragRef.current.lastPx = xy;
        const next = [...pencilPointsRef.current, ll];
        pencilPointsRef.current = next;
        setPencilPoints(next);
      }
      return;
    }

    if ((dragRef.current.kind === 'shape' || lineClickPendingRef.current) && ll) {
      setShapeDraft((prev) => (prev ? { ...prev, lon2: ll[0], lat2: ll[1] } : null));
    }
  };

  const handleArtboardPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current.kind === 'drag-curve-mid' && dragRef.current.overlayCapture) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      dragRef.current = { kind: null };
      return;
    }

    if (dragRef.current.kind === 'pencil') {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      dragRef.current = { kind: null };
      const map = mapRef.current;
      const finalPts = pencilPointsRef.current;
      if (finalPts.length >= 2 && map) {
        const firstPx = map.project(finalPts[0]);
        const lastPx = map.project(finalPts[finalPts.length - 1]);
        const shouldClose =
          finalPts.length >= 4 && Math.hypot(lastPx.x - firstPx.x, lastPx.y - firstPx.y) < 16;
        const pathAnn: PenPathAnnotation = {
          id: `path-${Date.now()}`,
          kind: 'path',
          points: finalPts,
          controlPoint: null,
          color: toolStyle.color,
          fillColor: shouldClose ? toolStyle.fillColor : undefined,
          fillOpacity: shouldClose ? (toolStyle.fillOpacity > 0 ? toolStyle.fillOpacity : 0.2) : 0,
          strokeOpacity: toolStyle.strokeOpacity,
          strokeWidth: toolStyle.strokeWidth,
          lineStyle: toolStyle.lineStyle,
          strokeCap: toolStyle.strokeCap,
          strokeJoin: toolStyle.strokeJoin,
          startArrow: 'none',
          endArrow: 'none',
          blendMode: toolStyle.blendMode,
          smoothCurve: true,
          closed: shouldClose,
        };
        onAddAnnotation(pathAnn);
        onSelectAnnotation(pathAnn.id);
      }
      pencilPointsRef.current = [];
      setPencilPoints([]);
      return;
    }

    if (dragRef.current.kind === 'shape' && shapeDraft) {
      const map = mapRef.current;
      let distPx = 0;
      if (map) {
        const p1 = map.project([shapeDraft.lon1, shapeDraft.lat1]);
        const p2 = map.project([shapeDraft.lon2, shapeDraft.lat2]);
        distPx = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      }

      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      dragRef.current = { kind: null };

      if ((shapeDraft.kind === 'line' || shapeDraft.kind === 'arrow') && distPx < 6) {
        // Click-without-drag: enter 2-click line placement mode
        lineClickPendingRef.current = true;
        return;
      }

      if (distPx >= 4) {
        commitShapeOrLineDraft(shapeDraft);
      }
      setShapeDraft(null);
    }
  };

  const selectedAnn = annotations.find((a) => a.id === selectedId) ?? null;
  const isShapeGroupActive =
    tool === 'rect' ||
    tool === 'line' ||
    tool === 'arrow' ||
    tool === 'ellipse' ||
    tool === 'polygon' ||
    tool === 'star';
  const isPenGroupActive = tool === 'pen' || tool === 'pencil';

  const shapeMenuItems: { id: ShapeDropdownTool; label: string; shortcut?: string }[] = [
    { id: 'rect', label: 'Rectangle', shortcut: 'R' },
    { id: 'line', label: 'Line', shortcut: 'L' },
    { id: 'arrow', label: 'Arrow', shortcut: 'Shift+L' },
    { id: 'ellipse', label: 'Ellipse', shortcut: 'O' },
    { id: 'polygon', label: 'Polygon' },
    { id: 'star', label: 'Star' },
  ];

  return (
    <main
      ref={containerRef}
      className="flex-1 relative studio-dot-grid flex items-center justify-center overflow-hidden select-none"
    >
      {/* Artboard Card */}
      <div
        className="relative border border-[#3C4A41] overflow-hidden"
        style={{
          width: dims.width,
          height: dims.height,
          backgroundColor: colors.frameBg,
          borderRadius: isFullBleed ? 0 : design.borderRadius,
          transform: `scale(${displayScale})`,
          transformOrigin: 'center center',
        }}
      >
        <div
          className="relative w-full h-full overflow-hidden flex flex-col"
          style={{ padding: framePad }}
        >
          <div
            onPointerDownCapture={handleMapBoxPointerDownCapture}
            onPointerMove={handleMapBoxPointerMove}
            onPointerUp={handleMapBoxPointerUp}
            onDoubleClick={handleMapBoxDoubleClick}
            className={`relative w-full overflow-hidden shrink-0 ${
              hoverInteractive && tool === 'move' ? 'cursor-pointer' : ''
            }`}
            style={{
              height: mapH,
              borderRadius: isFullBleed ? 0 : Math.max(0, design.borderRadius - 2),
              border:
                details.showFrameBorder && !isFullBleed ? `1px solid ${colors.borders}` : 'none',
            }}
          >
            {/* GPU MapLibre Canvas Host */}
            <div ref={mapHostRef} className="w-full h-full" />

            {/* Cartographic Grid Overlay */}
            {details.showGridOverlay && (
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox={`0 0 ${mapW} ${mapH}`}
                preserveAspectRatio="none"
              >
                {Array.from({ length: Math.floor((mapW - 1) / 64) }, (_, idx) => {
                  const gx = (idx + 1) * 64;
                  return (
                    <line
                      key={`vx-${gx}`}
                      x1={gx}
                      y1={0}
                      x2={gx}
                      y2={mapH}
                      stroke={colors.borders}
                      strokeWidth={0.5}
                      opacity={0.25}
                    />
                  );
                })}
                {Array.from({ length: Math.floor((mapH - 1) / 64) }, (_, idx) => {
                  const gy = (idx + 1) * 64;
                  return (
                    <line
                      key={`hy-${gy}`}
                      x1={0}
                      y1={gy}
                      x2={mapW}
                      y2={gy}
                      stroke={colors.borders}
                      strokeWidth={0.5}
                      opacity={0.25}
                    />
                  );
                })}
              </svg>
            )}

            {/* Figma Overlay Vector Canvas */}
            <canvas
              ref={overlayCanvasRef}
              onPointerDown={handleArtboardPointerDown}
              onPointerMove={handleArtboardPointerMove}
              onPointerUp={handleArtboardPointerUp}
              onDoubleClick={() => {
                if (tool === 'pen' && activePenPoints.length >= 2) {
                  commitPenPath(false);
                }
              }}
              className={`absolute inset-0 w-full h-full ${
                isDrawingTool ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'
              }`}
            />

            {/* Cartographic Overlays */}
            {details.showTitleCard && !isPosterFooter && (details.title || details.subtitle) && (
              <div
                className="absolute top-4 left-4 pointer-events-none px-4 py-2.5 rounded-lg border"
                style={{
                  backgroundColor: colors.frameBg,
                  borderColor: colors.borders,
                  color: colors.labels,
                  opacity: 0.92,
                }}
              >
                <div className="font-display font-bold text-base tracking-wide">
                  {details.title.toUpperCase()}
                </div>
                {details.subtitle && (
                  <div className="font-mono text-[13px] opacity-75 mt-0.5">
                    {details.subtitle}
                  </div>
                )}
              </div>
            )}

            {details.showCompass && (
              <div
                className="absolute top-4 right-4 pointer-events-none flex flex-col items-center opacity-85"
                style={{ color: colors.labels }}
              >
                <span className="text-[12px] font-bold leading-none mb-0.5">N</span>
                <svg width="28" height="28" viewBox="0 0 32 32">
                  <circle cx="16" cy="16" r="14" fill="none" stroke="currentColor" strokeWidth="1.3" />
                  <polygon points="16,4 20,21 16,17.5 12,21" fill="currentColor" />
                </svg>
              </div>
            )}

            {details.showScaleBar && (
              <div
                className="absolute bottom-4 left-4 pointer-events-none opacity-85"
                style={{ color: colors.labels }}
              >
                <div className="font-mono text-[12px] mb-1">
                  {estimateScaleLabel(viewport.zoom, viewport.centerLat)}
                </div>
                <div
                  className="w-20 h-1.5 border-x-[1.5px] border-b-[1.5px]"
                  style={{ borderColor: colors.labels }}
                />
              </div>
            )}

            {details.showAttribution && (
              <div
                className="absolute bottom-3 right-3 pointer-events-none text-[12px] opacity-65"
                style={{ color: colors.labels }}
              >
                © OpenStreetMap contributors
              </div>
            )}
          </div>

          {isPosterFooter && (
            <div
              className="w-full flex flex-col items-center justify-center shrink-0 pointer-events-none"
              style={{ height: footerH, color: colors.labels }}
            >
              <div className="font-display font-bold text-[22px] tracking-[0.2em] leading-tight">
                {(details.title || 'CITY MAP').toUpperCase()}
              </div>
              <div className="font-mono text-[13px] opacity-70 mt-1">
                {details.subtitle ||
                  `${viewport.centerLat.toFixed(2)}° N · ${viewport.centerLon.toFixed(2)}° E`}
              </div>
            </div>
          )}
        </div>

        {!mapLoaded && (
          <div className="absolute inset-0 bg-[#0E1510]/92 flex flex-col items-center justify-center gap-3 z-10">
            <div className="w-7 h-7 border-2 border-[#3C4A41] border-t-[#16C784] rounded-full animate-spin" />
            <div className="text-[13px] text-[#BBCABE] font-medium">
              Streaming GPU vector map tiles...
            </div>
          </div>
        )}
      </div>

      {/* Icon-Only Pen Finish / Selected Quick Actions */}
      {animationPickMode && (
        <div className="absolute top-3.5 left-1/2 -translate-x-1/2 z-20 bg-[#16C784] text-[#003822] rounded-full px-3.5 py-1 text-[13px] font-semibold pointer-events-none">
          {animationPickMode === 'route-point'
            ? 'Click on map to add route stop'
            : animationPickMode === 'country'
              ? 'Click any country on map to highlight'
              : 'Click on map to place animated pin'}
        </div>
      )}
      {((tool === 'pen' && activePenPoints.length >= 2) || selectedAnn) && (
        <div className="absolute top-3.5 left-1/2 -translate-x-1/2 z-20 bg-[#161D18] border border-[#3C4A41] rounded-[12px] p-1 flex items-center gap-1">
          {tool === 'pen' && activePenPoints.length >= 2 ? (
            <>
              {activePenPoints.length >= 3 && (
                <button
                  type="button"
                  onClick={() => commitPenPath(true)}
                  title="Close Shape with Fill & Stroke"
                  className="w-8 h-8 rounded-[8px] flex items-center justify-center bg-[#16C784] text-[#003822] hover:bg-[#27E39A] transition-colors duration-[120ms] ease-out cursor-pointer"
                >
                  <Hexagon className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => commitPenPath(false)}
                title="Finish Open Path (Enter)"
                className="w-8 h-8 rounded-[8px] flex items-center justify-center bg-[#242C27] text-[#DCE5DC] border border-[#3C4A41] hover:bg-[#2F3731] transition-colors duration-[120ms] ease-out cursor-pointer"
              >
                <Check className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setActivePenPoints([])}
                title="Cancel Path (Esc)"
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#BBCABE] hover:text-[#DCE5DC] hover:bg-[#242C27] transition-colors duration-[120ms] ease-out cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          ) : selectedAnn ? (
            <>
              {onOpenDesignTab && (
                <button
                  type="button"
                  onClick={onOpenDesignTab}
                  title="Edit Fill & Stroke in Design"
                  className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#BBCABE] hover:text-[#DCE5DC] hover:bg-[#242C27] transition-colors duration-[120ms] ease-out cursor-pointer"
                >
                  <PenTool className="w-4 h-4" />
                </button>
              )}
              {selectedAnn.kind === 'path' &&
                selectedAnn.points.length === 2 &&
                selectedAnn.controlPoint && (
                  <button
                    type="button"
                    onClick={() => onUpdateAnnotation(selectedAnn.id, { controlPoint: null })}
                    title="Straighten Curve"
                    className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#BBCABE] hover:text-[#DCE5DC] hover:bg-[#242C27] transition-colors duration-[120ms] ease-out cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                )}
              <button
                type="button"
                onClick={() => onDeleteAnnotation(selectedAnn.id)}
                title="Delete Selected (Del)"
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-rose-400 hover:bg-rose-500/15 transition-colors duration-[120ms] ease-out cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          ) : null}
        </div>
      )}

      {/* Inline Text Prompt */}
      {textModalPos && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 bg-[#161D18] border border-[#3C4A41] rounded-[12px] px-3.5 py-2.5 flex items-center gap-2">
          <input
            type="text"
            autoFocus
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && draftText.trim()) {
                const tAnn: MapAnnotation = {
                  id: `text-${Date.now()}`,
                  kind: 'text',
                  lon: textModalPos.lon,
                  lat: textModalPos.lat,
                  text: draftText.trim(),
                  color: toolStyle.color,
                  fontSize: 16,
                  blendMode: toolStyle.blendMode,
                };
                onAddAnnotation(tAnn);
                onSelectAnnotation(tAnn.id);
                setTextModalPos(null);
              }
            }}
            className="bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2.5 py-1 text-[13px] text-[#DCE5DC] focus:outline-none focus:border-[#16C784] w-48"
          />
          <button
            type="button"
            onClick={() => {
              if (!draftText.trim()) return;
              const tAnn: MapAnnotation = {
                id: `text-${Date.now()}`,
                kind: 'text',
                lon: textModalPos.lon,
                lat: textModalPos.lat,
                text: draftText.trim(),
                color: toolStyle.color,
                fontSize: 16,
                blendMode: toolStyle.blendMode,
              };
              onAddAnnotation(tAnn);
              onSelectAnnotation(tAnn.id);
              setTextModalPos(null);
            }}
            className="px-2.5 py-1 rounded-[8px] bg-[#16C784] text-[#003822] hover:bg-[#27E39A] text-[13px] font-semibold transition-colors duration-[120ms] ease-out cursor-pointer"
          >
            Place
          </button>
          <button
            type="button"
            onClick={() => setTextModalPos(null)}
            className="p-1 rounded-[8px] text-[#859489] hover:text-[#DCE5DC] hover:bg-[#242C27] transition-colors duration-[120ms] ease-out cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Right Floating Map Controls */}
      <div className="absolute right-4 top-4 z-20 flex flex-col gap-1 bg-[#161D18] border border-[#3C4A41] rounded-[12px] p-1.5">
        <button
          type="button"
          onClick={onToggleMode}
          title={mode === '3d' ? 'Switch to 2D Flat Map' : 'Switch to 3D Buildings & Globe'}
          className={`w-9 h-9 rounded-[8px] flex items-center justify-center text-[13px] font-mono font-semibold transition-colors duration-[120ms] ease-out cursor-pointer ${
            mode === '3d'
              ? 'bg-[#16C784] text-[#003822]'
              : 'text-[#BBCABE] hover:bg-[#242C27] hover:text-[#DCE5DC]'
          }`}
        >
          {mode === '3d' ? '3D' : '2D'}
        </button>

        <div className="h-px bg-[#3C4A41] mx-1 my-0.5" />

        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
          title="Zoom In"
          className="w-9 h-9 rounded-[8px] flex items-center justify-center text-[#BBCABE] hover:bg-[#242C27] hover:text-[#DCE5DC] transition-colors duration-[120ms] ease-out cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
          title="Zoom Out"
          className="w-9 h-9 rounded-[8px] flex items-center justify-center text-[#BBCABE] hover:bg-[#242C27] hover:text-[#DCE5DC] transition-colors duration-[120ms] ease-out cursor-pointer"
        >
          <Minus className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            const map = mapRef.current;
            if (!map) return;
            map.easeTo({ zoom: Math.max(14.5, map.getZoom()), duration: 450 });
          }}
          title="Zoom to Street & Alley Detail"
          className="w-9 h-9 rounded-[8px] flex items-center justify-center text-[#BBCABE] hover:bg-[#242C27] hover:text-[#DCE5DC] transition-colors duration-[120ms] ease-out cursor-pointer"
        >
          <LocateFixed className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onResetView}
          title="Reset View"
          className="w-9 h-9 rounded-[8px] flex items-center justify-center text-[#BBCABE] hover:bg-[#242C27] hover:text-[#DCE5DC] transition-colors duration-[120ms] ease-out cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onFlyToWorld}
          title="World View"
          className="w-9 h-9 rounded-[8px] flex items-center justify-center text-[#BBCABE] hover:bg-[#242C27] hover:text-[#DCE5DC] transition-colors duration-[120ms] ease-out cursor-pointer"
        >
          <Globe className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom Floating Icon-Only Drawing Toolbar */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 bg-[#161D18] border border-[#3C4A41] rounded-[12px] px-2 py-1.5 flex items-center gap-1">
        {/* Move / Select */}
        <button
          type="button"
          onClick={() => {
            if (tool === 'pen' && activePenPoints.length >= 2) commitPenPath(false);
            else setActivePenPoints([]);
            setOpenMenu(null);
            onChangeTool('move');
          }}
          title="Move / Select & Pan Map (V)"
          className={`w-9 h-9 rounded-[8px] flex items-center justify-center transition-colors duration-[120ms] ease-out cursor-pointer ${
            tool === 'move'
              ? 'bg-[#16C784] text-[#003822]'
              : 'text-[#BBCABE] hover:bg-[#242C27] hover:text-[#DCE5DC]'
          }`}
        >
          <MousePointer2 className="w-4 h-4" />
        </button>

        {/* Hand / Pure Pan */}
        <button
          type="button"
          onClick={() => {
            if (tool === 'pen' && activePenPoints.length >= 2) commitPenPath(false);
            else setActivePenPoints([]);
            setOpenMenu(null);
            onChangeTool('hand');
          }}
          title="Hand / Pan Map (H)"
          className={`w-9 h-9 rounded-[8px] flex items-center justify-center transition-colors duration-[120ms] ease-out cursor-pointer ${
            tool === 'hand'
              ? 'bg-[#16C784] text-[#003822]'
              : 'text-[#BBCABE] hover:bg-[#242C27] hover:text-[#DCE5DC]'
          }`}
        >
          <Hand className="w-4 h-4" />
        </button>

        {/* Pin */}
        <button
          type="button"
          onClick={() => {
            if (tool === 'pen' && activePenPoints.length >= 2) commitPenPath(false);
            else setActivePenPoints([]);
            setOpenMenu(null);
            onChangeTool('pin');
          }}
          title="Drop Marker Pin"
          className={`w-9 h-9 rounded-[8px] flex items-center justify-center transition-colors duration-[120ms] ease-out cursor-pointer ${
            tool === 'pin'
              ? 'bg-[#16C784] text-[#003822]'
              : 'text-[#BBCABE] hover:bg-[#242C27] hover:text-[#DCE5DC]'
          }`}
        >
          <MapPin className="w-4 h-4" />
        </button>

        {/* Shape / Line / Arrow Split Dropdown Group */}
        <div className="relative flex items-center">
          <div className="flex items-center rounded-[8px] overflow-hidden">
            <button
              type="button"
              onClick={() => {
                if (tool === 'pen' && activePenPoints.length >= 2) commitPenPath(false);
                else setActivePenPoints([]);
                setOpenMenu(null);
                onChangeTool(lastShapeTool);
              }}
              title="Shapes, Line & Arrow (R / L / Shift+L / O)"
              className={`w-9 h-9 flex items-center justify-center transition-colors duration-[120ms] ease-out cursor-pointer ${
                isShapeGroupActive
                  ? 'bg-[#16C784] text-[#003822]'
                  : 'text-[#BBCABE] hover:bg-[#242C27] hover:text-[#DCE5DC]'
              }`}
            >
              <ShapeToolIcon
                tool={isShapeGroupActive ? (tool as ShapeDropdownTool) : lastShapeTool}
                className="w-4 h-4"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenMenu((prev) => (prev === 'shapes' ? null : 'shapes'));
              }}
              title="More Shapes & Line Tools"
              aria-label="Open shapes menu"
              className={`w-5 h-9 flex items-center justify-center border-l transition-colors duration-[120ms] ease-out cursor-pointer ${
                openMenu === 'shapes'
                  ? 'bg-[#242C27] text-[#DCE5DC] border-[#3C4A41]'
                  : isShapeGroupActive
                  ? 'bg-[#16C784]/15 text-[#47E49E] border-[#16C784]/40 hover:bg-[#242C27]'
                  : 'text-[#859489] border-transparent hover:bg-[#242C27] hover:text-[#DCE5DC]'
              }`}
            >
              <ChevronDown className="w-3 h-3" />
            </button>
          </div>

          {openMenu === 'shapes' && (
            <div className="absolute bottom-full left-0 mb-2.5 w-48 bg-[#161D18] border border-[#3C4A41] rounded-[12px] p-1.5 z-30 flex flex-col gap-0.5">
              {shapeMenuItems.map((item) => {
                const active = tool === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      lineClickPendingRef.current = false;
                      setShapeDraft(null);
                      setLastShapeTool(item.id);
                      onChangeTool(item.id);
                      setOpenMenu(null);
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-[8px] flex items-center justify-between text-[13px] font-medium transition-colors duration-[120ms] ease-out cursor-pointer ${
                      active
                        ? 'bg-[#16C784] text-[#003822] font-semibold'
                        : 'text-[#DCE5DC] hover:bg-[#242C27]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <ShapeToolIcon tool={item.id} className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.shortcut && (
                      <span
                        className={`font-mono text-[13px] ${
                          active ? 'text-[#003822]/80' : 'text-[#859489]'
                        }`}
                      >
                        {item.shortcut}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Pen (Curvature) & Pencil Split Dropdown Group */}
        <div className="relative flex items-center">
          <div className="flex items-center rounded-[8px] overflow-hidden">
            <button
              type="button"
              onClick={() => {
                lineClickPendingRef.current = false;
                setShapeDraft(null);
                setOpenMenu(null);
                onChangeToolStyle({ smoothCurve: true });
                onChangeTool(lastPenTool);
              }}
              title="Pen (Curvature) & Pencil (P / Shift+P)"
              className={`w-9 h-9 flex items-center justify-center transition-colors duration-[120ms] ease-out cursor-pointer ${
                isPenGroupActive
                  ? 'bg-[#16C784] text-[#003822]'
                  : 'text-[#BBCABE] hover:bg-[#242C27] hover:text-[#DCE5DC]'
              }`}
            >
              {(isPenGroupActive ? tool === 'pencil' : lastPenTool === 'pencil') ? (
                <Pencil className="w-4 h-4" />
              ) : (
                <PenTool className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenMenu((prev) => (prev === 'pen' ? null : 'pen'));
              }}
              title="More Pen & Pencil Tools"
              aria-label="Open pen menu"
              className={`w-5 h-9 flex items-center justify-center border-l transition-colors duration-[120ms] ease-out cursor-pointer ${
                openMenu === 'pen'
                  ? 'bg-[#242C27] text-[#DCE5DC] border-[#3C4A41]'
                  : isPenGroupActive
                  ? 'bg-[#16C784]/15 text-[#47E49E] border-[#16C784]/40 hover:bg-[#242C27]'
                  : 'text-[#859489] border-transparent hover:bg-[#242C27] hover:text-[#DCE5DC]'
              }`}
            >
              <ChevronDown className="w-3 h-3" />
            </button>
          </div>

          {openMenu === 'pen' && (
            <div className="absolute bottom-full left-0 mb-2.5 w-52 bg-[#161D18] border border-[#3C4A41] rounded-[12px] p-1.5 z-30 flex flex-col gap-0.5">
              <button
                type="button"
                onClick={() => {
                  onChangeToolStyle({ smoothCurve: true });
                  setLastPenTool('pen');
                  onChangeTool('pen');
                  setOpenMenu(null);
                }}
                className={`w-full px-2.5 py-1.5 rounded-[8px] flex items-center justify-between text-[13px] font-medium transition-colors duration-[120ms] ease-out cursor-pointer ${
                  tool === 'pen'
                    ? 'bg-[#16C784] text-[#003822] font-semibold'
                    : 'text-[#DCE5DC] hover:bg-[#242C27]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <PenTool className="w-4 h-4 shrink-0" />
                  <span>Pen (Curvature)</span>
                </span>
                <span
                  className={`font-mono text-[13px] ${
                    tool === 'pen' ? 'text-[#003822]/80' : 'text-[#859489]'
                  }`}
                >
                  P
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeToolStyle({ smoothCurve: true });
                  setLastPenTool('pencil');
                  onChangeTool('pencil');
                  setOpenMenu(null);
                }}
                className={`w-full px-2.5 py-1.5 rounded-[8px] flex items-center justify-between text-[13px] font-medium transition-colors duration-[120ms] ease-out cursor-pointer ${
                  tool === 'pencil'
                    ? 'bg-[#16C784] text-[#003822] font-semibold'
                    : 'text-[#DCE5DC] hover:bg-[#242C27]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Pencil className="w-4 h-4 shrink-0" />
                  <span>Pencil</span>
                </span>
                <span
                  className={`font-mono text-[13px] ${
                    tool === 'pencil' ? 'text-[#003822]/80' : 'text-[#859489]'
                  }`}
                >
                  Shift+P
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Text */}
        <button
          type="button"
          onClick={() => {
            if (tool === 'pen' && activePenPoints.length >= 2) commitPenPath(false);
            else setActivePenPoints([]);
            setOpenMenu(null);
            onChangeTool('text');
          }}
          title="Add Vector Text (T)"
          className={`w-9 h-9 rounded-[8px] flex items-center justify-center transition-colors duration-[120ms] ease-out cursor-pointer ${
            tool === 'text'
              ? 'bg-[#16C784] text-[#003822]'
              : 'text-[#BBCABE] hover:bg-[#242C27] hover:text-[#DCE5DC]'
          }`}
        >
          <Type className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-[#3C4A41] mx-1" />

        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#BBCABE] hover:bg-[#242C27] hover:text-[#DCE5DC] disabled:opacity-30 transition-colors duration-[120ms] ease-out cursor-pointer"
        >
          <Undo2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (Ctrl+Shift+Z)"
          className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#BBCABE] hover:bg-[#242C27] hover:text-[#DCE5DC] disabled:opacity-30 transition-colors duration-[120ms] ease-out cursor-pointer"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-[#3C4A41] mx-1" />

        <div className="px-2.5 text-[13px] font-mono tabular-nums text-[#BBCABE] whitespace-nowrap">
          {estimateScaleLabel(viewport.zoom, viewport.centerLat)}
        </div>
      </div>
    </main>
  );
}
