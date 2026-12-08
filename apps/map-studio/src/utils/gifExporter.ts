import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { ARTBOARD_DIMENSIONS } from '../constants/themes';
import { cameraAtTime, hasCameraMotion } from './animationEngine';
import { renderCompositeArtboard, type VideoExportContext } from './videoExporter';
import { triggerDownload } from './exportMap';

const GIF_MAX_EDGE = 800;
const GIF_MAX_FPS = 15;
const GIF_MAX_FRAMES = 240;

const nextRender = (map: VideoExportContext['map']) =>
  new Promise<void>((resolve) => {
    const tid = window.setTimeout(resolve, 250);
    map.once('render', () => {
      window.clearTimeout(tid);
      resolve();
    });
    map.triggerRepaint();
  });

/** Frame-by-frame GIF export (not real time), opaque, max 800 px and 15 fps to keep the file size sane. */
export async function exportMapAnimationGif(
  ctx: VideoExportContext,
  fileSlug: string,
  onProgress?: (pct: number, label: string) => void,
  signal?: AbortSignal
): Promise<boolean> {
  const dims = ARTBOARD_DIMENSIONS[ctx.ratio];
  const scale = Math.min(1, GIF_MAX_EDGE / Math.max(dims.exportW, dims.exportH));
  const outW = Math.round(dims.exportW * scale);
  const outH = Math.round(dims.exportH * scale);
  const duration = Math.max(1, ctx.animation.duration || 10);
  const fps = Math.min(GIF_MAX_FPS, ctx.animation.fps || GIF_MAX_FPS);
  const totalFrames = Math.min(GIF_MAX_FRAMES, Math.max(2, Math.ceil(duration * fps)));
  const delay = Math.round((duration / totalFrames) * 1000);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const c2d = canvas.getContext('2d', { willReadFrequently: true });
  if (!c2d) throw new Error('Canvas 2D context unavailable');

  const gif = GIFEncoder();
  const moves = hasCameraMotion(ctx.animation);

  for (let frame = 0; frame < totalFrames; frame++) {
    if (signal?.aborted) return false;
    const t = (frame / totalFrames) * duration;
    const cam = cameraAtTime(ctx.animation, t, ctx.viewport);
    if (moves) {
      ctx.map.jumpTo({ center: [cam.centerLon, cam.centerLat], zoom: cam.zoom, pitch: cam.pitch, bearing: cam.bearing });
    }
    await nextRender(ctx.map);
    renderCompositeArtboard(c2d, ctx, outW, outH, t, cam);
    const { data } = c2d.getImageData(0, 0, outW, outH);
    const palette = quantize(data, 256, { format: 'rgb565' });
    gif.writeFrame(applyPalette(data, palette, 'rgb565'), outW, outH, { palette, delay, repeat: 0 });
    onProgress?.(Math.round(((frame + 1) / totalFrames) * 100), `Encoding GIF ${frame + 1} / ${totalFrames}`);
    if (frame % 4 === 3) await new Promise((r) => window.setTimeout(r, 0));
  }

  gif.finish();
  const blob = new Blob([gif.bytes() as BlobPart], { type: 'image/gif' });
  triggerDownload(blob, `${fileSlug}-animation.gif`);
  return true;
}
