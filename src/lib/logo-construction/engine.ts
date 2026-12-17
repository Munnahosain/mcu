// Logo construction engine: turns an SVG logo into normalised cubic contours and
// derives the construction geometry designers draw by hand — anchors, handles,
// gridlines, construction circles, diagonals and clearspace — then renders it
// all as a layered SVG (Illustrator friendly: one <g id> per layer).
//
// Browser only (uses DOMParser + getScreenCTM to resolve transforms).

import DOMPurify from "dompurify";

// ---------------------------------------------------------------- types

export interface Pt { x: number; y: number }

export interface Seg {
  p0: Pt;
  c1: Pt;
  c2: Pt;
  p3: Pt;
  line: boolean;
}

export interface Contour {
  segs: Seg[];
  closed: boolean;
}

export interface LogoShape {
  contours: Contour[];
  fill: string; // css colour or "none"
  stroke: string;
  strokeWidth: number;
  fillRule: "nonzero" | "evenodd";
  opacity: number;
}

export interface Box { x: number; y: number; w: number; h: number }

export interface ParsedLogo {
  shapes: LogoShape[];
  bbox: Box;
  /** gradient definitions (already in root coordinates) referenced by shape fills as url(#lg-N) */
  defs?: string[];
}

export interface Circle { cx: number; cy: number; r: number; weight: number }
export interface Diagonal { x: number; y: number; angle: number; weight: number }

export interface Construction {
  anchors: Pt[];
  handles: { from: Pt; to: Pt }[];
  vLines: number[];
  hLines: number[];
  circles: Circle[];
  diagonals: Diagonal[];
}

export interface DetectOptions {
  /** 0 = strict (only true circular arcs) … 100 = loose (fit circles to most curves). */
  circleTolerance: number;
  /** Max circles drawn, biggest-weight first. */
  maxCircles: number;
  /** Minimum alignment hits for a gridline (1 = every tangent, 4 = only strong alignments). */
  gridSensitivity: number;
  /** Max diagonal guides (default 16). */
  maxDiagonals?: number;
  /** Max interior gridlines per axis, strongest first (default 24). The bounding box edges are always kept. */
  maxGridLines?: number;
}

export const DEFAULT_DETECT: DetectOptions = {
  circleTolerance: 30,
  maxCircles: 12,
  gridSensitivity: 1,
};

// ---------------------------------------------------------------- math helpers

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

function bez(s: Seg, t: number): Pt {
  const mt = 1 - t;
  const a = mt * mt * mt, b = 3 * mt * mt * t, c = 3 * mt * t * t, d = t * t * t;
  return {
    x: a * s.p0.x + b * s.c1.x + c * s.c2.x + d * s.p3.x,
    y: a * s.p0.y + b * s.c1.y + c * s.c2.y + d * s.p3.y,
  };
}

/** Roots in [0,1] of the derivative of a 1D cubic bezier (tangent extrema). */
function derivRoots(p0: number, p1: number, p2: number, p3: number): number[] {
  const a = 3 * (-p0 + 3 * p1 - 3 * p2 + p3);
  const b = 6 * (p0 - 2 * p1 + p2);
  const c = 3 * (p1 - p0);
  const out: number[] = [];
  const eps = 1e-9;
  if (Math.abs(a) < eps) {
    if (Math.abs(b) > eps) out.push(-c / b);
  } else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      out.push((-b + sq) / (2 * a), (-b - sq) / (2 * a));
    }
  }
  return out.filter((t) => t >= -1e-6 && t <= 1 + 1e-6).map((t) => Math.min(1, Math.max(0, t)));
}

function circle3(a: Pt, b: Pt, c: Pt): { cx: number; cy: number; r: number } | null {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-9) return null;
  const a2 = a.x * a.x + a.y * a.y, b2 = b.x * b.x + b.y * b.y, c2 = c.x * c.x + c.y * c.y;
  const cx = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d;
  const cy = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d;
  return { cx, cy, r: Math.hypot(a.x - cx, a.y - cy) };
}

function segLength(s: Seg): number {
  if (s.line) return dist(s.p0, s.p3);
  let len = 0;
  let prev = s.p0;
  for (let i = 1; i <= 10; i++) {
    const p = bez(s, i / 10);
    len += dist(prev, p);
    prev = p;
  }
  return len;
}

function lineSeg(a: Pt, b: Pt): Seg {
  return { p0: a, c1: lerp(a, b, 1 / 3), c2: lerp(a, b, 2 / 3), p3: b, line: true };
}

// ---------------------------------------------------------------- path data parsing

