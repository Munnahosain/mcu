"use client";

import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import type { DashboardNavigationGroup } from "@/lib/dashboard-navigation";
import { openFromCard } from "@/lib/page-transition";
import { ToolArt } from "./art";
import "./zone.css";

/** Card colours, what each tool does and what comes out of it. */
const LOOK: Record<string, { from: string; to: string; about: string; feature: string; out: string; points: string[] }> = {
  "3d-icon-studio": { from: "#ffb02e", to: "#f0500f", about: "Turn an SVG into a lit 3D icon.", feature: "SVG to 3D", out: "PNG MP4 WebM", points: ["SVG upload", "Export resolution", "Copy layer style"] },
  "bg-remover": { from: "#ff5a4d", to: "#c4123f", about: "Cut the background out of a picture.", feature: "Offline · batch", out: "PNG", points: ["Works offline", "Many pictures at once", "Clean cut-outs"] },
  bento: { from: "#8a7bff", to: "#4a32d6", about: "Lay content out as a bento board.", feature: "Bento · logo grid", out: "Export-kit", points: ["Bento boards", "Logo grids", "Export kit"] },
  "grid-generator": { from: "#ff6fb5", to: "#d3207a", about: "Build layout grids and export them.", feature: "Layout grids", out: "SVG CSS", points: ["Layout grids", "Copy CSS Grid", "Copy SVG"] },
  palette: { from: "#2b3358", to: "#141a33", about: "Make and pick colour palettes.", feature: "Colours from a picture", out: "CSS JSON SVG", points: ["Pick from a picture", "CSS variables", "SVG swatches"] },
  "knit-studio": { from: "#2fe0c4", to: "#0a8f8a", about: "Design stitch charts for knitting.", feature: "Stitch charts", out: "PNG SVG", points: ["Stitch charts", "Mockup view", "PNG and SVG"] },
  typebox: { from: "#b06bff", to: "#6a24d9", about: "Set type and lettering live.", feature: "Brush with letters", out: "PNG SVG", points: ["Brush with letters", "Seamless tiles", "Undo strokes"] },
  ascii: { from: "#ffd42a", to: "#e38a00", about: "Turn images into raster and ASCII art.", feature: "Dither · halftone · ASCII", out: "PNG SVG TXT", points: ["Dither", "Halftone", "ASCII text"] },
  "aura-forge": { from: "#3fa9ff", to: "#5b2fe0", about: "Generate glowing aura artwork.", feature: "12 art styles", out: "PNG SVG MP4 GIF", points: ["12 art styles", "Still images", "Looping video"] },
  pressmark: { from: "#ff8a4c", to: "#e0343c", about: "Make die-cut vintage stickers.", feature: "Die-cut stickers", out: "PNG SVG", points: ["Background removal", "Sticker sheet", "Die-cut outline"] },
  "svg-motion": { from: "#ff5fa2", to: "#a3207f", about: "Animate SVG artwork and templates.", feature: "Prompt to animation", out: "MP4 WebM", points: ["Prompt to motion", "Templates", "Timeline"] },
  "shader-studio": { from: "#7c5cff", to: "#2a1a8f", about: "Play with live shader backgrounds.", feature: "Layered shaders", out: "Video PNG ZIP", points: ["Shader stack", "Ready styles", "Video export"] },
  "kinetic-fx": { from: "#22c7ff", to: "#1553d8", about: "Moving type and kinetic effects.", feature: "34 effects", out: "PNG MP4 GIF", points: ["34 effects", "Works on your picture", "Looping export"] },
  "map-studio": { from: "#3fe08a", to: "#0b8f6a", about: "Animated maps and data visuals.", feature: "3D globe · routes", out: "MP4 GIF PNG", points: ["3D globe", "Routes", "Data charts"] },
};
const FALLBACK = { from: "#64748b", to: "#1e293b", about: "", feature: "", out: "", points: [] as string[] };
const idOf = (href: string) => href.split("/").pop() ?? "";

// The card outline, 220 × 236. Side cards lean away from the middle.
const SHAPES = {
  front: "M38 10 C90 0 170 0 196 6 C214 10 222 22 218 44 L200 200 C197 224 184 234 160 234 L60 234 C36 234 22 224 19 200 L2 48 C-1 26 12 14 38 10 Z",
  left: "M46 6 C92 0 150 10 182 14 C204 17 212 30 214 52 L220 186 C221 214 208 230 182 232 L58 234 C30 235 16 222 13 196 L2 44 C0 20 18 8 46 6 Z",
  right: "M38 14 C70 10 128 0 174 6 C202 8 220 20 218 44 L207 196 C204 222 190 235 162 234 L38 232 C12 230 -1 214 0 186 L6 52 C8 30 16 17 38 14 Z",
};

