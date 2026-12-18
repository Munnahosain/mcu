"use client";

import React, { useState } from "react";
import { Link2, Link2Off, X } from "lucide-react";
import { ARTBOARD_PRESETS } from "@/lib/typebox/presets";
import { IconBtn } from "@/components/dashboard/TypeboxUi";

const clampSize = (n: number) => Math.min(8000, Math.max(16, Math.round(n) || 16));

/** Asks for the artboard size before anything else, like Illustrator's New Document. */
export default function TypeboxNewDocument({ initial, onCreate, onCancel }: {
  initial: { width: number; height: number; transparent: boolean; bg: string };
  onCreate: (v: { width: number; height: number; transparent: boolean; bg: string }) => void;
  onCancel?: () => void;
}) {
  const [w, setW] = useState(initial.width);
  const [h, setH] = useState(initial.height);
  const [linked, setLinked] = useState(false);
  const [transparent, setTransparent] = useState(initial.transparent);
  const [bg, setBg] = useState(initial.bg);
  const ratio = w / h || 1;
  const submit = () => onCreate({ width: clampSize(w), height: clampSize(h), transparent, bg });
  const input = "w-full rounded-[6px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] px-2 py-1.5 text-[13px] tabular-nums text-[var(--s-on-surface)] outline-none focus:border-[var(--primary)]";
  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="New artboard">
      <div className="tb-pop w-full max-w-[520px] p-4" onKeyDown={(e) => { if (e.key === "Enter") submit(); if (e.key === "Escape") onCancel?.(); }}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-[var(--s-on-surface)]">New artboard</h2>
          {onCancel ? <IconBtn icon={X} title="Close" onClick={onCancel} /> : null}
        </div>
        <div className="mb-3 grid grid-cols-3 gap-2">
          {ARTBOARD_PRESETS.map((p) => {
            const active = p.width === w && p.height === h;
            const scale = 34 / Math.max(p.width, p.height);
            return (
              <button
                key={p.id} type="button" data-preset={p.id} title={`${p.label} · ${p.width}×${p.height}`}
                onClick={() => { setW(p.width); setH(p.height); }}
                className={`flex flex-col items-center gap-1.5 rounded-[8px] border px-2 py-2 text-[13px] ${active ? "border-[var(--primary)] bg-[color-mix(in_srgb,var(--primary)_12%,transparent)] text-[var(--s-on-surface)]" : "border-[var(--s-outline-variant)] text-[var(--s-on-surface-variant)] hover:border-[var(--s-on-surface-variant)]"}`}
              >
                <span className="flex h-9 items-center justify-center"><span className="block rounded-[2px] border border-current" style={{ width: Math.max(8, p.width * scale), height: Math.max(8, p.height * scale) }} /></span>
                <span className="truncate">{p.label}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-end gap-2">
          <label className="flex-1 text-[13px] text-[var(--s-on-surface-variant)]">W
            <input aria-label="Width" type="number" min={16} max={8000} value={w} className={input}
              onChange={(e) => { const v = Number(e.target.value); setW(v); if (linked) setH(Math.round(v / ratio)); }} />
          </label>
          <IconBtn icon={linked ? Link2 : Link2Off} title={linked ? "Ratio locked" : "Lock ratio"} active={linked} onClick={() => setLinked((v) => !v)} />
          <label className="flex-1 text-[13px] text-[var(--s-on-surface-variant)]">H
            <input aria-label="Height" type="number" min={16} max={8000} value={h} className={input}
              onChange={(e) => { const v = Number(e.target.value); setH(v); if (linked) setW(Math.round(v * ratio)); }} />
          </label>
        </div>
        <div className="mt-3 flex items-center gap-3 text-[12px] text-[var(--s-on-surface-variant)]">
          <label className="flex items-center gap-1.5">
            <input type="color" aria-label="Background colour" value={bg} onChange={(e) => setBg(e.target.value)} disabled={transparent} className="h-6 w-8 cursor-pointer rounded border border-[var(--s-outline-variant)] bg-transparent disabled:opacity-40" />
          </label>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={transparent} onChange={(e) => setTransparent(e.target.checked)} className="accent-[var(--primary)]" /> Transparent</label>
          <button type="button" data-create className="studio-btn-primary ml-auto" onClick={submit}>Create</button>
        </div>
      </div>
    </div>
  );
}
