'use client';

import React from 'react';
import { Plus, RotateCcw, Shuffle, X } from 'lucide-react';
import { GradientStop, MediaAsset, StackModule } from '../types/shader';
import { MODULE_DEF_MAP } from '../engine/moduleDefs';

interface RightInspectorProps {
  selectedModule: StackModule | null;
  mediaAssets: MediaAsset[];
  onUpdateParam: (moduleId: string, key: string, value: unknown) => void;
  onResetModule: (moduleId: string) => void;
  onRandomizeModule: (moduleId: string) => void;
}

function GradientEditor({
  stops,
  onChange,
}: {
  stops: GradientStop[];
  onChange: (next: GradientStop[]) => void;
}) {
  const sorted = [...stops].sort((a, b) => a.position - b.position);
  const cssGrad = `linear-gradient(90deg, ${sorted
    .map((s) => `${s.color} ${s.position}%`)
    .join(', ')})`;

  const updateStop = (index: number, patch: Partial<GradientStop>) => {
    const next = stops.map((s, i) => (i === index ? { ...s, ...patch } : s));
    onChange(next);
  };

  const addStop = () => {
    if (stops.length >= 8) return;
    onChange([...stops, { color: '#a1a1aa', position: 50 }]);
  };

  const removeStop = (index: number) => {
    if (stops.length <= 2) return;
    onChange(stops.filter((_, i) => i !== index));
  };

  return (
    <div className="flex flex-col gap-2.5 pb-3 border-b border-[var(--s-outline-variant)]">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-[var(--s-on-surface-variant)]">
          Gradient Stops
        </span>
        <button
          type="button"
          onClick={addStop}
          disabled={stops.length >= 8}
          className="flex items-center gap-0.5 px-2 py-0.5 rounded hover:bg-[var(--s-surface-high)] text-[10px] font-medium text-[var(--s-on-surface)] disabled:opacity-40 cursor-pointer"
        >
          <Plus className="w-2.5 h-2.5" />
          <span>Stop</span>
        </button>
      </div>

      <div
        className="h-3.5 w-full rounded-sm border border-[var(--s-outline-variant)]"
        style={{ background: cssGrad }}
      />

      <div className="flex flex-col gap-1.5">
        {stops.map((stop, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <label className="relative w-4 h-4 rounded-sm border border-[var(--s-outline)] overflow-hidden shrink-0 cursor-pointer">
              <input
                type="color"
                value={stop.color}
                onChange={(e) => updateStop(idx, { color: e.target.value })}
                className="absolute -inset-1 w-8 h-8 cursor-pointer opacity-0"
              />
              <span
                className="block w-full h-full"
                style={{ backgroundColor: stop.color }}
              />
            </label>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={stop.position}
              style={{ ['--pct' as string]: `${stop.position}%` } as React.CSSProperties}
              onChange={(e) => updateStop(idx, { position: Number(e.target.value) })}
              className="studio-slider flex-1"
            />
            <span className="w-8 text-right text-[10px] font-mono text-[var(--s-on-surface-variant)] tabular-nums shrink-0">
              {stop.position}%
            </span>
            <button
              type="button"
              onClick={() => removeStop(idx)}
              disabled={stops.length <= 2}
              title="Remove"
              className="p-0.5 text-[var(--s-outline)] hover:text-red-500 disabled:opacity-25 cursor-pointer shrink-0"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RightInspector({
  selectedModule,
  mediaAssets,
  onUpdateParam,
  onResetModule,
  onRandomizeModule,
}: RightInspectorProps) {
  const def = selectedModule ? MODULE_DEF_MAP[selectedModule.type] : null;

  return (
    <aside className="w-[260px] xl:w-[280px] shrink-0 h-full bg-[var(--s-surface-low)] border-l border-[var(--s-outline-variant)] flex flex-col overflow-hidden select-none">
      {/* Header */}
      <div className="h-11 shrink-0 px-4 border-b border-[var(--s-outline-variant)] flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold text-[var(--s-on-surface)] truncate">
          {def ? def.label : 'Inspector'}
        </h2>
        {selectedModule && (
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => onRandomizeModule(selectedModule.id)}
              title="Randomize only this layer"
              className="p-1.5 rounded hover:bg-[var(--s-surface-high)] text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] transition-colors cursor-pointer"
              aria-label="Randomize layer"
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onResetModule(selectedModule.id)}
              title="Reset parameters"
              className="flex items-center gap-1 px-1.5 py-1 rounded hover:bg-[var(--s-surface-high)] text-[11px] text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3.5">
        {!selectedModule || !def ? (
          <div className="flex-1 flex items-center justify-center text-center px-4 text-xs text-[var(--s-on-surface-variant)]">
            Select a layer to adjust parameters.
          </div>
        ) : (
          def.params.map((schema) => {
            const val = selectedModule.params[schema.key] ?? schema.defaultValue;

            if (schema.type === 'select') {
              const opts = schema.options ?? [];
              if (
                opts.length >= 2 &&
                opts.length <= 4 &&
                ['gradientMode', 'noiseMode', 'axis', 'heightFrom', 'contour', 'colorMode'].includes(schema.key)
              ) {
                return (
                  <div key={schema.key} className="flex flex-col gap-1.5">
                    <label className="text-[11px] text-[var(--s-on-surface-variant)]">
                      {schema.label}
                    </label>
                    <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-[var(--s-surface-container)] border border-[var(--s-outline-variant)]">
                      {opts.map((opt) => {
                        const active = String(val) === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => onUpdateParam(selectedModule.id, schema.key, opt.value)}
                            className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer truncate ${
                              active
                                ? 'bg-[var(--primary)] text-[var(--s-on-accent)]'
                                : 'text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] hover:bg-[var(--s-surface-high)]'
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

              return (
                <div key={schema.key} className="flex flex-col gap-1.5">
                  <label className="text-[11px] text-[var(--s-on-surface-variant)]">
                    {schema.label}
                  </label>
                  <select
                    value={String(val)}
                    onChange={(e) => onUpdateParam(selectedModule.id, schema.key, e.target.value)}
                    className="studio-select w-full"
                  >
                    {opts.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              );
            }

            if (schema.type === 'media') {
              return (
                <div key={schema.key} className="flex flex-col gap-1.5">
                  <label className="text-[11px] text-[var(--s-on-surface-variant)]">
                    {schema.label}
                  </label>
                  <select
                    value={String(val)}
                    onChange={(e) => onUpdateParam(selectedModule.id, schema.key, e.target.value)}
                    className="studio-select w-full"
                  >
                    {mediaAssets.map((asset) => (
                      <option key={asset.id} value={asset.id}>
                        {asset.name}
                      </option>
                    ))}
                  </select>
                </div>
              );
            }

            if (schema.type === 'gradient') {
              return (
                <GradientEditor
                  key={schema.key}
                  stops={Array.isArray(val) ? (val as GradientStop[]) : []}
                  onChange={(next) => onUpdateParam(selectedModule.id, schema.key, next)}
                />
              );
            }

            if (schema.type === 'color') {
              const hex = String(val || '#ffffff');
              return (
                <div key={schema.key} className="flex items-center justify-between gap-3">
                  <label className="text-[11px] text-[var(--s-on-surface-variant)]">
                    {schema.label}
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-[var(--s-on-surface-variant)] uppercase">
                      {hex}
                    </span>
                    <label className="relative w-6 h-4 rounded-sm border border-[var(--s-outline)] overflow-hidden cursor-pointer">
                      <input
                        type="color"
                        value={hex}
                        onChange={(e) => onUpdateParam(selectedModule.id, schema.key, e.target.value)}
                        className="absolute -inset-1 w-10 h-10 opacity-0 cursor-pointer"
                      />
                      <span
                        className="block w-full h-full"
                        style={{ backgroundColor: hex }}
                      />
                    </label>
                  </div>
                </div>
              );
            }

            if (schema.type === 'text') {
              return (
                <div key={schema.key} className="flex flex-col gap-1.5">
                  <label className="text-[11px] text-[var(--s-on-surface-variant)]">
                    {schema.label}
                  </label>
                  <input
                    type="text"
                    value={String(val ?? '')}
                    placeholder={schema.placeholder}
                    onChange={(e) => onUpdateParam(selectedModule.id, schema.key, e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-md bg-[var(--s-surface-container)] border border-[var(--s-outline-variant)] focus:border-[var(--primary)] focus:outline-none text-xs text-[var(--s-on-surface)] placeholder:text-[var(--s-outline)]"
                  />
                </div>
              );
            }

            if (schema.type === 'toggle') {
              const checked = Boolean(val);
              return (
                <button
                  key={schema.key}
                  type="button"
                  onClick={() => onUpdateParam(selectedModule.id, schema.key, !checked)}
                  className="flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span className="text-[11px] text-[var(--s-on-surface-variant)]">
                    {schema.label}
                  </span>
                  <span
                    className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center ${
                      checked ? 'bg-[var(--primary)] justify-end' : 'bg-[var(--s-surface-highest)] justify-start'
                    }`}
                  >
                    <span className={`w-3.5 h-3.5 rounded-full ${checked ? 'bg-[var(--s-on-accent)]' : 'bg-[var(--s-outline)]'}`} />
                  </span>
                </button>
              );
            }

            const min = schema.min ?? 0;
            const max = schema.max ?? 1;
            const num = typeof val === 'number' ? val : Number(schema.defaultValue ?? 0);
            const pct = Math.max(0, Math.min(100, ((num - min) / Math.max(0.0001, max - min)) * 100));
            const dec = schema.decimals ?? 2;
            return (
              <div key={schema.key} className="flex flex-col gap-0.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] text-[var(--s-on-surface-variant)]">
                    {schema.label}
                  </label>
                  <span className="text-[11px] font-mono text-[var(--s-on-surface)] tabular-nums">
                    {num.toFixed(dec)}
                  </span>
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={schema.step ?? 0.01}
                  value={num}
                  style={{ ['--pct' as string]: `${pct}%` } as React.CSSProperties}
                  onChange={(e) => onUpdateParam(selectedModule.id, schema.key, Number(e.target.value))}
                  className="studio-slider"
                />
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
