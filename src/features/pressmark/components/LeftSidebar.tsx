import React, { useRef, useState } from 'react';
import {
  BookmarkPlus,
  ChevronDown,
  ChevronRight,
  Copy,
  Droplets,
  Eraser,
  Eye,
  EyeOff,
  FolderUp,
  GripVertical,
  ImagePlus,
  Layers,
  Paintbrush,
  Pipette,
  RotateCcw,
  Scan,
  Scissors,
  Shuffle,
  SprayCan,
  Trash2,
  Type,
  Wand2,
  X,
} from 'lucide-react';
import {
  EDITORIAL_SWATCH_PAIRS,
  generateUniqueBackgroundSettings,
} from '../engine/sheetDecor';
import { buildShapeSvgPath, freshSeed } from '../engine/shapes';
import {
  BrushTool,
  LeftTab,
  MaskSettings,
  PatternOverlay,
  Preset,
  SheetSettings,
  SheetShape,
  SplitStyle,
  StickerItem,
  TextLayer,
} from '../engine/types';
import { SliderControl, ToggleSwitch } from './SliderControl';

interface LeftSidebarProps {
  activeTab: LeftTab;
  onTabChange: (tab: LeftTab) => void;
  items: StickerItem[];
  shapes: SheetShape[];
  textLayers: TextLayer[];
  layerOrder: string[];
  thumbnails: Record<string, string>;
  presetPreviews: Record<string, string>;
  activeItem: StickerItem | null;
  activeShapeId: string | null;
  activeTextId: string | null;
  onSelectItem: (id: string) => void;
  onSelectShape: (id: string) => void;
  onSelectText: (id: string) => void;
  onToggleLayerVisible: (id: string) => void;
  onReorderLayers: (dragId: string, targetId: string) => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onFilesSelected: (files: FileList | File[]) => void;
  onBgImageSelected: (file: File) => void;
  onClearBgImage: () => void;
  onApplyPresetToAll: (preset: Preset) => void;

  sheetSettings: SheetSettings;
  onSheetSettingsChange: (patch: Partial<SheetSettings>) => void;

  presets: Preset[];
  activePresetId: string | null;
  onSelectPreset: (preset: Preset) => void;
  onSaveCustomPreset: (name: string) => void;
  onDeleteCustomPreset: (id: string) => void;

  maskSettings: MaskSettings;
  onMaskSettingsChange: (patch: Partial<MaskSettings>, commit?: boolean) => void;
  brushTool: BrushTool;
  onBrushToolChange: (tool: BrushTool) => void;
  brushSize: number;
  onBrushSizeChange: (size: number) => void;
  brushHardness: number;
  onBrushHardnessChange: (hardness: number) => void;
  showMaskOnly: boolean;
  onToggleShowMaskOnly: () => void;
  onResetMask: () => void;
  onClearSamples: () => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activeTab,
  onTabChange,
  items,
  shapes,
  textLayers,
  layerOrder,
  thumbnails,
  presetPreviews,
  activeItem,
  activeShapeId,
  activeTextId,
  onSelectItem,
  onSelectShape,
  onSelectText,
  onToggleLayerVisible,
  onReorderLayers,
  onDuplicateLayer,
  onDeleteLayer,
  onFilesSelected,
  onBgImageSelected,
  onClearBgImage,
  onApplyPresetToAll,
  sheetSettings,
  onSheetSettingsChange,
  presets,
  activePresetId,
  onSelectPreset,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  maskSettings,
  onMaskSettingsChange,
  brushTool,
  onBrushToolChange,
  brushSize,
  onBrushSizeChange,
  brushHardness,
  onBrushHardnessChange,
  showMaskOnly,
  onToggleShowMaskOnly,
  onResetMask,
  onClearSamples,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bgFileInputRef = useRef<HTMLInputElement>(null);
  const [newPresetName, setNewPresetName] = useState('');
  const [isSavingPreset, setIsSavingPreset] = useState(false);
  const [dragLayerId, setDragLayerId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [showBgExtras, setShowBgExtras] = useState(false);

  const builtInPresets = presets.filter((p) => p.builtIn);
  const customPresets = presets.filter((p) => !p.builtIn);

  const navItems: Array<{ id: LeftTab; label: string; icon: React.ReactNode }> = [
    { id: 'presets', label: 'Presets', icon: <Scan className="w-3.5 h-3.5" strokeWidth={1.8} /> },
    { id: 'mask', label: 'Cutout', icon: <Scissors className="w-3.5 h-3.5" strokeWidth={1.8} /> },
    { id: 'layers', label: 'Layers', icon: <Layers className="w-3.5 h-3.5" strokeWidth={1.8} /> },
    { id: 'upload', label: 'Files', icon: <FolderUp className="w-3.5 h-3.5" strokeWidth={1.8} /> },
  ];

  const handleSavePresetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPresetName.trim();
    if (!trimmed) return;
    onSaveCustomPreset(trimmed);
    setNewPresetName('');
    setIsSavingPreset(false);
  };

  const activePresetObj = presets.find((p) => p.id === activePresetId) || null;

  const itemMap = new Map(items.map((it) => [it.id, it]));
  const shapeMap = new Map(shapes.map((sh) => [sh.id, sh]));
  const textMap = new Map(textLayers.map((tx) => [tx.id, tx]));
  const effectiveOrder =
    layerOrder.length > 0
      ? layerOrder.filter((id) => itemMap.has(id) || shapeMap.has(id) || textMap.has(id))
      : [
          ...shapes.map((s) => s.id),
          ...items.map((i) => i.id),
          ...textLayers.map((t) => t.id),
        ];
  const layersTopDown = [...effectiveOrder].reverse();