/** Converts an SVG elliptical arc into cubic segments (absolute coords). */
function arcToCubics(
  x1: number, y1: number, rxIn: number, ryIn: number, phiDeg: number,
  largeArc: number, sweep: number, x2: number, y2: number
): Seg[] {
  if (x1 === x2 && y1 === y2) return [];
  let rx = Math.abs(rxIn), ry = Math.abs(ryIn);
  if (!rx || !ry) return [lineSeg({ x: x1, y: y1 }, { x: x2, y: y2 })];

  const phi = (phiDeg * Math.PI) / 180;
  const cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const x1p = cos * dx + sin * dy;
  const y1p = -sin * dx + cos * dy;

  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }

  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  const coef = (largeArc === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cxp = (coef * rx * y1p) / ry;
  const cyp = (-coef * ry * x1p) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;

  const angle = (ux: number, uy: number, vx: number, vy: number) =>
    Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);

  const theta1 = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dTheta = angle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!sweep && dTheta > 0) dTheta -= 2 * Math.PI;
  if (sweep && dTheta < 0) dTheta += 2 * Math.PI;

  const n = Math.max(1, Math.ceil(Math.abs(dTheta) / (Math.PI / 2) - 1e-7));
  const delta = dTheta / n;
  const t = (4 / 3) * Math.tan(delta / 4);
  const map = (u: number, v: number): Pt => ({
    x: cos * rx * u - sin * ry * v + cx,
    y: sin * rx * u + cos * ry * v + cy,
  });

  const out: Seg[] = [];
  let prev: Pt = { x: x1, y: y1 };
  for (let i = 0; i < n; i++) {
    const a1 = theta1 + i * delta;
    const a2 = a1 + delta;
    const c1 = map(Math.cos(a1) - t * Math.sin(a1), Math.sin(a1) + t * Math.cos(a1));
    const c2 = map(Math.cos(a2) + t * Math.sin(a2), Math.sin(a2) - t * Math.cos(a2));
    const end = i === n - 1 ? { x: x2, y: y2 } : map(Math.cos(a2), Math.sin(a2));
    out.push({ p0: prev, c1, c2, p3: end, line: false });
    prev = end;
  }
  return out;
}

/** Parses SVG path data into absolute cubic contours. */
export function parsePathData(d: string): Contour[] {
  let i = 0;
  const n = d.length;
  const isCmd = (c: string) => /[MmLlHhVvCcSsQqTtAaZz]/.test(c);
  const skip = () => {
    while (i < n && /[\s,]/.test(d[i])) i++;
  };
  const readNum = (): number | null => {
    skip();
    const m = /^[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/.exec(d.slice(i, i + 40));
    if (!m) return null;
    i += m[0].length;
    return parseFloat(m[0]);
  };
  const readFlag = (): number | null => {
    skip();
    if (d[i] === "0" || d[i] === "1") return Number(d[i++]);
    return null;
  };

  const contours: Contour[] = [];
  let cur: Contour | null = null;
  let pos: Pt = { x: 0, y: 0 };
  let start: Pt = { x: 0, y: 0 };
  let lastCtrl: Pt | null = null;
  let lastQuad: Pt | null = null;
  let cmd = "";

  const push = (s: Seg) => {
    if (!cur) {
      cur = { segs: [], closed: false };
      contours.push(cur);
    }
    cur.segs.push(s);
  };

  while (i < n) {
    skip();
    if (i >= n) break;
    if (isCmd(d[i])) cmd = d[i++];
    else if (!cmd) break;

    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    const ox = rel ? pos.x : 0;
    const oy = rel ? pos.y : 0;

    if (C === "Z") {
      if (cur) {
        if (dist(pos, start) > 1e-6) push(lineSeg(pos, start));
        (cur as Contour).closed = true;
      }
      cur = null;
      pos = start;
      lastCtrl = lastQuad = null;
      continue;
    }

    if (C === "M") {
      const x = readNum(), y = readNum();
      if (x === null || y === null) break;
      pos = { x: ox + x, y: oy + y };
      start = pos;
      cur = null;
      cmd = rel ? "l" : "L"; // subsequent pairs are implicit linetos
      lastCtrl = lastQuad = null;
      continue;
    }

    if (C === "L") {
      const x = readNum(), y = readNum();
      if (x === null || y === null) break;
      const p = { x: ox + x, y: oy + y };
      push(lineSeg(pos, p));
      pos = p;
      lastCtrl = lastQuad = null;
    } else if (C === "H") {
      const x = readNum();
      if (x === null) break;
      const p = { x: ox + x, y: pos.y };
      push(lineSeg(pos, p));
      pos = p;
      lastCtrl = lastQuad = null;
    } else if (C === "V") {
      const y = readNum();
      if (y === null) break;
      const p = { x: pos.x, y: oy + y };
      push(lineSeg(pos, p));
      pos = p;
      lastCtrl = lastQuad = null;
    } else if (C === "C" || C === "S") {
      let c1: Pt;
      if (C === "C") {
        const x1 = readNum(), y1 = readNum();
        if (x1 === null || y1 === null) break;
        c1 = { x: ox + x1, y: oy + y1 };
      } else {
        c1 = lastCtrl ? { x: 2 * pos.x - lastCtrl.x, y: 2 * pos.y - lastCtrl.y } : pos;
      }
      const x2 = readNum(), y2 = readNum(), x = readNum(), y = readNum();
      if (x2 === null || y2 === null || x === null || y === null) break;
      const c2 = { x: ox + x2, y: oy + y2 };
      const p = { x: ox + x, y: oy + y };
      push({ p0: pos, c1, c2, p3: p, line: false });
      lastCtrl = c2;
      lastQuad = null;
      pos = p;
    } else if (C === "Q" || C === "T") {
      let q: Pt;
      if (C === "Q") {
        const x1 = readNum(), y1 = readNum();
        if (x1 === null || y1 === null) break;
        q = { x: ox + x1, y: oy + y1 };
      } else {
        q = lastQuad ? { x: 2 * pos.x - lastQuad.x, y: 2 * pos.y - lastQuad.y } : pos;
      }
      const x = readNum(), y = readNum();
      if (x === null || y === null) break;
      const p = { x: ox + x, y: oy + y };
      push({ p0: pos, c1: lerp(pos, q, 2 / 3), c2: lerp(p, q, 2 / 3), p3: p, line: false });
      lastQuad = q;
      lastCtrl = null;
      pos = p;
    } else if (C === "A") {
      const rx = readNum(), ry = readNum(), rot = readNum();
      const fa = readFlag(), fs = readFlag();
      const x = readNum(), y = readNum();
      if (rx === null || ry === null || rot === null || fa === null || fs === null || x === null || y === null) break;
      const p = { x: ox + x, y: oy + y };
      arcToCubics(pos.x, pos.y, rx, ry, rot, fa, fs, p.x, p.y).forEach(push);
      pos = p;
      lastCtrl = lastQuad = null;
    } else {
      break;
    }
  }

  return contours.filter((c) => c.segs.length > 0);
}

// ---------------------------------------------------------------- SVG → shapes

function shapeToPathData(el: Element): string | null {
  const num = (name: string) => parseFloat(el.getAttribute(name) || "0") || 0;
  switch (el.tagName.toLowerCase()) {
    case "path":
      return el.getAttribute("d");
    case "rect": {
      const x = num("x"), y = num("y"), w = num("width"), h = num("height");
      if (w <= 0 || h <= 0) return null;
      let rx = el.hasAttribute("rx") ? num("rx") : el.hasAttribute("ry") ? num("ry") : 0;
      let ry = el.hasAttribute("ry") ? num("ry") : rx;
      rx = Math.min(rx, w / 2);
      ry = Math.min(ry, h / 2);
      if (!rx || !ry) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
      return `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`;
    }
    case "circle":
    case "ellipse": {
      const cx = num("cx"), cy = num("cy");
      const rx = el.tagName.toLowerCase() === "circle" ? num("r") : num("rx");
      const ry = el.tagName.toLowerCase() === "circle" ? num("r") : num("ry");
      if (rx <= 0 || ry <= 0) return null;
      return `M${cx - rx} ${cy}A${rx} ${ry} 0 0 1 ${cx} ${cy - ry}A${rx} ${ry} 0 0 1 ${cx + rx} ${cy}A${rx} ${ry} 0 0 1 ${cx} ${cy + ry}A${rx} ${ry} 0 0 1 ${cx - rx} ${cy}Z`;
    }
    case "line":
      return `M${num("x1")} ${num("y1")}L${num("x2")} ${num("y2")}`;
    case "polyline":
    case "polygon": {
      const pts = (el.getAttribute("points") || "").trim();
      if (!pts) return null;
      return `M${pts}${el.tagName.toLowerCase() === "polygon" ? "Z" : ""}`;
    }
    default:
      return null;
  }
}

function applyMatrix(m: DOMMatrix, p: Pt): Pt {
  return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f };
}

