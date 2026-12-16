import { createVectorObject, type VectorObject } from "./document.ts";
import { withSubs, type WorldSub } from "./paths.ts";
import { parseSvgPath, shapeToPathData, transformSubs } from "./svg-path.ts";

const MAX_ELEMENTS = 400;

const toHex = (color: string): string => {
  if (!color || color === "none" || color === "transparent") return "none";
  const parts = color.match(/[\d.]+/g);
  if (!color.startsWith("rgb") || !parts || parts.length < 3) return color.startsWith("#") ? color : "#888888";
  if (parts.length > 3 && Number(parts[3]) === 0) return "none";
  return `#${parts.slice(0, 3).map((v) => Math.round(Number(v)).toString(16).padStart(2, "0")).join("")}`;
};

/** Turns SVG code into editable path objects, fitted and centred on the artboard. */
export function importSvg(text: string, artboardWidth: number, artboardHeight: number): VectorObject[] {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const root = doc.documentElement;
  if (root.nodeName.toLowerCase() !== "svg" || doc.querySelector("parsererror")) return [];

  const host = document.createElement("div");
  host.style.cssText = "position:absolute;left:-99999px;top:0;width:0;height:0;overflow:hidden";
  const live = document.importNode(root, true) as unknown as SVGSVGElement;
  live.querySelectorAll("script").forEach((node) => node.remove());
  const vb = live.viewBox.baseVal;
  const width = vb && vb.width > 0 ? vb.width : parseFloat(live.getAttribute("width") ?? "") || 100;
  const height = vb && vb.height > 0 ? vb.height : parseFloat(live.getAttribute("height") ?? "") || 100;
  live.setAttribute("width", String(width));
  live.setAttribute("height", String(height));
  host.appendChild(live);
  document.body.appendChild(host);

  const parts: { subs: WorldSub[]; fill: string; stroke: string; strokeWidth: number; opacity: number }[] = [];
  try {
    const elements = Array.from(live.querySelectorAll("path,rect,circle,ellipse,polygon,polyline,line")).slice(0, MAX_ELEMENTS) as SVGGraphicsElement[];
    for (const el of elements) {
      if (el.closest("defs,clipPath,mask,symbol,pattern,marker")) continue;
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const fill = el.tagName === "line" || el.tagName === "polyline" ? toHex(style.fill) : toHex(style.fill);
      const stroke = toHex(style.stroke);
      if (fill === "none" && stroke === "none") continue;
      const attr = (name: string) => parseFloat(el.getAttribute(name) ?? "") || 0;
      const d = el.tagName === "path" ? el.getAttribute("d") ?? "" : shapeToPathData(el.tagName, attr, el.getAttribute("points") ?? "");
      if (!d) continue;
      let subs: WorldSub[];
      try { subs = parseSvgPath(d); } catch { continue; }
      const m = el.getCTM();
      if (m) subs = transformSubs(subs, m);
      const scale = m ? Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) : 1;
      parts.push({
        subs, fill, stroke,
        strokeWidth: stroke === "none" ? 0 : (parseFloat(style.strokeWidth) || 1) * scale,
        opacity: Math.max(0, Math.min(1, (parseFloat(style.opacity) || 1) * (parseFloat(style.fillOpacity) || 1))),
      });
    }
  } finally {
    host.remove();
  }
  if (!parts.length) return [];

  const all = parts.flatMap((p) => p.subs.flatMap((s) => s.nodes.map((n) => n.p)));
  const minX = Math.min(...all.map((p) => p[0])), maxX = Math.max(...all.map((p) => p[0]));
  const minY = Math.min(...all.map((p) => p[1])), maxY = Math.max(...all.map((p) => p[1]));
  const fit = Math.min((artboardWidth * 0.7) / Math.max(maxX - minX, 1), (artboardHeight * 0.7) / Math.max(maxY - minY, 1));
  const matrix = { a: fit, b: 0, c: 0, d: fit, e: artboardWidth / 2 - ((minX + maxX) / 2) * fit, f: artboardHeight / 2 - ((minY + maxY) / 2) * fit };

  const groupId = parts.length > 1 ? `svg-${Date.now().toString(36)}` : undefined;
  return parts.map((part, index) => {
    const base = createVectorObject("rectangle", 0, 0);
    const open = part.subs.every((s) => !s.closed);
    return withSubs({
      ...base,
      name: `SVG ${index + 1}`,
      fill: open ? "none" : part.fill,
      stroke: part.stroke === "none" ? part.fill : part.stroke,
      strokeWidth: part.strokeWidth * fit,
      opacity: part.opacity,
      ...(groupId ? { groupId } : {}),
    }, transformSubs(part.subs, matrix));
  });
}
