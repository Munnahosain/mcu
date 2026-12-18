'use client';

import React, { useState } from 'react';
import { Loader2 } from "@/components/ui/icon-compat";
import { X, Download } from "@/components/ui/kit-icons";
import SegmentedToggle from '@/components/ui/SegmentedToggle';
import { IconButton, SettingsSection } from '@/components/ui/SettingsKit';
import { ProjectState } from './types';
import { chargeDownload, itemId } from '@/lib/feature-credits';
import {
  generateAnimatedSvg,
  generateCleanSvg,
  exportPngSequenceZip,
  recordCanvasVideo,
  convertVideoToMp4,
  downloadFile,
} from './exportEngine';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectState;
  onJobStatus?: (status: 'Rendering' | 'Done' | 'Failed', format: string, error?: string) => void;
  onJobProgress?: (progress: number, format: string) => void;
}

type ExportFormat = 'animated-svg' | 'clean-svg' | 'json-project' | 'webm' | 'mp4' | 'png-sequence';

const FORMAT_OPTIONS: { id: ExportFormat; label: string; hint: string }[] = [
  { id: 'animated-svg', label: 'Animated SVG', hint: 'CSS keyframes, plays anywhere without JS. Recommended.' },
  { id: 'webm', label: 'WebM', hint: 'High quality VP9 video recording.' },
  { id: 'mp4', label: 'MP4', hint: 'H.264 video with browser / FFmpeg fallback.' },
  { id: 'png-sequence', label: 'PNG frames', hint: 'ZIP of sequential frames for After Effects / Premiere.' },
  { id: 'clean-svg', label: 'Static SVG', hint: 'Sanitized vector SVG without editor tags.' },
  { id: 'json-project', label: 'Project', hint: '.mcuproj file with complete keyframe data.' },
];
const SCALE_OPTIONS = [1, 2, 3];
const BASE_FPS_OPTIONS = [24, 30, 60];

