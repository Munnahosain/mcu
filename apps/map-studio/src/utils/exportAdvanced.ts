import type { Map as MapLibreMap } from 'maplibre-gl';
import { ARTBOARD_DIMENSIONS } from '../constants/themes';
import type { ArtboardRatio } from '../types/map';
import { renderRasterCanvas, triggerDownload, type ExportContext } from './exportMap';

export type AdvancedFormat = 'png' | 'jpg' | 'pdf';
export type SizeMode = 'screen' | 'print';

export const PAPER_SIZES = [
  { id: 'a5', label: 'A5', longMm: 210 },
  { id: 'a4', label: 'A4', longMm: 297 },
  { id: 'a3', label: 'A3', longMm: 420 },
  { id: 'a2', label: 'A2', longMm: 594 },
  { id: 'a1', label: 'A1', longMm: 841 },
  { id: 'letter', label: 'Letter', longMm: 279 },
  { id: 'tabloid', label: 'Tabloid', longMm: 432 },
  { id: 'custom', label: 'Custom', longMm: 0 },
] as const;

export const DPI_OPTIONS = [150, 300, 600] as const;
/** Largest side we render, to stay inside browser canvas and memory limits. */
export const MAX_EXPORT_PX = 9000;

export interface AdvancedExportOptions {
  format: AdvancedFormat;
  sizeMode: SizeMode;
  paperId: string;
  customLongCm: number;
  dpi: number;
  transparentFrame: boolean;
  ratios: ArtboardRatio[];
}

export const DEFAULT_ADVANCED_OPTIONS: AdvancedExportOptions = {
  format: 'png',
  sizeMode: 'print',
  paperId: 'a3',
  customLongCm: 50,
  dpi: 300,
  transparentFrame: false,
  ratios: ['3:2'],
};

export interface TargetSize {
  ratio: ArtboardRatio;
  w: number;
  h: number;
  wMm: number;
  hMm: number;
  dpi: number;
  clamped: boolean;
}

export function computeTargetSize(ratio: ArtboardRatio, o: AdvancedExportOptions): TargetSize {
  const dims = ARTBOARD_DIMENSIONS[ratio];
  const aspect = dims.exportH / dims.exportW;

  let w: number;
  let longMm: number;
  let dpi: number;
  if (o.sizeMode === 'screen') {
    w = dims.exportW;
    dpi = 150;
    longMm = (w / dpi) * 25.4;
  } else {
    const paper = PAPER_SIZES.find((p) => p.id === o.paperId) ?? PAPER_SIZES[1];
    longMm = paper.id === 'custom' ? Math.max(5, o.customLongCm) * 10 : paper.longMm;
    dpi = o.dpi;
    w = Math.round((longMm / 25.4) * dpi);
  }

  let clamped = false;
  if (w > MAX_EXPORT_PX) {
    w = MAX_EXPORT_PX;
    dpi = Math.round(w / (longMm / 25.4));
    clamped = true;
  }
  const h = Math.round(w * aspect);
  return { ratio, w, h, wMm: longMm, hMm: longMm * aspect, dpi, clamped };
}

/* ------------------------------------------------------------------ */
/* Binary helpers: PDF + ZIP (no dependencies)                         */
/* ------------------------------------------------------------------ */

const enc = new TextEncoder();

