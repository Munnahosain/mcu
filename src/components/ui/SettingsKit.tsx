"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, Eye, EyeOff, GripVertical, MoreHorizontal, Redo2, RotateCcw, Save, Search, Trash2, Undo2, X } from "@/components/ui/kit-icons";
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
          ? "border-[var(--text-muted)] bg-[var(--hover-bg)] text-foreground"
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
      className="mono-icons flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-[12px] font-semibold text-[var(--brand-ink,#071b17)] transition-colors hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40"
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
      {prefix && <span className="font-mono text-[12px] text-[var(--text-muted)]">{prefix}</span>}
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
      {unit && <span className="text-[12px] text-[var(--text-muted)]">{unit}</span>}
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
      <span className="font-mono text-[12px] text-[var(--text-muted)]">{prefix}</span>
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
            className={`h-6 flex-1 rounded-md border font-mono text-[12px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              active
                ? "border-[var(--text-muted)] bg-[var(--hover-bg)] text-foreground"
                : "border-[var(--card-border)] text-[var(--text-muted)] hover:border-[var(--text-muted)] hover:text-foreground"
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
      <span className="font-mono text-[13px] uppercase text-[var(--text-muted)]">{safe}</span>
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
                    ? "border-[var(--text-muted)] bg-[var(--hover-bg)] text-foreground"
                    : "border-transparent text-[var(--text-muted)] hover:bg-[var(--hover-bg)] hover:text-foreground"
                }`}
              >
                {tab.icon}
                {tab.badge !== undefined && tab.badge !== 0 && (
                  <span className="ml-1 rounded-full bg-[var(--hover-bg)] px-1.5 py-0.5 font-mono text-[12px] leading-none text-foreground">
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
        className={`min-h-0 flex-1 overflow-y-auto [&>div:not([class*='p-3']):not([class*='p-4']):not([class*='px-'])]:p-4 ${contentClassName}`}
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
    <div role="listbox" aria-label="Layers" className={`mono-icons space-y-2 ${className}`}>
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
            className={`group flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              selected
                ? "border-[var(--text-muted)] bg-[var(--hover-bg)] text-foreground"
                : "border-[var(--card-border)] bg-[var(--input-bg)]/50 text-foreground hover:border-primary/30 hover:bg-[var(--hover-bg)]"
            } ${isDragOver ? "ring-2 ring-primary/60" : ""} ${!visible ? "opacity-55" : ""}`}
          >
            {onReorder && (
              <span
                className="flex h-8 w-5 shrink-0 cursor-grab items-center justify-center text-[var(--text-muted)] active:cursor-grabbing"
                title="Drag to reorder"
                aria-hidden="true"
              >
                <GripVertical className="h-4 w-4" />
              </span>
            )}
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)]">
              {item.thumbnail ?? (
                <span className="font-mono text-[12px] uppercase text-[var(--text-muted)]">
                  {(item.type ?? item.name).slice(0, 2)}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-medium leading-tight text-foreground">
                {item.name}
              </div>
              {(item.meta || item.type) && (
                <div className="mt-1 truncate font-mono text-[13px] text-[var(--text-muted)]">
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
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--hover-bg)] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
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
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-red-500/15 hover:text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* InspectorFrame (header + tabs + pinned primary + narrow sheet)     */
/* ------------------------------------------------------------------ */

export function InspectorFrame({
  title,
  subtitle,
  tabs,
  activeTab,
  defaultTab,
  onTabChange,
  headerActions,
  footer,
  className = "",
}: {
  title: string;
  subtitle?: string;
  tabs: TabbedPanelTab[];
  activeTab?: string;
  defaultTab?: string;
  onTabChange?: (id: string) => void;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <>
      {/* Narrow-screen bottom sheet trigger */}
      <div className="mono-icons fixed bottom-3 right-3 z-40 md:hidden">
        <button
          type="button"
          onClick={() => setSheetOpen((v) => !v)}
          aria-expanded={sheetOpen}
          aria-label={sheetOpen ? "Close inspector" : `Open ${title} inspector`}
          className="flex h-10 items-center gap-2 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] px-4 text-xs font-semibold text-foreground shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span>{title}</span>
        </button>
      </div>

      {/* Desktop aside / Narrow-screen bottom sheet */}
      <aside
        className={`mono-icons flex min-h-0 flex-col overflow-hidden border border-[var(--card-border)] bg-[var(--card-bg)] ${
          sheetOpen
            ? "fixed inset-x-2 bottom-2 z-50 max-h-[75vh] rounded-2xl shadow-2xl md:static md:max-h-none md:rounded-lg md:shadow-none"
            : "hidden md:flex md:rounded-lg"
        } ${className}`}
      >
        <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-[var(--card-border)] px-3">
          <div className="flex min-w-0 items-center gap-2">
            {subtitle && (
              <span className="rounded bg-[var(--input-bg)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--text-muted)]">
                {subtitle}
              </span>
            )}
            <span className="truncate text-[12px] font-semibold text-foreground">{title}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {headerActions}
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              aria-label="Close inspector"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--hover-bg)] hover:text-foreground md:hidden"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <TabbedPanel
          tabs={tabs}
          activeId={activeTab}
          defaultTab={defaultTab}
          onChange={onTabChange}
          className="min-h-0 flex-1 text-xs"
        />

        {footer && (
          <div className="shrink-0 border-t border-[var(--card-border)] p-3">
            {footer}
          </div>
        )}
      </aside>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* TopBar (max 4 visible actions + 1 overflow menu)                   */
/* ------------------------------------------------------------------ */

export interface TopBarOverflowItem {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  /** Also shown as a labelled button beside the title on wide screens. */
  visible?: boolean;
  /** Short label for the visible button. */
  short?: string;
}

export function TopBar({
  title,
  titleSlot,
  onUndo,
  canUndo = false,
  onRedo,
  canRedo = false,
  onSave,
  saveLabel = "Save",
  overflowItems = [],
  primaryAction,
  className = "",
}: {
  title: string;
  titleSlot?: React.ReactNode;
  onUndo?: () => void;
  canUndo?: boolean;
  onRedo?: () => void;
  canRedo?: boolean;
  onSave?: () => void;
  saveLabel?: string;
  overflowItems?: TopBarOverflowItem[];
  primaryAction?: React.ReactNode;
  className?: string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className={`mono-icons flex min-h-14 shrink-0 items-center gap-2 border-b border-[var(--card-border)] bg-[var(--card-bg)] px-3 sm:px-4 ${className}`}>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-semibold tracking-wide text-[var(--text-muted)]">{title}</div>
        {titleSlot}
      </div>
      {overflowItems.some((item) => item.visible) && (
        <div className="hidden items-center gap-1 xl:flex" role="toolbar" aria-label="Project actions">
          {overflowItems.filter((item) => item.visible).map((item) => (
            <button
              key={item.label}
              type="button"
              disabled={item.disabled}
              onClick={item.onClick}
              className="h-8 whitespace-nowrap rounded-lg border border-[var(--card-border)] px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-[var(--hover-bg)] disabled:opacity-40"
            >
              {item.short ?? item.label}
            </button>
          ))}
        </div>
      )}
      <div className="ml-auto flex items-center gap-1">
        {onUndo && (
          <IconButton label="Undo" disabled={!canUndo} onClick={onUndo}>
            <Undo2 className="h-4 w-4" />
          </IconButton>
        )}
        {onRedo && (
          <IconButton label="Redo" disabled={!canRedo} onClick={onRedo}>
            <Redo2 className="h-4 w-4" />
          </IconButton>
        )}
        {onSave && (
          <IconButton label={saveLabel} onClick={onSave}>
            <Save className="h-4 w-4" />
          </IconButton>
        )}
        {overflowItems.length > 0 && (
          <div
            className="relative"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setMenuOpen(false);
            }}
          >
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="More actions"
              title="More actions"
              onClick={() => setMenuOpen((v) => !v)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-transparent text-[var(--text-muted)] transition-colors hover:bg-[var(--hover-bg)] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
            {menuOpen && (
              <div role="menu" className="absolute right-0 top-full z-50 mt-1 w-52 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] p-1 shadow-xl">
                {overflowItems.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    disabled={item.disabled}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setMenuOpen(false);
                      item.onClick();
                    }}
                    className={`${item.visible ? 'xl:hidden ' : ''}block w-full rounded-md px-2.5 py-1.5 text-left text-[13px] text-foreground hover:bg-[var(--input-bg)] disabled:opacity-40`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {primaryAction}
      </div>
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* SettingsSearch (Ctrl+K)                                            */
/* ------------------------------------------------------------------ */

export interface SettingsSearchItem {
  id: string;
  label: string;
  tabId: string;
  tabLabel: string;
  keywords?: string;
}

export function SettingsSearch({
  items,
  onNavigate,
}: {
  items: SettingsSearchItem[];
  onNavigate: (item: SettingsSearchItem) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
        setQuery("");
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) window.setTimeout(() => inputRef.current?.focus(), 20);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 12);
    return items
      .filter((item) => `${item.label} ${item.tabLabel} ${item.keywords ?? ""}`.toLowerCase().includes(q))
      .slice(0, 12);
  }, [items, query]);

  const pick = (item: SettingsSearchItem) => {
    setOpen(false);
    onNavigate(item);
    window.setTimeout(() => {
      const target =
        document.querySelector<HTMLElement>(`[aria-label="${CSS.escape(item.label)}"]`) ??
        document.querySelector<HTMLElement>(`[data-setting-id="${CSS.escape(item.id)}"]`);
      target?.focus();
      target?.scrollIntoView({ block: "nearest" });
    }, 60);
  };

  return (
    <>
      <IconButton label="Search settings (Ctrl+K)" onClick={() => { setQuery(""); setOpen(true); }}>
        <Search className="h-3.5 w-3.5" />
      </IconButton>

      {open && (
        <div
          className="mono-icons fixed inset-0 z-[100] flex items-start justify-center bg-black/50 p-4 pt-20"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-label="Search settings"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-2xl"
          >
            <div className="flex items-center gap-2 border-b border-[var(--card-border)] px-3 py-2">
              <Search className="h-4 w-4 text-[var(--text-muted)]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && filtered[0]) pick(filtered[0]);
                }}
                placeholder="Jump to a setting (e.g. blur, zoom, fps)…"
                aria-label="Search settings"
                className="w-full !h-7 !border-0 !bg-transparent !p-0 text-xs text-foreground !shadow-none outline-none !ring-0"
              />
              <kbd className="rounded border border-[var(--card-border)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--text-muted)]">
                ESC
              </kbd>
            </div>
            <div className="max-h-72 overflow-y-auto p-1.5">
              {filtered.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">No matching settings</div>
              ) : (
                filtered.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => pick(item)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-foreground hover:bg-[var(--hover-bg)] focus-visible:bg-[var(--hover-bg)] focus-visible:outline-none"
                  >
                    <span className="truncate font-medium">{item.label}</span>
                    <span className="shrink-0 rounded bg-[var(--input-bg)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--text-muted)]">
                      {item.tabLabel}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* PresetThumbnails                                                   */
/* ------------------------------------------------------------------ */

export function PresetThumbnails({
  label,
  options,
}: {
  label: string;
  options: Array<{
    id: string;
    label: string;
    active?: boolean;
    preview: React.ReactNode;
    onClick: () => void;
  }>;
}) {
  return (
    <div className="space-y-1.5">
      <span className="text-[12px] text-[var(--text-secondary)]">{label}</span>
      <div className="grid grid-cols-3 gap-1.5">
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={opt.onClick}
            aria-pressed={opt.active}
            className={`group flex flex-col overflow-hidden rounded-lg border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              opt.active
                ? "border-primary bg-primary/10 text-primary"
                : "border-[var(--card-border)] bg-[var(--input-bg)]/50 text-[var(--text-secondary)] hover:border-[var(--text-muted)] hover:text-foreground"
            }`}
          >
            <div className="h-9 w-full overflow-hidden border-b border-[var(--card-border)]">
              {opt.preview}
            </div>
            <span className="truncate px-1.5 py-1 text-[12px] font-medium">{opt.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}


