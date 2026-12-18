"use client";

import React from "react";
import type { Guide } from "@/lib/typebox/snap";

const THICKNESS = 18;

function stepFor(zoom: number) {
  return [10, 20, 50, 100, 200, 500, 1000].find((s) => s * zoom >= 48) ?? 1000;
}

/**
 * Rulers along the top and left edge of the artboard. Dragging from a ruler
 * into the artboard drops a guide.
 */
export default function TypeboxRulers({
  width,
  height,
  zoom,
  onAddGuide,
  artboardRef,
}: {
  width: number;
  height: number;
  zoom: number;
  onAddGuide: (guide: Guide) => void;
  artboardRef: React.RefObject<HTMLDivElement | null>;
}) {
  const step = stepFor(zoom);
  const ticks = (length: number) => Array.from({ length: Math.floor(length / step) + 1 }, (_, i) => i * step);

  const start = (axis: "x" | "y") => (event: React.PointerEvent) => {
    event.preventDefault();
    const move = () => undefined;
    const up = (e: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const rect = artboardRef.current?.getBoundingClientRect();
      if (!rect) return;
      const pos = axis === "x" ? (e.clientX - rect.left) / zoom : (e.clientY - rect.top) / zoom;
      if (pos > 0 && pos < (axis === "x" ? width : height)) onAddGuide({ axis, pos: Math.round(pos) });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const common = "absolute select-none bg-[var(--card-bg)] text-[12px] text-[var(--text-muted)]";
  return (
    <>
      <svg aria-label="Horizontal ruler" className={`${common} cursor-row-resize`} style={{ left: THICKNESS, top: 0, width: width * zoom, height: THICKNESS }} onPointerDown={start("y")}>
        {ticks(width).map((v) => (
          <g key={v}>
            <line x1={v * zoom} x2={v * zoom} y1={THICKNESS - 6} y2={THICKNESS} stroke="currentColor" />
            <text x={v * zoom + 2} y={9} fill="currentColor">{v}</text>
          </g>
        ))}
      </svg>
      <svg aria-label="Vertical ruler" className={`${common} cursor-col-resize`} style={{ left: 0, top: THICKNESS, width: THICKNESS, height: height * zoom }} onPointerDown={start("x")}>
        {ticks(height).map((v) => (
          <g key={v}>
            <line y1={v * zoom} y2={v * zoom} x1={THICKNESS - 6} x2={THICKNESS} stroke="currentColor" />
            <text x={2} y={v * zoom + 10} fill="currentColor" transform={`rotate(-90 5 ${v * zoom + 10})`}>{v}</text>
          </g>
        ))}
      </svg>
    </>
  );
}

export const RULER_THICKNESS = THICKNESS;
