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
  /** Options with the same group are listed together under a heading. */
  group?: string;
  /** Small second line, e.g. the resolution or how many layers are included. */
  hint?: string;
  disabled?: boolean;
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
  const grouped = options.some((option) => option.group);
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
          <div role="menu" className={`studio-popover absolute right-0 top-full z-[100] mt-2 max-h-[min(70vh,560px)] overflow-y-auto p-1.5 ${grouped ? "w-72" : "w-56"}`}>
            {options.map((option, index) => {
              const startsGroup = grouped && option.group !== options[index - 1]?.group;
              return (
                <div key={option.label}>
                  {startsGroup ? (
                    <div className={`px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--s-on-surface-variant)] ${index === 0 ? "pt-1" : "mt-1.5 border-t border-[var(--s-outline-variant)] pt-2.5"}`}>
                      {option.group}
                    </div>
                  ) : null}
                  <button
                    type="button"
                    role="menuitem"
                    disabled={option.disabled}
                    className="studio-row-btn !flex-col !items-start !justify-start !gap-0 !text-left !border-transparent !bg-transparent hover:!bg-[var(--s-surface-high)] disabled:cursor-not-allowed disabled:opacity-40"
                    onClick={() => { setOpen(false); void option.onClick(); }}
                  >
                    <span className="block">{option.label}</span>
                    {option.hint ? <span className="block text-[11px] font-normal text-[var(--s-on-surface-variant)]">{option.hint}</span> : null}
                  </button>
                </div>
              );
            })}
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
