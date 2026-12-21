import { Engine, EngineCtx, Param, clamp, f, rand, randInt } from "./core";

/* Premium engines: soft light, gradients and restraint instead of flat shapes. */

const P = (key: string, label: string, min: number, max: number, def: number, step = 1): Param => ({ key, label, min, max, step, def });
const col = (c: EngineCtx, i: number) => c.pal.colors[((i % c.pal.colors.length) + c.pal.colors.length) % c.pal.colors.length];

type Stop = [number, string, number?];
const stops = (s: Stop[]) => s.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("");
const lin = (id: string, x1: number, y1: number, x2: number, y2: number, s: Stop[], units = "objectBoundingBox") =>
  `<linearGradient id="${id}" gradientUnits="${units}" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}">${stops(s)}</linearGradient>`;
const rad = (id: string, s: Stop[]) => `<radialGradient id="${id}" cx="0.5" cy="0.5" r="0.5">${stops(s)}</radialGradient>`;
const blurDef = (id: string, sd: number) => `<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${f(Math.max(0.01, sd))}"/></filter>`;

/** Open smooth curve through points (Catmull-Rom → cubic Bezier). */
function smoothOpen(pts: [number, number][]) {
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)},${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)},${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])},${f(p2[1])}`;
  }
  return d;
}

/* ------------------------------------------------------------------ Silk */
const silk: Engine = {
  id: "silk",
  name: "Silk",
  params: [P("folds", "Folds", 3, 9, 5), P("blur", "Softness", 0, 36, 10), P("light", "Highlights", 10, 100, 55), P("flow", "Curve", 0, 100, 55), P("spread", "Spread", 20, 100, 78), P("opacity", "Opacity", 40, 100, 100)],
  draw: (c) => {
    const { w, h, v, r, id } = c;
    const n = Math.round(v.folds);
    let defs = blurDef(`${id}s`, v.blur * 0.5);
    let out = "";
    for (let i = 0; i < n; i += 1) {
      const t = (i + 0.5) / n;
      const y0 = h * (0.5 - v.spread / 200 + t * (v.spread / 100)) + rand(r, -h * 0.05, h * 0.05);
      const y1 = y0 + rand(r, -1, 1) * h * 0.35 * (v.flow / 100);
      const thick = (h * rand(r, 0.22, 0.42) * 2.2) / n + h * 0.08;
      const amp = h * 0.28 * (v.flow / 100);
      const top: [number, number][] = [];
      const bot: [number, number][] = [];
      const k = 5;
      const ph = rand(r, 0, 6.28);
      for (let s = 0; s <= k; s += 1) {
        const x = -w * 0.1 + (s / k) * w * 1.2;
        const yy = y0 + (y1 - y0) * (s / k) + Math.sin(s * 1.3 + ph) * amp * rand(r, 0.5, 1);
        top.push([x, yy]);
        bot.push([x, yy + thick * (0.6 + 0.8 * Math.abs(Math.sin(s * 0.9 + ph)))]);
      }
      const d = `${smoothOpen(top)}L${f(bot[k][0])},${f(bot[k][1])}${smoothOpen([...bot].reverse()).replace(/^M[^C]*/, "")}Z`;
      defs += lin(`${id}g${i}`, 0, 0, 0, 1, [[0, "#000", 0.38], [0.38, "#fff", (v.light / 100) * 0.5], [0.62, "#fff", 0.02], [1, "#000", 0.5]]);
      out += `<g opacity="${v.opacity / 100}" filter="url(#${id}s)"><path d="${d}" fill="${col(c, i)}"/><path d="${d}" fill="url(#${id}g${i})"/></g>`;
    }
    return `<defs>${defs}</defs>${out}`;
  },
};

/* ------------------------------------------------------------- Light leak */
const lightleak: Engine = {
  id: "lightleak",
  name: "Light leak",
  params: [P("bands", "Bands", 1, 5, 3), P("width", "Width", 8, 60, 26), P("blur", "Softness", 20, 160, 70), P("intensity", "Intensity", 20, 100, 72), P("tilt", "Tilt", -40, 40, 18), P("core", "Hot core", 0, 100, 55)],
  draw: (c) => {
    const { w, h, v, r, id } = c;
    let defs = blurDef(`${id}b`, v.blur * 0.7) + blurDef(`${id}c`, v.blur * 0.3);
    let out = `<g style="mix-blend-mode:screen">`;
    const n = Math.round(v.bands);
    for (let i = 0; i < n; i += 1) {
      const cx = w * ((i + rand(r, 0.2, 0.8)) / n);
      const bw = w * (v.width / 100) * rand(r, 0.6, 1.2);
      const color = col(c, i);
      defs += lin(`${id}l${i}`, 0, 0, 1, 0, [[0, color, 0], [0.5, color, (v.intensity / 100) * 0.95], [1, color, 0]]);
      defs += lin(`${id}h${i}`, 0, 0, 1, 0, [[0, col(c, i + 3), 0], [0.5, col(c, i + 3), (v.core / 100) * 0.9], [1, col(c, i + 3), 0]]);
      const tf = `transform="rotate(${f(v.tilt)} ${f(cx)} ${f(h / 2)})"`;
      out += `<g ${tf}><rect x="${f(cx - bw / 2)}" y="${f(-h * 0.3)}" width="${f(bw)}" height="${f(h * 1.6)}" fill="url(#${id}l${i})" filter="url(#${id}b)"/>`;
      out += `<rect x="${f(cx - bw * 0.14)}" y="${f(-h * 0.3)}" width="${f(bw * 0.28)}" height="${f(h * 1.6)}" fill="url(#${id}h${i})" filter="url(#${id}c)"/></g>`;
    }
    return `<defs>${defs}</defs>${out}</g>`;
  },
};

/* -------------------------------------------------------------------- Arc */
const arc: Engine = {
  id: "arc",
  name: "Halo arc",
  params: [P("x", "Position X", -20, 120, 50), P("y", "Position Y", -20, 140, 100), P("size", "Size", 30, 150, 80), P("thick", "Thickness", 1, 30, 5, 0.5), P("glow", "Glow", 0, 100, 70), P("rings", "Rings", 1, 4, 2), P("fill", "Inner light", 0, 100, 45)],
  draw: (c) => {
    const { w, h, v, id } = c;
    const cx = (v.x / 100) * w;
    const cy = (v.y / 100) * h;
    const R = Math.min(w, h) * 0.5 * (v.size / 100);
    let defs = blurDef(`${id}g`, v.thick * 2.2 + 4) + blurDef(`${id}w`, R * 0.12);
    defs += rad(`${id}i`, [[0, col(c, 2), (v.fill / 100) * 0.75], [0.7, col(c, 0), (v.fill / 100) * 0.25], [1, col(c, 0), 0]]);
    defs += lin(`${id}s`, 0, 0, 1, 1, [[0, col(c, 2)], [0.5, col(c, 0)], [1, col(c, 3)]]);
    let out = `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R * 1.35)}" fill="url(#${id}i)" filter="url(#${id}w)"/>`;
    const rings = Math.round(v.rings);
    for (let i = 0; i < rings; i += 1) {
      const rr = R * (1 + i * 0.16);
      const op = 1 - i * 0.28;
      out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(rr)}" fill="none" stroke="url(#${id}s)" stroke-width="${f(v.thick * (1 - i * 0.2))}" opacity="${f((v.glow / 100) * 0.85 * op)}" filter="url(#${id}g)"/>`;
      out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(rr)}" fill="none" stroke="url(#${id}s)" stroke-width="${f(Math.max(0.8, v.thick * 0.35 * (1 - i * 0.2)))}" opacity="${f(op)}"/>`;
    }
    return `<defs>${defs}</defs>${out}`;
  },
};

