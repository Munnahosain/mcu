import React from 'react';

interface IconSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  icon: React.ReactNode;
  onChange: (value: number) => void;
}

export const IconSlider: React.FC<IconSliderProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  icon,
  onChange,
}) => {
  const pct = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;

  return (
    <div className="rounded-lg bg-[var(--surface-container)] border border-[var(--outline-variant)]/70 px-3 py-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-[var(--on-surface)]">
          <span className="shrink-0 flex items-center justify-center">{icon}</span>
          <span>{label}</span>
        </div>
        <span className="font-mono tabular-nums text-xs font-semibold text-[var(--primary)] bg-[var(--surface-container-lowest)] px-1.5 py-0.5 rounded-[4px] border border-[var(--outline-variant)]/60">
          {value}
          {unit}
        </span>
      </div>
      <div className="relative flex items-center h-4">
        <div className="w-full h-1.5 rounded-full bg-[var(--surface-container-highest)] overflow-hidden">
          <div
            className="h-full rounded-full bg-[var(--primary-container)] transition-all duration-100"
            style={{ width: `${pct}%` }}
          />
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={label}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
        <div
          className="pointer-events-none absolute w-3.5 h-3.5 rounded-full bg-[var(--primary)] border-2 border-[var(--surface-container-lowest)] shadow transition-all duration-100"
          style={{ left: `calc(${pct}% - 7px)` }}
        />
      </div>
    </div>
  );
};

interface DiscreteIconSliderProps<T extends string | number> {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  icon: React.ReactNode;
  onChange: (value: T) => void;
}

export function DiscreteIconSlider<T extends string | number>({
  label,
  value,
  options,
  icon,
  onChange,
}: DiscreteIconSliderProps<T>) {
  return (
    <div className="rounded-lg bg-[var(--surface-container)] border border-[var(--outline-variant)]/70 px-3 py-2.5 space-y-2">
      <div className="flex items-center gap-2 text-xs font-medium text-[var(--on-surface)]">
        <span className="shrink-0 flex items-center justify-center">{icon}</span>
        <span>{label}</span>
      </div>
      <div
        className="grid gap-1 p-1 rounded-[8px] bg-[var(--surface-container-lowest)] border border-[var(--outline-variant)]/60"
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={String(opt.value)}
              type="button"
              onClick={() => onChange(opt.value)}
              className={`py-1 rounded-[6px] text-[11px] font-mono transition-colors duration-120 whitespace-nowrap ${
                active
                  ? 'bg-[var(--primary-container)] text-[var(--on-primary-container)] font-semibold'
                  : 'text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] hover:bg-[var(--surface-container-high)]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
