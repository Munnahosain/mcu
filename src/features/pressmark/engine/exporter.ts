import JSZip from 'jszip';
import { resampleMask } from './masking';
import { runStickerPipeline } from './pipeline';
import {
  buildSheetBackgroundSvgElements,
  drawSheetOverlaysOnCanvas,
  drawTextLayerOnCanvas,
  getSplitLayerShapes,
  textLayerToSvgElement,
} from './sheetDecor';
import { drawShapeOnCanvas, shapeToSvgElement } from './shapes';
import { buildTrueVectorSvg } from './vectorizer';
import {
  ExportOptions,
  SheetPlacement,
  SheetSettings,
  SheetShape,
  StickerItem,
  TextLayer,
} from './types';

function sanitizeFileName(name: string): string {
  const base = name.replace(/\.[^/.]+$/, '');
  return base.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'sticker';
}

function resolveTargetDims(options: ExportOptions): { width: number; height: number } {
  if (options.sizePreset === '1024') return { width: 1024, height: 1024 };
  if (options.sizePreset === '2048') return { width: 2048, height: 2048 };
  if (options.sizePreset === '4096') return { width: 4096, height: 4096 };
  return {
    width: Math.max(128, Math.min(8192, Math.round(options.customWidth || 2048))),
    height: Math.max(128, Math.min(8192, Math.round(options.customHeight || 2048))),
  };
}

/**
 * Decodes an image URL or File into RGBA ImageData scaled to fit within `maxDim`.
 */
export async function decodeImagePixels(
  sourceUrl: string,
  maxDim: number
): Promise<{ pixels: Uint8ClampedArray; width: number; height: number; origW: number; origH: number }> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Unable to decode image file.'));
    img.src = sourceUrl;
  });

  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;
  const scale = maxDim > 0 ? Math.min(1, maxDim / Math.max(origW, origH)) : 1;
  const width = Math.max(1, Math.round(origW * scale));
  const height = Math.max(1, Math.round(origH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const imgData = ctx.getImageData(0, 0, width, height);
  return { pixels: imgData.data, width, height, origW, origH };
}

/**
 * Renders a deterministic sticker at export target dimensions (raster PNG path).
 */
export async function renderExportStickerCanvas(
  item: StickerItem,
  options: ExportOptions
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const { width: targetW, height: targetH } = resolveTargetDims(options);

  const internalMax = targetW >= 2048 || targetH >= 2048 ? 1152 : 900;
  const decoded = await decodeImagePixels(item.sourceUrl, internalMax);

  const resampledMask = resampleMask(
    item.manualMask,
    item.previewWidth,
    item.previewHeight,
    decoded.width,
    decoded.height
  );

  const previewBase = Math.max(item.previewWidth, item.previewHeight) || 640;
  const radiusScale = (Math.max(decoded.width, decoded.height) / previewBase) * (previewBase / 640);

  const exportParams = options.microstockSafe
    ? { ...item.params, shadowEnabled: false }
    : item.params;

  const output = runStickerPipeline(
    {
      srcPixels: decoded.pixels,
      width: decoded.width,
      height: decoded.height,
      manualMask: resampledMask,
      maskSettings: item.maskSettings,
      params: exportParams,
      radiusScale,
    },
    `${item.id}_export`,
    false
  );

  const stickerCanvas = document.createElement('canvas');
  stickerCanvas.width = output.width;
  stickerCanvas.height = output.height;
  const sCtx = stickerCanvas.getContext('2d');
  if (!sCtx) throw new Error('Canvas 2D context unavailable.');
  sCtx.putImageData(
    new ImageData(new Uint8ClampedArray(output.pixels), output.width, output.height),
    0,
    0
  );

  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetW;
  outCanvas.height = targetH;
  const oCtx = outCanvas.getContext('2d');
  if (!oCtx) throw new Error('Canvas 2D context unavailable.');
  oCtx.clearRect(0, 0, targetW, targetH);
  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = 'high';

  const padFrac = Math.max(0, Math.min(0.25, options.paddingPercent / 100));
  const availW = targetW * (1 - padFrac * 2);
  const availH = targetH * (1 - padFrac * 2);

  if (options.keepAspectRatio) {
    const scale = Math.min(availW / output.width, availH / output.height);
    const drawW = output.width * scale;
    const drawH = output.height * scale;
    oCtx.drawImage(stickerCanvas, (targetW - drawW) / 2, (targetH - drawH) / 2, drawW, drawH);
  } else {
    oCtx.drawImage(stickerCanvas, targetW * padFrac, targetH * padFrac, availW, availH);
  }

  return { canvas: outCanvas, width: targetW, height: targetH };
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode PNG output.'));
    }, 'image/png');
  });
}

