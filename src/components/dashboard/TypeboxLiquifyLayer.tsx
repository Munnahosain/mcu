"use client";

import React, { useRef, useState } from "react";
import type { LiquifyGesture, LiquifyMode } from "@/lib/typebox/types";

export interface Brush {
  mode: LiquifyMode;
  size: number;
  strength: number; // percent
  hardness: number; // percent
}

/**
 * Brush over the artboard. Dragging records points; every point says where the brush is and how far
 * it moved, so the same strokes can be replayed on the artwork at any size.
 */
export default function LiquifyLayer({
  width, height, zoom, brush, onStart, onPoint,
}: {
  width: number;
  height: number;
  zoom: number;
  brush: Brush;
  onStart: (gesture: LiquifyGesture) => void;
  onPoint: (point: [number, number, number, number]) => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const last = useRef<{ x: number; y: number; sx: number; sy: number } | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);

  const at = (event: React.PointerEvent) => {
    const rect = ref.current!.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / zoom, y: (event.clientY - rect.top) / zoom };
  };
  const spacing = Math.max(2, brush.size / 6);

  const down = (event: React.PointerEvent) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const p = at(event);
    last.current = { x: p.x, y: p.y, sx: p.x, sy: p.y };
    onStart({ mode: brush.mode, radius: brush.size / 2, strength: brush.strength / 100, hardness: brush.hardness / 100, points: [] });
    // Pinch, bulge and twirl act where the brush is placed, even before it moves.
    if (brush.mode !== "push") onPoint([p.x, p.y, 0, 0]);
  };
  const move = (event: React.PointerEvent) => {
    const p = at(event);
    setHover(p);
    const from = last.current;
    if (!from || event.buttons !== 1) return;
    if (Math.hypot(p.x - from.sx, p.y - from.sy) < spacing) return;
    onPoint([p.x, p.y, p.x - from.sx, p.y - from.sy]);
    last.current = { x: p.x, y: p.y, sx: p.x, sy: p.y };
  };
  const up = () => { last.current = null; };

  return (
    <div
      ref={ref}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={() => { setHover(null); last.current = null; }}
      className="absolute inset-0 z-30 touch-none"
      style={{ width: width * zoom, height: height * zoom, cursor: "none" }}
      aria-label="Liquify brush area"
    >
      {hover && (
        <div
          className="pointer-events-none absolute rounded-full border border-white mix-blend-difference"
          style={{ left: (hover.x - brush.size / 2) * zoom, top: (hover.y - brush.size / 2) * zoom, width: brush.size * zoom, height: brush.size * zoom }}
        />
      )}
    </div>
  );
}
