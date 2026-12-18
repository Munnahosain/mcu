"use client";

import type { ReactNode } from "react";
import { SettingsSection, SliderRow, ToggleRow } from "@/components/ui/SettingsKit";

export function CollapsibleSection({ title, isCollapsed, children }: {
  title: string;
  isCollapsed: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="mono-icons border-t border-[var(--s-outline-variant)] first:border-t-0 px-3 py-2">
      <SettingsSection title={title} defaultOpen={!isCollapsed}>
        {children}
      </SettingsSection>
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
  return (
    <div title={tooltip}>
      <SliderRow
        label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={onChange}
      />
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
    <div className={disabled ? "pointer-events-none opacity-40" : undefined}>
      <ToggleRow
        label={label}
        checked={checked}
        onChange={onChange}
      />
    </div>
  );
}
