"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { Download, ChevronDown } from "@/components/ui/icon-compat";
import { motion, AnimatePresence } from "framer-motion";

export interface ExportOption {
  label: string;
  onClick: () => void | Promise<void>;
}

/** Shared layout for Bento Studio sub-views: export bar, canvas area and settings panel. */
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
  const [showMenu, setShowMenu] = useState(false);

  return (
    <>
      <div className="bento-actions flex w-full shrink-0 items-center justify-end gap-2 px-4 py-3 sm:px-8 lg:absolute lg:right-0 lg:top-0 lg:z-50 lg:w-[360px] lg:px-6">
        <div className="relative">
          <div className="dashboard-liquid-ghost flex items-center gap-0 text-primary rounded-[10px] overflow-hidden shadow-sm shadow-primary/5">
            <button disabled={exportDisabled} onClick={() => setShowMenu(!showMenu)} className="px-3 sm:px-3.5 py-1.5 text-[11px] font-bold flex items-center gap-1.5 hover:bg-primary/5 transition-colors disabled:opacity-40"><Download className="w-3.5 h-3.5" /> {isExporting ? "Exporting..." : "Export"}</button>
            <div className="w-[1px] h-6 bg-primary/20 my-auto" />
            <button disabled={exportDisabled} onClick={() => setShowMenu(!showMenu)} className="px-2 py-1.5 hover:bg-primary/5 transition-colors disabled:opacity-40"><ChevronDown className="w-3.5 h-3.5" /></button>
          </div>
          <AnimatePresence>
            {showMenu && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="absolute top-full mt-2 right-0 z-[100] w-56 bg-background p-2" style={{ backgroundColor: "var(--background)", backgroundImage: "none" }}>
                {exportOptions.map((opt) => (
                  <button key={opt.label} onClick={() => { setShowMenu(false); opt.onClick(); }} className="bento-export-option w-full text-left px-4 py-3 text-[11px] font-black uppercase tracking-widest text-primary/80 hover:bg-primary/5 rounded-xl transition-all">{opt.label}</button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="bento-workspace-row flex flex-1 min-h-0 lg:flex-row flex-col overflow-hidden overscroll-none">
        <div className="relative flex min-h-[360px] min-w-0 flex-1 overflow-auto overscroll-none bg-background p-3 sm:p-4 lg:flex-[0_0_calc(100%_-_340px)]">
          {/* m-auto centres short content but lets tall content scroll from the top */}
          <div className="m-auto flex w-full justify-center">{canvas}</div>
        </div>

        <aside className="bento-settings-panel bento-settings-solid dashboard-liquid-panel w-full shrink-0 min-h-0 max-h-[45vh] flex flex-col overflow-hidden rounded-none border-t border-primary/20 bg-background overscroll-none lg:h-full lg:max-h-none lg:w-[340px] lg:border-l lg:border-t-0" style={{ background: "var(--background)", backgroundImage: "none", backdropFilter: "none" }}>
          <div onWheel={(e) => e.stopPropagation()} className="bento-settings-scroll flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-scroll overscroll-contain custom-scrollbar">
            <div className="px-4 py-5 space-y-3">
              <div className="flex items-center justify-between gap-3 pr-24 lg:pr-28">
                <h2 className="text-base font-bold text-primary">Settings</h2>
              </div>
              {modeSwitch}
              <p className="text-xs text-primary/60">{subtitle}</p>
            </div>
            <div className="flex-1 pb-12">{children}</div>
          </div>
        </aside>
      </div>
    </>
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
    <button onClick={onUploadClick} className="max-w-sm w-full rounded-[12px] border border-dashed border-primary/30 px-8 py-10 hover:bg-primary/5 transition-colors">
      <span className="block text-[14px] font-semibold text-primary">Upload a logo</span>
      <span className="mt-1 block text-[12px] text-primary/50">{note ?? "SVG, PNG, JPG or WebP"}</span>
    </button>
  );
}
