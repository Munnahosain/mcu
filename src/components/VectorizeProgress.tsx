"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { pathToD, pieceCropBox, renderPieceCrop, type TracedIcon, type TraceSession } from "@/services/imageVectorizer";

export interface VectorizeProgressState {
  fileName: string;
  message: string;
  percent: number;
  done: number;
  total: number;
  /** Most recently traced icon, shown converting from pixels to vector. */
  icon?: TracedIcon;
}

/** One pixel → vector conversion; also the shortest time the dialog stays up. */
export const MORPH_MS = 2400;

const MORPH_CSS = `
.vm-raster { animation: vm-raster ${MORPH_MS}ms ease forwards; }
.vm-line { stroke-dasharray: 1; animation: vm-draw ${MORPH_MS}ms ease-in-out both, vm-line-out ${MORPH_MS}ms ease forwards; }
.vm-node { animation: vm-node ${MORPH_MS}ms ease both; }
.vm-final { animation: vm-final ${MORPH_MS}ms ease both; }
@keyframes vm-raster { 0%, 12% { opacity: 1 } 55% { opacity: .22 } 75%, 100% { opacity: 0 } }
@keyframes vm-draw { 0%, 10% { stroke-dashoffset: 1 } 58%, 100% { stroke-dashoffset: 0 } }
@keyframes vm-line-out { 0%, 68% { opacity: 1 } 88%, 100% { opacity: 0 } }
@keyframes vm-node { 0%, 40% { opacity: 0 } 55%, 72% { opacity: 1 } 90%, 100% { opacity: 0 } }
@keyframes vm-final { 0%, 62% { opacity: 0 } 85%, 100% { opacity: 1 } }
@media (prefers-reduced-motion: reduce) {
  .vm-raster, .vm-line, .vm-node { display: none; }
  .vm-final { animation: none; }
}
`;

/** The source pixels, with the real traced outline and anchor points drawn over them. */
function Morph({ session, icon }: { session: TraceSession; icon: TracedIcon }) {
  const piece = icon.sourcePiece ?? 0;
  const image = useMemo(() => renderPieceCrop(session, piece, 640), [session, piece]);
  const box = pieceCropBox(session, session.pieces[piece]);
  const unit = Math.max(box.width, box.height) / 260;
  const nodes = icon.paths.flatMap((p) => p.segments.filter((s) => s.args.length).map((s) => s.args.slice(-2))).slice(0, 400);

  return (
    <svg viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} className="h-full w-full" aria-hidden="true">
      <image className="vm-raster" href={image} x={box.x} y={box.y} width={box.width} height={box.height} />
      <g className="vm-final">
        {icon.paths.map((p, i) => (p.hasStroke
          ? <path key={i} d={pathToD(p)} fill="none" stroke={p.strokeColor} strokeWidth={p.strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
          : <path key={i} d={pathToD(p)} fill={p.fillColor} fillRule="evenodd" />))}
      </g>
      {icon.paths.map((p, i) => <path key={i} className="vm-line" d={pathToD(p)} pathLength={1} fill="none" stroke="#16c784" strokeWidth={unit * 1.4} />)}
      <g className="vm-node" fill="#fff" stroke="#16c784" strokeWidth={unit * 0.8}>
        {nodes.map(([x, y], i) => <rect key={i} x={x - unit * 1.8} y={y - unit * 1.8} width={unit * 3.6} height={unit * 3.6} />)}
      </g>
    </svg>
  );
}

export function VectorizeProgress({ session, state, hidden, onHide, onShow, onStop }: { session: TraceSession | null; state: VectorizeProgressState; hidden: boolean; onHide: () => void; onShow: () => void; onStop: () => void }) {
  // Tracing is often faster than the animation, so each icon plays in full
  // before the newest one takes its place.
  const latest = useRef(state.icon);
  const [shown, setShown] = useState(state.icon);
  useEffect(() => { latest.current = state.icon; }, [state.icon]);
  useEffect(() => {
    if (shown) return;
    const id = window.setTimeout(() => setShown(latest.current), 60);
    return () => window.clearTimeout(id);
  }, [shown, state.icon]);
  useEffect(() => {
    const id = window.setInterval(() => setShown(latest.current), MORPH_MS);
    return () => window.clearInterval(id);
  }, []);

  const bar = <span className="block h-1.5 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-primary transition-all" style={{ width: `${state.percent}%` }} /></span>;

  if (hidden) {
    return (
      <div className="fixed bottom-4 right-4 z-[90] flex items-center gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-3 shadow-2xl">
        <div className="w-40">
          <p className="mb-1.5 text-[13px] font-black text-foreground">Vectorizing · {state.percent}%</p>
          {bar}
        </div>
        <button type="button" onClick={onShow} className="rounded-lg border border-[var(--card-border)] px-2.5 py-1.5 text-[13px] font-bold text-foreground hover:border-primary">Show</button>
        <button type="button" onClick={onStop} className="rounded-lg bg-red-600 px-2.5 py-1.5 text-[13px] font-bold text-white hover:bg-red-500">Stop</button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Vectorizing icons">
      <style>{MORPH_CSS}</style>
      <div className="w-full max-w-sm rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 shadow-2xl">
        <div className="aspect-square overflow-hidden rounded-2xl bg-white p-6">
          {session && shown && <Morph key={shown.sourcePiece} session={session} icon={shown} />}
        </div>
        <div className="mt-4 mb-2 flex items-baseline justify-between text-[13px] font-bold">
          <span className="text-foreground">Vectorizing · {state.percent}%</span>
          <span className="font-mono text-[var(--text-secondary)]">{state.done} / {state.total}</span>
        </div>
        {bar}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={onHide} className="rounded-xl border border-[var(--card-border)] px-3 py-2.5 text-xs font-bold text-foreground hover:border-primary">Hide</button>
          <button type="button" onClick={onStop} className="rounded-xl bg-red-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-red-500">Stop</button>
        </div>
      </div>
    </div>
  );
}
