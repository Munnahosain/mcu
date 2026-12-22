import { Engine, EngineCtx, Param, f, pick, rand, randInt, smoothClosed } from "./core";
import { ENGINES2 } from "./engines2";
import { ENGINES3 } from "./engines3";

const P = (key: string, label: string, min: number, max: number, def: number, step = 1): Param => ({ key, label, min, max, step, def });
const col = (c: EngineCtx, i: number) => c.pal.colors[((i % c.pal.colors.length) + c.pal.colors.length) % c.pal.colors.length];

const mesh: Engine = {
  id: "mesh",
  name: "Mesh gradient",
  params: [P("blobs", "Blobs", 3, 14, 7), P("size", "Blob size", 15, 70, 38), P("blur", "Softness", 4, 22, 12), P("opacity", "Opacity", 30, 100, 85)],
  draw: (c) => {
    const { w, h, v, r } = c;
    let out = `<defs><filter id="${c.id}b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${f((w * v.blur) / 100)}"/></filter></defs><g filter="url(#${c.id}b)">`;
    for (let i = 0; i < v.blobs; i += 1) {
      out += `<circle cx="${f(rand(r, -0.1, 1.1) * w)}" cy="${f(rand(r, -0.1, 1.1) * h)}" r="${f(rand(r, 0.5, 1.2) * (v.size / 100) * Math.min(w, h))}" fill="${col(c, i)}" opacity="${v.opacity / 100}"/>`;
    }
    return out + "</g>";
  },
};

const liquid: Engine = {
  id: "liquid",
  name: "Liquid blobs",
  params: [P("blobs", "Shapes", 2, 9, 4), P("size", "Size", 20, 70, 40), P("wobble", "Wobble", 5, 60, 28), P("points", "Complexity", 5, 12, 7), P("soft", "Softness", 0, 14, 0), P("opacity", "Opacity", 40, 100, 90)],
  draw: (c) => {
    const { w, h, v, r } = c;
    const m = Math.min(w, h);
    let out = `<defs><filter id="${c.id}s" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${f((m * v.soft) / 400)}"/></filter>`;
    for (let i = 0; i < v.blobs; i += 1) out += `<linearGradient id="${c.id}g${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${col(c, i)}"/><stop offset="1" stop-color="${col(c, i + 2)}"/></linearGradient>`;
    out += `</defs><g filter="url(#${c.id}s)">`;
    for (let i = 0; i < v.blobs; i += 1) {
      const cx = rand(r, 0.05, 0.95) * w;
      const cy = rand(r, 0.05, 0.95) * h;
      const base = (v.size / 100) * m * rand(r, 0.5, 1);
      const pts: [number, number][] = [];
      for (let k = 0; k < v.points; k += 1) {
        const a = (k / v.points) * Math.PI * 2;
        const rad = base * (1 + rand(r, -1, 1) * (v.wobble / 100));
        pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
      }
      out += `<path d="${smoothClosed(pts)}" fill="url(#${c.id}g${i})" opacity="${v.opacity / 100}"/>`;
    }
    return out + "</g>";
  },
};

const waves: Engine = {
  id: "waves",
  name: "Layered waves",
  params: [P("layers", "Layers", 2, 16, 7), P("amp", "Height", 2, 30, 12), P("freq", "Frequency", 1, 8, 2.4, 0.1), P("spread", "Spread", 20, 100, 70), P("opacity", "Opacity", 30, 100, 80), P("tilt", "Tilt", -30, 30, 0)],
  draw: (c) => {
    const { w, h, v, r } = c;
    let out = "";
    for (let i = 0; i < v.layers; i += 1) {
      const t = (i + 1) / (v.layers + 1);
      const baseY = h * (0.15 + t * (v.spread / 100) * 0.85);
      const amp = (v.amp / 100) * h * rand(r, 0.5, 1.2);
      const f1 = v.freq * rand(r, 0.7, 1.3);
      const f2 = v.freq * rand(r, 1.4, 2.4);
      const p1 = rand(r, 0, 6.28);
      const p2 = rand(r, 0, 6.28);
      let d = `M0,${h}`;
      for (let x = 0; x <= 40; x += 1) {
        const xx = (x / 40) * w;
        const yy = baseY + Math.sin((x / 40) * Math.PI * f1 + p1) * amp + Math.sin((x / 40) * Math.PI * f2 + p2) * amp * 0.35 + ((x / 40) - 0.5) * (v.tilt / 100) * h;
        d += `L${f(xx)},${f(yy)}`;
      }
      d += `L${w},${h}Z`;
      out += `<path d="${d}" fill="${col(c, i)}" opacity="${v.opacity / 100}"/>`;
    }
    return out;
  },
};

