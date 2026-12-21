import { Engine, EngineCtx, Param, clamp, f, rand, randInt } from "./core";

const P = (key: string, label: string, min: number, max: number, def: number, step = 1): Param => ({ key, label, min, max, step, def });
const col = (c: EngineCtx, i: number) => c.pal.colors[((i % c.pal.colors.length) + c.pal.colors.length) % c.pal.colors.length];

type Pt = [number, number];
const poly = (pts: Pt[]) => pts.map((p) => `${f(p[0])},${f(p[1])}`).join(" ");

/** Keep the half of `shape` that is closer to `a` than to `b`. */
function clipHalf(shape: Pt[], a: Pt, b: Pt): Pt[] {
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const nx = a[0] - b[0];
  const ny = a[1] - b[1];
  const side = (p: Pt) => (p[0] - mx) * nx + (p[1] - my) * ny;
  const out: Pt[] = [];
  for (let i = 0; i < shape.length; i += 1) {
    const p = shape[i];
    const q = shape[(i + 1) % shape.length];
    const sp = side(p);
    const sq = side(q);
    if (sp >= 0) out.push(p);
    if ((sp >= 0) !== (sq >= 0)) {
      const t = sp / (sp - sq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

function voronoiCells(sites: Pt[], w: number, h: number): Pt[][] {
  const box: Pt[] = [[-10, -10], [w + 10, -10], [w + 10, h + 10], [-10, h + 10]];
  return sites.map((s, i) => {
    let shape = box;
    for (let j = 0; j < sites.length && shape.length; j += 1) if (j !== i) shape = clipHalf(shape, s, sites[j]);
    return shape;
  });
}

const voronoi: Engine = {
  id: "voronoi",
  name: "Voronoi",
  params: [P("cells", "Cells", 6, 70, 28), P("relax", "Evenness", 0, 3, 1), P("gap", "Outline", 0, 8, 1.5, 0.5), P("shade", "Shading", 0, 60, 25), P("opacity", "Opacity", 40, 100, 100)],
  draw: (c) => {
    const { w, h, v, r } = c;
    let sites: Pt[] = Array.from({ length: Math.round(v.cells) }, () => [rand(r, 0, w), rand(r, 0, h)] as Pt);
    let cells = voronoiCells(sites, w, h);
    for (let k = 0; k < Math.round(v.relax); k += 1) {
      sites = cells.map((cell, i) => {
        if (!cell.length) return sites[i];
        const sx = cell.reduce((a, p) => a + p[0], 0) / cell.length;
        const sy = cell.reduce((a, p) => a + p[1], 0) / cell.length;
        return [clamp(sx, 0, w), clamp(sy, 0, h)] as Pt;
      });
      cells = voronoiCells(sites, w, h);
    }
    let out = "";
    cells.forEach((cell, i) => {
      if (cell.length < 3) return;
      const shade = rand(r, -1, 1) * (v.shade / 100);
      out += `<polygon points="${poly(cell)}" fill="${col(c, randInt(r, 0, 9) + i)}" fill-opacity="${v.opacity / 100}" stroke="${c.pal.ink}" stroke-opacity="0.22" stroke-width="${v.gap}" stroke-linejoin="round"/>`;
      if (v.shade > 0) out += `<polygon points="${poly(cell)}" fill="${shade > 0 ? "#fff" : "#000"}" opacity="${f(Math.abs(shade) * 0.5)}"/>`;
    });
    return out;
  },
};

const isometric: Engine = {
  id: "isometric",
  name: "Isometric",
  params: [P("size", "Cube size", 30, 180, 80), P("fill", "Fill", 30, 100, 85), P("mix", "Colour mix", 0, 100, 60), P("depth", "Depth shading", 0, 60, 30), P("opacity", "Opacity", 40, 100, 100)],
  draw: (c) => {
    const { w, h, v, r } = c;
    const s = v.size;
    const cw = s * Math.sqrt(3);
    let out = "";
    const rows = Math.ceil(h / (s * 1.5)) + 2;
    const cols = Math.ceil(w / cw) + 2;
    for (let row = -1; row < rows; row += 1) {
      for (let cx0 = -1; cx0 < cols; cx0 += 1) {
        if (rand(r, 0, 100) > v.fill) continue;
        const cx = cx0 * cw + (row % 2 ? cw / 2 : 0);
        const cy = row * s * 1.5;
        const idx = r() * 100 < v.mix ? randInt(r, 0, 4) : (row + cx0 + 5) % 5;
        const base = col(c, idx);
        const hw = cw / 2;
        const d = v.depth / 100;
        const top: Pt[] = [[cx, cy - s], [cx + hw, cy - s / 2], [cx, cy], [cx - hw, cy - s / 2]];
        const left: Pt[] = [[cx - hw, cy - s / 2], [cx, cy], [cx, cy + s], [cx - hw, cy + s / 2]];
        const right: Pt[] = [[cx + hw, cy - s / 2], [cx + hw, cy + s / 2], [cx, cy + s], [cx, cy]];
        out += `<g opacity="${v.opacity / 100}"><polygon points="${poly(top)}" fill="${base}"/><polygon points="${poly(top)}" fill="#fff" opacity="${f(d * 0.55)}"/>`;
        out += `<polygon points="${poly(left)}" fill="${base}"/><polygon points="${poly(left)}" fill="#000" opacity="${f(d * 0.18)}"/>`;
        out += `<polygon points="${poly(right)}" fill="${base}"/><polygon points="${poly(right)}" fill="#000" opacity="${f(d * 0.5)}"/></g>`;
      }
    }
    return out;
  },
};

const marble: Engine = {
  id: "marble",
  name: "Marble",
  params: [P("bands", "Bands", 3, 24, 9), P("turb", "Detail", 1, 20, 7, 0.5), P("warp", "Warp", 40, 400, 180), P("veins", "Veins", 0, 100, 25), P("opacity", "Opacity", 40, 100, 100)],
  draw: (c) => {
    const { w, h, v, r } = c;
    const fx = v.turb / 3000;
    const seed = Math.floor(r() * 9999);
    let out = `<defs><filter id="${c.id}m" x="-25%" y="-25%" width="150%" height="150%"><feTurbulence type="fractalNoise" baseFrequency="${f(fx * 1000) / 1000} ${f(fx * 1.6 * 1000) / 1000}" numOctaves="3" seed="${seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${f(v.warp)}" xChannelSelector="R" yChannelSelector="G"/></filter></defs>`;
    const diag = Math.hypot(w, h) * 1.3;
    out += `<g filter="url(#${c.id}m)" opacity="${v.opacity / 100}"><g transform="rotate(${f(v.angle)} ${f(w / 2)} ${f(h / 2)})">`;
    let y = h / 2 - diag / 2;
    const weights = Array.from({ length: Math.round(v.bands) }, () => rand(r, 0.4, 1.6));
    const total = weights.reduce((a, b) => a + b, 0);
    weights.forEach((wt, i) => {
      const bh = (wt / total) * diag;
      out += `<rect x="${f(w / 2 - diag / 2)}" y="${f(y)}" width="${f(diag)}" height="${f(bh + 1)}" fill="${col(c, i)}"/>`;
      if (v.veins > 0 && r() < 0.7) out += `<rect x="${f(w / 2 - diag / 2)}" y="${f(y + bh * rand(r, 0.2, 0.8))}" width="${f(diag)}" height="${f(rand(r, 1, 5))}" fill="${c.pal.ink}" opacity="${f((v.veins / 100) * rand(r, 0.1, 0.45))}"/>`;
      y += bh;
    });
    return out + "</g></g>";
  },
};

const swirl: Engine = {
  id: "swirl",
  name: "Swirl",
  params: [P("arms", "Arms", 1, 9, 4), P("turns", "Turns", 1, 8, 3, 0.5), P("curve", "Curve", 0.5, 1.8, 1, 0.05), P("width", "Band width", 20, 95, 55), P("cx", "Centre X", 0, 100, 50), P("cy", "Centre Y", 0, 100, 50), P("opacity", "Opacity", 40, 100, 100)],
  draw: (c) => {
    const { w, h, v, r } = c;
    const cx = (v.cx / 100) * w;
    const cy = (v.cy / 100) * h;
    const R = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) * 1.15;
    const total = v.turns * Math.PI * 2;
    const arms = Math.round(v.arms);
    const steps = 140;
    const off0 = (v.angle * Math.PI) / 180;
    let out = "";
    for (let k = 0; k < arms; k += 1) {
      const base = off0 + (k / arms) * Math.PI * 2;
      const bandAngle = ((Math.PI * 2) / arms) * (v.width / 100);
      const a: Pt[] = [];
      const b: Pt[] = [];
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const rad = R * Math.pow(t, v.curve);
        const th = base + t * total;
        a.push([cx + Math.cos(th) * rad, cy + Math.sin(th) * rad]);
        b.push([cx + Math.cos(th + bandAngle) * rad, cy + Math.sin(th + bandAngle) * rad]);
      }
      out += `<polygon points="${poly([...a, ...b.reverse()])}" fill="${col(c, k)}" opacity="${v.opacity / 100}"/>`;
    }
    void r;
    return out;
  },
};

const gridwarp: Engine = {
  id: "gridwarp",
  name: "Warped grid",
  params: [P("lines", "Lines", 8, 70, 30), P("warp", "Warp", 0, 40, 14), P("freq", "Frequency", 0.5, 6, 2, 0.1), P("line", "Line width", 0.5, 8, 2, 0.1), P("cross", "Cross lines", 0, 1, 0), P("opacity", "Opacity", 30, 100, 90)],
  draw: (c) => {
    const { w, h, v, r } = c;
    const p1 = rand(r, 0, 6.28);
    const p2 = rand(r, 0, 6.28);
    const p3 = rand(r, 0, 6.28);
    let out = `<g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="${v.line}" opacity="${v.opacity / 100}">`;
    const n = Math.round(v.lines);
    const amp = (v.warp / 100) * Math.min(w, h) * 0.35;
    const warp = (a: number, b: number) => amp * (Math.sin(a * v.freq * 0.006 + p1 + b * 0.004 * v.freq) + 0.5 * Math.sin(a * v.freq * 0.013 + p2 - b * 0.002) + 0.3 * Math.sin(b * v.freq * 0.009 + p3));
    for (let i = 0; i < n; i += 1) {
      const y0 = ((i + 0.5) / n) * h;
      let d = "";
      for (let s = 0; s <= 100; s += 1) {
        const x = (s / 100) * w;
        d += `${s ? "L" : "M"}${f(x)},${f(y0 + warp(x, y0))}`;
      }
      out += `<path d="${d}" stroke="${col(c, Math.floor((i / n) * 5))}"/>`;
      if (v.cross >= 1) {
        const x0 = ((i + 0.5) / n) * w;
        let d2 = "";
        for (let s = 0; s <= 100; s += 1) {
          const y = (s / 100) * h;
          d2 += `${s ? "L" : "M"}${f(x0 + warp(y, x0))},${f(y)}`;
        }
        out += `<path d="${d2}" stroke="${col(c, Math.floor((i / n) * 5) + 2)}"/>`;
      }
    }
    return out + "</g>";
  },
};

const halftone: Engine = {
  id: "halftone",
  name: "Line halftone",
  params: [P("lines", "Lines", 14, 90, 40), P("thick", "Thickness", 20, 100, 70), P("freq", "Frequency", 0.5, 8, 2.5, 0.1), P("mix", "Radial blend", 0, 100, 35), P("opacity", "Opacity", 40, 100, 100)],
  draw: (c) => {
    const { w, h, v, r } = c;
    const n = Math.round(v.lines);
    const gap = h / n;
    const p1 = rand(r, 0, 6.28);
    const p2 = rand(r, 0, 6.28);
    const ang = (v.angle * Math.PI) / 180;
    const field = (x: number, y: number) => {
      const u = (x * Math.cos(ang) + y * Math.sin(ang)) / Math.hypot(w, h);
      const wave = 0.5 + 0.5 * Math.sin(u * v.freq * 6.28 + p1) * Math.cos((y / h) * v.freq * 2.2 + p2);
      const rad = 1 - clamp(Math.hypot(x - w / 2, y - h / 2) / (Math.hypot(w, h) / 2), 0, 1);
      const m = v.mix / 100;
      return clamp(wave * (1 - m) + rad * m, 0.04, 1);
    };
    let out = `<g opacity="${v.opacity / 100}">`;
    for (let i = 0; i < n; i += 1) {
      const y0 = (i + 0.5) * gap;
      const top: Pt[] = [];
      const bot: Pt[] = [];
      for (let s = 0; s <= 120; s += 1) {
        const x = (s / 120) * w;
        const t = (field(x, y0) * (v.thick / 100) * gap) / 2;
        top.push([x, y0 - t]);
        bot.push([x, y0 + t]);
      }
      out += `<polygon points="${poly([...top, ...bot.reverse()])}" fill="${col(c, Math.floor((i / n) * 5))}"/>`;
    }
    return out + "</g>";
  },
};

const confetti: Engine = {
  id: "confetti",
  name: "Confetti",
  params: [P("count", "Pieces", 12, 160, 60), P("size", "Size", 10, 90, 36), P("variety", "Shape types", 1, 8, 6), P("line", "Line width", 2, 14, 6, 0.5), P("opacity", "Opacity", 40, 100, 100)],
  draw: (c) => {
    const { w, h, v, r } = c;
    const n = Math.round(v.count);
    let out = `<g opacity="${v.opacity / 100}">`;
    for (let i = 0; i < n; i += 1) {
      const x = rand(r, 0, w);
      const y = rand(r, 0, h);
      const s = v.size * 1.9 * rand(r, 0.5, 1.25);
      const rot = rand(r, 0, 360);
      const colr = col(c, i + randInt(r, 0, 3));
      const type = randInt(r, 0, Math.round(v.variety) - 1);
      const tf = `transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)})"`;
      const sw = `stroke="${colr}" stroke-width="${v.line * 1.5}" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
      if (type === 0) out += `<circle ${tf} r="${f(s / 2)}" fill="${colr}"/>`;
      else if (type === 1) out += `<circle ${tf} r="${f(s / 2)}" ${sw}/>`;
      else if (type === 2) out += `<polygon ${tf} points="0,${f(-s / 2)} ${f(s / 2)},${f(s / 2)} ${f(-s / 2)},${f(s / 2)}" fill="${colr}"/>`;
      else if (type === 3) out += `<rect ${tf} x="${f(-s / 2)}" y="${f(-s / 2)}" width="${f(s)}" height="${f(s)}" rx="${f(s * 0.12)}" fill="${colr}"/>`;
      else if (type === 4) out += `<path ${tf} d="M${f(-s / 2)},0H${f(s / 2)}M0,${f(-s / 2)}V${f(s / 2)}" ${sw}/>`;
      else if (type === 5) {
        const q = s / 4;
        out += `<path ${tf} d="M${f(-s / 2)},0q${f(q / 2)},${f(-q)} ${f(q)},0t${f(q)},0 ${f(q)},0 ${f(q)},0" ${sw}/>`;
      } else if (type === 6) out += `<path ${tf} d="M${f(-s / 2)},0A${f(s / 2)},${f(s / 2)} 0 0 1 ${f(s / 2)},0Z" fill="${colr}"/>`;
      else {
        const g = s / 3;
        let dots = "";
        for (let a = -1; a <= 1; a += 1) for (let b = -1; b <= 1; b += 1) dots += `<circle cx="${f(a * g)}" cy="${f(b * g)}" r="${f(Math.max(1.5, s * 0.06))}"/>`;
        out += `<g ${tf} fill="${colr}">${dots}</g>`;
      }
    }
    return out + "</g>";
  },
};

const bokeh: Engine = {
  id: "bokeh",
  name: "Bokeh",
  params: [P("count", "Discs", 8, 90, 34), P("size", "Size", 20, 160, 70), P("soft", "Softness", 0, 14, 4), P("ring", "Rings", 0, 100, 30), P("opacity", "Opacity", 15, 100, 55)],
  draw: (c) => {
    const { w, h, v, r } = c;
    const n = Math.round(v.count);
    let out = `<defs><filter id="${c.id}k" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${f((w * v.soft) / 700)}"/></filter></defs>`;
    let sharp = "";
    let blur = "";
    for (let i = 0; i < n; i += 1) {
      const x = rand(r, -0.05, 1.05) * w;
      const y = rand(r, -0.05, 1.05) * h;
      const rad = v.size * rand(r, 0.3, 1.2);
      const op = f((v.opacity / 100) * rand(r, 0.35, 1));
      const isRing = rand(r, 0, 100) < v.ring;
      const shape = isRing
        ? `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rad)}" fill="none" stroke="${col(c, i)}" stroke-width="${f(rad * 0.12)}" opacity="${op}"/>`
        : `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rad)}" fill="${col(c, i)}" opacity="${op}"/>`;
      if (r() < 0.5) blur += shape;
      else sharp += shape;
    }
    out += `<g filter="url(#${c.id}k)">${blur}</g>${sharp}`;
    return out;
  },
};

const zigzag: Engine = {
  id: "zigzag",
  name: "Zigzag",
  params: [P("layers", "Layers", 2, 14, 7), P("amp", "Height", 2, 30, 10), P("teeth", "Teeth", 3, 40, 12), P("spread", "Spread", 20, 100, 75), P("opacity", "Opacity", 40, 100, 100), P("jitter", "Irregular", 0, 100, 30)],
  draw: (c) => {
    const { w, h, v, r } = c;
    let out = "";
    const layers = Math.round(v.layers);
    for (let i = 0; i < layers; i += 1) {
      const t = (i + 1) / (layers + 1);
      const baseY = h * (0.1 + t * (v.spread / 100) * 0.9);
      const amp = (v.amp / 100) * h * rand(r, 0.6, 1.2);
      const teeth = Math.max(2, Math.round(v.teeth * rand(r, 0.7, 1.3)));
      const step = w / teeth;
      let d = `M${f(-step)},${f(h + 10)}`;
      for (let k = -1; k <= teeth + 1; k += 1) {
        const x = k * step + (rand(r, -1, 1) * step * v.jitter) / 250;
        d += `L${f(x)},${f(baseY + (k % 2 ? -amp : amp) * rand(r, 0.8, 1.1))}`;
      }
      d += `L${f(w + step)},${f(h + 10)}Z`;
      out += `<path d="${d}" fill="${col(c, i)}" opacity="${v.opacity / 100}"/>`;
    }
    return out;
  },
};

export const ENGINES2: Engine[] = [voronoi, isometric, marble, swirl, gridwarp, halftone, confetti, bokeh, zigzag];
