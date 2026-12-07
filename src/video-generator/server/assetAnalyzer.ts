import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import type { AnalyzedAsset, AssetSummary, VectorShape } from '../src/types/studio.ts';
import { vectorizePngBufferToShapes } from './vectorizer.ts';

const execFileAsync = promisify(execFile);

function parseAttrMap(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_.:]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(attrText)) !== null) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? '';
  }
  // Parse inline style="..." declarations with lower precedence or merge
  if (attrs.style) {
    for (const part of attrs.style.split(';')) {
      const idx = part.indexOf(':');
      if (idx === -1) continue;
      const k = part.slice(0, idx).trim().toLowerCase();
      const v = part.slice(idx + 1).trim();
      if (k && v && !attrs[k]) {
        attrs[k] = v;
      }
    }
  }
  return attrs;
}

function approxPathBBoxAndLength(d: string): {
  length: number;
  bbox: { x: number; y: number; width: number; height: number };
} {
  const nums = d.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi)?.map(Number) ?? [];
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  let prevX = 0,
    prevY = 0;
  let length = 0;

  for (let i = 0; i + 1 < nums.length; i += 2) {
    const x = nums[i];
    const y = nums[i + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (i > 0) {
      length += Math.hypot(x - prevX, y - prevY);
    }
    prevX = x;
    prevY = y;
  }

  if (!Number.isFinite(minX)) {
    return { length: 120, bbox: { x: 0, y: 0, width: 100, height: 100 } };
  }
  return {
    length: Math.max(10, Math.round(length)),
    bbox: {
      x: minX,
      y: minY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    },
  };
}

function normalizeColor(val: string | undefined, fallback: string): string {
  if (!val) return fallback;
  const v = val.trim();
  if (v === 'none' || v === 'transparent') return 'none';
  if (v.startsWith('url(')) return fallback;
  return v;
}

