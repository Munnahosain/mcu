// "3D inflate": turns a flat logo mask into a puffy, lit raster. The inside distance
// of every pixel gives a rounded height map; surface normals from that map are lit
// with a diffuse + specular model. Pure canvas, no WebGL.

export type InflateStyle = "glossy" | "matte";

export interface InflateOptions {
  style: InflateStyle;
  depth: number;      // 5..100, how far the puff reaches in from the edge, % of the thickest part
  light: number;      // 0..360 degrees, direction the light comes from (0 = top)
  shine: number;      // 0..100 highlight strength
  shadow: boolean;
  tint: string | null; // flat colour override, null keeps the logo colours
  background: string | null; // null = transparent
  size: number;       // px of the square output
}

export const DEFAULT_INFLATE: InflateOptions = {
  style: "glossy", depth: 100, light: 330, shine: 60, shadow: true, tint: null, background: null, size: 1024,
};

/** Squared euclidean distance transform (Felzenszwalb & Huttenlocher), in place. */
function edt(mask: Uint8Array, w: number, h: number): Float32Array {
  const INF = 1e12;
  const g = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = mask[i] ? INF : 0;
  const n = Math.max(w, h);
  const f = new Float32Array(n), d = new Float32Array(n), z = new Float32Array(n + 1), v = new Int32Array(n);
  const pass = (len: number, get: (i: number) => number, set: (i: number, val: number) => void) => {
    let k = 0;
    v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let i = 0; i < len; i++) f[i] = get(i);
    for (let q = 1; q < len; q++) {
      let s: number;
      for (;;) {
        const p = v[k];
        s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p);
        if (s <= z[k] && k > 0) k--; else break;
      }
      if (s <= z[k]) { v[k] = q; continue; }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++;
      const p = v[k];
      d[q] = (q - p) * (q - p) + f[p];
    }
    for (let i = 0; i < len; i++) set(i, d[i]);
  };
  for (let x = 0; x < w; x++) pass(h, (y) => g[y * w + x], (y, val) => { g[y * w + x] = val; });
  for (let y = 0; y < h; y++) pass(w, (x) => g[y * w + x], (x, val) => { g[y * w + x] = val; });
  return g;
}

function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  if (r < 1) return src;
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  const win = r * 2 + 1;
  for (let y = 0; y < h; y++) {
    let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[y * w + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = acc / win;
      acc += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / win;
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

const hexToRgb = (hex: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex);
  if (!m) return [128, 128, 128];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export function inflateLogo(img: CanvasImageSource & { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }, o: InflateOptions): HTMLCanvasElement {
  const S = o.size;
  const iw = (img.naturalWidth ?? img.width ?? S) || S;
  const ih = (img.naturalHeight ?? img.height ?? S) || S;
  const inner = S * 0.72;
  const k = Math.min(inner / iw, inner / ih);
  const dw = iw * k, dh = ih * k;

  const base = document.createElement("canvas");
  base.width = base.height = S;
  const bctx = base.getContext("2d", { willReadFrequently: true });
  if (!bctx) throw new Error("Canvas unavailable");
  bctx.drawImage(img, (S - dw) / 2, (S - dh) / 2, dw, dh);
  const src = bctx.getImageData(0, 0, S, S);
  const px = src.data;

  const mask = new Uint8Array(S * S);
  for (let i = 0; i < mask.length; i++) mask[i] = px[i * 4 + 3] > 127 ? 1 : 0;
  const d2 = edt(mask, S, S);
  let maxd = 0;
  for (let i = 0; i < d2.length; i++) if (mask[i]) { d2[i] = Math.sqrt(d2[i]); if (d2[i] > maxd) maxd = d2[i]; } else d2[i] = 0;

  const R = Math.max(2, (o.depth / 100) * maxd);
  let height: Float32Array = new Float32Array(S * S);
  for (let i = 0; i < height.length; i++) {
    if (!mask[i]) continue;
    const t = Math.min(1, d2[i] / R);
    height[i] = Math.sqrt(1 - (1 - t) * (1 - t)); // circular edge profile
  }
  height = boxBlur(height, S, S, Math.max(1, Math.round(S / 220)));
  const scale = R * 0.9;

  const ang = (o.light * Math.PI) / 180;
  const el = 0.9; // light elevation (rad)
  const L = [Math.sin(ang) * Math.cos(el), -Math.cos(ang) * Math.cos(el), Math.sin(el)];
  const Hh = [L[0], L[1], L[2] + 1];
  const hl = Math.hypot(Hh[0], Hh[1], Hh[2]);
  const H = [Hh[0] / hl, Hh[1] / hl, Hh[2] / hl];
  const glossy = o.style === "glossy";
  const shin = glossy ? 70 : 6;
  const spec = (o.shine / 100) * (glossy ? 0.95 : 0.16);
  const ambient = glossy ? 0.42 : 0.5;
  const diff = glossy ? 0.75 : 0.62;
  const tint = o.tint ? hexToRgb(o.tint) : null;

  const out = bctx.createImageData(S, S);
  const od = out.data;
  for (let y = 1; y < S - 1; y++) {
    for (let x = 1; x < S - 1; x++) {
      const i = y * S + x;
      const a = px[i * 4 + 3];
      if (a === 0) continue;
      const dx = (height[i + 1] - height[i - 1]) * 0.5 * scale;
      const dy = (height[i + S] - height[i - S]) * 0.5 * scale;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const nx = -dx * inv, ny = -dy * inv, nz = inv;
      const nl = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
      const nh = Math.max(0, nx * H[0] + ny * H[1] + nz * H[2]);
      const occl = 0.82 + 0.18 * height[i];
      const shade = (ambient + diff * nl) * occl;
      const s = Math.pow(nh, shin) * spec * 255;
      const r0 = tint ? tint[0] : px[i * 4], g0 = tint ? tint[1] : px[i * 4 + 1], b0 = tint ? tint[2] : px[i * 4 + 2];
      od[i * 4] = Math.min(255, r0 * shade * 1.15 + s);
      od[i * 4 + 1] = Math.min(255, g0 * shade * 1.15 + s);
      od[i * 4 + 2] = Math.min(255, b0 * shade * 1.15 + s);
      od[i * 4 + 3] = a;
    }
  }
  const lit = document.createElement("canvas");
  lit.width = lit.height = S;
  lit.getContext("2d")?.putImageData(out, 0, 0);

  const final = document.createElement("canvas");
  final.width = final.height = S;
  const ctx = final.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  if (o.background) { ctx.fillStyle = o.background; ctx.fillRect(0, 0, S, S); }
  if (o.shadow) {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.28)";
    ctx.shadowBlur = S * 0.035;
    ctx.shadowOffsetX = -Math.sin(ang) * S * 0.012;
    ctx.shadowOffsetY = Math.cos(ang) * S * 0.02 + S * 0.01;
    ctx.drawImage(lit, 0, 0);
    ctx.restore();
  } else {
    ctx.drawImage(lit, 0, 0);
  }
  return final;
}
