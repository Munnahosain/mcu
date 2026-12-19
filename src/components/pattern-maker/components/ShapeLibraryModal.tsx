import React, { useState } from 'react';
import { SHAPE_PRESETS, ShapePreset, STARTER_TEMPLATES, PatternTemplate } from '../utils/shapeLibrary';
import { DesignElement } from '../types';
import { X, Search, Shapes, Sparkles, Code2, LayoutGrid, Layers } from "@/components/ui/icon-compat";

interface ShapeLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectShape: (preset: ShapePreset, initialFill: string, placeAtEdge?: boolean) => void;
  onAddCustomSvgPath: (path: string, fill: string) => void;
  onLoadPatternPreset?: (elements: DesignElement[], backgroundColor?: string) => void;
}

export const ShapeLibraryModal: React.FC<ShapeLibraryModalProps> = ({
  isOpen,
  onClose,
  onSelectShape,
  onAddCustomSvgPath,
  onLoadPatternPreset,
}) => {
  const [modalTab, setModalTab] = useState<'presets' | 'motifs' | 'custom'>('presets');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [presetCategory, setPresetCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedColor, setSelectedColor] = useState('#2d6a4f');
  const [customSvgD, setCustomSvgD] = useState('');

  if (!isOpen) return null;

  const shapeCategories = ['All', 'Botanical', 'Ornate', 'Whimsical', 'Geometric'];
  const presetCategories = ['All', 'Floral', 'Geometric', 'Minimalist', 'Boho', 'Whimsical'];

  const filteredPresets = STARTER_TEMPLATES.filter((p) => {
    const matchesCat = presetCategory === 'All' || p.category === presetCategory;
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const filteredShapes = SHAPE_PRESETS.filter((p) => {
    const matchesCat = activeCategory === 'All' || p.category === activeCategory;
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.kind.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const handleInsertCustomSvg = () => {
    if (!customSvgD.trim()) return;
    onAddCustomSvgPath(customSvgD.trim(), selectedColor);
    setCustomSvgD('');
    onClose();
  };

  const handleApplyPreset = (preset: PatternTemplate) => {
    if (onLoadPatternPreset) {
      onLoadPatternPreset(preset.elements, preset.backgroundColor);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 bg-[color-mix(in_srgb,var(--main-bg)_85%,transparent)] backdrop-blur-md z-50 flex items-center justify-center p-3 sm:p-4 select-none">
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-4 border-b border-[var(--card-border)] flex items-center justify-between bg-[var(--main-bg)]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center border border-primary/30 shadow-sm">
              <Shapes className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-sm text-[var(--foreground)] flex items-center gap-2">
                Motifs & Pattern Preset Library
                <span className="text-[12px] uppercase font-mono px-1.5 py-0.5 rounded bg-primary/20 text-primary font-semibold">
                  New
                </span>
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Quickly load pre-designed arrangements (Floral, Geometric, Minimalist) or insert individual vector motifs.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[var(--card-bg)] text-[var(--text-muted)] hover:text-[var(--foreground)] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Primary View Selector Tabs */}
        <div className="px-4 pt-3 pb-2 border-b border-[var(--card-border)] flex flex-wrap items-center justify-between gap-3 bg-[var(--main-bg)]">
          <div className="flex items-center gap-1.5 bg-[var(--card-bg)] p-1 rounded-xl border border-[var(--card-border)]">
            <button
              onClick={() => {
                setModalTab('presets');
                setSearchQuery('');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                modalTab === 'presets'
                  ? 'bg-primary text-[#071b17] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--foreground)] hover:bg-[var(--input-bg)]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Pattern Presets ({STARTER_TEMPLATES.length})</span>
            </button>
            <button
              onClick={() => {
                setModalTab('motifs');
                setSearchQuery('');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                modalTab === 'motifs'
                  ? 'bg-primary text-[#071b17] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--foreground)] hover:bg-[var(--input-bg)]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Single Motifs ({SHAPE_PRESETS.length})</span>
            </button>
            <button
              onClick={() => {
                setModalTab('custom');
                setSearchQuery('');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                modalTab === 'custom'
                  ? 'bg-primary text-[#071b17] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--foreground)] hover:bg-[var(--input-bg)]'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Custom SVG</span>
            </button>
          </div>

          {modalTab === 'motifs' && (
            <div className="flex items-center gap-2 bg-[var(--card-bg)] px-2.5 py-1 rounded-lg border border-[var(--card-border)] text-xs">
              <span className="text-[var(--text-muted)] text-[13px]">Motif Color:</span>
              <input
                type="color"
                value={selectedColor}
                onChange={(e) => setSelectedColor(e.target.value)}
                className="w-5 h-5 rounded cursor-pointer border-0 p-0 bg-transparent"
              />
            </div>
          )}
        </div>

        {/* Categories Bar & Search Filter */}
        {modalTab !== 'custom' && (
          <div className="px-4 py-2.5 border-b border-[var(--card-border)] space-y-2.5 bg-[var(--main-bg)]">
            <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1">
              <div className="flex items-center gap-1">
                {(modalTab === 'presets' ? presetCategories : shapeCategories).map((cat) => {
                  const isActive = (modalTab === 'presets' ? presetCategory : activeCategory) === cat;
                  return (
                    <button
                      key={cat}
                      onClick={() => {
                        if (modalTab === 'presets') setPresetCategory(cat);
                        else setActiveCategory(cat);
                      }}
                      className={`px-2.5 py-1 rounded-md text-[13px] font-medium transition whitespace-nowrap ${
                        isActive
                          ? 'bg-primary/20 text-primary border border-primary/40 font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--foreground)] hover:bg-[var(--card-bg)]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={
                  modalTab === 'presets'
                    ? 'Search pattern presets (e.g. Floral, Geometric, Minimalist, Bauhaus, Zen)...'
                    : 'Search motifs (e.g. monstera, paisley, leaf, flower, star)...'
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[var(--card-bg)] text-[var(--foreground)] pl-9 pr-3 py-1.5 rounded-lg text-xs border border-[var(--card-border)] focus:border-primary focus:outline-none placeholder:text-[var(--text-muted)]"
              />
            </div>
          </div>
        )}

        {/* Modal Content Body */}
        <div className="p-4 overflow-y-auto flex-1 bg-[var(--card-bg)]">
          {modalTab === 'presets' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredPresets.map((preset) => (
                  <div
                    key={preset.id}
                    className="group bg-[var(--card-bg)] hover:bg-[var(--card-bg)] border border-[var(--card-border)] hover:border-primary/60 rounded-xl p-3 flex flex-col justify-between transition-all shadow-md hover:shadow-xl"
                  >
                    {/* SVG Arrangement Preview */}
                    <div
                      className="w-full aspect-square rounded-lg overflow-hidden border border-[var(--card-border)] relative flex items-center justify-center p-2 mb-2.5 transition-transform group-hover:scale-[1.01]"
                      style={{ backgroundColor: preset.backgroundColor }}
                    >
                      <svg
                        viewBox="0 0 500 500"
                        className="w-full h-full drop-shadow-sm pointer-events-none"
                      >
                        {preset.elements.map((el) => {
                          const shapeDef = SHAPE_PRESETS.find((s) => s.kind === el.shapeKind);
                          const pathData = el.pathData || shapeDef?.path || '';
                          const vb = shapeDef?.viewBox || '0 0 100 100';

                          return (
                            <g
                              key={el.id}
                              transform={`translate(${el.x}, ${el.y}) rotate(${el.rotation}) scale(${el.scaleX}, ${el.scaleY})`}
                            >
                              <svg
                                x={-el.width / 2}
                                y={-el.height / 2}
                                width={el.width}
                                height={el.height}
                                viewBox={vb}
                                overflow="visible"
                              >
                                <path
                                  d={pathData}
                                  fill={el.fill}
                                  stroke={el.stroke || 'none'}
                                  strokeWidth={el.strokeWidth || 0}
                                  opacity={el.opacity ?? 1}
                                />
                              </svg>
                            </g>
                          );
                        })}
                      </svg>
                    </div>

                    {/* Metadata */}
                    <div className="space-y-1 mb-3">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs text-[var(--foreground)] truncate">
                          {preset.name}
                        </span>
                        <span className="text-[12px] font-mono px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/30 shrink-0">
                          {preset.category}
                        </span>
                      </div>
                      <p className="text-[10.5px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                        {preset.description}
                      </p>
                    </div>

                    {/* Action & Info */}
                    <div className="flex items-center justify-between pt-2 border-t border-[var(--card-border)]">
                      <div className="flex items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
                        <div
                          className="w-3.5 h-3.5 rounded-full border border-white/20"
                          style={{ backgroundColor: preset.backgroundColor }}
                          title={`Canvas background: ${preset.backgroundColor}`}
                        />
                        <span>{preset.elements.length} elements</span>
                      </div>

                      <button
                        onClick={() => handleApplyPreset(preset)}
                        className="py-1.5 px-3 bg-primary hover:bg-primary text-[#071b17] font-bold text-[13px] rounded-lg transition-colors flex items-center gap-1 shadow"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Load Pattern</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {filteredPresets.length === 0 && (
                <div className="text-center py-12 text-[var(--text-muted)] space-y-1">
                  <p className="text-sm font-semibold">No pattern presets found</p>
                  <p className="text-xs">Try selecting &apos;All&apos; or a different category</p>
                </div>
              )}
            </div>
          )}

          {modalTab === 'motifs' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {filteredShapes.map((preset) => (
                <div
                  key={preset.kind}
                  className="group relative bg-[var(--card-bg)] hover:bg-[var(--input-bg)] border border-[var(--card-border)] hover:border-primary/50 rounded-xl p-3 flex flex-col items-center justify-between transition cursor-pointer shadow-sm"
                  onClick={() => {
                    onSelectShape(preset, selectedColor, false);
                    onClose();
                  }}
                >
                  <div className="w-16 h-16 flex items-center justify-center my-2">
                    <svg
                      viewBox={preset.viewBox}
                      className="w-full h-full drop-shadow transition-transform group-hover:scale-110"
                    >
                      <path
                        d={preset.path}
                        fill={selectedColor || preset.defaultFill}
                        stroke={preset.defaultStroke || 'none'}
                        strokeWidth={preset.defaultStrokeWidth || 0}
                      />
                    </svg>
                  </div>

                  <span className="font-semibold text-[13px] text-[var(--foreground)] text-center truncate w-full">
                    {preset.name}
                  </span>

                  <span className="text-[12px] text-[var(--text-muted)] uppercase font-mono mt-0.5">
                    {preset.category}
                  </span>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectShape(preset, selectedColor, true);
                      onClose();
                    }}
                    title="Place on Artboard Edge (Test seamless wrap instantly)"
                    className="mt-2 w-full py-1 bg-[var(--input-bg)] group-hover:bg-primary/20 text-[var(--text-secondary)] group-hover:text-primary rounded text-[12px] flex items-center justify-center gap-1 transition"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Place on Edge</span>
                  </button>
                </div>
              ))}
            </div>
          )}

          {modalTab === 'custom' && (
            <div className="space-y-4 max-w-lg mx-auto py-2">
              <div>
                <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">
                  Paste Raw SVG Path Data (d attribute)
                </label>
                <textarea
                  rows={6}
                  value={customSvgD}
                  onChange={(e) => setCustomSvgD(e.target.value)}
                  placeholder='e.g. M10 80 Q 52.5 10, 95 80 T 180 80 or any vector path data...'
                  className="w-full bg-[var(--main-bg)] text-[var(--foreground)] font-mono text-xs p-3 rounded-lg border border-[var(--card-border)] focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs text-[var(--text-secondary)]">Fill Color:</span>
                <input
                  type="color"
                  value={selectedColor}
                  onChange={(e) => setSelectedColor(e.target.value)}
                  className="w-7 h-7 rounded cursor-pointer border border-[var(--card-border)] p-0 bg-transparent"
                />
                <span className="text-xs font-mono text-[var(--text-secondary)]">{selectedColor}</span>
              </div>

              <button
                onClick={handleInsertCustomSvg}
                disabled={!customSvgD.trim()}
                className="w-full py-2.5 bg-primary hover:bg-primary disabled:opacity-40 text-[#071b17] font-bold text-xs rounded-lg shadow transition"
              >
                Insert Custom SVG Motif
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