  return (
    <aside className="floating-panel w-[272px] shrink-0 rounded-2xl flex flex-col min-h-0 overflow-hidden select-none">
      {/* Recessed Rounded Segmented Switcher */}
      <div className="p-2.5 pb-2 border-b border-pm-line/[0.06] shrink-0">
        <div className="input-well rounded-xl p-1 grid grid-cols-4 gap-0.5">
          {navItems.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-lg text-[10px] font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-pm-elevated text-pm-text shadow-[0_2px_8px_rgba(0,0,0,0.45)] ring-1 ring-pm-line/[0.06]'
                    : 'text-pm-muted hover:text-pm-text hover:bg-pm-line/[0.03]'
                }`}
              >
                <span className={active ? 'text-pm-accent' : ''}>{tab.icon}</span>
                <span className="whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto studio-scroll p-3 space-y-4">
        {/* PRESETS — Tactile 2-Column Rounded Tile Grid */}
        {activeTab === 'presets' && (
          <>
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-[12px] font-semibold text-pm-text tracking-tight">Presets</h2>
              <button
                type="button"
                disabled={!activeItem}
                onClick={() => setIsSavingPreset((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-pm-line/[0.07] bg-pm-surface/80 text-[11px] font-medium text-pm-muted hover:text-pm-text hover:bg-pm-elevated disabled:opacity-35 cursor-pointer transition-colors"
              >
                <BookmarkPlus className="w-3.5 h-3.5 text-pm-accent-muted" strokeWidth={1.7} />
                Save
              </button>
            </div>

            {isSavingPreset && (
              <form
                onSubmit={handleSavePresetSubmit}
                className="p-2.5 rounded-xl bg-pm-surface/70 border border-pm-line/[0.08] space-y-2"
              >
                <input
                  type="text"
                  placeholder="Preset name…"
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  autoFocus
                  className="input-well w-full px-2.5 py-1.5 text-[11.5px] rounded-lg text-pm-text placeholder:text-pm-dim"
                />
                <div className="flex gap-1.5">
                  <button
                    type="submit"
                    className="flex-1 py-1.5 text-[11px] font-semibold rounded-lg bg-pm-accent text-pm-accent-ink hover:bg-pm-accent-hover cursor-pointer transition-colors"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSavingPreset(false);
                      setNewPresetName('');
                    }}
                    className="px-2.5 py-1.5 text-[11px] rounded-lg border border-pm-line/[0.08] text-pm-muted hover:text-pm-text cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-2 gap-2">
              {builtInPresets.map((preset) => {
                const isActive = activePresetId === preset.id;
                const previewSrc =
                  preset.id === 'none' && activeItem
                    ? activeItem.sourceUrl
                    : presetPreviews[preset.id];
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectPreset(preset)}
                    className={`group rounded-xl overflow-hidden border text-left transition-all cursor-pointer ${
                      isActive
                        ? 'border-pm-accent ring-1 ring-pm-accent/35 bg-pm-accent/10 shadow-[0_6px_18px_color-mix(in_srgb,_var(--pm-accent)_16%,_transparent)]'
                        : 'border-pm-line/[0.06] hover:border-pm-line/[0.16] bg-pm-surface/40'
                    }`}
                  >
                    <div className="aspect-square canvas-checkerboard p-2 flex items-center justify-center overflow-hidden">
                      {previewSrc ? (
                        <img
                          src={previewSrc}
                          alt={preset.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain transition-transform duration-150 group-hover:scale-105"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-pm-line/[0.06] animate-pulse" />
                      )}
                    </div>
                    <div className="px-2 py-1.5 border-t border-pm-line/[0.05] bg-pm-panel/60">
                      <div
                        className={`text-[10.5px] font-medium truncate text-center ${
                          isActive ? 'text-pm-accent-muted' : 'text-pm-text'
                        }`}
                      >
                        {preset.name}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {items.length > 1 && activePresetObj && (
              <button
                type="button"
                onClick={() => onApplyPresetToAll(activePresetObj)}
                className="w-full py-2 px-3 rounded-xl border border-pm-accent/30 bg-pm-accent/12 text-[11.5px] font-semibold text-pm-accent-muted hover:bg-pm-accent hover:text-pm-accent-ink transition-colors cursor-pointer"
              >
                Apply to All ({items.length})
              </button>
            )}

            {customPresets.length > 0 && (
              <div className="pt-3 border-t border-pm-line/[0.06] space-y-2">
                <h3 className="text-[11px] font-medium text-pm-muted px-0.5">Saved</h3>
                <div className="grid grid-cols-2 gap-2">
                  {customPresets.map((preset) => {
                    const isActive = activePresetId === preset.id;
                    const previewSrc = presetPreviews[preset.id];
                    return (
                      <div
                        key={preset.id}
                        onClick={() => onSelectPreset(preset)}
                        className={`group relative rounded-xl overflow-hidden border cursor-pointer transition-all ${
                          isActive
                            ? 'border-pm-accent ring-1 ring-pm-accent/35 bg-pm-accent/10'
                            : 'border-pm-line/[0.06] hover:border-pm-line/[0.16] bg-pm-surface/40'
                        }`}
                      >
                        <div className="aspect-square canvas-checkerboard p-2 flex items-center justify-center overflow-hidden">
                          {previewSrc ? (
                            <img
                              src={previewSrc}
                              alt={preset.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <Layers className="w-5 h-5 text-pm-dim" strokeWidth={1.5} />
                          )}
                        </div>
                        <button
                          type="button"
                          title="Delete"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteCustomPreset(preset.id);
                          }}
                          className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-pm-well/85 text-pm-muted hover:text-pm-text opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" strokeWidth={1.7} />
                        </button>
                        <div className="px-2 py-1.5 border-t border-pm-line/[0.05] bg-pm-panel/60">
                          <div className="text-[10.5px] font-medium text-pm-text truncate text-center">
                            {preset.name}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {/* LAYERS — Clean Bordered Cards Stack + Customizable Background */}
        {activeTab === 'layers' && (
          <>
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-[12px] font-semibold text-pm-text tracking-tight">Layers</h2>
              <span className="input-well px-2 py-0.5 rounded-md text-[10.5px] font-mono tabular-nums text-pm-muted">
                {layersTopDown.length}
              </span>
            </div>

            {layersTopDown.length === 0 ? (
              <div className="py-7 px-3 rounded-xl border border-dashed border-pm-line/[0.1] bg-pm-surface/20 text-center text-[11.5px] text-pm-dim">
                No layers yet
              </div>
            ) : (
              <div className="space-y-1.5">
                {layersTopDown.map((id) => {
                  const item = itemMap.get(id);
                  const shape = shapeMap.get(id);
                  const textLayer = textMap.get(id);
                  if (!item && !shape && !textLayer) return null;
                  const isActive = item
                    ? activeItem?.id === item.id && !activeShapeId && !activeTextId
                    : shape
                      ? activeShapeId === shape.id
                      : activeTextId === textLayer?.id;
                  const isVisible = item
                    ? item.visible !== false
                    : shape
                      ? Boolean(shape.visible)
                      : Boolean(textLayer?.visible);
                  const label = item
                    ? item.name
                    : shape
                      ? shape.name
                      : textLayer?.text.replace(/\n/g, ' ') || 'Text';
                  const isDropOver = dropTargetId === id && dragLayerId !== id;

                  return (
                    <div
                      key={id}
                      draggable
                      onDragStart={(e) => {
                        setDragLayerId(id);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', id);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragLayerId && dragLayerId !== id) {
                          setDropTargetId(id);
                        }
                      }}
                      onDragLeave={() => {
                        if (dropTargetId === id) setDropTargetId(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const fromId = dragLayerId || e.dataTransfer.getData('text/plain');
                        if (fromId && fromId !== id) {
                          onReorderLayers(fromId, id);
                        }
                        setDragLayerId(null);
                        setDropTargetId(null);
                      }}
                      onDragEnd={() => {
                        setDragLayerId(null);
                        setDropTargetId(null);
                      }}
                      onClick={() => {
                        if (item) onSelectItem(item.id);
                        else if (shape) onSelectShape(shape.id);
                        else if (textLayer) onSelectText(textLayer.id);
                      }}
                      className={`group flex items-center gap-1.5 px-2 py-1.5 rounded-xl border transition-all cursor-grab active:cursor-grabbing ${
                        isDropOver
                          ? 'border-pm-accent bg-pm-accent/15 ring-1 ring-pm-accent/40'
                          : isActive
                            ? 'bg-pm-accent/12 border-pm-accent/75 ring-1 ring-pm-accent/25'
                            : 'bg-pm-surface/45 border-pm-line/[0.06] hover:bg-pm-surface/80 hover:border-pm-line/[0.12]'
                      } ${!isVisible ? 'opacity-50' : ''} ${dragLayerId === id ? 'opacity-40' : ''}`}
                    >
                      <GripVertical
                        className="w-3.5 h-3.5 text-pm-dim shrink-0"
                        strokeWidth={1.7}
                      />

                      <div className="w-7 h-7 rounded-lg canvas-checkerboard border border-pm-line/[0.08] shrink-0 overflow-hidden flex items-center justify-center">
                        {item ? (
                          <img
                            src={thumbnails[item.id] || item.sourceUrl}
                            alt={item.name}
                            draggable={false}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain pointer-events-none"
                          />
                        ) : textLayer ? (
                          <Type className="w-3.5 h-3.5 text-pm-accent" strokeWidth={2} />
                        ) : shape && shape.kind === 'spray' ? (
                          <SprayCan className="w-3.5 h-3.5 text-pm-accent" strokeWidth={1.8} />
                        ) : shape ? (
                          <svg viewBox="0 0 100 100" className="w-5 h-5">
                            <path
                              d={buildShapeSvgPath(shape, 100, 100)}
                              fill={
                                shape.kind === 'brush' && (shape.brushStyle || 'smooth') === 'smooth'
                                  ? 'none'
                                  : shape.kind === 'brush' ||
                                      shape.kind === 'dry-brush' ||
                                      shape.kind === 'paint-arc'
                                    ? shape.fill || '#FFFFFF'
                                    : shape.fillEnabled && shape.kind !== 'line'
                                      ? shape.fill
                                      : 'none'
                              }
                              stroke={
                                shape.kind === 'brush' && (shape.brushStyle || 'smooth') === 'smooth'
                                  ? shape.stroke || shape.fill || '#FFFFFF'
                                  : shape.strokeEnabled
                                    ? shape.stroke
                                    : 'none'
                              }
                              strokeWidth={
                                shape.kind === 'brush' && (shape.brushStyle || 'smooth') === 'smooth'
                                  ? 10
                                  : Math.max(4, Math.min(14, shape.strokeWidth))
                              }
                              strokeLinejoin="round"
                              strokeLinecap="round"
                            />
                          </svg>
                        ) : null}
                      </div>

                      <div
                        className={`min-w-0 flex-1 text-[11px] font-medium truncate ${
                          isActive ? 'text-pm-text' : 'text-pm-text/90'
                        }`}
                      >
                        {label}
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          title={isVisible ? 'Hide' : 'Show'}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleLayerVisible(id);
                          }}
                          className="p-1 rounded-md text-pm-muted hover:text-pm-accent hover:bg-pm-line/[0.05] cursor-pointer"
                        >
                          {isVisible ? (
                            <Eye className="w-3.5 h-3.5" strokeWidth={1.7} />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" strokeWidth={1.7} />
                          )}
                        </button>
                        <button
                          type="button"
                          title="Duplicate"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicateLayer(id);
                          }}
                          className="p-1 rounded-md text-pm-muted hover:text-pm-text hover:bg-pm-line/[0.05] opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Copy className="w-3 h-3" strokeWidth={1.7} />
                        </button>
                        <button
                          type="button"
                          title="Delete"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteLayer(id);
                          }}
                          className="p-1 rounded-md text-pm-dim hover:text-pm-text hover:bg-pm-line/[0.05] opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" strokeWidth={1.7} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Consolidated, Clean Background Controls (Single Source of Truth) */}
            <div className="pt-3 border-t border-pm-line/[0.06] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[12px] font-semibold text-pm-text tracking-tight">
                  Background
                </h3>
                <button
                  type="button"
                  title="Generate fresh unique split background & palette"
                  onClick={() =>
                    onSheetSettingsChange(generateUniqueBackgroundSettings(sheetSettings, false))
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-pm-line/[0.08] bg-pm-surface/70 text-[10px] font-medium text-pm-muted hover:text-pm-accent cursor-pointer transition-colors"
                >
                  <Shuffle className="w-3 h-3" strokeWidth={1.8} />
                  Random
                </button>
              </div>

              <div className="input-well grid grid-cols-4 gap-0.5 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() =>
                    onSheetSettingsChange({
                      background: 'color',
                      patternOverlay: 'none',
                      speckleEnabled: false,
                      paperTexture: false,
                    })
                  }
                  className={`py-1 text-[10px] font-medium rounded-lg cursor-pointer transition-all ${
                    sheetSettings.background === 'color' &&
                    sheetSettings.patternOverlay === 'none' &&
                    !sheetSettings.speckleEnabled &&
                    !sheetSettings.paperTexture
                      ? 'bg-pm-accent text-pm-accent-ink shadow-sm'
                      : sheetSettings.background === 'color'
                        ? 'bg-pm-elevated text-pm-text shadow-sm ring-1 ring-pm-line/[0.08]'
                        : 'text-pm-muted hover:text-pm-text'
                  }`}
                >
                  Clean
                </button>
                <button
                  type="button"
                  onClick={() => onSheetSettingsChange({ background: 'split' })}
                  className={`py-1 text-[10px] font-medium rounded-lg cursor-pointer transition-all ${
                    sheetSettings.background === 'split'
                      ? 'bg-pm-elevated text-pm-text shadow-sm ring-1 ring-pm-line/[0.08]'
                      : 'text-pm-muted hover:text-pm-text'
                  }`}
                >
                  Split
                </button>
                <button
                  type="button"
                  onClick={() => onSheetSettingsChange({ background: 'image' })}
                  className={`py-1 text-[10px] font-medium rounded-lg cursor-pointer transition-all ${
                    sheetSettings.background === 'image'
                      ? 'bg-pm-elevated text-pm-text shadow-sm ring-1 ring-pm-line/[0.08]'
                      : 'text-pm-muted hover:text-pm-text'
                  }`}
                >
                  Image
                </button>
                <button
                  type="button"
                  onClick={() => onSheetSettingsChange({ background: 'transparent' })}
                  className={`py-1 text-[10px] font-medium rounded-lg cursor-pointer transition-all ${
                    sheetSettings.background === 'transparent'
                      ? 'bg-pm-elevated text-pm-text shadow-sm ring-1 ring-pm-line/[0.08]'
                      : 'text-pm-muted hover:text-pm-text'
                  }`}
                >
                  None
                </button>
              </div>

              {/* CLEAN: Single color picker bar */}
              {sheetSettings.background === 'color' && (
                <div className="input-well flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl">
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="color"
                      className="studio-color w-7 h-7 shrink-0"
                      value={sheetSettings.bgColor}
                      onChange={(e) =>
                        onSheetSettingsChange({ background: 'color', bgColor: e.target.value })
                      }
                      aria-label="Background color"
                    />
                    <span className="font-mono text-[11px] uppercase text-pm-text">
                      {sheetSettings.bgColor}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSheetSettingsChange({
                        background: 'color',
                        patternOverlay: 'none',
                        speckleEnabled: false,
                        paperTexture: false,
                      })
                    }
                    className="text-[10px] font-medium text-pm-muted hover:text-pm-accent cursor-pointer whitespace-nowrap"
                  >
                    Flat Reset
                  </button>
                </div>
              )}

              {/* SPLIT: 2-3 color geometry controls */}
              {sheetSettings.background === 'split' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'diagonal', label: 'Diag' },
                        { id: 'torn', label: 'Torn' },
                        { id: 'wave', label: 'Wave' },
                        { id: 'corner', label: 'Corner' },
                        { id: 'stripes', label: 'Stripes' },
                        { id: 'tri-block', label: '3-Block' },
                      ] as Array<{ id: SplitStyle; label: string }>
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() =>
                          onSheetSettingsChange({ splitStyle: st.id, splitSeed: freshSeed() })
                        }
                        className={`py-1.5 rounded-lg border text-[10px] font-medium cursor-pointer transition-colors ${
                          (sheetSettings.splitStyle || 'diagonal') === st.id
                            ? 'bg-pm-accent text-pm-accent-ink border-pm-accent'
                            : 'bg-pm-surface/55 text-pm-muted border-pm-line/[0.06] hover:text-pm-text hover:bg-pm-surface'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <label className="input-well flex items-center justify-between px-2 py-1 rounded-lg text-[10px] font-medium text-pm-muted">
                      <span>A</span>
                      <input
                        type="color"
                        className="studio-color w-5 h-5"
                        value={sheetSettings.bgColor}
                        onChange={(e) => onSheetSettingsChange({ bgColor: e.target.value })}
                      />
                    </label>
                    <label className="input-well flex items-center justify-between px-2 py-1 rounded-lg text-[10px] font-medium text-pm-muted">
                      <span>B</span>
                      <input
                        type="color"
                        className="studio-color w-5 h-5"
                        value={sheetSettings.bgColorSecondary}
                        onChange={(e) =>
                          onSheetSettingsChange({ bgColorSecondary: e.target.value })
                        }
                      />
                    </label>
                    <label className="input-well flex items-center justify-between px-2 py-1 rounded-lg text-[10px] font-medium text-pm-muted">
                      <span>C</span>
                      <input
                        type="color"
                        className="studio-color w-5 h-5"
                        value={sheetSettings.bgColorTertiary || '#F2E8D5'}
                        onChange={(e) =>
                          onSheetSettingsChange({ bgColorTertiary: e.target.value })
                        }
                      />
                    </label>
                  </div>

                  <SliderControl
                    label="Angle"
                    value={sheetSettings.splitAngle}
                    min={-80}
                    max={80}
                    unit="°"
                    defaultValue={-20}
                    onChange={(v) => onSheetSettingsChange({ splitAngle: v })}
                  />
                  <div className="flex items-end gap-1.5">
                    <div className="flex-1">
                      <SliderControl
                        label="Split"
                        value={sheetSettings.splitPosition}
                        min={15}
                        max={85}
                        unit="%"
                        defaultValue={60}
                        onChange={(v) => onSheetSettingsChange({ splitPosition: v })}
                      />
                    </div>
                    <button
                      type="button"
                      title="Shuffle split geometry seed"
                      onClick={() => onSheetSettingsChange({ splitSeed: freshSeed() })}
                      className="p-2 mb-0.5 rounded-lg border border-pm-line/[0.08] bg-pm-surface text-pm-muted hover:text-pm-accent cursor-pointer"
                    >
                      <Shuffle className="w-3 h-3" strokeWidth={1.8} />
                    </button>
                  </div>
                </div>
              )}

