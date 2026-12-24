'use client';

import React, { useRef, useState } from 'react';
import {
  ImagePlus,
  RotateCcw,
  Plus,
  GripVertical,
  Eye,
  EyeOff,
  Copy,
  Trash2,
  Shuffle,
  Film,
  Lock,
  Unlock,
  X,
} from 'lucide-react';
import {
  MediaAsset,
  ModuleType,
  ShaderPreset,
  StackModule,
} from '../types/shader';
import { MODULE_CATEGORIES, MODULE_DEF_MAP, MODULE_DEFINITIONS } from '../engine/moduleDefs';
import { PRESET_CATEGORIES } from '../engine/presets';

interface LeftSidebarProps {
  mediaAssets: MediaAsset[];
  activeMediaId: string;
  lockMedia: boolean;
  onToggleLockMedia: () => void;
  onSelectMedia: (id: string) => void;
  onUploadMedia: (files: FileList | File[]) => void;
  onDeleteMedia: (id: string) => void;
  presets: ShaderPreset[];
  activePresetId: string;
  onLoadPreset: (preset: ShaderPreset) => void;
  onResetPreset: () => void;
  onRandomize: () => void;
  stack: StackModule[];
  selectedModuleId: string | null;
  onSelectModule: (id: string) => void;
  onAddModule: (type: ModuleType) => void;
  onToggleModule: (id: string) => void;
  onToggleLockLayer: (id: string) => void;
  onDuplicateModule: (id: string) => void;
  onDeleteModule: (id: string) => void;
  onReorderStack: (fromIndex: number, toIndex: number) => void;
}

