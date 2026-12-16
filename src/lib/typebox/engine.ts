import type { TextLayer, TypeboxState } from "./types";
import { flatten, liquifyShapes, shapeFill, buildScene, mapContour, mapPieces, bounds, pathData, sceneToSvg, tileScene, GRADIENT_FILL, type Contour, type Cubic, type Piece, type Pt, type Scene, type Shape } from "./vector";
import { objectToShapes, objectSubs, subToContour } from "./paths";
import type { VectorObject } from "./document";
import { vectorizeRaster, type TraceOptions } from "@/services/imageVectorizer";
import type { RawPathSegment } from "@/services/epsParser";

/**
 * Get CSS font family string
 */
export function getFontFamilyCSS(fontFamily: string, customFontName: string | null): string {
  switch (fontFamily) {
    case "Pretendard":
      return "'Pretendard', -apple-system, BlinkMacSystemFont, system-ui, Roboto, sans-serif";
    case "Myungjo":
      return "'Noto Serif KR', 'Nanum Myeongjo', 'Batang', serif";
    case "Inter":
      return "'Inter', sans-serif";
    case "Outfit":
      return "'Outfit', sans-serif";
    case "Orbitron":
      return "'Orbitron', monospace, sans-serif";
    case "Oswald":
      return "'Oswald', sans-serif";
    case "Caveat":
      return "'Caveat', cursive";
    case "Custom":
      return customFontName ? `${JSON.stringify(customFontName)}, sans-serif` : "sans-serif";
    default:
      return `${JSON.stringify(fontFamily)}, sans-serif`;
  }
}

/**
 * Load an SVG string into an HTMLImageElement
 */
export function loadSvgImage(svgContent: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgContent], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

/** The raster used for tracing is kept around this size, whatever the artboard is. */
const MAX_TRACE_PIXELS = 4_000_000;

function segmentsToContours(segments: RawPathSegment[]): Contour[] {
  const contours: Contour[] = [];
  let current: Cubic[] = [];
  let start: Pt = [0, 0];
  let last: Pt = [0, 0];
  const straight = (a: Pt, b: Pt): Cubic => [a, [a[0] + (b[0] - a[0]) / 3, a[1] + (b[1] - a[1]) / 3], [a[0] + ((b[0] - a[0]) * 2) / 3, a[1] + ((b[1] - a[1]) * 2) / 3], b];
  const close = () => {
    if (!current.length) return;
    if (Math.hypot(last[0] - start[0], last[1] - start[1]) > 0.01) current.push(straight(last, start));
    contours.push(current);
    current = [];
  };
  for (const { type, args } of segments) {
    if (type === "M") {
      close();
      start = last = [args[0], args[1]];
    } else if (type === "L") {
      current.push(straight(last, [args[0], args[1]]));
      last = [args[0], args[1]];
    } else if (type === "C") {
      current.push([last, [args[0], args[1]], [args[2], args[3]], [args[4], args[5]]]);
      last = [args[4], args[5]];
    } else if (type === "Z") {
      close();
      last = start;
    }
  }
  close();
  return contours;
}

const toHex = (color: string) => {
  const parts = color.match(/\d+/g);
  return parts && !color.startsWith("#") ? `#${parts.slice(0, 3).map((v) => Number(v).toString(16).padStart(2, "0")).join("")}` : color;
};

async function traceCanvas(canvas: HTMLCanvasElement, options: Partial<TraceOptions>): Promise<Piece[]> {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas is not available in this browser.");
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  try {
    const result = await vectorizeRaster({ data: data.data, width: canvas.width, height: canvas.height }, { noise: 6, ...options });
    return result.icons.flatMap((icon) =>
      icon.paths.map((path) => ({ contours: segmentsToContours(path.segments), color: toHex(path.fillColor ?? "#000000") }))
    );
  } catch (error) {
    // A blank canvas is not a failure: there is simply nothing to draw yet.
    if (error instanceof Error && /artwork|too small|Nothing could be traced/i.test(error.message)) return [];
    throw error;
  }
}

/** White raster with a margin, so artwork larger than the artboard is not cut off before it is moved. */
function createRaster(state: TypeboxState) {
  const width = state.artboardWidth * 1.5, height = state.artboardHeight * 1.5;
  const k = Math.min(1, Math.sqrt(MAX_TRACE_PIXELS / (width * height)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * k);
  canvas.height = Math.round(height * k);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas is not available in this browser.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Draw with artboard coordinates, origin at the artboard centre.
  ctx.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height / 2);
  const toArtboard = ([x, y]: Pt): Pt => [(x - canvas.width / 2) / k + state.artboardWidth / 2, (y - canvas.height / 2) / k + state.artboardHeight / 2];
  return { canvas, ctx, toArtboard };
}

