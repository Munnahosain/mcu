import { objectToShapes } from "./paths.ts";
import { pathData, shapeFill, shapesToSvg, type PixelSplitOptions } from "./vector.ts";
import type { FontFamily, FontWeight, GradientSpec, TextAlign } from "./types";
import type { Look } from "./look.ts";

export type VectorShapeKind = "rectangle" | "ellipse" | "triangle" | "star" | "line";

/** Anchor and handles as fractions of the object's box (0 to 1). */
export interface PathNode { x: number; y: number; ix: number; iy: number; ox: number; oy: number }
export interface SubPath { nodes: PathNode[]; closed: boolean }


export interface VectorObject {
  id: string;
  name: string;
  type: VectorShapeKind | "path" | "text" | "image";
  /** Text layers. */
  text?: string;
  fontFamily?: FontFamily;
  fontWeight?: FontWeight;
  fontSize?: number;
  textAlign?: TextAlign;
  letterSpacing?: number;
  lineHeight?: number;
  /** Image layers: a data URL. `vector` turns the picture into outlines, which effects need. */
  src?: string;
  vector?: boolean;
  /** Style and effects of this layer. Missing values mean no effect. */
  look?: Look;
  /** Second colour: with it the fill is a linear gradient at `gradientAngle` degrees. */
  fillB?: string;
  gradientAngle?: number;
  /** Custom gradient with any number of stops. Takes over from `fillB`. */
  gradient?: GradientSpec;
  /** Cuts the object into square cells (see `pixelSplit`). */
  split?: PixelSplitOptions;
  /** Rounded corners for rectangles, in px. */
  radius?: number;
  /** Hard shadow: a copy of the shape moved by x, y. */
  shadow?: { x: number; y: number; color: string; opacity: number };
  /** Objects with the same id move and select together. */
  groupId?: string;
  /** Only for `type: "path"`. */
  subpaths?: SubPath[];
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  hidden: boolean;
  locked: boolean;
}

export interface VectorDocumentV1 {
  version: 1;
  objects: VectorObject[];
}

export const EMPTY_VECTOR_DOCUMENT: VectorDocumentV1 = { version: 1, objects: [] };

export function isVectorDocumentV1(value: unknown): value is VectorDocumentV1 {
  if (!value || typeof value !== "object") return false;
  const doc = value as Partial<VectorDocumentV1>;
  return doc.version === 1 && Array.isArray(doc.objects) && doc.objects.every((item) => {
    if (!item || typeof item !== "object") return false;
    const object = item as Partial<VectorObject>;
    return typeof object.id === "string" && typeof object.name === "string"
      && ["rectangle", "ellipse", "triangle", "star", "line", "path", "text", "image"].includes(object.type ?? "")
      && (object.gradient === undefined || (!!object.gradient && Array.isArray(object.gradient.stops) && object.gradient.stops.length >= 2 && object.gradient.stops.every((s) => Number.isFinite(s.pos) && typeof s.color === "string") && Number.isFinite(object.gradient.angle))) && (object.radius === undefined || Number.isFinite(object.radius)) && (object.shadow === undefined || (!!object.shadow && Number.isFinite(object.shadow.x) && Number.isFinite(object.shadow.y) && typeof object.shadow.color === "string" && Number.isFinite(object.shadow.opacity))) && (object.split === undefined || (!!object.split && typeof object.split === "object" && Object.values(object.split).every((v) => typeof v === "number" && Number.isFinite(v)))) && (object.type !== "path" || (Array.isArray(object.subpaths) && object.subpaths.every((sub) => Array.isArray(sub?.nodes) && sub.nodes.every((n) => [n.x, n.y, n.ix, n.iy, n.ox, n.oy].every((v) => Number.isFinite(v))))))
      && [object.x, object.y, object.width, object.height, object.rotation, object.strokeWidth, object.opacity].every((number) => typeof number === "number" && Number.isFinite(number))
      && typeof object.fill === "string" && typeof object.stroke === "string"
      && typeof object.hidden === "boolean" && typeof object.locked === "boolean";
  });
}

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `layer-${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function createTextObject(x: number, y: number, width: number, height: number, text = "Text", color = "#111111"): VectorObject {
  const id = newId();
  return {
    id, name: "Text", type: "text", text, fontFamily: "Pretendard", fontWeight: "900", fontSize: 120, textAlign: "center", letterSpacing: 0, lineHeight: 1.1,
    x, y, width, height, rotation: 0, fill: color, stroke: "#000000", strokeWidth: 0, opacity: 1, hidden: false, locked: false,
  };
}

export function createImageObject(src: string, name: string, x: number, y: number, width: number, height: number): VectorObject {
  return { id: newId(), name, type: "image", src, vector: false, look: { paint: { mode: "source", colorB: "#3b82f6", colorC: "#ec4899", angle: 0 } }, x, y, width, height, rotation: 0, fill: "#111111", stroke: "#000000", strokeWidth: 0, opacity: 1, hidden: false, locked: false };
}

export function createVectorObject(type: VectorShapeKind, x: number, y: number, width = 180, height = 120): VectorObject {
  const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `shape-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return { id, name: `${type[0].toUpperCase()}${type.slice(1)} ${id.slice(-4)}`, type, x, y, width, height, rotation: 0, fill: "#16c784", stroke: "#0b0d12", strokeWidth: 2, opacity: 1, hidden: false, locked: false };
}

