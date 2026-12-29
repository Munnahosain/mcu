import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  RotateCcw,
  Scissors,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { BUILT_IN_PALETTES, DEFAULT_PARAMS } from '../engine/presets';
import {
  BorderStyle,
  EdgeMode,
  OutlineStyle,
  PaletteMode,
  StickerParams,
  TextureStyle,
} from '../engine/types';
import { SliderControl, ToggleSwitch } from './SliderControl';
import { SwatchManager } from './SwatchManager';

type InspectorTab = 'design' | 'effects';

interface RightInspectorProps {
  params: StickerParams;
  onChange: (patch: Partial<StickerParams>) => void;
  onResetAll: () => void;
  onQuickRemoveBg: () => void;
  bgCutoutActive: boolean;
  /** Shown when more than one image is open. */
  allImages?: { count: number; done: boolean; onClick: () => void };
  disabled: boolean;
}

const BORDER_PRESETS = [
  { label: 'Off', value: 0 },
  { label: 'S', value: 24 },
  { label: 'M', value: 52 },
  { label: 'L', value: 82 },
];

const COLOR_CHIPS = [4, 8, 12, 24, 32];

const SHADOW_PRESETS = [
  { label: 'Off', enabled: false, blur: 0, opacity: 0 },
  { label: 'Soft', enabled: true, blur: 40, opacity: 26 },
  { label: 'Hard', enabled: true, blur: 2, opacity: 90 },
];

const TEXTURE_SWATCHES: Array<{ id: TextureStyle; label: string; style: React.CSSProperties }> = [
  {
    id: 'paper-grain',
    label: 'Paper',
    style: {
      backgroundColor: '#e8e0cf',
      backgroundImage:
        'radial-gradient(rgba(40,32,20,0.18) 1px, transparent 1px), radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)',
      backgroundSize: '6px 6px',
      backgroundPosition: '0 0, 3px 3px',
    },
  },
  {
    id: 'vintage-print',
    label: 'Halftone',
    style: {
      backgroundColor: '#efe7d6',
      backgroundImage: 'radial-gradient(#26221e 1.6px, transparent 1.6px)',
      backgroundSize: '7px 7px',
    },
  },
  {
    id: 'colored-pencil',
    label: 'Pencil',
    style: {
      backgroundColor: '#ede4d5',
      backgroundImage:
        'repeating-linear-gradient(-38deg, rgba(255,93,46,0.5) 0 1.5px, transparent 1.5px 4px)',
    },
  },
  {
    id: 'crayon',
    label: 'Crayon',
    style: {
      backgroundColor: '#e7dac2',
      backgroundImage:
        'repeating-linear-gradient(25deg, rgba(46,72,62,0.55) 0 2px, transparent 2px 5px), radial-gradient(rgba(0,0,0,0.18) 1.2px, transparent 1.2px)',
      backgroundSize: 'auto, 5px 5px',
    },
  },
  {
    id: 'charcoal',
    label: 'Charcoal',
    style: {
      backgroundColor: '#2c2d31',
      backgroundImage:
        'radial-gradient(rgba(255,255,255,0.18) 1px, transparent 1.2px), linear-gradient(135deg, rgba(0,0,0,0.45), rgba(255,255,255,0.08))',
      backgroundSize: '5px 5px, 100% 100%',
    },
  },
  {
    id: 'bw-halftone',
    label: 'B&W News',
    style: {
      backgroundColor: '#e5e5e3',
      backgroundImage: 'radial-gradient(#111111 2px, transparent 2px)',
      backgroundSize: '8px 8px',
    },
  },
  {
    id: 'watercolor',
    label: 'Watercolor',
    style: {
      background:
        'radial-gradient(circle at 28% 32%, rgba(92,164,158,0.85), transparent 62%), radial-gradient(circle at 72% 68%, rgba(255,112,72,0.75), transparent 60%), #f0e9dd',
    },
  },
  {
    id: 'marker-scribble',
    label: 'Marker',
    style: {
      backgroundColor: '#f3ebd8',
      backgroundImage:
        'repeating-linear-gradient(-20deg, rgba(28,28,30,0.75) 0 2px, transparent 2px 7px)',
    },
  },
  {
    id: 'bw-cutout',
    label: 'B&W Cutout',
    style: {
      background: 'linear-gradient(128deg, #f3f3f1 50%, #141416 50%)',
    },
  },
  {
    id: 'combined',
    label: 'Mixed',
    style: {
      backgroundColor: '#dfd6c2',
      backgroundImage:
        'radial-gradient(rgba(28,25,22,0.35) 1.1px, transparent 1.2px), repeating-linear-gradient(45deg, rgba(255,93,46,0.22) 0 2px, transparent 2px 8px)',
      backgroundSize: '7px 7px, auto',
    },
  },
];

