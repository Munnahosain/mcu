/**
 * Direct edits to a generated scene. Everything is stored inside the scene HTML (attributes, one
 * managed <style> and two <meta> tags), so preview, undo, saved projects and export all see it.
 */

const SKIP = 'script,style,link,meta,title,defs,symbol,defs *,symbol *,br,img[data-mcu-asset]';
const MAX_LAYERS = 80;

export type LayerStyle = { x?: number; y?: number; scale?: number; opacity?: number; appear?: number; hidden?: boolean; fontSize?: number; color?: string };
export type Keyframe = { t: number; x?: number; y?: number; scale?: number; rotate?: number; opacity?: number };
export type SceneLayerInfo = { id: string; label: string; style: LayerStyle };
export type SceneText = { id: string; index: number; value: string; style: LayerStyle };
export type SceneBackground = { type: 'original' } | { type: 'none' } | { type: 'solid'; from: string } | { type: 'gradient'; from: string; to: string; angle: number };

function parse(source: string) {
  return new DOMParser().parseFromString(source, 'text/html');
}

function serialize(source: string, document: Document) {
  const doctype = source.trimStart().toLowerCase().startsWith('<!doctype') ? '<!DOCTYPE html>\n' : '';
  return doctype + document.documentElement.outerHTML;
}

function layerElements(document: Document) {
  return Array.from(document.body.querySelectorAll('*')).filter((element) => !element.matches(SKIP)).slice(0, MAX_LAYERS);
}

/** Gives every editable element a stable id. The same source always receives the same ids. */
function assignIds(document: Document) {
  let next = Array.from(document.querySelectorAll('[data-mcu-id]')).reduce((max, element) => Math.max(max, Number(element.getAttribute('data-mcu-id')) || 0), 0);
  layerElements(document).forEach((element) => {
    if (!element.hasAttribute('data-mcu-id')) element.setAttribute('data-mcu-id', String(++next));
  });
}

export function annotateScene(source: string) {
  const document = parse(source);
  assignIds(document);
  return serialize(source, document);
}

function readStyle(element: Element): LayerStyle {
  try { return JSON.parse(element.getAttribute('data-mcu-style') || '{}') as LayerStyle; } catch { return {}; }
}

function ownText(element: Element) {
  return Array.from(element.childNodes).filter((node) => node.nodeType === 3 && node.textContent?.trim());
}

function describe(element: Element) {
  const text = ownText(element).map((node) => node.textContent?.trim()).join(' ');
  const name = element.id || element.getAttribute('class')?.trim().split(/\s+/)[0] || element.tagName.toLowerCase();
  return text ? `${name} · ${text.slice(0, 24)}` : name;
}

export function readScene(source: string) {
  const document = parse(source);
  assignIds(document);
  const elements = layerElements(document);
  const layers: SceneLayerInfo[] = elements.map((element) => ({ id: element.getAttribute('data-mcu-id') as string, label: describe(element), style: readStyle(element) }));
  const texts: SceneText[] = elements.flatMap((element) => ownText(element).map((node, index) => ({
    id: element.getAttribute('data-mcu-id') as string, index, value: (node.textContent || '').trim(), style: readStyle(element),
  }))).slice(0, 40);
  const speed = Number(document.querySelector('meta[name="mcu-speed"]')?.getAttribute('content')) || 1;
  let background: SceneBackground = { type: 'original' };
  try { background = JSON.parse(document.querySelector('meta[name="mcu-background"]')?.getAttribute('content') || '') as SceneBackground; } catch { /* untouched */ }
  return { layers, texts, speed, background };
}

const isColor = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const clamp = (value: unknown, min: number, max: number, fallback: number) => Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Number(value))) : fallback;