/* ---------------------------------------------------------------- Horizon */
const horizon: Engine = {
  id: "horizon",
  name: "Horizon",
  params: [P("height", "Height", 12, 75, 34), P("width", "Curvature", 40, 240, 120), P("glow", "Glow", 10, 100, 72), P("limb", "Rim light", 0, 100, 65), P("tilt", "Tilt", -12, 12, 0, 0.5), P("stars", "Stars", 0, 100, 25)],
  draw: (c) => {
    const { w, h, v, r, id } = c;
    const yh = h * (1 - v.height / 100);
    const Rp = (w * v.width) / 100;
    let defs = blurDef(`${id}g`, w * 0.035) + blurDef(`${id}r`, 2.5) + blurDef(`${id}h`, w * 0.07);
    defs += rad(`${id}a`, [[0, col(c, 2), (v.glow / 100) * 0.9], [0.35, col(c, 0), (v.glow / 100) * 0.45], [1, col(c, 0), 0]]);
    defs += lin(`${id}m`, 0, 0, 1, 0, [[0, col(c, 1), 0], [0.5, col(c, 2), 1], [1, col(c, 1), 0]]);
    let out = `<g transform="rotate(${f(v.tilt)} ${f(w / 2)} ${f(yh)})">`;
    for (let i = 0; i < Math.round(v.stars * 1.2); i += 1) out += `<circle cx="${f(rand(r, 0, w))}" cy="${f(rand(r, 0, yh * 0.95))}" r="${f(rand(r, 0.5, 1.5))}" fill="${c.pal.ink}" opacity="${f(rand(r, 0.15, 0.7))}"/>`;
    out += `<ellipse cx="${f(w / 2)}" cy="${f(yh)}" rx="${f(w * 0.55)}" ry="${f(h * 0.3)}" fill="url(#${id}a)" filter="url(#${id}h)"/>`;
    out += `<circle cx="${f(w / 2)}" cy="${f(yh + Rp)}" r="${f(Rp)}" fill="none" stroke="url(#${id}m)" stroke-width="${f(w * 0.012)}" opacity="${f((v.limb / 100) * 0.9)}" filter="url(#${id}g)"/>`;
    const darkBase = c.pal.ink === "#ffffff";
    out += `<circle cx="${f(w / 2)}" cy="${f(yh + Rp)}" r="${f(Rp)}" fill="${darkBase ? c.pal.bg1 : col(c, 4)}"/>`;
    out += `<circle cx="${f(w / 2)}" cy="${f(yh + Rp)}" r="${f(Rp)}" fill="#000" opacity="${darkBase ? 0.4 : 0.08}"/>`;
    out += `<circle cx="${f(w / 2)}" cy="${f(yh + Rp)}" r="${f(Rp)}" fill="none" stroke="url(#${id}m)" stroke-width="${f(Math.max(1.5, w * 0.0018))}" opacity="${f((v.limb / 100) * 0.95)}"/>`;
    return `<defs>${defs}</defs>${out}</g>`;
  },
};

