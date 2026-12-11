'use client';

import { useEffect, useRef, useState } from 'react';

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

const SAMPLE = `<!doctype html>
<html>
<head>
<style>
  html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; background: #0b0d10; }
  .stage { position: absolute; inset: 0; }
  .glow { position: absolute; border-radius: 50%; filter: blur(60px); mix-blend-mode: screen; }
  h1 { position: absolute; left: 8%; bottom: 14%; font: 800 7vw system-ui; color: #fff; }
</style>
<script type="application/json" id="mcu-params">
  [{"key":"count","label":"Elements","min":10,"max":120,"step":1,"value":60},
   {"key":"glow","label":"Glow","min":0,"max":2,"step":0.05,"value":1}]
</script>
</head>
<body>
<div class="stage" id="stage"></div>
<h1 id="title">Motion</h1>
<script>
  const rand = MCU.rng(1234);
  const stage = document.getElementById('stage');
  const dots = Array.from({ length: 120 }, () => {
    const el = document.createElement('i');
    el.style.cssText = 'position:absolute;border-radius:50%;background:#ffd36a';
    stage.appendChild(el);
    return { el, x: rand(), y: rand(), r: 2 + rand() * 6, speed: 0.2 + rand() * 0.6 };
  });
  window.seek = function (t) {
    const n = Math.round(MCU.param('count', 60));
    dots.forEach((d, i) => {
      d.el.style.display = i < n ? 'block' : 'none';
      const y = (d.y - t * d.speed * 0.1 + 1) % 1;
      d.el.style.left = d.x * 100 + 'vw';
      d.el.style.top = y * 100 + 'vh';
      d.el.style.width = d.el.style.height = d.r + 'px';
      d.el.style.opacity = MCU.wave(t, 3, d.x) * 0.4 + 0.6;
    });
    const k = MCU.tween(t, 0.2, 1.2, MCU.ease.outExpo);
    document.getElementById('title').style.transform = 'translateY(' + (1 - k) * 60 + 'px)';
  };
</script>
</body>
</html>
`;

/** Shows the scene code being written. While the AI works it types a sample; once the real code arrives it types that, then calls onDone. */
export function CodeWriter({ estimate, title, code, onDone }: { estimate: number; title: string; code?: string; onDone?: () => void }) {
  const [elapsed, setElapsed] = useState(0);
  const [count, setCount] = useState(0);
  const source = code ?? SAMPLE;
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => { setCount(0); }, [code]);
  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed((Date.now() - started) / 1000), 500);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    // The real code is revealed in about 2.5 seconds however long it is; the sample types at a calm pace and loops.
    const step = code ? Math.max(8, Math.ceil(code.length / 150)) : 5;
    const timer = window.setInterval(() => {
      setCount((value) => {
        if (value >= source.length) {
          if (code) { window.clearInterval(timer); window.setTimeout(() => done.current?.(), 500); return value; }
          return 0;
        }
        return Math.min(source.length, value + step);
      });
    }, 16);
    return () => window.clearInterval(timer);
  }, [source, code]);

  const lines = source.slice(0, count).split('\n');
  const shown = lines.slice(-18);
  const first = lines.length - shown.length + 1;
  const remaining = Math.ceil(estimate - elapsed);
  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-[#0b0d10] text-left">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
        <span role="status" className="text-xs font-semibold text-white">{code ? 'Scene ready, starting preview…' : title}</span>
        <span className="font-mono text-[10px] text-gray-400">{code ? 'scene.html' : `${clock(Math.floor(elapsed))} passed${remaining > 0 ? ` · about ${clock(remaining)} left` : ' · taking longer than usual'}`}</span>
      </div>
      <pre aria-hidden="true" className="m-0 min-h-0 flex-1 overflow-hidden px-4 py-3 font-mono text-[11px] leading-5 text-emerald-300/90">
        {shown.map((line, index) => <div key={first + index} className="whitespace-pre"><span className="mr-3 inline-block w-6 select-none text-right text-gray-600">{first + index}</span>{line}{index === shown.length - 1 && <span className="ml-px inline-block h-3.5 w-1.5 translate-y-0.5 animate-pulse bg-emerald-300" />}</div>)}
      </pre>
    </div>
  );
}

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
