"use client";

import type { ReactNode } from "react";
import StudioWorkspace, { type ExportOption } from "@/components/studio/StudioWorkspace";
import { InspectorSection } from "@/components/studio/StudioSlots";
import { Upload } from "@/components/ui/kit-icons";

export type { ExportOption };

/** Shared layout for Bento Studio sub-views: export, canvas area and settings in the inspector. */
export default function StudioShell({
  exportOptions,
  exportDisabled,
  isExporting,
  modeSwitch,
  subtitle,
  canvas,
  children,
}: {
  exportOptions: ExportOption[];
  exportDisabled?: boolean;
  isExporting?: boolean;
  modeSwitch: ReactNode;
  subtitle: string;
  canvas: ReactNode;
  children: ReactNode;
}) {
  return (
    <StudioWorkspace
      badge={<span className="studio-chip">bento-brand-01</span>}
      exportOptions={exportOptions}
      exportDisabled={exportDisabled}
      isExporting={isExporting}
      hudLeft={<span className="studio-hud-label">Artboard</span>}
      hudRight={<span className="studio-hud-label hidden md:inline">{subtitle}</span>}
      inspectorChip="Bento"
      inspector={
        <div className="mono-icons">
          <InspectorSection title="Studio Mode">{modeSwitch}</InspectorSection>
          {children}
        </div>
      }
      canvas={canvas}
    />
  );
}

export function downloadHref(href: string, filename: string) {
  const a = document.createElement("a");
  a.download = filename;
  a.href = href;
  a.click();
}

export function EmptyLogoPrompt({ onUploadClick, note }: { onUploadClick: () => void; note?: string }) {
  return (
    <button onClick={onUploadClick} className="studio-empty-preview flex min-h-[min(62vh,560px)] w-full flex-col items-center justify-center px-8 py-10 text-center transition-colors">
      <Upload className="mb-3 h-9 w-9 text-primary" />
      <span className="block text-[13px] font-semibold text-[var(--s-on-surface)]">Upload a logo</span>
      <span className="mt-1 block text-[12px] text-[var(--s-on-surface-variant)]">{note ?? "SVG · PNG · JPG · WebP"}</span>
    </button>
  );
}