/* -------------------------------------------------------------- Flow lines */
const flowlines: Engine = {
  id: "flowlines",
  name: "Flow lines",
  params: [P("lines", "Lines", 12, 100, 46), P("amp", "Wave height", 4, 60, 26), P("spread", "Spread", 15, 100, 62), P("thick", "Thickness", 0.4, 5, 1.2, 0.1), P("fade", "Edge fade", 0, 100, 60), P("glow", "Glow", 0, 100, 40), P("twist", "Twist", 0, 100, 50)],
  draw: (c) => {
    const { w, h, v, r, id } = c;
    const n = Math.round(v.lines);
    const ph = rand(r, 0, 6.28);
    const ph2 = rand(r, 0, 6.28);
    let defs = blurDef(`${id}g`, 5 + v.thick * 2);
    for (let k = 0; k < 5; k += 1) {
      const fadeAt = clamp(v.fade / 100, 0, 1) * 0.45;
      defs += lin(`${id}c${k}`, 0, 0, w, 0, [[0, col(c, k), 0], [fadeAt + 0.02, col(c, k), 0.9], [1 - fadeAt - 0.02, col(c, k), 0.9], [1, col(c, k), 0]], "userSpaceOnUse");
    }
    let main = "";
    for (let i = 0; i < n; i += 1) {
      const t = i / Math.max(1, n - 1);
      const base = h * (0.5 - v.spread / 200 + t * (v.spread / 100));
      let d = "";
      const steps = 70;
      for (let s = 0; s <= steps; s += 1) {
        const x = (s / steps) * w;
        const u = s / steps;
        const env = Math.pow(Math.sin(Math.PI * u), 1.15);
        const wave = Math.sin(u * 6.28 * 1.1 + ph + t * (v.twist / 100) * 4) + 0.55 * Math.sin(u * 6.28 * 2.2 + ph2 - t * 2);
        const y = base + wave * env * (v.amp / 100) * h * 0.5 + (t - 0.5) * env * h * 0.08;
        d += `${s ? "L" : "M"}${f(x)},${f(y)}`;
      }
      main += `<path d="${d}" stroke="url(#${id}c${Math.min(4, Math.floor(t * 4.99))})"/>`;
    }
    const glow = v.glow > 0 ? `<g fill="none" stroke-width="${f(v.thick * 2.4)}" opacity="${f(v.glow / 100)}" filter="url(#${id}g)">${main}</g>` : "";
    return `<defs>${defs}</defs>${glow}<g fill="none" stroke-width="${v.thick}" stroke-linecap="round">${main}</g>`;
  },
};

