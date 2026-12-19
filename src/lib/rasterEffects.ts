export type RasterFx = {
  rotate: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  invert: boolean;
  threshold: number; // 0 = off, 1-255 black/white cut
  pixelate: number; // block size in px, 0 = off
  edge: number; // 0-100 outline strength
  duotone: boolean;
  duotoneDark: string;
  duotoneLight: string;
  glitch: number; // 0-100
  scanlines: number; // 0-100 intensity
  scanlineGap: number; // px between lines
  grain: number; // 0-100
};

export const DEFAULT_RASTER_FX: RasterFx = {
  rotate: 0,
  flipH: false,
  flipV: false,
  invert: false,
  threshold: 0,
  pixelate: 0,
  edge: 0,
  duotone: false,
  duotoneDark: "#101020",
  duotoneLight: "#f4d35e",
  glitch: 0,
  scanlines: 0,
  scanlineGap: 4,
  grain: 0,
};

export function rasterFxActive(fx: RasterFx) {
  return fx.rotate !== 0 || fx.flipH || fx.flipV || fx.invert || fx.threshold > 0 || fx.pixelate > 0 || fx.edge > 0 || fx.duotone || fx.glitch > 0 || fx.scanlines > 0 || fx.grain > 0;
}

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? value.split("").map((c) => c + c).join("") : value.padEnd(6, "0");
  return [parseInt(full.slice(0, 2), 16) || 0, parseInt(full.slice(2, 4), 16) || 0, parseInt(full.slice(4, 6), 16) || 0];
}

// Deterministic pseudo random so previews do not flicker between renders.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Applies the effect stack to an image and returns a PNG data URL. */
export function applyRasterEffects(source: HTMLImageElement, fx: RasterFx): string {
  const srcW = source.naturalWidth || source.width;
  const srcH = source.naturalHeight || source.height;
  const quarter = fx.rotate === 90 || fx.rotate === 270;
  const width = quarter ? srcH : srcW;
  const height = quarter ? srcW : srcH;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return source.src;
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate((fx.rotate * Math.PI) / 180);
  ctx.scale(fx.flipH ? -1 : 1, fx.flipV ? -1 : 1);
  ctx.drawImage(source, -srcW / 2, -srcH / 2, srcW, srcH);
  ctx.restore();

  if (fx.pixelate > 1) {
    const size = Math.max(2, Math.round(fx.pixelate));
    const small = document.createElement("canvas");
    small.width = Math.max(1, Math.ceil(width / size));
    small.height = Math.max(1, Math.ceil(height / size));
    const sctx = small.getContext("2d");
    if (sctx) {
      sctx.imageSmoothingEnabled = true;
      sctx.drawImage(canvas, 0, 0, small.width, small.height);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(small, 0, 0, small.width, small.height, 0, 0, small.width * size, small.height * size);
      ctx.imageSmoothingEnabled = true;
    }
  }

  let data = ctx.getImageData(0, 0, width, height);

  if (fx.edge > 0) {
    const src = data.data;
    const out = new Uint8ClampedArray(src.length);
    const gray = new Float32Array(width * height);
    for (let i = 0; i < gray.length; i += 1) gray[i] = src[i * 4] * 0.299 + src[i * 4 + 1] * 0.587 + src[i * 4 + 2] * 0.114;
    const mix = fx.edge / 100;
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const i = y * width + x;
        const gx = -gray[i - width - 1] - 2 * gray[i - 1] - gray[i + width - 1] + gray[i - width + 1] + 2 * gray[i + 1] + gray[i + width + 1];
        const gy = -gray[i - width - 1] - 2 * gray[i - width] - gray[i - width + 1] + gray[i + width - 1] + 2 * gray[i + width] + gray[i + width + 1];
        const edge = 255 - Math.min(255, Math.hypot(gx, gy));
        const o = i * 4;
        for (let c = 0; c < 3; c += 1) out[o + c] = src[o + c] * (1 - mix) + edge * mix;
        out[o + 3] = src[o + 3];
      }
    }
    // keep border pixels
    for (let i = 0; i < out.length; i += 4) if (out[i + 3] === 0 && src[i + 3] !== 0) { out[i] = src[i]; out[i + 1] = src[i + 1]; out[i + 2] = src[i + 2]; out[i + 3] = src[i + 3]; }
    data = new ImageData(out, width, height);
  }

  if (fx.threshold > 0 || fx.invert) {
    const px = data.data;
    for (let i = 0; i < px.length; i += 4) {
      if (fx.threshold > 0) {
        const v = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114 >= fx.threshold ? 255 : 0;
        px[i] = px[i + 1] = px[i + 2] = v;
      }
      if (fx.invert) { px[i] = 255 - px[i]; px[i + 1] = 255 - px[i + 1]; px[i + 2] = 255 - px[i + 2]; }
    }
  }

  if (fx.duotone) {
    const d = hexToRgb(fx.duotoneDark);
    const l = hexToRgb(fx.duotoneLight);
    const px = data.data;
    for (let i = 0; i < px.length; i += 4) {
      const t = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) / 255;
      px[i] = d[0] + (l[0] - d[0]) * t;
      px[i + 1] = d[1] + (l[1] - d[1]) * t;
      px[i + 2] = d[2] + (l[2] - d[2]) * t;
    }
  }

  if (fx.glitch > 0) {
    const amount = fx.glitch / 100;
    const shift = Math.round(amount * Math.max(2, width * 0.03));
    const src = new Uint8ClampedArray(data.data);
    const px = data.data;
    const rand = rng(1337);
    // RGB channel split
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const o = (y * width + x) * 4;
        const rx = Math.min(width - 1, x + shift);
        const bx = Math.max(0, x - shift);
        px[o] = src[(y * width + rx) * 4];
        px[o + 2] = src[(y * width + bx) * 4 + 2];
      }
    }
    // horizontal slice displacement
    const slices = Math.round(2 + amount * 14);
    const copy = new Uint8ClampedArray(px);
    for (let n = 0; n < slices; n += 1) {
      const y0 = Math.floor(rand() * height);
      const h = Math.max(1, Math.floor(rand() * height * 0.06 * (0.3 + amount)));
      const dx = Math.round((rand() - 0.5) * width * 0.2 * amount);
      for (let y = y0; y < Math.min(height, y0 + h); y += 1) {
        for (let x = 0; x < width; x += 1) {
          const sx = (x - dx + width) % width;
          const o = (y * width + x) * 4;
          const s = (y * width + sx) * 4;
          px[o] = copy[s]; px[o + 1] = copy[s + 1]; px[o + 2] = copy[s + 2];
        }
      }
    }
  }

  if (fx.scanlines > 0) {
    const gap = Math.max(2, Math.round(fx.scanlineGap));
    const dim = 1 - (fx.scanlines / 100) * 0.85;
    const px = data.data;
    for (let y = 0; y < height; y += gap) {
      for (let x = 0; x < width; x += 1) {
        const o = (y * width + x) * 4;
        px[o] *= dim; px[o + 1] *= dim; px[o + 2] *= dim;
      }
    }
  }

  if (fx.grain > 0) {
    const px = data.data;
    const rand = rng(4242);
    const strength = (fx.grain / 100) * 80;
    for (let i = 0; i < px.length; i += 4) {
      const n = (rand() - 0.5) * 2 * strength;
      px[i] += n; px[i + 1] += n; px[i + 2] += n;
    }
  }

  ctx.putImageData(data, 0, 0);
  return canvas.toDataURL("image/png");
}
