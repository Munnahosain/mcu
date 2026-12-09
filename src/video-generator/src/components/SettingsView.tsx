import React from 'react';
import type { ProviderSummary, VideoRecord } from '../types/studio';
import { ApiVaultIcon, HistoryDownloadsIcon, SettingsGearIcon } from './ui/TwoToneIcons';

interface SettingsViewProps {
  providers: ProviderSummary[];
  videos: VideoRecord[];
}

export const SettingsView: React.FC<SettingsViewProps> = ({ providers, videos }) => {
  const readyCount = providers.filter((p) => p.enabled && p.hasApiKey).length;
  const totalBytes = videos.reduce((sum, v) => sum + (v.sizeBytes || 0), 0);
  const totalMb = (totalBytes / (1024 * 1024)).toFixed(2);
  const embeddedCount = videos.filter((v) => v.stockMetadata?.embeddedInMp4).length;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <SettingsGearIcon size={30} />
        <h2 className="text-lg font-display font-semibold text-[var(--on-surface)]">Settings</h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[var(--outline-variant)] bg-[var(--surface-container-low)] p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-[var(--on-surface-variant)]">Active APIs</div>
            <div className="text-2xl font-mono font-semibold text-[var(--primary)] mt-1">
              {readyCount} / {providers.length}
            </div>
          </div>
          <ApiVaultIcon size={32} />
        </div>

        <div className="rounded-xl border border-[var(--outline-variant)] bg-[var(--surface-container-low)] p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-[var(--on-surface-variant)]">Exports</div>
            <div className="text-2xl font-mono font-semibold text-[var(--on-surface)] mt-1">
              {videos.length}
            </div>
          </div>
          <HistoryDownloadsIcon size={32} />
        </div>

        <div className="rounded-xl border border-[var(--outline-variant)] bg-[var(--surface-container-low)] p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-[var(--on-surface-variant)]">Embedded MP4</div>
            <div className="text-2xl font-mono font-semibold text-[var(--on-surface)] mt-1">
              {embeddedCount}
            </div>
          </div>
          <SettingsGearIcon size={32} />
        </div>
      </div>

      <div className="rounded-xl border border-[var(--outline-variant)] bg-[var(--surface-container-low)] p-5 space-y-3">
        <h3 className="text-sm font-display font-semibold text-[var(--on-surface)]">
          Output Specification
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
          <div className="rounded-lg bg-[var(--surface-container)] p-3">
            <span className="text-[var(--on-surface-variant)] block">Container</span>
            <span className="text-[var(--on-surface)] font-semibold">MP4 (faststart)</span>
          </div>
          <div className="rounded-lg bg-[var(--surface-container)] p-3">
            <span className="text-[var(--on-surface-variant)] block">Codec</span>
            <span className="text-[var(--on-surface)] font-semibold">H.264 / yuv420p</span>
          </div>
          <div className="rounded-lg bg-[var(--surface-container)] p-3">
            <span className="text-[var(--on-surface-variant)] block">Metadata</span>
            <span className="text-[var(--on-surface)] font-semibold">MP4 Container Tags</span>
          </div>
          <div className="rounded-lg bg-[var(--surface-container)] p-3">
            <span className="text-[var(--on-surface-variant)] block">Storage</span>
            <span className="text-[var(--on-surface)] font-semibold">{totalMb} MB</span>
          </div>
        </div>
      </div>
    </div>
  );
};