/* --------------------------------------------------------------- Grainient */
const grainient: Engine = {
  id: "grainient",
  name: "Grainient",
  params: [P("blobs", "Colour fields", 2, 7, 4), P("size", "Size", 25, 100, 62), P("blur", "Blend", 30, 220, 110), P("distort", "Distortion", 0, 100, 45), P("scatter", "Scatter", 0, 100, 70), P("opacity", "Opacity", 40, 100, 100)],
  draw: (c) => {
    const { w, h, v, r, id } = c;
    const seed = Math.floor(r() * 9999);
    const defs = `<filter id="${id}f" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${f(v.blur * 0.6)}" result="b"/><feTurbulence type="fractalNoise" baseFrequency="0.0035" numOctaves="2" seed="${seed}" result="n"/><feDisplacementMap in="b" in2="n" scale="${f(v.distort * 4.2)}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
    let out = "";
    const n = Math.round(v.blobs);
    const m = Math.min(w, h);
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * 6.28 + rand(r, -0.4, 0.4);
      const dist = (v.scatter / 100) * m * rand(r, 0.25, 0.65);
      const cx = w / 2 + Math.cos(a) * dist * (w / m) * 0.8;
      const cy = h / 2 + Math.sin(a) * dist;
      const rr = m * (v.size / 100) * rand(r, 0.45, 0.8);
      out += `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rr * rand(r, 0.9, 1.4))}" ry="${f(rr)}" fill="${col(c, i)}" transform="rotate(${f(rand(r, 0, 180))} ${f(cx)} ${f(cy)})"/>`;
    }
    return `<defs>${defs}</defs><g filter="url(#${id}f)" opacity="${v.opacity / 100}">${out}</g>`;
  },
};

/* ----------------------------------------------------------------- Reeded */
const reeded: Engine = {
  id: "reeded",
  name: "Reeded glass",
  params: [P("columns", "Ribs", 10, 120, 54), P("strength", "Depth", 10, 100, 58), P("orbs", "Light orbs", 2, 6, 3), P("blur", "Orb softness", 20, 160, 90), P("size", "Orb size", 20, 90, 52), P("shift", "Offset", 0, 100, 40)],
  draw: (c) => {
    const { w, h, v, r, id } = c;
    const m = Math.min(w, h);
    let defs = blurDef(`${id}b`, v.blur * 0.7);
    let orbs = "";
    const n = Math.round(v.orbs);
    for (let i = 0; i < n; i += 1) {
      const rr = m * (v.size / 100) * rand(r, 0.5, 0.95);
      orbs += `<circle cx="${f(rand(r, 0.05, 0.95) * w)}" cy="${f(rand(r, 0.05, 0.95) * h)}" r="${f(rr)}" fill="${col(c, i)}"/>`;
    }
    const cols = Math.round(v.columns);
    const cw = w / cols;
    const s = v.strength / 100;
    defs += lin(`${id}r`, 0, 0, 1, 0, [[0, "#fff", s * 0.28], [0.35, "#fff", 0], [0.7, "#000", s * 0.12], [1, "#000", s * 0.5]]);
    let bars = "";
    for (let k = 0; k < cols; k += 1) {
      const dx = (Math.sin(k * 0.55) * (v.shift / 100) * cw * 0.9);
      bars += `<rect x="${f(k * cw + dx)}" y="0" width="${f(cw + 0.6)}" height="${h}" fill="url(#${id}r)"/>`;
    }
    return `<defs>${defs}</defs><g filter="url(#${id}b)">${orbs}</g>${bars}`;
  },
};