export const RightInspector: React.FC<RightInspectorProps> = ({
  params,
  onChange,
  onResetAll,
  onQuickRemoveBg,
  bgCutoutActive,
  allImages,
  disabled,
}) => {
  const [tab, setTab] = useState<InspectorTab>('design');
  const [showAdvancedInk, setShowAdvancedInk] = useState(false);

  const tabs: Array<{ id: InspectorTab; label: string; icon: React.ReactNode }> = [
    { id: 'design', label: 'Design', icon: <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.8} /> },
    { id: 'effects', label: 'Effects', icon: <Sparkles className="w-3.5 h-3.5" strokeWidth={1.8} /> },
  ];

  const paletteOptions: Array<{ id: PaletteMode; label: string; swatches: string[] }> = [
    { id: 'original', label: 'Original', swatches: ['#D45D44', '#E5B064', '#5D8C61', '#3E6580'] },
    { id: 'vintage-warm', label: 'Warm', swatches: BUILT_IN_PALETTES['vintage-warm'].slice(1, 6) },
    { id: 'botanical-green', label: 'Botanical', swatches: BUILT_IN_PALETTES['botanical-green'].slice(1, 6) },
    { id: 'retro-muted', label: 'Retro', swatches: BUILT_IN_PALETTES['retro-muted'].slice(1, 6) },
    { id: 'groovy-70s', label: '70s', swatches: BUILT_IN_PALETTES['groovy-70s'].slice(1, 6) },
    { id: 'pop-comic', label: 'Pop', swatches: BUILT_IN_PALETTES['pop-comic'].slice(1, 6) },
    { id: 'bw-print', label: 'B&W', swatches: BUILT_IN_PALETTES['bw-print'] },
    { id: 'custom', label: 'Custom', swatches: params.customPalette.slice(0, 5) },
  ];

  const activeShadowPreset = !params.shadowEnabled
    ? 'Off'
    : params.shadowBlur <= 6
      ? 'Hard'
      : 'Soft';

  const handleSelectPalette = (id: PaletteMode) => {
    if (id === 'original') {
      onChange({ paletteMode: 'original' });
      return;
    }
    // Auto-lift blend strength so selecting a palette ALWAYS produces a visible recolor immediately!
    const nextStrength = params.paletteStrength < 35 ? 78 : params.paletteStrength;
    onChange({ paletteMode: id, paletteStrength: nextStrength });
  };

  return (
    <aside className="floating-panel w-[280px] shrink-0 rounded-2xl flex flex-col min-h-0 overflow-hidden select-none">
      {/* 2-Tab Design | Effects Segmented Switcher — All options preserved */}
      <div className="p-2.5 pb-2 border-b border-pm-line/[0.06] shrink-0">
        <div className="input-well rounded-xl p-1 grid grid-cols-2 gap-1">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11.5px] font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-pm-elevated text-pm-text shadow-[0_2px_8px_rgba(0,0,0,0.45)] ring-1 ring-pm-line/[0.06]'
                    : 'text-pm-muted hover:text-pm-text hover:bg-pm-line/[0.03]'
                }`}
              >
                <span className={active ? 'text-pm-accent' : ''}>{t.icon}</span>
                <span className="whitespace-nowrap">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div
        className={`flex-1 overflow-y-auto studio-scroll p-3.5 space-y-4 ${
          disabled ? 'opacity-40 pointer-events-none' : ''
        }`}
      >
        {/* DESIGN: Cutout + Die-Cut Border + Outer Outline + Ink + Color Palette */}
        {tab === 'design' && (
          <>
            <button
              type="button"
              onClick={onQuickRemoveBg}
              className={`w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-[12px] font-semibold transition-all cursor-pointer ${
                bgCutoutActive
                  ? 'bg-pm-accent text-pm-accent-ink border-pm-accent shadow-[0_6px_18px_color-mix(in_srgb,_var(--pm-accent)_30%,_transparent)]'
                  : 'bg-pm-surface/75 text-pm-text border-pm-line/[0.08] hover:border-pm-accent/60 hover:bg-pm-elevated'
              }`}
            >
              <Scissors className="w-4 h-4" strokeWidth={1.8} />
              {bgCutoutActive ? 'Background Removed' : 'Remove Background'}
            </button>
            {allImages && (
              <button
                type="button"
                onClick={allImages.onClick}
                className="w-full !mt-2 py-2 px-3 rounded-xl border border-pm-line/[0.08] bg-pm-surface/75 text-[11.5px] font-semibold text-pm-text hover:border-pm-accent/60 hover:bg-pm-elevated transition-all cursor-pointer"
              >
                {allImages.done ? 'Restore' : 'Remove from'} all {allImages.count} images
              </button>
            )}

            <div className="space-y-2.5 pt-3 border-t border-pm-line/[0.06]">
              <ToggleSwitch
                label="Die-Cut Border"
                checked={params.borderEnabled}
                onChange={(v) => onChange({ borderEnabled: v })}
              />

              <div className="input-well grid grid-cols-4 gap-0.5 p-1 rounded-xl">
                {BORDER_PRESETS.map((bp) => {
                  const isActive =
                    bp.value === 0
                      ? !params.borderEnabled || params.borderThickness === 0
                      : params.borderEnabled && Math.abs(params.borderThickness - bp.value) <= 12;
                  return (
                    <button
                      key={bp.label}
                      type="button"
                      onClick={() =>
                        onChange({
                          borderEnabled: bp.value > 0,
                          borderThickness: bp.value,
                        })
                      }
                      className={`py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                        isActive
                          ? 'bg-pm-accent text-pm-accent-ink shadow-sm'
                          : 'text-pm-muted hover:text-pm-text'
                      }`}
                    >
                      {bp.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'smooth', label: 'Smooth' },
                    { id: 'torn-paper', label: 'Torn' },
                    { id: 'kraft-cut', label: 'Kraft' },
                  ] as Array<{ id: BorderStyle; label: string }>
                ).map((bs) => (
                  <button
                    key={bs.id}
                    type="button"
                    disabled={!params.borderEnabled}
                    onClick={() => onChange({ borderStyle: bs.id })}
                    className={`py-1.5 rounded-lg border text-[10.5px] font-medium cursor-pointer disabled:opacity-40 transition-colors ${
                      (params.borderStyle || 'smooth') === bs.id
                        ? 'bg-pm-elevated text-pm-accent-muted border-pm-accent/50'
                        : 'bg-pm-surface/45 text-pm-muted border-pm-line/[0.06] hover:text-pm-text'
                    }`}
                  >
                    {bs.label}
                  </button>
                ))}
              </div>

              <SliderControl
                label="Thickness"
                value={params.borderThickness}
                min={0}
                max={100}
                defaultValue={DEFAULT_PARAMS.borderThickness}
                disabled={!params.borderEnabled}
                onChange={(v) => onChange({ borderThickness: v })}
              />

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-pm-muted">Color</span>
                <div className="flex items-center gap-1.5">
                  {['#F5EFE0', '#FFFFFF', '#D6BF99', '#231F1B'].map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onChange({ borderColor: hex })}
                      aria-label={hex}
                      className={`w-5 h-5 rounded-full border cursor-pointer transition-transform ${
                        params.borderColor.toUpperCase() === hex
                          ? 'border-pm-accent scale-110 ring-1 ring-pm-accent/40'
                          : 'border-pm-line/[0.2]'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    className="studio-color w-6 h-6"
                    value={params.borderColor}
                    onChange={(e) => onChange({ borderColor: e.target.value })}
                    aria-label="Border color"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-3 border-t border-pm-line/[0.06]">
              <ToggleSwitch
                label="Outer Outline"
                checked={params.outlineEnabled}
                onChange={(v) => onChange({ outlineEnabled: v })}
              />
              <div className="input-well grid grid-cols-4 gap-0.5 p-1 rounded-xl">
                {(
                  [
                    { id: 'solid', label: 'Solid' },
                    { id: 'pen-path', label: 'Pen' },
                    { id: 'double', label: 'Double' },
                    { id: 'dashed', label: 'Dash' },
                  ] as Array<{ id: OutlineStyle; label: string }>
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    disabled={!params.outlineEnabled}
                    onClick={() => onChange({ outlineStyle: st.id })}
                    className={`py-1 rounded-lg text-[10px] font-medium cursor-pointer disabled:opacity-40 transition-all ${
                      (params.outlineStyle || 'solid') === st.id
                        ? 'bg-pm-elevated text-pm-accent-muted ring-1 ring-pm-accent/40'
                        : 'text-pm-muted hover:text-pm-text'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <SliderControl
                label="Outline Width"
                value={params.outlineThickness}
                min={0}
                max={100}
                defaultValue={DEFAULT_PARAMS.outlineThickness}
                disabled={!params.outlineEnabled}
                onChange={(v) => onChange({ outlineThickness: v })}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-pm-muted">Ink</span>
                <div className="flex items-center gap-1.5">
                  {['#161412', '#231F1B', '#3A322A', '#252C24'].map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onChange({ outlineColor: hex })}
                      className={`w-5 h-5 rounded-full border cursor-pointer transition-transform ${
                        params.outlineColor.toUpperCase() === hex
                          ? 'border-pm-accent scale-110 ring-1 ring-pm-accent/40'
                          : 'border-pm-line/[0.2]'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    className="studio-color w-6 h-6"
                    value={params.outlineColor}
                    onChange={(e) => onChange({ outlineColor: e.target.value })}
                    aria-label="Outline color"
                  />
                </div>
              </div>
            </div>
            {/* INK: Illustration strength, color simplification, and line art */}
            <div className="space-y-3 pt-3 border-t border-pm-line/[0.06]">
              <h3 className="text-[12px] font-semibold text-pm-text tracking-tight">
                Style &amp; Ink
              </h3>
              <SliderControl
                label="Style Strength"
                value={params.illustrationStrength}
                min={0}
                max={100}
                defaultValue={DEFAULT_PARAMS.illustrationStrength}
                onChange={(v) => onChange({ illustrationStrength: v })}
              />
            </div>

            <div className="space-y-2 pt-3 border-t border-pm-line/[0.06]">
              <span className="text-[11.5px] font-medium text-pm-text block">Color Count</span>
              <div className="input-well grid grid-cols-5 gap-0.5 p-1 rounded-xl">
                {COLOR_CHIPS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onChange({ colorReduction: c })}
                    className={`py-1 rounded-lg font-mono tabular-nums text-[10.5px] cursor-pointer transition-all ${
                      params.colorReduction === c
                        ? 'bg-pm-accent text-pm-accent-ink font-semibold'
                        : 'text-pm-muted hover:text-pm-text'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <SliderControl
                label="Colors"
                value={params.colorReduction}
                min={2}
                max={32}
                defaultValue={DEFAULT_PARAMS.colorReduction}
                onChange={(v) => onChange({ colorReduction: v })}
              />
            </div>

            <div className="space-y-2.5 pt-3 border-t border-pm-line/[0.06]">
              <span className="text-[11.5px] font-medium text-pm-text block">Line Mode</span>
              <div className="input-well grid grid-cols-3 gap-0.5 p-1 rounded-xl">
                {(
                  [
                    { id: 'canny', label: 'Clean' },
                    { id: 'adaptive', label: 'Sketch' },
                    { id: 'combined', label: 'Both' },
                  ] as Array<{ id: EdgeMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChange({ edgeMode: m.id })}
                    className={`py-1.5 rounded-lg text-[10.5px] font-medium cursor-pointer transition-all ${
                      params.edgeMode === m.id
                        ? 'bg-pm-elevated text-pm-accent-muted ring-1 ring-pm-accent/40'
                        : 'text-pm-muted hover:text-pm-text'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <SliderControl
                label="Line Strength"
                value={params.edgeIntensity}
                min={0}
                max={100}
                defaultValue={DEFAULT_PARAMS.edgeIntensity}
                onChange={(v) => onChange({ edgeIntensity: v })}
              />
              <SliderControl
                label="Roughness"
                value={params.edgeRoughness}
                min={0}
                max={100}
                defaultValue={DEFAULT_PARAMS.edgeRoughness}
                onChange={(v) => onChange({ edgeRoughness: v })}
              />
            </div>

            <div className="pt-2 border-t border-pm-line/[0.06]">
              <button
                type="button"
                onClick={() => setShowAdvancedInk((v) => !v)}
                className="w-full flex items-center gap-1 py-0.5 text-[11px] font-medium text-pm-muted hover:text-pm-text cursor-pointer"
              >
                {showAdvancedInk ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
                More Line Controls
              </button>
              {showAdvancedInk && (
                <div className="space-y-3 pt-2.5">
                  <SliderControl
                    label="Posterize"
                    value={params.posterizeLevels}
                    min={2}
                    max={16}
                    defaultValue={DEFAULT_PARAMS.posterizeLevels}
                    onChange={(v) => onChange({ posterizeLevels: v })}
                  />
                  <SliderControl
                    label="Threshold"
                    value={params.edgeThreshold}
                    min={0}
                    max={100}
                    defaultValue={DEFAULT_PARAMS.edgeThreshold}
                    onChange={(v) => onChange({ edgeThreshold: v })}
                  />
                </div>
              )}
            </div>
            {/* COLOR: Sticker Palette Recoloring (auto-applies visible blend strength!) */}
            <div className="space-y-2 pt-3 border-t border-pm-line/[0.06]">
              <div className="space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[12px] font-semibold text-pm-text tracking-tight">
                    Sticker Color Palette
                  </h3>
                  {params.paletteMode !== 'custom' && params.paletteMode !== 'original' && (
                    <button
                      type="button"
                      title="Clone this palette into the custom swatch manager"
                      onClick={() =>
                        onChange({
                          paletteMode: 'custom',
                          customPalette: [...BUILT_IN_PALETTES[params.paletteMode as Exclude<PaletteMode, 'original' | 'custom'>]],
                          paletteStrength: params.paletteStrength < 35 ? 78 : params.paletteStrength,
                        })
                      }
                      className="text-[10px] font-medium px-2 py-0.5 rounded-lg border border-pm-line/[0.08] bg-pm-surface/70 text-pm-muted hover:text-pm-accent hover:border-pm-accent/50 cursor-pointer transition-colors"
                    >
                      Customize
                    </button>
                  )}
                </div>
                <p className="text-[10.5px] text-pm-muted leading-snug">
                  Recolors the active sticker artwork only (not the background).
                </p>
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {paletteOptions.map((opt) => {
                  const active = params.paletteMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectPalette(opt.id)}
                      className={`p-2 rounded-xl border transition-all cursor-pointer space-y-1.5 ${
                        active
                          ? 'border-pm-accent bg-pm-accent/12 ring-1 ring-pm-accent/30'
                          : 'border-pm-line/[0.06] bg-pm-surface/40 hover:border-pm-line/[0.16]'
                      }`}
                    >
                      <div className="flex h-3.5 rounded-md overflow-hidden">
                        {opt.swatches.map((hex, i) => (
                          <span key={i} className="flex-1" style={{ backgroundColor: hex }} />
                        ))}
                      </div>
                      <span
                        className={`text-[10.5px] font-medium block text-center ${
                          active ? 'text-pm-accent-muted' : 'text-pm-text'
                        }`}
                      >
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {params.paletteMode === 'custom' && (
              <SwatchManager
                colors={params.customPalette}
                onChangeColors={(nextColors) =>
                  onChange({
                    paletteMode: 'custom',
                    customPalette: nextColors,
                    paletteStrength: params.paletteStrength < 35 ? 78 : params.paletteStrength,
                  })
                }
              />
            )}

            {params.paletteMode !== 'original' && (
              <SliderControl
                label="Palette Blend"
                value={params.paletteStrength}
                min={0}
                max={100}
                unit="%"
                defaultValue={78}
                onChange={(v) => onChange({ paletteStrength: v })}
              />
            )}

            <div className="space-y-3 pt-3 border-t border-pm-line/[0.06]">
              <SliderControl
                label="Saturation"
                value={params.colorSaturation}
                min={0}
                max={100}
                defaultValue={DEFAULT_PARAMS.colorSaturation}
                onChange={(v) => onChange({ colorSaturation: v })}
              />
              <SliderControl
                label="Contrast"
                value={params.contrast}
                min={0}
                max={100}
                defaultValue={DEFAULT_PARAMS.contrast}
                onChange={(v) => onChange({ contrast: v })}
              />
            </div>
          </>
        )}

        {/* EFFECTS: Surface Materials, Cross-Hatch & Drop Shadow */}
        {tab === 'effects' && (
          <>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[12px] font-semibold text-pm-text tracking-tight">
                  Surface Materials
                </h3>
                <button
                  type="button"
                  onClick={() => onChange({ seed: (params.seed + 137) % 9999 })}
                  title="Shuffle texture seed"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-pm-line/[0.08] bg-pm-surface/70 text-[10px] font-medium text-pm-muted hover:text-pm-accent cursor-pointer"
                >
                  <Shuffle className="w-3 h-3" strokeWidth={1.8} />
                  Shuffle
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {TEXTURE_SWATCHES.map((opt) => {
                  const active = params.textureStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChange({ textureStyle: opt.id })}
                      className={`group rounded-xl p-2 border transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                        active
                          ? 'border-pm-accent bg-pm-accent/12 ring-1 ring-pm-accent/30 shadow-[0_6px_16px_color-mix(in_srgb,_var(--pm-accent)_14%,_transparent)]'
                          : 'border-pm-line/[0.06] bg-pm-surface/45 hover:border-pm-line/[0.16] hover:bg-pm-surface/80'
                      }`}
                    >
                      <span
                        className="w-11 h-11 rounded-full border border-pm-line/[0.14] shadow-inner transition-transform group-hover:scale-105"
                        style={opt.style}
                      />
                      <span
                        className={`text-[10.5px] font-medium ${
                          active ? 'text-pm-accent-muted' : 'text-pm-text'
                        }`}
                      >
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <SliderControl
                label="Texture"
                value={params.textureIntensity}
                min={0}
                max={100}
                defaultValue={DEFAULT_PARAMS.textureIntensity}
                onChange={(v) => onChange({ textureIntensity: v })}
              />
              <SliderControl
                label="Paper Grain"
                value={params.paperGrain}
                min={0}
                max={100}
                defaultValue={DEFAULT_PARAMS.paperGrain}
                onChange={(v) => onChange({ paperGrain: v })}
              />
            </div>

            <div className="space-y-3 pt-3 border-t border-pm-line/[0.06]">
              <ToggleSwitch
                label="Cross-Hatch"
                checked={params.crossHatchIntensity > 0}
                onChange={(v) => onChange({ crossHatchIntensity: v ? 42 : 0 })}
              />
              <SliderControl
                label="Intensity"
                value={params.crossHatchIntensity}
                min={0}
                max={100}
                defaultValue={DEFAULT_PARAMS.crossHatchIntensity}
                onChange={(v) => onChange({ crossHatchIntensity: v })}
              />
              <div className="grid grid-cols-2 gap-2.5">
                <SliderControl
                  label="Density"
                  value={params.crossHatchDensity}
                  min={0}
                  max={100}
                  defaultValue={DEFAULT_PARAMS.crossHatchDensity}
                  disabled={params.crossHatchIntensity === 0}
                  onChange={(v) => onChange({ crossHatchDensity: v })}
                />
                <SliderControl
                  label="Angle"
                  value={params.crossHatchAngle}
                  min={-90}
                  max={90}
                  unit="°"
                  defaultValue={DEFAULT_PARAMS.crossHatchAngle}
                  disabled={params.crossHatchIntensity === 0}
                  onChange={(v) => onChange({ crossHatchAngle: v })}
                />
              </div>
            </div>

            <div className="space-y-3 pt-3 border-t border-pm-line/[0.06]">
              <ToggleSwitch
                label="Drop Shadow"
                checked={params.shadowEnabled}
                onChange={(v) => onChange({ shadowEnabled: v })}
              />
              <div className="input-well grid grid-cols-3 gap-0.5 p-1 rounded-xl">
                {SHADOW_PRESETS.map((sp) => (
                  <button
                    key={sp.label}
                    type="button"
                    onClick={() =>
                      onChange({
                        shadowEnabled: sp.enabled,
                        shadowBlur: sp.blur,
                        shadowOpacity: sp.opacity,
                      })
                    }
                    className={`py-1 rounded-lg text-[10.5px] font-medium cursor-pointer transition-all ${
                      activeShadowPreset === sp.label
                        ? 'bg-pm-accent text-pm-accent-ink shadow-sm'
                        : 'text-pm-muted hover:text-pm-text'
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
              <SliderControl
                label="Blur"
                value={params.shadowBlur}
                min={0}
                max={100}
                defaultValue={DEFAULT_PARAMS.shadowBlur}
                disabled={!params.shadowEnabled}
                onChange={(v) => onChange({ shadowBlur: v })}
              />
              <SliderControl
                label="Opacity"
                value={params.shadowOpacity}
                min={0}
                max={100}
                unit="%"
                defaultValue={DEFAULT_PARAMS.shadowOpacity}
                disabled={!params.shadowEnabled}
                onChange={(v) => onChange({ shadowOpacity: v })}
              />
              <div className="grid grid-cols-2 gap-2.5">
                <SliderControl
                  label="Offset X"
                  value={params.shadowOffsetX}
                  min={-40}
                  max={40}
                  defaultValue={DEFAULT_PARAMS.shadowOffsetX}
                  disabled={!params.shadowEnabled}
                  onChange={(v) => onChange({ shadowOffsetX: v })}
                />
                <SliderControl
                  label="Offset Y"
                  value={params.shadowOffsetY}
                  min={-40}
                  max={40}
                  defaultValue={DEFAULT_PARAMS.shadowOffsetY}
                  disabled={!params.shadowEnabled}
                  onChange={(v) => onChange({ shadowOffsetY: v })}
                />
              </div>
            </div>
          </>
        )}
      </div>

      {/* Minimal Footer */}
      <div className="h-11 shrink-0 px-3.5 border-t border-pm-line/[0.06] flex items-center justify-end">
        <button
          type="button"
          disabled={disabled}
          onClick={onResetAll}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium text-pm-muted hover:text-pm-accent hover:bg-pm-line/[0.04] disabled:opacity-35 cursor-pointer transition-colors"
        >
          <RotateCcw className="w-3 h-3" strokeWidth={1.8} />
          Reset All
        </button>
      </div>
    </aside>
  );
};
