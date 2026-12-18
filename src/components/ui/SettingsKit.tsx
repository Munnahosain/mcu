"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Eye, EyeOff, GripVertical, RotateCcw, Trash2 } from "@/components/ui/kit-icons";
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

/* ------------------------------------------------------------------ */
/* TabbedPanel                                                        */
/* ------------------------------------------------------------------ */

export interface TabbedPanelTab {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: number | string;
  content: React.ReactNode;
}

export function TabbedPanel({
  tabs,
  activeId,
  defaultTab,
  onChange,
  headerRight,
  className = "",
  contentClassName = "",
}: {
  tabs: TabbedPanelTab[];
  activeId?: string;
  defaultTab?: string;
  onChange?: (id: string) => void;
  headerRight?: React.ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  const baseId = useId();
  const [internalId, setInternalId] = useState<string>(() => defaultTab ?? tabs[0]?.id ?? "");
  const currentId = activeId !== undefined ? activeId : internalId;
  const activeTab = tabs.find((t) => t.id === currentId) ?? tabs[0];
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const selectTab = (id: string) => {
    if (activeId === undefined) setInternalId(id);
    onChange?.(id);
  };

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
    else if (e.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") nextIndex = 0;
    else if (e.key === "End") nextIndex = tabs.length - 1;
    if (nextIndex === null) return;
    e.preventDefault();
    const nextTab = tabs[nextIndex];
    if (nextTab) {
      selectTab(nextTab.id);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  if (!activeTab) return null;

  return (
    <div className={`mono-icons flex min-h-0 flex-col ${className}`}>
      <div className="flex shrink-0 items-center justify-between gap-1 border-b border-[var(--card-border)] px-2 py-1.5">
        <div role="tablist" aria-label="Panel sections" className="flex min-w-0 flex-1 items-center gap-1">
          {tabs.map((tab, index) => {
            const selected = tab.id === activeTab.id;
            const tabId = `${baseId}-tab-${tab.id}`;
            const panelId = `${baseId}-panel-${tab.id}`;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                id={tabId}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={panelId}
                aria-label={tab.label}
                title={tab.label}
                tabIndex={selected ? 0 : -1}
                onClick={() => selectTab(tab.id)}
                onKeyDown={(e) => handleKeyDown(e, index)}
                className={`relative flex h-8 flex-1 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  selected
                    ? "border-primary/40 bg-primary/15 text-primary"
                    : "border-transparent text-[var(--text-muted)] hover:bg-[var(--hover-bg)] hover:text-foreground"
                }`}
              >
                {tab.icon}
                {tab.badge !== undefined && tab.badge !== 0 && (
                  <span className="ml-1 rounded-full bg-[var(--hover-bg)] px-1.5 py-0.5 font-mono text-[9px] leading-none text-foreground">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {headerRight && <div className="flex shrink-0 items-center gap-1">{headerRight}</div>}
      </div>
      <div
        id={`${baseId}-panel-${activeTab.id}`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${activeTab.id}`}
        className={`min-h-0 flex-1 overflow-y-auto ${contentClassName}`}
      >
        {activeTab.content}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* LayerList                                                          */
/* ------------------------------------------------------------------ */

export interface LayerListItem {
  id: string;
  name: string;
  type?: string;
  visible?: boolean;
  thumbnail?: React.ReactNode;
  meta?: string;
}

export function LayerList({
  items,
  selectedId,
  onSelect,
  onToggleVisible,
  onDelete,
  onReorder,
  emptyState,
  className = "",
}: {
  items: LayerListItem[];
  selectedId?: string | null;
  onSelect: (id: string) => void;
  onToggleVisible?: (id: string) => void;
  onDelete?: (id: string) => void;
  onReorder?: (fromIndex: number, toIndex: number) => void;
  emptyState?: React.ReactNode;
  className?: string;
}) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  if (items.length === 0) {
    return (
      <div className={`mono-icons flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--card-border)] p-6 text-center text-xs text-[var(--text-muted)] ${className}`}>
        {emptyState ?? "No layers yet"}
      </div>
    );
  }

  return (
    <div role="listbox" aria-label="Layers" className={`mono-icons space-y-1.5 ${className}`}>
      {items.map((item, index) => {
        const selected = item.id === selectedId;
        const visible = item.visible !== false;
        const isDragOver = overIndex === index && dragIndex !== null && dragIndex !== index;

        return (
          <div
            key={item.id}
            role="option"
            aria-selected={selected}
            draggable={Boolean(onReorder)}
            onDragStart={(e) => {
              if (!onReorder) return;
              setDragIndex(index);
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", item.id);
            }}
            onDragOver={(e) => {
              if (!onReorder || dragIndex === null) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (overIndex !== index) setOverIndex(index);
            }}
            onDragLeave={() => {
              if (overIndex === index) setOverIndex(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (onReorder && dragIndex !== null && dragIndex !== index) {
                onReorder(dragIndex, index);
              }
              setDragIndex(null);
              setOverIndex(null);
            }}
            onDragEnd={() => {
              setDragIndex(null);
              setOverIndex(null);
            }}
            onClick={() => onSelect(item.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(item.id);
              }
            }}
            tabIndex={0}
            className={`group flex cursor-pointer items-center gap-2 rounded-xl border px-2 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              selected
                ? "border-primary/60 bg-primary/12 text-foreground"
                : "border-[var(--card-border)] bg-[var(--input-bg)]/50 text-foreground hover:border-primary/30 hover:bg-[var(--hover-bg)]"
            } ${isDragOver ? "ring-2 ring-primary/60" : ""} ${!visible ? "opacity-55" : ""}`}
          >
            {onReorder && (
              <span
                className="flex h-6 w-4 shrink-0 cursor-grab items-center justify-center text-[var(--text-muted)] active:cursor-grabbing"
                title="Drag to reorder"
                aria-hidden="true"
              >
                <GripVertical className="h-3.5 w-3.5" />
              </span>
            )}
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)]">
              {item.thumbnail ?? (
                <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  {(item.type ?? item.name).slice(0, 2)}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12px] font-medium leading-tight text-foreground">
                {item.name}
              </div>
              {(item.meta || item.type) && (
                <div className="mt-0.5 truncate font-mono text-[10px] text-[var(--text-muted)]">
                  {item.meta ?? item.type}
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              {onToggleVisible && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleVisible(item.id);
                  }}
                  title={visible ? "Hide layer" : "Show layer"}
                  aria-label={visible ? `Hide ${item.name}` : `Show ${item.name}`}
                  aria-pressed={!visible}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--hover-bg)] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(item.id);
                  }}
                  title="Delete layer"
                  aria-label={`Delete ${item.name}`}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-red-500/15 hover:text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

