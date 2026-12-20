/* Browser-side export helpers for Aura Forge: raster files, ZIP, GIF and video. */

export const toDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export function svgToImage(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "sync";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not render the background."));
    img.src = toDataUrl(svg);
  });
}

export type RasterType = "image/png" | "image/jpeg" | "image/webp";

function paint(img: CanvasImageSource, w: number, h: number, fill: string | null) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available.");
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, 0, 0, w, h);
  return { canvas, ctx };
}

export async function rasterize(svg: string, w: number, h: number, type: RasterType, quality = 0.92, transparent = false): Promise<Blob> {
  const img = await svgToImage(svg);
  // JPEG cannot hold transparency, so it gets a white base instead of black.
  const { canvas } = paint(img, w, h, type === "image/jpeg" && transparent ? "#ffffff" : null);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Export failed. Try a smaller size."))), type, quality));
}

export async function frameToCanvas(svg: string, w: number, h: number) {
  const img = await svgToImage(svg);
  return paint(img, w, h, null);
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function zipFiles(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const file of files) zip.file(file.name, file.blob);
  return zip.generateAsync({ type: "blob", compression: "STORE" });
}

export async function copyImage(blob: Blob) {
  if (!navigator.clipboard || typeof ClipboardItem === "undefined") throw new Error("Copying images is not supported in this browser.");
  await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
}

export const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.readAsDataURL(blob);
  });

/* ------------------------------------------------------------------ GIF */

function medianCut(samples: Uint8Array, count: number): number[][] {
  type Box = number[][];
  const pixels: number[][] = [];
  for (let i = 0; i < samples.length; i += 3) pixels.push([samples[i], samples[i + 1], samples[i + 2]]);
  const boxes: Box[] = [pixels];
  while (boxes.length < count) {
    let target = -1;
    let widest = 0;
    let channel = 0;
    boxes.forEach((box, bi) => {
      if (box.length < 2) return;
      for (let c = 0; c < 3; c += 1) {
        let lo = 255;
        let hi = 0;
        for (const p of box) {
          if (p[c] < lo) lo = p[c];
          if (p[c] > hi) hi = p[c];
        }
        if (hi - lo > widest) {
          widest = hi - lo;
          target = bi;
          channel = c;
        }
      }
    });
    if (target < 0) break;
    const box = boxes[target].sort((a, b) => a[channel] - b[channel]);
    const mid = box.length >> 1;
    boxes.splice(target, 1, box.slice(0, mid), box.slice(mid));
  }
  return boxes.map((box) => {
    const n = Math.max(1, box.length);
    return [0, 1, 2].map((c) => Math.round(box.reduce((a, p) => a + p[c], 0) / n));
  });
}

function lzwEncode(indices: Uint8Array, minCode: number): number[] {
  const clear = 1 << minCode;
  const eoi = clear + 1;
  const out: number[] = [];
  let cur = 0;
  let bits = 0;
  let nBits = minCode + 1;
  let maxCode = (1 << nBits) - 1;
  let free = eoi + 1;
  let dict = new Map<number, number>();
  const write = (code: number) => {
    cur |= code << bits;
    bits += nBits;
    while (bits >= 8) {
      out.push(cur & 255);
      cur >>>= 8;
      bits -= 8;
    }
  };
  const emit = (code: number) => {
    write(code);
    if (free > maxCode && nBits < 12) {
      nBits += 1;
      maxCode = (1 << nBits) - 1;
    }
  };
  write(clear);
  let ent = indices[0];
  for (let i = 1; i < indices.length; i += 1) {
    const c = indices[i];
    const key = (ent << 8) | c;
    const hit = dict.get(key);
    if (hit !== undefined) {
      ent = hit;
      continue;
    }
    emit(ent);
    ent = c;
    if (free < 4096) {
      dict.set(key, free);
      free += 1;
    } else {
      write(clear);
      dict = new Map();
      free = eoi + 1;
      nBits = minCode + 1;
      maxCode = (1 << nBits) - 1;
    }
  }
  emit(ent);
  write(eoi);
  if (bits > 0) out.push(cur & 255);
  return out;
}

