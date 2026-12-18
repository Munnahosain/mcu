import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactElement,
} from 'react';
import { ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';
import type { AnimationProjectState } from '../types/map';
import { evaluateCameraAtTime } from '../utils/animationEngine';

type AnimationUpdater = (prev: AnimationProjectState) => AnimationProjectState;

interface TimelineDockProps {
  open: boolean;
  onToggleOpen: () => void;
  animation: AnimationProjectState;
  currentTime: number;
  isPlaying: boolean;
  loop: boolean;
  onTogglePlay: () => void;
  onRewind: () => void;
  onScrub: (time: number) => void;
  onToggleLoop: (loop: boolean) => void;
  onChangeDuration: (duration: number) => void;
  onChangeFps: (fps: 24 | 30 | 60) => void;
  onJumpToTime: (time: number) => void;
  onChangeAnimation: (updater: AnimationUpdater) => void;
  onAddKeyframe: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onBeginBatch: () => void;
  onEndBatch: () => void;
  onResyncCamera: () => void;
  autoKey: boolean;
  onToggleAutoKey: (on: boolean) => void;
}

type BarKind = 'route' | 'country' | 'pin' | 'follow';

interface BarItem {
  id: string;
  kind: BarKind;
  label: string;
  color: string;
  start: number;
  end: number | null;
}

const LABEL_W = 76;
const RIGHT_PAD = 32;
const ROW_H = 20;
const MIN_BAR_SEC = 0.2;
const MIN_ZOOM = 1;
const MAX_ZOOM = 40;
const SNAP_PX = 7;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

function pickTickStep(pxPerSec: number): number {
  const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120];
  for (const s of steps) if (s * pxPerSec >= 56) return s;
  return 120;
}

function formatTick(t: number, step: number): string {
  if (step < 1) return `${t.toFixed(1)}s`;
  if (t >= 60) {
    const m = Math.floor(t / 60);
    const s = Math.round(t % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }
  return `${Math.round(t)}s`;
}

function snapTime(raw: number, targets: number[], pxPerSec: number, enabled: boolean, grid = true): number {
  if (!enabled) return round2(raw);
  let best = raw;
  let bestD = SNAP_PX / pxPerSec;
  for (const t of targets) {
    const d = Math.abs(t - raw);
    if (d <= bestD) {
      best = t;
      bestD = d;
    }
  }
  if (best !== raw) return round2(best);
  if (!grid) return round2(raw);
  const step = pxPerSec >= 80 ? 0.05 : pxPerSec >= 25 ? 0.1 : 0.5;
  return round2(Math.round(raw / step) * step);
}

function assignLanes(items: BarItem[], dur: number): Record<string, number> {
  const sorted = [...items].sort((a, b) => a.start - b.start);
  const laneEnds: number[] = [];
  const out: Record<string, number> = {};
  for (const it of sorted) {
    const end = it.end ?? dur;
    let lane = laneEnds.findIndex((e) => e <= it.start + 1e-6);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(end);
    } else {
      laneEnds[lane] = end;
    }
    out[it.id] = lane;
  }
  return out;
}

