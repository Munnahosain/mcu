import React from 'react';
import { RotateCcw } from 'lucide-react';

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  defaultValue?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

export const SliderControl: React.FC<SliderControlProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  defaultValue,
  onChange,
  disabled = false,
}) => {
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const trackStyle = {
    '--slider-track': `linear-gradient(to right, var(--pm-accent) 0%, var(--pm-accent) ${pct}%, var(--pm-border) ${pct}%, var(--pm-border) 100%)`,
  } as React.CSSProperties;

  const canReset = defaultValue !== undefined && value !== defaultValue && !disabled;

  return (
    <div className={`space-y-1.5 ${disabled ? 'opacity-35 pointer-events-none' : ''}`}>
      <div className="flex items-center justify-between gap-2 leading-none">
        <span className="text-[11.5px] font-medium text-pm-muted truncate">{label}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          {canReset && (
            <button
              type="button"
              onClick={() => onChange(defaultValue)}
              title="Reset"
              aria-label={`Reset ${label}`}
              className="text-pm-dim hover:text-pm-accent transition-colors cursor-pointer"
            >
              <RotateCcw className="w-2.5 h-2.5" strokeWidth={2} />
            </button>
          )}
          <span className="input-well font-mono tabular-nums text-[10.5px] text-pm-text px-1.5 py-0.5 rounded-md min-w-[2.5rem] text-center">
            {Number.isInteger(step) ? Math.round(value) : value.toFixed(1)}
            {unit}
          </span>
        </div>
      </div>
      <input
        type="range"
        className="studio-slider"
        style={trackStyle}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
};

interface ToggleSwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  icon?: React.ReactNode;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  label,
  checked,
  onChange,
  icon,
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-2 py-1 text-left group cursor-pointer"
    >
      <span className="flex items-center gap-2 text-[12px] font-medium text-pm-text truncate">
        {icon && (
          <span
            className={`transition-colors shrink-0 ${
              checked ? 'text-pm-accent' : 'text-pm-muted group-hover:text-pm-text'
            }`}
          >
            {icon}
          </span>
        )}
        {label}
      </span>
      <span
        className={`relative w-8 h-[18px] rounded-full shrink-0 transition-colors duration-150 ${
          checked
            ? 'bg-pm-accent shadow-[0_0_0_1px_color-mix(in_srgb,_var(--pm-accent)_40%,_transparent)]'
            : 'bg-pm-elevated border border-pm-line/[0.06]'
        }`}
      >
        <span
          className={`absolute top-[2px] w-[14px] h-[14px] rounded-full bg-white shadow-sm transition-transform duration-150 ${
            checked ? 'translate-x-[16px]' : 'translate-x-[2px]'
          }`}
        />
      </span>
    </button>
  );
};
