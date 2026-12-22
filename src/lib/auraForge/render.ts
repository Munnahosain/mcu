import { Rng, buildPalette, makeRng, rand, clamp, f, Param, Palette } from "./core";
import { ENGINE_MAP } from "./engines";
import { TEMPLATE_MAP, defaultsFor, paramsFor } from "./templates";
import { PALETTE_MAP } from "./palettes";

/* ---------------------------------------------------------------- sizes */
export const ASPECTS = [
  { id: "16:9", w: 16, h: 9 },
  { id: "9:16", w: 9, h: 16 },
  { id: "1:1", w: 1, h: 1 },
  { id: "4:5", w: 4, h: 5 },
  { id: "3:2", w: 3, h: 2 },
] as const;
export type AspectId = (typeof ASPECTS)[number]["id"];

export const SIZE_PRESETS = [
  { id: "desktop", label: "Desktop wallpaper", w: 1920, h: 1080 },
  { id: "desktop4k", label: "Desktop 4K", w: 3840, h: 2160 },
  { id: "phone", label: "Phone wallpaper", w: 1170, h: 2532 },
  { id: "story", label: "Story / Reel", w: 1080, h: 1920 },
  { id: "ig", label: "Instagram post", w: 1080, h: 1350 },
  { id: "square", label: "Square post", w: 1080, h: 1080 },
  { id: "yt", label: "YouTube banner", w: 2560, h: 1440 },
  { id: "thumb", label: "Thumbnail", w: 1280, h: 720 },
  { id: "x", label: "X / Twitter header", w: 1500, h: 500 },
  { id: "li", label: "LinkedIn banner", w: 1584, h: 396 },
  { id: "fb", label: "Facebook cover", w: 1640, h: 624 },
  { id: "a4", label: "A4 print 300dpi", w: 2480, h: 3508 },
] as const;

export const MIN_SIDE = 64;
export const MAX_SIDE = 8000;
export const clampSide = (n: number) => clamp(Math.round(Number.isFinite(n) ? n : 1920), MIN_SIDE, MAX_SIDE);

export function sizeFor(aspect: AspectId, longSide = 1600) {
  const a = ASPECTS.find((x) => x.id === aspect) ?? ASPECTS[0];
  return a.w >= a.h ? { w: longSide, h: Math.round((longSide * a.h) / a.w) } : { w: Math.round((longSide * a.w) / a.h), h: longSide };
}

/** Re-scales width/height so the long side equals `longSide`, keeping the ratio. */
export function scaleToLong(w: number, h: number, longSide: number) {
  const k = longSide / Math.max(w, h);
  return { w: clampSide(w * k), h: clampSide(h * k) };
}

