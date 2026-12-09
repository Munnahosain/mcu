'use client';
import { useRef, useState } from 'react';
import type { Keyframe } from './sceneCustomize';

type Props = {
  keys: Keyframe[];
  duration: number;
  currentTime: number;
  label: string;
  onSeek: (time: number) => void;
  onMove: (index: number, time: number) => void;
};

/** Timeline row with one diamond per keyframe: click to jump, drag to retime. */
export function KeyTrack({ keys, duration, currentTime, label, onSeek, onMove }: Props) {
  const area = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ index: number; t: number } | null>(null);
  const timeAt = (clientX: number) => {
    const rect = area.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    return Math.round(Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * duration * 10) / 10;
  };
  return (
    <div className="motion-timeline-track">
      <span className="motion-timeline-track-name" title={label}>Keys · {label}</span>
      <div ref={area} className="relative h-4 min-w-0 flex-1 rounded border border-[var(--card-border)]">
        {keys.map((key, index) => {
          const t = drag?.index === index ? drag.t : key.t;
          const active = Math.abs(t - currentTime) < 0.05;
          return (
            <button
              key={index}
              type="button"
              title={`${t.toFixed(1)}s · drag to move`}
              aria-label={`Keyframe at ${t.toFixed(1)} seconds`}
              onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setDrag({ index, t: key.t }); onSeek(key.t); }}
              onPointerMove={(event) => { if (drag?.index === index) setDrag({ index, t: timeAt(event.clientX) }); }}
              onPointerUp={() => { if (drag?.index === index) { if (Math.abs(drag.t - key.t) >= 0.05) onMove(index, drag.t); setDrag(null); } }}
              className="p-0"
              style={{ width: 10, height: 10, borderRadius: 2, border: '1px solid var(--primary)', background: active ? 'var(--primary)' : 'var(--card-bg)', position: 'absolute', top: '50%', left: `${duration > 0 ? (t / duration) * 100 : 0}%`, transform: 'translate(-50%, -50%) rotate(45deg)', cursor: 'ew-resize', touchAction: 'none' }}
            />
          );
        })}
      </div>
    </div>
  );
}
