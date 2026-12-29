import React, { useState } from 'react';
import { Download, ShieldCheck, X } from 'lucide-react';
import {
  exportBatchZip,
  exportSheetPng,
  exportSheetVectorSvg,
  exportSingleSticker,
} from '../engine/exporter';
import {
  ExportFormat,
  ExportOptions,
  SheetPlacement,
  SheetSettings,
  SheetShape,
  StickerItem,
  TextLayer,
} from '../engine/types';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  activeItem: StickerItem | null;
  items: StickerItem[];
  shapes: SheetShape[];
  textLayers: TextLayer[];
  layerOrder: string[];
  placements: SheetPlacement[];
  sheetSettings: SheetSettings;
  defaultTarget: 'sticker' | 'sheet';
  onExportComplete: (message: string) => void;
  onExportError: (message: string) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  activeItem,
  items,
  shapes,
  textLayers,
  layerOrder,
  placements,
  sheetSettings,
  defaultTarget,
  onExportComplete,
  onExportError,
}) => {
  const [target, setTarget] = useState<'sticker' | 'sheet'>(defaultTarget);
  const [format, setFormat] = useState<ExportFormat>('svg-vector');
  const [sheetFormat, setSheetFormat] = useState<'png' | 'svg-vector'>('png');
  const [sizePreset, setSizePreset] = useState<'1024' | '2048' | '4096' | 'custom'>('2048');
  const [customWidth, setCustomWidth] = useState(2048);
  const [customHeight, setCustomHeight] = useState(2048);
  const [keepAspectRatio, setKeepAspectRatio] = useState(true);
  const [paddingPercent, setPaddingPercent] = useState(4);
  const [vectorColors, setVectorColors] = useState(10);
  const [vectorSmoothness, setVectorSmoothness] = useState(55);
  const [microstockSafe, setMicrostockSafe] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('pressmark_microstock_safe');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [busy, setBusy] = useState(false);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);

  if (!open) return null;

  const toggleMicrostockSafe = (next: boolean) => {
    setMicrostockSafe(next);
    try {
      localStorage.setItem('pressmark_microstock_safe', next ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  };

  const options: ExportOptions = {
    format,
    sizePreset,
    customWidth,
    customHeight,
    keepAspectRatio,
    paddingPercent,
    vectorColors,
    vectorSmoothness,
    microstockSafe,
  };

  const resolvedDims =
    sizePreset === 'custom'
      ? `${customWidth}×${customHeight}`
      : `${sizePreset}×${sizePreset}`;

  const handleSingleExport = async () => {
    if (!activeItem) return;
    setBusy(true);
    setProgressLabel(`Exporting ${resolvedDims}…`);
    try {
      await exportSingleSticker(activeItem, options);
      onExportComplete(
        format === 'svg-vector'
          ? `Exported Editable Vector SVG (${resolvedDims})`
          : format === 'png'
            ? `Exported PNG (${resolvedDims})`
            : `Exported Raster SVG (${resolvedDims})`
      );
      onClose();
    } catch (err) {
      onExportError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusy(false);
      setProgressLabel(null);
    }
  };

  const handleBatchExport = async () => {
    if (items.length === 0) return;
    setBusy(true);
    try {
      await exportBatchZip(items, options, (cur, total, name) => {
        setProgressLabel(`${cur}/${total}: ${name}`);
      });
      onExportComplete(`Exported ${items.length} files (ZIP)`);
      onClose();
    } catch (err) {
      onExportError(err instanceof Error ? err.message : 'Batch ZIP failed.');
    } finally {
      setBusy(false);
      setProgressLabel(null);
    }
  };

  const handleSheetExport = async () => {
    setBusy(true);
    setProgressLabel('Rendering Sheet…');
    try {
      if (sheetFormat === 'png') {
        await exportSheetPng(
          items,
          shapes,
          textLayers,
          layerOrder,
          placements,
          sheetSettings,
          (c, t) => setProgressLabel(`Rendering ${c}/${t}…`),
          microstockSafe
        );
        onExportComplete(`Exported Sheet PNG (${sheetSettings.width}×${sheetSettings.height})`);
      } else {
        await exportSheetVectorSvg(
          items,
          shapes,
          textLayers,
          layerOrder,
          placements,
          sheetSettings,
          vectorColors,
          (c, t) => setProgressLabel(`Tracing ${c}/${t}…`),
          microstockSafe
        );
        onExportComplete(
          `Exported Sheet Vector SVG (${sheetSettings.width}×${sheetSettings.height})`
        );
      }
      onClose();
    } catch (err) {
      onExportError(err instanceof Error ? err.message : 'Sheet export failed.');
    } finally {
      setBusy(false);
      setProgressLabel(null);
    }
  };

  const sliderBg = (val: number, min: number, max: number) =>
    ({
      '--slider-track': `linear-gradient(to right, var(--pm-accent) 0%, var(--pm-accent) ${((val - min) / (max - min)) * 100}%, var(--pm-border) ${((val - min) / (max - min)) * 100}%, var(--pm-border) 100%)`,
    }) as React.CSSProperties;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => !busy && onClose()}
    >
      <div
        className="floating-panel w-full max-w-[440px] rounded-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-pm-line/[0.06] flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-pm-text">Export</h2>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-pm-muted hover:text-pm-text hover:bg-pm-surface cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.8} />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Segmented Target Toggle */}
          <div className="input-well grid grid-cols-2 gap-1 p-1 rounded-xl">
            <button
              type="button"
              disabled={!activeItem}
              onClick={() => setTarget('sticker')}
              className={`py-2 text-[12px] font-semibold rounded-lg cursor-pointer transition-colors disabled:opacity-35 ${
                target === 'sticker'
                  ? 'bg-pm-elevated text-pm-text shadow-sm'
                  : 'text-pm-muted hover:text-pm-text'
              }`}
            >
              Sticker
            </button>
            <button
              type="button"
              onClick={() => setTarget('sheet')}
              className={`py-2 text-[12px] font-semibold rounded-lg cursor-pointer transition-colors ${
                target === 'sheet'
                  ? 'bg-pm-elevated text-pm-text shadow-sm'
                  : 'text-pm-muted hover:text-pm-text'
              }`}
            >
              Sheet · {sheetSettings.width}×{sheetSettings.height}
            </button>
          </div>

          {target === 'sticker' ? (
            <>
              <div className="space-y-2">
                <span className="text-[11.5px] font-medium text-pm-muted block">Format</span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'svg-vector', label: 'Vector SVG' },
                      { id: 'png', label: 'PNG' },
                      { id: 'svg-embedded', label: 'Raster SVG' },
                    ] as Array<{ id: ExportFormat; label: string }>
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFormat(f.id)}
                      className={`py-2.5 rounded-xl border text-[11.5px] font-semibold transition-all cursor-pointer ${
                        format === f.id
                          ? 'bg-pm-accent/15 text-pm-accent-muted border-pm-accent'
                          : 'bg-pm-surface/60 border-pm-line/[0.06] text-pm-text hover:border-pm-line/[0.15]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {format === 'svg-vector' && (
                <div className="grid grid-cols-2 gap-4 pt-1">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-pm-muted">Colors</span>
                      <span className="font-mono tabular-nums text-pm-text">{vectorColors}</span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider"
                      style={sliderBg(vectorColors, 2, 24)}
                      min={2}
                      max={24}
                      value={vectorColors}
                      onChange={(e) => setVectorColors(Number(e.target.value))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-pm-muted">Smooth</span>
                      <span className="font-mono tabular-nums text-pm-text">
                        {vectorSmoothness}
                      </span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider"
                      style={sliderBg(vectorSmoothness, 0, 100)}
                      min={0}
                      max={100}
                      value={vectorSmoothness}
                      onChange={(e) => setVectorSmoothness(Number(e.target.value))}
                    />
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <span className="text-[11.5px] font-medium text-pm-muted block">Size</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['1024', '2048', '4096', 'custom'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSizePreset(sz)}
                      className={`py-2 rounded-xl border text-[11.5px] font-mono tabular-nums transition-all cursor-pointer ${
                        sizePreset === sz
                          ? 'bg-pm-accent/15 text-pm-accent-muted border-pm-accent'
                          : 'bg-pm-surface/60 border-pm-line/[0.06] text-pm-text hover:border-pm-line/[0.15]'
                      }`}
                    >
                      {sz === 'custom' ? 'Custom' : `${sz}`}
                    </button>
                  ))}
                </div>

                {sizePreset === 'custom' && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <label className="space-y-1 text-[11px] text-pm-muted">
                      <span>Width</span>
                      <input
                        type="number"
                        min={128}
                        max={8192}
                        value={customWidth}
                        onChange={(e) =>
                          setCustomWidth(Math.max(128, Number(e.target.value) || 1024))
                        }
                        className="input-well w-full px-2.5 py-1.5 rounded-lg font-mono tabular-nums text-[12px] text-pm-text"
                      />
                    </label>
                    <label className="space-y-1 text-[11px] text-pm-muted">
                      <span>Height</span>
                      <input
                        type="number"
                        min={128}
                        max={8192}
                        value={customHeight}
                        onChange={(e) =>
                          setCustomHeight(Math.max(128, Number(e.target.value) || 1024))
                        }
                        className="input-well w-full px-2.5 py-1.5 rounded-lg font-mono tabular-nums text-[12px] text-pm-text"
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="space-y-2.5 pt-3 border-t border-pm-line/[0.06]">
                <label className="flex items-center justify-between text-[11.5px] text-pm-text cursor-pointer">
                  <span>Keep Aspect</span>
                  <input
                    type="checkbox"
                    checked={keepAspectRatio}
                    onChange={(e) => setKeepAspectRatio(e.target.checked)}
                    className="accent-pm-accent"
                  />
                </label>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-pm-muted">Margin</span>
                    <span className="font-mono tabular-nums text-pm-text">
                      {paddingPercent}%
                    </span>
                  </div>
                  <input
                    type="range"
                    className="studio-slider"
                    style={sliderBg(paddingPercent, 0, 20)}
                    min={0}
                    max={20}
                    value={paddingPercent}
                    onChange={(e) => setPaddingPercent(Number(e.target.value))}
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <span className="text-[11.5px] font-medium text-pm-muted block">
                  Sheet Format
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'png', label: 'Sheet PNG' },
                      { id: 'svg-vector', label: 'Sheet Vector SVG' },
                    ] as const
                  ).map((sf) => (
                    <button
                      key={sf.id}
                      type="button"
                      onClick={() => setSheetFormat(sf.id)}
                      className={`py-2.5 rounded-xl border text-[12px] font-semibold cursor-pointer transition-all ${
                        sheetFormat === sf.id
                          ? 'bg-pm-accent/15 text-pm-accent-muted border-pm-accent'
                          : 'bg-pm-surface/60 border-pm-line/[0.06] text-pm-text hover:border-pm-line/[0.15]'
                      }`}
                    >
                      {sf.label}
                    </button>
                  ))}
                </div>
              </div>

              {sheetFormat === 'svg-vector' && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-pm-muted">Vector Colors</span>
                    <span className="font-mono tabular-nums text-pm-text">{vectorColors}</span>
                  </div>
                  <input
                    type="range"
                    className="studio-slider"
                    style={sliderBg(vectorColors, 2, 24)}
                    min={2}
                    max={24}
                    value={vectorColors}
                    onChange={(e) => setVectorColors(Number(e.target.value))}
                  />
                </div>
              )}
            </div>
          )}

          {/* Microstock Safe Toggle — applies to both Sticker & Sheet exports */}
          <label
            className={`flex items-start justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
              microstockSafe
                ? 'border-pm-accent/55 bg-pm-accent/10'
                : 'border-pm-line/[0.08] bg-pm-surface/45 hover:border-pm-line/[0.16]'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <ShieldCheck
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  microstockSafe ? 'text-pm-accent' : 'text-pm-muted'
                }`}
                strokeWidth={1.9}
              />
              <div className="space-y-0.5">
                <div className="text-[12px] font-semibold text-pm-text">
                  Microstock Safe (No Filter / Shadow)
                </div>
                <p className="text-[10.5px] text-pm-muted leading-snug">
                  Strips SVG drop-shadow filters &amp; blurred shadows for clean EPS 10 / Shutterstock / Adobe Stock uploads.
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={microstockSafe}
              onChange={(e) => toggleMicrostockSafe(e.target.checked)}
              className="accent-pm-accent mt-1 shrink-0 w-4 h-4 cursor-pointer"
            />
          </label>

          {progressLabel && (
            <div className="text-[11.5px] text-pm-accent-muted font-mono tabular-nums">
              {progressLabel}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-pm-line/[0.06] bg-pm-well/70 flex items-center justify-between gap-2.5">
          {items.length > 1 ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleBatchExport}
              className="px-3.5 py-2 rounded-xl border border-pm-line/[0.1] bg-pm-surface text-[12px] font-medium text-pm-text hover:bg-pm-elevated disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              All ({items.length}) ZIP
            </button>
          ) : (
            <span className="text-[11px] font-mono tabular-nums text-pm-muted">
              {target === 'sheet'
                ? `${sheetSettings.width}×${sheetSettings.height}`
                : resolvedDims}
            </span>
          )}

          <button
            type="button"
            disabled={busy || (target === 'sticker' && !activeItem)}
            onClick={target === 'sheet' ? handleSheetExport : handleSingleExport}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-pm-accent text-pm-accent-ink text-[12px] font-semibold hover:bg-pm-accent-hover shadow-[0_6px_18px_color-mix(in_srgb,_var(--pm-accent)_30%,_transparent)] disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={2} />
            {busy
              ? 'Exporting…'
              : target === 'sheet'
                ? sheetFormat === 'png'
                  ? 'Download Sheet PNG'
                  : 'Download Sheet SVG'
                : format === 'png'
                  ? 'Download PNG'
                  : 'Download SVG'}
          </button>
        </div>
      </div>
    </div>
  );
};
