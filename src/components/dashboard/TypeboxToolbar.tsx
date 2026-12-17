"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Circle, Dices, Droplets, GripVertical, Grid3x3, Hand, ImagePlus, Minus, MousePointer2, MousePointerClick, PenTool, Pipette, Square, Star, Triangle, Type, ZoomIn, type LucideIcon } from "lucide-react";
import type { VectorShapeKind } from "@/lib/typebox/document";
import { IconBtn, Swatch } from "@/components/dashboard/TypeboxUi";

export type Tool = "select" | "node" | "pen" | VectorShapeKind | "text" | "hand" | "zoom" | "eyedropper";
type Entry = { id: string; icon: LucideIcon; title: string };

export const SHAPE_TOOLS: { tool: VectorShapeKind; icon: LucideIcon; title: string }[] = [
  { tool: "rectangle", icon: Square, title: "Rectangle (R)" },
  { tool: "ellipse", icon: Circle, title: "Ellipse (E)" },
  { tool: "triangle", icon: Triangle, title: "Triangle (Y)" },
  { tool: "star", icon: Star, title: "Star (S)" },
  { tool: "line", icon: Minus, title: "Line (L)" },
];
const MOVE_TOOLS: Entry[] = [
  { id: "select", icon: MousePointer2, title: "Move (V)" },
  { id: "node", icon: MousePointerClick, title: "Edit points (A)" },
  { id: "hand", icon: Hand, title: "Hand (H, or hold Space)" },
  { id: "zoom", icon: ZoomIn, title: "Zoom (Z, Alt-click zooms out)" },
  { id: "eyedropper", icon: Pipette, title: "Eyedropper (I)" },
];
const POS_KEY = "mcustock_typebox_toolbar_v1";

