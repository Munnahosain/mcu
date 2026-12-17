"use client";

import React, { useEffect, useRef, useState } from "react";
import { Circle, Dices, Droplets, Grid3x3, Hand, ImagePlus, Minus, MousePointer2, MousePointerClick, PenTool, Pipette, Square, Star, Triangle, Type, ZoomIn, type LucideIcon } from "lucide-react";
import type { VectorShapeKind } from "@/lib/typebox/document";
import { IconBtn, Swatch } from "@/components/dashboard/TypeboxUi";

export type Tool = "select" | "node" | "pen" | VectorShapeKind | "text" | "hand" | "zoom" | "eyedropper";

export const SHAPE_TOOLS: { tool: VectorShapeKind; icon: LucideIcon; title: string }[] = [
  { tool: "rectangle", icon: Square, title: "Rectangle (R)" },
  { tool: "ellipse", icon: Circle, title: "Ellipse (E)" },
  { tool: "triangle", icon: Triangle, title: "Triangle (Y)" },
  { tool: "star", icon: Star, title: "Star (S)" },
  { tool: "line", icon: Minus, title: "Line (L)" },
];

function ShapeGroup({ tool, setTool, last, setLast }: { tool: Tool; setTool: (t: Tool) => void; last: VectorShapeKind; setLast: (k: VectorShapeKind) => void }) {
  const [open, setOpen] = useState(false);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);
  const current = SHAPE_TOOLS.find((s) => s.tool === last) ?? SHAPE_TOOLS[0];
  const clear = () => { if (hold.current) clearTimeout(hold.current); hold.current = null; };
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("pointerdown", away);
    return () => window.removeEventListener("pointerdown", away);
  }, [open]);
  useEffect(() => () => clear(), []);
  const active = SHAPE_TOOLS.some((s) => s.tool === tool);
  return (
    <div ref={ref} className="relative" onMouseEnter={() => { clear(); hold.current = setTimeout(() => setOpen(true), 380); }} onMouseLeave={() => { clear(); }}>
      <button
        type="button" title={`${current.title} — hold for more shapes`} aria-label="Shapes" aria-haspopup="menu" aria-expanded={open} data-tool="shapes"
        className={`tb-icon-btn relative ${active ? "is-active" : ""}`}
        onPointerDown={() => { clear(); hold.current = setTimeout(() => setOpen(true), 300); }}
        onPointerUp={clear}
        onClick={() => { if (!open) setTool(last); }}
        onContextMenu={(e) => { e.preventDefault(); setOpen(true); }}
      >
        <current.icon width={15} height={15} strokeWidth={1.8} />
        <span className="absolute bottom-[2px] right-[2px] h-0 w-0 border-b-[4px] border-l-[4px] border-b-current border-l-transparent opacity-70" aria-hidden />
      </button>
      {open ? (
        <div className="tb-pop absolute left-full top-0 z-[120] ml-1.5 flex flex-col gap-0.5 p-1" role="menu" onMouseLeave={() => setOpen(false)}>
          {SHAPE_TOOLS.map((s) => (
            <button key={s.tool} type="button" role="menuitem" title={s.title} aria-label={s.title} data-shape={s.tool}
              className={`tb-icon-btn !w-auto gap-2 px-2 ${tool === s.tool ? "is-active" : ""}`}
              onClick={() => { setLast(s.tool); setTool(s.tool); setOpen(false); }}>
              <s.icon width={15} height={15} strokeWidth={1.8} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function TypeboxToolbar({
  tool, setTool, lastShape, setLastShape, onPlace, fill, stroke, onFill, onStroke, onFillStart,
  patternOn, onPattern, liquifyOn, onLiquify, onRandom, disabled,
}: {
  tool: Tool; setTool: (t: Tool) => void; lastShape: VectorShapeKind; setLastShape: (k: VectorShapeKind) => void;
  onPlace: () => void; fill: string; stroke: string; onFill: (hex: string) => void; onStroke: (hex: string) => void; onFillStart: () => void;
  patternOn: boolean; onPattern: () => void; liquifyOn: boolean; onLiquify: () => void; onRandom: () => void; disabled?: boolean;
}) {
  const t = (id: Tool, icon: LucideIcon, title: string) => <IconBtn key={id} icon={icon} title={title} active={tool === id} disabled={disabled} onClick={() => setTool(id)} />;
  const sep = <div className="my-1 h-px w-5 self-center bg-[var(--s-outline-variant)]" />;
  return (
    <div role="toolbar" aria-label="Tools" aria-orientation="vertical" className="sticky top-3 z-20 flex shrink-0 flex-col items-center gap-1 self-start rounded-[10px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] p-1 shadow-sm">
      {t("select", MousePointer2, "Select (V)")}
      {t("node", MousePointerClick, "Direct select — edit points (A)")}
      {t("pen", PenTool, "Pen (P)")}
      <ShapeGroup tool={tool} setTool={setTool} last={lastShape} setLast={setLastShape} />
      {t("text", Type, "Text (T)")}
      <IconBtn icon={ImagePlus} title="Place image or SVG (Shift+Ctrl+P)" onClick={onPlace} disabled={disabled} />
      {sep}
      {t("hand", Hand, "Hand (H)")}
      {t("zoom", ZoomIn, "Zoom (Z, Alt-click zooms out)")}
      {t("eyedropper", Pipette, "Eyedropper (I)")}
      {sep}
      <IconBtn icon={Grid3x3} title="Pattern maker" active={patternOn} onClick={onPattern} disabled={disabled} />
      <IconBtn icon={Droplets} title="Liquify brush" active={liquifyOn} onClick={onLiquify} disabled={disabled} />
      <IconBtn icon={Dices} title="Random design (selected layers)" onClick={onRandom} disabled={disabled} />
      {sep}
      <Swatch title="Fill" value={fill} onChange={onFill} onStart={onFillStart} />
      <Swatch title="Stroke" value={stroke} onChange={onStroke} onStart={onFillStart} />
    </div>
  );
}