/* ------------------------------------------------------------------ Dunes */
const dunes: Engine = {
  id: "dunes",
  name: "Soft dunes",
  params: [P("layers", "Layers", 3, 8, 5), P("height", "Height", 8, 60, 30), P("smooth", "Smoothness", 20, 100, 70), P("haze", "Haze", 0, 80, 38), P("sun", "Sun glow", 0, 100, 45), P("start", "Start height", 20, 80, 46)],
  draw: (c) => {
    const { w, h, v, r, id } = c;
    const n = Math.round(v.layers);
    let defs = blurDef(`${id}s`, w * 0.05) + rad(`${id}u`, [[0, col(c, 2), (v.sun / 100) * 0.9], [1, col(c, 2), 0]]);
    let out = `<circle cx="${f(w * rand(r, 0.3, 0.7))}" cy="${f(h * (v.start / 100) * 0.9)}" r="${f(h * 0.55)}" fill="url(#${id}u)" filter="url(#${id}s)"/>`;
    for (let i = 0; i < n; i += 1) {
      const t = i / Math.max(1, n - 1);
      const baseY = h * (v.start / 100) + t * h * (1 - v.start / 100) * 0.78;
      const amp = h * (v.height / 100) * (0.35 + 0.65 * (1 - t) * 0.6 + 0.2) * 0.5;
      const pts: [number, number][] = [];
      const k = Math.max(3, Math.round(7 - (v.smooth / 100) * 4));
      for (let s = 0; s <= k; s += 1) pts.push([-w * 0.05 + (s / k) * w * 1.1, baseY + rand(r, -1, 1) * amp]);
      const d = `${smoothOpen(pts)}L${f(w * 1.05)},${f(h * 1.05)}L${f(-w * 0.05)},${f(h * 1.05)}Z`;
      defs += lin(`${id}d${i}`, 0, 0, 0, 1, [[0, "#fff", (v.haze / 100) * (0.45 - t * 0.2)], [0.45, "#fff", 0], [1, "#000", 0.35 + t * 0.2]]);
      out += `<path d="${d}" fill="${col(c, i)}"/><path d="${d}" fill="${c.pal.bg2}" opacity="${f((1 - t) * (v.haze / 100) * 0.85)}"/><path d="${d}" fill="url(#${id}d${i})"/>`;
    }
    return `<defs>${defs}</defs>${out}`;
  },
};

/* -------------------------------------------------------------- Spotlight */
const spotlight: Engine = {
  id: "spotlight",
  name: "Spotlight",
  params: [P("beams", "Beams", 1, 4, 2), P("width", "Width", 10, 70, 32), P("intensity", "Intensity", 20, 100, 66), P("blur", "Softness", 2, 60, 22), P("floor", "Floor glow", 0, 100, 60), P("spread", "Spread", 0, 100, 50)],
  draw: (c) => {
    const { w, h, v, r, id } = c;
    let defs = blurDef(`${id}b`, v.blur) + blurDef(`${id}f`, v.blur * 1.6);
    let out = `<g style="mix-blend-mode:screen">`;
    const n = Math.round(v.beams);
    for (let i = 0; i < n; i += 1) {
      const cx = n === 1 ? w / 2 : w * (0.22 + (i / (n - 1)) * 0.56) + rand(r, -w * 0.04, w * 0.04);
      const topW = w * 0.03;
      const botW = w * (v.width / 100) * rand(r, 0.8, 1.15);
      const lean = (v.spread / 100) * w * 0.12 * (i % 2 ? 1 : -1);
      const color = col(c, i);
      defs += lin(`${id}s${i}`, 0, 0, 0, 1, [[0, color, (v.intensity / 100) * 0.95], [1, color, 0.04]]);
      out += `<polygon points="${f(cx - topW)},${f(-h * 0.05)} ${f(cx + topW)},${f(-h * 0.05)} ${f(cx + botW + lean)},${f(h * 0.92)} ${f(cx - botW + lean)},${f(h * 0.92)}" fill="url(#${id}s${i})" filter="url(#${id}b)"/>`;
      defs += rad(`${id}e${i}`, [[0, col(c, i + 2), (v.floor / 100) * 0.9], [1, col(c, i + 2), 0]]);
      out += `<ellipse cx="${f(cx + lean)}" cy="${f(h * 0.93)}" rx="${f(botW * 1.5)}" ry="${f(h * 0.1)}" fill="url(#${id}e${i})" filter="url(#${id}f)"/>`;
    }
    return `<defs>${defs}</defs>${out}</g>`;
  },
};

