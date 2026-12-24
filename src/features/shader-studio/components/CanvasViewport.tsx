'use client';

import React, { useRef, useState } from 'react';
import {
  Play,
  Pause,
  Shuffle,
  Grid,
  Palette,
  BookmarkPlus,
  Repeat,
  Check,
  X,
  Undo2,
  Redo2,
  SplitSquareHorizontal,
  MousePointer2,
  AudioLines,
} from 'lucide-react';
import { AspectRatioKey, CanvasConfig, MotionCurve, TimelineConfig } from '../types/shader';
import { RandomizeScope } from '../engine/randomize';

interface CanvasViewportProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  canvasConfig: CanvasConfig;
  onUpdateCanvasConfig: (patch: Partial<CanvasConfig>) => void;
  pixelWidth: number;
  pixelHeight: number;
  timeline: TimelineConfig;
  onUpdateTimeline: (patch: Partial<TimelineConfig>) => void;
  onRandomize: (scope?: RandomizeScope) => void;
  onOpenHarmonizer: () => void;
  onOpenVariations: () => void;
  onSavePreset: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  compareSnapshot: string | null;
  onToggleCompare: () => void;
  mouseReactive: boolean;
  onToggleMouseReactive: () => void;
  onPointerMoveCanvas: (nx: number, ny: number) => void;
  audioActive: boolean;
  audioLabel: string;
  audioMeter: number;
  onToggleAudioMic: () => void;
  onUploadAudioFile: (file: File) => void;
  onStopAudio: () => void;
  toast: string | null;
  onDismissToast: () => void;
  webglError: string | null;
}

const RATIOS: AspectRatioKey[] = ['16:9', '1:1', '4:5', '9:16', '4:3', '21:9'];

