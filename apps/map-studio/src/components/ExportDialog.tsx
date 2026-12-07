import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { ArtboardRatio } from '../types/map';
import type { AiMetadata } from '../utils/aiAssist';
import {
  DPI_OPTIONS,
  PAPER_SIZES,
  computeTargetSize,
  type AdvancedExportOptions,
  type AdvancedFormat,
} from '../utils/exportAdvanced';

const RATIOS: ArtboardRatio[] = ['3:2', '4:3', '16:9', '1:1'];

interface ExportDialogProps {
  open: boolean;
  busyLabel: string | null;
  error: string | null;
  options: AdvancedExportOptions;
  onChange: (next: AdvancedExportOptions) => void;
  onClose: () => void;
  onExport: () => void;
  onGenerateMetadata: () => Promise<AiMetadata>;
}

function Segmented<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div
      className="grid gap-1 bg-[#0E1510] p-0.5 rounded-[8px] border border-[#3C4A41]"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <button
          key={String(o.id)}
          type="button"
          onClick={() => onChange(o.id)}
          className={`px-2 py-1 rounded-[4px] text-[11px] transition-colors duration-[120ms] cursor-pointer whitespace-nowrap ${
            value === o.id ? 'bg-[#16C784] text-[#003822] font-semibold' : 'text-[#BBCABE] hover:text-[#DCE5DC]'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ExportDialog({ open, busyLabel, error, options, onChange, onClose, onExport, onGenerateMetadata }: ExportDialogProps) {
  const [meta, setMeta] = useState<AiMetadata | null>(null);
  const [metaBusy, setMetaBusy] = useState(false);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const generateMeta = async () => {
    setMetaBusy(true);
    setMetaError(null);
    try {
      setMeta(await onGenerateMetadata());
    } catch (err) {
      setMetaError(err instanceof Error ? err.message : 'The AI request failed.');
    } finally {
      setMetaBusy(false);
    }
  };
  const copy = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(key);
      window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 1200);
    }).catch(() => undefined);
  };
  const [touched, setTouched] = useState(false);
  const set = (patch: Partial<AdvancedExportOptions>) => {
    setTouched(true);
    onChange({ ...options, ...patch });
  };

  const sizes = useMemo(
    () => options.ratios.map((r) => computeTargetSize(r, options)),
    [options]
  );
  if (!open) return null;

  const busy = busyLabel !== null;
  const fmt = (n: number, d = 1) => (n >= 100 ? n.toFixed(0) : n.toFixed(d));
  const anyClamped = sizes.some((s) => s.clamped);

  const toggleRatio = (r: ArtboardRatio) => {
    const has = options.ratios.includes(r);
    const next = has ? options.ratios.filter((x) => x !== r) : [...options.ratios, r];
    if (next.length > 0) set({ ratios: RATIOS.filter((x) => next.includes(x)) });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Export"
        className="w-full max-w-[440px] max-h-[92vh] overflow-y-auto rounded-[12px] border border-[#3C4A41] bg-[#161D18] shadow-2xl"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#3C4A41]">
          <div className="font-display text-sm font-semibold text-[#DCE5DC]">Print &amp; stock export</div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="p-1 rounded-[6px] text-[#859489] hover:text-[#DCE5DC] hover:bg-[#242C27] disabled:opacity-40 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          <div className="space-y-1.5">
            <span className="text-xs text-[#BBCABE] block">Format</span>
            <Segmented<AdvancedFormat>
              value={options.format}
              options={[
                { id: 'png', label: 'PNG' },
                { id: 'jpg', label: 'JPG' },
                { id: 'pdf', label: 'PDF' },
              ]}
              onChange={(format) => set({ format })}
            />
          </div>

          <div className="space-y-1.5">
            <span className="text-xs text-[#BBCABE] block">Size</span>
            <Segmented
              value={options.sizeMode}
              options={[
                { id: 'print', label: 'Print size' },
                { id: 'screen', label: 'Standard' },
              ]}
              onChange={(sizeMode) => set({ sizeMode })}
            />
            {options.sizeMode === 'print' && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#859489]">Long side</span>
                  <select
                    value={options.paperId}
                    onChange={(e) => set({ paperId: e.target.value })}
                    className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2 py-1.5 text-xs text-[#DCE5DC] focus:outline-none focus:border-[#16C784]"
                  >
                    {PAPER_SIZES.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.id === 'custom' ? 'Custom' : `${p.label} (${p.longMm} mm)`}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#859489]">Resolution</span>
                  <select
                    value={options.dpi}
                    onChange={(e) => set({ dpi: Number(e.target.value) })}
                    className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2 py-1.5 text-xs text-[#DCE5DC] focus:outline-none focus:border-[#16C784]"
                  >
                    {DPI_OPTIONS.map((d) => (
                      <option key={d} value={d}>
                        {d} DPI
                      </option>
                    ))}
                  </select>
                </label>
                {options.paperId === 'custom' && (
                  <label className="col-span-2 space-y-1">
                    <span className="text-[11px] text-[#859489]">Long side (cm)</span>
                    <input
                      type="number"
                      min={5}
                      max={300}
                      value={options.customLongCm}
                      onChange={(e) => set({ customLongCm: Number(e.target.value) || 5 })}
                      className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2.5 py-1.5 text-xs text-[#DCE5DC] focus:outline-none focus:border-[#16C784]"
                    />
                  </label>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <span className="text-xs text-[#BBCABE] block">Artboard ratios (one file each, ZIP if more than one)</span>
            <div className="grid grid-cols-4 gap-1">
              {RATIOS.map((r) => {
                const on = options.ratios.includes(r);
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => toggleRatio(r)}
                    className={`px-2 py-1.5 rounded-[8px] border text-[11px] font-mono transition-colors cursor-pointer ${
                      on
                        ? 'border-[#16C784] bg-[#16C784]/10 text-[#47E49E]'
                        : 'border-[#3C4A41] bg-[#1A211C] text-[#BBCABE] hover:border-[#859489]'
                    }`}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
          </div>

          <label
            className={`flex items-center justify-between text-xs ${
              options.format === 'png' ? 'text-[#DCE5DC] cursor-pointer' : 'text-[#859489]'
            }`}
          >
            <span>Transparent frame (PNG only)</span>
            <input
              type="checkbox"
              disabled={options.format !== 'png'}
              checked={options.transparentFrame && options.format === 'png'}
              onChange={(e) => set({ transparentFrame: e.target.checked })}
              className="accent-[#16C784] w-4 h-4 cursor-pointer"
            />
          </label>

          <div className="rounded-[8px] border border-[#3C4A41] bg-[#0E1510] p-2.5 space-y-1">
            {sizes.map((s) => (
              <div key={s.ratio} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-mono text-[#47E49E]">{s.ratio}</span>
                <span className="font-mono text-[#DCE5DC]">
                  {s.w} × {s.h} px
                </span>
                <span className="text-[#859489]">
                  {fmt(s.wMm / 10)} × {fmt(s.hMm / 10)} cm · {s.dpi} DPI
                </span>
              </div>
            ))}
          </div>
          {anyClamped && (
            <div className="rounded-[8px] border border-[#6B4A12] bg-[#FFB800]/10 px-2.5 py-1.5 text-[11px] leading-snug text-[#FFC24D]">
              Size is capped at 9000 px, so the effective resolution is lower than selected.
            </div>
          )}
          {error && (
            <div className="rounded-[8px] border border-[#7F1A10] bg-[#D13B2B]/10 px-2.5 py-1.5 text-[11px] text-[#F0786B]">
              {error}
            </div>
          )}
          {touched && options.format === 'pdf' && (
            <p className="text-[11px] leading-snug text-[#859489]">
              PDF contains the map as a high-resolution image at the print size. Use SVG for editable vectors.
            </p>
          )}
        </div>

        <div className="px-4 pb-3 space-y-2">
          <div className="flex items-center justify-between border-t border-[#3C4A41] pt-3">
            <span className="font-display text-[13px] font-semibold text-[#DCE5DC]">Stock metadata</span>
            <button
              type="button"
              onClick={() => void generateMeta()}
              disabled={metaBusy}
              className="px-2.5 py-1 rounded-[8px] text-[11px] font-medium bg-[#1A211C] hover:bg-[#242C27] text-[#DCE5DC] border border-[#3C4A41] disabled:opacity-50 cursor-pointer"
            >
              {metaBusy ? 'Working…' : meta ? 'Regenerate (1 credit)' : 'Generate (1 credit)'}
            </button>
          </div>
          {metaError && <div className="text-[11px] text-[#F0786B]">{metaError}</div>}
          {meta && (
            <div className="space-y-1.5">
              {([
                ['title', 'Title', meta.title],
                ['description', 'Description', meta.description],
                ['keywords', 'Keywords', meta.keywords.join(', ')],
                ['category', 'Category', meta.category],
              ] as const).map(([key, label, text]) => (
                <div key={key} className="flex items-start gap-2 rounded-[8px] border border-[#3C4A41] bg-[#0E1510] px-2.5 py-1.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] uppercase tracking-wide text-[#859489]">{label}</div>
                    <div className="text-[11px] leading-snug text-[#DCE5DC] break-words">{text}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copy(key, text)}
                    className="shrink-0 text-[11px] text-[#47E49E] hover:underline cursor-pointer"
                  >
                    {copied === key ? 'Copied' : 'Copy'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[#3C4A41]">
          {busy && <span className="mr-auto text-[11px] font-mono text-[#47E49E]">{busyLabel}</span>}
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="px-3 py-1.5 rounded-[8px] text-xs font-medium bg-[#1A211C] hover:bg-[#242C27] text-[#DCE5DC] border border-[#3C4A41] disabled:opacity-40 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onExport}
            disabled={busy}
            className="px-3.5 py-1.5 rounded-[8px] text-xs font-semibold bg-[#16C784] text-[#003822] hover:bg-[#27E39A] disabled:opacity-60 cursor-pointer"
          >
            {busy ? 'Exporting…' : 'Export'}
          </button>
        </div>
      </div>
    </div>
  );
}
