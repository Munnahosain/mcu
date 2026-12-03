"use client";

import type { CSSProperties, ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";

const getSliderProgress = (value: number, min: number, max: number) =>
  `${((value - min) / (max - min)) * 100}%`;

export function CollapsibleSection({ title, isCollapsed, onToggle, children }: {
  title: string;
  isCollapsed: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="border-t border-[var(--s-outline-variant)] first:border-t-0">
      <button type="button" onClick={onToggle} aria-expanded={!isCollapsed} className="flex w-full items-center justify-between px-4 pt-4 pb-1 text-left">
        <span className="text-[12px] font-semibold leading-4 tracking-[0.2px] text-[var(--s-on-surface)]">{title}</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`h-4 w-4 text-[var(--s-on-surface-variant)] transition-transform duration-200 ${isCollapsed ? '-rotate-90' : ''}`}><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <AnimatePresence initial={false}>
        {!isCollapsed && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2, ease: 'easeInOut' }} className="overflow-hidden">
            <div className="px-4 pb-4 pt-2">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function CompactSidebarSlider({ label, value, min, max, step, onChange, tooltip }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  tooltip?: string;
}) {
  const percentage = getSliderProgress(value, min, max);
  return (
    <div className="space-y-1" title={tooltip}>
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-medium leading-4 tracking-[0.3px] text-[var(--s-on-surface-variant)]">{label}</span>
        <span className="font-mono text-[12px] tabular-nums text-[var(--s-on-surface-variant)]" style={{ fontFamily: "var(--font-mono-studio)" }}>{value}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label}
        onInput={(e) => onChange(Number((e.target as HTMLInputElement).value))}
        onChange={() => {}}
        className="w-full sidebar-range-pro" style={{ '--range-progress': percentage } as CSSProperties} />
    </div>
  );
}

export function SidebarSwitch({ label, checked, onChange, disabled }: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between py-1.5 disabled:opacity-40"
    >
      <span className="text-[12px] font-medium tracking-[0.3px] text-[var(--s-on-surface-variant)]">{label}</span>
      <span data-state={checked ? "on" : "off"} className="studio-switch-track relative h-5 w-9 rounded-full transition-colors" style={{ backgroundColor: checked ? "var(--primary)" : "var(--s-surface-highest)" }}>
        <span className="studio-switch-thumb absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-background transition-transform" style={{ transform: checked ? "translateX(16px)" : "translateX(0)" }} />
      </span>
    </button>
  );
}
