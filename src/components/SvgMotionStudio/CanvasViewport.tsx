'use client';

import React, { useRef, useEffect, useLayoutEffect, useState, useCallback, useMemo } from 'react';
import { Maximize2, ChevronLeft, ChevronRight, Clapperboard, FileImage, Camera } from "@/components/ui/icon-compat";
import { ProjectState, BoundingBox } from './types';
import { computeParentedStylesAtTime, computeElementStylesAtTime, applyComputedStylesToElement } from './animationEngine';
import { flattenElementTree } from './svgParser';
import { MotionTool } from './WorkspaceChrome';
import { sanitizeSvg } from '@/lib/sanitize-svg';

interface CanvasViewportProps {
  project: ProjectState;
  selectedElementId: string | null;
  onSelectElement: (id: string | null) => void;
  showGrid: boolean;
  showRulers: boolean;
  showSafeArea: boolean;
  canvasBg: string;
  onUpdateTransform: (
    elementId: string,
    transform: { x?: number; y?: number; rotation?: number; scaleX?: number; scaleY?: number; originX?: number; originY?: number }
  ) => void;
  onOpenSvgFile: (file: File) => void;
  isRegionCutMode: boolean;
  onCreateImageRegion: (region: BoundingBox) => void;
  onFitToScreenTrigger?: (callback: () => void) => void;
  isLeftCollapsed: boolean;
  onToggleLeftSidebar: () => void;
  isRightCollapsed: boolean;
  onToggleRightSidebar: () => void;
  onRegisterPlaybackRenderer: (renderer: ((time: number) => void) | null) => void;
  activeTool: MotionTool;
  snapping: boolean;
  renderScale: number;
  onAddProjectItem: (itemId: string, time: number) => void;
  onCreateComposition: () => void;
  onOpenArtworkPicker: () => void;
  onPointerInfo: (x: number, y: number, color: string) => void;
  quality: 'Auto' | 'Full' | 'Half' | 'Third' | 'Quarter';
  onQualityChange: (quality: 'Full' | 'Half' | 'Third' | 'Quarter') => void;
  onToggleGrid: () => void;
  onToggleSafeArea: () => void;
  onToggleCheckerboard: () => void;
  onSeek: (time: number) => void;
}

const SvgMarkup = React.memo(function SvgMarkup({
  svgRaw,
  wrapperRef,
  renderScale,
}: {
  svgRaw: string;
  wrapperRef: React.RefObject<HTMLDivElement | null>;
  renderScale: number;
}) {
  // Project SVG can come from uploads or saved projects: sanitize before it goes into innerHTML.
  const safeSvg = useMemo(() => sanitizeSvg(svgRaw), [svgRaw]);

  useLayoutEffect(() => {
    const svg = wrapperRef.current?.querySelector('svg');
    if (!svg) return;
    const scale = Number.isFinite(renderScale) ? Math.min(1, Math.max(0.25, renderScale)) : 1;
    svg.style.width = `${scale * 100}%`;
    svg.style.height = `${scale * 100}%`;
    svg.style.transform = `scale(${1 / scale})`;
    svg.style.transformOrigin = 'top left';
    svg.style.imageRendering = scale < 1 ? 'pixelated' : 'auto';
  }, [renderScale, svgRaw, wrapperRef]);

  return (
    <div
      ref={wrapperRef}
      className="absolute inset-0 w-full h-full select-none"
      dangerouslySetInnerHTML={{ __html: safeSvg }}
    />
  );
});