function rebuildStyle(document: Document) {
  const rules: string[] = [];
  document.querySelectorAll('[data-mcu-style]').forEach((element) => {
    const style = readStyle(element);
    const target = `[data-mcu-id="${Number(element.getAttribute('data-mcu-id'))}"]`;
    const own: string[] = [];
    if (style.hidden) own.push('display:none');
    if (style.x || style.y) own.push(`translate:${clamp(style.x, -200, 200, 0)}vw ${clamp(style.y, -200, 200, 0)}vh`);
    if (style.scale !== undefined && style.scale !== 1) {
      own.push(`scale:${clamp(style.scale, 0.05, 10, 1)}`);
      if (element.closest('svg') && element.tagName.toLowerCase() !== 'svg') own.push('transform-box:fill-box', 'transform-origin:center');
    }
    // A mask dims the layer without replacing the opacity or filter its animation drives.
    if (style.opacity !== undefined && style.opacity < 1) {
      const alpha = clamp(style.opacity, 0, 1, 1);
      own.push(`mask-image:linear-gradient(rgba(0,0,0,${alpha}),rgba(0,0,0,${alpha}))`);
    }
    if (own.length) rules.push(`${target}{${own.map((rule) => `${rule}!important`).join(';')}}`);
    const text: string[] = [];
    if (style.fontSize) text.push(`font-size:${clamp(style.fontSize, 6, 600, 48)}px`);
    if (isColor(style.color)) text.push(`color:${style.color}`, `fill:${style.color}`, `-webkit-text-fill-color:${style.color}`);
    if (text.length) rules.push(`${target},${target} *{${text.map((rule) => `${rule}!important`).join(';')}}`);
  });
  const background = readBackgroundMeta(document);
  if (background) {
    const paint = background.type === 'solid' && isColor(background.from) ? background.from
      : background.type === 'gradient' && isColor(background.from) && isColor(background.to) ? `linear-gradient(${clamp(background.angle, 0, 360, 135)}deg,${background.from},${background.to})`
        : 'transparent';
    rules.push(`html{background:${paint}!important;min-height:100%}body{background:transparent!important}`);
  }
  const look = readLookMeta(document);
  if (look) {
    const filters = [
      look.brightness !== 1 ? `brightness(${look.brightness})` : '',
      look.contrast !== 1 ? `contrast(${look.contrast})` : '',
      look.saturate !== 1 ? `saturate(${look.saturate})` : '',
      look.hue ? `hue-rotate(${look.hue}deg)` : '',
      look.blur > 0 ? `blur(${look.blur}px)` : '',
    ].filter(Boolean).join(' ');
    if (filters) rules.push(`html{filter:${filters}!important}`);
    if (look.zoom !== 1 || look.x || look.y || look.rotate) rules.push(`html{overflow:hidden!important}body{transform-origin:50% 50%!important;transform:translate(${look.x}%,${look.y}%) rotate(${look.rotate}deg) scale(${look.zoom})!important}`);
    if (look.vignette > 0) rules.push(`html::after{content:"";position:fixed;inset:0;pointer-events:none;z-index:2147483000;background:radial-gradient(ellipse at center,rgba(0,0,0,0) ${Math.round(75 - look.vignette * 35)}%,rgba(0,0,0,${(look.vignette * 0.85).toFixed(2)}) 100%)}`);
    if (look.grain > 0) rules.push(`html::before{content:"";position:fixed;inset:0;pointer-events:none;z-index:2147483001;mix-blend-mode:overlay;opacity:${look.grain};background-image:url("data:image/svg+xml;utf8,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' seed='3'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>")}")}`);
  }
  rules.push('[data-mcu-wait],[data-mcu-wait] *{visibility:hidden!important}');
  let sheet = document.querySelector('style[data-mcu-custom]');
  if (!sheet) {
    sheet = document.createElement('style');
    sheet.setAttribute('data-mcu-custom', '');
    document.head.append(sheet);
  }
  sheet.textContent = rules.join('\n');
}

export type SceneLook = { zoom: number; x: number; y: number; rotate: number; brightness: number; contrast: number; saturate: number; hue: number; blur: number; vignette: number; grain: number };
export const DEFAULT_LOOK: SceneLook = { zoom: 1, x: 0, y: 0, rotate: 0, brightness: 1, contrast: 1, saturate: 1, hue: 0, blur: 0, vignette: 0, grain: 0 };

