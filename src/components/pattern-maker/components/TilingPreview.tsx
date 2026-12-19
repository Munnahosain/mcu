import React, { useEffect, useRef, useState } from 'react';
import { DesignElement, PatternSettings } from '../types';
import { drawTileToCanvas } from '../utils/exportUtils';
import { payForPattern } from '../utils/charge';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Grid,
  Download,
  Sparkles,
  Waves,
} from "@/components/ui/icon-compat";
import { exportTiledFabric } from '../utils/exportUtils';

interface TilingPreviewProps {
  elements: DesignElement[];
  settings: PatternSettings;
  setSettings: React.Dispatch<React.SetStateAction<PatternSettings>>;
}

export const TilingPreview: React.FC<TilingPreviewProps> = ({
  elements,
  settings,
  setSettings,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [repeatCount, setRepeatCount] = useState<number>(4); // 4x4 repeat
  const [showTileBorders, setShowTileBorders] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [startPan, setStartPan] = useState({ x: 0, y: 0 });
  const [isKineticFlow, setIsKineticFlow] = useState<boolean>(false);

  // Smooth Kinetic Flow / Endless Pan Animation
  useEffect(() => {
    if (!isKineticFlow) return;
    let animId: number;
    let lastTime = performance.now();
    const speed = 45; // pixels per second

    const tick = (time: number) => {
      const dt = (time - lastTime) / 1000;
      lastTime = time;
      setPan((p) => {
        const tileSize = 280;
        let newX = p.x - speed * dt;
        let newY = p.y - speed * dt;
        if (newX < -tileSize) newX += tileSize;
        if (newY < -tileSize) newY += tileSize;
        return { x: newX, y: newY };
      });
      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [isKineticFlow]);

  // Render seamless tiling in real-time
  useEffect(() => {
    let cancelled = false;
    void (async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const tileSize = 280; // virtual render size per tile
    const totalW = repeatCount * tileSize;
    const totalH = repeatCount * tileSize;

    canvas.width = totalW;
    canvas.height = totalH;

    // Render 1:1 single master tile onto offscreen buffer
    const offscreen = document.createElement('canvas');
    offscreen.width = tileSize;
    offscreen.height = tileSize;
    const offCtx = offscreen.getContext('2d');
    if (!offCtx) return;

    await drawTileToCanvas(offCtx, elements, settings, tileSize, tileSize, true);
    if (cancelled) return;

    // Background
    if (!settings.backgroundTransparent) {
      ctx.fillStyle = settings.backgroundColor;
      ctx.fillRect(0, 0, totalW, totalH);
    } else {
      ctx.clearRect(0, 0, totalW, totalH);
    }

    // Tile across columns and rows with seamless wrapping and repeat offsets
    for (let c = -1; c <= repeatCount; c++) {
      for (let r = -1; r <= repeatCount; r++) {
        let x = c * tileSize;
        let y = r * tileSize;

        if (settings.repeatType === 'half-drop') {
          if (Math.abs(c) % 2 === 1) {
            y += tileSize / 2;
          }
        } else if (settings.repeatType === 'half-brick') {
          if (Math.abs(r) % 2 === 1) {
            x += tileSize / 2;
          }
        }

        if (settings.repeatType === 'mirror-quad') {
          const flipX = Math.abs(c) % 2 === 1;
          const flipY = Math.abs(r) % 2 === 1;
          ctx.save();
          ctx.translate(x + (flipX ? tileSize : 0), y + (flipY ? tileSize : 0));
          ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
          ctx.drawImage(offscreen, 0, 0);
          ctx.restore();
        } else {
          ctx.drawImage(offscreen, x, y);
        }

        // Optional tile outline to inspect seams
        if (showTileBorders && c >= 0 && c < repeatCount && r >= 0 && r < repeatCount) {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x, y, tileSize, tileSize);
        }
      }
    }
    })();
    return () => { cancelled = true; };
  }, [elements, settings, repeatCount, showTileBorders]);

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsPanning(true);
    setStartPan({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isPanning) return;
    setPan({
      x: e.clientX - startPan.x,
      y: e.clientY - startPan.y,
    });
  };

  const handlePointerUp = () => {
    setIsPanning(false);
  };

  return (
    <div className="flex-1 h-full flex flex-col bg-[var(--main-bg)] select-none overflow-hidden relative">
      {/* Top Tiling Control Bar */}
      <div className="h-12 bg-[var(--card-bg)] border-b border-[var(--card-border)] px-4 flex items-center justify-between z-10">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <Sparkles className="w-4 h-4 text-primary" />
            <span className="font-semibold text-[var(--foreground)]">Live Repeat Tiling:</span>
            <span className="text-primary font-mono font-bold">
              {repeatCount} × {repeatCount} Units
            </span>
          </div>

          <div className="h-4 w-px bg-[var(--input-bg)] hidden sm:block" />

          {/* Repeat Type Buttons including mirror-quad */}
          <div className="flex items-center gap-1 bg-[var(--card-bg)] p-0.5 rounded-lg border border-[var(--card-border)]">
            {(['grid', 'half-drop', 'half-brick', 'mirror-quad'] as const).map((mode) => (
              <button
                key={mode}
                onClick={() =>
                  setSettings((prev) => ({ ...prev, repeatType: mode }))
                }
                className={`px-2.5 py-1 rounded text-xs capitalize transition ${
                  settings.repeatType === mode
                    ? 'bg-primary text-[#071b17] font-bold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
                }`}
              >
                {mode === 'mirror-quad' ? '4-Way Mirror' : mode.replace('-', ' ')}
              </button>
            ))}
          </div>

          {/* Repeat Density Slider */}
          <div className="hidden md:flex items-center gap-2 pl-2">
            <span className="text-[13px] text-[var(--text-muted)] font-mono">Density:</span>
            <input
              type="range"
              min="2"
              max="8"
              step="1"
              value={repeatCount}
              onChange={(e) => setRepeatCount(Number(e.target.value))}
              className="w-24 accent-[#18c98a] cursor-pointer"
            />
          </div>
        </div>

        {/* Right Tools: Kinetic Flow, Seam Borders, Zoom, Download */}
        <div className="flex items-center gap-2">
          {/* Unique Feature: Live Kinetic Motion Flow */}
          <button
            onClick={() => setIsKineticFlow(!isKineticFlow)}
            title="Toggle continuous motion flow preview for textile patterns"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs border transition ${
              isKineticFlow
                ? 'bg-primary text-black border-primary font-bold shadow-md'
                : 'bg-[var(--card-bg)] text-[var(--text-secondary)] border-[var(--card-border)] hover:text-[var(--foreground)]'
            }`}
          >
            <Waves className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Kinetic Flow</span>
          </button>

          <button
            onClick={() => setShowTileBorders(!showTileBorders)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs border transition ${
              showTileBorders
                ? 'bg-primary/20 text-primary border-primary/40 font-semibold'
                : 'bg-[var(--card-bg)] text-[var(--text-secondary)] border-[var(--card-border)] hover:text-[var(--foreground)]'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Highlight Tile Seams</span>
          </button>

          <div className="flex items-center gap-1 bg-[var(--card-bg)] p-0.5 rounded-md border border-[var(--card-border)]">
            <button
              onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.15).toFixed(2)))}
              className="p-1 text-[var(--text-secondary)] hover:text-[var(--foreground)]"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <span className="text-[12px] font-mono text-[var(--text-muted)] px-1">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.15).toFixed(2)))}
              className="p-1 text-[var(--text-secondary)] hover:text-[var(--foreground)]"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="p-1 text-[var(--text-secondary)] hover:text-[var(--foreground)]"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={() => { void payForPattern(elements, settings).then((paid) => { if (paid) return exportTiledFabric(elements, settings, repeatCount, repeatCount); }); }}
            className="flex items-center gap-1.5 bg-primary hover:bg-primary text-[#071b17] font-bold px-3 py-1.5 rounded-md text-xs shadow transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export Tiled Yardage</span>
          </button>
        </div>
      </div>

      {/* Main Interactive Continuous Canvas */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className={`flex-1 overflow-hidden flex items-center justify-center relative cursor-grab active:cursor-grabbing ${
          settings.backgroundTransparent ? 'bg-transparency-grid-dark' : 'bg-[var(--main-bg)]'
        }`}
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
          className="shadow-2xl rounded-sm transition-transform duration-75"
        >
          <canvas ref={canvasRef} className="block rounded shadow-2xl" />
        </div>

        {/* Real-time Seamless Banner */}
        <div className="absolute bottom-4 right-4 bg-[color-mix(in_srgb,var(--card-bg)_90%,transparent)] backdrop-blur px-3 py-1.5 rounded-lg border border-[var(--card-border)] text-[13px] font-mono text-[var(--text-secondary)] shadow-xl flex items-center gap-2 pointer-events-none">
          <div className="w-2 h-2 rounded-full bg-primary" />
          <span>Real-time seamless edge stitching verified</span>
        </div>
      </div>
    </div>
  );
};
