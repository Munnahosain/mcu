"use client";

import { useRef, useState } from "react";
import { Eye, EyeOff, Layers, Lock, Redo2, Trash2, Unlock, Undo2, ArrowUp, ArrowDown } from "lucide-react";
import type { VectorObject } from "@/lib/typebox/document";
import { PixelControls } from "@/components/dashboard/TypeboxDesignPanel";
import { alignObjects, booleanObjects, distributeObjects, groupObjects, moveObjectsTo, reorderObjects, toPathObject, ungroupObjects, type AlignMode, type BooleanOp } from "@/lib/typebox/paths";

type EyeDropperApi = { new (): { open: () => Promise<{ sRGBHex: string }> } };

/** Picks a colour from anywhere on screen. Hidden where the browser has no eyedropper. */
export function EyeDropperButton({ onPick }: { onPick: (hex: string) => void }) {
  if (typeof window === "undefined" || !("EyeDropper" in window)) return null;
  const pick = async () => {
    try { onPick((await new ((window as unknown as { EyeDropper: EyeDropperApi }).EyeDropper)().open()).sRGBHex); } catch { /* cancelled */ }
  };
  return <button type="button" className="studio-hbtn !px-1.5 !py-0.5 !text-[10px]" onClick={pick} aria-label="Pick colour from screen">Pick</button>;
}

type Props = {
  onImportSvg?: (text: string) => void;
  objects: VectorObject[];
  selectedId: string | null;
  selectedIds: string[];
  artboard: { width: number; height: number };
  canUndo: boolean;
  canRedo: boolean;
  onSelect: (id: string, additive?: boolean) => void;
  onChange: (objects: VectorObject[]) => void;
  onCommit: (before: VectorObject[]) => void;
  onUndo: () => void;
  onRedo: () => void;
};