export function analyzeSvgString(svgRaw: string, fileName = 'artwork.svg'): AnalyzedAsset {
  const svg = svgRaw.trim();
  const rootMatch = svg.match(/<svg\b([^>]*)>/i);
  const rootAttrs = parseAttrMap(rootMatch?.[1] || '');

  let vbX = 0,
    vbY = 0,
    vbW = 512,
    vbH = 512;
  if (rootAttrs.viewbox) {
    const parts = rootAttrs.viewbox.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite) && parts[2] > 0 && parts[3] > 0) {
      [vbX, vbY, vbW, vbH] = parts;
    }
  } else {
    const w = parseFloat(rootAttrs.width || '');
    const h = parseFloat(rootAttrs.height || '');
    if (Number.isFinite(w) && w > 0) vbW = w;
    if (Number.isFinite(h) && h > 0) vbH = h;
  }

  const gradients: string[] = [];
  const gradRe = /<(linearGradient|radialGradient)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  let gm: RegExpExecArray | null;
  while ((gm = gradRe.exec(svg)) !== null) {
    const gAttrs = parseAttrMap(gm[2]);
    const stopColors = Array.from(gm[3].matchAll(/stop-color\s*[:=]\s*["']?([^"';\s>]+)/gi)).map(
      (s) => s[1]
    );
    gradients.push(`${gm[1]}#${gAttrs.id || 'grad'}(${stopColors.slice(0, 3).join('->')})`);
  }

  const shapes: VectorShape[] = [];
  const colorsSet = new Set<string>();
  const defaultFill = normalizeColor(rootAttrs.fill, '#4F6BFF');
  const defaultStroke = normalizeColor(rootAttrs.stroke, 'none');

  const elemRe = /<(path|circle|rect|ellipse|polygon|polyline|line)\b([^>]*)\/?>(?:<\/\1>)?/gi;
  let em: RegExpExecArray | null;
  while ((em = elemRe.exec(svg)) !== null && shapes.length < 350) {
    const tag = em[1].toLowerCase() as VectorShape['tag'];
    const attrs = parseAttrMap(em[2]);
    const fill = normalizeColor(attrs.fill, defaultFill);
    const stroke = normalizeColor(attrs.stroke, defaultStroke);
    const strokeWidth = Math.max(0.5, parseFloat(attrs['stroke-width'] || '2') || 2);
    const opacity = Math.max(0, Math.min(1, parseFloat(attrs.opacity || '1') || 1));

    if (fill !== 'none') colorsSet.add(fill);
    if (stroke !== 'none') colorsSet.add(stroke);

    let d = '';
    let approxLength = 100;
    let bbox = { x: 0, y: 0, width: 100, height: 100 };

    if (tag === 'path' && attrs.d) {
      d = attrs.d.trim();
      const stats = approxPathBBoxAndLength(d);
      approxLength = stats.length;
      bbox = stats.bbox;
    } else if (tag === 'circle') {
      const cx = parseFloat(attrs.cx || '0') || 0;
      const cy = parseFloat(attrs.cy || '0') || 0;
      const r = Math.max(1, parseFloat(attrs.r || '20') || 20);
      d = `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;
      approxLength = Math.round(2 * Math.PI * r);
      bbox = { x: cx - r, y: cy - r, width: r * 2, height: r * 2 };
    } else if (tag === 'ellipse') {
      const cx = parseFloat(attrs.cx || '0') || 0;
      const cy = parseFloat(attrs.cy || '0') || 0;
      const rx = Math.max(1, parseFloat(attrs.rx || '20') || 20);
      const ry = Math.max(1, parseFloat(attrs.ry || '15') || 15);
      d = `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
      approxLength = Math.round(Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry))));
      bbox = { x: cx - rx, y: cy - ry, width: rx * 2, height: ry * 2 };
    } else if (tag === 'rect') {
      const x = parseFloat(attrs.x || '0') || 0;
      const y = parseFloat(attrs.y || '0') || 0;
      const w = Math.max(1, parseFloat(attrs.width || '40') || 40);
      const h = Math.max(1, parseFloat(attrs.height || '40') || 40);
      d = `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
      approxLength = Math.round(2 * (w + h));
      bbox = { x, y, width: w, height: h };
    } else if ((tag === 'polygon' || tag === 'polyline') && attrs.points) {
      const nums = attrs.points.trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i + 1 < nums.length; i += 2) {
        pts.push({ x: nums[i], y: nums[i + 1] });
      }
      if (pts.length >= 2) {
        d =
          pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') +
          (tag === 'polygon' ? ' Z' : '');
        const stats = approxPathBBoxAndLength(d);
        approxLength = stats.length;
        bbox = stats.bbox;
      }
    } else if (tag === 'line') {
      const x1 = parseFloat(attrs.x1 || '0') || 0;
      const y1 = parseFloat(attrs.y1 || '0') || 0;
      const x2 = parseFloat(attrs.x2 || '100') || 100;
      const y2 = parseFloat(attrs.y2 || '100') || 100;
      d = `M ${x1} ${y1} L ${x2} ${y2}`;
      approxLength = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1)));
      bbox = {
        x: Math.min(x1, x2),
        y: Math.min(y1, y2),
        width: Math.max(1, Math.abs(x2 - x1)),
        height: Math.max(1, Math.abs(y2 - y1)),
      };
    }

    if (!d) continue;

    shapes.push({
      id: attrs.id || `shape_${shapes.length + 1}`,
      tag,
      d,
      fill,
      stroke: stroke === 'none' && fill !== 'none' ? fill : stroke,
      strokeWidth,
      opacity,
      approxLength,
      cx: Number((bbox.x + bbox.width / 2).toFixed(2)),
      cy: Number((bbox.y + bbox.height / 2).toFixed(2)),
      bbox,
    });
  }

  // Extract <text> elements separately as clean metadata/shapes
  let hasText = false;
  const textRe = /<text\b([^>]*)>([\s\S]*?)<\/text>/gi;
  let tm: RegExpExecArray | null;
  while ((tm = textRe.exec(svg)) !== null) {
    hasText = true;
    const attrs = parseAttrMap(tm[1]);
    const cleanText = tm[2].replace(/<[^>]+>/g, '').trim();
    if (!cleanText) continue;
    const x = parseFloat(attrs.x || String(vbW / 2)) || vbW / 2;
    const y = parseFloat(attrs.y || String(vbH / 2)) || vbH / 2;
    const fontSize = parseFloat(attrs['font-size'] || '36') || 36;
    const fill = normalizeColor(attrs.fill, '#FFFFFF');
    if (fill !== 'none') colorsSet.add(fill);
    shapes.push({
      id: attrs.id || `text_${shapes.length + 1}`,
      tag: 'text',
      d: '',
      fill,
      stroke: normalizeColor(attrs.stroke, fill),
      strokeWidth: 1.5,
      opacity: 1,
      approxLength: cleanText.length * fontSize,
      cx: x,
      cy: y,
      bbox: {
        x: x - (cleanText.length * fontSize * 0.3),
        y: y - fontSize,
        width: cleanText.length * fontSize * 0.6,
        height: fontSize * 1.2,
      },
      textContent: cleanText,
      fontSize,
    });
  }

  const totalPathLength = shapes.reduce((s, sh) => s + sh.approxLength, 0);
  const pathCount = shapes.filter((s) => s.tag === 'path').length;
  const complexity: AssetSummary['complexity'] =
    shapes.length <= 10 ? 'simple' : shapes.length <= 45 ? 'medium' : 'detailed';

  const summary: AssetSummary = {
    sourceType: 'svg',
    fileName,
    shapeCount: shapes.length,
    pathCount,
    colors: Array.from(colorsSet).slice(0, 10),
    gradients,
    hasText,
    viewBox: { x: vbX, y: vbY, width: vbW, height: vbH },
    totalPathLength,
    complexity,
  };

  const normalizedPaths = shapes
    .filter((s) => s.d)
    .map(
      (s) =>
        `  <path id="${s.id}" d="${s.d}" fill="${s.fill}" stroke="${s.stroke}" stroke-width="${s.strokeWidth}" />`
    )
    .join('\n');

  const normalizedSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" width="${vbW}" height="${vbH}">\n${normalizedPaths}\n</svg>`;

  return {
    summary,
    shapes,
    normalizedSvg,
  };
}

