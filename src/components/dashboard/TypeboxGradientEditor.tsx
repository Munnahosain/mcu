"use client";

import React, { useRef, useState } from "react";
import { EyeDropperButton } from "@/components/dashboard/EyeDropperButton";
import { colorAt } from "@/lib/typebox/vector";
import type { GradientSpec } from "@/lib/typebox/types";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Gradient bar with draggable colour stops, like the gradient editors in Photoshop and Illustrator. */
export default function GradientEditor({ value, onChange, onCommit }: { value: GradientSpec; onChange: (spec: GradientSpec) => void; onCommit?: () => void }) {
  const barRef = useRef<HTMLDivElement | null>(null);
  const [selected, setSelected] = useState(0);
  const stops = value.stops;
  const index = Math.min(selected, stops.length - 1);
  const current = stops[index];

  const css = `linear-gradient(90deg, ${[...stops].sort((a, b) => a.pos - b.pos).map((s) => `${s.color} ${Math.round(s.pos * 100)}%`).join(", ")})`;
  const setStops = (next: GradientSpec["stops"]) => onChange({ ...value, stops: next });
  const patch = (i: number, change: Partial<GradientSpec["stops"][number]>) => setStops(stops.map((s, k) => (k === i ? { ...s, ...change } : s)));
  const positionAt = (clientX: number) => {
    const rect = barRef.current?.getBoundingClientRect();
    return rect && rect.width ? clamp01((clientX - rect.left) / rect.width) : 0;
  };

  const addAt = (event: React.PointerEvent) => {
    if (event.target !== event.currentTarget) return;
    const pos = positionAt(event.clientX);
    const sorted = [...stops].sort((a, b) => a.pos - b.pos);
    onCommit?.();
    setStops([...stops, { pos, color: colorAt(sorted, pos) }]);
    setSelected(stops.length);
  };

  const drag = (i: number) => (event: React.PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelected(i);
    onCommit?.();
  };
  const move = (i: number) => (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.buttons !== 1 || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    patch(i, { pos: Math.round(positionAt(event.clientX) * 100) / 100 });
  };

  return (
    <div className="space-y-3">
      <div className="relative pb-4">
        <div ref={barRef} onPointerDown={addAt} className="h-6 w-full cursor-copy rounded-md border border-[var(--card-border)]" style={{ background: css }} aria-label="Gradient bar. Click to add a colour stop." />
        {stops.map((stop, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Colour stop ${i + 1}`}
            onPointerDown={drag(i)}
            onPointerMove={move(i)}
            className={`absolute top-4 h-4 w-3 -translate-x-1/2 cursor-ew-resize rounded-sm border-2 ${i === index ? "border-primary" : "border-[var(--card-border)]"}`}
            style={{ left: `${stop.pos * 100}%`, background: stop.color }}
          />
        ))}
      </div>

      <div className="flex items-center gap-2 text-xs">
        <input type="color" value={current.color} onPointerDown={() => onCommit?.()} onChange={(e) => patch(index, { color: e.target.value })} className="h-8 w-10 cursor-pointer rounded-md border border-[var(--card-border)] bg-transparent" aria-label="Stop colour" />
        <EyeDropperButton onPick={(color) => { onCommit?.(); patch(index, { color }); }} />
        <label className="flex items-center gap-1">Position
          <input type="number" min={0} max={100} value={Math.round(current.pos * 100)} onChange={(e) => patch(index, { pos: clamp01((Number(e.target.value) || 0) / 100) })} className="w-14 rounded-md border border-[var(--card-border)] bg-[var(--input-bg)] px-1.5 py-1 font-mono" aria-label="Stop position in percent" />%
        </label>
        <button type="button" disabled={stops.length <= 2} onClick={() => { onCommit?.(); setStops(stops.filter((_, k) => k !== index)); setSelected(0); }} className="studio-hbtn !px-2 !py-1 !text-[13px] disabled:opacity-40">Delete stop</button>
      </div>

      <div className="flex items-center gap-2 text-xs">
        <select value={value.type} onChange={(e) => onChange({ ...value, type: e.target.value as GradientSpec["type"] })} className="rounded-md border border-[var(--card-border)] bg-[var(--input-bg)] px-1.5 py-1" aria-label="Gradient type">
          <option value="linear">Linear</option>
          <option value="radial">Radial</option>
        </select>
        {value.type === "linear" && (
          <label className="flex flex-1 items-center gap-1">Angle
            <input type="range" min={0} max={360} step={1} value={value.angle} onPointerDown={() => onCommit?.()} onChange={(e) => onChange({ ...value, angle: Number(e.target.value) })} className="flex-1" aria-label="Gradient angle" />
            <span className="w-8 text-right font-mono">{Math.round(value.angle)}°</span>
          </label>
        )}
        <button type="button" onClick={() => { onCommit?.(); setStops(stops.map((s) => ({ ...s, pos: 1 - s.pos }))); }} className="studio-hbtn !px-2 !py-1 !text-[13px]">Reverse</button>
      </div>
    </div>
  );
}