function bboxOf(contours: Contour[]): Box | null {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of contours) {
    for (const s of c.segs) {
      const ts = s.line ? [0, 1] : [0, 1, ...derivRoots(s.p0.x, s.c1.x, s.c2.x, s.p3.x), ...derivRoots(s.p0.y, s.c1.y, s.c2.y, s.p3.y)];
      for (const t of ts) {
        const p = bez(s, t);
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      }
    }
  }
  if (!isFinite(minX)) return null;
  return { x: minX, y: minY, w: Math.max(maxX - minX, 1e-6), h: Math.max(maxY - minY, 1e-6) };
}

const XLINK = "http://www.w3.org/1999/xlink";
const hrefOf = (el: Element) => el.getAttribute("href") ?? el.getAttributeNS(XLINK, "href") ?? "";

/** Walks up the tree for every element's opacity so group opacity is not lost. */
function chainOpacity(el: Element, stop: Element): number {
  let o = 1;
  for (let n: Element | null = el; n && n !== stop.parentElement; n = n.parentElement) {
    const v = parseFloat(getComputedStyle(n).opacity);
    if (!isNaN(v)) o *= v;
    if (n === stop) break;
  }
  return o;
}

/**
 * Turns `url(#id)` paint into a gradient def expressed in root coordinates.
 * Returns the new paint ("url(#lg-N)") or a flat fallback colour (average stop).
 */
