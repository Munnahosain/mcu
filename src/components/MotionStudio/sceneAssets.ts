export type SceneAsset = { name: string; data: string };

export const ASSET_POSITIONS = {
  'top-left': ['Top left', 18, 20], top: ['Top', 50, 20], 'top-right': ['Top right', 82, 20],
  left: ['Left', 20, 50], center: ['Center', 50, 50], right: ['Right', 80, 50],
  'bottom-left': ['Bottom left', 18, 80], bottom: ['Bottom', 50, 80], 'bottom-right': ['Bottom right', 82, 80],
} as const;

export const ASSET_MOTIONS = {
  none: ['Still', 'none'],
  fade: ['Fade in', 'mcu-fade 1.2s ease-out both'],
  rise: ['Rise in', 'mcu-rise 1.1s cubic-bezier(.16,1,.3,1) both'],
  slide: ['Slide in', 'mcu-slide 1.1s cubic-bezier(.16,1,.3,1) both'],
  zoom: ['Zoom in', 'mcu-zoom 1.2s cubic-bezier(.34,1.56,.64,1) both'],
  float: ['Float', 'mcu-float 2.5s ease-in-out infinite alternate'],
  pulse: ['Pulse', 'mcu-pulse 1.25s ease-in-out infinite alternate'],
  spin: ['Spin', 'mcu-spin 6s linear infinite'],
} as const;

export type AssetPosition = keyof typeof ASSET_POSITIONS;
export type AssetMotion = keyof typeof ASSET_MOTIONS;
export type AssetPlacement = { position: AssetPosition; size: number; motion: AssetMotion };

const KEYFRAMES = '@keyframes mcu-fade{from{opacity:0}to{opacity:1}}@keyframes mcu-rise{from{opacity:0;transform:translateY(60px)}to{opacity:1;transform:none}}@keyframes mcu-slide{from{opacity:0;transform:translateX(-120px)}to{opacity:1;transform:none}}@keyframes mcu-zoom{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:none}}@keyframes mcu-float{from{transform:translateY(-14px)}to{transform:translateY(14px)}}@keyframes mcu-pulse{from{transform:scale(.95)}to{transform:scale(1.05)}}@keyframes mcu-spin{to{transform:rotate(360deg)}}';

export const BLANK_SCENE = '<!DOCTYPE html>\n<html><head><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#0b1220}</style></head><body><script>window.seek=function(){};</script></body></html>';

