"use client";

import { useEffect, useState } from "react";
import { Check, Download, LoaderCircle, RefreshCw, Sparkles, X } from "@/components/ui/icon-compat";

type UpdateState = {
  status: string;
  currentVersion: string;
  version?: string;
  percent: number;
  prompt: boolean;
  error?: string;
};

export default function DesktopUpdateCenter() {
  const [state, setState] = useState<UpdateState | null>(null);

  useEffect(() => {
    const desktop = window.mcustockDesktop;
    if (!desktop?.isDesktop || !desktop.onUpdateState || !desktop.getUpdateState) return;
    let eventReceived = false;
    const unsubscribe = desktop.onUpdateState((next) => {
      eventReceived = true;
      setState(next);
    });
    void desktop.getUpdateState().then((initial) => {
      if (!eventReceived) setState(initial);
    }).catch(() => undefined);
    return unsubscribe;
  }, []);

  if (typeof window === "undefined" || !window.mcustockDesktop?.isDesktop || !state?.prompt || !["available", "downloading", "downloaded"].includes(state.status)) return null;

  const isReady = state.status === "downloaded";
  const isDownloading = state.status === "downloading";
  const dismiss = () => { void window.mcustockDesktop?.deferUpdate?.(); };

  return (
    <div className="fixed inset-0 z-[300] grid place-items-center bg-slate-950/45 p-4 backdrop-blur-[5px]" role="presentation">
      <section role="dialog" aria-modal="true" aria-labelledby="desktop-update-title" className="w-full max-w-[440px] overflow-hidden rounded-[24px] border border-[var(--s-outline-variant)] bg-[var(--s-surface,#fff)] text-[var(--s-on-surface,#18221d)] shadow-[0_32px_100px_rgba(0,0,0,.32)]">
        <div className="relative overflow-hidden border-b border-[var(--s-outline-variant)] bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,.2),transparent_62%),linear-gradient(135deg,var(--s-surface-container,#eff5f1),var(--s-surface,#fff))] px-6 pb-5 pt-6">
          <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full border border-emerald-500/10" />
          <button type="button" onClick={dismiss} aria-label="Later" title="Later" className="absolute right-4 top-4 rounded-full p-2 text-[var(--s-on-surface-variant)] transition hover:bg-black/5 dark:hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
          <div className="relative grid h-12 w-12 place-items-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 shadow-sm dark:text-emerald-300">
            {isReady ? <Check className="h-6 w-6" /> : isDownloading ? <LoaderCircle className="h-6 w-6 animate-spin" /> : <Sparkles className="h-6 w-6" />}
          </div>
          <p className="relative mt-5 text-[10px] font-bold uppercase tracking-[.2em] text-emerald-700 dark:text-emerald-300">MCUSTOCK AI · SOFTWARE UPDATE</p>
          <h2 id="desktop-update-title" className="relative mt-1 text-[22px] font-semibold tracking-tight">{isReady ? "Your update is ready" : isDownloading ? "Downloading your update" : "A new version is here"}</h2>
          <p className="relative mt-1 text-sm text-[var(--s-on-surface-variant)]">{isReady ? "Install it now to finish updating MCUSTOCK AI." : isDownloading ? "Your update is downloading securely in the app." : "Get the latest improvements without leaving the app."}</p>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div className="flex items-center justify-between rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-4 py-3 text-xs">
            <span className="text-[var(--s-on-surface-variant)]">Current version <strong className="ml-1 font-mono font-semibold text-[var(--s-on-surface)]">v{state.currentVersion}</strong></span>
            <span className="text-[var(--s-on-surface-variant)]">New version <strong className="ml-1 font-mono font-semibold text-emerald-700 dark:text-emerald-300">v{state.version}</strong></span>
          </div>
          {isReady ? (
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300"><Check className="h-4 w-4" /> Download complete · ready to install</div>
          ) : isDownloading ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs"><span className="font-medium text-[var(--s-on-surface)]">Downloading update</span><span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-300">{state.percent}%</span></div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--s-outline-variant)]"><div className="h-full rounded-full bg-emerald-500 transition-[width] duration-300" style={{ width: `${state.percent}%` }} /></div>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-[var(--s-on-surface-variant)]">You can keep working while it downloads. MCUSTOCK AI will restart only when you choose to install.</p>
          )}
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button type="button" onClick={dismiss} className="rounded-xl border border-[var(--s-outline-variant)] px-4 py-2.5 text-xs font-semibold text-[var(--s-on-surface-variant)] transition hover:bg-[var(--s-surface-container)]">{isDownloading ? "Continue in background" : "Later"}</button>
            {isReady ? (
              <button type="button" onClick={() => void window.mcustockDesktop?.installUpdate?.()} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"><RefreshCw className="h-3.5 w-3.5" />Restart &amp; install</button>
            ) : isDownloading ? (
              <button type="button" disabled className="inline-flex cursor-wait items-center gap-2 rounded-xl bg-emerald-600/80 px-4 py-2.5 text-xs font-semibold text-white"><LoaderCircle className="h-3.5 w-3.5 animate-spin" />Downloading {state.percent}%</button>
            ) : (
              <button type="button" onClick={() => void window.mcustockDesktop?.downloadUpdate?.()} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"><Download className="h-3.5 w-3.5" />Download update</button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
