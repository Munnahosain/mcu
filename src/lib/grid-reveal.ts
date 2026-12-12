// Animated "grid reveal": draws the construction layers one after another and
// fades the logo in. Frames are plain SVG strings so they can be previewed live
// and encoded to GIF / MP4.

import {
  type Construction,
  type ParsedLogo,
  type RenderOptions,
  renderConstructionSvg,
  constructionView,
  svgToDataUrl,
} from "@/lib/logo-construction/engine";

export interface RevealPlan {
  svg: string;                 // static, fully drawn construction (source for every frame)
  view: { x: number; y: number; w: number; h: number };
  background: string | null;
}

export type RevealPresetId = "classic" | "blueprint" | "radial" | "wipe" | "pop" | "analyze" | "cascade";
type Win = [number, number];
type LogoFx = "fade" | "wipe" | "radial" | "pop" | "rise" | "none";

interface RevealPreset {
  label: string;
  grid: Win; diag: Win; circ: Win; outl: Win; pts: Win; fill: Win;
  logoFx: LogoFx;
  /** fade the construction guides away at the end, leaving the finished logo */
  settle: number;
  /** circles draw from their centre outwards (scale) instead of along the stroke */
  circlesGrow?: boolean;
}

export const REVEAL_PRESETS: Record<RevealPresetId, RevealPreset> = {
  classic:   { label: "Classic",   grid: [0, 0.28],    diag: [0.14, 0.36], circ: [0.28, 0.56], outl: [0.5, 0.76],  pts: [0.7, 0.86],  fill: [0.8, 1],    logoFx: "fade",   settle: 0 },
  blueprint: { label: "Blueprint", grid: [0, 0.3],     diag: [0.2, 0.42],  circ: [0.18, 0.55], outl: [0.45, 0.7],  pts: [0.6, 0.75],  fill: [0.62, 0.9], logoFx: "wipe",   settle: 0.7, circlesGrow: true },
  radial:    { label: "Radial",    grid: [0, 0.22],    diag: [0.1, 0.3],   circ: [0.15, 0.5],  outl: [0.4, 0.62],  pts: [0.55, 0.7],  fill: [0.55, 0.95], logoFx: "radial", settle: 0.85, circlesGrow: true },
  wipe:      { label: "Scan wipe", grid: [0, 0.35],    diag: [0.25, 0.45], circ: [0.3, 0.55], outl: [0.5, 0.7],   pts: [0.65, 0.8],  fill: [0.45, 0.95], logoFx: "wipe",   settle: 0.9 },
  pop:       { label: "Pop",       grid: [0.3, 0.55],  diag: [0.4, 0.6],   circ: [0.45, 0.7],  outl: [0.6, 0.8],   pts: [0.75, 0.9],  fill: [0, 0.3],    logoFx: "pop",    settle: 0.6 },
  analyze:   { label: "Analyze",   grid: [0.3, 0.55],  diag: [0.42, 0.62], circ: [0.45, 0.72], outl: [0.62, 0.85], pts: [0.78, 0.95], fill: [0, 0.22],   logoFx: "none",   settle: 0 },
  cascade:   { label: "Cascade",   grid: [0, 0.18],    diag: [0.2, 0.36],  circ: [0.38, 0.54], outl: [0.56, 0.72], pts: [0.72, 0.84], fill: [0.78, 1],   logoFx: "rise",   settle: 0.5 },
};

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const seg = (t: number, [a, b]: Win) => ease(clamp((t - a) / (b - a)));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const backOut = (t: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

export function planReveal(parsed: ParsedLogo, con: Construction, render: RenderOptions): RevealPlan {
  const opts: RenderOptions = {
    ...render,
    logoDisplay: "filled",
    layers: { ...render.layers, clearspace: false },
  };
  const svg = renderConstructionSvg(parsed, con, opts);
  const v = constructionView(parsed, opts);
  const bg = opts.background === "transparent" ? null : opts.style === "pencil" ? (opts.background === "dark" ? "#1B1A18" : "#F3EFE6") : opts.background === "dark" ? "#0F1115" : "#FFFFFF";
  return { svg, view: { x: v.x, y: v.y, w: v.w, h: v.h }, background: bg };
}

/** SVG string for the frame at progress t (0..1). */
export function revealFrame(plan: RevealPlan, t: number, presetId: RevealPresetId = "classic"): string {
  const P = REVEAL_PRESETS[presetId];
  const drawn = (p: number, extra = "") => ` pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="${(1 - p).toFixed(4)}"${extra}`;
  const grid = seg(t, P.grid);
  const diag = seg(t, P.diag);
  const circ = seg(t, P.circ);
  const outl = seg(t, P.outl);
  const pts = seg(t, P.pts);
  const fill = seg(t, P.fill);
  // guides fade away once the logo is complete (settle = how far they fade)
  const go = 1 - P.settle * seg(t, [0.9, 1]);
  const { x, y, w, h } = plan.view;
  const cx = x + w / 2;
  const cy = y + h / 2;

  return plan.svg.replace(/<g id="(Gridlines|Diagonals|Circles|Outlines|Handles|Anchors|Logo)( sketch)?"([^>]*)>([\s\S]*?)<\/g>/g, (_m, name: string, sk: string | undefined, attrs: string, inner: string) => {
    let body = inner;
    let a = attrs;
    const fade = (p: number) => `<g id="${name}${sk ?? ""}"${a} style="opacity:${(p * go).toFixed(3)}">${body}</g>`;
    switch (name) {
      case "Gridlines":
        body = body.replace(/<line /g, `<line${drawn(grid)} `);
        return `<g id="${name}${sk ?? ""}"${a} style="opacity:${go.toFixed(3)}">${body}</g>`;
      case "Circles": {
        if (P.circlesGrow) {
          // scale each circle outwards from its centre
          body = body.replace(/<circle ([^>]*)>/g, (tag, at: string) => {
            if (at.includes('stroke="none"')) return tag;
            const m = /cx="([-\d.]+)"[^>]*cy="([-\d.]+)"/.exec(at);
            if (!m) return tag;
            const k = Math.max(0.0001, circ);
            return `<g transform="translate(${m[1]} ${m[2]}) scale(${k.toFixed(4)}) translate(${-Number(m[1])} ${-Number(m[2])})"><circle ${at}></circle></g>`;
          });
          return `<g id="${name}${sk ?? ""}"${a} style="opacity:${(circ > 0 ? go : 0).toFixed(3)}">${body}</g>`;
        }
        body = body.replace(/<circle [^>]*>/g, (tag) => (tag.includes('stroke="none"') ? tag : tag.replace("<circle ", `<circle${drawn(circ)} `)));
        return `<g id="${name}${sk ?? ""}"${a} style="opacity:${(circ > 0 ? go : 0).toFixed(3)}">${body}</g>`;
      }
      case "Outlines":
        body = body.replace(/<path /g, `<path${drawn(outl)} `);
        return `<g id="${name}${sk ?? ""}"${a} style="opacity:${go.toFixed(3)}">${body}</g>`;
      case "Diagonals":
        return fade(diag);
      case "Handles":
      case "Anchors":
        return fade(pts);
      case "Logo": {
        a = a.replace(/opacity="[^"]*"/, "");
        switch (P.logoFx) {
          case "wipe": {
            const clip = `<clipPath id="rv-clip"><rect x="${x}" y="${y}" width="${(w * fill).toFixed(2)}" height="${h}"/></clipPath>`;
            return `<g id="Logo"${a} clip-path="url(#rv-clip)">${clip}${body}</g>`;
          }
          case "radial": {
            const r = (Math.hypot(w, h) / 2) * fill;
            const clip = `<clipPath id="rv-clip"><circle cx="${cx}" cy="${cy}" r="${r.toFixed(2)}"/></clipPath>`;
            return `<g id="Logo"${a} clip-path="url(#rv-clip)">${clip}${body}</g>`;
          }
          case "pop": {
            const raw = clamp((t - P.fill[0]) / (P.fill[1] - P.fill[0]));
            const k = 0.55 + 0.45 * backOut(raw);
            return `<g transform="translate(${cx} ${cy}) scale(${k.toFixed(4)}) translate(${-cx} ${-cy})"><g id="Logo"${a} style="opacity:${easeOut(raw).toFixed(3)}">${body}</g></g>`;
          }
          case "rise": {
            const dy = (1 - fill) * h * 0.12;
            return `<g transform="translate(0 ${dy.toFixed(2)})"><g id="Logo"${a} style="opacity:${fill.toFixed(3)}">${body}</g></g>`;
          }
          case "none":
            return `<g id="Logo"${a} style="opacity:${fill.toFixed(3)}">${body}</g>`;
          default:
            return `<g id="Logo"${a} style="opacity:${fill.toFixed(3)}">${body}</g>`;
        }
      }
    }
    return _m;
  });
}

export const frameDataUrl = (plan: RevealPlan, t: number, presetId: RevealPresetId = "classic") => svgToDataUrl(revealFrame(plan, t, presetId));
