"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, RotateCcw } from "@/components/ui/kit-icons";
import Switch from "@/components/ui/Switch";

/**
 * Shared building blocks for settings panels.
 * Rules: one section = one topic, one control style per input type
 * (slider, toggle, segmented, swatch, icon button), no decorative icons.
 */

const FIELD =
  "rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] text-foreground outline-none focus-visible:border-primary";

/* ------------------------------------------------------------------ */
/* Section                                                            */
/* ------------------------------------------------------------------ */

export function SettingsSection({
  title,
  defaultOpen = true,
  onReset,
  resetLabel,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  /** Shows a reset button in the header when provided. */
  onReset?: () => void;
  resetLabel?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="mono-icons border-b border-[var(--card-border)] last:border-b-0">
      <div className="flex h-9 items-center gap-1 pl-3 pr-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex h-full min-w-0 flex-1 items-center justify-between text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="truncate text-[12px] font-semibold text-foreground">{title}</span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${open ? "" : "-rotate-90"}`}
          />
        </button>
        {onReset && (
          <IconButton label={resetLabel ?? `Reset ${title}`} onClick={onReset}>
            <RotateCcw className="h-3.5 w-3.5" />
          </IconButton>
        )}
      </div>
      {open && <div className="space-y-3 px-3 pb-3 pt-1">{children}</div>}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Buttons                                                            */
/* ------------------------------------------------------------------ */

export function IconButton({
  label,
  onClick,
  active = false,
  disabled = false,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`mono-icons flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-30 ${
        active
          ? "border-primary/50 bg-primary/15 text-primary"
          : "border-transparent text-[var(--text-muted)] hover:bg-[var(--hover-bg)] hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

export function ActionButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="mono-icons flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-[12px] font-semibold text-[var(--s-on-accent,#071b17)] transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40"
    >
      {children}
    </button>
  );
}

/** Diamond marker for "toggle keyframe". Filled = keyframe at playhead, outline = animated, dim = static. */
export function KeyframeButton({
  label,
  animated,
  atPlayhead,
  onClick,
}: {
  label: string;
  animated: boolean;
  atPlayhead: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={atPlayhead}
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary hover:bg-[var(--hover-bg)] ${
        animated || atPlayhead ? "text-primary" : "text-[var(--text-muted)] hover:text-foreground"
      }`}
    >
      <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden="true">
        <path
          d="M6 1 11 6 6 11 1 6Z"
          fill={atPlayhead ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Rows and inputs                                                    */
/* ------------------------------------------------------------------ */

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-7 items-center justify-between gap-3">
      <span className="text-[12px] text-[var(--text-secondary)]">{label}</span>
      <div className="flex items-center gap-1.5">{children}</div>
    </div>
  );
}

export function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Row label={label}>
      <Switch label={label} checked={checked} onChange={onChange} />
    </Row>
  );
}

/** Plain typed number input with a short prefix (W, H, X, Y ...). */
export function NumberInput({
  label,
  prefix,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  prefix?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className={`flex h-8 min-w-0 flex-1 items-center gap-1.5 px-2 ${FIELD}`}>
      {prefix && <span className="font-mono text-[10px] text-[var(--text-muted)]">{prefix}</span>}
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full min-w-0 !h-auto !appearance-none !rounded-none !border-0 !bg-transparent !p-0 text-right font-mono text-xs font-semibold !shadow-none outline-none !ring-0"
      />
      {unit && <span className="text-[10px] text-[var(--text-muted)]">{unit}</span>}
    </label>
  );
}

/** Drag-to-scrub number. Shift x10, Alt x0.1, double-click or Enter to type. */
export function ScrubNumber({
  label,
  value,
  unit = "",
  step = 1,
  min,
  max,
  className = "",
  onChange,
}: {
  label: string;
  value: number;
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
  className?: string;
  onChange: (value: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const inputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{ x: number; value: number } | null>(null);
  const cancelEditRef = useRef(false);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  const clamp = (next: number) => Math.max(min ?? -Infinity, Math.min(max ?? Infinity, next));
  const commit = () => {
    const parsed = Number(draft);
    if (Number.isFinite(parsed)) onChange(clamp(parsed));
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="number"
        value={draft}
        min={min}
        max={max}
        step={step}
        aria-label={label}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (cancelEditRef.current) {
            cancelEditRef.current = false;
            return;
          }
          commit();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
          if (event.key === "Escape") {
            cancelEditRef.current = true;
            event.currentTarget.blur();
          }
        }}
        className={`min-w-0 !h-auto !appearance-none !rounded-none !border-0 !bg-transparent !p-0 text-right font-mono text-xs font-semibold text-foreground !shadow-none outline-none !ring-0 ${className}`}
      />
    );
  }

  return (
    <span
      role="spinbutton"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      onDoubleClick={() => {
        setDraft(String(value));
        setEditing(true);
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = { x: event.clientX, value };
      }}
      onPointerMove={(event) => {
        if (!dragRef.current || !(event.buttons & 1)) return;
        const multiplier = event.shiftKey ? 10 : event.altKey ? 0.1 : 1;
        const increments = (event.clientX - dragRef.current.x) * multiplier;
        onChange(clamp(dragRef.current.value + increments * step));
      }}
      onPointerUp={() => {
        dragRef.current = null;
      }}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          setDraft(String(value));
          setEditing(true);
          return;
        }
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        const multiplier = event.shiftKey ? 10 : event.altKey ? 0.1 : 1;
        onChange(clamp(value + (event.key === "ArrowUp" ? 1 : -1) * step * multiplier));
      }}
      className={`cursor-ew-resize select-none text-right font-mono text-xs font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary ${className}`}
      title={`${label}: drag to scrub, Shift x10, Alt x0.1, double-click to type`}
    >
      {Math.round(value * 100) / 100}
      {unit}
    </span>
  );
}