function resolveGradient(svg: SVGSVGElement, ref: string, m: DOMMatrix, defs: string[]): string {
  const id = /url\(["']?#([^"')]+)["']?\)/.exec(ref)?.[1];
  const g = id ? svg.querySelector(`[id="${id.replace(/"/g, "")}"]`) : null;
  if (!g) return "#111111";
  const tag = g.tagName.toLowerCase();
  if (tag !== "lineargradient" && tag !== "radialgradient") return "#111111";

  // inherit stops / attributes through href chains
  const chain: Element[] = [g];
  for (let cur: Element = g, i = 0; i < 6; i++) {
    const ref2 = hrefOf(cur);
    const next = ref2.startsWith("#") ? svg.querySelector(`[id="${ref2.slice(1)}"]`) : null;
    if (!next) break;
    chain.push(next);
    cur = next;
  }
  const attr = (n: string) => chain.map((c) => c.getAttribute(n)).find((v) => v !== null && v !== undefined) ?? null;
  const stopsEl = chain.find((c) => c.querySelector("stop"));
  const stops = stopsEl ? Array.from(stopsEl.querySelectorAll("stop")) : [];
  if (!stops.length) return "#111111";
  const stopMarkup = stops.map((st) => {
    const cs = getComputedStyle(st);
    const off = st.getAttribute("offset") ?? "0";
    const color = cs.stopColor || "#000";
    const op = cs.stopOpacity || "1";
    return `<stop offset="${off}" stop-color="${color}" stop-opacity="${op}"/>`;
  }).join("");

  const units = attr("gradientUnits") === "userSpaceOnUse" ? "userSpaceOnUse" : "objectBoundingBox";
  const gt = attr("gradientTransform");
  let gm = new DOMMatrix();
  if (gt) { try { gm = new DOMMatrix(gt); } catch { /* ignore */ } }
  const full = units === "userSpaceOnUse" ? m.multiply(gm) : gm;
  const pt = (x: number, y: number) => {
    const q = new DOMPoint(x, y).matrixTransform(units === "userSpaceOnUse" ? m.multiply(gm) : new DOMMatrix());
    return q;
  };
  const num = (n: string, d: number) => {
    const v = attr(n);
    if (v === null) return d;
    const f = parseFloat(v);
    return v.trim().endsWith("%") ? f / 100 : f;
  };
  const gid = `lg-${defs.length}`;
  if (tag === "lineargradient") {
    const a = pt(num("x1", 0), num("y1", 0));
    const b = pt(num("x2", units === "userSpaceOnUse" ? 0 : 1), num("y2", 0));
    const extra = units === "objectBoundingBox" && gt ? ` gradientTransform="${gt}"` : "";
    defs.push(`<linearGradient id="${gid}" gradientUnits="${units}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"${extra}>${stopMarkup}</linearGradient>`);
  } else {
    const c = pt(num("cx", 0.5), num("cy", 0.5));
    const f2 = pt(num("fx", num("cx", 0.5)), num("fy", num("cy", 0.5)));
    const sc = units === "userSpaceOnUse" ? Math.sqrt(Math.abs(full.a * full.d - full.b * full.c)) / (Math.sqrt(Math.abs(gm.a * gm.d - gm.b * gm.c)) || 1) : 1;
    const r = num("r", units === "userSpaceOnUse" ? 0 : 0.5) * (units === "userSpaceOnUse" ? sc : 1);
    const extra = units === "objectBoundingBox" && gt ? ` gradientTransform="${gt}"` : "";
    defs.push(`<radialGradient id="${gid}" gradientUnits="${units}" cx="${c.x}" cy="${c.y}" fx="${f2.x}" fy="${f2.y}" r="${r}"${extra}>${stopMarkup}</radialGradient>`);
  }
  return `url(#${gid})`;
}

/** Parses an SVG document string into normalised shapes in root viewBox space. */
export function parseSvgLogo(svgText: string): ParsedLogo {
  // Sanitise into a DOM fragment so elements keep the SVG namespace.
  const fragment = DOMPurify.sanitize(svgText, {
    USE_PROFILES: { svg: true, svgFilters: true },
    RETURN_DOM_FRAGMENT: true,
  }) as DocumentFragment;
  const root = fragment.querySelector("svg");
  if (!root) throw new Error("This file is not a valid SVG.");

  const host = document.createElement("div");
  host.style.cssText = "position:absolute;left:-100000px;top:0;width:1000px;height:1000px;opacity:0;pointer-events:none;";
  const svg = document.importNode(root, true) as unknown as SVGSVGElement;
  if (!svg.getAttribute("width") && !svg.getAttribute("viewBox")) svg.setAttribute("width", "1000");
  host.appendChild(svg);
  document.body.appendChild(host);

  try {
    const rootCtm = svg.getScreenCTM();
    if (!rootCtm) throw new Error("Could not read the SVG layout.");
    const toRoot = rootCtm.inverse();
    const shapes: LogoShape[] = [];
    const defs: string[] = [];

    svg.querySelectorAll("path,rect,circle,ellipse,line,polyline,polygon").forEach((el) => {
      if (el.closest("defs,clipPath,mask,symbol,pattern,marker")) return;
      const d = shapeToPathData(el);
      if (!d) return;
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return;

      const ctm = (el as SVGGraphicsElement).getScreenCTM();
      const m = ctm ? toRoot.multiply(ctm) : new DOMMatrix();
      const contours = parsePathData(d).map((c) => ({
        closed: c.closed,
        segs: c.segs.map((s) => ({
          p0: applyMatrix(m, s.p0),
          c1: applyMatrix(m, s.c1),
          c2: applyMatrix(m, s.c2),
          p3: applyMatrix(m, s.p3),
          line: s.line,
        })),
      }));
      if (!contours.length) return;

      const fill = style.fill && !style.fill.startsWith("url(") ? style.fill : style.fill?.startsWith("url(") ? resolveGradient(svg, style.fill, m, defs) : "none";
      const stroke = style.stroke && style.stroke !== "none" && !style.stroke.startsWith("url(") ? style.stroke : style.stroke?.startsWith("url(") ? resolveGradient(svg, style.stroke, m, defs) : "none";
      const scale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1;
      shapes.push({
        contours,
        fill,
        stroke,
        strokeWidth: (parseFloat(style.strokeWidth) || 0) * scale,
        fillRule: style.fillRule === "evenodd" ? "evenodd" : "nonzero",
        opacity: chainOpacity(el, svg) * (isNaN(parseFloat(style.fillOpacity)) ? 1 : parseFloat(style.fillOpacity)),
      });
    });

    const bbox = bboxOf(shapes.flatMap((s) => s.contours));
    if (!bbox) throw new Error("No vector shapes found in this SVG.");
    return { shapes, bbox, defs: defs.length ? defs : undefined };
  } finally {
    host.remove();
  }
}

// ---------------------------------------------------------------- detection

