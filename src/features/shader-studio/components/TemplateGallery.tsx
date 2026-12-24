'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Shuffle, Trash2, X } from 'lucide-react';
import { MediaAsset, PresetCategory, ShaderPreset } from '../types/shader';
import { PRESET_CATEGORIES } from '../engine/presets';
import { createStackModuleId } from '../engine/moduleDefs';
import { renderSnapshotDataUrl } from '../engine/webglEngine';

interface TemplateGalleryProps {
  presets: ShaderPreset[];
  activePresetId: string;
  mediaAssets: MediaAsset[];
  onSelectPreset: (preset: ShaderPreset) => void;
  onSurpriseMe: () => void;
  onDeleteCustomPreset: (id: string) => void;
}

const thumbCache = new Map<string, string>();

export function TemplateGallery({
  presets,
  activePresetId,
  mediaAssets,
  onSelectPreset,
  onSurpriseMe,
  onDeleteCustomPreset,
}: TemplateGalleryProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | PresetCategory>('All');
  const [thumbs, setThumbs] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const [k, v] of thumbCache.entries()) init[k] = v;
    return init;
  });
  const cancelledRef = useRef(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return presets.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [presets, search, category]);

  useEffect(() => {
    cancelledRef.current = false;
    const queue = filtered.filter((p) => !thumbCache.has(p.id));
    if (queue.length === 0) return;

    let idx = 0;
    let rafId = 0;
    const pump = () => {
      if (cancelledRef.current || idx >= queue.length) return;
      const preset = queue[idx++];
      const stack = preset.modules.map((m) => ({
        ...m,
        id: createStackModuleId(),
      }));
      const url = renderSnapshotDataUrl(stack, mediaAssets, 320, 180, 1.8, 10);
      if (url) {
        thumbCache.set(preset.id, url);
        setThumbs((prev) => ({ ...prev, [preset.id]: url }));
      }
      rafId = window.setTimeout(pump, 16);
    };
    rafId = window.setTimeout(pump, 20);
    return () => {
      cancelledRef.current = true;
      window.clearTimeout(rafId);
    };
  }, [filtered, mediaAssets]);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--s-surface)] px-6 py-8">
      <div className="max-w-[1240px] mx-auto flex flex-col gap-7">
        {/* Clean Editorial Heading + Search Bar */}
        <div className="flex flex-col gap-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1
                className="text-2xl font-semibold tracking-tight text-[var(--s-on-surface)]"
                style={{ fontFamily: 'var(--ss-font-display)' }}
              >
                Templates
              </h1>
              <p className="mt-1 text-xs text-[var(--s-on-surface-variant)] tabular-nums">
                {presets.length} customizable shader presets · Upload media or randomize for unique outputs
              </p>
            </div>
            <button
              type="button"
              onClick={onSurpriseMe}
              className="studio-btn-primary !py-2 !px-4 whitespace-nowrap shrink-0 cursor-pointer w-fit"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Surprise Me</span>
            </button>
          </div>

          <div className="relative w-full">
            <Search className="w-4 h-4 text-[var(--s-outline)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search templates, liquid metal, ribbed glass, halftone, kaleidoscope..."
              className="w-full h-10 pl-10 pr-9 rounded-md bg-[var(--s-surface-low)] border border-[var(--s-outline-variant)] text-xs text-[var(--s-on-surface)] placeholder:text-[var(--s-outline)] focus:outline-none focus:border-[var(--primary)] transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                title="Clear search"
                className="p-1 rounded hover:bg-[var(--s-surface-high)] text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Clean Underline Filter Tabs */}
        <div className="flex items-center gap-5 border-b border-[var(--s-outline-variant)] overflow-x-auto">
          {PRESET_CATEGORIES.map((cat) => {
            const count =
              cat === 'All'
                ? presets.length
                : presets.filter((p) => p.category === cat).length;
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`pb-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 tabular-nums ${
                  active
                    ? 'text-[var(--s-on-surface)] border-[var(--primary)]'
                    : 'text-[var(--s-on-surface-variant)] border-transparent hover:text-[var(--s-on-surface)]'
                }`}
              >
                {cat} <span className="text-[var(--s-outline)] ml-0.5">{count}</span>
              </button>
            );
          })}
        </div>

        {/* Clean Gallery Grid */}
        {filtered.length === 0 ? (
          <div className="rounded-md border border-dashed border-[var(--s-outline-variant)] py-16 text-center">
            <p className="text-xs text-[var(--s-on-surface-variant)]">
              {category === 'Saved'
                ? 'No saved looks yet. Use Save inside Studio to keep custom stacks.'
                : 'No templates match your search.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory('All');
                setSearch('');
              }}
              className="mt-3 px-3.5 py-1.5 rounded-md bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] border border-[var(--s-outline-variant)] text-xs font-medium text-[var(--s-on-surface)] cursor-pointer"
            >
              Show All
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 pb-10">
            {filtered.map((preset) => {
              const isActive = preset.id === activePresetId;
              const thumb = thumbs[preset.id];
              const fallbackGrad = preset.accentColors?.length
                ? `linear-gradient(135deg, ${preset.accentColors.join(', ')})`
                : 'linear-gradient(135deg, var(--s-surface-container), var(--s-surface-highest))';
              return (
                <div
                  key={preset.id}
                  onClick={() => onSelectPreset(preset)}
                  className="group cursor-pointer flex flex-col gap-2"
                >
                  <div
                    className={`relative aspect-[16/9] w-full overflow-hidden rounded-md bg-black transition-all ${
                      isActive
                        ? 'ring-2 ring-[var(--primary)]'
                        : 'ring-1 ring-[var(--s-outline-variant)] group-hover:ring-[var(--s-outline)]'
                    }`}
                    style={{ background: fallbackGrad }}
                  >
                    {thumb && (
                      <img
                        src={thumb}
                        alt={preset.name}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        referrerPolicy="no-referrer"
                      />
                    )}
                  </div>
                  <div className="flex items-start justify-between gap-2 px-0.5">
                    <div className="min-w-0">
                      <h3 className="text-xs font-medium text-[var(--s-on-surface)] truncate">
                        {preset.name}
                      </h3>
                      <div className="text-[11px] text-[var(--s-on-surface-variant)] tabular-nums">
                        {preset.category} · {preset.modules.length} passes
                      </div>
                    </div>
                    {preset.isCustom && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCustomPreset(preset.id);
                        }}
                        title="Delete"
                        className="p-1 rounded hover:bg-[var(--s-surface-high)] text-[var(--s-outline)] hover:text-red-500 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