/** A file name that survives being written into HTML and sent to the AI unchanged. */
export function safeAssetName(fileName: string, taken: string[]) {
  const dot = fileName.lastIndexOf('.');
  const extension = (dot > 0 ? fileName.slice(dot + 1) : 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
  const stem = (dot > 0 ? fileName.slice(0, dot) : fileName).replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'image';
  let name = `${stem}.${extension}`;
  for (let index = 2; taken.includes(name); index++) name = `${stem}-${index}.${extension}`;
  return name;
}

export function inlineAssets(html: string, assets: SceneAsset[]) {
  // Longest first, so one name that is the start of another cannot take its place.
  return [...assets].sort((a, b) => b.name.length - a.name.length).reduce((result, asset) => {
    const names = new Set([asset.name, encodeURI(asset.name), asset.name.replace(/[^\w.-]/g, '')]);
    return Array.from(names).filter(Boolean).reduce((text, name) => {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return text.replace(new RegExp(`(?:\\./|/)?assets/${escaped}`, 'g'), () => asset.data);
    }, result);
  }, html);
}

export function sceneUsesAsset(html: string, name: string) {
  return html.includes(`assets/${name}`);
}

function parseScene(source: string) {
  return new DOMParser().parseFromString(source, 'text/html');
}

function serializeScene(source: string, document: Document) {
  const doctype = source.trimStart().toLowerCase().startsWith('<!doctype') ? '<!DOCTYPE html>\n' : '';
  return doctype + document.documentElement.outerHTML;
}

function findLayer(document: Document, name: string) {
  return Array.from(document.querySelectorAll<HTMLImageElement>('img[data-mcu-asset]')).find((image) => image.dataset.mcuAsset === name);
}

export function readAssetPlacement(html: string, name: string): AssetPlacement | null {
  if (!html.includes('data-mcu-asset') || typeof DOMParser === 'undefined') return null;
  const image = findLayer(parseScene(html), name);
  if (!image) return null;
  const position = image.dataset.position as AssetPosition;
  const motion = image.dataset.motion as AssetMotion;
  return {
    position: position in ASSET_POSITIONS ? position : 'center',
    motion: motion in ASSET_MOTIONS ? motion : 'fade',
    size: Number(image.dataset.size) || 30,
  };
}

/** Adds, updates or (with `null`) removes the studio-managed layer for one uploaded image. */
export function placeAsset(html: string, name: string, placement: AssetPlacement | null) {
  const source = html || BLANK_SCENE;
  const document = parseScene(source);
  let image = findLayer(document, name);
  if (!placement) {
    if (!image) return html;
    image.remove();
    return serializeScene(source, document);
  }
  if (!document.querySelector('style[data-mcu-asset-style]')) {
    const style = document.createElement('style');
    style.setAttribute('data-mcu-asset-style', '');
    style.textContent = KEYFRAMES;
    document.head.append(style);
  }
  if (!image) {
    image = document.createElement('img');
    image.dataset.mcuAsset = name;
    image.setAttribute('src', `assets/${name}`);
    image.alt = '';
    document.body.append(image);
  }
  const [, x, y] = ASSET_POSITIONS[placement.position];
  image.dataset.position = placement.position;
  image.dataset.size = String(placement.size);
  image.dataset.motion = placement.motion;
  image.setAttribute('style', `position:fixed;z-index:2147483000;left:${x}%;top:${y}%;width:${placement.size}%;max-height:92%;object-fit:contain;translate:-50% -50%;animation:${ASSET_MOTIONS[placement.motion][1]}`);
  return serializeScene(source, document);
}

async function loadBitmap(dataUrl: string) {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  return image;
}

function drawScaled(image: HTMLImageElement, longSide: number) {
  const width = image.naturalWidth || 512;
  const height = image.naturalHeight || 512;
  const scale = Math.min(1, longSide / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser cannot prepare images.');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { canvas, context, width, height };
}

/** What the AI needs to know about an asset: its real size and a small picture of it. */
export async function describeAsset(asset: SceneAsset) {
  try {
    const { canvas, width, height } = drawScaled(await loadBitmap(asset.data), 384);
    const preview = canvas.toDataURL('image/png');
    return { name: asset.name, width, height, preview: preview.length <= 300_000 ? preview : undefined };
  } catch {
    return { name: asset.name };
  }
}

/** The main colours of the reference images, so the AI gets exact values and not a guess. */
export async function extractPalette(images: string[], limit = 6) {
  const buckets = new Map<number, { count: number; r: number; g: number; b: number }>();
  for (const data of images) {
    const { canvas, context } = drawScaled(await loadBitmap(data), 64);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] < 128) continue;
      const key = ((pixels[i] >> 4) << 8) | ((pixels[i + 1] >> 4) << 4) | (pixels[i + 2] >> 4);
      const bucket = buckets.get(key) || { count: 0, r: 0, g: 0, b: 0 };
      bucket.count++; bucket.r += pixels[i]; bucket.g += pixels[i + 1]; bucket.b += pixels[i + 2];
      buckets.set(key, bucket);
    }
  }
  const chosen: number[][] = [];
  for (const bucket of Array.from(buckets.values()).sort((a, b) => b.count - a.count)) {
    const color = [bucket.r, bucket.g, bucket.b].map((sum) => Math.round(sum / bucket.count));
    if (chosen.every((other) => Math.hypot(...color.map((value, i) => value - other[i])) > 48)) chosen.push(color);
    if (chosen.length >= limit) break;
  }
  return chosen.map((color) => `#${color.map((value) => value.toString(16).padStart(2, '0')).join('')}`);
}