function readLookMeta(document: Document): SceneLook | null {
  try {
    const raw = JSON.parse(document.querySelector('meta[name="mcu-look"]')?.getAttribute('content') || '') as Partial<SceneLook>;
    return {
      zoom: clamp(raw.zoom, 0.5, 3, 1), x: clamp(raw.x, -50, 50, 0), y: clamp(raw.y, -50, 50, 0), rotate: clamp(raw.rotate, -180, 180, 0),
      brightness: clamp(raw.brightness, 0.4, 1.8, 1), contrast: clamp(raw.contrast, 0.4, 2, 1), saturate: clamp(raw.saturate, 0, 3, 1),
      hue: clamp(raw.hue, -180, 180, 0), blur: clamp(raw.blur, 0, 12, 0), vignette: clamp(raw.vignette, 0, 1, 0), grain: clamp(raw.grain, 0, 0.6, 0),
    };
  } catch { return null; }
}

export function readLook(source: string): SceneLook {
  return readLookMeta(parse(source)) ?? DEFAULT_LOOK;
}

export function setLook(source: string, look: SceneLook | null) {
  const same = look && (Object.keys(DEFAULT_LOOK) as Array<keyof SceneLook>).every((key) => look[key] === DEFAULT_LOOK[key]);
  return edit(source, (document) => setMeta(document, 'mcu-look', !look || same ? null : JSON.stringify(look)));
}

/* ---------- scene parameters (declared by the AI, tuned with sliders) ---------- */

export type SceneParam = { key: string; label: string; min: number; max: number; step: number; value: number };

/** The scene lists its tunable settings in <script type="application/json" id="mcu-params">. */
export function readParams(source: string): SceneParam[] {
  const document = parse(source);
  let declared: unknown[] = [];
  try { declared = JSON.parse(document.querySelector('script#mcu-params')?.textContent || '[]'); } catch { return []; }
  let saved: Record<string, number> = {};
  try { saved = JSON.parse(document.querySelector('meta[name="mcu-param-values"]')?.getAttribute('content') || '{}'); } catch { /* defaults */ }
  if (!Array.isArray(declared)) return [];
  return declared.slice(0, 10).flatMap((item) => {
    const entry = item as Partial<SceneParam>;
    if (!entry || typeof entry.key !== 'string' || !/^[\w-]{1,32}$/.test(entry.key)) return [];
    const min = Number.isFinite(Number(entry.min)) ? Number(entry.min) : 0;
    const max = Number.isFinite(Number(entry.max)) && Number(entry.max) > min ? Number(entry.max) : min + 1;
    const step = Number(entry.step) > 0 ? Number(entry.step) : (max - min) / 100;
    const base = clamp(entry.value, min, max, min);
    return [{ key: entry.key, label: String(entry.label || entry.key).slice(0, 24), min, max, step, value: clamp(saved[entry.key], min, max, base) }];
  });
}

export function setParam(source: string, key: string, value: number) {
  return edit(source, (document) => {
    let saved: Record<string, number> = {};
    try { saved = JSON.parse(document.querySelector('meta[name="mcu-param-values"]')?.getAttribute('content') || '{}'); } catch { /* start fresh */ }
    saved[key] = value;
    setMeta(document, 'mcu-param-values', JSON.stringify(saved));
    document.head.querySelector('script[data-mcu-params]')?.remove();
    const script = document.createElement('script');
    script.setAttribute('data-mcu-params', '');
    script.textContent = `window.__mcuParams=${JSON.stringify(saved)};`;
    // Must run before the scene's own scripts, so it goes first in <head>.
    document.head.prepend(script);
  });
}

function readBackgroundMeta(document: Document): SceneBackground | null {
  try {
    const value = JSON.parse(document.querySelector('meta[name="mcu-background"]')?.getAttribute('content') || '') as SceneBackground;
    return value.type === 'original' ? null : value;
  } catch { return null; }
}

function setMeta(document: Document, name: string, content: string | null) {
  let meta = document.querySelector(`meta[name="${name}"]`);
  if (content === null) { meta?.remove(); return; }
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', name);
    document.head.append(meta);
  }
  meta.setAttribute('content', content);
}

function edit(source: string, change: (document: Document) => void) {
  const document = parse(source);
  assignIds(document);
  change(document);
  rebuildStyle(document);
  return serialize(source, document);
}

export function setLayerStyle(source: string, id: string, patch: LayerStyle | null) {
  return edit(source, (document) => {
    const element = document.querySelector(`[data-mcu-id="${Number(id)}"]`);
    if (!element) return;
    if (!patch) {
      element.removeAttribute('data-mcu-style');
      element.removeAttribute('data-mcu-appear');
      return;
    }
    const style = { ...readStyle(element), ...patch };
    element.setAttribute('data-mcu-style', JSON.stringify(style));
    if (style.appear && style.appear > 0) element.setAttribute('data-mcu-appear', String(style.appear));
    else element.removeAttribute('data-mcu-appear');
  });
}

