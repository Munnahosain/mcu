"use client";

import { createContext, useContext, useState, type CSSProperties, type HTMLAttributes, type ReactNode, type Ref } from "react";
import {
  StudioHud,
  StudioInspector,
  StudioTopbarActions,
  StudioTopbarBadge,
  StudioTopbarCenter,
} from "@/components/studio/StudioSlots";

/** Persistent tool tabs stay mounted while hidden; they set this to false so they do not fill the shell. */
export const StudioActiveContext = createContext(true);

export interface ExportOption {
  label: string;
  onClick: () => void | Promise<void>;
}

export function StudioLoadingState({ title }: { title: string }) {
  return (
    <div role="status" className="flex h-[calc(100dvh-var(--studio-chrome-top))] min-h-[520px] w-full items-center justify-center gap-2 bg-[var(--s-surface-lowest)] text-xs text-[var(--s-on-surface-variant)] max-lg:h-auto">
      <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--s-outline-variant)] border-t-[var(--primary)]" />
      <span>Loading {title}...</span>
    </div>
  );
}

function ExportMenu({ options, disabled, busy }: { options: ExportOption[]; disabled?: boolean; busy?: boolean }) {
  const [open, setOpen] = useState(false);
  if (options.length === 1) {
    return <button type="button" data-studio-export className="studio-btn-primary" disabled={disabled} onClick={() => void options[0].onClick()}>{busy ? "Exporting..." : options[0].label}</button>;
  }
  return (
    <div className="relative">
      <button type="button" data-studio-export className="studio-btn-primary" disabled={disabled} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {busy ? "Exporting..." : "Export"}
      </button>
      {open ? (
        <>
          <div className="fixed inset-0 z-[90]" onClick={() => setOpen(false)} aria-hidden="true" />
          <div role="menu" className="studio-popover absolute right-0 top-full z-[100] mt-2 w-56 p-1.5">
            {options.map((option) => (
              <button key={option.label} type="button" role="menuitem" className="studio-row-btn !border-transparent !bg-transparent hover:!bg-[var(--s-surface-high)]" onClick={() => { setOpen(false); void option.onClick(); }}>
                {option.label}
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

/**
 * Tool layout from the Stitch redesign: topbar badge / centre actions / Export,
 * a workspace HUD bar, a canvas, and the settings in the Properties inspector.
 * Render only while the tool is active so persistent tabs do not leak into the shell.
 */
export default function StudioWorkspace({
  active: activeProp,
  badge,
  centerActions,
  exportOptions,
  exportDisabled,
  isExporting,
  hudLeft,
  hudRight,
  inspectorChip,
  inspector,
  canvas,
  canvasRef,
  canvasClassName = "",
  canvasStyle,
  previewFrame = false,
  subbar,
  canvasProps,
  canvasFlush = false,
}: {
  active?: boolean;
  badge?: ReactNode;
  centerActions?: ReactNode;
  exportOptions?: ExportOption[];
  exportDisabled?: boolean;
  isExporting?: boolean;
  hudLeft: ReactNode;
  hudRight?: ReactNode;
  inspectorChip?: ReactNode;
  inspector: ReactNode;
  canvas: ReactNode;
  canvasRef?: Ref<HTMLDivElement>;
  canvasClassName?: string;
  canvasStyle?: CSSProperties;
  previewFrame?: boolean;
  subbar?: ReactNode;
  canvasProps?: HTMLAttributes<HTMLDivElement>;
  canvasFlush?: boolean;
}) {
  const contextActive = useContext(StudioActiveContext);
  const active = activeProp ?? contextActive;
  return (
    <div className="flex h-[calc(100dvh-var(--studio-chrome-top))] min-h-[520px] w-full flex-col bg-[var(--s-surface-lowest)] max-lg:h-auto">
      {active ? (
        <>
          {badge ? <StudioTopbarBadge>{badge}</StudioTopbarBadge> : null}
          {centerActions ? <StudioTopbarCenter>{centerActions}</StudioTopbarCenter> : null}
          {exportOptions ? (
            <StudioTopbarActions>
              <ExportMenu options={exportOptions} disabled={exportDisabled} busy={isExporting} />
            </StudioTopbarActions>
          ) : null}
        </>
      ) : null}
      <StudioHud
        left={hudLeft}
        right={
          <>
            {hudRight}
            {exportOptions ? <div className="sm:hidden"><ExportMenu options={exportOptions} disabled={exportDisabled} busy={isExporting} /></div> : null}
          </>
        }
      />
      {subbar ? <div className="studio-subbar">{subbar}</div> : null}
      <div
        ref={previewFrame ? undefined : canvasRef}
        className={`studio-canvas relative flex min-h-[360px] min-w-0 flex-1 overflow-auto overscroll-none ${canvasFlush ? "flex-col" : ""} ${canvasClassName}`}
        style={previewFrame ? undefined : canvasStyle}
        {...canvasProps}
      >
        {previewFrame ? (
          <div className="studio-preview-viewport">
            <div ref={canvasRef} className="studio-preview-frame" style={canvasStyle}>
              {canvas}
            </div>
          </div>
        ) : (
          <div className={canvasFlush ? "flex min-h-0 w-full flex-1 flex-col" : "m-auto flex w-full justify-center p-6"}>{canvas}</div>
        )}
      </div>
      {active ? <StudioInspector title="Properties" chip={inspectorChip}>{inspector}</StudioInspector> : null}
    </div>
  );
}