function CardSurface({ shape, from, to }: { shape: string; from: string; to: string }) {
  const id = `surface-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return <svg className="zone-shape" viewBox="0 0 220 236" aria-hidden="true">
    <defs>
      <linearGradient id={`${id}-base`} x1="0" y1="0" x2="0.65" y2="1">
        <stop stopColor={from} /><stop offset="1" stopColor={to} />
      </linearGradient>
      <radialGradient id={`${id}-light`} cx="0.23" cy="0.02" r="0.9">
        <stop stopColor="#fff" stopOpacity=".32" /><stop offset=".48" stopColor="#fff" stopOpacity=".04" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={`${id}-reflection`} x1="0" y1="0" x2="1" y2="0.8">
        <stop stopColor="#fff" stopOpacity="0" /><stop offset=".32" stopColor="#fff" stopOpacity="0" />
        <stop offset=".42" stopColor="#fff" stopOpacity=".07" /><stop offset=".55" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="0.8" y2="1">
        <stop stopColor="#fff" stopOpacity=".65" /><stop offset=".35" stopColor="#fff" stopOpacity=".08" /><stop offset=".72" stopColor="#101528" stopOpacity=".12" /><stop offset="1" stopColor="#fff" stopOpacity=".25" />
      </linearGradient>
      <clipPath id={`${id}-clip`}><path d={shape} /></clipPath>
    </defs>
    <path d={shape} fill={`url(#${id}-base)`} />
    <g clipPath={`url(#${id}-clip)`}>
      <path d={shape} fill={`url(#${id}-light)`} />
      <path d={shape} fill={`url(#${id}-reflection)`} />
      {shape === SHAPES.front && Array.from({ length: 16 }, (_, i) => <circle key={i} cx={20 + ((i * 47) % 180)} cy={18 + ((i * 31) % 100)} r={i % 3 === 0 ? 1.3 : 0.7} fill="#fff" opacity=".22" />)}
      <path d={shape} fill="none" stroke={`url(#${id}-rim)`} strokeWidth="3" />
    </g>
  </svg>;
}

export default function ZoneCarousel({ group }: { group: DashboardNavigationGroup }) {
  const router = useRouter();
  const tools = group.children;
  const [at, setAt] = useState(() => Math.floor((tools.length - 1) / 2));
  // The row's size goes straight to the DOM, before the first paint, so it is never seen at the wrong size.
  const scale = useRef(1);
  const row = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; moved: boolean } | null>(null);
  const storageKey = `mcu_zone_${group.id}`;
  const front = tools[at];
  const look = LOOK[idOf(front.href)] ?? FALLBACK;

  // The front card grows into the tool it opens.
  const open = () => {
    const card = stage.current?.querySelector<HTMLElement>(".is-front .zone-card");
    if (!card) return router.push(front.href);
    router.prefetch(front.href);
    openFromCard(card, "linear-gradient(150deg, var(--s-surface-high), var(--s-surface-lowest))", () => router.push(front.href));
  };

  const go = (next: number) => {
    const index = Math.min(tools.length - 1, Math.max(0, next));
    setAt(index);
    try { sessionStorage.setItem(storageKey, String(index)); } catch { /* the row just starts in the middle */ }
  };

  // Come back to the tool that was in front last time.
  useLayoutEffect(() => {
    let saved = Number.NaN;
    try { saved = Number.parseInt(sessionStorage.getItem(storageKey) ?? "", 10); } catch { /* keep the middle */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- must land before the first paint
    if (saved >= 0 && saved < tools.length) setAt(saved);
  }, [storageKey, tools.length]);

  useLayoutEffect(() => {
    const box = stage.current!;
    const size = () => {
      scale.current = Math.min(1.15, Math.max(0.5, Math.min(box.clientWidth / 1100, box.clientHeight / 550)));
      row.current!.style.transform = `scale(${scale.current})`;
    };
    size();
    const fit = new ResizeObserver(size);
    fit.observe(box);
    // Cards only glide once they have been placed.
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => setReady(true)); });
    return () => { fit.disconnect(); cancelAnimationFrame(frame); };
  }, []);

  // The wheel moves the row sideways, one card for each notch or short swipe.
  useEffect(() => {
    const box = stage.current!;
    let travel = 0;
    let last = 0;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      travel += Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (Math.abs(travel) < 40 || event.timeStamp - last < 160) return;
      const step = Math.sign(travel);
      travel = 0;
      last = event.timeStamp;
      setAt((index) => {
        const next = Math.min(tools.length - 1, Math.max(0, index + step));
        try { sessionStorage.setItem(storageKey, String(next)); } catch { /* not remembered */ }
        return next;
      });
    };
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => box.removeEventListener("wheel", onWheel);
  }, [storageKey, tools.length]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || (event.target as HTMLElement).closest("input, textarea, select, [role=dialog]")) return;
      if (event.key === "ArrowLeft") go(at - 1);
      else if (event.key === "ArrowRight") go(at + 1);
      else if (event.key === "Enter" && event.target === document.body) open();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="zone" style={{ "--zone-from": look.from, "--zone-to": look.to } as CSSProperties}>
      {/* The tool in front, again, large and faint behind the lower half. */}
      <div className="zone-back" key={`back-${front.href}`} aria-hidden="true">
        <svg className="zone-swoosh" viewBox="0 0 600 300" preserveAspectRatio="none"><path d="M0 300C90 190 170 70 330 40C440 20 540 60 600 10V300Z" /></svg>
        <span><ToolArt id={idOf(front.href)} /></span>
      </div>

      <div
        ref={stage}
        className="zone-stage"
        data-ready={ready || undefined}
        aria-label={`${group.name} tools`}
        onPointerDown={(event) => { drag.current = { x: event.clientX, moved: false }; }}
        onPointerMove={(event) => {
          const from = drag.current;
          if (!from || Math.abs(event.clientX - from.x) < 70 * scale.current) return;
          go(at + (event.clientX < from.x ? 1 : -1));
          drag.current = { x: event.clientX, moved: true };
        }}
        onPointerUp={() => { setTimeout(() => { drag.current = null; }, 0); }}
        onPointerLeave={() => { drag.current = null; }}
      >
        <div className="zone-view">
        <div ref={row} className="zone-row">
          {tools.map((tool, index) => {
            const offset = index - at;
            const far = Math.abs(offset);
            const own = LOOK[idOf(tool.href)] ?? FALLBACK;
            const x = offset === 0 ? 0 : Math.sign(offset) * (296 + (far - 1) * 232);
            return (
              <div key={tool.href} className={`zone-slot${offset === 0 ? " is-front" : ""}`} style={{ transform: `translateX(${x}px) scale(${offset === 0 ? 1.26 : 1})`, opacity: far > 3 ? 0 : 1, pointerEvents: far > 3 ? "none" : undefined, zIndex: 20 - far }}>
                <Link
                  href={tool.href}
                  className="zone-card"
                  draggable={false}
                  aria-label={tool.name}
                  tabIndex={far > 2 ? -1 : 0}
                  onClick={(event) => {
                    // A side card comes to the front first; the front one opens.
                    if (offset !== 0 || drag.current?.moved) { event.preventDefault(); if (!drag.current?.moved) go(index); }
                    else if (!event.ctrlKey && !event.metaKey && !event.shiftKey) { event.preventDefault(); open(); }
                  }}
                >
                  <CardSurface shape={SHAPES[offset === 0 ? "front" : offset < 0 ? "left" : "right"]} from={offset === 0 ? "var(--s-surface-high)" : `color-mix(in srgb, ${own.from} 16%, var(--s-surface-low))`} to={offset === 0 ? "var(--s-surface-container)" : `color-mix(in srgb, ${own.to} 10%, var(--s-surface-lowest))`} />
                  <span className="zone-art"><ToolArt id={idOf(tool.href)} detailed={offset === 0} /></span>
                  <span className="zone-info">
                    <span className="zone-name">{tool.name}</span>
                    <span className="zone-feature">{own.feature}</span>
                    <span className="zone-out">{own.out.split(" ").map((format) => <span key={format}>{format.replace("-", " ")}</span>)}</span>
                  </span>
                </Link>
              </div>
            );
          })}
        </div>
        </div>
      </div>

      <div className="zone-about" key={front.href}>
        <div>
          <h2>{front.name}</h2>
          <p>{look.about}</p>
          <ul>{look.points.map((point) => <li key={point}>{point}</li>)}</ul>
        </div>
        <Link href={front.href} className="zone-open" onClick={(event) => { if (event.ctrlKey || event.metaKey || event.shiftKey) return; event.preventDefault(); open(); }}>Open</Link>
      </div>
    </div>
  );
}