function cluster1D(values: { v: number; w: number }[], tol: number): { v: number; w: number }[] {
  const sorted = [...values].sort((a, b) => a.v - b.v);
  const out: { v: number; w: number; sum: number }[] = [];
  for (const item of sorted) {
    const last = out[out.length - 1];
    if (last && item.v - last.v <= tol) {
      last.sum += item.v * item.w;
      last.w += item.w;
      last.v = last.sum / last.w;
    } else {
      out.push({ v: item.v, w: item.w, sum: item.v * item.w });
    }
  }
  return out.map(({ v, w }) => ({ v, w }));
}

export function detectConstruction(logo: ParsedLogo, opts: DetectOptions = DEFAULT_DETECT): Construction {
  const size = Math.max(logo.bbox.w, logo.bbox.h);
  const tol = size * 0.004;
  const segs = logo.shapes.flatMap((s) => s.contours.flatMap((c) => c.segs));

  // anchors & handles
  const anchorMap = new Map<string, Pt>();
  const key = (p: Pt) => `${Math.round(p.x / (tol * 0.5))}:${Math.round(p.y / (tol * 0.5))}`;
  const handles: { from: Pt; to: Pt }[] = [];
  for (const s of segs) {
    anchorMap.set(key(s.p0), s.p0);
    anchorMap.set(key(s.p3), s.p3);
    if (!s.line) {
      if (dist(s.p0, s.c1) > tol) handles.push({ from: s.p0, to: s.c1 });
      if (dist(s.p3, s.c2) > tol) handles.push({ from: s.p3, to: s.c2 });
    }
  }

  // gridlines: positions where the outline runs/turns exactly horizontal or vertical
  const xs: { v: number; w: number }[] = [];
  const ys: { v: number; w: number }[] = [];
  const angTol = Math.sin((1.5 * Math.PI) / 180);
  for (const s of segs) {
    if (s.line) {
      const len = dist(s.p0, s.p3);
      if (len < tol) continue;
      const dx = Math.abs(s.p3.x - s.p0.x) / len;
      const dy = Math.abs(s.p3.y - s.p0.y) / len;
      if (dx < angTol) xs.push({ v: (s.p0.x + s.p3.x) / 2, w: 1 });
      if (dy < angTol) ys.push({ v: (s.p0.y + s.p3.y) / 2, w: 1 });
    } else {
      for (const t of derivRoots(s.p0.x, s.c1.x, s.c2.x, s.p3.x)) xs.push({ v: bez(s, t).x, w: 1 });
      for (const t of derivRoots(s.p0.y, s.c1.y, s.c2.y, s.p3.y)) ys.push({ v: bez(s, t).y, w: 1 });
    }
  }
  const { x, y, w, h } = logo.bbox;
  const minHits = Math.max(1, opts.gridSensitivity);
  const gridCap = Math.max(0, opts.maxGridLines ?? 24);
  const pickLines = (vals: { v: number; w: number }[], edges: number[], lo: number, hi: number) => {
    const span = hi - lo;
    const clustered = cluster1D(vals, tol * 1.5)
      .filter((c) => c.w >= minHits)
      // a line hugging the bounding box edge adds nothing: the edge itself is drawn
      .filter((c) => c.v - lo > span * 0.015 && hi - c.v > span * 0.015)
      .sort((a, b) => b.w - a.w)
      .slice(0, gridCap) // traced/complex artwork can produce hundreds; keep the strongest
      .map((c) => c.v);
    return cluster1D([...clustered, ...edges].map((v) => ({ v, w: 1 })), tol * 1.5).map((c) => c.v);
  };
  const vLines = pickLines(xs, [x, x + w], x, x + w);
  const hLines = pickLines(ys, [y, y + h], y, y + h);

  // construction circles: fit a circle per curve segment, keep good fits, merge equals
  const strictness = 1 - opts.circleTolerance / 100; // 1 strict … 0 loose
  const raw: Circle[] = [];
  for (const s of segs) {
    if (s.line) continue;
    const mid = bez(s, 0.5);
    const c = circle3(s.p0, mid, s.p3);
    if (!c || c.r > size * 2.5 || c.r < size * 0.01) continue;
    const errTol = size * (0.002 + (1 - strictness) * 0.03) + c.r * (0.01 + (1 - strictness) * 0.08);
    const err = Math.max(
      Math.abs(dist(bez(s, 0.25), { x: c.cx, y: c.cy }) - c.r),
      Math.abs(dist(bez(s, 0.75), { x: c.cx, y: c.cy }) - c.r)
    );
    if (err > errTol) continue;
    const sweep = segLength(s) / c.r;
    if (sweep < 0.15) continue;
    raw.push({ cx: c.cx, cy: c.cy, r: c.r, weight: sweep });
  }
  const merged: Circle[] = [];
  const cTol = size * 0.012;
  for (const c of raw.sort((a, b) => b.weight - a.weight)) {
    const hit = merged.find((m) => Math.hypot(m.cx - c.cx, m.cy - c.cy) < cTol + m.r * 0.03 && Math.abs(m.r - c.r) < cTol + m.r * 0.03);
    if (hit) {
      const tw = hit.weight + c.weight;
      hit.cx = (hit.cx * hit.weight + c.cx * c.weight) / tw;
      hit.cy = (hit.cy * hit.weight + c.cy * c.weight) / tw;
      hit.r = (hit.r * hit.weight + c.r * c.weight) / tw;
      hit.weight = tw;
    } else {
      merged.push({ ...c });
    }
  }
  const circles = merged
    .filter((c) => c.weight >= 0.35)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, Math.max(0, opts.maxCircles));

  // diagonals: long straight edges that are not axis aligned
  const diags: Diagonal[] = [];
  for (const s of segs) {
    if (!s.line) continue;
    const len = dist(s.p0, s.p3);
    if (len < size * 0.04) continue;
    let ang = Math.atan2(s.p3.y - s.p0.y, s.p3.x - s.p0.x);
    if (ang < 0) ang += Math.PI;
    if (ang >= Math.PI) ang -= Math.PI;
    const deg = (ang * 180) / Math.PI;
    if (deg < 2 || deg > 178 || Math.abs(deg - 90) < 2) continue;
    const mx = (s.p0.x + s.p3.x) / 2, my = (s.p0.y + s.p3.y) / 2;
    const offset = mx * Math.sin(ang) - my * Math.cos(ang);
    const hit = diags.find((dg) => {
      const dAng = Math.abs(dg.angle - ang);
      const o2 = dg.x * Math.sin(dg.angle) - dg.y * Math.cos(dg.angle);
      return Math.min(dAng, Math.PI - dAng) < 0.02 && Math.abs(o2 - offset) < tol * 2;
    });
    if (hit) hit.weight += len;
    else diags.push({ x: mx, y: my, angle: ang, weight: len });
  }
  const diagonals = diags.sort((a, b) => b.weight - a.weight).slice(0, Math.max(0, opts.maxDiagonals ?? 16));

  return { anchors: [...anchorMap.values()], handles, vLines, hLines, circles, diagonals };
}