/** Objects that cannot be drawn as a plain canvas or SVG primitive. */
export function usesShapes(o: VectorObject): boolean {
  return o.type === "path" || !!o.split || !!o.shadow || (o.type === "rectangle" && !!o.radius && o.radius > 0) || (!!o.fillB && o.fill !== "none") || !!o.gradient;
}

export function drawVectorObjects(ctx: CanvasRenderingContext2D, objects: VectorObject[], scale = 1) {
  for (const object of objects) {
    if (object.hidden) continue;
    if (usesShapes(object)) {
      ctx.save();
      ctx.scale(scale, scale);
      ctx.globalAlpha = object.opacity;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      for (const shape of objectToShapes(object)) {
        const path = new Path2D(pathData(shape.contours, shape.open));
        if (!shape.open && shape.fill !== "none") { ctx.fillStyle = shapeFill(ctx, shape, shape.fill); ctx.fill(path, "evenodd"); }
        if (shape.stroke) { ctx.strokeStyle = shape.stroke; ctx.lineWidth = shape.strokeWidth ?? 1; ctx.stroke(path); }
      }
      ctx.restore();
      continue;
    }
    const { x, y, width, height } = object;
    ctx.save();
    ctx.globalAlpha = object.opacity;
    ctx.translate((x + width / 2) * scale, (y + height / 2) * scale);
    ctx.rotate((object.rotation * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.beginPath();
    if (object.type === "rectangle") ctx.rect(-width / 2, -height / 2, width, height);
    else if (object.type === "ellipse") ctx.ellipse(0, 0, Math.abs(width / 2), Math.abs(height / 2), 0, 0, Math.PI * 2);
    else if (object.type === "line") { ctx.moveTo(-width / 2, -height / 2); ctx.lineTo(width / 2, height / 2); }
    else {
      const sides = object.type === "triangle" ? 3 : 10;
      const points = object.type === "star" ? 10 : sides;
      for (let i = 0; i < points; i++) {
        const angle = -Math.PI / 2 + (i * Math.PI * 2) / points;
        const radius = object.type === "star" && i % 2 ? 0.42 : 1;
        const px = Math.cos(angle) * width * 0.48 * radius;
        const py = Math.sin(angle) * height * 0.48 * radius;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
    if (object.type !== "line" && object.fill !== "none") { ctx.fillStyle = object.fill; ctx.fill(); }
    if (object.strokeWidth > 0) { ctx.strokeStyle = object.stroke; ctx.lineWidth = object.strokeWidth; ctx.stroke(); }
    ctx.restore();
  }
}

export function vectorObjectsToSvg(objects: VectorObject[]) {
  const escapeAttribute = (value: string) => value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&apos;" })[character]!);
  return objects.filter((object) => !object.hidden).map((o) => {
    if (usesShapes(o)) {
      const { defs, body } = shapesToSvg(objectToShapes(o), `${o.id.replace(/[^a-z0-9]/gi, "")}-`);
      return `<g id="${escapeAttribute(o.id)}" data-name="${escapeAttribute(o.name)}" opacity="${o.opacity}">${defs ? `<defs>${defs}</defs>` : ""}${body}</g>`;
    }
    const common = `transform="rotate(${o.rotation} ${o.x + o.width / 2} ${o.y + o.height / 2})" opacity="${o.opacity}" fill="${o.type === "line" ? "none" : escapeAttribute(o.fill)}" stroke="${escapeAttribute(o.stroke)}" stroke-width="${o.strokeWidth}"`;
    let shape = "";
    if (o.type === "rectangle") shape = `<rect x="${o.x}" y="${o.y}" width="${o.width}" height="${o.height}" rx="0" ${common}/>`;
    else if (o.type === "ellipse") shape = `<ellipse cx="${o.x + o.width / 2}" cy="${o.y + o.height / 2}" rx="${Math.abs(o.width / 2)}" ry="${Math.abs(o.height / 2)}" ${common}/>`;
    else if (o.type === "line") shape = `<line x1="${o.x}" y1="${o.y}" x2="${o.x + o.width}" y2="${o.y + o.height}" ${common}/>`;
    else {
      const points = o.type === "triangle" ? 3 : 10;
      const coords = Array.from({ length: points }, (_, i) => {
        const angle = -Math.PI / 2 + (i * Math.PI * 2) / points;
        const radius = o.type === "star" && i % 2 ? 0.42 : 1;
        return `${o.x + o.width / 2 + Math.cos(angle) * o.width * 0.48 * radius},${o.y + o.height / 2 + Math.sin(angle) * o.height * 0.48 * radius}`;
      }).join(" ");
      shape = `<polygon points="${coords}" ${common}/>`;
    }
    return `<g id="${escapeAttribute(o.id)}" data-name="${escapeAttribute(o.name)}">${shape}</g>`;
  }).join("\n");
}