export function TimelineDock({
  open,
  onToggleOpen,
  animation,
  currentTime,
  isPlaying,
  loop,
  onTogglePlay,
  onRewind,
  onScrub,
  onToggleLoop,
  onChangeDuration,
  onChangeFps,
  onJumpToTime,
  onChangeAnimation,
  onAddKeyframe,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onBeginBatch,
  onEndBatch,
  onResyncCamera,
  autoKey,
  onToggleAutoKey,
}: TimelineDockProps) {
  const dur = Math.max(1, animation.duration);

  const rootRef = useRef<HTMLElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const [zoom, setZoom] = useState(1);
  const [viewW, setViewW] = useState(0);
  const [snapOn, setSnapOn] = useState(true);
  const [selectedKf, setSelectedKf] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);

  const usableW = Math.max(120, viewW - LABEL_W - RIGHT_PAD);
  const contentW = usableW * zoom;
  const pxPerSec = contentW / dur;

  const pxPerSecRef = useRef(pxPerSec);
  const zoomRef = useRef(zoom);
  const durRef = useRef(dur);
  const pendingAnchorRef = useRef<{ t: number; x: number } | null>(null);
  const lanesRef = useRef<Record<BarKind, Record<string, number>>>({ route: {}, country: {}, pin: {}, follow: {} });
  pxPerSecRef.current = pxPerSec;
  durRef.current = dur;

  // Track the visible width of the scroller.
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewW(el.clientWidth));
    ro.observe(el);
    setViewW(el.clientWidth);
    return () => ro.disconnect();
  }, [open]);

  const applyZoom = useCallback((nextZoom: number, anchorTime: number, anchorViewportX: number) => {
    const z = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
    if (z === zoomRef.current) return;
    pendingAnchorRef.current = { t: anchorTime, x: anchorViewportX };
    zoomRef.current = z;
    setZoom(z);
  }, []);

  // Keep the time under the cursor fixed while zooming.
  useLayoutEffect(() => {
    const a = pendingAnchorRef.current;
    const s = scrollerRef.current;
    if (!a || !s) return;
    pendingAnchorRef.current = null;
    s.scrollLeft = Math.max(0, LABEL_W + a.t * pxPerSecRef.current - a.x);
  }, [zoom]);

  // Ctrl/Cmd + wheel zooms the timeline around the cursor.
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const t = (x + el.scrollLeft - LABEL_W) / pxPerSecRef.current;
      applyZoom(zoomRef.current * Math.exp(-e.deltaY * 0.0025), clamp(t, 0, durRef.current), x);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [open, applyZoom]);

  const zoomBy = (factor: number) => {
    applyZoom(zoomRef.current * factor, currentTime, LABEL_W + usableW / 2);
  };

  // Follow the playhead while playing on a zoomed timeline.
  useEffect(() => {
    if (!isPlaying || zoom <= 1) return;
    const s = scrollerRef.current;
    if (!s) return;
    const x = LABEL_W + currentTime * pxPerSecRef.current;
    if (x > s.scrollLeft + s.clientWidth - 24 || x < s.scrollLeft + LABEL_W) {
      s.scrollLeft = Math.max(0, x - (s.clientWidth + LABEL_W) / 2);
    }
  }, [currentTime, isPlaying, zoom]);

  const keyframes = animation.keyframes;
  const selectedSet = useMemo(() => {
    const ids = new Set(keyframes.map((k) => k.id));
    return new Set(selectedKf.filter((id) => ids.has(id)));
  }, [keyframes, selectedKf]);

  const sortedKeyframes = useMemo(() => [...keyframes].sort((a, b) => a.time - b.time), [keyframes]);

  const bars = useMemo<Record<BarKind, BarItem[]>>(
    () => ({
      route: animation.routes.map((r) => ({
        id: r.id,
        kind: 'route' as const,
        label: r.name,
        color: r.color,
        start: r.startTime,
        end: r.endTime,
      })),
      country: animation.countryHighlights.map((h) => ({
        id: h.id,
        kind: 'country' as const,
        label: h.label,
        color: h.color,
        start: h.startTime,
        end: h.endTime != null && h.endTime > h.startTime ? h.endTime : null,
      })),
      pin: animation.animatedPins.map((p) => ({
        id: p.id,
        kind: 'pin' as const,
        label: p.label,
        color: p.color,
        start: p.startTime,
        end: p.endTime != null && p.endTime > p.startTime ? p.endTime : null,
      })),
      follow: (animation.followClips ?? []).map((c) => ({
        id: c.id,
        kind: 'follow' as const,
        label:
          c.targetType === 'route'
            ? `Follow: ${animation.routes.find((r) => r.id === c.targetId)?.name ?? 'route'}`
            : c.targetType === 'pin'
              ? `Focus: ${animation.animatedPins.find((p) => p.id === c.targetId)?.label || 'pin'}`
              : 'Pin tour',
        color: '#2F80FF',
        start: c.startTime,
        end: c.endTime,
      })),
    }),
    [animation.routes, animation.countryHighlights, animation.animatedPins, animation.followClips]
  );

  // Lanes are frozen while dragging so bars do not jump between rows.
  if (!dragging) {
    lanesRef.current = {
      route: assignLanes(bars.route, dur),
      country: assignLanes(bars.country, dur),
      pin: assignLanes(bars.pin, dur),
      follow: assignLanes(bars.follow, dur),
    };
  }
  const laneCount = (kind: BarKind) => {
    const vals = Object.values(lanesRef.current[kind]);
    return vals.length === 0 ? 1 : Math.max(...vals) + 1;
  };

  const xToTime = (clientX: number) => {
    const rect = contentRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    return (clientX - rect.left) / pxPerSecRef.current;
  };

  const snapTargets = (excludeKf?: Set<string>, excludeBar?: string): number[] => {
    const out: number[] = [currentTime, 0, dur];
    for (const k of keyframes) if (!excludeKf || !excludeKf.has(k.id)) out.push(k.time);
    for (const kind of ['route', 'country', 'pin', 'follow'] as BarKind[]) {
      for (const b of bars[kind]) {
        if (b.id === excludeBar) continue;
        out.push(b.start);
        if (b.end != null) out.push(b.end);
      }
    }
    return out;
  };

  const beginDrag = (
    e: ReactPointerEvent,
    handlers: { onMove: (dxSec: number) => void; onEnd?: (moved: boolean) => void }
  ) => {
    e.preventDefault();
    e.stopPropagation();
    rootRef.current?.focus({ preventScroll: true });
    const startX = e.clientX;
    let moved = false;
    onBeginBatch();
    setDragging(true);
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (!moved && Math.abs(dx) < 3) return;
      moved = true;
      handlers.onMove(dx / pxPerSecRef.current);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setDragging(false);
      onEndBatch();
      handlers.onEnd?.(moved);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const startScrub = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    rootRef.current?.focus({ preventScroll: true });
    const kfTimes = keyframes.map((k) => k.time).concat([0, dur]);
    const apply = (clientX: number) => {
      const t = clamp(xToTime(clientX), 0, dur);
      onScrub(snapTime(t, kfTimes, pxPerSecRef.current, snapOn, false));
    };
    apply(e.clientX);
    const move = (ev: PointerEvent) => apply(ev.clientX);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const startKeyframeDrag = (e: ReactPointerEvent, id: string) => {
    if (e.button !== 0) return;
    let ids = selectedKf.filter((x) => selectedSet.has(x));
    if (e.shiftKey) {
      e.stopPropagation();
      e.preventDefault();
      ids = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
      setSelectedKf(ids);
      if (!ids.includes(id)) return;
    } else if (!ids.includes(id)) {
      ids = [id];
      setSelectedKf(ids);
    }

    const group = new Set(ids);
    const initial = new Map<string, number>();
    for (const k of keyframes) if (group.has(k.id)) initial.set(k.id, k.time);
    const anchorInit = initial.get(id) ?? 0;
    const times = [...initial.values()];
    const minInit = Math.min(...times);
    const maxInit = Math.max(...times);
    const targets = snapTargets(group);

    beginDrag(e, {
      onMove: (dxSec) => {
        const snapped = snapTime(anchorInit + dxSec, targets, pxPerSecRef.current, snapOn);
        const delta = clamp(snapped - anchorInit, -minInit, dur - maxInit);
        onChangeAnimation((prev) => ({
          ...prev,
          keyframes: prev.keyframes.map((k) =>
            initial.has(k.id) ? { ...k, time: round2((initial.get(k.id) ?? k.time) + delta) } : k
          ),
        }));
      },
      onEnd: (moved) => {
        if (moved) onResyncCamera();
        else if (!e.shiftKey) onJumpToTime(anchorInit);
      },
    });
  };

  const applyBar = (kind: BarKind, id: string, start: number, end: number | null) => {
    onChangeAnimation((prev) => {
      if (kind === 'route') {
        return {
          ...prev,
          routes: prev.routes.map((r) =>
            r.id === id ? { ...r, startTime: start, endTime: end ?? r.endTime } : r
          ),
        };
      }
      if (kind === 'follow') {
        return {
          ...prev,
          followClips: (prev.followClips ?? []).map((c) =>
            c.id === id ? { ...c, startTime: start, endTime: end ?? c.endTime } : c
          ),
        };
      }
      if (kind === 'country') {
        return {
          ...prev,
          countryHighlights: prev.countryHighlights.map((h) =>
            h.id === id ? { ...h, startTime: start, endTime: end } : h
          ),
        };
      }
      return {
        ...prev,
        animatedPins: prev.animatedPins.map((p) =>
          p.id === id ? { ...p, startTime: start, endTime: end } : p
        ),
      };
    });
  };

  const startBarDrag = (e: ReactPointerEvent, item: BarItem, mode: 'move' | 'left' | 'right') => {
    if (e.button !== 0) return;
    const initStart = item.start;
    const initEnd = item.end;
    const effEnd = initEnd ?? dur;
    const length = effEnd - initStart;
    const targets = snapTargets(undefined, item.id);
    const snap = (v: number) => snapTime(v, targets, pxPerSecRef.current, snapOn);

    beginDrag(e, {
      onMove: (dxSec) => {
        let nextStart = initStart;
        let nextEnd = initEnd;
        if (mode === 'move') {
          const raw = initStart + dxSec;
          let s = snap(raw);
          if (initEnd != null) {
            const alt = snap(raw + length) - length;
            if (Math.abs(alt - raw) < Math.abs(s - raw)) s = alt;
          }
          s = clamp(s, 0, Math.max(0, dur - (initEnd == null ? MIN_BAR_SEC : length)));
          nextStart = s;
          nextEnd = initEnd == null ? null : s + length;
        } else if (mode === 'left') {
          nextStart = clamp(snap(initStart + dxSec), 0, effEnd - MIN_BAR_SEC);
        } else {
          nextEnd = clamp(snap(effEnd + dxSec), initStart + MIN_BAR_SEC, dur);
        }
        applyBar(item.kind, item.id, round2(nextStart), nextEnd == null ? null : round2(nextEnd));
      },
      onEnd: (moved) => {
        if (!moved) onJumpToTime(initStart);
        else onResyncCamera();
      },
    });
  };

  const deleteSelectedKeyframes = () => {
    if (selectedSet.size === 0) return;
    const ids = new Set(selectedSet);
    onChangeAnimation((prev) => ({ ...prev, keyframes: prev.keyframes.filter((k) => !ids.has(k.id)) }));
    setSelectedKf([]);
    onResyncCamera();
  };

  const handleKeyDown = (e: ReactKeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const key = e.key.toLowerCase();
    const mod = e.metaKey || e.ctrlKey;
    const stop = () => {
      e.preventDefault();
      e.stopPropagation();
    };

    if (mod && key === 'z') {
      stop();
      if (e.shiftKey) onRedo();
      else onUndo();
      return;
    }
    if (mod && key === 'y') {
      stop();
      onRedo();
      return;
    }
    if (mod || e.altKey) return;

    if (key === 'k') {
      stop();
      onAddKeyframe();
    } else if ((key === 'delete' || key === 'backspace') && selectedSet.size > 0) {
      stop();
      deleteSelectedKeyframes();
    } else if (key === 'escape' && selectedSet.size > 0) {
      stop();
      setSelectedKf([]);
    } else if (key === ' ' && tag !== 'BUTTON') {
      stop();
      onTogglePlay();
    } else if (key === 'arrowleft' || key === 'arrowright') {
      stop();
      const step = e.shiftKey ? 1 : 1 / animation.fps;
      const next = currentTime + (key === 'arrowright' ? step : -step);
      onScrub(clamp(Math.round(next * 1000) / 1000, 0, dur));
    }
  };

  // Ruler ticks (memoised: the dock re-renders every frame during playback).
  const ticks = useMemo(() => {
    const step = pickTickStep(pxPerSec);
    const minorDiv = step <= 0.1 ? 1 : step === 0.2 ? 2 : step === 2 ? 4 : step === 15 ? 3 : 5;
    const minorGap = (step * pxPerSec) / minorDiv;
    const count = Math.floor(dur / step + 1e-6);
    const out: ReactElement[] = [];
    for (let i = 0; i <= count; i++) {
      const t = i * step;
      const left = t * pxPerSec;
      out.push(
        <div key={`M${i}`} className="absolute top-0 bottom-0" style={{ left }}>
          <div className="absolute bottom-0 w-px h-2.5 bg-[#6B7A70]" />
          <span className="absolute top-[3px] left-1 text-[12px] leading-none font-mono text-[#859489] whitespace-nowrap">
            {formatTick(t, step)}
          </span>
        </div>
      );
      if (minorDiv > 1 && minorGap >= 6) {
        for (let m = 1; m < minorDiv; m++) {
          const mt = t + (step / minorDiv) * m;
          if (mt > dur + 1e-6) break;
          out.push(
            <div
              key={`m${i}-${m}`}
              className="absolute bottom-0 w-px h-1.5 bg-[#3C4A41]"
              style={{ left: mt * pxPerSec }}
            />
          );
        }
      }
    }
    return out;
  }, [dur, pxPerSec]);

  // Tilt (pitch) over time, sampled from the same camera evaluation the preview and export use.
  const TILT_H = ROW_H + 6;
  const tiltPath = useMemo(() => {
    if (keyframes.length < 2) return null;
    const flat = { centerLon: 0, centerLat: 0, zoom: 0, pitch: 0, bearing: 0 };
    const n = Math.min(240, Math.max(24, Math.round(contentW / 5)));
    const pts: string[] = [];
    for (let i = 0; i <= n; i++) {
      const t = (dur * i) / n;
      const cam = evaluateCameraAtTime(keyframes, t, flat);
      const y = TILT_H - 3 - (clamp(cam.pitch, 0, 85) / 85) * (TILT_H - 6);
      pts.push(`${(t * pxPerSec).toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [keyframes, dur, contentW, pxPerSec, TILT_H]);

  const playheadLeft = LABEL_W + clamp(currentTime, 0, dur) * pxPerSec;

  const renderBarTrack = (kind: BarKind, label: string) => {
    const lanes = lanesRef.current[kind];
    const rows = laneCount(kind);
    return (
      <div className="flex" key={kind}>
        <div
          className="sticky left-0 z-40 shrink-0 bg-[#0E1510] flex items-center justify-end pr-2 text-[12px] text-[#859489]"
          style={{ width: LABEL_W }}
        >
          {label}
        </div>
        <div
          className="relative bg-[#161D18] border-y border-[#2A352D]"
          style={{ width: contentW, height: rows * ROW_H + 4 }}
          onPointerDown={startScrub}
        >
          {bars[kind].map((item) => {
            const left = item.start * pxPerSec;
            const width = Math.max(8, ((item.end ?? dur) - item.start) * pxPerSec);
            const lane = lanes[item.id] ?? 0;
            return (
              <div
                key={item.id}
                onPointerDown={(e) => startBarDrag(e, item, 'move')}
                title={`${item.label || label}  ${item.start.toFixed(2)}s – ${(item.end ?? dur).toFixed(2)}s`}
                className="absolute rounded-[3px] cursor-grab active:cursor-grabbing select-none"
                style={{
                  left,
                  width,
                  top: lane * ROW_H + 3,
                  height: ROW_H - 4,
                  backgroundColor: item.color,
                  opacity: 0.9,
                }}
              >
                <span className="block px-2 text-[12px] leading-[14px] font-bold text-[#09100B] truncate pointer-events-none">
                  {item.label}
                </span>
                <div
                  className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize bg-black/25 hover:bg-black/50 rounded-l-[3px]"
                  onPointerDown={(e) => startBarDrag(e, item, 'left')}
                />
                <div
                  className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize bg-black/25 hover:bg-black/50 rounded-r-[3px]"
                  onPointerDown={(e) => startBarDrag(e, item, 'right')}
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const toolBtn =
    'px-2 py-0.5 rounded-[5px] text-[13px] font-medium bg-[#1A211C] hover:bg-[#242C27] text-[#BBCABE] border border-[#3C4A41] cursor-pointer disabled:opacity-40 disabled:cursor-default disabled:hover:bg-[#1A211C]';

  return (
    <section
      ref={rootRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="shrink-0 bg-[#161D18] border-t border-[#3C4A41] select-none outline-none"
    >
      {/* Transport Bar */}
      <div className="h-[40px] px-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRewind}
            title="Rewind to Start"
            className="w-7 h-7 rounded-[6px] flex items-center justify-center bg-[#1A211C] hover:bg-[#242C27] text-[#BBCABE] hover:text-[#DCE5DC] border border-[#3C4A41] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] text-[13px] font-semibold bg-[#16C784] text-[#003822] hover:bg-[#27E39A] transition-colors duration-[120ms] cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <label className="inline-flex items-center gap-1.5 text-[13px] text-[#BBCABE] cursor-pointer ml-1">
            <input
              type="checkbox"
              checked={loop}
              onChange={(e) => onToggleLoop(e.target.checked)}
              className="accent-[#16C784] cursor-pointer"
            />
            <span>Loop</span>
          </label>

          <span className="font-mono text-[13px] tabular-nums text-[#47E49E] ml-2">
            {currentTime.toFixed(2)}s / {dur.toFixed(1)}s
          </span>
        </div>

        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-[13px] text-[#BBCABE]">
            <span>Duration</span>
            <input
              type="number"
              min={2}
              max={120}
              step={1}
              value={dur}
              onChange={(e) => onChangeDuration(Math.max(2, Math.min(120, Number(e.target.value) || 10)))}
              className="w-14 bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-0.5 text-[13px] font-mono text-[#DCE5DC] text-right focus:outline-none focus:border-[#16C784]"
            />
            <span className="text-[#859489] font-mono text-[13px]">s</span>
          </label>

          <select
            value={animation.fps}
            onChange={(e) => onChangeFps(Number(e.target.value) as 24 | 30 | 60)}
            className="bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-2 py-0.5 text-[13px] font-mono text-[#DCE5DC] focus:outline-none focus:border-[#16C784] cursor-pointer"
          >
            <option value={24}>24 FPS</option>
            <option value={30}>30 FPS</option>
            <option value={60}>60 FPS</option>
          </select>

          <button
            type="button"
            onClick={onToggleOpen}
            title={open ? 'Collapse Timeline Tracks' : 'Expand Timeline Tracks'}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[13px] font-medium bg-[#1A211C] hover:bg-[#242C27] text-[#BBCABE] border border-[#3C4A41] cursor-pointer"
          >
            <span>Tracks</span>
            {open ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {open && (
        <>
          {/* Tools row */}
          <div className="h-7 px-3 flex items-center gap-2 border-t border-[#3C4A41] bg-[#161D18]">
            <button type="button" className={toolBtn} onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)">
              Undo
            </button>
            <button type="button" className={toolBtn} onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)">
              Redo
            </button>
            <span className="w-px h-4 bg-[#3C4A41] mx-1" />
            <button type="button" className={toolBtn} onClick={onAddKeyframe} title="Save camera keyframe at playhead (K)">
              + Keyframe
            </button>
            <button
              type="button"
              className={toolBtn}
              onClick={deleteSelectedKeyframes}
              disabled={selectedSet.size === 0}
              title="Delete selected keyframes (Del)"
            >
              Delete{selectedSet.size > 1 ? ` (${selectedSet.size})` : ''}
            </button>
            <span className="w-px h-4 bg-[#3C4A41] mx-1" />
            <label className="inline-flex items-center gap-1.5 text-[13px] text-[#BBCABE] cursor-pointer">
              <input
                type="checkbox"
                checked={snapOn}
                onChange={(e) => setSnapOn(e.target.checked)}
                className="accent-[#16C784] cursor-pointer"
              />
              <span>Snap</span>
            </label>
            <label
              className="inline-flex items-center gap-1.5 text-[13px] text-[#BBCABE] cursor-pointer"
              title="While on, moving the map by hand saves a camera keyframe at the playhead"
            >
              <input
                type="checkbox"
                checked={autoKey}
                onChange={(e) => onToggleAutoKey(e.target.checked)}
                className="accent-[#16C784] cursor-pointer"
              />
              <span>Auto-key</span>
            </label>
            <div className="ml-auto flex items-center gap-1.5">
              <span className="text-[12px] text-[#859489] hidden md:inline">Ctrl + Scroll to zoom</span>
              <button type="button" className={toolBtn} onClick={() => zoomBy(1 / 1.6)} disabled={zoom <= MIN_ZOOM} title="Zoom out">
                −
              </button>
              <span className="font-mono text-[12px] text-[#859489] w-9 text-center tabular-nums">
                {zoom.toFixed(1)}×
              </span>
              <button type="button" className={toolBtn} onClick={() => zoomBy(1.6)} disabled={zoom >= MAX_ZOOM} title="Zoom in">
                +
              </button>
              <button
                type="button"
                className={toolBtn}
                onClick={() => applyZoom(1, currentTime, LABEL_W + usableW / 2)}
                disabled={zoom === 1}
                title="Fit whole timeline"
              >
                Fit
              </button>
            </div>
          </div>

          {/* Scrollable timeline */}
          <div
            ref={scrollerRef}
            className="relative overflow-auto max-h-[220px] border-t border-[#3C4A41] bg-[#0E1510]"
          >
            <div className="relative" style={{ width: LABEL_W + contentW + RIGHT_PAD, minWidth: '100%' }}>
              {/* Ruler */}
              <div className="sticky top-0 z-30 flex h-6 bg-[#0E1510] border-b border-[#2A352D]">
                <div className="sticky left-0 z-40 shrink-0 bg-[#0E1510]" style={{ width: LABEL_W }} />
                <div
                  ref={contentRef}
                  className="relative cursor-ew-resize"
                  style={{ width: contentW }}
                  onPointerDown={startScrub}
                >
                  {ticks}
                </div>
              </div>

              {/* Playhead */}
              <div
                className="absolute top-0 bottom-0 z-[35] pointer-events-none"
                style={{ left: playheadLeft }}
              >
                <div className="absolute top-0 bottom-0 w-[1.5px] -translate-x-1/2 bg-[#47E49E]" />
                <div className="absolute top-0 -translate-x-1/2 w-2.5 h-3 rounded-b-[3px] bg-[#47E49E]" />
              </div>

              {/* Camera track */}
              <div className="flex">
                <div
                  className="sticky left-0 z-40 shrink-0 bg-[#0E1510] flex items-center justify-end pr-2 text-[12px] text-[#859489]"
                  style={{ width: LABEL_W }}
                >
                  Camera
                </div>
                <div
                  className="relative bg-[#161D18] border-y border-[#2A352D]"
                  style={{ width: contentW, height: ROW_H + 6 }}
                  onPointerDown={(e) => {
                    startScrub(e);
                    setSelectedKf([]);
                  }}
                >
                  {sortedKeyframes.slice(1).map((kf, i) => {
                    const prev = sortedKeyframes[i];
                    return (
                      <div
                        key={`seg-${kf.id}`}
                        className="absolute top-1/2 h-px bg-[#2F80FF]/40 pointer-events-none"
                        style={{ left: prev.time * pxPerSec, width: Math.max(0, (kf.time - prev.time) * pxPerSec) }}
                      />
                    );
                  })}
                  {keyframes.map((kf) => {
                    const selected = selectedSet.has(kf.id);
                    return (
                      <div
                        key={kf.id}
                        onPointerDown={(e) => startKeyframeDrag(e, kf.id)}
                        title={`Camera keyframe @ ${kf.time.toFixed(2)}s — drag to move, Shift+click for multi-select`}
                        className="absolute top-1/2 w-3 h-3 -mt-1.5 -ml-1.5 rotate-45 cursor-grab active:cursor-grabbing"
                        style={{
                          left: kf.time * pxPerSec,
                          backgroundColor: selected ? '#FFFFFF' : '#2F80FF',
                          border: `1.5px solid ${selected ? '#2F80FF' : '#09100B'}`,
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              {tiltPath && (
                <div className="flex">
                  <div
                    className="sticky left-0 z-40 shrink-0 bg-[#0E1510] flex items-center justify-end pr-2 text-[12px] text-[#859489]"
                    style={{ width: LABEL_W }}
                  >
                    Tilt
                  </div>
                  <div
                    className="relative bg-[#161D18] border-b border-[#2A352D]"
                    style={{ width: contentW, height: TILT_H }}
                    onPointerDown={startScrub}
                    title="Camera tilt over time (0° flat to 85°)"
                  >
                    <svg width={contentW} height={TILT_H} className="absolute inset-0 pointer-events-none">
                      <line x1={0} x2={contentW} y1={TILT_H - 3} y2={TILT_H - 3} stroke="#2A352D" strokeWidth={1} />
                      <polyline points={tiltPath} fill="none" stroke="#8CC4FF" strokeWidth={1.5} strokeLinejoin="round" />
                    </svg>
                  </div>
                </div>
              )}

              {renderBarTrack('follow', 'Follow')}
              {renderBarTrack('country', 'Countries')}
              {renderBarTrack('route', 'Routes')}
              {renderBarTrack('pin', 'Pins')}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