export default function VectorObjectsPanel({ objects, selectedId, selectedIds, artboard, canUndo, canRedo, onSelect, onChange, onCommit, onUndo, onRedo, onImportSvg }: Props) {
  const selected = objects.find((object) => object.id === selectedId);
  const change = (next: VectorObject[]) => { onCommit(objects); onChange(next); };
  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= objects.length) return;
    const next = [...objects];
    [next[index], next[target]] = [next[target], next[index]];
    change(next);
  };

  const selectedIndex = objects.findIndex((object) => object.id === selectedId);
  const below = selectedIndex > 0 ? objects[selectedIndex - 1] : undefined;
  const combine = (op: BooleanOp) => {
    if (!selected || !below) return;
    const result = booleanObjects(op, selected, below);
    if (!result) { window.alert("These shapes do not overlap in a way that leaves anything."); return; }
    change(objects.filter((object) => object.id !== selected.id && object.id !== below.id).concat(result));
    onSelect(result.id);
  };
  const align = (mode: AlignMode) => change(alignObjects(objects, selectedIds, mode, artboard));
  const distribute = (axis: "x" | "y") => change(distributeObjects(objects, selectedIds, axis));
  const group = () => change(groupObjects(objects, selectedIds, `group-${Date.now()}`));
  const ungroup = () => change(ungroupObjects(objects, selectedIds));
  const anyGrouped = objects.some((o) => selectedIds.includes(o.id) && o.groupId);
  const order = (mode: "front" | "back" | "forward" | "backward") => change(reorderObjects(objects, selectedIds, mode));
  const [renaming, setRenaming] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<{ id: string; after: boolean } | null>(null);
  const dragId = useRef<string | null>(null);
  const ALIGNS: [AlignMode, string][] = [["left", "Left"], ["centerX", "Centre"], ["right", "Right"], ["top", "Top"], ["centerY", "Middle"], ["bottom", "Bottom"]];
  const BOOLEANS: [BooleanOp, string][] = [["union", "Union"], ["subtract", "Subtract"], ["intersect", "Intersect"], ["exclude", "Exclude"]];

  return (
    <section className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3" aria-label="Layers and objects">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-foreground"><Layers className="h-4 w-4 text-primary" /> Layers &amp; Objects</h2>
        <div className="flex gap-1">
          <button type="button" title="Undo object edit" aria-label="Undo object edit" disabled={!canUndo} onClick={onUndo} className="studio-hbtn !px-2 !py-1 disabled:opacity-40"><Undo2 className="h-3.5 w-3.5" /></button>
          <button type="button" title="Redo object edit" aria-label="Redo object edit" disabled={!canRedo} onClick={onRedo} className="studio-hbtn !px-2 !py-1 disabled:opacity-40"><Redo2 className="h-3.5 w-3.5" /></button>
        </div>
      </div>
      {onImportSvg && <label className="studio-hbtn mb-3 w-full cursor-pointer justify-center !text-[11px]">Import SVG file (or paste SVG code with Ctrl+V)
        <input type="file" accept=".svg,image/svg+xml" className="hidden" aria-label="Import SVG file" onChange={async (event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) onImportSvg(await file.text()); }} />
      </label>}

      <div className="mb-1 flex items-center justify-between rounded-lg bg-[var(--input-bg)] px-2.5 py-2 text-xs">
        <span className="font-semibold text-foreground">Layer 1</span>
        <span className="font-mono text-[var(--text-secondary)]">{objects.length}</span>
      </div>
      {objects.length === 0 ? (
        <p className="px-2 py-3 text-xs leading-relaxed text-[var(--text-secondary)]">No shapes yet. Choose a tool and drag on the artboard.</p>
      ) : (
        <div className="max-h-64 space-y-1 overflow-y-auto">
          {objects.map((object, index) => ({ object, index })).reverse().map(({ object, index }) => (
            <div
              key={object.id}
              draggable={renaming !== object.id}
              onDragStart={(event) => { dragId.current = object.id; event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", object.id); }}
              onDragOver={(event) => { event.preventDefault(); const r = event.currentTarget.getBoundingClientRect(); setDragOver({ id: object.id, after: event.clientY < r.top + r.height / 2 }); }}
              onDragLeave={() => setDragOver((d) => d?.id === object.id ? null : d)}
              onDrop={(event) => {
                event.preventDefault();
                const id = dragId.current;
                const r = event.currentTarget.getBoundingClientRect();
                // The list shows the front layer first, so the upper half means in front of this one.
                if (id) change(moveObjectsTo(objects, selectedIds.includes(id) ? selectedIds : [id], object.id, event.clientY < r.top + r.height / 2));
                dragId.current = null; setDragOver(null);
              }}
              onDragEnd={() => { dragId.current = null; setDragOver(null); }}
              className={`flex min-w-0 items-center gap-1 rounded-lg px-1 py-1 ${dragOver?.id === object.id ? (dragOver.after ? "border-t-2 border-primary" : "border-b-2 border-primary") : ""} ${selectedIds.includes(object.id) ? "bg-primary/10 ring-1 ring-primary/30" : "hover:bg-[var(--input-bg)]"}`}>
              {renaming === object.id ? (
                <input autoFocus onFocus={(event) => event.target.select()} defaultValue={object.name} aria-label="Layer name" className="min-w-0 flex-1 rounded bg-[var(--input-bg)] px-1 text-xs text-foreground"
                  onBlur={(event) => { const name = event.target.value.trim(); if (name) change(objects.map((o) => o.id === object.id ? { ...o, name } : o)); setRenaming(null); }}
                  onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); if (event.key === "Escape") { event.currentTarget.value = object.name; event.currentTarget.blur(); } }} />
              ) : (
                <button type="button" title="Double click to rename" onClick={(event) => onSelect(object.id, event.shiftKey || event.ctrlKey || event.metaKey)} onDoubleClick={() => setRenaming(object.id)} className="min-w-0 flex-1 truncate px-1 text-left text-xs text-foreground" aria-pressed={selectedIds.includes(object.id)}>{object.name}{object.groupId ? " (grouped)" : ""}</button>
              )}
              <button type="button" title="Move forward" aria-label={`Move ${object.name} forward`} disabled={index === objects.length - 1} onClick={() => move(index, 1)} className="studio-hbtn !px-1 !py-1 disabled:opacity-30"><ArrowUp className="h-3 w-3" /></button>
              <button type="button" title="Move backward" aria-label={`Move ${object.name} backward`} disabled={index === 0} onClick={() => move(index, -1)} className="studio-hbtn !px-1 !py-1 disabled:opacity-30"><ArrowDown className="h-3 w-3" /></button>
              <button type="button" title={object.hidden ? "Show object" : "Hide object"} aria-label={`${object.hidden ? "Show" : "Hide"} ${object.name}`} onClick={() => change(objects.map((item) => item.id === object.id ? { ...item, hidden: !item.hidden } : item))} className="studio-hbtn !px-1 !py-1">{object.hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}</button>
              <button type="button" title={object.locked ? "Unlock object" : "Lock object"} aria-label={`${object.locked ? "Unlock" : "Lock"} ${object.name}`} onClick={() => change(objects.map((item) => item.id === object.id ? { ...item, locked: !item.locked } : item))} className="studio-hbtn !px-1 !py-1">{object.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}</button>
              <button type="button" title="Delete object" aria-label={`Delete ${object.name}`} onClick={() => change(objects.filter((item) => item.id !== object.id))} className="studio-hbtn !px-1 !py-1 text-red-500"><Trash2 className="h-3 w-3" /></button>
            </div>
          ))}
        </div>
      )}

      {selectedIds.length > 0 && <div className="mt-3 space-y-1.5 border-t border-[var(--card-border)] pt-3">
        <span className="text-[11px] text-[var(--text-secondary)]">{selectedIds.length > 1 ? `Align ${selectedIds.length} selected` : "Align to artboard"} (Shift-click to select more)</span>
        <div className="grid grid-cols-6 gap-1">{ALIGNS.map(([mode, label]) => <button key={mode} type="button" className="studio-hbtn justify-center !px-0.5 !text-[10px]" onClick={() => align(mode)}>{label}</button>)}</div>
        <div className="grid grid-cols-4 gap-1">
          <button type="button" className="studio-hbtn justify-center !px-1" onClick={() => order("front")}>To front</button>
          <button type="button" className="studio-hbtn justify-center !px-1" onClick={() => order("forward")}>Forward</button>
          <button type="button" className="studio-hbtn justify-center !px-1" onClick={() => order("backward")}>Backward</button>
          <button type="button" className="studio-hbtn justify-center !px-1" onClick={() => order("back")}>To back</button>
        </div>
        <div className="grid grid-cols-2 gap-1">
          <button type="button" className="studio-hbtn justify-center !px-1" disabled={selectedIds.length < 2} onClick={group}>Group</button>
          <button type="button" className="studio-hbtn justify-center !px-1" disabled={!anyGrouped} onClick={ungroup}>Ungroup</button>
        </div>
        {selectedIds.length > 1 && <div className="grid grid-cols-2 gap-1">
          <button type="button" className="studio-hbtn justify-center !px-1" disabled={selectedIds.length < 3} onClick={() => distribute("x")}>Space across</button>
          <button type="button" className="studio-hbtn justify-center !px-1" disabled={selectedIds.length < 3} onClick={() => distribute("y")}>Space down</button>
        </div>}
      </div>}
      {selected && <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--card-border)] pt-3 text-xs">
        <label className="flex items-center gap-2">Fill <input type="color" value={selected.fill === "none" ? "#16c784" : selected.fill} disabled={selected.type === "line"} onPointerDown={() => onCommit(objects)} onChange={(event) => onChange(objects.map((object) => object.id === selected.id ? { ...object, fill: event.target.value } : object))} /><EyeDropperButton onPick={(hex) => { onCommit(objects); onChange(objects.map((object) => object.id === selected.id ? { ...object, fill: hex } : object)); }} /></label>
        {selected.type === "rectangle" && <label className="flex items-center gap-2">Corner radius <input type="range" min="0" max={Math.round(Math.min(Math.abs(selected.width), Math.abs(selected.height)) / 2)} step="1" value={selected.radius ?? 0} onPointerDown={() => onCommit(objects)} onChange={(event) => onChange(objects.map((object) => object.id === selected.id ? { ...object, radius: Number(event.target.value) } : object))} /></label>}
        {selected.type !== "line" && <div className="w-full space-y-2">
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!selected.shadow} onChange={(event) => { onCommit(objects); onChange(objects.map((object) => object.id === selected.id ? { ...object, shadow: event.target.checked ? { x: 12, y: 12, color: "#000000", opacity: 0.35 } : undefined } : object)); }} className="accent-[var(--primary)]" /> Shadow</label>
          {selected.shadow && <div className="grid grid-cols-2 gap-2">
            {(["x", "y"] as const).map((axis) => <label key={axis} className="flex items-center gap-2">{axis.toUpperCase()} <input type="range" min="-80" max="80" step="1" value={selected.shadow![axis]} onPointerDown={() => onCommit(objects)} onChange={(event) => onChange(objects.map((object) => object.id === selected.id && object.shadow ? { ...object, shadow: { ...object.shadow, [axis]: Number(event.target.value) } } : object))} /></label>)}
            <label className="flex items-center gap-2">Colour <input type="color" value={selected.shadow.color} onChange={(event) => onChange(objects.map((object) => object.id === selected.id && object.shadow ? { ...object, shadow: { ...object.shadow, color: event.target.value } } : object))} /></label>
            <label className="flex items-center gap-2">Strength <input type="range" min="0.05" max="1" step="0.05" value={selected.shadow.opacity} onChange={(event) => onChange(objects.map((object) => object.id === selected.id && object.shadow ? { ...object, shadow: { ...object.shadow, opacity: Number(event.target.value) } } : object))} /></label>
          </div>}
        </div>}
        {selected.type !== "line" && selected.fill !== "none" && <>
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!selected.fillB} onChange={(event) => { onCommit(objects); onChange(objects.map((object) => object.id === selected.id ? { ...object, fillB: event.target.checked ? "#3b82f6" : undefined, gradientAngle: object.gradientAngle ?? 90 } : object)); }} className="accent-[var(--primary)]" /> Gradient</label>
          {selected.fillB && <>
            <label className="flex items-center gap-2">To <input type="color" value={selected.fillB} onPointerDown={() => onCommit(objects)} onChange={(event) => onChange(objects.map((object) => object.id === selected.id ? { ...object, fillB: event.target.value } : object))} /></label>
            <label className="flex items-center gap-2">Angle <input type="range" min="0" max="360" step="1" value={selected.gradientAngle ?? 90} onPointerDown={() => onCommit(objects)} onChange={(event) => onChange(objects.map((object) => object.id === selected.id ? { ...object, gradientAngle: Number(event.target.value) } : object))} /></label>
          </>}
        </>}
        {selected.type !== "line" && selected.fill !== "none" && <div className="w-full space-y-2">
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!selected.split} onChange={(event) => { onCommit(objects); onChange(objects.map((object) => object.id === selected.id ? { ...object, split: event.target.checked ? { cellW: 20, cellH: 20, gap: 0, shift: 0, rotate: 0, fade: 0, seed: 1 } : undefined } : object)); }} className="accent-[var(--primary)]" /> Pixel split</label>
          {selected.split && <PixelControls value={selected.split} onChange={(patch) => onChange(objects.map((object) => object.id === selected.id && object.split ? { ...object, split: { ...object.split, ...patch } } : object))} />}
        </div>}
        <label className="flex items-center gap-2">Stroke <input type="color" value={selected.stroke} onPointerDown={() => onCommit(objects)} onChange={(event) => onChange(objects.map((object) => object.id === selected.id ? { ...object, stroke: event.target.value } : object))} /><EyeDropperButton onPick={(hex) => { onCommit(objects); onChange(objects.map((object) => object.id === selected.id ? { ...object, stroke: hex } : object)); }} /></label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={selected.fill === "none"} onChange={(event) => { onCommit(objects); onChange(objects.map((object) => object.id === selected.id ? { ...object, fill: event.target.checked ? "none" : "#16c784" } : object)); }} className="accent-[var(--primary)]" /> No fill</label>
        <label className="flex items-center gap-2">Stroke width <input type="range" min="0" max="40" step="1" value={selected.strokeWidth} onPointerDown={() => onCommit(objects)} onChange={(event) => onChange(objects.map((object) => object.id === selected.id ? { ...object, strokeWidth: Number(event.target.value) } : object))} /></label>
        <label className="flex items-center gap-2">Opacity <input type="range" min="0" max="1" step="0.05" value={selected.opacity} onPointerDown={() => onCommit(objects)} onChange={(event) => onChange(objects.map((object) => object.id === selected.id ? { ...object, opacity: Number(event.target.value) } : object))} /></label>
        {selected.type !== "path" && <button type="button" className="studio-hbtn" onClick={() => change(objects.map((object) => object.id === selected.id ? toPathObject(object) : object))}>Convert to editable path</button>}
        <div className="w-full space-y-1.5">
          <span className="text-[11px] text-[var(--text-secondary)]">Combine with the layer below{below ? ` (${below.name})` : ""}</span>
          <div className="grid grid-cols-4 gap-1.5">
            {BOOLEANS.map(([op, label]) => <button key={op} type="button" className="studio-hbtn justify-center !px-1" disabled={!below} onClick={() => combine(op)}>{label}</button>)}
          </div>
        </div>
      </div>}
      <details className="mt-3 border-t border-[var(--card-border)] pt-2 text-[11px] text-[var(--text-secondary)]">
        <summary className="cursor-pointer font-semibold">Keyboard shortcuts</summary>
        <ul className="mt-1.5 space-y-0.5">
          <li>V select · A edit points · P pen · R rectangle · E ellipse · Y triangle · S star · L line</li>
          <li>Ctrl+A select all · Esc deselect · Shift-click add</li>
          <li>Ctrl+G group · Ctrl+Shift+G ungroup</li>
          <li>Ctrl+] forward · Ctrl+[ backward · add Shift for front / back</li>
          <li>Ctrl+C copy · Ctrl+X cut · Ctrl+V paste · Ctrl+D duplicate</li>
          <li>Arrows move 1 px · Shift+arrows 10 px · Delete removes</li>
          <li>Ctrl+Z undo · Ctrl+Shift+Z or Ctrl+Y redo · Alt-drag moves the artwork</li>
        </ul>
      </details>
    </section>
  );
}