export function buildEmbeddedSvgString(
  pngDataUrl: string,
  width: number,
  height: number,
  title: string
): string {
  const safeTitle = title.replace(/[<>&'"]/g, '');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `  <title>${safeTitle}</title>`,
    `  <image width="${width}" height="${height}" href="${pngDataUrl}" xlink:href="${pngDataUrl}" preserveAspectRatio="xMidYMid meet" />`,
    `</svg>`,
  ].join('\n');
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Generates True Editable Vector SVG string for a single sticker item (zero embedded PNG!).
 */
export function renderVectorStickerSvg(
  item: StickerItem,
  options: ExportOptions
): { svgString: string; innerSvg: string; width: number; height: number; pathCount: number } {
  const { width, height } = resolveTargetDims(options);
  const exportParams = options.microstockSafe
    ? { ...item.params, shadowEnabled: false }
    : item.params;
  const result = buildTrueVectorSvg(
    item.previewPixels,
    item.previewWidth,
    item.previewHeight,
    item.manualMask,
    item.maskSettings,
    exportParams,
    {
      targetWidth: width,
      targetHeight: height,
      colors: options.vectorColors || item.params.colorReduction,
      smoothness: options.vectorSmoothness ?? 55,
      paddingPercent: options.paddingPercent,
      title: sanitizeFileName(item.name),
    }
  );
  return result;
}

export async function exportSingleSticker(item: StickerItem, options: ExportOptions): Promise<void> {
  const base = sanitizeFileName(item.name);

  if (options.format === 'svg-vector') {
    const res = renderVectorStickerSvg(item, options);
    const blob = new Blob([res.svgString], { type: 'image/svg+xml;charset=utf-8' });
    triggerDownload(blob, `${base}_vector_${res.width}x${res.height}.svg`);
    return;
  }

  const { canvas, width, height } = await renderExportStickerCanvas(item, options);
  if (options.format === 'png') {
    const blob = await canvasToPngBlob(canvas);
    triggerDownload(blob, `${base}_${width}x${height}.png`);
  } else {
    const dataUrl = canvas.toDataURL('image/png');
    const svgText = buildEmbeddedSvgString(dataUrl, width, height, base);
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    triggerDownload(blob, `${base}_embedded_${width}x${height}.svg`);
  }
}

export async function exportBatchZip(
  items: StickerItem[],
  options: ExportOptions,
  onProgress?: (current: number, total: number, label: string) => void
): Promise<void> {
  const zip = new JSZip();

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const base = sanitizeFileName(item.name);
    onProgress?.(i + 1, items.length, item.name);

    if (options.format === 'svg-vector') {
      const res = renderVectorStickerSvg(item, options);
      zip.file(`${base}_vector_${res.width}x${res.height}.svg`, res.svgString);
    } else {
      const { canvas, width, height } = await renderExportStickerCanvas(item, options);
      if (options.format === 'png') {
        const blob = await canvasToPngBlob(canvas);
        zip.file(`${base}_${width}x${height}.png`, blob);
      } else {
        const dataUrl = canvas.toDataURL('image/png');
        const svgText = buildEmbeddedSvgString(dataUrl, width, height, base);
        zip.file(`${base}_embedded_${width}x${height}.svg`, svgText);
      }
    }
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const suffix =
    options.format === 'svg-vector'
      ? 'vector_svg'
      : options.format === 'png'
        ? 'png'
        : 'embedded_svg';
  triggerDownload(zipBlob, `pressmark_batch_${suffix}.zip`);
}

function sheetBgHex(sheet: SheetSettings): string | null {
  if (sheet.background === 'color' && sheet.bgColor) return sheet.bgColor;
  return null;
}

function drawDeterministicPaperOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const tileSize = 128;
  const tile = document.createElement('canvas');
  tile.width = tileSize;
  tile.height = tileSize;
  const tCtx = tile.getContext('2d');
  if (!tCtx) return;

  const img = tCtx.createImageData(tileSize, tileSize);
  const d = img.data;
  let state = 19740519;
  for (let i = 0; i < d.length; i += 4) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const v = (state >>> 24) & 255;
    // Soft low-frequency-feeling grain speck centered at neutral gray
    const bright = v > 155 ? 255 : 0;
    const alpha = Math.abs(v - 128) > 28 ? Math.min(28, Math.round(Math.abs(v - 128) * 0.22)) : 0;
    d[i] = bright;
    d[i + 1] = bright;
    d[i + 2] = bright === 255 ? 240 : 0;
    d[i + 3] = alpha;
  }
  tCtx.putImageData(img, 0, 0);

  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern) {
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

function drawSheetGridLines(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const step = Math.max(48, Math.round(Math.min(width, height) / 14));
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 239, 224, 0.16)';
  ctx.lineWidth = Math.max(1, Math.round(Math.min(width, height) / 1200));
  ctx.beginPath();
  for (let x = step; x < width; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = step; y < height; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();
  ctx.restore();
}

async function drawBackgroundImage(
  ctx: CanvasRenderingContext2D,
  url: string,
  width: number,
  height: number,
  fit: 'cover' | 'contain'
): Promise<void> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to load background image.'));
    img.src = url;
  });
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const scale = fit === 'cover' ? Math.max(width / iw, height / ih) : Math.min(width / iw, height / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
}

