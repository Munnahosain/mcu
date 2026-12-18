import {
  Download,
  FileCode2,
  FileSpreadsheet,
  Film,
  Image as ImageIcon,
  PanelRightClose,
  PanelRightOpen,
  Video,
} from 'lucide-react';
import { ARTBOARD_DIMENSIONS } from '../constants/themes';
import type { ArtboardRatio } from '../types/map';

interface TopBarProps {
  ratio: ArtboardRatio;
  exportNotice?: string | null;
  inspectorOpen: boolean;
  timelineOpen: boolean;
  isExportingVideo?: boolean;
  videoProgressLabel?: string | null;
  onToggleInspector: () => void;
  onToggleTimeline: () => void;
  onOpenExport: () => void;
  onExportPng: () => void;
  onExportJpg: () => void;
  onExportSvg: () => void;
  onExportCsv: () => void;
  onExportVideo: () => void;
  onCancelVideoExport?: () => void;
  disabled: boolean;
}

export function TopBar({
  ratio,
  exportNotice,
  inspectorOpen,
  timelineOpen,
  isExportingVideo,
  videoProgressLabel,
  onToggleInspector,
  onToggleTimeline,
  onOpenExport,
  onExportPng,
  onExportJpg,
  onExportSvg,
  onExportCsv,
  onExportVideo,
  onCancelVideoExport,
  disabled,
}: TopBarProps) {
  const dims = ARTBOARD_DIMENSIONS[ratio];

  return (
    <header className="h-[52px] shrink-0 bg-[#161D18] border-b border-[#3C4A41] px-4 flex items-center justify-between gap-4 select-none">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <span className="w-2.5 h-2.5 rounded-full bg-[#16C784]" />
          <span className="font-display font-semibold text-sm tracking-tight text-[#DCE5DC]">
            MCU Map Studio
          </span>
        </div>

        <div className="w-px h-5 bg-[#3C4A41]" />

        <button
          type="button"
          onClick={onToggleTimeline}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[13px] font-medium border transition-colors duration-[120ms] ease-out cursor-pointer whitespace-nowrap shrink-0 ${
            timelineOpen
              ? 'bg-[#1E5239] border-[#16C784] text-[#47E49E]'
              : 'bg-[#1A211C] hover:bg-[#242C27] text-[#DCE5DC] border-[#3C4A41]'
          }`}
        >
          <Film className="w-4 h-4" />
          <span>Timeline</span>
        </button>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {(videoProgressLabel || exportNotice) && (
          <span className="hidden lg:inline-block text-[13px] font-mono tabular-nums text-[#47E49E] mr-2 whitespace-nowrap">
            {videoProgressLabel || exportNotice}
          </span>
        )}

        <button
          type="button"
          onClick={onOpenExport}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[13px] font-medium bg-[#1A211C] hover:bg-[#242C27] text-[#DCE5DC] border border-[#3C4A41] transition-colors duration-[120ms] ease-out cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <span>Print / PDF…</span>
        </button>

        <button
          type="button"
          onClick={onExportPng}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[13px] font-medium bg-[#1A211C] hover:bg-[#242C27] text-[#DCE5DC] border border-[#3C4A41] transition-colors duration-[120ms] ease-out cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <ImageIcon className="w-4 h-4 text-[#BBCABE]" />
          <span className="font-mono tabular-nums">
            PNG ({dims.exportW}×{dims.exportH})
          </span>
        </button>

        <button
          type="button"
          onClick={onExportJpg}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[13px] font-medium bg-[#1A211C] hover:bg-[#242C27] text-[#DCE5DC] border border-[#3C4A41] transition-colors duration-[120ms] ease-out cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 text-[#BBCABE]" />
          <span>JPG</span>
        </button>

        <button
          type="button"
          onClick={onExportCsv}
          disabled={disabled}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[13px] font-medium bg-[#1A211C] hover:bg-[#242C27] text-[#DCE5DC] border border-[#3C4A41] transition-colors duration-[120ms] ease-out cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <FileSpreadsheet className="w-4 h-4 text-[#BBCABE]" />
          <span>CSV</span>
        </button>

        <button
          type="button"
          onClick={onExportSvg}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[13px] font-medium bg-[#1A211C] hover:bg-[#242C27] text-[#DCE5DC] border border-[#3C4A41] transition-colors duration-[120ms] ease-out cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <FileCode2 className="w-4 h-4 text-[#BBCABE]" />
          <span>SVG</span>
        </button>

        {isExportingVideo && onCancelVideoExport ? (
          <button
            type="button"
            onClick={onCancelVideoExport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[13px] font-semibold bg-[#93000A] text-[#FFDAD6] hover:bg-[#BA1A1A] transition-colors duration-[120ms] ease-out cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Cancel Video</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onExportVideo}
            disabled={disabled}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] text-[13px] font-semibold bg-[#16C784] text-[#003822] hover:bg-[#27E39A] transition-colors duration-[120ms] ease-out cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Video className="w-4 h-4" />
            <span>Export Video</span>
          </button>
        )}

        <div className="w-px h-5 bg-[#3C4A41] mx-0.5" />

        <button
          type="button"
          onClick={onToggleInspector}
          title={inspectorOpen ? 'Collapse Inspector' : 'Expand Inspector'}
          aria-label={inspectorOpen ? 'Collapse Inspector' : 'Expand Inspector'}
          className="w-9 h-9 rounded-[8px] flex items-center justify-center bg-[#1A211C] hover:bg-[#242C27] text-[#BBCABE] hover:text-[#DCE5DC] border border-[#3C4A41] transition-colors duration-[120ms] ease-out cursor-pointer shrink-0"
        >
          {inspectorOpen ? (
            <PanelRightClose className="w-4 h-4" />
          ) : (
            <PanelRightOpen className="w-4 h-4" />
          )}
        </button>
      </div>
    </header>
  );
}
