'use client';

import { useEffect, useState } from 'react';

const DEFAULT_SECONDS = 45;
const LIMIT_SECONDS = 120;
const storageKey = (model: string) => `mcu-motion-generation-seconds:${model}`;

/** Expected wait for this model, learned from earlier generations in this browser. */
export function readGenerationEstimate(model: string) {
  try {
    const stored = Number(window.localStorage.getItem(storageKey(model)));
    if (stored >= 3 && stored <= LIMIT_SECONDS) return Math.round(stored);
  } catch { /* storage unavailable */ }
  return DEFAULT_SECONDS;
}

export function recordGenerationTime(model: string, seconds: number) {
  try {
    const stored = Number(window.localStorage.getItem(storageKey(model)));
    window.localStorage.setItem(storageKey(model), String(stored > 0 ? stored * 0.5 + seconds * 0.5 : seconds));
  } catch { /* storage unavailable */ }
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export function GenerationProgress({ estimate, title }: { estimate: number; title: string }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed((Date.now() - started) / 1000), 250);
    return () => window.clearInterval(timer);
  }, []);

  // The provider reports no progress, so the bar follows the expected time and never claims to be finished.
  const percent = elapsed < estimate ? (elapsed / estimate) * 90 : 90 + 8 * (1 - Math.exp(-(elapsed - estimate) / 30));
  const remaining = Math.ceil(estimate - elapsed);

  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#0b0d10]/85 px-6 text-center backdrop-blur-sm">
      <div aria-hidden="true" className="flex h-10 items-end gap-1.5">
        {[0, 1, 2, 3, 4].map((bar) => <span key={bar} className="mcu-generate-bar w-2 rounded-full bg-primary" style={{ animationDelay: `${bar * 0.12}s` }} />)}
      </div>
      <p role="status" className="text-sm font-semibold text-white">{title}</p>
      <div role="progressbar" aria-label="Estimated progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-primary transition-[width] duration-300 ease-linear" style={{ width: `${percent}%` }} />
      </div>
      <p className="font-mono text-[11px] text-gray-300">
        {clock(Math.floor(elapsed))} passed · {remaining > 0 ? `about ${clock(remaining)} left` : 'taking longer than usual'}
      </p>
      <p className="text-[10px] text-gray-500">Estimated time. It can take up to {LIMIT_SECONDS / 60} minutes.</p>
    </div>
  );
}
