'use client';

import React, { useState } from 'react';
import { X, ArrowLeftRight, Shuffle, Palette, RotateCw, BookmarkPlus, Trash2 } from 'lucide-react';
import { BrandPaletteKit } from '../types/shader';
import {
  CURATED_PALETTES,
  generateHarmonyPalette,
  HARMONY_MODES,
  HarmonyMode,
  hexToHsl,
  hslToHex,
} from '../engine/colorHarmony';

interface ColorHarmonizerProps {
  open: boolean;
  onClose: () => void;
  onApplyPalette: (colors: string[], label?: string) => void;
  affectedCount: number;
  brandKits: BrandPaletteKit[];
  onSaveBrandKit: (name: string, colors: string[]) => void;
  onDeleteBrandKit: (id: string) => void;
}

export function ColorHarmonizer({
  open,
  onClose,
  onApplyPalette,
  affectedCount,
  brandKits,
  onSaveBrandKit,
  onDeleteBrandKit,
}: ColorHarmonizerProps) {
  const [kitName, setKitName] = useState('');
  const [mode, setMode] = useState<HarmonyMode>('complementary');
  const [baseHue, setBaseHue] = useState<number>(215);
  const [saturation, setSaturation] = useState<number>(82);
  const [brightness, setBrightness] = useState<number>(56);
  const [darkAnchor, setDarkAnchor] = useState<boolean>(true);
  const [colors, setColors] = useState<string[]>(() =>
    generateHarmonyPalette('complementary', 215, 82, 56, true)
  );

  if (!open) return null;

  const updateAndApply = (
    nextMode: HarmonyMode,
    nextHue: number,
    nextSat: number,
    nextBright: number,
    nextDark: boolean,
    label?: string
  ) => {
    const generated = generateHarmonyPalette(nextMode, nextHue, nextSat, nextBright, nextDark);
    setColors(generated);
    onApplyPalette(generated, label);
  };

  const handleModeClick = (nextMode: HarmonyMode) => {
    setMode(nextMode);
    const label = HARMONY_MODES.find((h) => h.id === nextMode)?.label;
    const h = nextMode === 'neon_cyberpunk' ? 320 : baseHue;
    const s = nextMode === 'neon_cyberpunk' ? 92 : nextMode === 'monochromatic' ? Math.max(saturation, 60) : saturation;
    if (nextMode === 'neon_cyberpunk') {
      setBaseHue(h);
      setSaturation(s);
    }
    updateAndApply(nextMode, h, s, brightness, darkAnchor, label);
  };

  const handleHueChange = (h: number) => {
    setBaseHue(h);
    updateAndApply(mode, h, saturation, brightness, darkAnchor);
  };

  const handleSatChange = (s: number) => {
    setSaturation(s);
    updateAndApply(mode, baseHue, s, brightness, darkAnchor);
  };

  const handleBrightChange = (b: number) => {
    setBrightness(b);
    updateAndApply(mode, baseHue, saturation, b, darkAnchor);
  };

  const handleToggleDark = () => {
    const next = !darkAnchor;
    setDarkAnchor(next);
    updateAndApply(mode, baseHue, saturation, brightness, next);
  };

  const handleReverse = () => {
    const next = [...colors].reverse();
    setColors(next);
    onApplyPalette(next, 'Reversed palette');
  };

  const handleCycle = () => {
    if (colors.length < 2) return;
    const next = [...colors.slice(1), colors[0]];
    setColors(next);
    onApplyPalette(next, 'Shifted palette order');
  };

  const handleRandomHue = () => {
    const h = Math.floor(Math.random() * 360);
    const s = 68 + Math.floor(Math.random() * 28);
    const b = 48 + Math.floor(Math.random() * 18);
    setBaseHue(h);
    setSaturation(s);
    setBrightness(b);
    updateAndApply(mode, h, s, b, darkAnchor, 'Randomized harmony');
  };

  const handleSwatchEdit = (index: number, hex: string) => {
    const next = colors.map((c, i) => (i === index ? hex : c));
    setColors(next);
    if (index === 1) {
      const hsl = hexToHsl(hex);
      setBaseHue(hsl.h);
    }
    onApplyPalette(next);
  };

  const handleCurated = (palette: typeof CURATED_PALETTES[number]) => {
    setColors(palette.colors);
    const hsl = hexToHsl(palette.colors[2] || palette.colors[1]);
    setBaseHue(hsl.h);
    setSaturation(Math.max(15, hsl.s));
    setBrightness(Math.max(25, Math.min(75, hsl.l)));
    onApplyPalette(palette.colors, palette.name);
  };

  const baseHex = hslToHex(baseHue, saturation, brightness);

  return (
    <div
      className="fixed inset-0 z-[110] bg-black/50 backdrop-blur-[2px] flex items-center justify-end p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[348px] max-h-[calc(100vh-32px)] rounded-lg bg-[var(--s-surface-low)] border border-[var(--s-outline-variant)] shadow-2xl flex flex-col overflow-hidden select-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="h-12 shrink-0 px-4 border-b border-[var(--s-outline-variant)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Palette className="w-4 h-4 text-[var(--primary)] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-xs font-semibold text-[var(--s-on-surface)] truncate">
                Color Harmonizer
              </h2>
            </div>
            <span className="text-[11px] text-[var(--s-outline)] tabular-nums shrink-0">
              · {affectedCount} layers
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[var(--s-surface-high)] text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] cursor-pointer"
            aria-label="Close Color Harmonizer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-5">
          {/* Active Palette Swatches */}
          <div className="flex flex-col gap-2">
            <div
              className="h-8 w-full rounded-md border border-[var(--s-outline-variant)]"
              style={{
                background: `linear-gradient(90deg, ${colors.join(', ')})`,
              }}
            />
            <div className="grid grid-cols-4 gap-1.5">
              {colors.map((hex, i) => (
                <label
                  key={i}
                  className="group flex flex-col items-center gap-1 cursor-pointer"
                  title="Click to fine-tune color"
                >
                  <div className="relative w-full h-7 rounded border border-[var(--s-outline-variant)] group-hover:border-[var(--primary)] overflow-hidden">
                    <input
                      type="color"
                      value={hex}
                      onChange={(e) => handleSwatchEdit(i, e.target.value)}
                      className="absolute -inset-2 w-16 h-12 opacity-0 cursor-pointer"
                    />
                    <span
                      className="block w-full h-full"
                      style={{ backgroundColor: hex }}
                    />
                  </div>
                  <span className="text-[10px] font-mono text-[var(--s-on-surface-variant)] uppercase">
                    {hex}
                  </span>
                </label>
              ))}
            </div>

            {/* Quick Palette Actions */}
            <div className="grid grid-cols-3 gap-1.5 pt-1">
              <button
                type="button"
                onClick={handleReverse}
                className="flex items-center justify-center gap-1 py-1.5 rounded bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] border border-[var(--s-outline-variant)] text-[11px] text-[var(--s-on-surface)] cursor-pointer"
              >
                <ArrowLeftRight className="w-3 h-3" />
                <span>Invert</span>
              </button>
              <button
                type="button"
                onClick={handleCycle}
                className="flex items-center justify-center gap-1 py-1.5 rounded bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] border border-[var(--s-outline-variant)] text-[11px] text-[var(--s-on-surface)] cursor-pointer"
              >
                <RotateCw className="w-3 h-3" />
                <span>Cycle</span>
              </button>
              <button
                type="button"
                onClick={handleRandomHue}
                className="flex items-center justify-center gap-1 py-1.5 rounded bg-[var(--primary)] hover:opacity-90 text-[11px] font-semibold text-[var(--s-on-accent)] cursor-pointer"
              >
                <Shuffle className="w-3 h-3" />
                <span>Shuffle</span>
              </button>
            </div>
          </div>

          {/* One-Click Harmony Rules */}
          <div className="flex flex-col gap-2 pt-3 border-t border-[var(--s-outline-variant)]">
            <h3 className="text-[11px] font-semibold text-[var(--s-on-surface-variant)]">
              One-Click Harmonies
            </h3>
            <div className="grid grid-cols-2 gap-1.5">
              {HARMONY_MODES.map((h) => {
                const active = mode === h.id;
                const preview = generateHarmonyPalette(h.id, baseHue, saturation, brightness, darkAnchor);
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => handleModeClick(h.id)}
                    className={`text-left p-2 rounded-md border transition-colors cursor-pointer flex flex-col gap-1.5 ${
                      active
                        ? 'bg-[var(--s-surface-high)] border-[var(--primary)]'
                        : 'bg-[var(--s-surface-container)] border-[var(--s-outline-variant)] hover:border-[var(--s-outline)]'
                    }`}
                  >
                    <div className="flex h-2 w-full rounded-sm overflow-hidden">
                      {preview.map((c, idx) => (
                        <span key={idx} className="flex-1" style={{ backgroundColor: c }} />
                      ))}
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-[var(--s-on-surface)] truncate">
                        {h.label}
                      </div>
                      <div className="text-[10px] text-[var(--s-on-surface-variant)] truncate">
                        {h.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Base Tone Fine-Tuning */}
          <div className="flex flex-col gap-3 pt-3 border-t border-[var(--s-outline-variant)]">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold text-[var(--s-on-surface-variant)]">
                Base Tone
              </h3>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-mono text-[var(--s-on-surface-variant)] uppercase">{baseHex}</span>
                <span
                  className="w-3.5 h-3.5 rounded-sm border border-[var(--s-outline)]"
                  style={{ backgroundColor: baseHex }}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--s-on-surface-variant)]">Hue Angle</span>
                <span className="font-mono text-[var(--s-on-surface)] tabular-nums">{baseHue}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                value={baseHue}
                onChange={(e) => handleHueChange(Number(e.target.value))}
                className="hue-slider"
                aria-label="Hue angle"
              />
            </div>

            <div className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--s-on-surface-variant)]">Saturation</span>
                <span className="font-mono text-[var(--s-on-surface)] tabular-nums">{saturation}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                value={saturation}
                style={{ ['--pct' as string]: `${((saturation - 5) / 95) * 100}%` } as React.CSSProperties}
                onChange={(e) => handleSatChange(Number(e.target.value))}
                className="studio-slider"
              />
            </div>

            <div className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--s-on-surface-variant)]">Brightness</span>
                <span className="font-mono text-[var(--s-on-surface)] tabular-nums">{brightness}%</span>
              </div>
              <input
                type="range"
                min={22}
                max={82}
                value={brightness}
                style={{ ['--pct' as string]: `${((brightness - 22) / 60) * 100}%` } as React.CSSProperties}
                onChange={(e) => handleBrightChange(Number(e.target.value))}
                className="studio-slider"
              />
            </div>

            <button
              type="button"
              onClick={handleToggleDark}
              className="flex items-center justify-between gap-3 cursor-pointer pt-0.5"
            >
              <span className="text-[11px] text-[var(--s-on-surface-variant)]">Dark Anchor Shadow</span>
              <span
                className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center ${
                  darkAnchor ? 'bg-[var(--primary)] justify-end' : 'bg-[var(--s-surface-highest)] justify-start'
                }`}
              >
                <span className={`w-3.5 h-3.5 rounded-full ${darkAnchor ? 'bg-[var(--s-on-accent)]' : 'bg-[var(--s-outline)]'}`} />
              </span>
            </button>
          </div>

          {/* Curated Designer Swatches */}
          <div className="flex flex-col gap-2 pt-3 border-t border-[var(--s-outline-variant)]">
            <h3 className="text-[11px] font-semibold text-[var(--s-on-surface-variant)]">
              Curated Palettes
            </h3>
            <div className="grid grid-cols-2 gap-1.5">
              {CURATED_PALETTES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleCurated(p)}
                  className="text-left p-2 rounded-md bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] border border-[var(--s-outline-variant)] hover:border-[var(--s-outline)] transition-colors cursor-pointer flex flex-col gap-1.5"
                >
                  <div className="flex h-2.5 w-full rounded-sm overflow-hidden">
                    {p.colors.map((c, i) => (
                      <span key={i} className="flex-1" style={{ backgroundColor: c }} />
                    ))}
                  </div>
                  <span className="text-[11px] font-medium text-[var(--s-on-surface)] truncate">
                    {p.name}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Saved Brand Color Kits */}
          <div className="flex flex-col gap-2 pt-3 border-t border-[var(--s-outline-variant)]">
            <h3 className="text-[11px] font-semibold text-[var(--s-on-surface-variant)]">
              My Brand Kits ({brandKits.length})
            </h3>
            <form
              className="flex items-center gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = kitName.trim() || `Brand Kit ${brandKits.length + 1}`;
                onSaveBrandKit(trimmed, colors);
                setKitName('');
              }}
            >
              <input
                type="text"
                value={kitName}
                onChange={(e) => setKitName(e.target.value)}
                placeholder="Kit name (e.g. Client Blue)"
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-[var(--s-surface-container)] border border-[var(--s-outline-variant)] focus:border-[var(--primary)] focus:outline-none text-[11px] text-[var(--s-on-surface)] placeholder:text-[var(--s-outline)]"
              />
              <button
                type="submit"
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[var(--primary)] hover:opacity-90 text-[11px] font-semibold text-[var(--s-on-accent)] cursor-pointer shrink-0"
              >
                <BookmarkPlus className="w-3 h-3" />
                <span>Save</span>
              </button>
            </form>
            {brandKits.length > 0 && (
              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                {brandKits.map((kit) => (
                  <div
                    key={kit.id}
                    onClick={() => handleCurated(kit)}
                    className="group relative text-left p-2 rounded-md bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] border border-[var(--s-outline-variant)] hover:border-[var(--s-outline)] transition-colors cursor-pointer flex flex-col gap-1.5"
                  >
                    <div className="flex h-2.5 w-full rounded-sm overflow-hidden">
                      {kit.colors.map((c, i) => (
                        <span key={i} className="flex-1" style={{ backgroundColor: c }} />
                      ))}
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-[var(--s-on-surface)] truncate">
                        {kit.name}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteBrandKit(kit.id);
                        }}
                        title="Delete brand kit"
                        className="p-0.5 text-[var(--s-outline)] hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