/** Encodes full-colour frames into a looping GIF using one shared 256-colour palette. */
export function encodeGif(frames: ImageData[], w: number, h: number, delayMs: number): Blob {
  const sample: number[] = [];
  frames.forEach((fr, fi) => {
    if (fi % Math.max(1, Math.floor(frames.length / 6)) !== 0) return;
    for (let i = 0; i < fr.data.length; i += 4 * 23) sample.push(fr.data[i], fr.data[i + 1], fr.data[i + 2]);
  });
  const palette = medianCut(Uint8Array.from(sample), 256);
  while (palette.length < 256) palette.push([0, 0, 0]);
  const cache = new Map<number, number>();
  const nearest = (r: number, g: number, b: number) => {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < 256; i += 1) {
      const p = palette[i];
      const d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    cache.set(key, best);
    return best;
  };
  const bytes: number[] = [];
  const u16 = (n: number) => bytes.push(n & 255, (n >> 8) & 255);
  bytes.push(...[..."GIF89a"].map((c) => c.charCodeAt(0)));
  u16(w);
  u16(h);
  bytes.push(0xf7, 0, 0);
  for (const p of palette) bytes.push(p[0], p[1], p[2]);
  bytes.push(0x21, 0xff, 0x0b, ...[..."NETSCAPE2.0"].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
  const delay = Math.max(2, Math.round(delayMs / 10));
  for (const fr of frames) {
    bytes.push(0x21, 0xf9, 4, 0x04, delay & 255, (delay >> 8) & 255, 0, 0);
    bytes.push(0x2c);
    u16(0);
    u16(0);
    u16(w);
    u16(h);
    bytes.push(0, 8);
    const idx = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < idx.length; i += 1, p += 4) idx[i] = nearest(fr.data[p], fr.data[p + 1], fr.data[p + 2]);
    const data = lzwEncode(idx, 8);
    for (let i = 0; i < data.length; i += 255) {
      const chunk = data.slice(i, i + 255);
      bytes.push(chunk.length, ...chunk);
    }
    bytes.push(0);
  }
  bytes.push(0x3b);
  return new Blob([Uint8Array.from(bytes)], { type: "image/gif" });
}

/* ---------------------------------------------------------------- video */

export type VideoFormat = "mp4" | "webm";

export function videoSupported() {
  return typeof window !== "undefined" && "VideoEncoder" in window;
}

/**
 * Encodes frames into MP4 (H.264) or WebM (VP9) with WebCodecs. `draw(i)` must return a canvas
 * of the final size for frame i; nothing is recorded in real time, so the speed is always exact.
 */
export async function encodeVideo(opts: {
  format: VideoFormat;
  w: number;
  h: number;
  fps: number;
  frames: number;
  draw: (i: number) => Promise<HTMLCanvasElement>;
  onProgress?: (done: number) => void;
  shouldCancel?: () => boolean;
}): Promise<Blob> {
  const w = opts.w - (opts.w % 2);
  const h = opts.h - (opts.h % 2);
  const pixels = w * h;
  const bitrate = Math.round(Math.min(40_000_000, Math.max(3_000_000, pixels * opts.fps * 0.16)));
  const candidates = opts.format === "mp4"
    ? [pixels <= 2088960 ? "avc1.640028" : "avc1.640033", "avc1.4d0034"]
    : ["vp09.00.40.08", "vp8"];
  let codec = "";
  for (const c of candidates) {
    const sup = await VideoEncoder.isConfigSupported({ codec: c, width: w, height: h, bitrate, framerate: opts.fps });
    if (sup.supported) {
      codec = c;
      break;
    }
  }
  if (!codec) throw new Error(`${opts.format.toUpperCase()} is not supported for this size in your browser. Try WebM, GIF or a smaller size.`);

  let finish: () => Blob;
  let addChunk: (chunk: EncodedVideoChunk, meta?: EncodedVideoChunkMetadata) => void;
  if (opts.format === "mp4") {
    const { Muxer, ArrayBufferTarget } = await import("mp4-muxer");
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({ target, video: { codec: "avc", width: w, height: h }, fastStart: "in-memory" });
    addChunk = (c, m) => muxer.addVideoChunk(c, m);
    finish = () => {
      muxer.finalize();
      return new Blob([target.buffer], { type: "video/mp4" });
    };
  } else {
    const { Muxer, ArrayBufferTarget } = await import("webm-muxer");
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({ target, video: { codec: codec.startsWith("vp8") ? "V_VP8" : "V_VP9", width: w, height: h, frameRate: opts.fps } });
    addChunk = (c, m) => muxer.addVideoChunk(c, m);
    finish = () => {
      muxer.finalize();
      return new Blob([target.buffer], { type: "video/webm" });
    };
  }

  let failure: Error | null = null;
  const encoder = new VideoEncoder({ output: (c, m) => addChunk(c, m), error: (e) => { failure = e as Error; } });
  encoder.configure({ codec, width: w, height: h, bitrate, framerate: opts.fps });
  const keyEvery = opts.fps * 2;
  for (let i = 0; i < opts.frames; i += 1) {
    if (opts.shouldCancel?.()) {
      encoder.close();
      throw new Error("Cancelled");
    }
    if (failure) throw failure;
    const canvas = await opts.draw(i);
    const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1_000_000) / opts.fps), duration: Math.round(1_000_000 / opts.fps) });
    encoder.encode(frame, { keyFrame: i % keyEvery === 0 });
    frame.close();
    opts.onProgress?.(i + 1);
    // Let the encoder drain so memory stays flat on long clips.
    while (encoder.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 4));
  }
  await encoder.flush();
  encoder.close();
  if (failure) throw failure;
  return finish();
}