/** A button with a small flyout: hover, hold or right-click to see the rest of its group. */
function Group({ entries, value, active, onPick, up }: { entries: Entry[]; value: string; active: boolean; onPick: (id: string) => void; up: boolean }) {
  const [open, setOpen] = useState(false);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);
  const current = entries.find((e) => e.id === value) ?? entries[0];
  const clear = () => { if (hold.current) clearTimeout(hold.current); hold.current = null; };
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("pointerdown", away);
    return () => window.removeEventListener("pointerdown", away);
  }, [open]);
  useEffect(() => clear, []);
  return (
    <div ref={ref} className="relative" onMouseEnter={() => { clear(); hold.current = setTimeout(() => setOpen(true), 420); }} onMouseLeave={clear}>
      <button
        type="button" title={`${current.title} — hold for more`} aria-label={current.title} aria-haspopup="menu" aria-expanded={open} data-group={entries[0].id}
        className={`tb-icon-btn relative ${active ? "is-active" : ""}`}
        onPointerDown={() => { clear(); hold.current = setTimeout(() => setOpen(true), 320); }} onPointerUp={clear}
        onClick={() => { if (!open) onPick(current.id); }} onContextMenu={(e) => { e.preventDefault(); setOpen(true); }}
      >
        <current.icon width={16} height={16} strokeWidth={1.8} />
        <span className="absolute bottom-[3px] right-[3px] h-0 w-0 border-b-[4px] border-l-[4px] border-b-current border-l-transparent opacity-70" aria-hidden />
      </button>
      {open ? (
        <div role="menu" className={`tb-pop absolute left-1/2 z-[120] flex -translate-x-1/2 flex-col gap-0.5 p-1 ${up ? "bottom-full mb-2" : "top-full mt-2"}`} onMouseLeave={() => setOpen(false)}>
          {entries.map((e) => (
            <button key={e.id} type="button" role="menuitem" title={e.title} aria-label={e.title} data-entry={e.id}
              className={`tb-icon-btn !w-auto justify-start gap-2 px-2 text-[12px] ${value === e.id && active ? "is-active" : ""}`}
              onClick={() => { onPick(e.id); setOpen(false); }}>
              <e.icon width={15} height={15} strokeWidth={1.8} />
              <span className="whitespace-nowrap">{e.title}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Small floating toolbar like Figma's. Drag the grip to put it anywhere; the spot is remembered.
 * Pattern maker and Liquify panels (children) open next to it.
 */
export default function TypeboxToolbar({
  tool, setTool, lastShape, setLastShape, onPlace, fill, stroke, onFill, onStroke, onFillStart,
  patternOn, onPattern, liquifyOn, onLiquify, onRandom, boundsRef, children,
}: {
  tool: Tool; setTool: (t: Tool) => void; lastShape: VectorShapeKind; setLastShape: (k: VectorShapeKind) => void;
  onPlace: () => void; fill: string; stroke: string; onFill: (hex: string) => void; onStroke: (hex: string) => void; onFillStart: () => void;
  patternOn: boolean; onPattern: () => void; liquifyOn: boolean; onLiquify: () => void; onRandom: () => void;
  boundsRef: React.RefObject<HTMLElement | null>; children?: React.ReactNode;
}) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [lastMove, setLastMove] = useState("select");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  const clamp = (x: number, y: number) => ({ x: Math.min(Math.max(8, x), Math.max(8, window.innerWidth - 120)), y: Math.min(Math.max(8, y), Math.max(8, window.innerHeight - 56)) });
  useLayoutEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(POS_KEY) ?? "null") as { x: number; y: number } | null;
      if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) { setPos(clamp(saved.x, saved.y)); return; }
    } catch { /* first visit */ }
    const r = boundsRef.current?.getBoundingClientRect();
    setPos(r ? clamp(r.left + r.width / 2 - 190, r.bottom - 76) : { x: 200, y: window.innerHeight - 90 });
  }, [boundsRef]);
  useEffect(() => {
    const onResize = () => setPos((p) => (p ? clamp(p.x, p.y) : p));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!pos) return;
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent<HTMLButtonElement>) => { if (drag.current) setPos(clamp(e.clientX - drag.current.dx, e.clientY - drag.current.dy)); };
  const up = () => {
    if (!drag.current) return;
    drag.current = null;
    try { if (pos) localStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch { /* not saved */ }
  };

  if (!pos) return null;
  const below = pos.y < 200; // near the top the flyouts open downwards
  const moveActive = MOVE_TOOLS.some((t) => t.id === tool);
  const shapeActive = SHAPE_TOOLS.some((s) => s.tool === tool);
  const panelRight = pos.x < window.innerWidth / 2;
  return (
    <div ref={rootRef} className="fixed z-[60]" style={{ left: pos.x, top: pos.y }}>
      <div role="toolbar" aria-label="Tools" className="flex items-center gap-0.5 rounded-[12px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] p-1 shadow-lg">
        <button type="button" title="Drag to move the toolbar" aria-label="Move toolbar" data-toolbar-grip onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          className="flex h-7 w-4 cursor-grab touch-none items-center justify-center text-[var(--s-on-surface-variant)] active:cursor-grabbing">
          <GripVertical width={13} height={13} />
        </button>
        <Group entries={MOVE_TOOLS} value={lastMove} active={moveActive} up={!below} onPick={(id) => { setLastMove(id); setTool(id as Tool); }} />
        <Group
          entries={SHAPE_TOOLS.map((s) => ({ id: s.tool, icon: s.icon, title: s.title }))} value={lastShape} active={shapeActive} up={!below}
          onPick={(id) => { setLastShape(id as VectorShapeKind); setTool(id as Tool); }}
        />
        <IconBtn icon={PenTool} title="Pen (P)" active={tool === "pen"} onClick={() => setTool("pen")} size={16} />
        <IconBtn icon={Type} title="Text (T)" active={tool === "text"} onClick={() => setTool("text")} size={16} />
        <IconBtn icon={ImagePlus} title="Place image or SVG" onClick={onPlace} size={16} />
        <span className="mx-0.5 h-5 w-px bg-[var(--s-outline-variant)]" aria-hidden />
        <Group
          entries={[{ id: "pattern", icon: Grid3x3, title: "Pattern maker" }, { id: "liquify", icon: Droplets, title: "Liquify brush" }, { id: "random", icon: Dices, title: "Random design" }]}
          value={liquifyOn ? "liquify" : "pattern"} active={patternOn || liquifyOn} up={!below}
          onPick={(id) => { if (id === "pattern") onPattern(); else if (id === "liquify") onLiquify(); else onRandom(); }}
        />
        <span className="mx-0.5 h-5 w-px bg-[var(--s-outline-variant)]" aria-hidden />
        <Swatch title="Fill" value={fill} onChange={onFill} onStart={onFillStart} />
        <Swatch title="Stroke" value={stroke} onChange={onStroke} onStart={onFillStart} />
      </div>
      {children ? <div className={`absolute z-[100] ${below ? "top-full mt-2" : "bottom-full mb-2"} ${panelRight ? "left-0" : "right-0"}`}>{children}</div> : null}
    </div>
  );
}
