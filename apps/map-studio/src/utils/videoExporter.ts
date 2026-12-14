import type { Map as MapLibreMap } from 'maplibre-gl';
import { ARTBOARD_DIMENSIONS } from '../constants/themes';
import type {
  AnimationProjectState,
  ArtboardRatio,
  LayerColors,
  LayerStyleMap,
  MapAnnotation,
  MapDesignConfig,
  MapDetailsConfig,
  MapViewport,
  WorldCountryFeature,
  DataLayerConfig,
} from '../types/map';
import { drawDataLayer } from './dataLayer';
import { cameraAtTime, drawAnimationOverlay, hasCameraMotion } from './animationEngine';
import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  WebMOutputFormat,
  getFirstEncodableVideoCodec,
} from 'mediabunny';
import { triggerDownload } from './exportMap';
import {
  draw3DPinCanvas,
  drawArrowCanvas,
  drawFlatGroundShapeCanvas,
  getGeoShapePoints,
  toCanvasBlendMode,
} from './annotationGeometry';
import type { Pt } from './svgGeometryOptimizer';

export interface VideoExportContext {
  map: MapLibreMap;
  ratio: ArtboardRatio;
  viewport: MapViewport;
  colors: LayerColors;
  layerStyles: LayerStyleMap;
  design: MapDesignConfig;
  details: MapDetailsConfig;
  annotations: MapAnnotation[];
  animation: AnimationProjectState;
  worldCountries: WorldCountryFeature[];
  dataRegions?: WorldCountryFeature[];
  dataLayer?: DataLayerConfig;
  textureImage: HTMLImageElement | null;
}

function drawSmoothCanvasPath(ctx: CanvasRenderingContext2D, pts: Pt[], closed = false) {
  if (pts.length < 2) return;
  ctx.moveTo(pts[0][0], pts[0][1]);
  if (pts.length === 2) {
    ctx.lineTo(pts[1][0], pts[1][1]);
    return;
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i === 0 ? (closed ? pts.length - 1 : 0) : i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2 < pts.length ? i + 2 : closed ? (i + 2) % pts.length : pts.length - 1];
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6,
      p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6,
      p2[1] - (p3[1] - p1[1]) / 6,
      p2[0],
      p2[1]
    );
  }
  if (closed) ctx.closePath();
}

