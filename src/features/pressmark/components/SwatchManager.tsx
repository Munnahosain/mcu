import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  BookmarkPlus,
  Check,
  Copy,
  Droplets,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  BUILT_IN_PALETTES,
  DEFAULT_CUSTOM_PALETTE,
  loadSavedPalettes,
  SavedPalette,
  saveSavedPalettes,
} from '../engine/presets';
import { PaletteMode } from '../engine/types';

interface SwatchManagerProps {
  colors: string[];
  onChangeColors: (nextColors: string[]) => void;
}

const MIN_SWATCHES = 2;
const MAX_SWATCHES = 12;

const CLONE_SOURCES: Array<{ id: Exclude<PaletteMode, 'original' | 'custom'>; label: string }> = [
  { id: 'vintage-warm', label: 'Warm' },
  { id: 'botanical-green', label: 'Botanical' },
  { id: 'retro-muted', label: 'Retro' },
  { id: 'groovy-70s', label: '70s' },
  { id: 'pop-comic', label: 'Pop' },
  { id: 'bw-print', label: 'B&W' },
];

function normalizeHex(input: string): string | null {
  const cleaned = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toUpperCase();
    return `#${expanded}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const norm = normalizeHex(hex) || '#888888';
  const n = parseInt(norm.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function getLuminance(hex: string): number {
  const [r, g, b] = hexToRgbTuple(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Pulls each swatch slightly warmer & softer for authentic vintage print tones */
function muteVintageTone(hex: string): string {
  const [r, g, b] = hexToRgbTuple(hex);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const sepiaR = Math.min(255, lum * 1.06 + 12);
  const sepiaG = Math.min(255, lum * 0.99 + 4);
  const sepiaB = Math.max(0, lum * 0.84 - 4);
  const blend = 0.22;
  return rgbToHex(
    r * (1 - blend) + sepiaR * blend,
    g * (1 - blend) + sepiaG * blend,
    b * (1 - blend) + sepiaB * blend
  );
}

/** Picks a tasteful midpoint tint between the selected swatch and its neighbor */
function suggestNewSwatch(colors: string[], selectedIdx: number): string {
  if (colors.length === 0) return '#C96850';
  const a = hexToRgbTuple(colors[selectedIdx] || colors[colors.length - 1]);
  const nextIdx = (selectedIdx + 1) % colors.length;
  const b = hexToRgbTuple(colors[nextIdx]);
  if (selectedIdx === colors.length - 1 && colors.length >= 2) {
    // Slightly brighten/shift the last tone for clean highlight stepping
    return rgbToHex(a[0] + (245 - a[0]) * 0.35, a[1] + (235 - a[1]) * 0.35, a[2] + (214 - a[2]) * 0.35);
  }
  return rgbToHex((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}

export const SwatchManager: React.FC<SwatchManagerProps> = ({ colors, onChangeColors }) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [hexDraft, setHexDraft] = useState(colors[0] || '#221E1A');
  const [copiedHex, setCopiedHex] = useState(false);
  const [savedPalettes, setSavedPalettes] = useState<SavedPalette[]>(() => loadSavedPalettes());
  const [savingName, setSavingName] = useState('');
  const [showSaveRow, setShowSaveRow] = useState(false);
  const [showCloneRow, setShowCloneRow] = useState(false);

  const safeIdx = Math.max(0, Math.min(colors.length - 1, selectedIdx));
  const activeColor = colors[safeIdx] || '#221E1A';

  useEffect(() => {
    setHexDraft(activeColor.toUpperCase());
  }, [activeColor, safeIdx]);

  const updateSwatch = (index: number, hex: string) => {
    const next = [...colors];
    next[index] = hex.toUpperCase();
    onChangeColors(next);
  };

  const handleHexCommit = () => {
    const norm = normalizeHex(hexDraft);
    if (norm) {
      updateSwatch(safeIdx, norm);
    } else {
      setHexDraft(activeColor.toUpperCase());
    }
  };

  const handleAddSwatch = () => {
    if (colors.length >= MAX_SWATCHES) return;
    const newHex = suggestNewSwatch(colors, safeIdx);
    const next = [...colors];
    next.splice(safeIdx + 1, 0, newHex);
    onChangeColors(next);
    setSelectedIdx(safeIdx + 1);
  };

  const handleRemoveSwatch = (index: number) => {
    if (colors.length <= MIN_SWATCHES) return;
    const next = colors.filter((_, i) => i !== index);
    onChangeColors(next);
    setSelectedIdx(Math.max(0, Math.min(next.length - 1, index === safeIdx ? index - 1 : safeIdx)));
  };

  const handleMoveSwatch = (dir: -1 | 1) => {
    const target = safeIdx + dir;
    if (target < 0 || target >= colors.length) return;
    const next = [...colors];
    const [moved] = next.splice(safeIdx, 1);
    next.splice(target, 0, moved);
    onChangeColors(next);
    setSelectedIdx(target);
  };

  const handleSortByLuminance = () => {
    const current = activeColor;
    const sorted = [...colors].sort((a, b) => getLuminance(a) - getLuminance(b));
    onChangeColors(sorted);
    const nextIdx = sorted.indexOf(current);
    if (nextIdx >= 0) setSelectedIdx(nextIdx);
  };

  const handleMuteVintage = () => {
    onChangeColors(colors.map(muteVintageTone));
  };

  const handleReset = () => {
    onChangeColors([...DEFAULT_CUSTOM_PALETTE]);
    setSelectedIdx(0);
  };

  const handleCopyHex = async () => {
    try {
      await navigator.clipboard.writeText(activeColor.toUpperCase());
      setCopiedHex(true);
      window.setTimeout(() => setCopiedHex(false), 1200);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const handleCloneBuiltIn = (id: Exclude<PaletteMode, 'original' | 'custom'>) => {
    const next = [...BUILT_IN_PALETTES[id]].slice(0, MAX_SWATCHES);
    onChangeColors(next);
    setSelectedIdx(0);
    setShowCloneRow(false);
  };

  const handleSavePalette = () => {
    const trimmed = savingName.trim() || `Custom ${savedPalettes.length + 1}`;
    const entry: SavedPalette = {
      id: `pal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      colors: colors.map((c) => normalizeHex(c) || c),
    };
    const next = [entry, ...savedPalettes].slice(0, 20);
    setSavedPalettes(next);
    saveSavedPalettes(next);
    setSavingName('');
    setShowSaveRow(false);
  };

  const handleDeleteSaved = (id: string) => {
    const next = savedPalettes.filter((p) => p.id !== id);
    setSavedPalettes(next);
    saveSavedPalettes(next);
  };

  return (
    <div className="rounded-xl border border-pm-line/[0.08] bg-pm-surface/55 p-2.5 space-y-2.5">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-semibold text-pm-text">Swatch Manager</span>
          <span className="font-mono tabular-nums text-[9.5px] px-1.5 py-0.5 rounded bg-pm-well text-pm-muted">
            {colors.length}/{MAX_SWATCHES}
          </span>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            title="Clone a built-in palette"
            onClick={() => {
              setShowCloneRow((v) => !v);
              setShowSaveRow(false);
            }}
            className={`px-1.5 py-0.5 rounded text-[9.5px] font-medium cursor-pointer transition-colors ${
              showCloneRow
                ? 'bg-pm-accent/20 text-pm-accent'
                : 'text-pm-muted hover:text-pm-text hover:bg-pm-line/[0.05]'
            }`}
          >
            Load
          </button>
          <button
            type="button"
            title="Save current swatches"
            onClick={() => {
              setShowSaveRow((v) => !v);
              setShowCloneRow(false);
            }}
            className={`p-1 rounded cursor-pointer transition-colors ${
              showSaveRow
                ? 'bg-pm-accent/20 text-pm-accent'
                : 'text-pm-muted hover:text-pm-text hover:bg-pm-line/[0.05]'
            }`}
          >
            <BookmarkPlus className="w-3.5 h-3.5" strokeWidth={1.8} />
          </button>
        </div>
      </div>

      {/* Clone built-in palette bar */}
      {showCloneRow && (
        <div className="grid grid-cols-3 gap-1 p-1.5 rounded-lg bg-pm-well/80 border border-pm-line/[0.06]">
          {CLONE_SOURCES.map((src) => (
            <button
              key={src.id}
              type="button"
              onClick={() => handleCloneBuiltIn(src.id)}
              className="flex flex-col gap-1 p-1 rounded-md hover:bg-pm-line/[0.06] cursor-pointer transition-colors"
            >
              <div className="flex h-2 w-full rounded-sm overflow-hidden">
                {BUILT_IN_PALETTES[src.id].slice(0, 5).map((hex, i) => (
                  <span key={i} className="flex-1" style={{ backgroundColor: hex }} />
                ))}
              </div>
              <span className="text-[9.5px] text-pm-muted text-center">{src.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Save palette name input */}
      {showSaveRow && (
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            placeholder="Palette name…"
            value={savingName}
            onChange={(e) => setSavingName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSavePalette();
            }}
            className="input-well flex-1 min-w-0 px-2 py-1 rounded-lg text-[11px] text-pm-text placeholder:text-pm-dim outline-none"
          />
          <button
            type="button"
            onClick={handleSavePalette}
            className="px-2 py-1 rounded-lg bg-pm-accent text-pm-accent-ink text-[10.5px] font-semibold cursor-pointer hover:bg-pm-accent-hover shrink-0"
          >
            Save
          </button>
        </div>
      )}

      {/* Interactive Swatch Grid */}
      <div className="grid grid-cols-6 gap-1.5">
        {colors.map((hex, i) => {
          const isSelected = i === safeIdx;
          return (
            <div key={i} className="relative group">
              <button
                type="button"
                title={`Swatch ${i + 1}: ${hex.toUpperCase()}`}
                onClick={() => setSelectedIdx(i)}
                className={`w-full h-7 rounded-lg border transition-all cursor-pointer ${
                  isSelected
                    ? 'border-pm-accent ring-1 ring-pm-accent/50 scale-[1.06] z-10'
                    : 'border-pm-line/[0.16] hover:border-pm-line/[0.4]'
                }`}
                style={{ backgroundColor: hex }}
              />
              {colors.length > MIN_SWATCHES && (
                <button
                  type="button"
                  title="Remove swatch"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveSwatch(i);
                  }}
                  className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-pm-surface border border-pm-line/[0.2] text-pm-muted hover:text-pm-text hover:border-pm-accent flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <X className="w-2 h-2" strokeWidth={2.5} />
                </button>
              )}
            </div>
          );
        })}

        {colors.length < MAX_SWATCHES && (
          <button
            type="button"
            title="Add swatch"
            onClick={handleAddSwatch}
            className="w-full h-7 rounded-lg border border-dashed border-pm-line/[0.2] text-pm-muted hover:text-pm-accent hover:border-pm-accent/60 flex items-center justify-center cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        )}
      </div>

      {/* Selected Swatch Fine-Tuner */}
      <div className="flex items-center gap-1.5 pt-1 border-t border-pm-line/[0.06]">
        <input
          type="color"
          aria-label={`Edit swatch ${safeIdx + 1}`}
          value={normalizeHex(activeColor) || '#221E1A'}
          onChange={(e) => updateSwatch(safeIdx, e.target.value)}
          className="studio-color w-7 h-7 shrink-0"
        />
        <input
          type="text"
          aria-label="Swatch hex code"
          value={hexDraft}
          maxLength={7}
          onChange={(e) => setHexDraft(e.target.value)}
          onBlur={handleHexCommit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleHexCommit();
          }}
          className="input-well flex-1 min-w-0 px-2 py-1 rounded-lg font-mono text-[11px] uppercase text-pm-text outline-none"
        />
        <button
          type="button"
          title="Copy hex"
          onClick={handleCopyHex}
          className="p-1.5 rounded-lg bg-pm-well/80 border border-pm-line/[0.06] text-pm-muted hover:text-pm-text cursor-pointer"
        >
          {copiedHex ? (
            <Check className="w-3 h-3 text-pm-accent" strokeWidth={2.2} />
          ) : (
            <Copy className="w-3 h-3" strokeWidth={1.8} />
          )}
        </button>
        <button
          type="button"
          title="Move left"
          disabled={safeIdx === 0}
          onClick={() => handleMoveSwatch(-1)}
          className="p-1.5 rounded-lg bg-pm-well/80 border border-pm-line/[0.06] text-pm-muted hover:text-pm-text disabled:opacity-30 cursor-pointer"
        >
          <ArrowLeft className="w-3 h-3" strokeWidth={1.8} />
        </button>
        <button
          type="button"
          title="Move right"
          disabled={safeIdx >= colors.length - 1}
          onClick={() => handleMoveSwatch(1)}
          className="p-1.5 rounded-lg bg-pm-well/80 border border-pm-line/[0.06] text-pm-muted hover:text-pm-text disabled:opacity-30 cursor-pointer"
        >
          <ArrowRight className="w-3 h-3" strokeWidth={1.8} />
        </button>
      </div>

      {/* Quick Quantization Utilities */}
      <div className="grid grid-cols-3 gap-1">
        <button
          type="button"
          title="Sort swatches from darkest to lightest"
          onClick={handleSortByLuminance}
          className="inline-flex items-center justify-center gap-1 py-1 rounded-lg bg-pm-well/70 border border-pm-line/[0.06] text-[10px] font-medium text-pm-muted hover:text-pm-text cursor-pointer transition-colors"
        >
          <ArrowUpDown className="w-3 h-3" strokeWidth={1.7} />
          Sort
        </button>
        <button
          type="button"
          title="Slightly warm and mute all swatches for vintage ink feel"
          onClick={handleMuteVintage}
          className="inline-flex items-center justify-center gap-1 py-1 rounded-lg bg-pm-well/70 border border-pm-line/[0.06] text-[10px] font-medium text-pm-muted hover:text-pm-text cursor-pointer transition-colors"
        >
          <Droplets className="w-3 h-3" strokeWidth={1.7} />
          Vintage
        </button>
        <button
          type="button"
          title="Reset custom swatches to default"
          onClick={handleReset}
          className="inline-flex items-center justify-center gap-1 py-1 rounded-lg bg-pm-well/70 border border-pm-line/[0.06] text-[10px] font-medium text-pm-muted hover:text-pm-accent cursor-pointer transition-colors"
        >
          <RotateCcw className="w-3 h-3" strokeWidth={1.7} />
          Reset
        </button>
      </div>

      {/* Saved Custom Palettes */}
      {savedPalettes.length > 0 && (
        <div className="space-y-1 pt-2 border-t border-pm-line/[0.06]">
          <span className="text-[9.5px] font-semibold uppercase tracking-wider text-pm-dim block">
            Saved Palettes
          </span>
          <div className="space-y-1 max-h-28 overflow-y-auto studio-scroll pr-0.5">
            {savedPalettes.map((pal) => (
              <div
                key={pal.id}
                className="flex items-center gap-1.5 px-1.5 py-1 rounded-lg bg-pm-well/60 border border-pm-line/[0.05] hover:border-pm-line/[0.14] transition-colors group"
              >
                <button
                  type="button"
                  onClick={() => {
                    onChangeColors([...pal.colors]);
                    setSelectedIdx(0);
                  }}
                  className="flex-1 min-w-0 flex items-center gap-2 cursor-pointer text-left"
                >
                  <div className="flex h-3 w-12 rounded-sm overflow-hidden shrink-0 border border-pm-line/[0.12]">
                    {pal.colors.slice(0, 6).map((hex, i) => (
                      <span key={i} className="flex-1" style={{ backgroundColor: hex }} />
                    ))}
                  </div>
                  <span className="text-[10.5px] text-pm-text truncate">{pal.name}</span>
                </button>
                <button
                  type="button"
                  title="Delete saved palette"
                  onClick={() => handleDeleteSaved(pal.id)}
                  className="p-0.5 text-pm-dim hover:text-pm-text opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3 h-3" strokeWidth={1.7} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