export const CanvasViewport: React.FC<CanvasViewportProps> = ({
  project,
  selectedElementId,
  onSelectElement,
  showGrid,
  showRulers,
  showSafeArea,
  canvasBg,
  onUpdateTransform,
  onOpenSvgFile,
  isRegionCutMode,
  onCreateImageRegion,
  onFitToScreenTrigger,
  isLeftCollapsed,
  onToggleLeftSidebar,
  isRightCollapsed,
  onToggleRightSidebar,
  onRegisterPlaybackRenderer,
  activeTool,
  snapping,
  renderScale,
  onAddProjectItem,
  onCreateComposition,
  onOpenArtworkPicker,
  onPointerInfo,
  quality,
  onQualityChange,
  onToggleGrid,
  onToggleSafeArea,
  onToggleCheckerboard,
  onSeek,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgWrapperRef = useRef<HTMLDivElement>(null);
  const selectionOverlayRef = useRef<HTMLDivElement>(null);
  const svgNodesRef = useRef<SVGElement[]>([]);

  // Viewport navigation state (Pan & Zoom)
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [panStart, setPanStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Mouse cursor position on canvas (for rulers)
  const [mousePos, setMousePos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isTimeEditing, setIsTimeEditing] = useState(false);
  const [timeDraft, setTimeDraft] = useState(String(project.currentTime));

  // Selected element bounding box on screen
  const [selectionBox, setSelectionBox] = useState<BoundingBox | null>(null);

  // Interaction dragging: 'move' | 'rotate' | 'origin' | 'nw' | 'ne' | 'se' | 'sw' | null
  const [dragMode, setDragMode] = useState<string | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number; initialVal?: any }>({ x: 0, y: 0 });
  const [isSpacePressed, setIsSpacePressed] = useState<boolean>(false);
  const [isFileDragActive, setIsFileDragActive] = useState(false);
  const [regionSelection, setRegionSelection] = useState<BoundingBox | null>(null);
  const regionSelectionRef = useRef<BoundingBox | null>(null);
  const regionStartRef = useRef<{ x: number; y: number } | null>(null);
  const { viewBox } = project.document;
  const { currentTime } = project;
  const elementById = useMemo(
    () => new Map(flattenElementTree(project.elements).map((element) => [element.id, element])),
    [project.elements]
  );
  const animatedElementIds = useMemo(
    () => new Set(project.tracks.map((track) => track.elementId)),
    [project.tracks]
  );
  const soloElementIds = useMemo(
    () => new Set(flattenElementTree(project.elements).filter((element) => element.solo).map((element) => element.id)),
    [project.elements]
  );
  const isSoloVisible = useCallback((elementId: string) => {
    if (soloElementIds.size === 0) return true;
    if (soloElementIds.has(elementId)) return true;
    return Array.from(soloElementIds).some((soloId) => {
      let current = elementById.get(soloId);
      while (current?.parentId) {
        if (current.parentId === elementId) return true;
        current = elementById.get(current.parentId);
      }
      return false;
    });
  }, [elementById, soloElementIds]);

  useLayoutEffect(() => {
    const svgEl = svgWrapperRef.current?.querySelector('svg');
    svgNodesRef.current = svgEl
      ? Array.from(svgEl.querySelectorAll<SVGElement>('[data-mcu-id]'))
      : [];
    svgNodesRef.current.forEach((node) => {
      const elementId = node.getAttribute('data-mcu-id');
      const elementNode = elementId ? elementById.get(elementId) : undefined;
      const inPoint = Number.isFinite(elementNode?.inPoint)
        ? Math.max(0, Math.min(project.document.duration, elementNode?.inPoint ?? 0))
        : 0;
      const outPoint = Number.isFinite(elementNode?.outPoint)
        ? Math.max(inPoint, Math.min(project.document.duration, elementNode?.outPoint ?? project.document.duration))
        : project.document.duration;
      const shouldDisplay = elementNode?.visible !== false
        && isSoloVisible(elementNode?.id ?? '')
        && project.currentTime >= inPoint
        && project.currentTime < outPoint;
      node.style.display = shouldDisplay ? '' : 'none';
      node.style.mixBlendMode = elementNode?.blendMode && elementNode.blendMode !== 'normal'
        ? elementNode.blendMode === 'add' ? 'plus-lighter' : elementNode.blendMode
        : '';
    });
  }, [project, animatedElementIds, elementById, isSoloVisible]);
  const vbW = viewBox?.width || 800;
  const vbH = viewBox?.height || 600;

  // Fit to screen calculation
  const handleFitToScreen = useCallback(() => {
    if (!containerRef.current) return;
    const { clientWidth, clientHeight } = containerRef.current;
    if (!clientWidth || !clientHeight) return;
    const padding = 80;
    const availableW = Math.max(100, clientWidth - padding);
    const availableH = Math.max(100, clientHeight - padding);

    const scaleW = availableW / vbW;
    const scaleH = availableH / vbH;
    const fitScale = Math.min(scaleW, scaleH, 1.5);
    const newPanX = (clientWidth - vbW * fitScale) / 2;
    const newPanY = (clientHeight - vbH * fitScale) / 2;

    setZoom((prev) => (Math.abs(prev - fitScale) < 0.001 ? prev : fitScale));
    setPan((prev) =>
      Math.abs(prev.x - newPanX) < 1 && Math.abs(prev.y - newPanY) < 1
        ? prev
        : { x: newPanX, y: newPanY }
    );
  }, [vbW, vbH]);

  // Register trigger callback without triggering infinite render loop
  useEffect(() => {
    if (onFitToScreenTrigger) {
      onFitToScreenTrigger(handleFitToScreen);
    }
  }, [onFitToScreenTrigger, handleFitToScreen]);

  // Initial fit to screen on mount and when viewBox dimensions change
  const initialFitDoneRef = useRef(false);
  useEffect(() => {
    if (!initialFitDoneRef.current) {
      // Wait until the dashboard's route/layout changes have reached the DOM
      // before measuring. Measuring during the mount frame can use the old
      // workspace width and make the canvas visibly jump when it is corrected.
      const frameId = requestAnimationFrame(() => {
        initialFitDoneRef.current = true;
        handleFitToScreen();
      });
      return () => cancelAnimationFrame(frameId);
    }
  }, [handleFitToScreen]);

  const renderAnimationAtTime = useCallback((time: number) => {
    const animatedStyles = computeParentedStylesAtTime(project.tracks, project.elements, time);
    svgNodesRef.current.forEach((node) => {
      const elementId = node.getAttribute('data-mcu-id');
      if (!elementId) return;

      const elementNode = elementById.get(elementId);
      if (!elementNode) return;

      const inPoint = Number.isFinite(elementNode.inPoint)
        ? Math.max(0, Math.min(project.document.duration, elementNode.inPoint ?? 0))
        : 0;
      const outPoint = Number.isFinite(elementNode.outPoint)
        ? Math.max(inPoint, Math.min(project.document.duration, elementNode.outPoint ?? project.document.duration))
        : project.document.duration;
      const display = elementNode.visible && isSoloVisible(elementId) && time >= inPoint && time < outPoint ? '' : 'none';
      if (node.style.display !== display) node.style.display = display;
      if (display === 'none') return;

      const styles = animatedStyles.get(elementId);
      if (!styles) return;
      applyComputedStylesToElement(node, styles);
    });

    if (selectedElementId && selectionOverlayRef.current) {
      const styles = animatedStyles.get(selectedElementId);
      if (styles?.transformMatrix) {
        selectionOverlayRef.current.style.transform = `matrix(${styles.transformMatrix.join(',')})`;
        selectionOverlayRef.current.style.transformOrigin = '0 0';
      } else if (styles) {
        selectionOverlayRef.current.style.transform =
          `translate(${styles.x}px, ${styles.y}px) rotate(${styles.rotation}deg) ` +
          `scale(${styles.scaleX / 100}, ${styles.scaleY / 100})`;
        selectionOverlayRef.current.style.transformOrigin = `${styles.originX}% ${styles.originY}%`;
      }
    }
  }, [elementById, project.elements, project.tracks, project.document.duration, selectedElementId, isSoloVisible]);

  useLayoutEffect(() => {
    renderAnimationAtTime(currentTime);
  }, [project, currentTime, renderAnimationAtTime]);

  useEffect(() => {
    onRegisterPlaybackRenderer(renderAnimationAtTime);
    renderAnimationAtTime(currentTime);
    return () => onRegisterPlaybackRenderer(null);
  }, [currentTime, onRegisterPlaybackRenderer, renderAnimationAtTime, project.svgRaw]);

  useEffect(() => {
    const frameId = requestAnimationFrame(() => {
      const svgEl = svgWrapperRef.current?.querySelector('svg');
      const activeEl = selectedElementId
        ? (svgEl?.querySelector(`[data-mcu-id="${selectedElementId}"]`) as SVGGraphicsElement | null)
        : null;

      if (!activeEl || typeof activeEl.getBBox !== 'function') {
        setSelectionBox(null);
        return;
      }

      try {
        const bbox = activeEl.getBBox();
        setSelectionBox({ x: bbox.x, y: bbox.y, width: bbox.width, height: bbox.height });
      } catch {
        setSelectionBox(null);
      }
    });

    return () => cancelAnimationFrame(frameId);
  }, [selectedElementId, project.elements, project.svgRaw]);

  // Keyboard navigation & panning (Space key)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && (e.target as HTMLElement).tagName !== 'INPUT') {
        e.preventDefault();
        setIsSpacePressed(true);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
        setIsPanning(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Mouse wheel zoom
  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
      setZoom((z) => Math.max(0.15, Math.min(5.0, z * zoomFactor)));
    } else {
      // Pan with 2-finger trackpad or wheel
      setPan((p) => ({
        x: p.x - e.deltaX,
        y: p.y - e.deltaY,
      }));
    }
  };

  // Canvas Mouse Down: pan or select
  const handleMouseDown = (e: React.MouseEvent) => {
    // Middle click or Space+LeftClick initiates Pan
    if (e.button === 1 || (e.button === 0 && (isSpacePressed || activeTool === 'hand'))) {
      e.preventDefault();
      setIsPanning(true);
      setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
      return;
    }

    if (activeTool === 'zoom' && e.button === 0) {
      setZoom((currentZoom) => Math.min(5, currentZoom * 1.2));
      return;
    }

    if (isRegionCutMode && e.button === 0) {
      e.preventDefault();
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = Math.max(0, Math.min(vbW, (e.clientX - rect.left - pan.x) / zoom));
      const y = Math.max(0, Math.min(vbH, (e.clientY - rect.top - pan.y) / zoom));
      regionStartRef.current = { x, y };
      const selection = { x, y, width: 0, height: 0 };
      regionSelectionRef.current = selection;
      setRegionSelection(selection);
      return;
    }

    // Direct click on SVG element
    const target = e.target as Element;
    const clickedElement = target.closest('[data-mcu-id]');
    if (clickedElement) {
      const elId = clickedElement.getAttribute('data-mcu-id');
      if (elId) {
        onSelectElement(elId);
        if (elId === selectedElementId && ['move', 'rotate', 'scale', 'anchor'].includes(activeTool)) {
          const styles = computeElementStylesAtTime(
            project.tracks,
            elId,
            currentTime,
            elementById.get(elId)?.initialTransform,
            elementById.get(elId)?.initialAppearance
          );
          setDragMode(activeTool === 'anchor' ? 'origin' : activeTool);
          setDragStart({
            x: e.clientX,
            y: e.clientY,
            initialVal: {
              x: styles.x,
              y: styles.y,
              rotation: styles.rotation,
              scaleX: styles.scaleX,
              scaleY: styles.scaleY,
            },
          });
        }
        return;
      }
    }

    // Clicked empty background deselects element
    if (e.button === 0 && !dragMode) {
      onSelectElement(null);
    }
  };

  // Canvas Mouse Move
  const handleMouseMove = (e: React.MouseEvent) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const curX = Math.round((e.clientX - rect.left - pan.x) / zoom);
    const curY = Math.round((e.clientY - rect.top - pan.y) / zoom);
    if (showRulers) {
      setMousePos((prev) => (prev.x === curX && prev.y === curY ? prev : { x: curX, y: curY }));
    }
    const target = e.target instanceof Element ? e.target.closest<SVGElement>('[data-mcu-id]') : null;
    const fill = target ? window.getComputedStyle(target).fill : '—';
    onPointerInfo(curX, curY, fill);

    if (isPanning) {
      setPan({
        x: e.clientX - panStart.x,
        y: e.clientY - panStart.y,
      });
      return;
    }

    if (regionStartRef.current) {
      const start = regionStartRef.current;
      const x = Math.max(0, Math.min(vbW, (e.clientX - rect.left - pan.x) / zoom));
      const y = Math.max(0, Math.min(vbH, (e.clientY - rect.top - pan.y) / zoom));
      const selection = {
        x: Math.min(start.x, x),
        y: Math.min(start.y, y),
        width: Math.abs(x - start.x),
        height: Math.abs(y - start.y),
      };
      regionSelectionRef.current = selection;
      setRegionSelection(selection);
      return;
    }

    // Handle Direct Manipulation of Selected Element on Canvas
    if (dragMode && selectedElementId) {
      const deltaX = (e.clientX - dragStart.x) / zoom;
      const deltaY = (e.clientY - dragStart.y) / zoom;

      if (dragMode === 'move') {
        const initX = dragStart.initialVal?.x || 0;
        const initY = dragStart.initialVal?.y || 0;
        const nextX = initX + deltaX;
        const nextY = initY + deltaY;
        onUpdateTransform(selectedElementId, {
          x: Math.round(snapping ? Math.round(nextX / 10) * 10 : nextX),
          y: Math.round(snapping ? Math.round(nextY / 10) * 10 : nextY),
        });
      } else if (dragMode === 'rotate') {
        // Calculate angle relative to selection box center
        if (selectionBox) {
          const centerX = pan.x + (selectionBox.x + selectionBox.width / 2) * zoom;
          const centerY = pan.y + (selectionBox.y + selectionBox.height / 2) * zoom;
          const rad = Math.atan2(e.clientY - centerY, e.clientX - centerX);
          let deg = Math.round(rad * (180 / Math.PI)) + 90; // stem is pointing up
          if (deg > 180) deg -= 360;
          if (deg < -180) deg += 360;
          onUpdateTransform(selectedElementId, { rotation: deg });
        }
      } else if (dragMode === 'origin') {
        if (selectionBox && selectionBox.width > 0 && selectionBox.height > 0) {
          const originXPct = Math.max(0, Math.min(100, Math.round(((curX - selectionBox.x) / selectionBox.width) * 100)));
          const originYPct = Math.max(0, Math.min(100, Math.round(((curY - selectionBox.y) / selectionBox.height) * 100)));
          onUpdateTransform(selectedElementId, { originX: originXPct, originY: originYPct });
        }
      } else if (dragMode === 'scale' && selectionBox) {
        const initialScaleX = dragStart.initialVal?.scaleX ?? 100;
        const initialScaleY = dragStart.initialVal?.scaleY ?? 100;
        const deltaScaleX = (deltaX / Math.max(1, selectionBox.width)) * 100;
        const deltaScaleY = (deltaY / Math.max(1, selectionBox.height)) * 100;
        onUpdateTransform(selectedElementId, {
          scaleX: Math.max(1, Math.min(500, initialScaleX + deltaScaleX)),
          scaleY: Math.max(1, Math.min(500, initialScaleY + deltaScaleY)),
        });
      }
    }
  };

  // Canvas Mouse Up
  const handleMouseUp = () => {
    setIsPanning(false);
    setDragMode(null);
    const selection = regionSelectionRef.current;
    regionStartRef.current = null;
    regionSelectionRef.current = null;
    setRegionSelection(null);
    if (selection && selection.width >= 2 && selection.height >= 2) {
      onCreateImageRegion(selection);
    }
  };

  // Arrow keys nudging for precision placement
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!selectedElementId) return;
      if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'SELECT') {
        return;
      }

      const step = e.shiftKey ? 10 : 1;
      let deltaX = 0;
      let deltaY = 0;

      if (e.key === 'ArrowLeft') deltaX = -step;
      else if (e.key === 'ArrowRight') deltaX = step;
      else if (e.key === 'ArrowUp') deltaY = -step;
      else if (e.key === 'ArrowDown') deltaY = step;

      if (deltaX !== 0 || deltaY !== 0) {
        e.preventDefault();
        const selectedNode = elementById.get(selectedElementId);
        const currentStyles = computeElementStylesAtTime(
          project.tracks,
          selectedElementId,
          currentTime,
          selectedNode?.initialTransform,
          selectedNode?.initialAppearance
        );
        onUpdateTransform(selectedElementId, {
          x: currentStyles.x + deltaX,
          y: currentStyles.y + deltaY,
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedElementId, currentTime, project.tracks, elementById, onUpdateTransform]);

  // Selected element current computed transform
  const selectedStyles = selectedElementId
    ? computeElementStylesAtTime(
        project.tracks,
        selectedElementId,
        currentTime,
        elementById.get(selectedElementId)?.initialTransform,
        elementById.get(selectedElementId)?.initialAppearance
      )
    : null;

  return (
    <div
      ref={containerRef}
      onDragOver={(event) => {
        if (
          Array.from(event.dataTransfer.types).includes('application/x-mcu-motion-layer')
          || Array.from(event.dataTransfer.types).includes('application/x-mcu-project-item')
        ) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(event) => {
        const projectItemId = event.dataTransfer.getData('application/x-mcu-project-item');
        if (projectItemId) {
          event.preventDefault();
          onAddProjectItem(projectItemId, currentTime);
          return;
        }
        const layerId = event.dataTransfer.getData('application/x-mcu-motion-layer');
        if (!layerId) return;
        event.preventDefault();
        onSelectElement(layerId);
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onWheel={handleWheel}
      className="relative flex-1 min-w-0 h-full w-full bg-[var(--main-bg)] text-foreground overflow-hidden select-none cursor-default transition-colors"
      style={{
        touchAction: 'none',
        cursor: isRegionCutMode ? 'crosshair' : activeTool === 'hand' ? (isPanning ? 'grabbing' : 'grab') : activeTool === 'zoom' ? 'zoom-in' : undefined,
      }}
    >
      <button
        type="button"
        onMouseDown={(event) => event.stopPropagation()}
        onClick={onToggleLeftSidebar}
        className="z-30 flex h-9 w-4 items-center justify-center rounded-r-md border border-[var(--card-border)] bg-[var(--card-bg)]/90 text-[var(--text-secondary)] shadow-md transition-colors hover:bg-primary hover:text-[#071b17]"
        style={{ position: 'absolute', top: 'calc(50% - 18px)', left: '24px' }}
        title={isLeftCollapsed ? 'Expand Layers' : 'Collapse Layers'}
        aria-label={isLeftCollapsed ? 'Expand Layers' : 'Collapse Layers'}
      >
        {isLeftCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronLeft className="h-3 w-3" />}
      </button>

      <button
        type="button"
        onMouseDown={(event) => event.stopPropagation()}
        onClick={onToggleRightSidebar}
        className="z-30 flex h-9 w-4 items-center justify-center rounded-l-md border border-[var(--card-border)] bg-[var(--card-bg)]/90 text-[var(--text-secondary)] shadow-md transition-colors hover:bg-primary hover:text-[#071b17]"
        style={{ position: 'absolute', top: 'calc(50% - 18px)', right: '4px' }}
        title={isRightCollapsed ? 'Expand Inspector' : 'Collapse Inspector'}
        aria-label={isRightCollapsed ? 'Expand Inspector' : 'Collapse Inspector'}
      >
        {isRightCollapsed ? <ChevronLeft className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
      </button>

      {/* Top Ruler */}
      {showRulers && (
        <div className="absolute top-0 left-6 right-0 h-6 bg-[var(--card-bg)] border-b border-[var(--card-border)] z-20 overflow-hidden flex items-end">
          <svg className="w-full h-full">
            {Array.from({ length: 60 }).map((_, i) => {
              const xPos = pan.x + (i * 100 - (viewBox.x || 0)) * zoom;
              if (xPos < -100 || xPos > 3000) return null;
              return (
                <g key={i} transform={`translate(${xPos}, 0)`}>
                  <line x1="0" y1="14" x2="0" y2="24" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1" />
                  <text x="3" y="12" fill="currentColor" fillOpacity="0.5" fontSize="9" fontFamily="monospace">
                    {i * 100}
                  </text>
                  <line x1="50" y1="19" x2="50" y2="24" stroke="currentColor" strokeOpacity="0.12" strokeWidth="1" />
                </g>
              );
            })}
            {/* Mouse guide marker */}
            <line
              x1={pan.x + mousePos.x * zoom}
              y1="0"
              x2={pan.x + mousePos.x * zoom}
              y2="24"
              stroke="#16c784"
              strokeWidth="1.5"
            />
          </svg>
        </div>
      )}

      {/* Left Ruler */}
      {showRulers && (
        <div className="absolute top-6 left-0 bottom-0 w-6 bg-[var(--card-bg)] border-r border-[var(--card-border)] z-20 overflow-hidden">
          <svg className="w-full h-full">
            {Array.from({ length: 50 }).map((_, i) => {
              const yPos = pan.y + (i * 100 - (viewBox.y || 0)) * zoom;
              if (yPos < -100 || yPos > 3000) return null;
              return (
                <g key={i} transform={`translate(0, ${yPos})`}>
                  <line x1="14" y1="0" x2="24" y2="0" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1" />
                  <text
                    x="2"
                    y="10"
                    fill="currentColor"
                    fillOpacity="0.5"
                    fontSize="8"
                    fontFamily="monospace"
                    transform="rotate(-90 8 10)"
                  >
                    {i * 100}
                  </text>
                  <line x1="19" y1="50" x2="24" y2="50" stroke="currentColor" strokeOpacity="0.12" strokeWidth="1" />
                </g>
              );
            })}
            {/* Mouse guide marker */}
            <line
              x1="0"
              y1={pan.y + mousePos.y * zoom}
              x2="24"
              y2={pan.y + mousePos.y * zoom}
              stroke="#16c784"
              strokeWidth="1.5"
            />
          </svg>
        </div>
      )}

      {/* Origin Corner */}
      {showRulers && (
        <div className="absolute top-0 left-0 w-6 h-6 bg-[var(--card-bg)] border-r border-b border-[var(--card-border)] z-30 flex items-center justify-center text-[12px] text-[var(--text-muted)] font-mono font-bold">
          px
        </div>
      )}

      {/* Main Interactive Canvas Board */}
      <div
        id="canvas-board"
        className="absolute inset-0"
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
            width: `${vbW}px`,
            height: `${vbH}px`,
            position: 'absolute',
            left: 0,
            top: 0,
          }}
          className="relative shadow-2xl ring-1 ring-[var(--card-border)]"
        >
          {/* Canvas Background Surface */}
          <div
            className="absolute inset-0 w-full h-full overflow-hidden"
            style={{
              backgroundColor: canvasBg === 'checkerboard' ? 'transparent' : canvasBg,
              backgroundImage:
                canvasBg === 'checkerboard'
                  ? 'linear-gradient(45deg, rgba(128,128,128,0.2) 25%, transparent 25%), linear-gradient(-45deg, rgba(128,128,128,0.2) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(128,128,128,0.2) 75%), linear-gradient(-45deg, transparent 75%, rgba(128,128,128,0.2) 75%)'
                  : undefined,
              backgroundSize: '16px 16px',
              backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
            }}
          >
            {/* Subtle Grid Overlay */}
            {showGrid && (
              <div
                className="absolute inset-0 w-full h-full pointer-events-none"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(128, 128, 128, 0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(128, 128, 128, 0.12) 1px, transparent 1px)',
                  backgroundSize: '40px 40px',
                }}
              />
            )}

            {/* Safe Area Guides Overlay (Action Safe 90%, Title Safe 80%) */}
            {showSafeArea && (
              <div className="absolute inset-0 pointer-events-none">
                {/* Action Safe (90%) */}
                <div className="absolute inset-[5%] border border-emerald-500/50 border-dashed rounded-sm">
                  <span className="absolute top-1 left-2 text-[12px] text-emerald-500 font-mono tracking-wider font-bold">
                    ACTION SAFE (90%)
                  </span>
                </div>
                {/* Title Safe (80%) */}
                <div className="absolute inset-[10%] border border-teal-500/50 border-dotted rounded-sm">
                  <span className="absolute top-1 left-2 text-[12px] text-teal-500 font-mono tracking-wider font-bold">
                    TITLE SAFE (80%)
                  </span>
                </div>
                {/* Center Crosshair */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 pointer-events-none">
                  <div className="absolute top-1/2 left-0 right-0 h-[1px] bg-emerald-500/60" />
                  <div className="absolute left-1/2 top-0 bottom-0 w-[1px] bg-emerald-500/60" />
                </div>
              </div>
            )}
          </div>

          {/* SVG Content Mount */}
          <SvgMarkup svgRaw={project.svgRaw} wrapperRef={svgWrapperRef} renderScale={renderScale} />

          {isRegionCutMode && (
            <div className="pointer-events-none absolute left-1/2 top-4 z-30 -translate-x-1/2 rounded-lg border border-primary/40 bg-[var(--card-bg)]/95 px-3 py-2 text-[13px] font-semibold text-primary shadow-lg">
              Drag over the image to create a separate animation layer
            </div>
          )}
          {regionSelection && (
            <div
              className="pointer-events-none absolute z-30 border-2 border-primary bg-primary/20 shadow-[0_0_0_1px_rgba(255,255,255,0.6)]"
              style={{
                left: regionSelection.x,
                top: regionSelection.y,
                width: regionSelection.width,
                height: regionSelection.height,
              }}
            />
          )}

          {!project.compositions?.length && (
            <div
              className={`absolute inset-0 z-10 flex items-center justify-center p-6 ${
                isFileDragActive ? 'bg-primary/10' : 'bg-[var(--main-bg)]/35'
              }`}
              onDragOver={(event) => {
                event.preventDefault();
                setIsFileDragActive(true);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setIsFileDragActive(false);
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                setIsFileDragActive(false);
                const file = event.dataTransfer.files[0];
                if (file) onOpenSvgFile(file);
              }}
            >
              <div className="grid grid-cols-2 gap-6">
                <button type="button" onClick={onCreateComposition} aria-label="Create a new composition"
                  className="flex h-[230px] w-[214px] flex-col items-center justify-center gap-6 border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)] transition-colors hover:border-[var(--st-accent)] hover:bg-[var(--hover-bg)] hover:text-foreground focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--st-accent)] shadow-sm">
                  <Clapperboard className="h-14 w-14 stroke-[1]" />
                  <span className="text-[14px] font-medium">New Composition</span>
                </button>
                <button type="button" onClick={onOpenArtworkPicker} aria-label="Create a composition from artwork"
                  className="flex h-[230px] w-[214px] flex-col items-center justify-center gap-6 border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)] transition-colors hover:border-[var(--st-accent)] hover:bg-[var(--hover-bg)] hover:text-foreground focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--st-accent)] shadow-sm">
                  <FileImage className="h-14 w-14 stroke-[1]" />
                  <span className="max-w-40 text-center text-[14px] font-medium">New Composition<br />From Artwork</span>
                </button>
              </div>
            </div>
          )}

          {/* Selection Bounding Box & Handles */}
          {selectedElementId && selectionBox && !isRegionCutMode && (
            <div
              ref={selectionOverlayRef}
              className="absolute pointer-events-none border-2 border-primary shadow-sm"
              style={{
                left: `${selectionBox.x}px`,
                top: `${selectionBox.y}px`,
                width: `${selectionBox.width}px`,
                height: `${selectionBox.height}px`,
                transform: selectedStyles
                  ? `translate(${selectedStyles.x}px, ${selectedStyles.y}px) rotate(${selectedStyles.rotation}deg) scale(${selectedStyles.scaleX / 100}, ${selectedStyles.scaleY / 100})`
                  : undefined,
                transformOrigin: `${selectedStyles?.originX ?? 50}% ${selectedStyles?.originY ?? 50}%`,
              }}
            >
              {/* Rotation Handle with stem */}
              <div
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setDragMode('rotate');
                  setDragStart({ x: e.clientX, y: e.clientY });
                }}
                className="absolute -top-7 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-primary hover:brightness-110 border-2 border-white shadow-md cursor-grab active:cursor-grabbing pointer-events-auto flex items-center justify-center transition-transform hover:scale-125"
                title="Rotate Object (Drag to rotate)"
              >
                <div className="absolute top-4 left-1/2 -translate-x-1/2 w-[1px] h-3 bg-primary pointer-events-none" />
              </div>

              {/* Transform Origin Crosshair */}
              <div
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setDragMode('origin');
                  setDragStart({ x: e.clientX, y: e.clientY });
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full border border-primary bg-primary/40 pointer-events-auto cursor-move flex items-center justify-center z-10"
                style={{
                  left: `${selectedStyles?.originX ?? 50}%`,
                  top: `${selectedStyles?.originY ?? 50}%`,
                }}
                title="Anchor Point / Transform-Origin (Drag to adjust center)"
              >
                <div className="w-1.5 h-1.5 rounded-full bg-white shadow-sm" />
              </div>

              {/* Move Draggable Overlay in the center */}
              <div
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setDragMode('move');
                  setDragStart({
                    x: e.clientX,
                    y: e.clientY,
                    initialVal: { x: selectedStyles?.x || 0, y: selectedStyles?.y || 0 },
                  });
                }}
                className="absolute inset-0 cursor-move pointer-events-auto opacity-0 hover:opacity-10 bg-primary transition-opacity"
                title="Drag to move position"
              />

              {/* 8 Corner & Edge Resizing Handles */}
              {['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((handle) => {
                const isTop = handle.includes('top');
                const isLeft = handle.includes('left');
                return (
                  <div
                    key={handle}
                    onMouseDown={(event) => {
                      if (activeTool !== 'scale' || !selectedStyles) return;
                      event.stopPropagation();
                      setDragMode('scale');
                      setDragStart({
                        x: event.clientX,
                        y: event.clientY,
                        initialVal: { scaleX: selectedStyles.scaleX, scaleY: selectedStyles.scaleY },
                      });
                    }}
                    className={`absolute w-2.5 h-2.5 bg-white border border-primary shadow-sm pointer-events-auto ${
                      isTop ? '-top-1.5' : '-bottom-1.5'
                    } ${isLeft ? '-left-1.5' : '-right-1.5'} ${activeTool === 'scale' ? 'cursor-nwse-resize' : ''}`}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="group absolute inset-x-0 bottom-0 z-40 flex h-7 items-center gap-2 border-t border-[var(--card-border)] bg-[var(--card-bg)]/95 px-2 text-[12px] text-[var(--text-muted)] opacity-60 transition-opacity hover:opacity-100 focus-within:opacity-100 backdrop-blur-sm">
        <label className="flex items-center gap-1">
          Magnification
          <select aria-label="Viewer magnification" value={['25', '50', '100', '200'].find((value) => Math.abs(zoom * 100 - Number(value)) < 3) ?? 'fit'}
            onChange={(event) => event.target.value === 'fit' ? handleFitToScreen() : setZoom(Number(event.target.value) / 100)}
            className="motion-studio-select h-5 border border-[var(--card-border)] bg-[var(--input-bg)] px-1 text-[12px] text-foreground">
            <option value="fit">Fit</option><option value="25">25%</option><option value="50">50%</option><option value="100">100%</option><option value="200">200%</option>
          </select>
        </label>
        <button type="button" onClick={onToggleGrid} aria-pressed={showGrid} title="Toggle grid" className={showGrid ? 'text-[var(--st-accent)] font-semibold' : 'text-[var(--text-muted)] hover:text-foreground'}>Grid</button>
        <button type="button" onClick={onToggleSafeArea} aria-pressed={showSafeArea} title="Toggle safe margins" className={showSafeArea ? 'text-[var(--st-accent)] font-semibold' : 'text-[var(--text-muted)] hover:text-foreground'}>Safe</button>
        <button type="button" onClick={onToggleCheckerboard} aria-pressed={canvasBg === 'checkerboard'} title="Toggle transparency checkerboard" className={canvasBg === 'checkerboard' ? 'text-[var(--st-accent)] font-semibold' : 'text-[var(--text-muted)] hover:text-foreground'}>Transparency</button>
        <button type="button" disabled title="Snapshot is unavailable for this viewer" aria-label="Snapshot unavailable" className="flex items-center opacity-40"><Camera className="h-3.5 w-3.5" /></button>
        {isTimeEditing ? (
          <input autoFocus aria-label="Current time in seconds" type="number" min="0" max={project.document.duration} step={1 / Math.max(1, project.document.fps)} value={timeDraft}
            onChange={(event) => setTimeDraft(event.target.value)}
            onBlur={() => { const time = Number(timeDraft); if (Number.isFinite(time)) onSeek(Math.max(0, Math.min(project.document.duration, time))); setIsTimeEditing(false); }}
            onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') setIsTimeEditing(false); }}
            className="w-16 border border-[var(--card-border)] bg-[var(--input-bg)] px-1 font-mono text-[12px] text-foreground" />
        ) : (
          <button type="button" onClick={() => { setTimeDraft(String(project.currentTime)); setIsTimeEditing(true); }} aria-label="Edit current time"
            className="font-mono text-foreground">{`${Math.floor(project.currentTime / 60)}:${String(Math.floor(project.currentTime % 60)).padStart(2, '0')}`}</button>
        )}
        <label className="flex items-center gap-1">
          Resolution
          <select value={quality === 'Auto' ? 'Full' : quality} onChange={(event) => onQualityChange(event.target.value as 'Full' | 'Half' | 'Third' | 'Quarter')} aria-label="Viewer resolution"
            className="motion-studio-select h-5 border border-[var(--card-border)] bg-[var(--input-bg)] px-1 text-[12px] text-foreground">
            {(['Full', 'Half', 'Third', 'Quarter'] as const).map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
        <button type="button" onClick={handleFitToScreen} title="Fit composition to viewer" aria-label="Fit composition" className="ml-auto text-[var(--text-muted)] hover:text-foreground"><Maximize2 className="h-3.5 w-3.5" /></button>
      </div>
    </div>
  );
};

export default CanvasViewport;