export function CanvasViewport({
  canvasRef,
  canvasConfig,
  onUpdateCanvasConfig,
  pixelWidth,
  pixelHeight,
  timeline,
  onUpdateTimeline,
  onRandomize,
  onOpenHarmonizer,
  onOpenVariations,
  onSavePreset,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  compareSnapshot,
  onToggleCompare,
  mouseReactive,
  onToggleMouseReactive,
  onPointerMoveCanvas,
  audioActive,
  audioLabel,
  audioMeter,
  onToggleAudioMic,
  onUploadAudioFile,
  onStopAudio,
  toast,
  onDismissToast,
  webglError,
}: CanvasViewportProps) {
  const [splitPct, setSplitPct] = useState(50);
  const [randomizeScope, setRandomizeScope] = useState<RandomizeScope>('all');
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const audioInputRef = useRef<HTMLInputElement>(null);

  const totalFrames = Math.max(1, timeline.duration * timeline.fps);
  const framePct = Math.max(0, Math.min(100, (timeline.frame / totalFrames) * 100));
  const bgVal = Math.round((canvasConfig.bgBrightness / 100) * 220);
  const stageBg = `rgb(${12 + Math.round(bgVal * 0.85)}, ${15 + Math.round(bgVal * 0.85)}, ${13 + Math.round(bgVal * 0.85)})`;

  const zoomStyle: React.CSSProperties =
    canvasConfig.zoom === 'fit'
      ? {
          maxWidth: '100%',
          maxHeight: '100%',
          width: 'auto',
          height: 'auto',
          aspectRatio: `${pixelWidth} / ${pixelHeight}`,
        }
      : {
          width: Math.round(pixelWidth * (canvasConfig.zoom === '50' ? 0.5 : 1)),
          height: Math.round(pixelHeight * (canvasConfig.zoom === '50' ? 0.5 : 1)),
          maxWidth: 'none',
          maxHeight: 'none',
        };

  return (
    <section className="relative flex-1 min-w-0 h-full flex flex-col overflow-hidden bg-[var(--s-surface)]">
      {/* Compact Stage Toolbar — wraps gracefully so action buttons never clip */}
      <div className="min-h-11 shrink-0 px-3 py-1.5 border-b border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] flex flex-wrap items-center justify-between gap-2 select-none">
        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-0.5 mr-0.5">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              className="p-1.5 rounded hover:bg-[var(--s-surface-high)] text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] disabled:opacity-30 cursor-pointer"
              aria-label="Undo"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Y)"
              className="p-1.5 rounded hover:bg-[var(--s-surface-high)] text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] disabled:opacity-30 cursor-pointer"
              aria-label="Redo"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-3.5 w-px bg-[var(--s-outline-variant)]" />

          <select
            value={canvasConfig.ratio}
            onChange={(e) => onUpdateCanvasConfig({ ratio: e.target.value as AspectRatioKey })}
            className="studio-select !py-1 !pl-2 !pr-6 !text-[11px]"
            aria-label="Aspect ratio"
          >
            {RATIOS.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>

          <select
            value={canvasConfig.scale}
            onChange={(e) => onUpdateCanvasConfig({ scale: Number(e.target.value) as 1 | 2 | 3 })}
            className="studio-select !py-1 !pl-2 !pr-6 !text-[11px]"
            aria-label="Resolution scale"
          >
            <option value={1}>1x</option>
            <option value={2}>2x</option>
            <option value={3}>3x</option>
          </select>

          <span className="hidden 2xl:inline text-[11px] font-mono text-[var(--s-on-surface-variant)] tabular-nums ml-1">
            {pixelWidth}×{pixelHeight}
          </span>

          <div className="h-3.5 w-px bg-[var(--s-outline-variant)] mx-0.5" />

          <div className="flex items-center gap-0.5">
            {(['fit', '50', '100'] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => onUpdateCanvasConfig({ zoom: z })}
                className={`px-1.5 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                  canvasConfig.zoom === z
                    ? 'bg-[var(--s-surface-high)] text-[var(--s-on-surface)]'
                    : 'text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)]'
                }`}
              >
                {z === 'fit' ? 'Fit' : `${z}%`}
              </button>
            ))}
          </div>

          <input
            type="range"
            min={0}
            max={100}
            value={canvasConfig.bgBrightness}
            title="Stage background brightness"
            style={{ ['--pct' as string]: `${canvasConfig.bgBrightness}%` } as React.CSSProperties}
            onChange={(e) => onUpdateCanvasConfig({ bgBrightness: Number(e.target.value) })}
            className="studio-slider !w-10 ml-1"
            aria-label="Stage background"
          />
        </div>

        <div className="flex items-center gap-1">
          <div className="flex items-center rounded-md border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] overflow-hidden">
            <select
              value={randomizeScope}
              onChange={(e) => setRandomizeScope(e.target.value as RandomizeScope)}
              className="bg-transparent pl-2 pr-1 py-1 text-[10px] text-[var(--s-on-surface-variant)] focus:outline-none cursor-pointer"
              aria-label="Randomize scope"
              title="Choose what Randomize changes"
            >
              <option value="all" className="bg-[var(--s-surface-low)] text-[var(--s-on-surface)]">All</option>
              <option value="color" className="bg-[var(--s-surface-low)] text-[var(--s-on-surface)]">Color</option>
              <option value="motion" className="bg-[var(--s-surface-low)] text-[var(--s-on-surface)]">Motion</option>
            </select>
            <button
              type="button"
              onClick={() => onRandomize(randomizeScope)}
              className="flex items-center gap-1 px-2.5 py-1 bg-[var(--s-surface-high)] hover:bg-[var(--s-surface-highest)] border-l border-[var(--s-outline-variant)] text-[11px] font-medium text-[var(--s-on-surface)] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Shuffle className="w-3 h-3" />
              <span>Randomize</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleCompare}
            title={compareSnapshot ? 'Clear Before/After comparison' : 'Pin snapshot for Before/After comparison'}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              compareSnapshot
                ? 'bg-[var(--primary)] text-[var(--s-on-accent)]'
                : 'hover:bg-[var(--s-surface-high)] text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)]'
            }`}
          >
            <SplitSquareHorizontal className="w-3 h-3" />
            <span>{compareSnapshot ? 'Comparing' : 'Compare'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenHarmonizer}
            className="flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[var(--s-surface-high)] text-[11px] font-medium text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Palette className="w-3 h-3" />
            <span>Palette</span>
          </button>

          <button
            type="button"
            onClick={onOpenVariations}
            className="flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[var(--s-surface-high)] text-[11px] font-medium text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Grid className="w-3 h-3" />
            <span>Variations</span>
          </button>

          <button
            type="button"
            onClick={onSavePreset}
            className="flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[var(--s-surface-high)] text-[11px] font-medium text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] transition-colors whitespace-nowrap cursor-pointer"
          >
            <BookmarkPlus className="w-3 h-3" />
            <span>Save</span>
          </button>
        </div>
      </div>

      {/* Generous Canvas Stage */}
      <div
        className="relative flex-1 min-h-0 flex items-center justify-center p-5 pb-20 overflow-auto transition-colors"
        style={{ backgroundColor: stageBg }}
      >
        {webglError ? (
          <div className="max-w-md rounded-lg bg-[var(--s-surface-low)] border border-[var(--s-outline-variant)] p-6 text-center">
            <p className="text-sm font-medium text-[var(--s-on-surface)] mb-1">WebGL2 Required</p>
            <p className="text-xs text-[var(--s-on-surface-variant)] leading-relaxed">{webglError}</p>
          </div>
        ) : (
          <div className="w-full h-full flex items-center justify-center min-h-0 min-w-0">
            <div
              className="relative rounded-sm shadow-[0_24px_64px_rgba(0,0,0,0.55)] ring-1 ring-white/10 bg-black overflow-hidden"
              style={zoomStyle}
              onMouseMove={(e) => {
                if (!mouseReactive) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
                const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
                onPointerMoveCanvas(nx, ny);
              }}
              onMouseLeave={() => {
                if (mouseReactive) onPointerMoveCanvas(0, 0);
              }}
            >
              <canvas ref={canvasRef} className="block w-full h-full" />

              {/* Before / After Pinned Comparison Overlay */}
              {compareSnapshot && (
                <>
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                  >
                    <img
                      src={compareSnapshot}
                      alt="Pinned before snapshot"
                      className="w-full h-full object-fill"
                    />
                    <span className="absolute top-2.5 left-2.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-white">
                      BEFORE
                    </span>
                  </div>
                  <span className="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-white pointer-events-none">
                    AFTER
                  </span>
                  <div
                    className="absolute top-0 bottom-0 w-px bg-white/90 pointer-events-none"
                    style={{ left: `${splitPct}%` }}
                  />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={splitPct}
                    onChange={(e) => setSplitPct(Number(e.target.value))}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                    aria-label="Before and after split position"
                  />
                </>
              )}
            </div>
          </div>
        )}

        {toast && (
          <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-md bg-[var(--s-surface-container)] border border-[var(--s-outline-variant)] shadow-xl text-xs text-[var(--s-on-surface)]">
            <Check className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
            <span>{toast}</span>
            <button
              type="button"
              onClick={onDismissToast}
              className="ml-1 text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] cursor-pointer"
              aria-label="Dismiss"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Quiet Floating Timeline Bar with Curve, Mouse-Tilt & Audio-Reactive */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 w-[min(96%,780px)] h-11 px-3 rounded-lg bg-[var(--s-surface-low)]/95 backdrop-blur border border-[var(--s-outline-variant)] shadow-2xl flex items-center gap-2.5 select-none">
          <button
            type="button"
            onClick={() => onUpdateTimeline({ playing: !timeline.playing })}
            title={timeline.playing ? 'Pause (Space)' : 'Play (Space)'}
            className="w-7 h-7 rounded bg-[var(--primary)] hover:opacity-90 text-[var(--s-on-accent)] flex items-center justify-center shrink-0 transition-opacity cursor-pointer"
          >
            {timeline.playing ? (
              <Pause className="w-3 h-3 fill-current" />
            ) : (
              <Play className="w-3 h-3 fill-current ml-0.5" />
            )}
          </button>

          <span className="hidden sm:inline w-[64px] text-[11px] font-mono text-[var(--s-on-surface-variant)] tabular-nums shrink-0">
            {Math.round(timeline.frame)}/{totalFrames}f
          </span>

          <input
            type="range"
            min={0}
            max={totalFrames}
            step={1}
            value={Math.min(timeline.frame, totalFrames)}
            style={{ ['--pct' as string]: `${framePct}%` } as React.CSSProperties}
            onChange={(e) => onUpdateTimeline({ frame: Number(e.target.value), playing: false })}
            className="studio-slider flex-1 min-w-[60px]"
            aria-label="Timeline scrubber"
          />

          <select
            value={timeline.curve ?? 'linear'}
            onChange={(e) => onUpdateTimeline({ curve: e.target.value as MotionCurve })}
            className="studio-select !py-0.5 !pl-2 !pr-5 !text-[10px]"
            title="Keyframe easing curve"
            aria-label="Easing curve"
          >
            <option value="linear">Linear</option>
            <option value="ease_in_out">Ease</option>
            <option value="pulse">Pulse</option>
            <option value="bounce">Bounce</option>
          </select>

          <button
            type="button"
            onClick={onToggleMouseReactive}
            title={mouseReactive ? 'Mouse tilt active — move pointer over canvas' : 'Enable interactive mouse tilt'}
            className={`p-1.5 rounded transition-colors shrink-0 cursor-pointer ${
              mouseReactive
                ? 'bg-[var(--primary)] text-[var(--s-on-accent)]'
                : 'text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)]'
            }`}
            aria-label="Toggle mouse reactivity"
          >
            <MousePointer2 className="w-3.5 h-3.5" />
          </button>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setAudioMenuOpen((v) => !v)}
              title={audioActive ? `Audio reactive: ${audioLabel}` : 'Audio reactive mode'}
              className={`flex items-center gap-1.5 p-1.5 rounded transition-colors cursor-pointer ${
                audioActive
                  ? 'bg-[var(--primary)] text-[var(--s-on-accent)] px-2'
                  : 'text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)]'
              }`}
              aria-label="Audio reactive mode"
            >
              <AudioLines className="w-3.5 h-3.5 shrink-0" />
              {audioActive && (
                <span className="w-6 h-1.5 rounded-full bg-black/25 overflow-hidden shrink-0">
                  <span
                    className="block h-full bg-current transition-[width] duration-75"
                    style={{ width: `${Math.round(Math.min(1, audioMeter) * 100)}%` }}
                  />
                </span>
              )}
            </button>
            {audioMenuOpen && (
              <div className="absolute bottom-9 right-0 w-44 rounded-md bg-[var(--s-surface-container)] border border-[var(--s-outline-variant)] shadow-2xl p-1.5 flex flex-col gap-1 z-40">
                <button
                  type="button"
                  onClick={() => { onToggleAudioMic(); setAudioMenuOpen(false); }}
                  className="text-left px-2.5 py-1.5 rounded hover:bg-[var(--s-surface-high)] text-[11px] text-[var(--s-on-surface)] cursor-pointer"
                >
                  Use Live Microphone
                </button>
                <button
                  type="button"
                  onClick={() => { audioInputRef.current?.click(); setAudioMenuOpen(false); }}
                  className="text-left px-2.5 py-1.5 rounded hover:bg-[var(--s-surface-high)] text-[11px] text-[var(--s-on-surface)] cursor-pointer"
                >
                  Upload Audio File
                </button>
                {audioActive && (
                  <button
                    type="button"
                    onClick={() => { onStopAudio(); setAudioMenuOpen(false); }}
                    className="text-left px-2.5 py-1.5 rounded hover:bg-red-500/15 text-[11px] text-red-500 cursor-pointer"
                  >
                    Stop Audio Sync
                  </button>
                )}
              </div>
            )}
            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) onUploadAudioFile(file);
              }}
            />
          </div>

          <button
            type="button"
            onClick={() => onUpdateTimeline({ loop: !timeline.loop })}
            title={timeline.loop ? 'Loop on' : 'Loop off'}
            className={`p-1.5 rounded transition-colors shrink-0 cursor-pointer ${
              timeline.loop
                ? 'bg-[var(--s-surface-high)] text-[var(--s-on-surface)]'
                : 'text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)]'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          <select
            value={timeline.duration}
            onChange={(e) => onUpdateTimeline({ duration: Number(e.target.value), frame: 0 })}
            className="studio-select !py-0.5 !pl-2 !pr-5 !text-[11px]"
            aria-label="Duration"
          >
            <option value={5}>5s</option>
            <option value={10}>10s</option>
            <option value={15}>15s</option>
            <option value={20}>20s</option>
          </select>

          <select
            value={timeline.fps}
            onChange={(e) => onUpdateTimeline({ fps: Number(e.target.value) as 24 | 30 | 60, frame: 0 })}
            className="studio-select !py-0.5 !pl-2 !pr-5 !text-[11px]"
            aria-label="FPS"
          >
            <option value={24}>24</option>
            <option value={30}>30</option>
            <option value={60}>60</option>
          </select>
        </div>
      </div>
    </section>
  );
}