export function LeftSidebar({
  mediaAssets,
  activeMediaId,
  lockMedia,
  onToggleLockMedia,
  onSelectMedia,
  onUploadMedia,
  onDeleteMedia,
  presets,
  activePresetId,
  onLoadPreset,
  onResetPreset,
  onRandomize,
  stack,
  selectedModuleId,
  onSelectModule,
  onAddModule,
  onToggleModule,
  onToggleLockLayer,
  onDuplicateModule,
  onDeleteModule,
  onReorderStack,
}: LeftSidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [moduleToAdd, setModuleToAdd] = useState<ModuleType>('effect_kaleidoscope');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onUploadMedia(e.target.files);
      e.target.value = '';
    }
  };

  const handleDropFiles = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadMedia(e.dataTransfer.files);
    }
  };

  const handlePresetChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const p = presets.find((item) => item.id === e.target.value);
    if (p) onLoadPreset(p);
  };

  const groupedPresets = PRESET_CATEGORIES.filter((c) => c !== 'All')
    .map((cat) => ({
      cat,
      items: presets.filter((p) => p.category === cat),
    }))
    .filter((g) => g.items.length > 0);

  return (
    <aside className="w-[248px] xl:w-[268px] shrink-0 h-full bg-[var(--s-surface-low)] border-r border-[var(--s-outline-variant)] flex flex-col overflow-hidden select-none">
      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
        {/* MEDIA POOL */}
        <section
          className={`pb-3 border-b transition-colors ${
            isDraggingFile ? 'border-[var(--primary)]' : 'border-[var(--s-outline-variant)]'
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            if (e.dataTransfer.types.includes('Files')) setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={handleDropFiles}
        >
          <div className="flex items-center justify-between gap-1.5 mb-2">
            <h2 className="text-[11px] font-semibold text-[var(--s-on-surface-variant)]">
              Media Pool
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onToggleLockMedia}
                title="Keep selected background/media when switching presets"
                className={`px-2 py-1 rounded text-[10px] font-medium border transition-colors cursor-pointer ${
                  lockMedia
                    ? 'bg-[var(--primary)] text-[var(--s-on-accent)] border-[var(--primary)]'
                    : 'bg-transparent text-[var(--s-on-surface-variant)] border-[var(--s-outline-variant)] hover:bg-[var(--s-surface-high)] hover:text-[var(--s-on-surface)]'
                }`}
              >
                {lockMedia ? 'Locked' : 'Lock'}
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] border border-[var(--s-outline-variant)] text-[11px] font-medium text-[var(--s-on-surface)] transition-colors cursor-pointer"
              >
                <ImagePlus className="w-3 h-3" />
                <span>Add</span>
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              multiple
              className="hidden"
              onChange={handleFileChange}
            />
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {mediaAssets.map((asset) => {
              const isSelected = asset.id === activeMediaId;
              return (
                <div
                  key={asset.id}
                  onClick={() => onSelectMedia(asset.id)}
                  title={`${asset.name} — Click to apply`}
                  className={`group relative aspect-square rounded overflow-hidden cursor-pointer border transition-colors bg-[var(--s-surface-lowest)] ${
                    isSelected
                      ? 'border-[var(--primary)] ring-1 ring-[var(--primary)]/40'
                      : 'border-[var(--s-outline-variant)] hover:border-[var(--s-outline)]'
                  }`}
                >
                  <img
                    src={asset.thumbnailUrl}
                    alt={asset.name}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  {asset.kind === 'video' && (
                    <div className="absolute bottom-0.5 right-0.5 bg-black/80 rounded p-0.5">
                      <Film className="w-2.5 h-2.5 text-white" />
                    </div>
                  )}
                  {asset.kind !== 'procedural' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteMedia(asset.id);
                      }}
                      title="Remove media"
                      className="absolute top-0.5 right-0.5 bg-black/80 hover:bg-red-600 rounded p-0.5 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5 text-white" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {isDraggingFile && (
            <p className="mt-2 text-[11px] text-center text-[var(--primary)]">
              Drop image or video to upload
            </p>
          )}
        </section>

        {/* PRESET */}
        <section className="pb-3 border-b border-[var(--s-outline-variant)]">
          <div className="flex items-center justify-between mb-1.5">
            <h2 className="text-[11px] font-semibold text-[var(--s-on-surface-variant)]">
              Preset
            </h2>
            <span className="text-[11px] text-[var(--s-outline)] tabular-nums">
              {presets.length} styles
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <select
              value={activePresetId}
              onChange={handlePresetChange}
              className="studio-select flex-1 min-w-0 font-medium"
              aria-label="Choose preset"
            >
              {groupedPresets.map(({ cat, items }) => (
                <optgroup key={cat} label={cat}>
                  {items.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <button
              type="button"
              onClick={onResetPreset}
              title="Reset preset"
              className="p-1.5 rounded bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] border border-[var(--s-outline-variant)] text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] transition-colors shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRandomize}
              title="Randomize look (R)"
              className="p-1.5 rounded bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] border border-[var(--s-outline-variant)] text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] transition-colors shrink-0 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* ADD MODULE */}
        <div className="flex items-center gap-1.5">
          <select
            value={moduleToAdd}
            onChange={(e) => setModuleToAdd(e.target.value as ModuleType)}
            className="studio-select flex-1 min-w-0"
            aria-label="Choose shader module"
          >
            {MODULE_CATEGORIES.map((cat) => (
              <optgroup key={cat} label={cat}>
                {MODULE_DEFINITIONS.filter((d) => d.category === cat).map((d) => (
                  <option key={d.type} value={d.type}>
                    {d.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onAddModule(moduleToAdd)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[var(--primary)] hover:opacity-90 text-[var(--s-on-accent)] text-xs font-semibold transition-opacity shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </div>

        {/* SHADER STACK */}
        <section className="flex flex-col gap-1 flex-1 min-h-[120px]">
          <div className="flex items-center justify-between px-0.5 mb-1">
            <h2 className="text-[11px] font-semibold text-[var(--s-on-surface-variant)] tabular-nums">
              Shader Stack ({stack.length})
            </h2>
            <span className="text-[10px] text-[var(--s-outline)]">
              Drag to reorder
            </span>
          </div>

          {stack.length === 0 ? (
            <div className="rounded border border-dashed border-[var(--s-outline-variant)] p-5 text-center text-xs text-[var(--s-on-surface-variant)]">
              No active layers. Pick a preset or add a module above.
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              {stack.map((mod, idx) => {
                const def = MODULE_DEF_MAP[mod.type];
                const isSelected = mod.id === selectedModuleId;
                const isOver = dragOverIndex === idx && dragIndex !== idx;
                return (
                  <div
                    key={mod.id}
                    draggable
                    onDragStart={(e) => {
                      setDragIndex(idx);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', String(idx));
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverIndex(idx);
                    }}
                    onDragLeave={() => setDragOverIndex(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      const from = dragIndex ?? parseInt(e.dataTransfer.getData('text/plain'), 10);
                      if (!Number.isNaN(from) && from !== idx) {
                        onReorderStack(from, idx);
                      }
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                    onDragEnd={() => {
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                    onClick={() => onSelectModule(mod.id)}
                    className={`group flex items-center gap-1.5 px-2 py-2 rounded-md border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--s-surface-high)] border-[var(--primary)] text-[var(--s-on-surface)]'
                        : 'bg-[var(--s-surface-container)] border-[var(--s-outline-variant)] text-[var(--s-on-surface)] hover:border-[var(--s-outline)]'
                    } ${isOver ? 'border-t-2 border-t-[var(--primary)]' : ''} ${
                      !mod.enabled ? 'opacity-45' : ''
                    }`}
                  >
                    <GripVertical className="w-3.5 h-3.5 text-[var(--s-outline)] group-hover:text-[var(--s-on-surface-variant)] shrink-0 cursor-grab active:cursor-grabbing" />
                    <span className="flex-1 min-w-0 truncate text-xs font-medium tabular-nums">
                      {idx + 1}. {def?.label ?? mod.type}
                    </span>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleLockLayer(mod.id);
                        }}
                        title={mod.locked ? 'Unlock layer for randomize' : 'Lock layer during randomize'}
                        className={`p-1 rounded hover:bg-[var(--s-surface-highest)] cursor-pointer ${
                          mod.locked ? 'text-[var(--primary)]' : 'text-[var(--s-outline)] hover:text-[var(--s-on-surface)]'
                        }`}
                      >
                        {mod.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleModule(mod.id);
                        }}
                        title={mod.enabled ? 'Hide pass' : 'Show pass'}
                        className="p-1 rounded hover:bg-[var(--s-surface-highest)] text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] cursor-pointer"
                      >
                        {mod.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicateModule(mod.id);
                        }}
                        title="Duplicate pass"
                        className="p-1 rounded hover:bg-[var(--s-surface-highest)] text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteModule(mod.id);
                        }}
                        title="Delete pass"
                        className="p-1 rounded hover:bg-[var(--s-surface-highest)] text-[var(--s-on-surface-variant)] hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
}