export function setText(source: string, id: string, index: number, value: string) {
  return edit(source, (document) => {
    const element = document.querySelector(`[data-mcu-id="${Number(id)}"]`);
    const node = element && ownText(element)[index];
    if (!node) return;
    const original = node.textContent || '';
    node.textContent = `${original.match(/^\s*/)?.[0] || ''}${value}${original.match(/\s*$/)?.[0] || ''}`;
  });
}

export function setSpeed(source: string, speed: number) {
  return edit(source, (document) => setMeta(document, 'mcu-speed', speed === 1 ? null : String(clamp(speed, 0.25, 4, 1))));
}

export function readSpeed(source: string) {
  const match = source.match(/<meta[^>]+name="mcu-speed"[^>]+content="([\d.]+)"/i);
  return match ? Number(match[1]) || 1 : 1;
}

export function setBackground(source: string, background: SceneBackground) {
  return edit(source, (document) => setMeta(document, 'mcu-background', background.type === 'original' ? null : JSON.stringify(background)));
}

/* ---------- colours ---------- */

const COLOR = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|\b(rgba?|hsla?)\(\s*[\d.]+(?:deg)?%?[\s,]+[\d.]+%?[\s,]+[\d.]+%?(?:\s*[,/]\s*[\d.]+%?)?\s*\)/gi;
const hex2 = (value: number) => Math.round(Math.max(0, Math.min(255, value))).toString(16).padStart(2, '0');