/** Layout is generated at a fixed reference size (long side 1600) and scaled with the viewBox. */
export function refSize(w: number, h: number) {
  const k = 1600 / Math.max(w, h);
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

/* --------------------------------------------------------------- design */
export type Pos = "tl" | "tc" | "tr" | "ml" | "mc" | "mr" | "bl" | "bc" | "br";
export const POSITIONS: Pos[] = ["tl", "tc", "tr", "ml", "mc", "mr", "bl", "bc", "br"];
export type Blend = "normal" | "overlay" | "soft-light" | "multiply" | "screen";
export const BLENDS: { id: Blend; label: string }[] = [
  { id: "normal", label: "Normal" },
  { id: "overlay", label: "Overlay" },
  { id: "soft-light", label: "Soft" },
  { id: "multiply", label: "Multiply" },
  { id: "screen", label: "Screen" },
];
export type FontId = "sans" | "serif" | "mono" | "display";
export const FONTS: { id: FontId; label: string; stack: string }[] = [
  { id: "sans", label: "Sans", stack: "Inter, 'Segoe UI', Helvetica, Arial, sans-serif" },
  { id: "serif", label: "Serif", stack: "Georgia, 'Times New Roman', serif" },
  { id: "mono", label: "Mono", stack: "'SFMono-Regular', Menlo, Consolas, monospace" },
  { id: "display", label: "Display", stack: "Impact, 'Arial Black', 'Helvetica Neue', sans-serif" },
];
export type MotionType = "none" | "drift" | "sway" | "breathe" | "hue" | "flow";
export const MOTIONS: { id: MotionType; label: string }[] = [
  { id: "none", label: "None" },
  { id: "drift", label: "Drift" },
  { id: "sway", label: "Sway" },
  { id: "breathe", label: "Breathe" },
  { id: "hue", label: "Hue" },
  { id: "flow", label: "Flow" },
];

export type TextCfg = { on: boolean; title: string; sub: string; size: number; pos: Pos; weight: number; font: FontId; color: string; opacity: number; shadow: number };
export type LogoCfg = { src: string | null; ratio: number; size: number; pos: Pos; opacity: number };
export type MixCfg = { templateId: string | null; opacity: number; blend: Blend };
export type MotionCfg = { type: MotionType; seconds: number; amount: number };

export type ToneCfg = { brightness: number; contrast: number; saturation: number; blur: number };
export type LightCfg = { on: boolean; x: number; y: number; size: number; intensity: number; color: string; blend: "screen" | "soft-light" | "overlay" };
export type FrameCfg = { on: boolean; inset: number; width: number; radius: number; opacity: number };
export type DepthCfg = { bevel: number; shadow: number };
export const DEFAULT_DEPTH: DepthCfg = { bevel: 0, shadow: 0 };
/** Flat-shape engines get a soft bevel and shadow by default so they read as material, not clip-art. */
const DEPTH_BY_ENGINE: Record<string, DepthCfg> = {
  tiles: { bevel: 40, shadow: 30 }, stripes: { bevel: 35, shadow: 35 }, confetti: { bevel: 40, shadow: 40 }, voronoi: { bevel: 30, shadow: 20 },
  zigzag: { bevel: 35, shadow: 35 }, isometric: { bevel: 0, shadow: 25 }, dots: { bevel: 30, shadow: 25 }, swirl: { bevel: 35, shadow: 30 }, liquid: { bevel: 30, shadow: 35 },
};
export const DEFAULT_TONE: ToneCfg = { brightness: 100, contrast: 100, saturation: 100, blur: 0 };
export const DEFAULT_LIGHT: LightCfg = { on: false, x: 30, y: 25, size: 70, intensity: 45, color: "auto", blend: "screen" };
export const DEFAULT_FRAME: FrameCfg = { on: false, inset: 4, width: 1.5, radius: 2, opacity: 55 };

export type Design = {
  templateId: string;
  values: Record<string, number>;
  seed: number;
  colors: string[] | null;
  bg: [string, string] | null;
  paletteId: string | null;
  tone: ToneCfg;
  light: LightCfg;
  frame: FrameCfg;
  depth: DepthCfg;
  mix: MixCfg;
  text: TextCfg;
  logo: LogoCfg;
  motion: MotionCfg;
  transparent: boolean;
};

export const DEFAULT_TEXT: TextCfg = { on: false, title: "Your title", sub: "", size: 9, pos: "mc", weight: 700, font: "sans", color: "auto", opacity: 100, shadow: 0 };
export const DEFAULT_LOGO: LogoCfg = { src: null, ratio: 1, size: 14, pos: "bc", opacity: 100 };
export const DEFAULT_MIX: MixCfg = { templateId: null, opacity: 55, blend: "overlay" };
export const DEFAULT_MOTION: MotionCfg = { type: "none", seconds: 10, amount: 60 };

export function applyPalette(d: Design, paletteId: string | null): Design {
  const pal = paletteId ? PALETTE_MAP[paletteId] : null;
  return pal ? { ...d, colors: [...pal.colors], bg: [pal.bg[0], pal.bg[1]], paletteId } : { ...d, colors: null, bg: null, paletteId: null };
}

export function designFor(templateId: string, seed = 20260101): Design {
  const pal = TEMPLATE_MAP[templateId]?.palette ? PALETTE_MAP[TEMPLATE_MAP[templateId].palette as string] : null;
  return {
    templateId,
    values: defaultsFor(templateId),
    seed,
    colors: pal ? [...pal.colors] : null,
    bg: pal ? [pal.bg[0], pal.bg[1]] : null,
    paletteId: pal ? pal.id : null,
    tone: TEMPLATE_MAP[templateId]?.premium ? { ...DEFAULT_TONE } : { ...DEFAULT_TONE, saturation: 92, contrast: 104 },
    light: TEMPLATE_MAP[templateId]?.premium ? { ...DEFAULT_LIGHT } : { ...DEFAULT_LIGHT, on: true, x: 28, y: 18, size: 95, intensity: 30, blend: "soft-light" },
    frame: { ...DEFAULT_FRAME },
    depth: TEMPLATE_MAP[templateId]?.premium ? { ...DEFAULT_DEPTH } : { ...(DEPTH_BY_ENGINE[TEMPLATE_MAP[templateId]?.engine] ?? DEFAULT_DEPTH) },
    mix: { ...DEFAULT_MIX },
    text: { ...DEFAULT_TEXT },
    logo: { ...DEFAULT_LOGO },
    motion: { ...DEFAULT_MOTION },
    transparent: false,
  };
}

/* --------------------------------------------------------------- motion */
type Pose = { tx: number; ty: number; rot: number; scale: number; hue: number };

function coverScale(w: number, h: number, deg: number) {
  const a = (Math.abs(deg) * Math.PI) / 180;
  const need = Math.max((w * Math.cos(a) + h * Math.sin(a)) / w, (w * Math.sin(a) + h * Math.cos(a)) / h);
  return Math.max(1, need);
}

/** Pose of a layer at time t (seconds). `dir` flips the movement for the second layer. */
export function poseAt(m: MotionCfg, t: number, w: number, h: number, dir: 1 | -1 = 1): Pose {
  const a = m.amount / 100;
  const ph = ((Math.PI * 2) * t) / Math.max(0.5, m.seconds) + (dir === -1 ? Math.PI / 2 : 0);
  const pose: Pose = { tx: 0, ty: 0, rot: 0, scale: 1, hue: 0 };
  const kDrift = m.type === "drift" ? 1 : m.type === "flow" ? 0.7 : 0;
  const kBreathe = m.type === "breathe" ? 1 : m.type === "flow" ? 0.7 : 0;
  const kSway = m.type === "sway" ? 1 : m.type === "flow" ? 0.35 : 0;
  pose.tx = Math.sin(ph) * 0.06 * a * kDrift * w * dir;
  pose.ty = Math.cos(ph) * 0.06 * a * kDrift * h * dir;
  pose.rot = Math.sin(ph) * 14 * a * kSway * dir;
  pose.hue = m.type === "hue" ? Math.sin(ph) * 140 * a : m.type === "flow" ? Math.sin(ph) * 40 * a : 0;
  // Constant oversize so moving content never reveals the canvas edge, plus the breathing zoom.
  const cover = coverScale(w, h, 14 * a * kSway) * (1 + 2 * 0.06 * a * kDrift);
  pose.scale = cover * (1 + 0.14 * a * kBreathe * (0.5 - 0.5 * Math.cos(ph)));
  return pose;
}

const SAMPLES = 48;

/** Wraps layer markup in static or SMIL-animated transforms. */
function moveLayer(markup: string, m: MotionCfg, w: number, h: number, id: string, dir: 1 | -1, mode: "static" | "smil", t: number): string {
  if (m.type === "none") return markup;
  const cx = w / 2;
  const cy = h / 2;
  const hueId = `${id}h`;
  if (mode === "static") {
    const p = poseAt(m, t, w, h, dir);
    const hue = Math.abs(p.hue) > 0.5 ? `<defs><filter id="${hueId}" color-interpolation-filters="sRGB"><feColorMatrix type="hueRotate" values="${f(p.hue)}"/></filter></defs>` : "";
    return `${hue}<g${hue ? ` filter="url(#${hueId})"` : ""}><g transform="translate(${f(cx + p.tx)} ${f(cy + p.ty)}) rotate(${f(p.rot)}) scale(${f(p.scale)}) translate(${f(-cx)} ${f(-cy)})">${markup}</g></g>`;
  }
  const dur = `${f(m.seconds)}s`;
  const poses: Pose[] = [];
  for (let i = 0; i <= SAMPLES; i += 1) poses.push(poseAt(m, (i / SAMPLES) * m.seconds, w, h, dir));
  const anim = (type: string, vals: string[]) => `<animateTransform attributeName="transform" type="${type}" values="${vals.join(";")}" dur="${dur}" repeatCount="indefinite"/>`;
  const moves = poses.some((p) => Math.abs(p.tx) + Math.abs(p.ty) > 0.01);
  const turns = poses.some((p) => Math.abs(p.rot) > 0.01);
  const zooms = poses.some((p) => Math.abs(p.scale - 1) > 0.0005);
  const hues = poses.some((p) => Math.abs(p.hue) > 0.5);
  let inner = markup;
  inner = `<g transform="translate(${f(-cx)} ${f(-cy)})">${inner}</g>`;
  inner = `<g>${zooms ? anim("scale", poses.map((p) => String(f(p.scale * 1000) / 1000))) : ""}${inner}</g>`;
  inner = `<g>${turns ? anim("rotate", poses.map((p) => String(f(p.rot)))) : ""}${inner}</g>`;
  inner = `<g transform="translate(${f(cx)} ${f(cy)})">${inner}</g>`;
  inner = `<g>${moves ? anim("translate", poses.map((p) => `${f(p.tx)} ${f(p.ty)}`)) : ""}${inner}</g>`;
  if (!hues) return inner;
  const hueDef = `<defs><filter id="${hueId}" color-interpolation-filters="sRGB"><feColorMatrix type="hueRotate" values="0"><animate attributeName="values" values="${poses.map((p) => f(p.hue)).join(";")}" dur="${dur}" repeatCount="indefinite"/></feColorMatrix></filter></defs>`;
  return `${hueDef}<g filter="url(#${hueId})">${inner}</g>`;
}

/* ------------------------------------------------------------ rendering */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function gridXY(pos: Pos, w: number, h: number, margin: number) {
  const col = pos[1] === "l" ? 0 : pos[1] === "c" ? 1 : 2;
  const row = pos[0] === "t" ? 0 : pos[0] === "m" ? 1 : 2;
  return { col, row, x: col === 0 ? margin : col === 1 ? w / 2 : w - margin, anchor: col === 0 ? "start" : col === 1 ? "middle" : "end" };
}

function textMarkup(t: TextCfg, pal: Palette, w: number, h: number, id: string) {
  if (!t.on || (!t.title.trim() && !t.sub.trim())) return "";
  const m = Math.min(w, h);
  const margin = m * 0.07;
  const font = FONTS.find((x) => x.id === t.font) ?? FONTS[0];
  let fs = (t.size / 100) * m * 1.15;
  const longest = Math.max(t.title.length * 0.6, 1);
  if (longest * fs > w * 0.86) fs = (w * 0.86) / longest;
  const fs2 = fs * 0.36;
  const hasSub = t.sub.trim().length > 0;
  const hasTitle = t.title.trim().length > 0;
  const gap = fs * 0.28;
  const blockH = (hasTitle ? fs : 0) + (hasSub ? (hasTitle ? gap : 0) + fs2 : 0);
  const g = gridXY(t.pos, w, h, margin);
  const top = g.row === 0 ? margin : g.row === 1 ? h / 2 - blockH / 2 : h - margin - blockH;
  const colr = /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : pal.ink;
  const shadow = t.shadow > 0 ? `<defs><filter id="${id}t" x="-20%" y="-30%" width="140%" height="180%"><feDropShadow dx="0" dy="${f(fs * 0.03)}" stdDeviation="${f(t.shadow * fs * 0.012)}" flood-color="#000" flood-opacity="0.4"/></filter></defs>` : "";
  let out = `${shadow}<g font-family="${esc(font.stack)}" fill="${colr}" opacity="${t.opacity / 100}" text-anchor="${g.anchor}"${t.shadow > 0 ? ` filter="url(#${id}t)"` : ""}>`;
  let y = top;
  if (hasTitle) {
    out += `<text x="${f(g.x)}" y="${f(y + fs * 0.82)}" font-size="${f(fs)}" font-weight="${t.weight}" letter-spacing="${f(-fs * 0.015)}">${esc(t.title)}</text>`;
    y += fs + gap;
  }
  if (hasSub) out += `<text x="${f(g.x)}" y="${f(y + fs2 * 0.82)}" font-size="${f(fs2)}" font-weight="${Math.max(300, t.weight - 200)}" opacity="0.82">${esc(t.sub)}</text>`;
  return out + "</g>";
}

function logoMarkup(l: LogoCfg, w: number, h: number) {
  if (!l.src) return "";
  const margin = Math.min(w, h) * 0.07;
  let lw = (l.size / 100) * w;
  let lh = lw / Math.max(0.05, l.ratio);
  if (lh > h * 0.5) {
    lh = h * 0.5;
    lw = lh * l.ratio;
  }
  const g = gridXY(l.pos, w, h, margin);
  const x = g.col === 0 ? margin : g.col === 1 ? (w - lw) / 2 : w - margin - lw;
  const y = g.row === 0 ? margin : g.row === 1 ? (h - lh) / 2 : h - margin - lh;
  return `<image href="${esc(l.src)}" x="${f(x)}" y="${f(y)}" width="${f(lw)}" height="${f(lh)}" opacity="${l.opacity / 100}" preserveAspectRatio="xMidYMid meet"/>`;
}

export type RenderOpts = { mode?: "static" | "smil"; t?: number; transparent?: boolean };

/**
 * Generates the layer markup once and returns a function that composes SVG for any time/mode.
 * Video and GIF export call the returned function for every frame, so engines run only once.
 */
export function createRenderer(d: Design, width: number, height: number): (opts?: RenderOpts) => string {
  const tpl = TEMPLATE_MAP[d.templateId];
  const engine = ENGINE_MAP[tpl.engine];
  const ref = refSize(width, height);
  const v = { ...defaultsFor(d.templateId), ...d.values };
  const pal = buildPalette(v, d.colors, d.bg);
  const id = `af${d.seed % 99991}`;
  const tone = { ...DEFAULT_TONE, ...d.tone };
  const light = { ...DEFAULT_LIGHT, ...d.light };
  const frame = { ...DEFAULT_FRAME, ...d.frame };
  const depth = { ...DEFAULT_DEPTH, ...d.depth };
  const ang = (v.angle * Math.PI) / 180;
  const x1 = 0.5 - Math.cos(ang) / 2;
  const y1 = 0.5 - Math.sin(ang) / 2;
  const x2 = 0.5 + Math.cos(ang) / 2;
  const y2 = 0.5 + Math.sin(ang) / 2;

  let main = engine.draw({ w: ref.w, h: ref.h, v, pal, r: makeRng(d.seed), id });
  if (depth.bevel > 0 || depth.shadow > 0) {
    const sh = Math.max(2, ref.w * 0.004);
    main = `<defs><filter id="${id}d" x="-4%" y="-4%" width="108%" height="108%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="${f(sh * 0.7)}" result="a"/><feSpecularLighting in="a" surfaceScale="5" specularConstant="0.9" specularExponent="24" lighting-color="#ffffff" result="s"><feDistantLight azimuth="225" elevation="52"/></feSpecularLighting><feComposite in="s" in2="SourceAlpha" operator="in" result="s2"/><feColorMatrix in="s2" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 ${f(depth.bevel / 60)} 0" result="s3"/><feGaussianBlur in="SourceAlpha" stdDeviation="${f(sh * 3)}" result="b"/><feOffset in="b" dx="${f(sh * 0.6)}" dy="${f(sh * 1.6)}" result="o"/><feFlood flood-color="#000" flood-opacity="${f((depth.shadow / 100) * 0.55)}"/><feComposite in2="o" operator="in" result="sd"/><feMerge><feMergeNode in="sd"/><feMergeNode in="SourceGraphic"/><feMergeNode in="s3"/></feMerge></filter></defs><g filter="url(#${id}d)">${main}</g>`;
  }
  let mix: string | null = null;
  if (d.mix.templateId && TEMPLATE_MAP[d.mix.templateId]) {
    const mt = TEMPLATE_MAP[d.mix.templateId];
    const mv = { ...defaultsFor(d.mix.templateId), hue: v.hue, harmony: v.harmony, sat: v.sat, light: v.light, angle: v.angle };
    mix = ENGINE_MAP[mt.engine].draw({ w: ref.w, h: ref.h, v: mv, pal, r: makeRng(d.seed ^ 0x2545f491), id: `${id}m` });
  }
  const text = textMarkup(d.text, pal, ref.w, ref.h, id);
  const logo = logoMarkup(d.logo, ref.w, ref.h);

  return (opts: RenderOpts = {}) => {
    const mode = opts.mode ?? "static";
    const t = opts.t ?? 0;
    const alpha = opts.transparent ?? d.transparent;
    let layers = moveLayer(main, d.motion, ref.w, ref.h, id, 1, mode, t);
    if (mix) {
      const moved = moveLayer(mix, d.motion, ref.w, ref.h, `${id}m`, -1, mode, t);
      layers += `<g opacity="${f(d.mix.opacity / 100)}"${d.mix.blend !== "normal" ? ` style="mix-blend-mode:${d.mix.blend}"` : ""}>${moved}</g>`;
    }
    const base = alpha ? "" : `<rect width="${ref.w}" height="${ref.h}" fill="url(#${id}bg)"/>`;
    const grain = !alpha && v.grain > 0
      ? `<filter id="${id}n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${f(0.85 / (v.grainSize || 1))}" numOctaves="2" seed="${d.seed % 1000}" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="${ref.w}" height="${ref.h}" filter="url(#${id}n)" opacity="${f((v.grain / 100) * 0.55)}" style="mix-blend-mode:overlay"/>`
      : "";
    const vig = !alpha && v.vignette > 0
      ? `<radialGradient id="${id}v" cx="50%" cy="50%" r="75%"><stop offset="55%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity="${f((v.vignette / 100) * 0.75)}"/></radialGradient><rect width="${ref.w}" height="${ref.h}" fill="url(#${id}v)"/>`
      : "";
    const toneOn = tone.brightness !== 100 || tone.contrast !== 100 || tone.saturation !== 100 || tone.blur > 0;
    let toneDef = "";
    let scene = `${base}${layers}`;
    if (toneOn) {
      const c = tone.contrast / 100;
      const b = tone.brightness / 100;
      const slope = f(c * b * 1000) / 1000;
      const icpt = f((0.5 - 0.5 * c) * b * 1000) / 1000;
      toneDef = `<filter id="${id}t" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">${tone.blur > 0 ? `<feGaussianBlur stdDeviation="${f(tone.blur)}" edgeMode="duplicate"/>` : ""}<feColorMatrix type="saturate" values="${f(tone.saturation / 100)}"/><feComponentTransfer><feFuncR type="linear" slope="${slope}" intercept="${icpt}"/><feFuncG type="linear" slope="${slope}" intercept="${icpt}"/><feFuncB type="linear" slope="${slope}" intercept="${icpt}"/></feComponentTransfer></filter>`;
      scene = `<g filter="url(#${id}t)">${scene}</g>`;
    }
    const lcol = /^#[0-9a-f]{6}$/i.test(light.color) ? light.color : pal.colors[4] ?? "#ffffff";
    const lightMarkup = !alpha && light.on
      ? `<radialGradient id="${id}l" cx="${f(light.x / 100)}" cy="${f(light.y / 100)}" r="${f(light.size / 100)}"><stop offset="0" stop-color="${lcol}" stop-opacity="${f(light.intensity / 100)}"/><stop offset="1" stop-color="${lcol}" stop-opacity="0"/></radialGradient><rect width="${ref.w}" height="${ref.h}" fill="url(#${id}l)" style="mix-blend-mode:${light.blend}"/>`
      : "";
    const fm = Math.min(ref.w, ref.h);
    const frameMarkup = frame.on
      ? `<rect x="${f((frame.inset / 100) * fm)}" y="${f((frame.inset / 100) * fm)}" width="${f(ref.w - (frame.inset / 50) * fm)}" height="${f(ref.h - (frame.inset / 50) * fm)}" rx="${f((frame.radius / 100) * fm)}" fill="none" stroke="${pal.ink}" stroke-width="${frame.width}" opacity="${f(frame.opacity / 100)}"/>`
      : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${ref.w} ${ref.h}" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="${id}bg" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}"><stop offset="0" stop-color="${pal.bg1}"/><stop offset="1" stop-color="${pal.bg2}"/></linearGradient><clipPath id="${id}c"><rect width="${ref.w}" height="${ref.h}"/></clipPath>${toneDef}</defs><g clip-path="url(#${id}c)">${scene}${lightMarkup}${vig}${grain}</g>${frameMarkup}${text}${logo}</svg>`;
  };
}

export function renderDesign(d: Design, width: number, height: number, opts: RenderOpts = {}): string {
  return createRenderer(d, width, height)(opts);
}

/* ---------------------------------------------------------- randomising */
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
  else if (p.key === "grain") val = rand(rnd, 6, 50);
  else if (p.key === "grainSize") val = rand(rnd, 0.7, 1.6);
  else if (p.key === "vignette") val = rnd() < 0.6 ? 0 : rand(rnd, 10, 55);
  else if (p.key === "angle") val = rand(rnd, 0, 360);
  else {
    // Stay near the middle of the range to avoid broken extremes, but vary a lot.
    val = p.min + span * rand(rnd, 0.22, 0.85);
    if (cur === undefined) val = p.def;
  }
  const stepped = Math.round(val / p.step) * p.step;
  return clamp(Math.round(stepped * 1000) / 1000, p.min, p.max);
}

export function signature(d: Design) {
  const vals = Object.keys(d.values).sort().map((k) => Math.round(d.values[k] * 10)).join(".");
  return `${d.templateId}:${d.seed}:${vals}:${d.mix.templateId ?? ""}:${(d.colors ?? []).join("")}:${d.paletteId ?? ""}`;
}
