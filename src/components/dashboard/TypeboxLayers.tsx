"use client";

import React, { useRef, useState } from "react";
import { Eye, EyeOff, GripVertical, Image as ImageIcon, Lock, Minus, PenTool, Square, Circle, Star, Triangle, Trash2, Type, Unlock, type LucideIcon } from "lucide-react";
import type { VectorObject } from "@/lib/typebox/document";
import { IconBtn } from "@/components/dashboard/TypeboxUi";

const KIND_ICON: Record<string, LucideIcon> = { rectangle: Square, ellipse: Circle, triangle: Triangle, star: Star, line: Minus, path: PenTool, text: Type, image: ImageIcon };

/**
 * Layer list, front layer on top. Rows are dragged with the mouse (pointer events), a line shows where
 * the layer will land, and the order changes when the mouse is released.
 */
export default function TypeboxLayers({ objects, selectedIds, onSelect, onChange, onMove }: {
  objects: VectorObject[]; selectedIds: string[];
  onSelect: (id: string, additive: boolean) => void;
  onChange: (next: VectorObject[]) => void;
  onMove: (ids: string[], targetId: string, after: boolean) => void;
}) {
  const [drop, setDrop] = useState<{ id: string; after: boolean } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const state = useRef<{ id: string; x: number; y: number; active: boolean } | null>(null);

  const targetAt = (clientY: number) => {
    const rows = Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-layer-id]") ?? []);
    for (const row of rows) {
      const r = row.getBoundingClientRect();
      if (clientY >= r.top && clientY <= r.bottom) return { id: row.dataset.layerId!, after: clientY < r.top + r.height / 2 };
    }
    return null;
  };

  const down = (event: React.PointerEvent<HTMLDivElement>, id: string) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest("button, input")) return;
    state.current = { id, x: event.clientX, y: event.clientY, active: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    const s = state.current;
    if (!s) return;
    if (!s.active && Math.hypot(event.clientX - s.x, event.clientY - s.y) < 4) return;
    s.active = true;
    setDragging(s.id);
    const t = targetAt(event.clientY);
    setDrop(t && t.id !== s.id ? t : null);
  };
  const up = (event: React.PointerEvent<HTMLDivElement>) => {
    const s = state.current;
    state.current = null;
    if (!s) return;
    if (s.active) {
      const t = targetAt(event.clientY);
      // The list shows the front layer first, so the upper half means in front of that row.
      if (t && t.id !== s.id) onMove(selectedIds.includes(s.id) ? selectedIds : [s.id], t.id, t.after);
    } else {
      onSelect(s.id, event.shiftKey || event.ctrlKey || event.metaKey);
    }
    setDrop(null);
    setDragging(null);
  };

  const patch = (id: string, change: Partial<VectorObject>) => onChange(objects.map((o) => (o.id === id ? { ...o, ...change } : o)));

  if (!objects.length) return <div className="flex h-24 items-center justify-center text-[var(--s-on-surface-variant)]" aria-label="No layers"><Square width={18} height={18} strokeWidth={1.4} className="opacity-40" /></div>;

  return (
    <div ref={listRef} className="max-h-[46vh] space-y-px overflow-y-auto p-1.5" role="list" aria-label="Layers">
      {[...objects].reverse().map((o) => {
        const Kind = KIND_ICON[o.type] ?? Square;
        const selected = selectedIds.includes(o.id);
        return (
          <div
            key={o.id} role="listitem" data-layer-id={o.id} data-layer-name={o.name}
            onPointerDown={(e) => down(e, o.id)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { state.current = null; setDrop(null); setDragging(null); }}
            className={`relative flex h-8 touch-none select-none items-center gap-1 rounded-[6px] pl-0.5 pr-1 ${selected ? "bg-[color-mix(in_srgb,var(--primary)_16%,transparent)]" : "hover:bg-[var(--s-surface-high)]"} ${dragging === o.id ? "opacity-50" : ""} ${o.hidden ? "opacity-55" : ""}`}
            style={{ cursor: dragging ? "grabbing" : "grab" }}
          >
            {drop?.id === o.id ? <span className={`pointer-events-none absolute inset-x-1 h-0.5 rounded bg-[var(--primary)] ${drop.after ? "-top-px" : "-bottom-px"}`} /> : null}
            <GripVertical width={12} height={12} className="shrink-0 text-[var(--s-on-surface-variant)] opacity-60" aria-hidden />
            <span className="h-4 w-4 shrink-0 rounded-[3px] border border-black/20" style={{ background: o.fill === "none" ? "transparent" : o.fill }} aria-hidden />
            <Kind width={13} height={13} strokeWidth={1.8} className="shrink-0 text-[var(--s-on-surface-variant)]" aria-hidden />
            {renaming === o.id ? (
              <input
                autoFocus defaultValue={o.name} aria-label="Layer name" onFocus={(e) => e.target.select()}
                className="min-w-0 flex-1 rounded bg-[var(--s-surface-lowest)] px-1 text-[12px] text-[var(--s-on-surface)] outline-none"
                onBlur={(e) => { const name = e.target.value.trim(); if (name) patch(o.id, { name }); setRenaming(null); }}
                onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { e.currentTarget.value = o.name; e.currentTarget.blur(); } }}
              />
            ) : (
              <span className="min-w-0 flex-1 truncate text-[12px] text-[var(--s-on-surface)]" onDoubleClick={() => setRenaming(o.id)} title={o.name}>{o.type === "text" && o.text ? o.text.split("\n")[0] : o.name}</span>
            )}
            <IconBtn icon={o.hidden ? EyeOff : Eye} title={o.hidden ? "Show" : "Hide"} size={13} className="!h-6 !w-6" onClick={() => patch(o.id, { hidden: !o.hidden })} />
            <IconBtn icon={o.locked ? Lock : Unlock} title={o.locked ? "Unlock" : "Lock"} size={13} className="!h-6 !w-6" onClick={() => patch(o.id, { locked: !o.locked })} />
            <IconBtn icon={Trash2} title="Delete" danger size={13} className="!h-6 !w-6" onClick={() => onChange(objects.filter((x) => x.id !== o.id))} />
          </div>
        );
      })}
    </div>
  );
}