/**
 * Exports all visible stickers, vector shapes, brush strokes, and text layers in unified layerOrder as a high-res Sheet PNG.
 */
export async function exportSheetPng(
  items: StickerItem[],
  shapes: SheetShape[],
  textLayers: TextLayer[],
  layerOrder: string[],
  placements: SheetPlacement[],
  sheet: SheetSettings,
  onProgress?: (cur: number, total: number) => void,
  microstockSafe = false
): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = sheet.width;
  canvas.height = sheet.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  ctx.clearRect(0, 0, sheet.width, sheet.height);
  if (sheet.background === 'image' && sheet.bgImageUrl) {
    await drawBackgroundImage(ctx, sheet.bgImageUrl, sheet.width, sheet.height, sheet.bgImageFit);
    drawSheetOverlaysOnCanvas(ctx, sheet);
    if (sheet.paperTexture) {
      drawDeterministicPaperOverlay(ctx, sheet.width, sheet.height);
    }
  } else if (sheet.background === 'split') {
    ctx.fillStyle = sheet.bgColor;
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    const layers = getSplitLayerShapes(sheet);
    for (const layer of layers) {
      ctx.fillStyle = layer.fill;
      ctx.beginPath();
      layer.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
      ctx.fill();
    }
    drawSheetOverlaysOnCanvas(ctx, sheet);
    if (sheet.paperTexture) {
      drawDeterministicPaperOverlay(ctx, sheet.width, sheet.height);
    }
  } else {
    const bg = sheetBgHex(sheet);
    if (bg) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, sheet.width, sheet.height);
      drawSheetOverlaysOnCanvas(ctx, sheet);
      if (sheet.paperTexture) {
        drawDeterministicPaperOverlay(ctx, sheet.width, sheet.height);
      }
    }
  }

  if (sheet.showGrid) {
    drawSheetGridLines(ctx, sheet.width, sheet.height);
  }

  const visibleItems = items.filter((it) => it.visible !== false);
  const cols = Math.max(
    1,
    Math.ceil(Math.sqrt((Math.max(1, visibleItems.length) * sheet.width) / sheet.height))
  );
  const cellBase = Math.min(sheet.width, sheet.height) / Math.max(1.6, cols * 0.92);

  // Unified bottom -> top layer stack
  const orderedIds =
    layerOrder.length > 0
      ? layerOrder
      : [
          ...shapes.map((s) => s.id),
          ...items.map((i) => i.id),
          ...textLayers.map((t) => t.id),
        ];

  const itemMap = new Map(items.map((i) => [i.id, i]));
  const shapeMap = new Map(shapes.map((s) => [s.id, s]));
  const textMap = new Map(textLayers.map((t) => [t.id, t]));

  let renderedCount = 0;
  for (let i = 0; i < orderedIds.length; i++) {
    const id = orderedIds[i];
    const shape = shapeMap.get(id);
    if (shape && shape.visible) {
      drawShapeOnCanvas(ctx, shape, sheet.width, sheet.height);
      continue;
    }

    const textLayer = textMap.get(id);
    if (textLayer && textLayer.visible) {
      drawTextLayerOnCanvas(ctx, textLayer, sheet.width, sheet.height);
      continue;
    }

    const item = itemMap.get(id);
    if (!item || item.visible === false) continue;
    const p = placements.find((pl) => pl.itemId === item.id);
    if (!p) continue;
    renderedCount++;
    onProgress?.(renderedCount, Math.max(1, visibleItems.length));

    const stickerSize = Math.max(96, Math.round(cellBase * p.scale * (sheet.scale / 100)));
    const { canvas: stickerCanvas } = await renderExportStickerCanvas(item, {
      format: 'png',
      sizePreset: 'custom',
      customWidth: stickerSize,
      customHeight: stickerSize,
      keepAspectRatio: true,
      paddingPercent: 2,
      vectorColors: item.params.colorReduction,
      vectorSmoothness: 55,
      microstockSafe,
    });

    const cx = p.x * sheet.width;
    const cy = p.y * sheet.height;
    const rad = ((p.rotation || 0) * Math.PI) / 180;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rad);
    ctx.drawImage(stickerCanvas, -stickerSize / 2, -stickerSize / 2, stickerSize, stickerSize);
    ctx.restore();
  }

  const blob = await canvasToPngBlob(canvas);
  triggerDownload(blob, `pressmark_sheet_${sheet.width}x${sheet.height}.png`);
}

