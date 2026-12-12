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
  view: { w: number; h: number };
  background: string | null;
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const seg = (t: number, a: number, b: number) => ease(clamp((t - a) / (b - a)));

export function planReveal(parsed: ParsedLogo, con: Construction, render: RenderOptions): RevealPlan {
  const opts: RenderOptions = {
    ...render,
    logoDisplay: "filled",
    layers: { ...render.layers, clearspace: false },
  };
  const svg = renderConstructionSvg(parsed, con, opts);
  const v = constructionView(parsed, opts);
  const bg = opts.background === "transparent" ? null : opts.style === "pencil" ? (opts.background === "dark" ? "#1B1A18" : "#F3EFE6") : opts.background === "dark" ? "#0F1115" : "#FFFFFF";
  return { svg, view: { w: v.w, h: v.h }, background: bg };
}

/** SVG string for the frame at progress t (0..1). */
export function revealFrame(plan: RevealPlan, t: number): string {
  const drawn = (p: number, extra = "") => ` pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="${(1 - p).toFixed(4)}"${extra}`;
  const grid = seg(t, 0.0, 0.28);
  const diag = seg(t, 0.14, 0.36);
  const circ = seg(t, 0.28, 0.56);
  const outl = seg(t, 0.5, 0.76);
  const pts = seg(t, 0.7, 0.86);
  const fill = seg(t, 0.8, 1.0);

  return plan.svg.replace(/<g id="(Gridlines|Diagonals|Circles|Outlines|Handles|Anchors|Logo)( sketch)?"([^>]*)>([\s\S]*?)<\/g>/g, (_m, name: string, sk: string | undefined, attrs: string, inner: string) => {
    let body = inner;
    let a = attrs;
    const fade = (p: number) => `<g id="${name}${sk ?? ""}"${a} style="opacity:${p.toFixed(3)}">${body}</g>`;
    switch (name) {
      case "Gridlines":
        body = body.replace(/<line /g, `<line${drawn(grid)} `);
        return `<g id="${name}${sk ?? ""}"${a}>${body}</g>`;
      case "Circles":
        body = body.replace(/<circle [^>]*>/g, (tag) => (tag.includes('stroke="none"') ? tag : tag.replace("<circle ", `<circle${drawn(circ)} `)));
        return `<g id="${name}${sk ?? ""}"${a} style="opacity:${circ > 0 ? 1 : 0}">${body}</g>`;
      case "Outlines":
        body = body.replace(/<path /g, `<path${drawn(outl)} `);
        return `<g id="${name}${sk ?? ""}"${a}>${body}</g>`;
      case "Diagonals":
        return fade(diag);
      case "Handles":
      case "Anchors":
        return fade(pts);
      case "Logo": {
        a = a.replace(/opacity="[^"]*"/, "");
        return `<g id="Logo"${a} style="opacity:${fill.toFixed(3)}">${body}</g>`;
      }
    }
    return _m;
  });
}

export const frameDataUrl = (plan: RevealPlan, t: number) => svgToDataUrl(revealFrame(plan, t));
