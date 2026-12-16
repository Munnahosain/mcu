import type { Pt } from "./vector.ts";
import type { WorldNode, WorldSub } from "./paths.ts";

/** Path data to editable outlines: lines, curves and arcs all become cubic nodes. DOM-free. */
export function parseSvgPath(d: string): WorldSub[] {
  const subs: WorldSub[] = [];
  let nodes: WorldNode[] = [];
  let cx = 0, cy = 0, sx = 0, sy = 0;
  let lastCtrl: Pt | null = null; // for smooth curves
  let lastCmd = "";
  let pos = 0;

  const skip = () => { while (pos < d.length && /[\s,]/.test(d[pos])) pos++; };
  const more = () => { skip(); return pos < d.length && !/[a-zA-Z]/.test(d[pos]); };
  const num = (): number => {
    skip();
    const m = /^[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/.exec(d.slice(pos));
    if (!m) throw new Error("bad path");
    pos += m[0].length;
    return parseFloat(m[0]);
  };
  const flag = (): number => { skip(); const c = d[pos++]; if (c !== "0" && c !== "1") throw new Error("bad flag"); return Number(c); };

  const finish = (closed: boolean) => {
    if (nodes.length > 1 || (nodes.length === 1 && closed)) {
      if (closed && nodes.length > 1) {
        const a = nodes[0], b = nodes[nodes.length - 1];
        if (Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) < 1e-6) { a.i = b.i; nodes.pop(); }
      }
      if (nodes.length > 1) subs.push({ nodes, closed });
    }
    nodes = [];
  };
  const start = (x: number, y: number) => { nodes = [{ p: [x, y], i: [x, y], o: [x, y] }]; };
  const ensure = () => { if (!nodes.length) start(cx, cy); };
  const line = (x: number, y: number) => { ensure(); nodes.push({ p: [x, y], i: [x, y], o: [x, y] }); };
  const cubic = (c1: Pt, c2: Pt, p: Pt) => { ensure(); nodes[nodes.length - 1].o = c1; nodes.push({ p, i: c2, o: p }); };

  const arc = (x0: number, y0: number, rx: number, ry: number, rot: number, large: number, sweep: number, x: number, y: number) => {
    rx = Math.abs(rx); ry = Math.abs(ry);
    if (!rx || !ry) { line(x, y); return; }
    const phi = (rot * Math.PI) / 180, cos = Math.cos(phi), sin = Math.sin(phi);
    const dx = (x0 - x) / 2, dy = (y0 - y) / 2;
    const x1 = cos * dx + sin * dy, y1 = -sin * dx + cos * dy;
    const lam = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
    if (lam > 1) { const s = Math.sqrt(lam); rx *= s; ry *= s; }
    const num2 = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
    const den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
    const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num2 / (den || 1)));
    const cxp = (k * rx * y1) / ry, cyp = (-k * ry * x1) / rx;
    const ccx = cos * cxp - sin * cyp + (x0 + x) / 2, ccy = sin * cxp + cos * cyp + (y0 + y) / 2;
    const ang = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    const t1 = ang(1, 0, (x1 - cxp) / rx, (y1 - cyp) / ry);
    let dt = ang((x1 - cxp) / rx, (y1 - cyp) / ry, (-x1 - cxp) / rx, (-y1 - cyp) / ry);
    if (!sweep && dt > 0) dt -= Math.PI * 2;
    if (sweep && dt < 0) dt += Math.PI * 2;
    const steps = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9));
    const step = dt / steps, h = (4 / 3) * Math.tan(step / 4);
    const at = (t: number): [Pt, Pt] => {
      const c = Math.cos(t), s = Math.sin(t);
      return [
        [ccx + rx * c * cos - ry * s * sin, ccy + rx * c * sin + ry * s * cos],
        [-rx * s * cos - ry * c * sin, -rx * s * sin + ry * c * cos],
      ];
    };
    for (let i = 0; i < steps; i++) {
      const [p0, d0] = at(t1 + i * step), [p1, d1] = at(t1 + (i + 1) * step);
      cubic([p0[0] + h * d0[0], p0[1] + h * d0[1]], [p1[0] - h * d1[0], p1[1] - h * d1[1]], i === steps - 1 ? [x, y] : p1);
    }
  };

  while (true) {
    skip();
    if (pos >= d.length) break;
    let cmd = d[pos];
    if (/[a-zA-Z]/.test(cmd)) pos++; else if (lastCmd) cmd = lastCmd === "M" ? "L" : lastCmd === "m" ? "l" : lastCmd; else throw new Error("bad path");
    const rel = cmd === cmd.toLowerCase();
    const up = cmd.toUpperCase();
    const ox = rel ? cx : 0, oy = rel ? cy : 0;
    if (up === "Z") {
      finish(true); cx = sx; cy = sy; lastCtrl = null; lastCmd = cmd; continue;
    }
    // Every other command takes one or more sets of numbers.
    do {
      if (up === "M") { finish(false); const x = num() + ox, y = num() + oy; cx = sx = x; cy = sy = y; start(x, y); lastCtrl = null; cmd = rel ? "l" : "L"; }
      else if (up === "L") { const x = num() + ox, y = num() + oy; line(x, y); cx = x; cy = y; lastCtrl = null; }
      else if (up === "H") { const x = num() + ox; line(x, cy); cx = x; lastCtrl = null; }
      else if (up === "V") { const y = num() + oy; line(cx, y); cy = y; lastCtrl = null; }
      else if (up === "C") {
        const c1: Pt = [num() + ox, num() + oy], c2: Pt = [num() + ox, num() + oy], p: Pt = [num() + ox, num() + oy];
        ensure(); cubic(c1, c2, p); cx = p[0]; cy = p[1]; lastCtrl = c2;
      } else if (up === "S") {
        const c2: Pt = [num() + ox, num() + oy], p: Pt = [num() + ox, num() + oy];
        const c1: Pt = lastCtrl && "CScs".includes(lastCmd) ? [2 * cx - lastCtrl[0], 2 * cy - lastCtrl[1]] : [cx, cy];
        ensure(); cubic(c1, c2, p); cx = p[0]; cy = p[1]; lastCtrl = c2;
      } else if (up === "Q" || up === "T") {
        let q: Pt;
        if (up === "Q") q = [num() + ox, num() + oy];
        else q = lastCtrl && "QTqt".includes(lastCmd) ? [2 * cx - lastCtrl[0], 2 * cy - lastCtrl[1]] : [cx, cy];
        const p: Pt = [num() + ox, num() + oy];
        ensure();
        cubic([cx + (2 / 3) * (q[0] - cx), cy + (2 / 3) * (q[1] - cy)], [p[0] + (2 / 3) * (q[0] - p[0]), p[1] + (2 / 3) * (q[1] - p[1])], p);
        cx = p[0]; cy = p[1]; lastCtrl = q;
      } else if (up === "A") {
        const rx = num(), ry = num(), rot = num(), large = flag(), sweep = flag(), x = num() + ox, y = num() + oy;
        ensure(); arc(cx, cy, rx, ry, rot, large, sweep, x, y); cx = x; cy = y; lastCtrl = null;
      } else throw new Error(`unsupported command ${cmd}`);
      lastCmd = cmd;
    } while (more());
  }
  finish(false);
  return subs;
}

