"use client";

import { useRef, useState } from "react";
import type { ParsedLogo } from "@/lib/logo-construction/engine";
import { shapeBox } from "@/lib/logo-construction/parts";
import type { IconFocus, IconRect } from "@/lib/logo-construction/icon-focus";

/** Shows the whole logo; drag a box over the part that should become the icon. */
export default function IconFocusPicker({ parsed, fullSrc, selected, focus, onChange }: {
  parsed: ParsedLogo;
  fullSrc: string;
  selected: number[];
  focus: IconFocus;
  onChange: (f: IconFocus) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<IconRect | null>(null);
  const { x, y, w, h } = parsed.bbox;

  const sel = selected.length ? selected.map((i) => shapeBox(parsed.shapes[i])).reduce((a, b) => {
    const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y);
    return { x: x0, y: y0, w: Math.max(a.x + a.w, b.x + b.w) - x0, h: Math.max(a.y + a.h, b.y + b.h) - y0 };
  }) : null;

  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const start = useRef<{ x: number; y: number } | null>(null);

  const box = drag
    ? { l: Math.min(drag.x0, drag.x1), t: Math.min(drag.y0, drag.y1), w: Math.abs(drag.x1 - drag.x0), h: Math.abs(drag.y1 - drag.y0) }
    : sel ? { l: (sel.x - x) / w, t: (sel.y - y) / h, w: sel.w / w, h: sel.h / h } : null;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="studio-label">Icon focus</span>
        <span className="flex gap-3">
          <button type="button" className={`text-[12px] font-medium hover:underline ${focus.kind === "auto" ? "text-[var(--s-on-surface-variant)]" : "text-[var(--primary)]"}`} onClick={() => onChange({ kind: "auto" })}>Auto</button>
          <button type="button" className={`text-[12px] font-medium hover:underline ${focus.kind === "all" ? "text-[var(--s-on-surface-variant)]" : "text-[var(--primary)]"}`} onClick={() => onChange({ kind: "all" })}>Whole logo</button>
        </span>
      </div>
      <div
        ref={ref}
        className="relative w-full cursor-crosshair touch-none select-none overflow-hidden rounded-[8px] border border-[var(--s-outline-variant)] bg-white"
        style={{ aspectRatio: `${w} / ${h}`, maxHeight: 200 }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); const p = pos(e); start.current = p; setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y }); }}
        onPointerMove={(e) => { if (!start.current) return; const p = pos(e); setDrag({ x0: start.current.x, y0: start.current.y, x1: p.x, y1: p.y }); }}
        onPointerUp={(e) => {
          const s0 = start.current; start.current = null;
          if (!s0) return;
          const p = pos(e);
          setDrag(null);
          if (Math.abs(p.x - s0.x) > 0.02 && Math.abs(p.y - s0.y) > 0.02) onChange({ kind: "rect", rect: { x0: s0.x, y0: s0.y, x1: p.x, y1: p.y } });
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={fullSrc} alt="" draggable={false} className="pointer-events-none h-full w-full object-contain" />
        {box && (
          <div className="pointer-events-none absolute rounded-[4px] border-2 border-[var(--primary)] bg-[color-mix(in_srgb,var(--primary)_12%,transparent)]"
            style={{ left: `${box.l * 100}%`, top: `${box.t * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />
        )}
      </div>
      <p className="studio-hud-label !whitespace-normal">App icons and patterns use this part only. Drag a box over the part you want (the rest of the logo is left out).</p>
    </div>
  );
}
