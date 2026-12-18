"use client";

import React from "react";
import type { LucideIcon } from "lucide-react";

/** Square icon button. The name is only a tooltip and screen reader label. */
export function IconBtn({ icon: Icon, title, onClick, active, disabled, danger, size = 15, className = "" }: {
  icon: LucideIcon; title: string; onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  active?: boolean; disabled?: boolean; danger?: boolean; size?: number; className?: string;
}) {
  return (
    <button
      type="button" title={title} aria-label={title} aria-pressed={active} disabled={disabled} onClick={onClick}
      className={`tb-icon-btn ${active ? "is-active" : ""} ${danger ? "is-danger" : ""} ${className}`}
    >
      <Icon width={size} height={size} strokeWidth={1.8} />
    </button>
  );
}

/** A row of icon choices, one of them selected. */
export function IconChoice<T extends string>({ options, value, onChange, columns }: {
  options: { id: T; icon: LucideIcon; title: string }[]; value: T; onChange: (id: T) => void; columns?: number;
}) {
  return (
    <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${columns ?? options.length}, minmax(0, 1fr))` }} role="radiogroup">
      {options.map((o) => <IconBtn key={o.id} icon={o.icon} title={o.title} active={o.id === value} onClick={() => onChange(o.id)} className="!w-full" />)}
    </div>
  );
}

/** Icon, slider and number on one line. The icon's tooltip names the setting. */
export function IconSlider({ icon: Icon, title, value, min, max, step = 1, suffix = "", onChange, onStart }: {
  icon: LucideIcon; title: string; value: number; min: number; max: number; step?: number; suffix?: string;
  onChange: (value: number) => void; onStart?: () => void;
}) {
  const safe = Number.isFinite(value) ? value : min;
  const pct = `${Math.min(100, Math.max(0, ((safe - min) / (max - min || 1)) * 100))}%`;
  return (
    <label className="flex items-center gap-2" title={title}>
      <Icon width={14} height={14} strokeWidth={1.8} className="shrink-0 text-[var(--s-on-surface-variant)]" aria-hidden />
      <input
        type="range" min={min} max={max} step={step} value={safe} aria-label={title}
        onPointerDown={onStart} onChange={(e) => onChange(Number(e.target.value))}
        className="tb-range min-w-0 flex-1" style={{ ["--pct" as string]: pct }}
      />
      <span className="studio-mono w-12 shrink-0 text-right text-[13px] tabular-nums text-[var(--s-on-surface)]">{Number.isInteger(safe) ? safe : safe.toFixed(2)}{suffix}</span>
    </label>
  );
}

/** Colour swatch that opens the system colour picker. */
export function Swatch({ icon: Icon, title, value, onChange, onStart, disabled }: {
  icon?: LucideIcon; title: string; value: string; onChange: (hex: string) => void; onStart?: () => void; disabled?: boolean;
}) {
  const none = value === "none";
  return (
    <label className={`relative flex h-7 items-center gap-1.5 rounded-[6px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-1.5 ${disabled ? "opacity-40" : "cursor-pointer hover:border-[var(--primary)]"}`} title={title}>
      {Icon ? <Icon width={13} height={13} strokeWidth={1.8} className="text-[var(--s-on-surface-variant)]" aria-hidden /> : null}
      <span className="h-4 w-6 rounded-[3px] border border-black/20" style={none ? { background: "linear-gradient(135deg,#fff 45%,#e11 46%,#e11 54%,#fff 55%)" } : { background: value }} />
      <input
        type="color" aria-label={title} disabled={disabled} value={none ? "#16c784" : value}
        onPointerDown={onStart} onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  );
}

export function Group({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="border-b border-[var(--s-outline-variant)] px-3 py-2.5">
      <div className="mb-2 flex items-center justify-between text-[var(--s-on-surface-variant)]" title={title}>
        <Icon width={14} height={14} strokeWidth={1.8} aria-label={title} />
        {action}
      </div>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

export const TB_STYLES = `
.tb-icon-btn{display:inline-flex;height:28px;width:28px;align-items:center;justify-content:center;border-radius:6px;border:1px solid transparent;background:transparent;color:var(--s-on-surface-variant);transition:background .12s,color .12s}
.tb-icon-btn:hover:not(:disabled){background:var(--s-surface-high);color:var(--s-on-surface)}
.tb-icon-btn.is-active{background:color-mix(in srgb,var(--primary) 18%,transparent);color:var(--primary);border-color:color-mix(in srgb,var(--primary) 45%,transparent)}
.tb-icon-btn.is-danger:hover:not(:disabled){color:#ef4444}
.tb-icon-btn:disabled{opacity:.35;cursor:not-allowed}
.tb-range{-webkit-appearance:none;appearance:none;height:14px;background:transparent;cursor:pointer}
.tb-range::-webkit-slider-runnable-track{height:3px;border-radius:2px;background:linear-gradient(90deg,var(--primary) var(--pct),var(--s-outline-variant) var(--pct))}
.tb-range::-webkit-slider-thumb{-webkit-appearance:none;margin-top:-4px;height:11px;width:11px;border-radius:50%;background:var(--s-on-surface);border:2px solid var(--s-surface-container)}
.tb-range::-moz-range-track{height:3px;border-radius:2px;background:var(--s-outline-variant)}
.tb-range::-moz-range-progress{height:3px;border-radius:2px;background:var(--primary)}
.tb-range::-moz-range-thumb{height:9px;width:9px;border-radius:50%;background:var(--s-on-surface);border:2px solid var(--s-surface-container)}
.tb-menu-item{display:flex;width:100%;align-items:center;justify-content:space-between;gap:24px;padding:5px 10px;border-radius:5px;font-size:12px;text-align:left;color:var(--s-on-surface)}
.tb-menu-item:hover:not(:disabled){background:var(--s-surface-high)}
.tb-menu-item:disabled{opacity:.35}
.tb-pop{background:var(--s-surface-container);border:1px solid var(--s-outline-variant);border-radius:10px;box-shadow:0 12px 32px rgba(0,0,0,.35)}
`;