/** Points of the shape the text follows, in artboard coordinates. */
export function textGuide(state: TypeboxState, objects: VectorObject[]): Pt[] | null {
  if (state.sourceMode !== "text" || !state.textPath.enabled) return null;
  const target = objects.find((o) => o.id === state.textPath.objectId);
  if (!target) return null;
  const sub = objectSubs(target).find((s) => s.nodes.length > 1);
  if (!sub) return null;
  const pts = flatten(subToContour(sub));
  if (sub.closed) pts.push(pts[0]);
  return state.textPath.flip ? pts.reverse() : pts;
}

/** Position and direction after `distance` along the polyline. */
function alongPath(pts: Pt[], lengths: number[], distance: number): { x: number; y: number; angle: number } {
  let i = 1;
  while (i < pts.length - 1 && lengths[i] < distance) i++;
  const a = pts[i - 1], b = pts[i];
  const span = lengths[i] - lengths[i - 1] || 1;
  const t = (distance - lengths[i - 1]) / span;
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, angle: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}

function drawTextOnPath(ctx: CanvasRenderingContext2D, state: TypeboxState, guide: Pt[]) {
  const pts = guide.map(([x, y]): Pt => [x - state.artboardWidth / 2, y - state.artboardHeight / 2]);
  const lengths = [0];
  for (let i = 1; i < pts.length; i++) lengths.push(lengths[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = lengths[lengths.length - 1];
  if (!total) return;
  ctx.fillStyle = "#000000";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const lines = state.text.split("\n");
  const lineHeight = state.fontSize * state.lineHeight;
  const anchor = (total * state.textPath.offset) / 100;
  lines.forEach((text, row) => {
    const chars = Array.from(text);
    const widths = chars.map((c) => ctx.measureText(c).width);
    const length = widths.reduce((a, b) => a + b, 0) + Math.max(0, chars.length - 1) * state.letterSpacing;
    let d = state.textAlign === "left" ? anchor : state.textAlign === "right" ? anchor - length : anchor - length / 2;
    const lift = (row - (lines.length - 1) / 2) * lineHeight;
    chars.forEach((char, k) => {
      const centre = d + widths[k] / 2;
      if (centre >= 0 && centre <= total) {
        const at = alongPath(pts, lengths, centre);
        ctx.save();
        ctx.translate(at.x, at.y);
        ctx.rotate(at.angle);
        ctx.fillText(char, -widths[k] / 2, lift);
        ctx.restore();
      }
      d += widths[k] + state.letterSpacing;
    });
  });
}

function drawText(ctx: CanvasRenderingContext2D, state: TypeboxState, font: string, guide: Pt[] | null = null) {
  if (guide) {
    ctx.font = font;
    return drawTextOnPath(ctx, state, guide);
  }
  const width = state.artboardWidth;
  ctx.fillStyle = "#000000";
  ctx.font = font;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const lines = state.text.split("\n");
  const lineHeight = state.fontSize * state.lineHeight;
  lines.forEach((text, index) => {
    const y = -(lines.length * lineHeight) / 2 + lineHeight / 2 + index * lineHeight;
    const chars = state.letterSpacing ? Array.from(text) : [text];
    const widths = chars.map((char) => ctx.measureText(char).width);
    const total = widths.reduce((a, b) => a + b, 0) + (chars.length - 1) * state.letterSpacing;
    let x = state.textAlign === "left" ? -width * 0.35 : state.textAlign === "right" ? width * 0.35 - total : -total / 2;
    chars.forEach((char, i) => {
      ctx.fillText(char, x, y);
      x += widths[i] + state.letterSpacing;
    });
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("This image could not be read."));
    img.src = src;
  });
}

/** Draws an uploaded SVG or picture, as a black silhouette unless its colours are kept. */
function drawArtwork(ctx: CanvasRenderingContext2D, img: HTMLImageElement, state: TypeboxState, keepColors: boolean) {
  const aspect = img.width > 0 && img.height > 0 ? img.width / img.height : 1;
  const fill = state.sourceMode === "image" ? 0.75 : 0.5;
  const size = Math.min(state.artboardWidth, state.artboardHeight) * fill * state.svgScale;
  const w = aspect >= 1 ? size : size * aspect;
  const h = aspect >= 1 ? size / aspect : size;

  const temp = document.createElement("canvas");
  temp.width = Math.max(1, Math.min(4096, Math.round(w)));
  temp.height = Math.max(1, Math.min(4096, Math.round(h)));
  const tempCtx = temp.getContext("2d", { willReadFrequently: true });
  if (!tempCtx) return;
  tempCtx.drawImage(img, 0, 0, temp.width, temp.height);

  // Cut-out artwork (logo on transparency) becomes solid black, so white logos survive.
  const alpha = tempCtx.getImageData(0, 0, temp.width, temp.height).data;
  let clear = 0;
  for (let i = 3; i < alpha.length; i += 16) if (alpha[i] < 32) clear++;
  if (!keepColors && (state.sourceMode === "svg" || clear > alpha.length / 16 / 20)) {
    tempCtx.globalCompositeOperation = "source-in";
    tempCtx.fillStyle = "#000000";
    tempCtx.fillRect(0, 0, temp.width, temp.height);
  }
  ctx.drawImage(temp, -w / 2, -h / 2, w, h);
}

async function traceSource(state: TypeboxState, guide: Pt[] | null): Promise<Piece[]> {
  const raster = createRaster(state);
  const { smoothness, corners, colors } = state.trace;
  const keepColors = state.sourceMode !== "text" && state.paint.mode === "source";

  if (state.sourceMode === "text") {
    if (!state.text.trim()) return [];
    const font = `${state.fontWeight} ${state.fontSize}px ${getFontFamilyCSS(state.fontFamily, state.customFontName)}`;
    await document.fonts.load(font, state.text).catch(() => undefined);
    drawText(raster.ctx, state, font, guide);
  } else {
    const content = state.sourceMode === "svg" ? state.svgContent : state.imageContent;
    if (!content) return [];
    const img = state.sourceMode === "svg" ? await loadSvgImage(content) : await loadImage(content);
    drawArtwork(raster.ctx, img, state, keepColors);
  }

  const pieces = await traceCanvas(raster.canvas, {
    mode: keepColors ? "multicolor" : "single",
    background: state.sourceMode === "image" ? "auto" : "light",
    fill: "#000000",
    colors,
    smoothness: state.sourceMode === "text" ? 20 : smoothness,
    corners: state.sourceMode === "text" ? 70 : corners,
  });
  return mapPieces(pieces, raster.toArtboard);
}

const sourceCache = new Map<string, Promise<Piece[]>>();

function remember<T>(cache: Map<string, Promise<T>>, key: string, load: () => Promise<T>): Promise<T> {
  let value = cache.get(key);
  if (!value) {
    value = load();
    cache.set(key, value);
    value.catch(() => cache.delete(key));
    if (cache.size > 6) cache.delete(cache.keys().next().value as string);
  }
  return value;
}

/** Outlines of the artwork. Tracing is cached, so changing effects is instant. */
export function loadSourcePieces(state: TypeboxState, guide: Pt[] | null = null): Promise<Piece[]> {
  const content = state.sourceMode === "text"
    ? [state.text, state.textAlign, state.fontFamily, state.customFontName, state.fontWeight, state.fontSize, state.letterSpacing, state.lineHeight]
    : [state.sourceMode === "svg" ? state.svgContent : state.imageContent, state.svgScale, state.paint.mode === "source", state.trace];
  const key = JSON.stringify([state.sourceMode, state.artboardWidth, state.artboardHeight, content, guide ? [state.textPath.offset, guide.map((p) => [Math.round(p[0]), Math.round(p[1])])] : null]);
  return remember(sourceCache, key, () => traceSource(state, guide));
}

const shardCache = new Map<string, Promise<Contour[]>>();

/** The custom shard as outlines centred on 0,0 with a size of 1. */
function loadShard(svg: string): Promise<Contour[]> {
  return remember(shardCache, svg, async () => {
    const img = await loadSvgImage(svg);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 320;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return [];
    const aspect = img.width > 0 && img.height > 0 ? img.width / img.height : 1;
    const w = aspect >= 1 ? 256 : 256 * aspect, h = aspect >= 1 ? 256 / aspect : 256;
    ctx.drawImage(img, 160 - w / 2, 160 - h / 2, w, h);
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, 320, 320);
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 320, 320);
    const pieces = await traceCanvas(canvas, { mode: "single", background: "light", fill: "#000000" });
    const box = bounds(pieces);
    const size = Math.max(box.w, box.h) || 1;
    return pieces.flatMap((p) => p.contours.map((c) => mapContour(c, ([x, y]) => [(x - box.cx) / size, (y - box.cy) / size])));
  });
}

