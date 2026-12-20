import { Rng, buildPalette, makeRng, rand, clamp, f, Param } from "./core";
import { ENGINE_MAP } from "./engines";
import { TEMPLATE_MAP, defaultsFor, paramsFor } from "./templates";

export const ASPECTS = [
  { id: "16:9", w: 16, h: 9 },
  { id: "9:16", w: 9, h: 16 },
  { id: "1:1", w: 1, h: 1 },
  { id: "4:5", w: 4, h: 5 },
  { id: "3:2", w: 3, h: 2 },
] as const;
export type AspectId = (typeof ASPECTS)[number]["id"];

export function sizeFor(aspect: AspectId, longSide = 1600) {
  const a = ASPECTS.find((x) => x.id === aspect) ?? ASPECTS[0];
  return a.w >= a.h ? { w: longSide, h: Math.round((longSide * a.h) / a.w) } : { w: Math.round((longSide * a.w) / a.h), h: longSide };
}

export function renderSvg(templateId: string, values: Record<string, number>, seed: number, aspect: AspectId, longSide = 1600): string {
  const t = TEMPLATE_MAP[templateId];
  const engine = ENGINE_MAP[t.engine];
  const { w, h } = sizeFor(aspect, longSide);
  // Layout is generated at a fixed reference size, then scaled by viewBox, so PNG sizes stay identical in look.
  const ref = sizeFor(aspect, 1600);
  const v = { ...defaultsFor(templateId), ...values };
  const pal = buildPalette(v);
  const r = makeRng(seed);
  const id = `af${seed % 99991}`;
  const a = (v.angle * Math.PI) / 180;
  const x1 = 0.5 - Math.cos(a) / 2;
  const y1 = 0.5 - Math.sin(a) / 2;
  const x2 = 0.5 + Math.cos(a) / 2;
  const y2 = 0.5 + Math.sin(a) / 2;
  const content = engine.draw({ w: ref.w, h: ref.h, v, pal, r, id });
  const grain = v.grain > 0
    ? `<filter id="${id}n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="${seed % 1000}" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="${ref.w}" height="${ref.h}" filter="url(#${id}n)" opacity="${f((v.grain / 100) * 0.55)}" style="mix-blend-mode:overlay"/>`
    : "";
  const vig = v.vignette > 0
    ? `<radialGradient id="${id}v" cx="50%" cy="50%" r="75%"><stop offset="55%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity="${f((v.vignette / 100) * 0.75)}"/></radialGradient><rect width="${ref.w}" height="${ref.h}" fill="url(#${id}v)"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${ref.w} ${ref.h}" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="${id}bg" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}"><stop offset="0" stop-color="${pal.bg1}"/><stop offset="1" stop-color="${pal.bg2}"/></linearGradient><clipPath id="${id}c"><rect width="${ref.w}" height="${ref.h}"/></clipPath></defs><g clip-path="url(#${id}c)"><rect width="${ref.w}" height="${ref.h}" fill="url(#${id}bg)"/>${content}${vig}${grain}</g></svg>`;
}

export type RandomizeOptions = { lockColors?: boolean; lockLayout?: boolean };

/** Picks fresh values for every control inside its allowed range. */
export function randomizeValues(templateId: string, current: Record<string, number>, rnd: Rng, opts: RandomizeOptions = {}): Record<string, number> {
  const out = { ...current };
  const colorKeys = new Set(["hue", "harmony", "sat", "light"]);
  for (const p of paramsFor(templateId)) {
    if (opts.lockColors && colorKeys.has(p.key)) continue;
    if (opts.lockLayout && !colorKeys.has(p.key)) continue;
    out[p.key] = randomForParam(p, rnd, current[p.key]);
  }
  return out;
}

function randomForParam(p: Param, rnd: Rng, cur: number) {
  const span = p.max - p.min;
  let val: number;
  if (p.key === "hue") val = rand(rnd, 0, 360);
  else if (p.key === "harmony") val = Math.floor(rand(rnd, 0, 5));
  else if (p.key === "sat") val = rand(rnd, 45, 95);
  else if (p.key === "light") val = rnd() < 0.5 ? rand(rnd, 22, 42) : rand(rnd, 52, 78);
  else if (p.key === "grain") val = rand(rnd, 0, 55);
  else if (p.key === "vignette") val = rnd() < 0.6 ? 0 : rand(rnd, 10, 55);
  else if (p.key === "angle") val = rand(rnd, 0, 360);
  else {
    // Stay near the middle 80% of the range to avoid broken extremes, but vary a lot.
    val = p.min + span * rand(rnd, 0.22, 0.85);
    if (cur === undefined) val = p.def;
  }
  const stepped = Math.round(val / p.step) * p.step;
  return clamp(Math.round(stepped * 1000) / 1000, p.min, p.max);
}

export function signature(templateId: string, values: Record<string, number>, seed: number) {
  return `${templateId}:${seed}:${Object.keys(values).sort().map((k) => Math.round(values[k] * 10)).join(".")}`;
}
