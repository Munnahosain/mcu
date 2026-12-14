"use client";

import { Eye, EyeOff, Layers, Lock, Redo2, Trash2, Unlock, Undo2, ArrowUp, ArrowDown } from "lucide-react";
import type { VectorObject } from "@/lib/typebox/document";

type Props = {
  objects: VectorObject[];
  selectedId: string | null;
  canUndo: boolean;
  canRedo: boolean;
  onSelect: (id: string) => void;
  onChange: (objects: VectorObject[]) => void;
  onCommit: (before: VectorObject[]) => void;
  onUndo: () => void;
  onRedo: () => void;
};

export default function VectorObjectsPanel({ objects, selectedId, canUndo, canRedo, onSelect, onChange, onCommit, onUndo, onRedo }: Props) {
  const selected = objects.find((object) => object.id === selectedId);
  const change = (next: VectorObject[]) => { onCommit(objects); onChange(next); };
  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= objects.length) return;
    const next = [...objects];
    [next[index], next[target]] = [next[target], next[index]];
    change(next);
  };

  return (
    <section className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3" aria-label="Layers and objects">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-foreground"><Layers className="h-4 w-4 text-primary" /> Layers &amp; Objects</h2>
        <div className="flex gap-1">
          <button type="button" title="Undo object edit" aria-label="Undo object edit" disabled={!canUndo} onClick={onUndo} className="studio-hbtn !px-2 !py-1 disabled:opacity-40"><Undo2 className="h-3.5 w-3.5" /></button>
          <button type="button" title="Redo object edit" aria-label="Redo object edit" disabled={!canRedo} onClick={onRedo} className="studio-hbtn !px-2 !py-1 disabled:opacity-40"><Redo2 className="h-3.5 w-3.5" /></button>
        </div>
      </div>

      <div className="mb-1 flex items-center justify-between rounded-lg bg-[var(--input-bg)] px-2.5 py-2 text-xs">
        <span className="font-semibold text-foreground">Layer 1</span>
        <span className="font-mono text-[var(--text-secondary)]">{objects.length}</span>
      </div>
      {objects.length === 0 ? (
        <p className="px-2 py-3 text-xs leading-relaxed text-[var(--text-secondary)]">No shapes yet. Choose a tool and drag on the artboard.</p>
      ) : (
        <div className="max-h-64 space-y-1 overflow-y-auto">
          {[...objects].map((object, index) => (
            <div key={object.id} className={`flex min-w-0 items-center gap-1 rounded-lg px-1 py-1 ${selectedId === object.id ? "bg-primary/10 ring-1 ring-primary/30" : "hover:bg-[var(--input-bg)]"}`}>
              <button type="button" onClick={() => onSelect(object.id)} className="min-w-0 flex-1 truncate px-1 text-left text-xs text-foreground" aria-pressed={selectedId === object.id}>{object.name}</button>
              <button type="button" title="Move forward" aria-label={`Move ${object.name} forward`} disabled={index === objects.length - 1} onClick={() => move(index, 1)} className="studio-hbtn !px-1 !py-1 disabled:opacity-30"><ArrowUp className="h-3 w-3" /></button>
              <button type="button" title="Move backward" aria-label={`Move ${object.name} backward`} disabled={index === 0} onClick={() => move(index, -1)} className="studio-hbtn !px-1 !py-1 disabled:opacity-30"><ArrowDown className="h-3 w-3" /></button>
              <button type="button" title={object.hidden ? "Show object" : "Hide object"} aria-label={`${object.hidden ? "Show" : "Hide"} ${object.name}`} onClick={() => change(objects.map((item) => item.id === object.id ? { ...item, hidden: !item.hidden } : item))} className="studio-hbtn !px-1 !py-1">{object.hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}</button>
              <button type="button" title={object.locked ? "Unlock object" : "Lock object"} aria-label={`${object.locked ? "Unlock" : "Lock"} ${object.name}`} onClick={() => change(objects.map((item) => item.id === object.id ? { ...item, locked: !item.locked } : item))} className="studio-hbtn !px-1 !py-1">{object.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}</button>
              <button type="button" title="Delete object" aria-label={`Delete ${object.name}`} onClick={() => change(objects.filter((item) => item.id !== object.id))} className="studio-hbtn !px-1 !py-1 text-red-500"><Trash2 className="h-3 w-3" /></button>
            </div>
          ))}
        </div>
      )}

      {selected && <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--card-border)] pt-3 text-xs">
        <label className="flex items-center gap-2">Fill <input type="color" value={selected.fill} disabled={selected.type === "line"} onPointerDown={() => onCommit(objects)} onChange={(event) => onChange(objects.map((object) => object.id === selected.id ? { ...object, fill: event.target.value } : object))} /></label>
        <label className="flex items-center gap-2">Stroke <input type="color" value={selected.stroke} onPointerDown={() => onCommit(objects)} onChange={(event) => onChange(objects.map((object) => object.id === selected.id ? { ...object, stroke: event.target.value } : object))} /></label>
        <label className="flex items-center gap-2">Opacity <input type="range" min="0" max="1" step="0.05" value={selected.opacity} onPointerDown={() => onCommit(objects)} onChange={(event) => onChange(objects.map((object) => object.id === selected.id ? { ...object, opacity: Number(event.target.value) } : object))} /></label>
      </div>}
    </section>
  );
}