/**
 * `objects` (shapes, pen paths) are only part of the scene when the pattern is
 * on, because the whole design is then repeated together. Otherwise they are
 * drawn on top by the editing layer.
 */
/** The state a text layer is drawn with: its own text, font, colour, style and place. */
export function textLayerState(state: TypeboxState, layer: TextLayer): TypeboxState {
  return {
    ...state,
    sourceMode: "text",
    text: layer.text,
    textAlign: layer.textAlign,
    fontFamily: layer.fontFamily,
    fontWeight: layer.fontWeight,
    fontSize: layer.fontSize,
    letterSpacing: layer.letterSpacing,
    lineHeight: layer.lineHeight,
    activeEffect: layer.effect,
    color: { ...state.color, textColor: layer.color },
    transform: { x: layer.x, y: layer.y, rotate: layer.rotate, perspectiveV: 0, perspectiveH: 0 },
    textPath: { ...state.textPath, enabled: false },
    tile: { ...state.tile, enabled: false },
    backdrop: { ...state.backdrop, type: "none" },
    paint: { ...state.paint, mode: state.paint.mode === "source" ? "solid" : state.paint.mode },
  };
}

export async function createScene(state: TypeboxState, objects: VectorObject[] = [], seamless = false, includeObjects = false): Promise<Scene> {
  const pieces = await loadSourcePieces(state, textGuide(state, objects));
  const { shape, shardSvgContent } = state.boom;
  const shard = state.activeEffect === "boom" && shape === "svg" && shardSvgContent
    ? await loadShard(shardSvgContent).catch(() => null)
    : null;
  const tiled = state.tile.enabled || seamless;
  const scene = buildScene(pieces, tiled ? { ...state, backdrop: { ...state.backdrop, type: "none" } } : state, shard?.length ? shard : null);
  for (const layer of state.textLayers ?? []) {
    if (layer.hidden || !layer.text.trim()) continue;
    const layerState = textLayerState(state, layer);
    scene.shapes.push(...buildScene(await loadSourcePieces(layerState), layerState, null).shapes);
  }
  if (state.liquify?.gestures.length) scene.shapes = liquifyShapes(scene.shapes, state.liquify.gestures);
  if (tiled || includeObjects) scene.shapes.push(...objects.flatMap(objectToShapes));
  return tiled ? tileScene(scene, state.tile, seamless) : scene;
}

