"use client";

// Frost that grows in from the edges of the screen, drawn as branching ice ferns.
import { useEffect, useRef } from "react";

type Segment = { x1: number; y1: number; x2: number; y2: number; width: number; alpha: number; born: number };

/** The same seed gives the same ice, so it does not change between two screens. */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function grow(width: number, height: number) {
  const next = random(7);
  const segments: Segment[] = [];
  const reach = Math.min(width, height) * 0.14;
  // A feather of ice: a curling spine with many fine barbs on both sides.
  const feather = (x: number, y: number, angle: number, length: number, thick: number, born: number, depth: number) => {
    const steps = Math.max(3, Math.round(length / 5));
    const curl = (next() - 0.5) * 0.09;
    for (let i = 0; i < steps; i++) {
      angle += curl + (next() - 0.5) * 0.16;
      const x2 = x + Math.cos(angle) * (length / steps);
      const y2 = y + Math.sin(angle) * (length / steps);
      const left = 1 - i / steps;
      const time = born + (i / steps) * (length / reach) * 0.7;
      segments.push({ x1: x, y1: y, x2, y2, width: thick * left + 0.25, alpha: (0.13 + left * 0.42) * (depth ? 1 : 0.8), born: time });
      if (depth) {
        for (const side of [-1, 1]) {
          if (next() > 0.3) feather(x2, y2, angle + side * (0.75 + next() * 0.35), length * left * (0.1 + next() * 0.24), thick * 0.5, time, depth - 1);
        }
      }
      x = x2;
      y = y2;
    }
  };
  // Ice starts in uneven patches along the rim, thickest in the corners.
  const around = 2 * (width + height);
  const rim = (at: number): [number, number, number] => {
    const p = ((at % around) + around) % around;
    if (p < width) return [p, -2, Math.PI / 2];
    if (p < width + height) return [width + 2, p - width, Math.PI];
    if (p < 2 * width + height) return [2 * width + height - p, height + 2, -Math.PI / 2];
    return [-2, around - p, 0];
  };
  const patch = (at: number, size: number, count: number) => {
    const born = next() * 0.5;
    for (let i = 0; i < count; i++) {
      const [x, y, inward] = rim(at + (next() - 0.5) * size * 0.8);
      feather(x, y, inward + (next() - 0.5) * 2.2, size * (0.25 + next() * next() * 0.9), 1.3, born + next() * 0.3, 1);
    }
  };
  for (let at = 0; at < around; at += 90 + next() * 150) patch(at, reach * (0.35 + next() * 0.65), 5);
  for (const corner of [0, width, width + height, 2 * width + height]) patch(corner, reach * 1.7, 11);
  return segments.sort((a, b) => a.born - b.born);
}

/** Tiny crystals that dust the glass near the rim. */
function dust(context: CanvasRenderingContext2D, width: number, height: number, ink: string) {
  const next = random(23);
  const count = Math.round((width + height) * 2.4);
  for (let i = 0; i < count; i++) {
    const deep = Math.pow(next(), 2.6) * Math.min(width, height) * 0.2;
    const along = next();
    const side = i % 4;
    const x = side < 2 ? along * width : side === 2 ? deep : width - deep;
    const y = side < 2 ? (side === 0 ? deep : height - deep) : along * height;
    context.fillStyle = `rgba(${ink}, ${0.1 + next() * 0.35})`;
    context.fillRect(x, y, 0.6 + next() * 1.1, 0.6 + next() * 1.1);
  }
}

/** `delay` in seconds before it starts to freeze; `frozen` shows it already grown. */
export function Frost({ delay = 0, frozen = false, onLight = false }: { delay?: number; frozen?: boolean; onLight?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const target = canvas.current!;
    const width = (target.width = target.clientWidth);
    const height = (target.height = target.clientHeight);
    const context = target.getContext("2d");
    if (!context || !width) return;
    const ink = onLight ? "70, 140, 215" : "226, 244, 255";
    const segments = grow(width, height);
    const still = frozen || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let drawn = 0;
    let dusted = false;
    let start = 0;
    let frame = 0;
    const paint = (now: number) => {
      start ||= now;
      const age = still ? Infinity : (now - start) / 1000 - delay;
      context.lineCap = "round";
      if (!dusted && age > 0.5) {
        dusted = true;
        dust(context, width, height, ink);
      }
      while (drawn < segments.length && segments[drawn].born <= age) {
        const s = segments[drawn++];
        context.strokeStyle = `rgba(${ink}, ${s.alpha})`;
        context.lineWidth = s.width;
        context.beginPath();
        context.moveTo(s.x1, s.y1);
        context.lineTo(s.x2, s.y2);
        context.stroke();
      }
      if (!dusted || drawn < segments.length) frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [delay, frozen, onLight]);
  return (
    <div aria-hidden className="pointer-events-none !absolute inset-0 overflow-hidden">
      {/* The misted rim of a cold window. */}
      <div className="cl-mist !absolute inset-0" style={{ animationDelay: `${delay}s` }} />
      <canvas ref={canvas} className="!absolute inset-0 h-full w-full" />
    </div>
  );
}