/* ------------------------------------------------------------------ Orbit */
const orbit: Engine = {
  id: "orbit",
  name: "Orbit",
  params: [P("rings", "Rings", 3, 16, 8), P("tilt", "Tilt", 0, 85, 62), P("size", "Size", 30, 120, 72), P("sphere", "Core glow", 0, 100, 55), P("line", "Line width", 0.5, 3, 1.1, 0.1), P("dots", "Dots", 0, 20, 7)],
  draw: (c) => {
    const { w, h, v, r, id } = c;
    const m = Math.min(w, h);
    const R = (m * v.size) / 100;
    const defs = blurDef(`${id}b`, R * 0.09) + blurDef(`${id}d`, 3) + rad(`${id}s`, [[0, col(c, 2), (v.sphere / 100) * 0.95], [0.5, col(c, 0), (v.sphere / 100) * 0.4], [1, col(c, 0), 0]]);
    const ky = Math.cos((v.tilt * Math.PI) / 180);
    let out = `<circle cx="${f(w / 2)}" cy="${f(h / 2)}" r="${f(R * 0.55)}" fill="url(#${id}s)" filter="url(#${id}b)"/>`;
    out += `<g transform="rotate(${f(v.angle - 135)} ${f(w / 2)} ${f(h / 2)})" fill="none">`;
    const n = Math.round(v.rings);
    for (let i = 0; i < n; i += 1) {
      const rx = R * (0.28 + (i / n) * 0.8);
      const op = 0.55 - (i / n) * 0.35;
      out += `<ellipse cx="${f(w / 2)}" cy="${f(h / 2)}" rx="${f(rx)}" ry="${f(rx * ky)}" stroke="${col(c, i)}" stroke-width="${v.line}" opacity="${f(op)}"/>`;
    }
    out += "</g>";
    out += `<g transform="rotate(${f(v.angle - 135)} ${f(w / 2)} ${f(h / 2)})">`;
    for (let i = 0; i < Math.round(v.dots); i += 1) {
      const ring = randInt(r, 0, n - 1);
      const rx = R * (0.28 + (ring / n) * 0.8);
      const a = rand(r, 0, 6.28);
      const x = w / 2 + Math.cos(a) * rx;
      const y = h / 2 + Math.sin(a) * rx * ky;
      out += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rand(r, 3, 7))}" fill="${col(c, 2)}" opacity="0.5" filter="url(#${id}d)"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(rand(r, 1.5, 3))}" fill="${c.pal.ink}"/>`;
    }
    return `<defs>${defs}</defs>${out}</g>`;
  },
};

/* ------------------------------------------------------------------ Paper */
const paper: Engine = {
  id: "paper",
  name: "Paper & stone",
  params: [P("scale", "Grain scale", 1, 30, 6, 0.5), P("depth", "Relief", 0.5, 30, 3, 0.5), P("light", "Light direction", 0, 360, 135), P("tint", "Strength", 10, 100, 65), P("soft", "Soft glow", 0, 100, 45)],
  draw: (c) => {
    const { w, h, v, r, id } = c;
    const seed = Math.floor(r() * 9999);
    const defs = `<filter id="${id}p" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="${f(v.scale / 900)}" numOctaves="4" seed="${seed}" result="n"/><feDiffuseLighting in="n" surfaceScale="${v.depth}" diffuseConstant="1.05" lighting-color="#ffffff"><feDistantLight azimuth="${f(v.light)}" elevation="52"/></feDiffuseLighting></filter>` + rad(`${id}w`, [[0, col(c, 2), (v.soft / 100) * 0.55], [1, col(c, 2), 0]]);
    const gx = w * (0.5 + 0.35 * Math.cos((v.light * Math.PI) / 180));
    const gy = h * (0.5 + 0.35 * Math.sin((v.light * Math.PI) / 180));
    return `<defs>${defs}</defs><ellipse cx="${f(gx)}" cy="${f(gy)}" rx="${f(w * 0.7)}" ry="${f(h * 0.7)}" fill="url(#${id}w)"/><rect width="${w}" height="${h}" filter="url(#${id}p)" style="mix-blend-mode:multiply" opacity="${f(v.tint / 100)}"/>`;
  },
};

export const ENGINES3: Engine[] = [silk, lightleak, arc, horizon, flowlines, grainient, reeded, dunes, spotlight, orbit, paper];
