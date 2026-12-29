import React, { useCallback, useEffect, useRef, useState } from 'react';
/* The studio is brought in as it was; its brush cursor reads the canvas position while drawing. */
/* eslint-disable react-hooks/refs */
import {
  FolderUp,
  Loader2,
  Maximize2,
  Redo2,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { pressmarkHidden } from '../visible';
import {
  BrushTool,
  CanvasBackdrop,
  PipelineOutput,
  StickerItem,
  WorkspaceView,
} from '../engine/types';

interface CanvasWorkspaceProps {
  view: WorkspaceView;
  activeItem: StickerItem | null;
  processed: PipelineOutput | null;
  isStale: boolean;
  processing: boolean;
  backdrop: CanvasBackdrop;
  onBackdropChange: (b: CanvasBackdrop) => void;
  showOriginal: boolean;
  onToggleOriginal: (val: boolean) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  brushTool: BrushTool;
  onClearBrushTool: () => void;
  brushSize: number;
  brushHardness: number;
  onApplyBrushStroke: (nextMask: Uint8Array) => void;
  onSamplePoint: (normX: number, normY: number, tool: 'sample-flood' | 'sample-key') => void;
  onFilesDropped: (files: FileList | File[]) => void;
}

export const CanvasWorkspace: React.FC<CanvasWorkspaceProps> = ({
  view,
  activeItem,
  processed,
  isStale,
  processing,
  backdrop,
  onBackdropChange,
  showOriginal,
  onToggleOriginal,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  brushTool,
  onClearBrushTool,
  brushSize,
  brushHardness,
  onApplyBrushStroke,
  onSamplePoint,
  onFilesDropped,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const processedCanvasRef = useRef<HTMLCanvasElement>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);

  const panStartRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const isPaintingRef = useRef(false);
  const strokeMaskRef = useRef<Uint8Array | null>(null);
  const lastBrushPtRef = useRef<{ x: number; y: number } | null>(null);

  const activeProcessed = !isStale ? processed : null;
  const displayW = activeProcessed?.width || activeItem?.previewWidth || 0;
  const displayH = activeProcessed?.height || activeItem?.previewHeight || 0;
  const padX = activeProcessed?.padX || 0;
  const padY = activeProcessed?.padY || 0;

  // Draw processed pixels onto canvas — clear immediately when switching items so old sticker NEVER flashes
  useEffect(() => {
    const canvas = processedCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (!activeProcessed) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    canvas.width = activeProcessed.width;
    canvas.height = activeProcessed.height;
    ctx.clearRect(0, 0, activeProcessed.width, activeProcessed.height);
    const imgData = new ImageData(
      new Uint8ClampedArray(activeProcessed.pixels),
      activeProcessed.width,
      activeProcessed.height
    );
    ctx.putImageData(imgData, 0, 0);
  }, [activeProcessed]);

  // Draw original preview aligned with the processed sticker's padding so before/after matches 1:1
  useEffect(() => {
    const w = displayW || activeItem?.previewWidth || 0;
    const h = displayH || activeItem?.previewHeight || 0;
    if (!activeItem || w === 0 || h === 0) return;

    const imgData = new ImageData(
      new Uint8ClampedArray(activeItem.previewPixels),
      activeItem.previewWidth,
      activeItem.previewHeight
    );

    const canvas = originalCanvasRef.current;
    if (!canvas) return;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    ctx.putImageData(imgData, padX, padY);
  }, [activeItem, displayW, displayH, padX, padY]);

  // Clear temporary brush overlay whenever mask updates
  useEffect(() => {
    const ov = overlayCanvasRef.current;
    if (!ov) return;
    ov.width = displayW || 1;
    ov.height = displayH || 1;
    const ctx = ov.getContext('2d');
    ctx?.clearRect(0, 0, ov.width, ov.height);
  }, [activeItem?.manualMask, displayW, displayH]);

  const fitToCanvas = useCallback(() => {
    const el = containerRef.current;
    if (!el || !displayW || !displayH) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const rect = el.getBoundingClientRect();
    const availW = Math.max(120, rect.width - 96);
    const availH = Math.max(120, rect.height - 96);
    const fit = Math.min(availW / displayW, availH / displayH, 1.35);
    setZoom(Math.max(0.15, Math.round(fit * 100) / 100));
    setPan({ x: 0, y: 0 });
  }, [displayW, displayH]);

  // Auto-fit when switching active item
  useEffect(() => {
    if (activeItem && displayW > 0) {
      fitToCanvas();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeItem?.id]);

  // Space bar panning shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pressmarkHidden()) return;
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) {
        e.preventDefault();
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
        setIsPanning(false);
        panStartRef.current = null;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Coordinate mapping from screen pointer to source-preview pixels
  const clientToStageCoords = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2 + pan.x;
    const cy = rect.top + rect.height / 2 + pan.y;
    const stageX = (clientX - cx) / zoom + displayW / 2;
    const stageY = (clientY - cy) / zoom + displayH / 2;
    const imgX = stageX - padX;
    const imgY = stageY - padY;
    return { stageX, stageY, imgX, imgY };
  };

  const paintDab = (mask: Uint8Array, cx: number, cy: number, mode: 'restore' | 'erase') => {
    if (!activeItem) return;
    const w = activeItem.previewWidth;
    const h = activeItem.previewHeight;
    const radius = Math.max(2, brushSize / 2);
    const hardness = Math.max(0.1, Math.min(1, brushHardness / 100));
    const innerR = radius * hardness * 0.85;
    const targetVal = mode === 'restore' ? 255 : 0;

    const x0 = Math.max(0, Math.floor(cx - radius));
    const x1 = Math.min(w - 1, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius));
    const y1 = Math.min(h - 1, Math.ceil(cy + radius));

    const ov = overlayCanvasRef.current;
    const oCtx = ov?.getContext('2d');
    if (oCtx) {
      oCtx.fillStyle = mode === 'restore' ? 'rgba(159, 180, 133, 0.35)' : 'rgba(204, 98, 72, 0.42)';
      oCtx.beginPath();
      oCtx.arc(cx + padX, cy + padY, radius, 0, Math.PI * 2);
      oCtx.fill();
    }

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > radius) continue;
        const falloff =
          d <= innerR ? 1 : 1 - (d - innerR) / Math.max(0.001, radius - innerR);
        const idx = y * w + x;
        const curr = mask[idx];
        mask[idx] = Math.round(curr + (targetVal - curr) * Math.max(0.18, falloff));
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeItem || view === 'sheet') return;

    // Middle mouse or Space+drag pans the canvas
    if (e.button === 1 || spacePressed) {
      e.preventDefault();
      setIsPanning(true);
      panStartRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    const coords = clientToStageCoords(e.clientX, e.clientY);
    if (!coords) return;

    if (brushTool === 'sample-flood' || brushTool === 'sample-key') {
      const nx = coords.imgX / activeItem.previewWidth;
      const ny = coords.imgY / activeItem.previewHeight;
      if (nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1) {
        onSamplePoint(nx, ny, brushTool);
      }
      return;
    }

    if ((brushTool === 'restore' || brushTool === 'erase') && view === 'studio' && !showOriginal) {
      e.preventDefault();
      isPaintingRef.current = true;
      const copy = new Uint8Array(activeItem.manualMask);
      strokeMaskRef.current = copy;
      lastBrushPtRef.current = { x: coords.imgX, y: coords.imgY };
      paintDab(copy, coords.imgX, coords.imgY, brushTool);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // Default left drag pans smoothly
    setIsPanning(true);
    panStartRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (el) {
      const r = el.getBoundingClientRect();
      setCursorPos({ x: e.clientX - r.left, y: e.clientY - r.top });
    }

    if (isPanning && panStartRef.current) {
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      setPan({ x: panStartRef.current.px + dx, y: panStartRef.current.py + dy });
      return;
    }

    if (isPaintingRef.current && strokeMaskRef.current && (brushTool === 'restore' || brushTool === 'erase')) {
      const coords = clientToStageCoords(e.clientX, e.clientY);
      if (!coords || !lastBrushPtRef.current) return;
      const prev = lastBrushPtRef.current;
      const dist = Math.hypot(coords.imgX - prev.x, coords.imgY - prev.y);
      const step = Math.max(2, brushSize * 0.22);
      const steps = Math.max(1, Math.ceil(dist / step));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        paintDab(
          strokeMaskRef.current,
          prev.x + (coords.imgX - prev.x) * t,
          prev.y + (coords.imgY - prev.y) * t,
          brushTool
        );
      }
      lastBrushPtRef.current = { x: coords.imgX, y: coords.imgY };
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPanning) {
      setIsPanning(false);
      panStartRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
    if (isPaintingRef.current && strokeMaskRef.current) {
      isPaintingRef.current = false;
      const finished = strokeMaskRef.current;
      strokeMaskRef.current = null;
      lastBrushPtRef.current = null;
      onApplyBrushStroke(finished);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!activeItem || view === 'sheet') return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setZoom((z) => Math.max(0.15, Math.min(4, Math.round(z * factor * 100) / 100)));
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesDropped(e.dataTransfer.files);
    }
  };

  const backdropClass =
    backdrop === 'checkerboard'
      ? 'canvas-checkerboard'
      : backdrop === 'light'
        ? 'canvas-light'
        : 'canvas-dark';

  const cursorStyle =
    spacePressed || isPanning
      ? 'cursor-grabbing'
      : brushTool === 'sample-flood' || brushTool === 'sample-key'
        ? 'cursor-crosshair'
        : (brushTool === 'restore' || brushTool === 'erase') && view === 'studio' && !showOriginal
          ? 'cursor-none'
          : 'cursor-grab';

  return (
    <main
      className="flex-1 min-w-0 relative overflow-hidden rounded-2xl border border-pm-line/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] flex flex-col"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDragOver(false);
      }}
      onDrop={handleDrop}
    >
      {/* Top-Center Floating Studio Capsule (Reference 4) */}
      <div className="floating-capsule absolute top-3 left-1/2 -translate-x-1/2 z-30 rounded-2xl px-2 py-1.5 flex items-center gap-1.5 max-w-[94%] select-none">
        <button
          type="button"
          disabled={!canUndo}
          onClick={onUndo}
          title="Undo (Ctrl+Z)"
          className="p-1.5 rounded-lg text-pm-muted hover:text-pm-text hover:bg-pm-line/[0.06] disabled:opacity-30 cursor-pointer transition-colors"
        >
          <Undo2 className="w-3.5 h-3.5" strokeWidth={1.8} />
        </button>
        <button
          type="button"
          disabled={!canRedo}
          onClick={onRedo}
          title="Redo (Ctrl+Shift+Z)"
          className="p-1.5 rounded-lg text-pm-muted hover:text-pm-text hover:bg-pm-line/[0.06] disabled:opacity-30 cursor-pointer transition-colors"
        >
          <Redo2 className="w-3.5 h-3.5" strokeWidth={1.8} />
        </button>

        {activeItem && view === 'studio' && (
          <>
            <span className="h-4 w-px bg-pm-line/[0.08] mx-0.5" />
            <div className="input-well flex items-center p-0.5 rounded-xl">
              <button
                type="button"
                onClick={() => onToggleOriginal(false)}
                className={`px-2.5 py-1 text-[10.5px] font-semibold rounded-lg cursor-pointer whitespace-nowrap transition-all ${
                  !showOriginal
                    ? 'bg-pm-accent text-pm-accent-ink shadow-sm'
                    : 'text-pm-muted hover:text-pm-text'
                }`}
              >
                Sticker
              </button>
              <button
                type="button"
                onClick={() => onToggleOriginal(true)}
                className={`px-2.5 py-1 text-[10.5px] font-semibold rounded-lg cursor-pointer whitespace-nowrap transition-all ${
                  showOriginal
                    ? 'bg-pm-elevated text-pm-text shadow-sm'
                    : 'text-pm-muted hover:text-pm-text'
                }`}
              >
                Original
              </button>
            </div>
          </>
        )}

        {activeItem && (
          <div className="hidden lg:flex items-center gap-1.5 pl-2 pr-1 border-l border-pm-line/[0.08] text-[11px] text-pm-muted truncate">
            <span className="text-pm-text font-medium truncate max-w-[160px]">
              {activeItem.name}
            </span>
            <span aria-hidden="true" className="text-pm-dim">·</span>
            <span className="font-mono tabular-nums whitespace-nowrap text-[10.5px]">
              {activeItem.originalWidth}×{activeItem.originalHeight}
            </span>
            {processing && (
              <Loader2 className="w-3.5 h-3.5 text-pm-accent animate-spin shrink-0 ml-0.5" strokeWidth={2} />
            )}
          </div>
        )}
      </div>

      {/* Main Interactive Viewport */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          setCursorPos(null);
        }}
        onWheel={handleWheel}
        className={`flex-1 relative overflow-hidden flex items-center justify-center ${backdropClass} ${
          activeItem ? cursorStyle : ''
        }`}
      >
        {!activeItem ? (
          <div className="floating-panel max-w-xs w-full mx-6 p-7 rounded-2xl text-center space-y-5">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-pm-accent/15 border border-pm-accent/30 flex items-center justify-center shadow-[0_8px_24px_color-mix(in_srgb,_var(--pm-accent)_20%,_transparent)]">
              <FolderUp className="w-5 h-5 text-pm-accent" strokeWidth={1.8} />
            </div>
            <div className="space-y-1">
              <h1 className="text-[17px] font-semibold tracking-tight text-pm-text">
                Pressmark Studio
              </h1>
              <p className="text-[12px] text-pm-muted">
                Drop PNG or JPG artwork to start
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-2.5 px-4 rounded-xl bg-pm-accent text-pm-accent-ink text-[12.5px] font-semibold hover:bg-pm-accent-hover shadow-[0_8px_22px_color-mix(in_srgb,_var(--pm-accent)_34%,_transparent)] transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <FolderUp className="w-4 h-4" strokeWidth={1.8} />
              Upload PNG / JPG
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,image/png,image/jpeg"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  onFilesDropped(e.target.files);
                  e.target.value = '';
                }
              }}
            />
          </div>
        ) : (
          <div
            className="relative shrink-0"
            style={{
              width: displayW,
              height: displayH,
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
            }}
          >
            {/* Processed sticker canvas */}
            <canvas
              ref={processedCanvasRef}
              className={`block w-full h-full ${showOriginal || isStale ? 'invisible' : 'visible'}`}
            />

            {/* Original artwork aligned to exact same frame */}
            <canvas
              ref={originalCanvasRef}
              className={`block w-full h-full absolute inset-0 pointer-events-none ${
                showOriginal || isStale ? 'visible' : 'invisible'
              }`}
            />

            {/* Temporary brush feedback overlay */}
            <canvas
              ref={overlayCanvasRef}
              className="block w-full h-full absolute inset-0 pointer-events-none"
            />
          </div>
        )}

        {/* Live circular brush cursor */}
        {cursorPos &&
          activeItem &&
          view === 'studio' &&
          !showOriginal &&
          !spacePressed &&
          (brushTool === 'restore' || brushTool === 'erase') && (
            <div
              className="pointer-events-none fixed z-30 rounded-full border"
              style={{
                left: (containerRef.current?.getBoundingClientRect().left ?? 0) + cursorPos.x,
                top: (containerRef.current?.getBoundingClientRect().top ?? 0) + cursorPos.y,
                width: Math.max(8, brushSize * zoom),
                height: Math.max(8, brushSize * zoom),
                transform: 'translate(-50%, -50%)',
                borderColor: brushTool === 'restore' ? '#4ade80' : 'var(--pm-accent)',
                backgroundColor:
                  brushTool === 'restore'
                    ? 'rgba(74, 222, 128, 0.12)'
                    : 'color-mix(in srgb, var(--pm-accent) 14%, transparent)',
              }}
            />
          )}

        {/* Drag-and-drop highlight veil */}
        {isDragOver && (
          <div className="absolute inset-0 bg-pm-well/80 backdrop-blur-sm border-2 border-dashed border-pm-accent rounded-2xl flex items-center justify-center z-40 pointer-events-none">
            <div className="text-center space-y-1">
              <div className="text-[15px] font-semibold text-pm-accent">Drop PNG or JPG files</div>
              <div className="text-[12px] text-pm-muted">
                Added non-destructively to your studio queue
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom-Center Floating Zoom & Backdrop Capsule (Reference 1) */}
      <div className="floating-capsule absolute bottom-3.5 left-1/2 -translate-x-1/2 z-30 rounded-2xl px-2.5 py-1.5 flex items-center gap-2 select-none">
        <div className="flex items-center gap-1.5" title="Preview background">
          {(
            [
              { id: 'checkerboard', label: 'Transparency' },
              { id: 'dark', label: 'Dark backdrop' },
              { id: 'light', label: 'Light backdrop' },
            ] as Array<{ id: CanvasBackdrop; label: string }>
          ).map((bg) => (
            <button
              key={bg.id}
              type="button"
              aria-label={bg.label}
              title={bg.label}
              onClick={() => onBackdropChange(bg.id)}
              className={`w-4 h-4 rounded-full border cursor-pointer transition-all ${
                backdrop === bg.id
                  ? 'border-pm-accent scale-115 ring-2 ring-pm-accent/30'
                  : 'border-pm-line/[0.2] opacity-75 hover:opacity-100'
              } ${
                bg.id === 'checkerboard'
                  ? 'canvas-checkerboard'
                  : bg.id === 'light'
                    ? 'bg-[#eceef2]'
                    : 'bg-[#0b0c0e]'
              }`}
            />
          ))}
        </div>

        <span className="h-4 w-px bg-pm-line/[0.08]" />

        <button
          type="button"
          disabled={!activeItem}
          title="Zoom out"
          onClick={() => setZoom((z) => Math.max(0.15, Math.round((z - 0.15) * 100) / 100))}
          className="p-1 rounded-lg text-pm-muted hover:text-pm-text hover:bg-pm-line/[0.06] disabled:opacity-30 cursor-pointer"
        >
          <ZoomOut className="w-3.5 h-3.5" strokeWidth={1.8} />
        </button>
        <span className="input-well px-2 py-0.5 rounded-lg font-mono tabular-nums text-[11px] font-medium text-pm-text min-w-[46px] text-center">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          disabled={!activeItem}
          title="Zoom in"
          onClick={() => setZoom((z) => Math.min(4, Math.round((z + 0.15) * 100) / 100))}
          className="p-1 rounded-lg text-pm-muted hover:text-pm-text hover:bg-pm-line/[0.06] disabled:opacity-30 cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" strokeWidth={1.8} />
        </button>
        <button
          type="button"
          disabled={!activeItem}
          title="Fit to canvas"
          onClick={fitToCanvas}
          className="p-1 rounded-lg text-pm-muted hover:text-pm-text hover:bg-pm-line/[0.06] disabled:opacity-30 cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.8} />
        </button>
      </div>

      {/* Floating active-brush chip positioned cleanly above zoom capsule */}
      {activeItem && brushTool !== 'none' && (
        <div className="floating-capsule absolute bottom-14 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 pl-3 pr-1.5 py-1 rounded-xl text-[11px] font-semibold text-pm-accent-muted">
          <span className="w-1.5 h-1.5 rounded-full bg-pm-accent" />
          <span>
            {brushTool === 'restore' && 'Keep Brush'}
            {brushTool === 'erase' && 'Erase Brush'}
            {brushTool === 'sample-flood' && 'Pick BG'}
            {brushTool === 'sample-key' && 'Eyedropper'}
          </span>
          <button
            type="button"
            onClick={onClearBrushTool}
            title="Done"
            className="p-0.5 rounded-lg hover:bg-pm-line/[0.08] text-pm-muted hover:text-pm-text cursor-pointer"
          >
            <X className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        </div>
      )}
    </main>
  );
};
