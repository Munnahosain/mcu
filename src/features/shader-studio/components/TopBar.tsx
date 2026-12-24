'use client';

import { Download, Film, Loader2, SlidersHorizontal } from 'lucide-react';

interface TopBarProps {
  view: 'studio' | 'gallery';
  onToggleView: (view: 'studio' | 'gallery') => void;
  onExportPng: () => void;
  onExportVideo: () => void;
  onOpenExport: () => void;
  exportingVideo: boolean;
  exportProgress: number;
  presetCount: number;
}

export function TopBar({
  view,
  onToggleView,
  onExportPng,
  onExportVideo,
  onOpenExport,
  exportingVideo,
  exportProgress,
  presetCount,
}: TopBarProps) {
  return (
    <div className="h-11 shrink-0 bg-[var(--s-surface-low)] border-b border-[var(--s-outline-variant)] px-4 flex items-center justify-between gap-4 select-none">
      {/* Compact embedded mode tabs — no duplicate app logo/header */}
      <nav className="flex items-center gap-1 rounded-lg border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] p-0.5" aria-label="Background Generator views">
        <button
          type="button"
          onClick={() => onToggleView('studio')}
          className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            view === 'studio'
              ? 'bg-[var(--s-surface-high)] text-[var(--s-on-surface)] border border-[var(--primary)]/40'
              : 'text-[var(--s-on-surface-variant)] border border-transparent hover:text-[var(--s-on-surface)]'
          }`}
        >
          Studio
        </button>
        <button
          type="button"
          onClick={() => onToggleView('gallery')}
          className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
            view === 'gallery'
              ? 'bg-[var(--s-surface-high)] text-[var(--s-on-surface)] border border-[var(--primary)]/40'
              : 'text-[var(--s-on-surface-variant)] border border-transparent hover:text-[var(--s-on-surface)]'
          }`}
        >
          Templates ({presetCount})
        </button>
      </nav>

      {/* Export actions aligned with MCUSTOCK studio buttons */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenExport}
          disabled={exportingVideo}
          className="studio-hbtn !py-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Export &amp; Code</span>
        </button>

        <button
          type="button"
          onClick={onExportPng}
          disabled={exportingVideo}
          data-studio-export
          className="studio-hbtn !py-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>PNG</span>
        </button>

        <button
          type="button"
          onClick={onExportVideo}
          disabled={exportingVideo}
          className="studio-btn-primary !py-1.5 !px-3 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-80"
        >
          {exportingVideo ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span className="font-mono tabular-nums">{exportProgress}%</span>
            </>
          ) : (
            <>
              <Film className="w-3.5 h-3.5" />
              <span>Export Video</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