              {/* IMAGE */}
              {sheetSettings.background === 'image' && (
                <div className="space-y-2.5">
                  <input
                    ref={bgFileInputRef}
                    type="file"
                    accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        onBgImageSelected(f);
                        e.target.value = '';
                      }
                    }}
                  />
                  {sheetSettings.bgImageUrl ? (
                    <div className="relative rounded-xl border border-pm-line/[0.08] overflow-hidden aspect-video bg-pm-well">
                      <img
                        src={sheetSettings.bgImageUrl}
                        alt="Background"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        title="Remove background"
                        onClick={onClearBgImage}
                        className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-pm-well/85 text-pm-text hover:text-pm-accent cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" strokeWidth={1.8} />
                      </button>
                    </div>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => bgFileInputRef.current?.click()}
                    className="w-full py-2.5 px-3 rounded-xl border border-dashed border-pm-line/[0.15] bg-pm-surface/40 hover:border-pm-accent/70 flex items-center justify-center gap-1.5 text-[11.5px] font-medium text-pm-text cursor-pointer transition-colors"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-pm-accent-muted" strokeWidth={1.7} />
                    {sheetSettings.bgImageUrl ? 'Replace Image' : 'Choose Background'}
                  </button>
                  <div className="input-well grid grid-cols-2 gap-1 p-1 rounded-xl">
                    {(['cover', 'contain'] as const).map((fit) => (
                      <button
                        key={fit}
                        type="button"
                        onClick={() => onSheetSettingsChange({ bgImageFit: fit })}
                        className={`py-1 rounded-lg text-[11px] font-medium capitalize cursor-pointer transition-colors ${
                          sheetSettings.bgImageFit === fit
                            ? 'bg-pm-elevated text-pm-text shadow-sm'
                            : 'text-pm-muted hover:text-pm-text'
                        }`}
                      >
                        {fit}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Optional Collapsible Pattern, Speckles & Texture (keeps panel clean!) */}
              {sheetSettings.background !== 'transparent' && (
                <div className="pt-2 border-t border-pm-line/[0.06] space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setShowBgExtras((v) => !v)}
                    className="w-full flex items-center justify-between text-[11px] font-medium text-pm-muted hover:text-pm-text cursor-pointer py-0.5"
                  >
                    <span className="flex items-center gap-1">
                      {showBgExtras ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                      Pattern & Texture
                    </span>
                    <span className="text-[10px] text-pm-dim">
                      {sheetSettings.patternOverlay === 'none' &&
                      !sheetSettings.speckleEnabled &&
                      !sheetSettings.paperTexture
                        ? 'Off'
                        : 'On'}
                    </span>
                  </button>

                  {showBgExtras && (
                    <div className="space-y-3 pt-1">
                      <div className="grid grid-cols-4 gap-1.5">
                        {EDITORIAL_SWATCH_PAIRS.map((pair) => (
                          <button
                            key={pair.id}
                            type="button"
                            title={pair.label}
                            onClick={() =>
                              onSheetSettingsChange({
                                background: pair.mode,
                                splitStyle: pair.splitStyle,
                                bgColor: pair.primary,
                                bgColorSecondary: pair.secondary,
                                bgColorTertiary: pair.tertiary,
                                patternColor: pair.patternColor,
                                splitAngle: pair.splitAngle,
                                splitPosition: pair.splitPosition,
                              })
                            }
                            className={`h-6 rounded-lg border cursor-pointer transition-all ${
                              sheetSettings.background === pair.mode &&
                              sheetSettings.bgColor.toUpperCase() === pair.primary.toUpperCase()
                                ? 'border-pm-accent ring-1 ring-pm-accent/40'
                                : 'border-pm-line/[0.12] hover:border-pm-line/[0.3]'
                            }`}
                            style={{
                              background:
                                pair.mode === 'split'
                                  ? `linear-gradient(115deg, ${pair.primary} 54%, ${pair.secondary} 54%)`
                                  : pair.primary,
                            }}
                          />
                        ))}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-pm-muted">Pattern</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            title="Shuffle pattern seed"
                            onClick={() => onSheetSettingsChange({ patternSeed: freshSeed() })}
                            className="p-1.5 rounded-lg border border-pm-line/[0.08] bg-pm-surface text-pm-muted hover:text-pm-accent cursor-pointer"
                          >
                            <Shuffle className="w-3 h-3" strokeWidth={1.8} />
                          </button>
                          <input
                            type="color"
                            title="Pattern color"
                            className="studio-color w-6 h-6"
                            value={sheetSettings.patternColor}
                            onChange={(e) => onSheetSettingsChange({ patternColor: e.target.value })}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {(
                          [
                            { id: 'none', label: 'Off' },
                            { id: 'polka', label: 'Polka' },
                            { id: 'grid-dots', label: 'Dots' },
                            { id: 'grid-lines', label: 'Grid' },
                            { id: 'stripes', label: 'Lines' },
                            { id: 'crosshatch', label: 'Hatch' },
                            { id: 'confetti', label: 'Scatter' },
                          ] as Array<{ id: PatternOverlay; label: string }>
                        ).map((pt) => (
                          <button
                            key={pt.id}
                            type="button"
                            onClick={() =>
                              onSheetSettingsChange({ patternOverlay: pt.id, patternSeed: freshSeed() })
                            }
                            className={`py-1 rounded-lg border text-[9.5px] font-medium cursor-pointer transition-colors ${
                              sheetSettings.patternOverlay === pt.id
                                ? 'bg-pm-accent text-pm-accent-ink border-pm-accent'
                                : 'bg-pm-surface/55 text-pm-muted border-pm-line/[0.06] hover:text-pm-text'
                            }`}
                          >
                            {pt.label}
                          </button>
                        ))}
                      </div>
                      {sheetSettings.patternOverlay !== 'none' && (
                        <div className="grid grid-cols-2 gap-2.5">
                          <SliderControl
                            label="Scale"
                            value={sheetSettings.patternScale}
                            min={18}
                            max={84}
                            defaultValue={36}
                            onChange={(v) => onSheetSettingsChange({ patternScale: v })}
                          />
                          <SliderControl
                            label="Opacity"
                            value={sheetSettings.patternOpacity}
                            min={5}
                            max={75}
                            unit="%"
                            defaultValue={26}
                            onChange={(v) => onSheetSettingsChange({ patternOpacity: v })}
                          />
                          <SliderControl
                            label="Rotate"
                            value={sheetSettings.patternRotation ?? 0}
                            min={-45}
                            max={45}
                            unit="°"
                            defaultValue={0}
                            onChange={(v) => onSheetSettingsChange({ patternRotation: v })}
                          />
                          <SliderControl
                            label="Jitter"
                            value={sheetSettings.patternJitter ?? 0}
                            min={0}
                            max={100}
                            unit="%"
                            defaultValue={0}
                            onChange={(v) => onSheetSettingsChange({ patternJitter: v })}
                          />
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <ToggleSwitch
                          label="Paint Speckle"
                          checked={sheetSettings.speckleEnabled}
                          onChange={(v) => onSheetSettingsChange({ speckleEnabled: v })}
                        />
                        {sheetSettings.speckleEnabled && (
                          <button
                            type="button"
                            title="Shuffle speckle seed"
                            onClick={() => onSheetSettingsChange({ speckleSeed: freshSeed() })}
                            className="p-1.5 rounded-lg border border-pm-line/[0.08] bg-pm-surface text-pm-muted hover:text-pm-accent cursor-pointer"
                          >
                            <Shuffle className="w-3 h-3" strokeWidth={1.8} />
                          </button>
                        )}
                      </div>
                      {sheetSettings.speckleEnabled && (
                        <div className="grid grid-cols-2 gap-2.5">
                          <SliderControl
                            label="Count"
                            value={sheetSettings.speckleCount ?? 180}
                            min={40}
                            max={420}
                            defaultValue={180}
                            onChange={(v) => onSheetSettingsChange({ speckleCount: v })}
                          />
                          <SliderControl
                            label="Size"
                            value={sheetSettings.speckleSize ?? 100}
                            min={50}
                            max={200}
                            unit="%"
                            defaultValue={100}
                            onChange={(v) => onSheetSettingsChange({ speckleSize: v })}
                          />
                          <div className="col-span-2">
                            <SliderControl
                              label="Opacity"
                              value={sheetSettings.speckleOpacity}
                              min={10}
                              max={100}
                              unit="%"
                              defaultValue={50}
                              onChange={(v) => onSheetSettingsChange({ speckleOpacity: v })}
                            />
                          </div>
                        </div>
                      )}
                      <ToggleSwitch
                        label="Paper Texture"
                        checked={sheetSettings.paperTexture}
                        onChange={(v) => onSheetSettingsChange({ paperTexture: v })}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {/* FILES — Obsidian Dropzone & Rounded Thumbnail Grid */}
        {activeTab === 'upload' && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,image/png,image/jpeg"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onFilesSelected(e.target.files);
                  e.target.value = '';
                }
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-6 px-3 rounded-2xl border border-dashed border-pm-line/[0.15] bg-pm-surface/35 hover:bg-pm-surface/70 hover:border-pm-accent/70 transition-all flex flex-col items-center gap-2.5 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-pm-accent/15 border border-pm-accent/30 flex items-center justify-center">
                <FolderUp className="w-5 h-5 text-pm-accent" strokeWidth={1.7} />
              </div>
              <span className="text-[12px] font-semibold text-pm-text">Upload PNG / JPG</span>
            </button>

            {items.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <h3 className="text-[11.5px] font-semibold text-pm-text">Files</h3>
                  <span className="input-well px-2 py-0.5 rounded-md text-[10.5px] font-mono tabular-nums text-pm-muted">
                    {items.length}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {items.map((item) => {
                    const isActive = activeItem?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        onClick={() => onSelectItem(item.id)}
                        className={`group relative rounded-xl border overflow-hidden cursor-pointer transition-all ${
                          isActive
                            ? 'border-pm-accent ring-1 ring-pm-accent/35 bg-pm-accent/10'
                            : 'border-pm-line/[0.06] hover:border-pm-line/[0.16] bg-pm-surface/35'
                        } ${item.visible === false ? 'opacity-50' : ''}`}
                      >
                        <div className="aspect-square canvas-checkerboard p-2 flex items-center justify-center">
                          <img
                            src={thumbnails[item.id] || item.sourceUrl}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <button
                          type="button"
                          title={item.visible === false ? 'Show' : 'Hide'}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleLayerVisible(item.id);
                          }}
                          className="absolute top-1.5 left-1.5 p-1 rounded-lg bg-pm-well/85 text-pm-muted hover:text-pm-accent opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          {item.visible === false ? (
                            <EyeOff className="w-3 h-3" strokeWidth={1.7} />
                          ) : (
                            <Eye className="w-3 h-3" strokeWidth={1.7} />
                          )}
                        </button>
                        <button
                          type="button"
                          title="Remove"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteLayer(item.id);
                          }}
                          className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-pm-well/85 text-pm-muted hover:text-pm-text opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" strokeWidth={1.7} />
                        </button>
                        <div className="px-2 py-1.5 border-t border-pm-line/[0.05] bg-pm-panel/60">
                          <div className="text-[10.5px] font-medium text-pm-text truncate text-center">
                            {item.name}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {/* CUTOUT — Square Obsidian Mode Tiles (Reference 2) + Manual Brush */}
        {activeTab === 'mask' && (
          <>
            {!activeItem ? (
              <button
                type="button"
                onClick={() => onTabChange('upload')}
                className="w-full py-7 rounded-2xl border border-dashed border-pm-line/[0.15] bg-pm-surface/30 text-[12px] font-medium text-pm-muted hover:text-pm-text hover:border-pm-accent/70 cursor-pointer transition-colors"
              >
                Upload Image First
              </button>
            ) : (
              <>
                <div className="space-y-2.5">
                  <h2 className="text-[12px] font-semibold text-pm-text tracking-tight">
                    Cutout Mode
                  </h2>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'preserve', label: 'Alpha', icon: <Scan className="w-4 h-4" strokeWidth={1.7} /> },
                        { id: 'flood-fill', label: 'Flood', icon: <Wand2 className="w-4 h-4" strokeWidth={1.7} /> },
                        { id: 'color-key', label: 'Key', icon: <Pipette className="w-4 h-4" strokeWidth={1.7} /> },
                      ] as const
                    ).map((mode) => {
                      const active = maskSettings.mode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => onMaskSettingsChange({ mode: mode.id }, true)}
                          className={`flex flex-col items-center justify-center gap-1.5 py-3 rounded-xl border text-[10.5px] font-medium transition-all cursor-pointer ${
                            active
                              ? 'bg-pm-accent text-pm-accent-ink border-pm-accent shadow-[0_6px_16px_color-mix(in_srgb,_var(--pm-accent)_28%,_transparent)]'
                              : 'bg-pm-surface/55 text-pm-muted border-pm-line/[0.06] hover:text-pm-text hover:bg-pm-surface hover:border-pm-line/[0.14]'
                          }`}
                        >
                          {mode.icon}
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {maskSettings.mode === 'flood-fill' && (
                  <div className="space-y-3 pt-3 border-t border-pm-line/[0.06]">
                    <ToggleSwitch
                      label="Corners"
                      checked={maskSettings.autoCorners}
                      onChange={(v) => onMaskSettingsChange({ autoCorners: v }, true)}
                    />
                    <ToggleSwitch
                      label="Contiguous"
                      checked={maskSettings.contiguous}
                      onChange={(v) => onMaskSettingsChange({ contiguous: v }, true)}
                    />
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onBrushToolChange(brushTool === 'sample-flood' ? 'none' : 'sample-flood')
                        }
                        className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border text-[11.5px] font-medium transition-all cursor-pointer ${
                          brushTool === 'sample-flood'
                            ? 'bg-pm-accent text-pm-accent-ink border-pm-accent shadow-[0_4px_14px_color-mix(in_srgb,_var(--pm-accent)_28%,_transparent)]'
                            : 'bg-pm-surface/80 text-pm-text border-pm-line/[0.08] hover:border-pm-line/[0.18]'
                        }`}
                      >
                        <Wand2 className="w-3.5 h-3.5" strokeWidth={1.7} />
                        Pick Spot
                      </button>
                      {maskSettings.samplePoints.length > 0 && (
                        <button
                          type="button"
                          onClick={onClearSamples}
                          title="Clear points"
                          className="px-2.5 rounded-xl border border-pm-line/[0.08] bg-pm-surface text-pm-muted hover:text-pm-text cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.7} />
                        </button>
                      )}
                    </div>
                    <SliderControl
                      label="Tolerance"
                      value={maskSettings.tolerance}
                      min={0}
                      max={100}
                      defaultValue={28}
                      onChange={(v) => onMaskSettingsChange({ tolerance: v })}
                    />
                    <SliderControl
                      label="Softness"
                      value={maskSettings.softness}
                      min={0}
                      max={100}
                      defaultValue={18}
                      onChange={(v) => onMaskSettingsChange({ softness: v })}
                    />
                  </div>
                )}

                {maskSettings.mode === 'color-key' && (
                  <div className="space-y-3 pt-3 border-t border-pm-line/[0.06]">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onBrushToolChange(brushTool === 'sample-key' ? 'none' : 'sample-key')
                        }
                        className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border text-[11.5px] font-medium transition-all cursor-pointer ${
                          brushTool === 'sample-key'
                            ? 'bg-pm-accent text-pm-accent-ink border-pm-accent'
                            : 'bg-pm-surface/80 text-pm-text border-pm-line/[0.08] hover:border-pm-line/[0.18]'
                        }`}
                      >
                        <Pipette className="w-3.5 h-3.5" strokeWidth={1.7} />
                        Eyedropper
                      </button>
                      <input
                        type="color"
                        className="studio-color w-9 h-9"
                        value={maskSettings.keyColor}
                        onChange={(e) =>
                          onMaskSettingsChange({ keyColor: e.target.value }, true)
                        }
                        aria-label="Key color"
                      />
                    </div>
                    <SliderControl
                      label="Tolerance"
                      value={maskSettings.tolerance}
                      min={0}
                      max={100}
                      defaultValue={28}
                      onChange={(v) => onMaskSettingsChange({ tolerance: v })}
                    />
                    <SliderControl
                      label="Falloff"
                      value={maskSettings.softness}
                      min={0}
                      max={100}
                      defaultValue={18}
                      onChange={(v) => onMaskSettingsChange({ softness: v })}
                    />
                  </div>
                )}

                <div className="space-y-3 pt-3 border-t border-pm-line/[0.06]">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[12px] font-semibold text-pm-text">Brush</h3>
                    <button
                      type="button"
                      onClick={onResetMask}
                      title="Reset mask"
                      className="p-1 rounded-lg text-pm-muted hover:text-pm-accent hover:bg-pm-line/[0.04] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.7} />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onBrushToolChange(brushTool === 'restore' ? 'none' : 'restore')
                      }
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-xl border text-[11.5px] font-medium transition-all cursor-pointer ${
                        brushTool === 'restore'
                          ? 'bg-pm-accent text-pm-accent-ink border-pm-accent shadow-[0_4px_14px_color-mix(in_srgb,_var(--pm-accent)_28%,_transparent)]'
                          : 'bg-pm-surface/70 text-pm-text border-pm-line/[0.07] hover:bg-pm-surface'
                      }`}
                    >
                      <Paintbrush className="w-3.5 h-3.5" strokeWidth={1.7} />
                      Keep
                    </button>
                    <button
                      type="button"
                      onClick={() => onBrushToolChange(brushTool === 'erase' ? 'none' : 'erase')}
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-xl border text-[11.5px] font-medium transition-all cursor-pointer ${
                        brushTool === 'erase'
                          ? 'bg-pm-accent text-pm-accent-ink border-pm-accent shadow-[0_4px_14px_color-mix(in_srgb,_var(--pm-accent)_28%,_transparent)]'
                          : 'bg-pm-surface/70 text-pm-text border-pm-line/[0.07] hover:bg-pm-surface'
                      }`}
                    >
                      <Eraser className="w-3.5 h-3.5" strokeWidth={1.7} />
                      Erase
                    </button>
                  </div>

                  <SliderControl
                    label="Size"
                    value={brushSize}
                    min={4}
                    max={96}
                    unit="px"
                    defaultValue={26}
                    onChange={onBrushSizeChange}
                  />
                  <SliderControl
                    label="Hardness"
                    value={brushHardness}
                    min={10}
                    max={100}
                    unit="%"
                    defaultValue={75}
                    onChange={onBrushHardnessChange}
                  />

                  <ToggleSwitch
                    label="Mask View"
                    icon={<Eye className="w-3.5 h-3.5" strokeWidth={1.7} />}
                    checked={showMaskOnly}
                    onChange={onToggleShowMaskOnly}
                  />
                </div>

                <div className="space-y-3 pt-3 border-t border-pm-line/[0.06]">
                  <h3 className="text-[12px] font-semibold text-pm-text flex items-center gap-1.5">
                    <Droplets className="w-3.5 h-3.5 text-pm-accent-muted" strokeWidth={1.7} />
                    Edges
                  </h3>
                  <SliderControl
                    label="Shift"
                    value={maskSettings.edgeRefine}
                    min={-50}
                    max={50}
                    defaultValue={0}
                    onChange={(v) => onMaskSettingsChange({ edgeRefine: v })}
                  />
                  <SliderControl
                    label="Feather"
                    value={maskSettings.feather}
                    min={0}
                    max={100}
                    defaultValue={12}
                    onChange={(v) => onMaskSettingsChange({ feather: v })}
                  />
                  <SliderControl
                    label="Fill Holes"
                    value={maskSettings.holeFill}
                    min={0}
                    max={100}
                    defaultValue={0}
                    onChange={(v) => onMaskSettingsChange({ holeFill: v })}
                  />
                </div>
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