export function renderCompositeArtboard(
  c2d: CanvasRenderingContext2D,
  ctx: VideoExportContext,
  outW: number,
  outH: number,
  timeSec: number,
  camState: MapViewport,
  opts?: { transparent?: boolean }
): void {
  const transparent = !!opts?.transparent;
  const dims = ARTBOARD_DIMENSIONS[ctx.ratio];
  const scaleFactor = outW / dims.width;

  const isPosterFooter = ctx.details.frameStyle === 'poster-footer';
  const isFullBleed = ctx.details.frameStyle === 'full-bleed';
  const framePad = isFullBleed ? 0 : Math.round(Math.min(outW, outH) * 0.032);
  const footerH = isPosterFooter ? Math.round(outH * 0.13) : 0;

  const mapX = framePad;
  const mapY = framePad;
  const mapW = outW - framePad * 2;
  const mapH = outH - framePad * 2 - footerH;

  if (transparent) {
    c2d.clearRect(0, 0, outW, outH);
  } else {
    c2d.fillStyle = ctx.colors.frameBg;
    c2d.fillRect(0, 0, outW, outH);
  }

  c2d.save();
  c2d.beginPath();
  if (ctx.design.borderRadius > 0 && !isFullBleed) {
    c2d.roundRect(mapX, mapY, mapW, mapH, ctx.design.borderRadius * scaleFactor);
  } else {
    c2d.rect(mapX, mapY, mapW, mapH);
  }
  c2d.clip();

  const mapCanvas = ctx.map.getCanvas();
  if (!transparent) c2d.drawImage(mapCanvas, mapX, mapY, mapW, mapH);

  // Layout size (unaffected by the artboard's CSS display scale) matches map.project().
  const sx = mapW / (mapCanvas.clientWidth || dims.width);
  const sy = mapH / (mapCanvas.clientHeight || dims.height);

  // Static Vector Annotations
  if (ctx.layerStyles.annotations.visible) {
    c2d.save();
    for (const ann of ctx.annotations) {
      c2d.save();
      c2d.globalAlpha = ctx.layerStyles.annotations.opacity;
      c2d.globalCompositeOperation = toCanvasBlendMode(ann.blendMode);

      if (ann.kind === 'path') {
        const pts = ann.points.map((p) => {
          const pr = ctx.map.project(p);
          return [pr.x * sx + mapX, pr.y * sy + mapY] as Pt;
        });
        if (pts.length >= 2) {
          const sw = ann.strokeWidth * ctx.design.strokeScale * scaleFactor;
          if (ann.closed && pts.length >= 3) {
            drawFlatGroundShapeCanvas(
              c2d,
              () => {
                c2d.beginPath();
                if (ann.smoothCurve && pts.length > 2) drawSmoothCanvasPath(c2d, pts, true);
                else {
                  c2d.moveTo(pts[0][0], pts[0][1]);
                  for (let i = 1; i < pts.length; i++) c2d.lineTo(pts[i][0], pts[i][1]);
                  c2d.closePath();
                }
              },
              {
                fillColor: ann.fillColor ?? ann.color,
                fillOpacity: ann.fillOpacity ?? 0.2,
                strokeColor: ann.color,
                strokeOpacity: ann.strokeOpacity ?? 1,
                strokeWidth: sw,
                lineStyle: ann.lineStyle,
                strokeCap: ann.strokeCap ?? 'round',
                strokeJoin: ann.strokeJoin ?? 'round',
                layerOpacity: ctx.layerStyles.annotations.opacity,
              }
            );
          } else {
            c2d.beginPath();
            let startFrom: Pt = pts[1];
            let endFrom: Pt = pts[pts.length - 2];
            if (pts.length === 2 && ann.controlPoint) {
              const cpPr = ctx.map.project(ann.controlPoint);
              const cp: Pt = [cpPr.x * sx + mapX, cpPr.y * sy + mapY];
              c2d.moveTo(pts[0][0], pts[0][1]);
              c2d.quadraticCurveTo(cp[0], cp[1], pts[1][0], pts[1][1]);
              startFrom = cp;
              endFrom = cp;
            } else if (ann.smoothCurve && pts.length > 2) {
              drawSmoothCanvasPath(c2d, pts, ann.closed);
            } else {
              c2d.moveTo(pts[0][0], pts[0][1]);
              for (let i = 1; i < pts.length; i++) c2d.lineTo(pts[i][0], pts[i][1]);
              if (ann.closed) c2d.closePath();
            }
            c2d.globalAlpha = (ann.strokeOpacity ?? 1) * ctx.layerStyles.annotations.opacity;
            c2d.strokeStyle = ann.color;
            c2d.lineWidth = sw;
            c2d.lineCap = ann.strokeCap ?? 'round';
            c2d.lineJoin = ann.strokeJoin ?? 'round';
            if (ann.lineStyle === 'dashed') c2d.setLineDash([sw * 4, sw * 2.5]);
            else if (ann.lineStyle === 'dotted') c2d.setLineDash([sw * 1.1, sw * 2.2]);
            c2d.stroke();

            if (ann.startArrow && ann.startArrow !== 'none') {
              drawArrowCanvas(c2d, pts[0], startFrom, ann.startArrow, ann.color, sw);
            }
            if (ann.endArrow && ann.endArrow !== 'none') {
              drawArrowCanvas(c2d, pts[pts.length - 1], endFrom, ann.endArrow, ann.color, sw);
            }
          }
        }
      } else if (
        ann.kind === 'rect' ||
        ann.kind === 'ellipse' ||
        ann.kind === 'polygon' ||
        ann.kind === 'star'
      ) {
        const pts = getGeoShapePoints(ann.kind, ann.lon1, ann.lat1, ann.lon2, ann.lat2).map((p) => {
          const pr = ctx.map.project(p);
          return [pr.x * sx + mapX, pr.y * sy + mapY] as Pt;
        });
        const sw = ann.strokeWidth * ctx.design.strokeScale * scaleFactor;
        drawFlatGroundShapeCanvas(
          c2d,
          () => {
            c2d.beginPath();
            c2d.moveTo(pts[0][0], pts[0][1]);
            for (let i = 1; i < pts.length; i++) c2d.lineTo(pts[i][0], pts[i][1]);
            c2d.closePath();
          },
          {
            fillColor: ann.fillColor,
            fillOpacity: ann.fillOpacity,
            strokeColor: ann.color,
            strokeOpacity: ann.strokeOpacity ?? 1,
            strokeWidth: sw,
            lineStyle: ann.lineStyle,
            strokeCap: ann.strokeCap ?? 'round',
            strokeJoin: ann.strokeJoin ?? 'round',
            layerOpacity: ctx.layerStyles.annotations.opacity,
          }
        );
      } else if (ann.kind === 'pin') {
        const pt = ctx.map.project([ann.lon, ann.lat]);
        draw3DPinCanvas(c2d, {
          x: pt.x * sx + mapX,
          y: pt.y * sy + mapY,
          size: ann.size * scaleFactor,
          color: ann.color,
          strokeColor: ann.strokeColor,
          strokeWidth: ann.strokeWidth * scaleFactor,
          label: ann.label,
          labelColor: ctx.colors.labels,
          scaleFactor,
          pitchDeg: ctx.map.getPitch(),
        });
      } else if (ann.kind === 'text') {
        const pt = ctx.map.project([ann.lon, ann.lat]);
        c2d.font = `700 ${Math.round(ann.fontSize * scaleFactor)}px "Space Grotesk", sans-serif`;
        c2d.fillStyle = ann.color;
        c2d.textAlign = 'center';
        c2d.fillText(ann.text, pt.x * sx + mapX, pt.y * sy + mapY);
      }
      c2d.restore();
    }
    c2d.restore();
  }

  if (ctx.dataLayer) {
    drawDataLayer(
      c2d,
      ctx.dataLayer,
      ctx.dataRegions ?? ctx.worldCountries,
      (lon, lat) => {
        const pt = ctx.map.project([lon, lat]);
        return [pt.x * sx + mapX, pt.y * sy + mapY];
      },
      { x: mapX, y: mapY, w: mapW, h: mapH },
      Math.min(mapW, mapH) / 720
    );
  }

  // Animated Highlights, Travel Routes, Animated Pins & Surface Texture
  drawAnimationOverlay(
    c2d,
    ctx.map,
    mapW,
    mapH,
    ctx.animation,
    timeSec,
    ctx.worldCountries,
    ctx.textureImage,
    sx,
    sy,
    mapX,
    mapY
  );

  // Floating Title Card (non-poster)
  if (
    ctx.details.showTitleCard &&
    !isPosterFooter &&
    (ctx.details.title || ctx.details.subtitle)
  ) {
    c2d.save();
    const padX = 16 * scaleFactor;
    const padY = 10 * scaleFactor;
    const tx = mapX + 16 * scaleFactor;
    const ty = mapY + 16 * scaleFactor;
    const titleStr = ctx.details.title.toUpperCase();
    c2d.font = `700 ${Math.round(16 * scaleFactor)}px "Space Grotesk", sans-serif`;
    const tw = c2d.measureText(titleStr).width;
    c2d.font = `400 ${Math.round(11 * scaleFactor)}px "Space Mono", monospace`;
    const sw = ctx.details.subtitle ? c2d.measureText(ctx.details.subtitle).width : 0;
    const boxW = Math.max(tw, sw) + padX * 2;
    const boxH =
      (ctx.details.subtitle ? 36 * scaleFactor : 22 * scaleFactor) + padY * 2;

    c2d.globalAlpha = 0.92;
    c2d.fillStyle = ctx.colors.frameBg;
    c2d.strokeStyle = ctx.colors.borders;
    c2d.lineWidth = Math.max(1, scaleFactor);
    c2d.beginPath();
    c2d.roundRect(tx, ty, boxW, boxH, 8 * scaleFactor);
    c2d.fill();
    c2d.stroke();

    c2d.fillStyle = ctx.colors.labels;
    c2d.textAlign = 'left';
    c2d.textBaseline = 'top';
    c2d.font = `700 ${Math.round(16 * scaleFactor)}px "Space Grotesk", sans-serif`;
    c2d.fillText(titleStr, tx + padX, ty + padY);
    if (ctx.details.subtitle) {
      c2d.globalAlpha = 0.72;
      c2d.font = `400 ${Math.round(11 * scaleFactor)}px "Space Mono", monospace`;
      c2d.fillText(ctx.details.subtitle, tx + padX, ty + padY + 21 * scaleFactor);
    }
    c2d.restore();
  }

  c2d.restore(); // unclip map box

  if (isPosterFooter) {
    c2d.save();
    c2d.fillStyle = ctx.colors.labels;
    c2d.textAlign = 'center';
    c2d.font = `700 ${Math.round(22 * scaleFactor)}px "Space Grotesk", sans-serif`;
    c2d.fillText(
      (ctx.details.title || 'CITY MAP').toUpperCase(),
      outW / 2,
      mapY + mapH + footerH * 0.48
    );
    c2d.globalAlpha = 0.7;
    c2d.font = `500 ${Math.round(11 * scaleFactor)}px "Space Mono", monospace`;
    c2d.fillText(
      ctx.details.subtitle ||
        `${camState.centerLat.toFixed(2)}° N · ${camState.centerLon.toFixed(2)}° E`,
      outW / 2,
      mapY + mapH + footerH * 0.78
    );
    c2d.restore();
  }
}