const stripes: Engine = {
  id: "stripes",
  name: "Bands & stripes",
  params: [P("count", "Bands", 3, 40, 12), P("jitter", "Width variety", 0, 100, 60), P("gap", "Gaps", 0, 60, 0), P("skew", "Angle", 0, 180, 35), P("opacity", "Opacity", 30, 100, 90), P("round", "Rounded", 0, 100, 0)],
  draw: (c) => {
    const { w, h, v, r } = c;
    const diag = Math.hypot(w, h);
    const widths: number[] = [];
    let total = 0;
    for (let i = 0; i < v.count; i += 1) { const wd = 1 + rand(r, 0, 1) * (v.jitter / 25); widths.push(wd); total += wd; }
    let x = -diag / 2;
    let out = `<g transform="translate(${f(w / 2)} ${f(h / 2)}) rotate(${v.skew}) translate(${f(-w / 2)} ${f(-h / 2)})">`;
    for (let i = 0; i < v.count; i += 1) {
      const bw = (widths[i] / total) * diag * 1.6;
      const gap = bw * (v.gap / 100);
      out += `<rect x="${f(x + w / 2 - diag * 0.3)}" y="${f(-diag / 2 + h / 2)}" width="${f(Math.max(1, bw - gap))}" height="${f(diag)}" rx="${f((bw * v.round) / 200)}" fill="${col(c, i)}" opacity="${v.opacity / 100}"/>`;
      x += bw;
    }
    return out + "</g>";
  },
};

const tiles: Engine = {
  id: "tiles",
  name: "Geometric tiles",
  params: [P("size", "Tile size", 30, 240, 110), P("shape", "Shape", 0, 3, 0), P("scale", "Pattern scale", 1, 12, 4, 0.5), P("gap", "Gap", 0, 30, 2), P("round", "Rounded", 0, 50, 0), P("opacity", "Contrast", 20, 100, 90)],
  draw: (c) => {
    const { w, h, v, r } = c;
    const s = v.size;
    const ph = [rand(r, 0, 6), rand(r, 0, 6), rand(r, 0, 6)];
    const field = (x: number, y: number) => 0.5 + 0.25 * Math.sin(x * v.scale * 0.004 + ph[0]) + 0.25 * Math.sin(y * v.scale * 0.005 + ph[1] + Math.sin(x * 0.003 + ph[2]));
    let out = "";
    const shape = Math.round(v.shape);
    for (let y = -s; y < h + s; y += shape === 1 ? s * 0.866 : s) {
      const row = Math.round(y / (shape === 1 ? s * 0.866 : s));
      for (let x = -s; x < w + s; x += s) {
        const n = field(x, y);
        const ci = Math.floor(n * 5 + rand(r, 0, 0.4));
        const fill = col(c, ci);
        const g = v.gap;
        const o = (0.35 + n * 0.65) * (v.opacity / 100);
        if (shape === 0) out += `<rect x="${f(x + g / 2)}" y="${f(y + g / 2)}" width="${f(s - g)}" height="${f(s - g)}" rx="${f((s * v.round) / 100)}" fill="${fill}" opacity="${f(o)}"/>`;
        else if (shape === 1) {
          const ox = x + (row % 2 ? s / 2 : 0);
          out += `<polygon points="${f(ox)},${f(y + s * 0.866)} ${f(ox + s / 2)},${f(y)} ${f(ox + s)},${f(y + s * 0.866)}" fill="${fill}" opacity="${f(o)}"/>`;
        } else if (shape === 2) out += `<circle cx="${f(x + s / 2)}" cy="${f(y + s / 2)}" r="${f((s - g) / 2)}" fill="${fill}" opacity="${f(o)}"/>`;
        else out += `<path d="M${f(x + s / 2)},${f(y + g)} L${f(x + s - g)},${f(y + s / 2)} L${f(x + s / 2)},${f(y + s - g)} L${f(x + g)},${f(y + s / 2)}Z" fill="${fill}" opacity="${f(o)}"/>`;
      }
    }
    return out;
  },
};

