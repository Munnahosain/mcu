import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import type { AnalyzedAsset, AssetSummary, VectorShape } from '../src/types/studio.ts';
import { vectorizePngBufferToShapes } from './vectorizer.ts';
import { parseSvgShapes } from './svgParser.ts';

const execFileAsync = promisify(execFile);

export function analyzeSvgString(svgRaw: string, fileName = 'artwork.svg'): AnalyzedAsset {
  const parsed = parseSvgShapes(svgRaw.trim());
  const { shapes, viewBox } = parsed;
  if (shapes.length === 0) {
    throw new Error('This SVG has no drawable shapes (paths, rects, circles or text). Convert text and images to outlines first.');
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
    colors: parsed.colors,
    gradients: parsed.gradients,
    hasText: parsed.hasText,
    viewBox,
    totalPathLength,
    complexity,
  };

  const attr = (v: string) => v.replace(/"/g, '&quot;');
  const normalizedPaths = shapes
    .filter((s) => s.d)
    .map(
      (s) =>
        `  <path id="${attr(s.id)}" d="${attr(s.d)}" fill="${attr(s.fill)}" stroke="${attr(s.stroke)}" stroke-width="${s.strokeWidth}"` +
        `${s.opacity < 1 ? ` opacity="${s.opacity}"` : ''}${s.fillRule ? ` fill-rule="${s.fillRule}"` : ''}${s.transform ? ` transform="${s.transform}"` : ''} />`
    )
    .join('\n');

  const normalizedSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}" width="${viewBox.width}" height="${viewBox.height}">\n${normalizedPaths}\n</svg>`;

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