// ---------------------------------------------------------------- rendering

export type LogoDisplay = "filled" | "faded" | "outline" | "hidden";
export type LogoColor = "original" | "mono";
export type SketchStyle = "clean" | "pencil";
export type Background = "light" | "dark" | "transparent";
export type ClearspaceBasis = "height" | "width";

export interface RenderOptions {
  layers: {
    anchors: boolean;
    handles: boolean;
    outlines: boolean;
    gridlines: boolean;
    circles: boolean;
    diagonals: boolean;
    clearspace: boolean;
  };
  logoDisplay: LogoDisplay;
  logoColor: LogoColor;
  style: SketchStyle;
  background: Background;
  accent: string;
  strokeWidth: number; // 0.5 … 3, relative
  clearspaceRatio: number; // 0.05 … 0.5
  clearspaceBasis: ClearspaceBasis;
}

export const DEFAULT_RENDER: RenderOptions = {
  layers: {
    anchors: true,
    handles: true,
    outlines: true,
    gridlines: true,
    circles: true,
    diagonals: true,
    clearspace: false,
  },
  logoDisplay: "faded",
  logoColor: "original",
  style: "clean",
  background: "light",
  accent: "#2F6BFF",
  strokeWidth: 1,
  clearspaceRatio: 0.25,
  clearspaceBasis: "height",
};

const f = (n: number) => (Math.round(n * 100) / 100).toString();
const escAttr = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));

export function contoursToD(contours: Contour[]): string {
  return contours
    .map((c) => {
      if (!c.segs.length) return "";
      const first = c.segs[0].p0;
      const body = c.segs
        .map((s) => (s.line ? `L${f(s.p3.x)} ${f(s.p3.y)}` : `C${f(s.c1.x)} ${f(s.c1.y)} ${f(s.c2.x)} ${f(s.c2.y)} ${f(s.p3.x)} ${f(s.p3.y)}`))
        .join("");
      return `M${f(first.x)} ${f(first.y)}${body}${c.closed ? "Z" : ""}`;
    })
    .join("");
}

/** The viewBox the construction is drawn in (logo bbox + room for clearspace). */
export function constructionView(logo: ParsedLogo, opts: RenderOptions): Box {
  const { x, y, w, h } = logo.bbox;
  const size = Math.max(w, h);
  const unitX = (opts.clearspaceBasis === "height" ? h : w) * opts.clearspaceRatio;
  const pad = opts.layers.clearspace ? unitX * 1.6 : size * 0.18;
  return { x: x - pad, y: y - pad, w: w + pad * 2, h: h + pad * 2 };
}

