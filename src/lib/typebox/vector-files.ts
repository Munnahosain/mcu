/**
 * PDF and EPS files from a scene. Same outlines as the SVG, no raster data.
 * Gradients become their first colour; EPS has no transparency, so opacity is
 * mixed into the colour.
 */
import { gradientId, sceneGradients, type Contour, type Scene, type Shape, type TileInstance } from "./vector.ts";

type Rgb = [number, number, number];

function parseColor(color: string): Rgb {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return [0, 0, 0];
  const hex = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  const n = parseInt(hex, 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const n = (v: number) => (Math.round(v * 1000) / 1000).toString();
const rgb = (c: Rgb) => c.map(n).join(" ");

function solid(scene: Scene, shape: Shape, color: string): Rgb {
  if (shape.gradient) return parseColor(shape.gradient.a);
  const id = gradientId(color);
  if (id) return parseColor(sceneGradients(scene)[id]?.stops[0] ?? "#000000");
  return parseColor(color);
}

function path(contours: Contour[], open: boolean, move: string, line: string, curve: string, close: string): string {
  let out = "";
  for (const c of contours) {
    if (!c.length) continue;
    out += `${n(c[0][0][0])} ${n(c[0][0][1])} ${move}\n`;
    for (const [, b, d, e] of c) out += `${n(b[0])} ${n(b[1])} ${n(d[0])} ${n(d[1])} ${n(e[0])} ${n(e[1])} ${curve}\n`;
    if (!open) out += `${close}\n`;
  }
  void line;
  return out;
}

const matrix = (t: TileInstance) => {
  const a = (t.rotate * Math.PI) / 180, sx = t.scale * (t.flipX ? -1 : 1), sy = t.scale * (t.flipY ? -1 : 1);
  return [sx * Math.cos(a), sx * Math.sin(a), -sy * Math.sin(a), sy * Math.cos(a), t.x, t.y];
};

/* --------------------------------------------------------------------- PDF */

export function sceneToPdf(scene: Scene): Uint8Array {
  const [ox, oy] = scene.origin ?? [0, 0];
  const alphas = new Map<number, string>();
  const alphaName = (a: number) => {
    const key = Math.round(a * 100) / 100;
    if (!alphas.has(key)) alphas.set(key, `G${alphas.size}`);
    return alphas.get(key)!;
  };

  const shapesStream = (shapes: Shape[]) => {
    let s = "";
    for (const shape of shapes) {
      const opacity = shape.opacity ?? 1;
      s += `q\n${opacity < 1 ? `/${alphaName(opacity)} gs\n` : ""}`;
      const fillColor = shape.open || shape.fill === "none" ? null : solid(scene, shape, shape.fill);
      if (fillColor) s += `${rgb(fillColor)} rg\n`;
      if (shape.stroke) s += `${rgb(solid(scene, shape, shape.stroke))} RG\n${n(shape.strokeWidth ?? 1)} w 1 j 1 J\n`;
      s += path(shape.contours, !!shape.open, "m", "l", "c", "h");
      s += fillColor && shape.stroke ? "B*\n" : fillColor ? "f*\n" : shape.stroke ? "S\n" : "n\n";
      s += "Q\n";
    }
    return s;
  };

  const body = shapesStream(scene.shapes);
  let page = `1 0 0 -1 ${n(-ox)} ${n(scene.height + oy)} cm\n`;
  if (scene.background) page += `${rgb(parseColor(scene.background))} rg\n${n(ox)} ${n(oy)} ${n(scene.width)} ${n(scene.height)} re f\n`;
  if (scene.tile) for (const t of scene.tile) page += `q ${matrix(t).map(n).join(" ")} cm /Tile Do Q\n`;
  else page += body;

  const gs = [...alphas].map(([a, name]) => `/${name} << /ca ${a} /CA ${a} >>`).join(" ");
  const resources = `<< /ExtGState << ${gs} >>${scene.tile ? " /XObject << /Tile 5 0 R >>" : ""} >>`;
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(scene.width)} ${n(scene.height)}] /Resources ${resources} /Contents 4 0 R >>`,
    `<< /Length ${page.length} >>\nstream\n${page}endstream`,
  ];
  if (scene.tile) {
    objects.push(`<< /Type /XObject /Subtype /Form /BBox [-100000 -100000 100000 100000] /Resources << /ExtGState << ${gs} >> >> /Length ${body.length} >>\nstream\n${body}endstream`);
  }

  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  // Everything above is ASCII, so character offsets equal byte offsets.
  return new TextEncoder().encode(out);
}

/* --------------------------------------------------------------------- EPS */

export function sceneToEps(scene: Scene): string {
  const [ox, oy] = scene.origin ?? [0, 0];
  const bg = scene.background ? parseColor(scene.background) : ([1, 1, 1] as Rgb);
  const mixed = (c: Rgb, a: number): Rgb => [c[0] * a + bg[0] * (1 - a), c[1] * a + bg[1] * (1 - a), c[2] * a + bg[2] * (1 - a)];

  const shapes = (list: Shape[]) => {
    let s = "";
    for (const shape of list) {
      const a = shape.opacity ?? 1;
      const fillColor = shape.open || shape.fill === "none" ? null : mixed(solid(scene, shape, shape.fill), a);
      const strokeColor = shape.stroke ? mixed(solid(scene, shape, shape.stroke), a) : null;
      s += `newpath\n${path(shape.contours, !!shape.open, "moveto", "lineto", "curveto", "closepath")}`;
      if (fillColor && strokeColor) s += `gsave ${rgb(fillColor)} setrgbcolor eofill grestore\n${rgb(strokeColor)} setrgbcolor ${n(shape.strokeWidth ?? 1)} setlinewidth 1 setlinejoin 1 setlinecap stroke\n`;
      else if (fillColor) s += `${rgb(fillColor)} setrgbcolor eofill\n`;
      else if (strokeColor) s += `${rgb(strokeColor)} setrgbcolor ${n(shape.strokeWidth ?? 1)} setlinewidth 1 setlinejoin 1 setlinecap stroke\n`;
      else s += "newpath\n";
    }
    return s;
  };

  let out = `%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 ${Math.ceil(scene.width)} ${Math.ceil(scene.height)}\n%%HiResBoundingBox: 0 0 ${n(scene.width)} ${n(scene.height)}\n%%Creator: MCUSTOCK Typebox\n%%EndComments\ngsave\n0 ${n(scene.height)} translate 1 -1 scale\n${n(-ox)} ${n(-oy)} translate\n`;
  if (scene.background) out += `${rgb(bg)} setrgbcolor ${n(ox)} ${n(oy)} ${n(scene.width)} ${n(scene.height)} rectfill\n`;
  if (scene.tile) {
    out += `/tile {\n${shapes(scene.shapes)}} def\n`;
    for (const t of scene.tile) out += `gsave ${n(t.x)} ${n(t.y)} translate ${n(t.rotate)} rotate ${n(t.scale * (t.flipX ? -1 : 1))} ${n(t.scale * (t.flipY ? -1 : 1))} scale tile grestore\n`;
  } else {
    out += shapes(scene.shapes);
  }
  return `${out}grestore\nshowpage\n%%EOF\n`;
}