export const ExportModal: React.FC<ExportModalProps> = ({ isOpen, onClose, project, onJobStatus, onJobProgress }) => {
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>('animated-svg');
  const [fps, setFps] = useState<number>(project.document.fps || 30);
  const [scale, setScale] = useState<number>(1);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [progress, setProgress] = useState<{ percent: number; text: string } | null>(null);
  const [exportError, setExportError] = useState('');
  const updateProgress = (next: { percent: number; text: string }) => {
    setProgress(next);
    onJobProgress?.(next.percent, selectedFormat);
  };

  if (!isOpen) return null;

  const handleExport = async () => {
    setIsExporting(true);
    setExportError('');
    updateProgress({ percent: 10, text: 'Preparing export pipeline...' });
    onJobStatus?.('Rendering', selectedFormat);

    const baseName = (project.name || 'mcu_motion')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_');

    try {
      if (selectedFormat === 'animated-svg') {
        updateProgress({ percent: 60, text: 'Compiling CSS @keyframes and packaging SVG...' });
        const animatedSvg = generateAnimatedSvg(project);
        await chargeDownload('svg_motion', [itemId('svg-motion', project.svgRaw, project.elements, project.tracks)]);
        downloadFile(animatedSvg, `${baseName}_animated.svg`, 'image/svg+xml');
        updateProgress({ percent: 100, text: 'Download ready!' });
      } else if (selectedFormat === 'clean-svg') {
        updateProgress({ percent: 60, text: 'Sanitizing and cleaning vector code...' });
        const cleanSvg = generateCleanSvg(project.svgRaw, project.elements, project.currentTime);
        await chargeDownload('svg_motion', [itemId('svg-motion', project.svgRaw, project.elements, project.tracks)]);
        downloadFile(cleanSvg, `${baseName}_clean.svg`, 'image/svg+xml');
        updateProgress({ percent: 100, text: 'Download ready!' });
      } else if (selectedFormat === 'json-project') {
        updateProgress({ percent: 70, text: 'Serializing project state...' });
        const jsonContent = JSON.stringify(
          {
            version: '1.0',
            name: project.name,
            document: project.document,
            svgRaw: project.svgRaw,
            elements: project.elements,
            tracks: project.tracks,
            characterSlots: project.characterSlots,
            isSingleFlattenedPath: project.isSingleFlattenedPath,
            exportedAt: new Date().toISOString(),
          },
          null,
          2
        );
        downloadFile(jsonContent, `${baseName}.mcuproj`, 'application/json');
        updateProgress({ percent: 100, text: 'Project saved!' });
      } else if (selectedFormat === 'webm') {
        updateProgress({ percent: 5, text: 'Preparing WebM video...' });
        const recorded = await recordCanvasVideo(project, fps, scale, (pct) => {
          updateProgress({ percent: pct, text: `Rendering WebM frame ${pct}%...` });
        });
        await chargeDownload('svg_motion', [itemId('svg-motion', project.svgRaw, project.elements, project.tracks)]);
        downloadFile(recorded.blob, `${baseName}.webm`, 'video/webm');
        updateProgress({ percent: 100, text: 'Video exported!' });
      } else if (selectedFormat === 'mp4') {
        updateProgress({ percent: 2, text: 'Preparing MP4 video...' });
        const recorded = await recordCanvasVideo(project, fps, scale, (pct) => {
          updateProgress({ percent: Math.round(pct * 0.75), text: `Rendering MP4 frames (${pct}%)...` });
        }, true);
        let mp4Blob = recorded.blob;
        if (recorded.format !== 'mp4') {
          updateProgress({ percent: 76, text: 'Converting WebM frames to H.264 MP4...' });
          mp4Blob = await convertVideoToMp4(recorded.blob, fps, (pct) => {
            updateProgress({ percent: 76 + Math.round(pct * 0.23), text: `Encoding H.264 MP4 (${pct}%)...` });
          });
        }
        await chargeDownload('svg_motion', [itemId('svg-motion', project.svgRaw, project.elements, project.tracks)]);
        downloadFile(mp4Blob, `${baseName}.mp4`, 'video/mp4');
        updateProgress({ percent: 100, text: 'MP4 exported!' });
      } else if (selectedFormat === 'png-sequence') {
        updateProgress({ percent: 15, text: 'Rendering high-resolution PNG frames...' });
        const zipBlob = await exportPngSequenceZip(
          project,
          fps,
          scale,
          (pct, curr, total) => {
            updateProgress({
              percent: pct,
              text: `Rendering frame ${curr} of ${total} (${pct}%)...`,
            });
          }
        );
        await chargeDownload('svg_motion', [itemId('svg-motion', project.svgRaw, project.elements, project.tracks)]);
        downloadFile(zipBlob, `${baseName}_frames.zip`, 'application/zip');
        updateProgress({ percent: 100, text: 'Sequence exported!' });
      }

      onJobStatus?.('Done', selectedFormat);
      setTimeout(() => {
        setIsExporting(false);
        setProgress(null);
        onClose();
      }, 1000);
    } catch (err) {
      console.error('Export error:', err);
      const message = err instanceof Error ? err.message : 'Video export failed.';
      setExportError(message);
      onJobStatus?.('Failed', selectedFormat, message);
      setProgress(null);
      setIsExporting(false);
    }
  };

  const isVideoLike = selectedFormat === 'webm' || selectedFormat === 'mp4' || selectedFormat === 'png-sequence';
  const fpsOptions = BASE_FPS_OPTIONS.includes(fps) ? BASE_FPS_OPTIONS : [fps, ...BASE_FPS_OPTIONS].sort((a, b) => a - b);
  const { width, height } = project.document.viewBox;
  const activeFormat = FORMAT_OPTIONS.find((option) => option.id === selectedFormat);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 select-none" role="dialog" aria-modal="true" aria-label="Export">
      <div className="mono-icons flex max-h-[85vh] w-full max-w-sm flex-col overflow-hidden rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground shadow-2xl">
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--card-border)] pl-3 pr-2">
          <h2 className="text-[12px] font-semibold">Export</h2>
          <IconButton label="Close" onClick={onClose}>
            <X className="h-3.5 w-3.5" />
          </IconButton>
        </div>

        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
          <SettingsSection title="Format">
            <SegmentedToggle<ExportFormat>
              options={FORMAT_OPTIONS.map(({ id, label }) => ({ id, label }))}
              value={selectedFormat}
              onChange={setSelectedFormat}
              columns={2}
              size="sm"
              className="w-full"
              ariaLabel="Output format"
              disabled={isExporting}
            />
            {activeFormat && <p className="text-[11px] leading-snug text-[var(--text-muted)]">{activeFormat.hint}</p>}
          </SettingsSection>

          {isVideoLike && (
            <SettingsSection title="Output">
              <div className="space-y-1.5">
                <span className="text-[12px] text-[var(--text-secondary)]">Scale</span>
                <SegmentedToggle<number>
                  options={SCALE_OPTIONS.map((value) => ({ id: value, label: `${value}x` }))}
                  value={scale}
                  onChange={setScale}
                  size="sm"
                  className="w-full"
                  ariaLabel="Resolution scale"
                  disabled={isExporting}
                />
                <p className="font-mono text-[11px] text-[var(--text-muted)]">{width * scale} × {height * scale}</p>
              </div>
              <div className="space-y-1.5">
                <span className="text-[12px] text-[var(--text-secondary)]">Frame rate</span>
                <SegmentedToggle<number>
                  options={fpsOptions.map((value) => ({ id: value, label: String(value), ariaLabel: `${value} FPS` }))}
                  value={fps}
                  onChange={setFps}
                  size="sm"
                  className="w-full"
                  ariaLabel="Frame rate"
                  disabled={isExporting}
                />
              </div>
            </SettingsSection>
          )}

          {(exportError || progress) && (
            <div className="space-y-2 px-3 pb-3">
              {exportError && (
                <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                  {exportError}
                </p>
              )}
              {progress && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="truncate text-[var(--text-secondary)]">{progress.text}</span>
                    <span className="font-mono text-foreground">{progress.percent}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--input-bg)]">
                    <div className="h-full bg-primary transition-[width] duration-150" style={{ width: `${progress.percent}%` }} />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 border-t border-[var(--card-border)] p-3">
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded-lg px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--hover-bg)] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={handleExport}
            className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary text-xs font-semibold text-[var(--s-on-accent,#071b17)] transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40"
          >
            {isExporting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Exporting</span>
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ExportModal;