export function renderConstructionSvg(logo: ParsedLogo, con: Construction, opts: RenderOptions): string {
  const view = constructionView(logo, opts);
  const size = Math.max(view.w, view.h);
  const unit = size / 600;
  const sw = unit * opts.strokeWidth;
  const pencil = opts.style === "pencil";
  const dark = opts.background === "dark";

  const bg = opts.background === "transparent" ? null : pencil ? (dark ? "#1B1A18" : "#F3EFE6") : dark ? "#0F1115" : "#FFFFFF";
  const ink = pencil ? (dark ? "#CFCAC0" : "#5E5B55") : opts.accent;
  const muted = pencil ? (dark ? "#9C978C" : "#8A857B") : opts.accent;
  const monoFill = dark ? "#F5F5F5" : "#111111";

  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(view.x)} ${f(view.y)} ${f(view.w)} ${f(view.h)}" width="${f(view.w)}" height="${f(view.h)}">`);
  out.push(`<defs>${(logo.defs ?? []).join("")}<clipPath id="lc-view"><rect x="${f(view.x)}" y="${f(view.y)}" width="${f(view.w)}" height="${f(view.h)}"/></clipPath>`);
  if (pencil) {
    // Graphite: warp the line like a shaky hand, then break it up with paper-tooth grain.
    const wobble = (id: string, seed: number, amount: number) =>
      `<filter id="${id}" filterUnits="userSpaceOnUse" x="${f(view.x)}" y="${f(view.y)}" width="${f(view.w)}" height="${f(view.h)}" color-interpolation-filters="sRGB">` +
      `<feTurbulence type="fractalNoise" baseFrequency="${(0.028 / unit).toFixed(5)}" numOctaves="3" seed="${seed}" result="warp"/>` +
      `<feDisplacementMap in="SourceGraphic" in2="warp" scale="${f(unit * amount)}" xChannelSelector="R" yChannelSelector="G" result="wob"/>` +
      `<feTurbulence type="fractalNoise" baseFrequency="${(1.15 / unit).toFixed(5)}" numOctaves="2" seed="${seed + 5}" result="tooth"/>` +
      `<feColorMatrix in="tooth" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -3.2 2.55" result="grain"/>` +
      `<feComposite in="wob" in2="grain" operator="in" result="broken"/>` +
      `<feComponentTransfer in="wob" result="soft"><feFuncA type="linear" slope="0.38"/></feComponentTransfer>` +
      `<feMerge><feMergeNode in="soft"/><feMergeNode in="broken"/></feMerge>` +
      `<feGaussianBlur stdDeviation="${f(unit * 0.22)}"/></filter>`;
    out.push(wobble("lc-sketch", 3, 3.4));
    out.push(wobble("lc-sketch2", 11, 4.6));
    const step = unit * 3.6;
    out.push(`<pattern id="lc-hatch" patternUnits="userSpaceOnUse" width="${f(step)}" height="${f(step)}" patternTransform="rotate(48)"><line x1="0" y1="0" x2="0" y2="${f(step)}" stroke="${ink}" stroke-width="${f(unit * 0.85)}"/></pattern>`);
    out.push(`<pattern id="lc-hatch2" patternUnits="userSpaceOnUse" width="${f(step * 1.7)}" height="${f(step * 1.7)}" patternTransform="rotate(-38)"><line x1="0" y1="0" x2="0" y2="${f(step * 1.7)}" stroke="${ink}" stroke-width="${f(unit * 0.7)}"/></pattern>`);
    out.push(`<filter id="lc-paper" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${(0.75 / unit).toFixed(5)}" numOctaves="3" seed="2"/><feColorMatrix type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.32  0 0 0 0 0.28  0 0 0 1.4 -0.35"/></filter>`);
  }
  out.push(`</defs>`);
  if (bg) out.push(`<rect id="Background" x="${f(view.x)}" y="${f(view.y)}" width="${f(view.w)}" height="${f(view.h)}" fill="${bg}"/>`);
  if (bg && pencil) out.push(`<rect id="Paper" x="${f(view.x)}" y="${f(view.y)}" width="${f(view.w)}" height="${f(view.h)}" filter="url(#lc-paper)" opacity="${dark ? 0.12 : 0.22}"/>`);

  // logo
  if (opts.logoDisplay !== "hidden") {
    const op = opts.logoDisplay === "faded" ? 0.22 : 1;
    out.push(`<g id="Logo" opacity="${op}"${pencil ? ' filter="url(#lc-sketch)"' : ""}>`);
    for (const s of logo.shapes) {
      const d = contoursToD(s.contours);
      if (opts.logoDisplay === "outline") {
        out.push(`<path d="${d}" fill="none" stroke="${pencil ? ink : monoFill}" stroke-width="${f(sw * 1.4)}"/>`);
        continue;
      }
      if (pencil && s.fill !== "none") {
        // graphite shading: soft wash + diagonal hatching + cross-hatching, outlined by hand
        out.push(`<path d="${d}" fill="${ink}" fill-opacity="0.12" fill-rule="${s.fillRule}"/>`);
        out.push(`<path d="${d}" fill="url(#lc-hatch)" fill-rule="${s.fillRule}"/>`);
        out.push(`<path d="${d}" fill="url(#lc-hatch2)" fill-rule="${s.fillRule}" opacity="0.55"/>`);
        out.push(`<path d="${d}" fill="none" stroke="${ink}" stroke-width="${f(sw * 1.6)}" stroke-linejoin="round"/>`);
        continue;
      }
      const fill = s.fill === "none" ? "none" : opts.logoColor === "mono" || pencil ? (pencil ? ink : monoFill) : escAttr(s.fill);
      const stroke = s.stroke === "none" ? "" : ` stroke="${opts.logoColor === "mono" || pencil ? (pencil ? ink : monoFill) : escAttr(s.stroke)}" stroke-width="${f(s.strokeWidth)}"`;
      out.push(`<path d="${d}" fill="${fill}" fill-rule="${s.fillRule}"${s.opacity < 1 ? ` opacity="${f(s.opacity)}"` : ""}${stroke}/>`);
    }
    out.push(`</g>`);
  }

  const L = opts.layers;
  const passes = pencil ? ["lc-sketch", "lc-sketch2"] : [null];
  passes.forEach((filter, pass) => {
    const mult = pass === 1 ? 0.45 : 1;
    const filt = filter ? ` filter="url(#${filter})"` : "";
    const clip = ` clip-path="url(#lc-view)"`;
    const suffix = pass === 1 ? " sketch" : "";

    if (L.gridlines) {
      out.push(`<g id="Gridlines${suffix}"${clip}${filt} opacity="${f(0.55 * mult)}" stroke="${muted}" stroke-width="${f(sw * 0.8)}" fill="none">`);
      for (const gx of con.vLines) out.push(`<line x1="${f(gx)}" y1="${f(view.y)}" x2="${f(gx)}" y2="${f(view.y + view.h)}"/>`);
      for (const gy of con.hLines) out.push(`<line x1="${f(view.x)}" y1="${f(gy)}" x2="${f(view.x + view.w)}" y2="${f(gy)}"/>`);
      out.push(`</g>`);
    }
    if (L.diagonals && con.diagonals.length) {
      const len = Math.hypot(view.w, view.h);
      out.push(`<g id="Diagonals${suffix}"${clip}${filt} opacity="${f(0.8 * mult)}" stroke="${muted}" stroke-width="${f(sw * 0.8)}" stroke-dasharray="${f(unit * 6)} ${f(unit * 4)}" fill="none">`);
      for (const dg of con.diagonals) {
        const dx = Math.cos(dg.angle) * len, dy = Math.sin(dg.angle) * len;
        out.push(`<line x1="${f(dg.x - dx)}" y1="${f(dg.y - dy)}" x2="${f(dg.x + dx)}" y2="${f(dg.y + dy)}"/>`);
      }
      out.push(`</g>`);
    }
    if (L.circles && con.circles.length) {
      out.push(`<g id="Circles${suffix}"${clip}${filt} opacity="${f(mult)}" stroke="${ink}" stroke-width="${f(sw)}" fill="none">`);
      for (const c of con.circles) out.push(`<circle cx="${f(c.cx)}" cy="${f(c.cy)}" r="${f(c.r)}"/>`);
      if (!pencil) for (const c of con.circles) out.push(`<circle cx="${f(c.cx)}" cy="${f(c.cy)}" r="${f(unit * 1.6)}" fill="${ink}" stroke="none"/>`);
      out.push(`</g>`);
    }
    if (L.outlines) {
      out.push(`<g id="Outlines${suffix}"${filt} opacity="${f(mult)}" stroke="${ink}" stroke-width="${f(sw * 1.3)}" fill="none" stroke-linejoin="round">`);
      for (const s of logo.shapes) out.push(`<path d="${contoursToD(s.contours)}"/>`);
      out.push(`</g>`);
    }
  });

  if (L.handles && !pencil) {
    out.push(`<g id="Handles" stroke="${ink}" stroke-width="${f(sw * 0.7)}" fill="${bg ?? "#FFFFFF"}">`);
    for (const hd of con.handles) out.push(`<line x1="${f(hd.from.x)}" y1="${f(hd.from.y)}" x2="${f(hd.to.x)}" y2="${f(hd.to.y)}"/>`);
    for (const hd of con.handles) out.push(`<circle cx="${f(hd.to.x)}" cy="${f(hd.to.y)}" r="${f(unit * 2.2)}"/>`);
    out.push(`</g>`);
  }
  if (L.anchors && !pencil) {
    const a = unit * 3.6;
    out.push(`<g id="Anchors" stroke="${ink}" stroke-width="${f(sw * 0.9)}" fill="${bg ?? "#FFFFFF"}">`);
    for (const p of con.anchors) out.push(`<rect x="${f(p.x - a / 2)}" y="${f(p.y - a / 2)}" width="${f(a)}" height="${f(a)}"/>`);
    out.push(`</g>`);
  }

  if (L.clearspace) {
    const { x, y, w, h } = logo.bbox;
    const u = (opts.clearspaceBasis === "height" ? h : w) * opts.clearspaceRatio;
    const col = pencil ? ink : "#E5484D";
    const fontSize = Math.max(unit * 9, u * 0.42);
    out.push(`<g id="Clearspace" stroke="${col}" stroke-width="${f(sw)}" fill="none"${pencil ? ' filter="url(#lc-sketch)"' : ""}>`);
    out.push(`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" stroke-dasharray="${f(unit * 4)} ${f(unit * 3)}"/>`);
    out.push(`<rect x="${f(x - u)}" y="${f(y - u)}" width="${f(w + 2 * u)}" height="${f(h + 2 * u)}"/>`);
    const boxes: Pt[] = [
      { x: x + w / 2 - u / 2, y: y - u },
      { x: x + w / 2 - u / 2, y: y + h },
      { x: x - u, y: y + h / 2 - u / 2 },
      { x: x + w, y: y + h / 2 - u / 2 },
    ];
    for (const b of boxes) {
      out.push(`<rect x="${f(b.x)}" y="${f(b.y)}" width="${f(u)}" height="${f(u)}" fill="${col}" fill-opacity="0.12"/>`);
      out.push(`<text x="${f(b.x + u / 2)}" y="${f(b.y + u / 2)}" fill="${col}" stroke="none" font-family="Inter, Helvetica, Arial, sans-serif" font-style="italic" font-size="${f(fontSize)}" text-anchor="middle" dominant-baseline="central">x</text>`);
    }
    out.push(`</g>`);
  }

  out.push(`</svg>`);
  return out.join("\n");
}

// ---------------------------------------------------------------- input helpers

export const svgToDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export function dataUrlToText(dataUrl: string): string | null {
  const m = /^data:image\/svg\+xml(;[^,]*)?,([\s\S]*)$/.exec(dataUrl);
  if (!m) return null;
  const isBase64 = (m[1] || "").includes("base64");
  try {
    if (!isBase64) return decodeURIComponent(m[2]);
    const bin = atob(m[2]);
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}