async function rasterizePdfOrAiToPng(buffer: Buffer): Promise<Buffer> {
  const tmpId = crypto.randomBytes(8).toString('hex');
  const tmpIn = path.join(os.tmpdir(), `kf_in_${tmpId}.pdf`);
  const tmpOut = path.join(os.tmpdir(), `kf_out_${tmpId}.png`);
  try {
    fs.writeFileSync(tmpIn, buffer);
    await execFileAsync(
      '/usr/bin/gs',
      [
        '-dSAFER',
        '-dBATCH',
        '-dNOPAUSE',
        '-sDEVICE=pngalpha',
        '-r144',
        '-dFirstPage=1',
        '-dLastPage=1',
        `-sOutputFile=${tmpOut}`,
        tmpIn,
      ],
      { timeout: 15000 }
    );
    if (!fs.existsSync(tmpOut)) {
      throw new Error('Ghostscript did not produce an output PNG from this PDF/AI file.');
    }
    return fs.readFileSync(tmpOut);
  } finally {
    try {
      if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn);
    } catch {
      // ignore cleanup error
    }
    try {
      if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
    } catch {
      // ignore cleanup error
    }
  }
}

export async function analyzeUploadedAsset(params: {
  fileName: string;
  mimeType: string;
  base64Data: string;
}): Promise<AnalyzedAsset> {
  const cleanB64 = params.base64Data.includes(',')
    ? params.base64Data.split(',')[1] || ''
    : params.base64Data;
  const rawBuffer = Buffer.from(cleanB64, 'base64');
  if (rawBuffer.length === 0 || rawBuffer.length > 15 * 1024 * 1024) {
    throw new Error('Uploaded file must be between 1 byte and 15 MB.');
  }

  const ext = path.extname(params.fileName).toLowerCase();
  const mime = params.mimeType.toLowerCase();

  // 1. Direct SVG
  if (ext === '.svg' || mime.includes('svg')) {
    const svgText = rawBuffer.toString('utf8');
    if (!/<svg[\s>]/i.test(svgText)) {
      throw new Error('Invalid SVG file: missing <svg> root tag.');
    }
    return analyzeSvgString(svgText, params.fileName);
  }

  // 2. PDF / AI -> Ghostscript PNG -> Vectorize
  if (ext === '.pdf' || ext === '.ai' || mime.includes('pdf') || mime.includes('postscript')) {
    const pngBuffer = await rasterizePdfOrAiToPng(rawBuffer);
    const vec = vectorizePngBufferToShapes(pngBuffer);
    const summary: AssetSummary = {
      sourceType: ext === '.ai' ? 'ai' : 'pdf',
      fileName: params.fileName,
      shapeCount: vec.shapes.length,
      pathCount: vec.shapes.length,
      colors: vec.colors,
      gradients: [],
      hasText: false,
      viewBox: { x: 0, y: 0, width: vec.width, height: vec.height },
      totalPathLength: vec.shapes.reduce((s, sh) => s + sh.approxLength, 0),
      complexity: vec.shapes.length <= 10 ? 'simple' : vec.shapes.length <= 45 ? 'medium' : 'detailed',
    };
    return {
      summary,
      shapes: vec.shapes,
      normalizedSvg: vec.normalizedSvg,
      referencePngDataUri: `data:image/png;base64,${pngBuffer.toString('base64')}`,
    };
  }

  // 3. PNG (and client-converted JPG/WebP -> PNG)
  const isPng =
    rawBuffer.length > 8 &&
    rawBuffer[0] === 0x89 &&
    rawBuffer[1] === 0x50 &&
    rawBuffer[2] === 0x4e &&
    rawBuffer[3] === 0x47;
  if (!isPng) {
    throw new Error('Raster image must be normalized to PNG before vectorization.');
  }

  const vec = vectorizePngBufferToShapes(rawBuffer);
  const summary: AssetSummary = {
    sourceType: ext === '.jpg' || ext === '.jpeg' ? 'jpg' : 'png',
    fileName: params.fileName,
    shapeCount: vec.shapes.length,
    pathCount: vec.shapes.length,
    colors: vec.colors,
    gradients: [],
    hasText: false,
    viewBox: { x: 0, y: 0, width: vec.width, height: vec.height },
    totalPathLength: vec.shapes.reduce((s, sh) => s + sh.approxLength, 0),
    complexity: vec.shapes.length <= 10 ? 'simple' : vec.shapes.length <= 45 ? 'medium' : 'detailed',
  };

  return {
    summary,
    shapes: vec.shapes,
    normalizedSvg: vec.normalizedSvg,
    referencePngDataUri: `data:image/png;base64,${rawBuffer.toString('base64')}`,
  };
}