/**
 * Exports all visible stickers, vector shapes, brush strokes, and live text layers in unified layerOrder as a TRUE Editable Vector SVG.
 */
export async function exportSheetVectorSvg(
  items: StickerItem[],
  shapes: SheetShape[],
  textLayers: TextLayer[],
  layerOrder: string[],
  placements: SheetPlacement[],
  sheet: SheetSettings,
  vectorColors = 10,
  onProgress?: (cur: number, total: number) => void,
  microstockSafe = false
): Promise<void> {
  const visibleItems = items.filter((it) => it.visible !== false);
  const cols = Math.max(
    1,
    Math.ceil(Math.sqrt((Math.max(1, visibleItems.length) * sheet.width) / sheet.height))
  );
  const cellBase = Math.min(sheet.width, sheet.height) / Math.max(1.6, cols * 0.92);

  const groups: string[] = [];

  if (sheet.background === 'image' && sheet.bgImageUrl) {
    const par = sheet.bgImageFit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet';
    groups.push(
      `  <image id="background-image" width="${sheet.width}" height="${sheet.height}" href="${sheet.bgImageUrl}" preserveAspectRatio="${par}" />`
    );
    groups.push(...buildSheetBackgroundSvgElements({ ...sheet, background: 'transparent' }));
  } else if (sheet.background !== 'transparent') {
    groups.push(...buildSheetBackgroundSvgElements(sheet));
    if (sheet.paperTexture) {
      groups.push(
        `  <defs><pattern id="pm-paper-dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="4" cy="5" r="0.9" fill="#FFFFFF" fill-opacity="0.08" /><circle cx="16" cy="14" r="1.1" fill="#000000" fill-opacity="0.09" /><circle cx="11" cy="21" r="0.7" fill="#FFFFFF" fill-opacity="0.06" /></pattern></defs>`,
        `  <rect id="background-texture" width="${sheet.width}" height="${sheet.height}" fill="url(#pm-paper-dots)" />`
      );
    }
  }

  if (sheet.showGrid) {
    const step = Math.max(48, Math.round(Math.min(sheet.width, sheet.height) / 14));
    const lines: string[] = [];
    for (let x = step; x < sheet.width; x += step) {
      lines.push(`M${x} 0V${sheet.height}`);
    }
    for (let y = step; y < sheet.height; y += step) {
      lines.push(`M0 ${y}H${sheet.width}`);
    }
    if (lines.length > 0) {
      const sw = Math.max(1, Math.round(Math.min(sheet.width, sheet.height) / 1200));
      groups.push(
        `  <path id="background-grid" d="${lines.join(' ')}" fill="none" stroke="#F5EFE0" stroke-opacity="0.16" stroke-width="${sw}" />`
      );
    }
  }

  const orderedIds =
    layerOrder.length > 0
      ? layerOrder
      : [
          ...shapes.map((s) => s.id),
          ...items.map((i) => i.id),
          ...textLayers.map((t) => t.id),
        ];

  const itemMap = new Map(items.map((i) => [i.id, i]));
  const shapeMap = new Map(shapes.map((s) => [s.id, s]));
  const textMap = new Map(textLayers.map((t) => [t.id, t]));

  let stickerIdx = 0;
  let shapeIdx = 0;
  let textIdx = 0;
  for (let i = 0; i < orderedIds.length; i++) {
    const id = orderedIds[i];
    const shape = shapeMap.get(id);
    if (shape && shape.visible) {
      const el = shapeToSvgElement(shape, sheet.width, sheet.height, shapeIdx++);
      if (el) groups.push(el);
      continue;
    }

    const textLayer = textMap.get(id);
    if (textLayer && textLayer.visible) {
      const el = textLayerToSvgElement(textLayer, sheet.width, sheet.height, textIdx++);
      if (el) groups.push(el);
      continue;
    }

    const item = itemMap.get(id);
    if (!item || item.visible === false) continue;
    const p = placements.find((pl) => pl.itemId === item.id);
    if (!p) continue;
    stickerIdx++;
    onProgress?.(stickerIdx, Math.max(1, visibleItems.length));

    const exportParams = microstockSafe
      ? { ...item.params, shadowEnabled: false }
      : item.params;

    const stickerSize = Math.max(120, Math.round(cellBase * p.scale * (sheet.scale / 100)));
    const traced = buildTrueVectorSvg(
      item.previewPixels,
      item.previewWidth,
      item.previewHeight,
      item.manualMask,
      item.maskSettings,
      exportParams,
      {
        targetWidth: stickerSize,
        targetHeight: stickerSize,
        colors: vectorColors,
        smoothness: 55,
        paddingPercent: 2,
        title: sanitizeFileName(item.name),
      }
    );

    const cx = (p.x * sheet.width).toFixed(1);
    const cy = (p.y * sheet.height).toFixed(1);
    const half = (stickerSize / 2).toFixed(1);
    const rot = (p.rotation || 0).toFixed(1);
    const safeId = sanitizeFileName(item.name);
    const uniqueInner = traced.innerSvg.replace(/pm-shadow/g, `pm-shadow-${stickerIdx}`);
    const shadowDef =
      !microstockSafe && item.params.shadowEnabled && item.params.shadowOpacity > 2
        ? `<defs><filter id="pm-shadow-${stickerIdx}" x="-25%" y="-25%" width="150%" height="150%"><feDropShadow dx="${item.params.shadowOffsetX}" dy="${item.params.shadowOffsetY}" stdDeviation="${Math.max(1, (item.params.shadowBlur / 100) * 14).toFixed(1)}" flood-color="${item.params.shadowColor}" flood-opacity="${(item.params.shadowOpacity / 100).toFixed(2)}" /></filter></defs>`
        : '';

    const transform =
      Math.abs(p.rotation || 0) > 0.05
        ? `translate(${cx}, ${cy}) rotate(${rot}) translate(-${half}, -${half})`
        : `translate(${(p.x * sheet.width - stickerSize / 2).toFixed(1)}, ${(p.y * sheet.height - stickerSize / 2).toFixed(1)})`;

    groups.push(
      `  <g id="sticker_${stickerIdx}_${safeId}" transform="${transform}">\n${shadowDef}\n${uniqueInner}\n  </g>`
    );
  }

  const svg = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${sheet.width}" height="${sheet.height}" viewBox="0 0 ${sheet.width} ${sheet.height}">`,
    `  <title>Pressmark Sticker Sheet</title>`,
    ...groups,
    `</svg>`,
  ].join('\n');

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `pressmark_sheet_vector_${sheet.width}x${sheet.height}.svg`);
}