export function buildPdfFromJpeg(
  jpeg: Uint8Array,
  wPx: number,
  hPx: number,
  wMm: number,
  hMm: number,
  title: string
): Blob {
  const wPt = ((wMm / 25.4) * 72).toFixed(2);
  const hPt = ((hMm / 25.4) * 72).toFixed(2);
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let pos = 0;
  const push = (data: Uint8Array | string) => {
    const bytes = typeof data === 'string' ? enc.encode(data) : data;
    chunks.push(bytes);
    pos += bytes.length;
  };
  const obj = (n: number, body: string) => {
    offsets[n] = pos;
    push(`${n} 0 obj\n${body}\nendobj\n`);
  };
  const safeTitle = title.replace(/[()\\]/g, '').replace(/[^\x20-\x7E]/g, '');

  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(
    3,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`
  );
  offsets[4] = pos;
  push(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${wPx} /Height ${hPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`
  );
  push(jpeg);
  push('\nendstream\nendobj\n');
  const content = `q ${wPt} 0 0 ${hPt} 0 0 cm /Im0 Do Q`;
  obj(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  obj(6, `<< /Title (${safeTitle}) /Producer (MCU Map Studio) >>`);

  const xrefAt = pos;
  let xref = `xref\n0 7\n0000000000 65535 f \n`;
  for (let i = 1; i <= 6; i++) xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  push(xref);
  push(`trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);
  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

let crcTable: Uint32Array | null = null;
function crc32(data: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = crcTable[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Minimal ZIP writer (stored, no compression). Images are already compressed. */
export function buildZip(files: { name: string; data: Uint8Array }[]): Blob {
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.data);
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, f.data.length, true);
    lv.setUint32(22, f.data.length, true);
    lv.setUint16(26, name.length, true);
    lv.setUint16(28, 0, true);
    local.set(name, 30);
    parts.push(local, f.data);

    const cen = new Uint8Array(46 + name.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, f.data.length, true);
    cv.setUint32(24, f.data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    cen.set(name, 46);
    central.push(cen);
    offset += local.length + f.data.length;
  }

  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end] as BlobPart[], { type: 'application/zip' });
}

/* ------------------------------------------------------------------ */
/* Runner                                                              */
/* ------------------------------------------------------------------ */

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function whenIdle(map: MapLibreMap, timeoutMs = 15000): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      map.off('idle', finish);
      resolve();
    };
    map.on('idle', finish);
    map.triggerRepaint();
    window.setTimeout(finish, timeoutMs);
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the image.'))), mime, quality);
  });
}

export interface AdvancedExportDeps {
  getCtx: () => ExportContext | null;
  setRatio: (ratio: ArtboardRatio) => void;
  currentRatio: ArtboardRatio;
  slug: string;
  onProgress: (label: string) => void;
}

export async function runAdvancedExport(
  options: AdvancedExportOptions,
  deps: AdvancedExportDeps
): Promise<string> {
  const ratios = options.ratios.length > 0 ? options.ratios : [deps.currentRatio];
  const files: { name: string; data: Uint8Array }[] = [];
  const startCtx = deps.getCtx();
  if (!startCtx) throw new Error('The map is not ready yet.');
  const map = startCtx.map;
  const originalPixelRatio = map.getPixelRatio();
  const jpegLike = options.format !== 'png';

  try {
    for (let i = 0; i < ratios.length; i++) {
      const ratio = ratios[i];
      const label = `${i + 1}/${ratios.length} · ${ratio}`;
      deps.onProgress(`Preparing ${label}`);

      if (ratio !== (deps.getCtx()?.ratio ?? deps.currentRatio)) {
        deps.setRatio(ratio);
        await wait(700);
        await whenIdle(map);
      }

      const target = computeTargetSize(ratio, options);
      const canvas = map.getCanvas();
      const cssW = Math.max(1, canvas.clientWidth);
      const cssH = Math.max(1, canvas.clientHeight);
      const framePadFrac = deps.getCtx()?.details.frameStyle === 'full-bleed' ? 0 : 0.032 * 2;
      const mapPxW = target.w * (1 - framePadFrac * (Math.min(target.w, target.h) / target.w));
      const wanted = mapPxW / cssW;
      const limit = Math.min(8192 / Math.max(cssW, cssH), 8);
      const pr = Math.max(window.devicePixelRatio || 1, Math.min(wanted, limit));
      deps.onProgress(`Rendering ${label} at ${target.w}×${target.h}`);
      map.setPixelRatio(pr);
      await wait(150);
      await whenIdle(map);

      const ctx = deps.getCtx();
      if (!ctx) throw new Error('The map is not ready yet.');
      const out = renderRasterCanvas(ctx, {
        exportW: target.w,
        exportH: target.h,
        transparentFrame: options.transparentFrame && options.format === 'png',
      });
      if (!out) throw new Error('Could not create the export canvas.');

      let data: Uint8Array;
      let ext: string = options.format;
      if (options.format === 'pdf') {
        const jpg = new Uint8Array(await (await canvasToBlob(out, 'image/jpeg', 0.95)).arrayBuffer());
        const pdf = buildPdfFromJpeg(jpg, target.w, target.h, target.wMm, target.hMm, `${deps.slug} map`);
        data = new Uint8Array(await pdf.arrayBuffer());
        ext = 'pdf';
      } else {
        const blob = await canvasToBlob(out, jpegLike ? 'image/jpeg' : 'image/png', 0.95);
        data = new Uint8Array(await blob.arrayBuffer());
      }
      files.push({
        name: `${deps.slug}-${ratio.replace(':', 'x')}-${target.w}x${target.h}.${ext}`,
        data,
      });
      out.width = 0;
      out.height = 0;
    }
  } finally {
    map.setPixelRatio(originalPixelRatio);
    if (ratios.length > 0 && deps.currentRatio !== (deps.getCtx()?.ratio ?? deps.currentRatio)) {
      deps.setRatio(deps.currentRatio);
    }
    void whenIdle(map, 4000);
  }

  if (files.length === 1) {
    const f = files[0];
    const mime = f.name.endsWith('.pdf') ? 'application/pdf' : f.name.endsWith('.png') ? 'image/png' : 'image/jpeg';
    triggerDownload(new Blob([f.data as BlobPart], { type: mime }), f.name);
    return f.name;
  }
  const zipName = `${deps.slug}-export.zip`;
  triggerDownload(buildZip(files), zipName);
  return zipName;
}