/** Repaints the map and resolves once that frame, including its tiles, is on the canvas. */
function renderMapFrame(map: MapLibreMap): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      map.off('idle', finish);
      resolve();
    };
    const timer = window.setTimeout(finish, 5000);
    map.once('render', () => {
      if (map.areTilesLoaded()) finish();
      else map.once('idle', finish);
    });
    map.triggerRepaint();
  });
}

async function pickFormat(width: number, height: number, transparent: boolean, bitrate: number) {
  const size = { width, height, bitrate };
  if (!transparent) {
    const h264 = await getFirstEncodableVideoCodec(['avc'], size);
    if (h264) return { codec: h264, format: new Mp4OutputFormat({ fastStart: 'in-memory' }), ext: 'mp4', mime: 'video/mp4' };
  }
  const codec = await getFirstEncodableVideoCodec(['vp9', 'vp8'], size);
  if (!codec) throw new Error('This browser cannot encode video at this size. Use Chrome or Edge, or choose a lower quality.');
  return { codec, format: new WebMOutputFormat(), ext: 'webm', mime: 'video/webm' };
}

/**
 * Renders the animation one frame at a time rather than recording it live, so a slow computer
 * takes longer to export but never drops or stretches frames.
 */
export async function exportMapAnimationVideo(
  ctx: VideoExportContext,
  fileSlug: string,
  onProgress?: (pct: number, label: string) => void,
  signal?: AbortSignal,
  options?: { transparent?: boolean }
): Promise<boolean> {
  const transparent = !!options?.transparent;
  if (typeof VideoEncoder === 'undefined') {
    throw new Error('This browser cannot export video. Use Chrome or Edge.');
  }
  const dims = ARTBOARD_DIMENSIONS[ctx.ratio];
  const quality = ctx.animation.videoQuality;
  const maxEdge = quality === '4k' ? 3840 : quality === '720p' ? 1280 : 1920;
  const scale = maxEdge / Math.max(dims.exportW, dims.exportH);
  // H.264 needs even dimensions.
  const outW = 2 * Math.round((dims.exportW * scale) / 2);
  const outH = 2 * Math.round((dims.exportH * scale) / 2);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const c2d = canvas.getContext('2d');
  if (!c2d) throw new Error('Canvas 2D context unavailable');

  const fps = ctx.animation.fps || 30;
  const duration = Math.max(1, ctx.animation.duration || 10);
  const totalFrames = Math.ceil(duration * fps);
  const bitrate = quality === '4k' ? 45_000_000 : quality === '720p' ? 10_000_000 : 20_000_000;
  const { codec, format, ext, mime } = await pickFormat(outW, outH, transparent, bitrate);

  const output = new Output({ format, target: new BufferTarget() });
  const source = new CanvasSource(canvas, {
    codec,
    bitrate,
    keyFrameInterval: 2,
    alpha: transparent ? 'keep' : 'discard',
  });
  output.addVideoTrack(source, { frameRate: fps });
  await output.start();

  // The preview map is only as large as the artboard on screen. Stretching that to the video
  // size blurs streets and labels, so draw it at the video's own resolution while exporting.
  const originalPixelRatio = ctx.map.getPixelRatio();
  const mapCanvas = ctx.map.getCanvas();
  const cssEdge = Math.max(1, mapCanvas.clientWidth, mapCanvas.clientHeight);
  const wanted = outW / Math.max(1, mapCanvas.clientWidth);
  const moving = hasCameraMotion(ctx.animation);

  try {
    if (!transparent) ctx.map.setPixelRatio(Math.min(wanted, 4096 / cssEdge));

    for (let frame = 0; frame < totalFrames; frame++) {
      if (signal?.aborted) {
        await output.cancel();
        return false;
      }
      const time = frame / fps;
      const cam = cameraAtTime(ctx.animation, time, ctx.viewport);
      if (moving) {
        ctx.map.jumpTo({
          center: [cam.centerLon, cam.centerLat],
          zoom: cam.zoom,
          pitch: cam.pitch,
          bearing: cam.bearing,
        });
      }
      if (moving || frame === 0) await renderMapFrame(ctx.map);
      renderCompositeArtboard(c2d, ctx, outW, outH, time, cam, { transparent });
      await source.add(time, 1 / fps);
      onProgress?.(Math.round(((frame + 1) / totalFrames) * 100), `Rendering ${frame + 1} / ${totalFrames}`);
      // Let the progress text and the Cancel button update.
      if (frame % 3 === 2) await new Promise((r) => window.setTimeout(r, 0));
    }
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  } finally {
    ctx.map.setPixelRatio(originalPixelRatio);
  }

  const buffer = output.target.buffer;
  if (!buffer) throw new Error('The video could not be written.');
  triggerDownload(new Blob([buffer], { type: mime }), `${fileSlug}-animation${transparent ? '-transparent' : ''}.${ext}`);
  return true;
}