/** `#rrggbb` plus whatever transparency the literal carried. */
function parseColor(literal: string) {
  if (literal.startsWith('#')) {
    let digits = literal.slice(1).toLowerCase();
    if (digits.length <= 4) digits = digits.split('').map((digit) => digit + digit).join('');
    return { hex: `#${digits.slice(0, 6)}`, alpha: digits.slice(6) };
  }
  const parts = literal.slice(literal.indexOf('(') + 1, -1).split(/[\s,/]+/).filter(Boolean);
  const alpha = parts[3] || '';
  if (/^rgb/i.test(literal)) {
    const channels = parts.slice(0, 3).map((part) => part.endsWith('%') ? parseFloat(part) * 2.55 : parseFloat(part));
    return { hex: `#${channels.map(hex2).join('')}`, alpha };
  }
  const hue = parseFloat(parts[0]) / 360; const s = parseFloat(parts[1]) / 100; const l = parseFloat(parts[2]) / 100;
  const channel = (offset: number) => {
    const k = (offset + hue * 12) % 12;
    return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return { hex: `#${[0, 8, 4].map((offset) => hex2(channel(offset))).join('')}`, alpha };
}

function withAlpha(hex: string, original: string, alpha: string) {
  if (!alpha) return hex;
  if (original.startsWith('#')) return `${hex}${alpha}`;
  const channels = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return `rgba(${channels.join(',')},${alpha})`;
}

/** Rewrites colour literals in styles, scripts and SVG paint attributes, leaving `#id` references alone. */
function mapColors(source: string, map: (literal: string) => string) {
  const ids = new Set(Array.from(source.matchAll(/\sid=["']([^"']+)["']/g), (match) => `#${match[1].toLowerCase()}`));
  const inCode = (code: string) => code.replace(COLOR, (literal: string, ...rest: unknown[]) => {
    const offset = rest[rest.length - 2] as number;
    if (literal.startsWith('#')) {
      if (ids.has(literal.toLowerCase()) || /url\(\s*["']?$/.test(code.slice(Math.max(0, offset - 8), offset))) return literal;
      if (/^\s*\{/.test(code.slice(offset + literal.length, offset + literal.length + 4))) return literal;
    }
    return map(literal);
  });
  return source
    .replace(/(<(style|script)\b[^>]*>)([\s\S]*?)(<\/\2>)/gi, (whole, open: string, _tag: string, code: string, close: string) => /data-mcu-/.test(open) ? whole : `${open}${inCode(code)}${close}`)
    .replace(/(\s(?:style|fill|stroke|stop-color|flood-color|lighting-color|color|bgcolor)=)(["'])([\s\S]*?)\2/gi, (_whole, name: string, quote: string, value: string) => `${name}${quote}${inCode(value)}${quote}`);
}

export function readColors(source: string, limit = 14) {
  const counts = new Map<string, number>();
  mapColors(source, (literal) => {
    const { hex } = parseColor(literal);
    counts.set(hex, (counts.get(hex) || 0) + 1);
    return literal;
  });
  return Array.from(counts).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([hex]) => hex);
}

export function replaceColor(source: string, from: string, to: string) {
  if (!isColor(to)) return source;
  return mapColors(source, (literal) => {
    const color = parseColor(literal);
    return color.hex === from ? withAlpha(to.toLowerCase(), literal, color.alpha) : literal;
  });
}

export function readKeys(source: string, id: string): Keyframe[] {
  const element = parse(source).querySelector(`[data-mcu-id="${Number(id)}"]`);
  try {
    const value = JSON.parse(element?.getAttribute('data-mcu-keys') || '[]') as Keyframe[];
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

/** Stores timeline keyframes on a layer; the preview and export bridge add them on top of the scene's own motion. */
export function setKeys(source: string, id: string, keys: Keyframe[] | null) {
  return edit(source, (document) => {
    const element = document.querySelector(`[data-mcu-id="${Number(id)}"]`);
    if (!element) return;
    const clean = (keys ?? []).slice(0, 24).map((key) => ({
      t: clamp(key.t, 0, 600, 0),
      ...(key.x !== undefined ? { x: clamp(key.x, -200, 200, 0) } : {}),
      ...(key.y !== undefined ? { y: clamp(key.y, -200, 200, 0) } : {}),
      ...(key.scale !== undefined ? { scale: clamp(key.scale, 0.05, 10, 1) } : {}),
      ...(key.rotate !== undefined ? { rotate: clamp(key.rotate, -3600, 3600, 0) } : {}),
      ...(key.opacity !== undefined ? { opacity: clamp(key.opacity, 0, 1, 1) } : {}),
    })).sort((a, b) => a.t - b.t);
    if (clean.length) element.setAttribute('data-mcu-keys', JSON.stringify(clean));
    else element.removeAttribute('data-mcu-keys');
  });
}

export function countKeyedLayers(source: string) {
  return (source.match(/data-mcu-keys=/g) || []).length;
}

export const KEY_DEFAULTS = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 };
type KeyName = keyof typeof KEY_DEFAULTS;

/** Values a layer's keyframes give at a moment; mirrors the preview bridge (smoothstep between keys, held at the ends). */
export function keyValuesAt(keys: Keyframe[], time: number): Record<KeyName, number> {
  if (!keys.length) return { ...KEY_DEFAULTS };
  let i = 0;
  while (i < keys.length && keys[i].t <= time) i++;
  const a = keys[Math.max(0, i - 1)];
  const b = keys[Math.min(keys.length - 1, i)];
  let f = a === b || b.t === a.t ? 0 : (time - a.t) / (b.t - a.t);
  f = Math.max(0, Math.min(1, f));
  f = f * f * (3 - 2 * f);
  const out = { ...KEY_DEFAULTS };
  (Object.keys(out) as KeyName[]).forEach((name) => {
    const from = a[name] ?? KEY_DEFAULTS[name];
    const to = b[name] ?? KEY_DEFAULTS[name];
    out[name] = from + (to - from) * f;
  });
  return out;
}

/**
 * Sets one property at the playhead time, creating the keyframe when needed.
 * The first key on a layer also adds a resting key at 0s so the layer animates from where it started.
 */
export function autoKey(keys: Keyframe[], time: number, patch: Partial<Omit<Keyframe, 't'>>): Keyframe[] {
  const at = Math.round(Math.max(0, time) * 10) / 10;
  const near = keys.findIndex((key) => Math.abs(key.t - at) < 0.05);
  if (near >= 0) return keys.map((key, index) => index === near ? { ...key, ...patch } : key);
  const base = keys.length || at < 0.05 ? keys : [{ t: 0 }];
  const current = keyValuesAt(base, at);
  return [...base, { t: at, ...current, ...patch }].sort((x, y) => x.t - y.t);
}