const topo: Engine = {
  id: "topo",
  name: "Topographic lines",
  params: [P("rings", "Lines", 6, 60, 26), P("centers", "Centres", 1, 4, 2), P("wobble", "Wobble", 2, 40, 14), P("line", "Line width", 1, 10, 2, 0.5), P("step", "Spacing", 14, 80, 36), P("opacity", "Opacity", 20, 100, 80)],
  draw: (c) => {
    const { w, h, v, r } = c;
    let out = "";
    const m = Math.min(w, h);
    for (let k = 0; k < v.centers; k += 1) {
      const cx = rand(r, 0.15, 0.85) * w;
      const cy = rand(r, 0.15, 0.85) * h;
      const harm = [rand(r, 0, 6.28), rand(r, 0, 6.28), rand(r, 0, 6.28)];
      const amp = [rand(r, 0.5, 1), rand(r, 0.3, 0.8), rand(r, 0.2, 0.5)];
      for (let i = 1; i <= v.rings; i += 1) {
        const base = i * (v.step / 1000) * m;
        const pts: [number, number][] = [];
        for (let a = 0; a < 18; a += 1) {
          const t = (a / 18) * Math.PI * 2;
          const wob = 1 + (v.wobble / 100) * (amp[0] * Math.sin(t * 2 + harm[0] + i * 0.08) + amp[1] * Math.sin(t * 3 + harm[1]) + amp[2] * Math.sin(t * 5 + harm[2] + i * 0.05));
          pts.push([cx + Math.cos(t) * base * wob, cy + Math.sin(t) * base * wob]);
        }
        out += `<path d="${smoothClosed(pts)}" fill="none" stroke="${col(c, i + k)}" stroke-width="${f(v.line * (w / 1600) * 1.5)}" opacity="${v.opacity / 100}"/>`;
      }
    }
    return out;
  },
};

const dots: Engine = {
  id: "dots",
  name: "Halftone dots",
  params: [P("spacing", "Spacing", 14, 90, 36), P("max", "Max dot", 20, 100, 70), P("fall", "Falloff", 0.3, 3, 1.2, 0.1), P("jitter", "Jitter", 0, 60, 0), P("radial", "Radial mix", 0, 100, 40), P("opacity", "Opacity", 30, 100, 90)],
  draw: (c) => {
    const { w, h, v, r } = c;
    const sp = v.spacing * (w / 1600) * 1.6;
    const a = (v.angle * Math.PI) / 180;
    const cx = rand(r, 0.3, 0.7) * w;
    const cy = rand(r, 0.3, 0.7) * h;
    const maxR = Math.hypot(w, h) / 2;
    let out = "";
    for (let y = sp / 2; y < h; y += sp) {
      for (let x = sp / 2; x < w; x += sp) {
        const lin = (x * Math.cos(a) + y * Math.sin(a)) / (w * Math.abs(Math.cos(a)) + h * Math.abs(Math.sin(a)) + 1);
        const rad = Math.hypot(x - cx, y - cy) / maxR;
        const t = Math.min(1, Math.max(0, (1 - v.radial / 100) * (lin < 0 ? lin + 1 : lin) + (v.radial / 100) * rad));
        const size = (sp / 2) * (v.max / 100) * Math.pow(1 - t, v.fall);
        if (size < 0.6) continue;
        const jx = rand(r, -1, 1) * sp * (v.jitter / 200);
        const jy = rand(r, -1, 1) * sp * (v.jitter / 200);
        out += `<circle cx="${f(x + jx)}" cy="${f(y + jy)}" r="${f(size)}" fill="${col(c, Math.floor(t * 5))}" opacity="${v.opacity / 100}"/>`;
      }
    }
    return out;
  },
};

const rays: Engine = {
  id: "rays",
  name: "Light rays",
  params: [P("rays", "Rays", 4, 60, 22), P("spread", "Spread", 20, 360, 140), P("blur", "Glow", 0, 14, 4), P("opacity", "Opacity", 10, 80, 38), P("cx", "Origin X", 0, 100, 50), P("cy", "Origin Y", -30, 100, -10)],
  draw: (c) => {
    const { w, h, v, r } = c;
    const ox = (v.cx / 100) * w;
    const oy = (v.cy / 100) * h;
    const len = Math.hypot(w, h) * 1.4;
    const start = ((v.angle - 90) * Math.PI) / 180 - ((v.spread * Math.PI) / 180) / 2 + Math.PI / 2;
    let out = `<defs><filter id="${c.id}b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${f((w * v.blur) / 400)}"/></filter></defs><g filter="url(#${c.id}b)">`;
    for (let i = 0; i < v.rays; i += 1) {
      const a = start + ((i + rand(r, 0, 0.8)) / v.rays) * ((v.spread * Math.PI) / 180);
      const wid = rand(r, 0.01, 0.05) * (v.spread / 100);
      const x1 = ox + Math.cos(a - wid) * len;
      const y1 = oy + Math.sin(a - wid) * len;
      const x2 = ox + Math.cos(a + wid) * len;
      const y2 = oy + Math.sin(a + wid) * len;
      out += `<polygon points="${f(ox)},${f(oy)} ${f(x1)},${f(y1)} ${f(x2)},${f(y2)}" fill="${col(c, i)}" opacity="${f((v.opacity / 100) * rand(r, 0.3, 1))}"/>`;
    }
    return out + "</g>";
  },
};

