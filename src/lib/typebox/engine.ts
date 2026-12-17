import type { TypeboxState } from "./types";
import { composeScene, type LayerLoaders } from "./compose";
import { flatten, liquifyShapes, shapeFill, buildScene, mapContour, mapPieces, bounds, pathData, sceneToSvg, tileScene, GRADIENT_FILL, gradientId, sceneGradients, type Contour, type Cubic, type Piece, type Pt, type Scene, type Shape } from "./vector";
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
  ctx.fillStyle = "#000000";
  ctx.font = font;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const lines = state.text.split("\n");
  const lineHeight = state.fontSize * state.lineHeight;
  const lineWidth = (text: string) => {
    const chars = state.letterSpacing ? Array.from(text) : [text];
    return chars.reduce((sum, char) => sum + ctx.measureText(char).width, 0) + (chars.length - 1) * state.letterSpacing;
  };
  const boxWidth = Math.max(...lines.map(lineWidth));
  lines.forEach((text, index) => {
    const y = -(lines.length * lineHeight) / 2 + lineHeight / 2 + index * lineHeight;
    const chars = state.letterSpacing ? Array.from(text) : [text];
    const widths = chars.map((char) => ctx.measureText(char).width);
    const total = widths.reduce((a, b) => a + b, 0) + (chars.length - 1) * state.letterSpacing;
    let x = state.textAlign === "left" ? -boxWidth / 2 : state.textAlign === "right" ? boxWidth / 2 - total : -total / 2;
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

const pictureCache = new Map<string, Promise<HTMLImageElement>>();
const pictureKey = (src: string) => `${src.length}:${src.slice(0, 80)}:${src.slice(-80)}`;

function loadPicture(src: string): Promise<HTMLImageElement> {
  return remember(pictureCache, pictureKey(src), () => loadImage(src));
}

/** Outlines of a picture layer, drawn into its box in the middle of the artboard. */
async function traceImageLayer(o: VectorObject, state: TypeboxState): Promise<Piece[]> {
  if (!o.src) return [];
  const img = await loadPicture(o.src);
  const raster = createRaster(state);
  const keepColors = state.paint.mode === "source";
  const w = Math.abs(o.width), h = Math.abs(o.height);
  const temp = document.createElement("canvas");
  temp.width = Math.max(1, Math.min(4096, Math.round(w)));
  temp.height = Math.max(1, Math.min(4096, Math.round(h)));
  const tempCtx = temp.getContext("2d", { willReadFrequently: true });
  if (!tempCtx) return [];
  tempCtx.drawImage(img, 0, 0, temp.width, temp.height);
  if (!keepColors) {
    // One colour: the picture becomes a black silhouette of what is not transparent.
    tempCtx.globalCompositeOperation = "source-in";
    tempCtx.fillStyle = "#000000";
    tempCtx.fillRect(0, 0, temp.width, temp.height);
  }
  raster.ctx.drawImage(temp, -w / 2, -h / 2, w, h);
  const { smoothness, corners, colors } = state.trace;
  const pieces = await traceCanvas(raster.canvas, { mode: keepColors ? "multicolor" : "single", background: "auto", fill: "#000000", colors, smoothness, corners });
  return mapPieces(pieces, raster.toArtboard);
}

const layerCache = new Map<string, Promise<Piece[]>>();

const domLoaders: LayerLoaders = {
  pieces(o, state) {
    if (o.type === "text") return loadSourcePieces(state, null);
    const key = JSON.stringify([pictureKey(o.src ?? ""), Math.round(o.width), Math.round(o.height), state.artboardWidth, state.artboardHeight, state.paint.mode === "source", state.trace]);
    return remember(layerCache, key, () => traceImageLayer(o, state));
  },
  picture: (o) => loadPicture(o.src ?? ""),
  shard: (state) => (state.boom.shardSvgContent ? loadShard(state.boom.shardSvgContent).catch(() => null) : Promise.resolve(null)),
};

/** The scene of every layer. Tracing is cached, so changing an effect is quick. */
export function createScene(state: TypeboxState, objects: VectorObject[] = [], seamless = false): Promise<Scene> {
  return composeScene(state, objects, domLoaders, seamless);
}

/** Width and height of a text layer's lines at its font, so the box on the artboard fits the text. */
export async function measureTextLayer(o: VectorObject, customFontName: string | null = null): Promise<{ width: number; height: number }> {
  const text = o.text ?? "";
  const size = o.fontSize ?? 120;
  const font = `${o.fontWeight ?? "900"} ${size}px ${getFontFamilyCSS(o.fontFamily ?? "Pretendard", customFontName)}`;
  await document.fonts.load(font, text || " ").catch(() => undefined);
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return { width: size, height: size };
  ctx.font = font;
  const spacing = o.letterSpacing ?? 0;
  const lines = (text || " ").split("\n");
  const width = Math.max(...lines.map((line) => {
    const chars = Array.from(line);
    return chars.reduce((sum, c) => sum + ctx.measureText(c).width, 0) + Math.max(0, chars.length - 1) * spacing;
  }));
  return { width: Math.max(8, Math.ceil(width)), height: Math.max(8, Math.ceil(lines.length * size * (o.lineHeight ?? 1.1))) };
}

function drawShapes(ctx: CanvasRenderingContext2D, shapes: Shape[], gradient: Record<string, CanvasGradient>) {
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const shape of shapes) {
    const path = new Path2D(pathData(shape.contours, shape.open));
    ctx.globalAlpha = shape.opacity ?? 1;
    if (shape.image) {
      const b = bounds([shape]);
      ctx.save();
      ctx.translate(b.cx, b.cy);
      ctx.rotate((shape.image.rotate * Math.PI) / 180);
      ctx.drawImage(shape.image.el as CanvasImageSource, -shape.image.w / 2, -shape.image.h / 2, shape.image.w, shape.image.h);
      ctx.restore();
      continue;
    }
    if (!shape.open && shape.fill !== "none") {
      ctx.fillStyle = shapeFill(ctx, shape, gradient[gradientId(shape.fill) ?? ""] ?? shape.fill);
      ctx.fill(path, "evenodd");
    }
    if (shape.stroke) {
      ctx.strokeStyle = gradient[gradientId(shape.stroke) ?? ""] ?? shape.stroke;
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
  const gradient: Record<string, CanvasGradient> = {};
  for (const [id, g] of Object.entries(sceneGradients(scene))) {
    const made = g.radius ? ctx.createRadialGradient(g.x1, g.y1, 0, g.x1, g.y1, g.radius) : ctx.createLinearGradient(g.x1, g.y1, g.x2, g.y2);
    g.stops.forEach((color, i) => made.addColorStop(Math.max(0, Math.min(1, g.positions?.[i] ?? i / Math.max(1, g.stops.length - 1))), color));
    gradient[id] = made;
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
export async function generateSvgExport(state: TypeboxState, objects: VectorObject[] = [], seamless = false): Promise<string> {
  // With the pattern on, the objects are already inside the repeated artwork.
  const scene = await createScene(state, objects, seamless);
  return sceneToSvg(scene);
}
