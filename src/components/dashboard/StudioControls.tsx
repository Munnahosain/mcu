"use client";

import type { CSSProperties, ReactNode } from "react";
import { ChevronDown } from "@/components/ui/icon-compat";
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
    <div className="border-t border-primary/20 first:border-t-0">
      <button onClick={onToggle} className="w-full flex items-center justify-between px-6 py-6 hover:bg-primary/5 transition-colors group">
        <span className="text-[14px] font-bold text-primary uppercase tracking-wider">{title}</span>
        <ChevronDown className={`w-5 h-5 text-primary/60 group-hover:text-primary transition-transform duration-300 ${isCollapsed ? '-rotate-90' : ''}`} />
      </button>
      <AnimatePresence initial={false}>
        {!isCollapsed && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: 'easeInOut' }} className="overflow-hidden">
            <div className="px-6 pb-8">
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
    <div className="space-y-2">
      <div className="flex items-center gap-4">
         <span className="text-[13px] font-medium text-primary/60 w-20 shrink-0 capitalize">{label}</span>
         <div className="flex-1 relative h-6 flex items-center">
            <input type="range" min={min} max={max} step={step} value={value}
              onInput={(e) => onChange(Number((e.target as HTMLInputElement).value))}
              onChange={() => {}}
              className="w-full sidebar-range-pro" style={{ '--range-progress': percentage } as CSSProperties} />
         </div>
      </div>
      {tooltip && (
        <p className="text-[11px] text-primary/50 leading-relaxed pl-24">{tooltip}</p>
      )}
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
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between py-1.5 disabled:opacity-40"
    >
      <span className="text-[13px] font-medium text-primary/70">{label}</span>
      <span className={`relative h-5 w-9 rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-primary/20'}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-background transition-transform ${checked ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
      </span>
    </button>
  );
}