/** Bordered scrub number with a short prefix (X, Y, SX, SY ...). */
export function ScrubField({
  label,
  prefix,
  value,
  unit,
  step,
  min,
  max,
  onChange,
  trailing,
}: {
  label: string;
  prefix: string;
  value: number;
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
  trailing?: React.ReactNode;
}) {
  return (
    <div className={`flex h-8 min-w-0 flex-1 items-center gap-1.5 pl-2 pr-1 ${FIELD}`}>
      <span className="font-mono text-[10px] text-[var(--text-muted)]">{prefix}</span>
      <span className="flex min-w-0 flex-1 justify-end">
        <ScrubNumber label={label} value={value} unit={unit} step={step} min={min} max={max} className="w-full" onChange={onChange} />
      </span>
      {trailing}
    </div>
  );
}

/** Slider + scrub number on one line. Optional keyframe toggle on the right. */
export function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  numberMin,
  numberMax,
  onChange,
  trailing,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  /** Wider range allowed when typing than when dragging the slider. */
  numberMin?: number;
  numberMax?: number;
  onChange: (value: number) => void;
  trailing?: React.ReactNode;
}) {
  const clamped = Math.min(max, Math.max(min, value));
  const progress = `${((clamped - min) / (max - min)) * 100}%`;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] text-[var(--text-secondary)]">{label}</span>
        <div className="flex items-center gap-1">
          <span className={`flex h-7 w-16 items-center justify-end px-2 ${FIELD}`}>
            <ScrubNumber
              label={label}
              value={value}
              min={numberMin ?? min}
              max={numberMax ?? max}
              step={step}
              unit={unit}
              className="w-full"
              onChange={onChange}
            />
          </span>
          {trailing}
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={clamped}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="sidebar-range-pro w-full"
        style={{ "--range-progress": progress } as React.CSSProperties}
      />
    </div>
  );
}

/** Quick value buttons (0, 50, 100 ...). Highlights the one matching the current value. */
export function PresetChips({
  label,
  values,
  current,
  unit = "",
  onPick,
}: {
  label: string;
  values: number[];
  current: number;
  unit?: string;
  onPick: (value: number) => void;
}) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      {values.map((v) => {
        const active = Math.round(current) === v;
        return (
          <button
            key={v}
            type="button"
            onClick={() => onPick(v)}
            aria-pressed={active}
            className={`h-6 flex-1 rounded-md border font-mono text-[10px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              active
                ? "border-primary/50 bg-primary/15 text-primary"
                : "border-[var(--card-border)] text-[var(--text-muted)] hover:border-primary/40 hover:text-foreground"
            }`}
          >
            {v}
            {unit}
          </button>
        );
      })}
    </div>
  );
}

/** Color swatch that opens the native picker. */
export function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const safe = /^#[0-9a-f]{6}$/i.test(value) ? value : "#ffffff";
  return (
    <Row label={label}>
      <span className="font-mono text-[11px] uppercase text-[var(--text-muted)]">{safe}</span>
      <label
        className="relative block h-7 w-7 cursor-pointer overflow-hidden rounded-lg border border-[var(--card-border)] focus-within:ring-2 focus-within:ring-primary"
        style={{ backgroundColor: safe }}
      >
        <input
          type="color"
          value={safe}
          aria-label={label}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
    </Row>
  );
}

export function TextField({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      type="text"
      value={value}
      placeholder={placeholder}
      aria-label={label}
      onChange={(e) => onChange(e.target.value)}
      className={`h-8 w-full px-2.5 text-xs ${FIELD}`}
    />
  );
}