function drawShapes(ctx: CanvasRenderingContext2D, shapes: Shape[], gradient: CanvasGradient | null) {
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const shape of shapes) {
    const path = new Path2D(pathData(shape.contours, shape.open));
    ctx.globalAlpha = shape.opacity ?? 1;
    if (!shape.open && shape.fill !== "none") {
      ctx.fillStyle = shapeFill(ctx, shape, shape.fill === GRADIENT_FILL && gradient ? gradient : shape.fill);
      ctx.fill(path, "evenodd");
    }
    if (shape.stroke) {
      ctx.strokeStyle = shape.stroke === GRADIENT_FILL && gradient ? gradient : shape.stroke;
      ctx.lineWidth = shape.strokeWidth ?? 1;
      // Same order as SVG: fill first, stroke on top.
      ctx.stroke(path);
    }
  }
  ctx.globalAlpha = 1;
}

/** Paints a scene on a canvas, at any scale, straight from the vector outlines. */
export function drawScene(canvas: HTMLCanvasElement, scene: Scene, scale = 1) {
  canvas.width = Math.round(scene.width * scale);
  canvas.height = Math.round(scene.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const [ox, oy] = scene.origin ?? [0, 0];
  ctx.setTransform(scale, 0, 0, scale, -ox * scale, -oy * scale);
  if (scene.background) {
    ctx.fillStyle = scene.background;
    ctx.fillRect(ox, oy, scene.width, scene.height);
  }
  let gradient: CanvasGradient | null = null;
  if (scene.gradient) {
    const g = scene.gradient;
    gradient = g.radius ? ctx.createRadialGradient(g.x1, g.y1, 0, g.x1, g.y1, g.radius) : ctx.createLinearGradient(g.x1, g.y1, g.x2, g.y2);
    g.stops.forEach((color, i) => gradient!.addColorStop(Math.max(0, Math.min(1, g.positions?.[i] ?? i / (g.stops.length - 1))), color));
  }
  if (!scene.tile) return drawShapes(ctx, scene.shapes, gradient);
  for (const t of scene.tile) {
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate((t.rotate * Math.PI) / 180);
    ctx.scale(t.scale * (t.flipX ? -1 : 1), t.scale * (t.flipY ? -1 : 1));
    drawShapes(ctx, scene.shapes, gradient);
    ctx.restore();
  }
}

/** Standalone SVG: outlines only, no fonts or raster images inside. */
export async function generateSvgExport(state: TypeboxState, extra = "", objects: VectorObject[] = [], seamless = false): Promise<string> {
  // With the pattern on, the objects are already inside the repeated artwork.
  const scene = await createScene(state, objects, seamless);
  return sceneToSvg(scene, scene.tile ? "" : extra);
}