export type Matrix = { a: number; b: number; c: number; d: number; e: number; f: number };

export function transformSubs(subs: WorldSub[], m: Matrix): WorldSub[] {
  const t = ([x, y]: Pt): Pt => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
  return subs.map((s) => ({ closed: s.closed, nodes: s.nodes.map((n) => ({ p: t(n.p), i: t(n.i), o: t(n.o) })) }));
}

/** Basic SVG shapes written as path data, so one parser handles everything. */
export function shapeToPathData(tag: string, attr: (name: string) => number, points: string): string | null {
  switch (tag) {
    case "rect": {
      const x = attr("x"), y = attr("y"), w = attr("width"), h = attr("height");
      let rx = attr("rx"), ry = attr("ry");
      if (!(w > 0 && h > 0)) return null;
      if (!rx && ry) rx = ry; if (!ry && rx) ry = rx;
      rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
      if (!rx || !ry) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
      return `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`;
    }
    case "circle": case "ellipse": {
      const cx = attr("cx"), cy = attr("cy");
      const rx = tag === "circle" ? attr("r") : attr("rx"), ry = tag === "circle" ? attr("r") : attr("ry");
      if (!(rx > 0 && ry > 0)) return null;
      return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
    }
    case "line": return `M${attr("x1")} ${attr("y1")}L${attr("x2")} ${attr("y2")}`;
    case "polygon": case "polyline": {
      const nums = points.split(/[\s,]+/).filter(Boolean).map(Number);
      if (nums.length < 4 || nums.some((n) => !Number.isFinite(n))) return null;
      let out = `M${nums[0]} ${nums[1]}`;
      for (let i = 2; i + 1 < nums.length; i += 2) out += `L${nums[i]} ${nums[i + 1]}`;
      return tag === "polygon" ? `${out}Z` : out;
    }
    default: return null;
  }
}