const stars: Engine = {
  id: "stars",
  name: "Particles & stars",
  params: [P("count", "Particles", 40, 900, 320), P("size", "Max size", 1, 14, 4, 0.5), P("glow", "Glow orbs", 0, 8, 3), P("blur", "Glow softness", 4, 24, 14), P("opacity", "Opacity", 20, 100, 85), P("cluster", "Clustering", 0, 100, 30)],
  draw: (c) => {
    const { w, h, v, r } = c;
    let out = `<defs><filter id="${c.id}b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${f((w * v.blur) / 100)}"/></filter></defs><g filter="url(#${c.id}b)">`;
    for (let i = 0; i < v.glow; i += 1) out += `<circle cx="${f(rand(r, 0, 1) * w)}" cy="${f(rand(r, 0, 1) * h)}" r="${f(rand(r, 0.1, 0.3) * Math.min(w, h))}" fill="${col(c, i)}" opacity="0.55"/>`;
    out += "</g>";
    const cx = rand(r, 0.2, 0.8) * w;
    const cy = rand(r, 0.2, 0.8) * h;
    for (let i = 0; i < v.count; i += 1) {
      let x = rand(r, 0, 1) * w;
      let y = rand(r, 0, 1) * h;
      if (r() < v.cluster / 100) { x = cx + (r() + r() + r() - 1.5) * w * 0.4; y = cy + (r() + r() + r() - 1.5) * h * 0.4; }
      out += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(Math.pow(r(), 3) * v.size * (w / 1600) * 1.6 + 0.4)}" fill="${c.pal.ink}" opacity="${f(rand(r, 0.15, 1) * (v.opacity / 100))}"/>`;
    }
    return out;
  },
};

const flow: Engine = {
  id: "flow",
  name: "Flow lines",
  params: [P("lines", "Lines", 20, 400, 140), P("steps", "Length", 10, 120, 60), P("turb", "Turbulence", 2, 40, 14), P("line", "Line width", 0.5, 6, 1.4, 0.1), P("scale", "Field scale", 1, 10, 3, 0.5), P("opacity", "Opacity", 10, 100, 60)],
  draw: (c) => {
    const { w, h, v, r } = c;
    const ph = [rand(r, 0, 6.28), rand(r, 0, 6.28), rand(r, 0, 6.28), rand(r, 0, 6.28)];
    const ang = (x: number, y: number) => (Math.sin((x / w) * v.scale * 3 + ph[0]) + Math.cos((y / h) * v.scale * 3 + ph[1]) + Math.sin(((x + y) / w) * v.scale * 2 + ph[2])) * (v.turb / 10) * 0.6 + (v.angle * Math.PI) / 180;
    const stepLen = (Math.min(w, h) / 160) * 2.2;
    let out = "";
    for (let i = 0; i < v.lines; i += 1) {
      let x = rand(r, -0.05, 1.05) * w;
      let y = rand(r, -0.05, 1.05) * h;
      let d = `M${f(x)},${f(y)}`;
      for (let s = 0; s < v.steps; s += 1) { const a = ang(x, y); x += Math.cos(a) * stepLen; y += Math.sin(a) * stepLen; d += `L${f(x)},${f(y)}`; }
      out += `<path d="${d}" fill="none" stroke="${col(c, i)}" stroke-width="${f(v.line * (w / 1600) * 1.6)}" stroke-linecap="round" opacity="${f(rand(r, 0.4, 1) * (v.opacity / 100))}"/>`;
    }
    return out;
  },
};

