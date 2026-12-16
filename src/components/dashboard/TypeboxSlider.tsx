"use client";

import React from "react";

// Pro Slider Component matching 3D Icon Studio style with full number input support
export default function StudioSlider({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  const safeVal = typeof value === "number" && !isNaN(value) ? value : min;
  const progress = `${Math.min(100, Math.max(0, ((safeVal - min) / (max - min)) * 100))}%`;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
        <span>{label}</span>
        <div className="flex items-center gap-1">
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={safeVal}
            onChange={(e) => {
              const num = parseFloat(e.target.value);
              if (!isNaN(num)) {
                onChange(Math.max(min, Math.min(max, num)));
              }
            }}
            className="w-16 bg-[var(--input-bg)] border border-[var(--card-border)] rounded-lg px-2 py-0.5 text-right font-mono text-xs font-bold text-foreground focus:border-primary outline-none"
          />
          {suffix && <span className="text-[11px] font-bold text-[var(--text-muted)]">{suffix}</span>}
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={safeVal}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full accent-primary cursor-pointer"
        style={{ "--range-progress": progress } as React.CSSProperties}
        aria-label={label}
      />
    </div>
  );
}
