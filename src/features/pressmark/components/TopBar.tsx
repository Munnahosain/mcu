import React from 'react';
import { Download, Layers } from 'lucide-react';
import { WorkspaceView } from '../engine/types';

interface TopBarProps {
  view: WorkspaceView;
  onViewChange: (view: WorkspaceView) => void;
  hasImage: boolean;
  onOpenExport: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  view,
  onViewChange,
  hasImage,
  onOpenExport,
}) => {
  const tabs: Array<{ id: WorkspaceView; label: string }> = [
    { id: 'studio', label: 'Studio' },
    { id: 'sheet', label: 'Sheet' },
  ];

  return (
    <header className="h-14 shrink-0 px-3 pt-2.5 pb-1 flex items-center justify-between gap-8 select-none z-30">
      {/* Zone 1: Floating brand lockup capsule */}
      <a
        href="#top"
        onClick={(e) => {
          e.preventDefault();
          onViewChange('studio');
        }}
        className="floating-capsule h-10 pl-2 pr-4 rounded-xl flex items-center gap-2.5 text-[14px] font-semibold tracking-tight text-pm-text hover:border-pm-line/15 transition-colors whitespace-nowrap shrink-0"
      >
        <span className="w-6.5 h-6.5 rounded-lg bg-pm-accent flex items-center justify-center text-pm-accent-ink shadow-[0_3px_12px_color-mix(in_srgb,_var(--pm-accent)_38%,_transparent)]">
          <Layers className="w-3.5 h-3.5" strokeWidth={2.2} />
        </span>
        Pressmark
      </a>

      {/* Zone 2: Floating centered segmented view switcher */}
      <nav
        aria-label="Workspace view"
        className="floating-capsule h-10 p-1 rounded-xl flex items-center gap-1"
      >
        {tabs.map((tab) => {
          const active = view === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onViewChange(tab.id)}
              className={`h-8 px-5 rounded-lg text-[12px] font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                active
                  ? 'bg-pm-elevated text-pm-text shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                  : 'text-pm-muted hover:text-pm-text'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single vibrant coral-orange primary export button */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          disabled={!hasImage}
          onClick={onOpenExport}
          className="h-10 inline-flex items-center gap-2 px-4 rounded-xl bg-pm-accent text-pm-accent-ink text-[12px] font-semibold hover:bg-pm-accent-hover disabled:opacity-35 disabled:cursor-not-allowed transition-all shadow-[0_6px_18px_color-mix(in_srgb,_var(--pm-accent)_32%,_transparent)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" strokeWidth={2.1} />
          Export
        </button>
      </div>
    </header>
  );
};