const rings: Engine = {
  id: "rings",
  name: "Rosettes & rings",
  params: [P("petals", "Circles", 3, 36, 12), P("radius", "Radius", 10, 60, 28), P("line", "Line width", 0.5, 8, 1.6, 0.1), P("layers", "Layers", 1, 6, 2), P("fill", "Fill", 0, 40, 6), P("opacity", "Opacity", 20, 100, 80)],
  draw: (c) => {
    const { w, h, v, r } = c;
    const m = Math.min(w, h);
    const cx = rand(r, 0.35, 0.65) * w;
    const cy = rand(r, 0.35, 0.65) * h;
    let out = "";
    for (let l = 0; l < v.layers; l += 1) {
      const R = (v.radius / 100) * m * (1 - l * 0.22) * rand(r, 0.9, 1.1);
      const rot = rand(r, 0, 6.28);
      for (let i = 0; i < v.petals; i += 1) {
        const a = rot + (i / v.petals) * Math.PI * 2;
        out += `<circle cx="${f(cx + Math.cos(a) * R)}" cy="${f(cy + Math.sin(a) * R)}" r="${f(R)}" fill="${col(c, i + l)}" fill-opacity="${f(v.fill / 100)}" stroke="${col(c, i + l)}" stroke-width="${f(v.line * (w / 1600) * 1.6)}" opacity="${v.opacity / 100}"/>`;
      }
    }
    return out;
  },
};

const glass: Engine = {
  id: "glass",
  name: "Glass shapes",
  params: [P("shapes", "Shapes", 2, 14, 6), P("size", "Size", 15, 70, 34), P("round", "Rounded", 0, 100, 40), P("glow", "Colour glow", 0, 100, 70), P("edge", "Edge light", 0, 100, 50), P("opacity", "Glass", 5, 40, 16)],
  draw: (c) => {
    const { w, h, v, r } = c;
    const m = Math.min(w, h);
    let out = `<defs><filter id="${c.id}b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${f(m * 0.09)}"/></filter></defs><g filter="url(#${c.id}b)" opacity="${v.glow / 100}">`;
    for (let i = 0; i < 5; i += 1) out += `<circle cx="${f(rand(r, 0, 1) * w)}" cy="${f(rand(r, 0, 1) * h)}" r="${f(rand(r, 0.15, 0.35) * m)}" fill="${col(c, i)}"/>`;
    out += "</g>";
    for (let i = 0; i < v.shapes; i += 1) {
      const sw = rand(r, 0.5, 1.1) * (v.size / 100) * m;
      const sh = sw * rand(r, 0.6, 1.4);
      const x = rand(r, 0.0, 1) * w - sw / 2;
      const y = rand(r, 0.0, 1) * h - sh / 2;
      out += `<rect x="${f(x)}" y="${f(y)}" width="${f(sw)}" height="${f(sh)}" rx="${f((Math.min(sw, sh) * v.round) / 200)}" transform="rotate(${f(rand(r, -40, 40))} ${f(x + sw / 2)} ${f(y + sh / 2)})" fill="#ffffff" fill-opacity="${v.opacity / 100}" stroke="#ffffff" stroke-opacity="${f((v.edge / 100) * 0.7)}" stroke-width="${f(m * 0.002 + 1)}"/>`;
    }
    return out;
  },
};

const aura: Engine = {
  id: "aura",
  name: "Grain gradient",
  params: [P("layers", "Glows", 2, 8, 4), P("size", "Glow size", 30, 120, 70), P("hard", "Core", 0, 70, 20), P("opacity", "Strength", 30, 100, 90)],
  draw: (c) => {
    const { w, h, v, r } = c;
    let out = "<defs>";
    const items: string[] = [];
    for (let i = 0; i < v.layers; i += 1) {
      out += `<radialGradient id="${c.id}r${i}"><stop offset="${v.hard / 100}" stop-color="${col(c, i)}" stop-opacity="1"/><stop offset="1" stop-color="${col(c, i)}" stop-opacity="0"/></radialGradient>`;
      items.push(`<circle cx="${f(rand(r, 0, 1) * w)}" cy="${f(rand(r, 0, 1) * h)}" r="${f((v.size / 100) * Math.min(w, h) * rand(r, 0.6, 1.1))}" fill="url(#${c.id}r${i})" opacity="${v.opacity / 100}"/>`);
    }
    return out + "</defs>" + items.join("");
  },
};

export const ENGINES: Engine[] = [mesh, liquid, waves, stripes, tiles, topo, dots, rays, stars, flow, rings, glass, aura, ...ENGINES2, ...ENGINES3];
export const ENGINE_MAP: Record<string, Engine> = Object.fromEntries(ENGINES.map((e) => [e.id, e]));
export { pick, randInt };
