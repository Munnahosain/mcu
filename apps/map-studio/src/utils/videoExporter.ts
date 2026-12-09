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

function pickVideoMimeType(): string {
  const candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const m of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) return m;
  }
  return 'video/webm';
}

function pickAlphaMimeType(): string {
  for (const m of ['video/webm;codecs=vp9', 'video/webm;codecs=vp8']) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) return m;
  }
  throw new Error('This browser cannot record transparent WebM. Use Chrome or Edge.');
}

export async function exportMapAnimationVideo(
  ctx: VideoExportContext,
  fileSlug: string,
  onProgress?: (pct: number, label: string) => void,
  signal?: AbortSignal,
  options?: { transparent?: boolean }
): Promise<boolean> {
  const transparent = !!options?.transparent;
  const dims = ARTBOARD_DIMENSIONS[ctx.ratio];
  const maxEdge =
    ctx.animation.videoQuality === '4k'
      ? 3840
      : ctx.animation.videoQuality === '720p'
        ? 1280
        : 1920;
  const scale = Math.min(1, maxEdge / Math.max(dims.exportW, dims.exportH));
  const outW = Math.round(dims.exportW * scale);
  const outH = Math.round(dims.exportH * scale);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const c2d = canvas.getContext('2d');
  if (!c2d) throw new Error('Canvas 2D context unavailable');

  const fps = ctx.animation.fps || 30;
  const duration = Math.max(1, ctx.animation.duration || 10);
  const totalFrames = Math.ceil(duration * fps);
  const mimeType = transparent ? pickAlphaMimeType() : pickVideoMimeType();
  const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';

  // Warm vector tiles at each camera keyframe / sample point first
  if (!transparent && hasCameraMotion(ctx.animation)) {
    const step = Math.max(0.4, duration / 12);
    for (let t = 0; t <= duration; t += step) {
      if (signal?.aborted) return false;
      const cam = cameraAtTime(ctx.animation, t, ctx.viewport);
      ctx.map.jumpTo({
        center: [cam.centerLon, cam.centerLat],
        zoom: cam.zoom,
        pitch: cam.pitch,
        bearing: cam.bearing,
      });
      onProgress?.(2, 'Caching map tiles...');
      await new Promise<void>((resolve) => {
        if (ctx.map.areTilesLoaded()) return resolve();
        const tid = window.setTimeout(resolve, 1200);
        ctx.map.once('idle', () => {
          window.clearTimeout(tid);
          resolve();
        });
      });
    }
  }

  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 12_000_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  const startCam = cameraAtTime(ctx.animation, 0, ctx.viewport);
  if (hasCameraMotion(ctx.animation)) {
    ctx.map.jumpTo({
      center: [startCam.centerLon, startCam.centerLat],
      zoom: startCam.zoom,
      pitch: startCam.pitch,
      bearing: startCam.bearing,
    });
  }
  renderCompositeArtboard(c2d, ctx, outW, outH, 0, startCam, { transparent });
  recorder.start(250);

  const frameMs = 1000 / fps;
  let frame = 0;
  const t0 = performance.now();

  await new Promise<void>((resolve) => {
    const tick = () => {
      if (signal?.aborted) return resolve();
      const targetWall = t0 + frame * frameMs;
      const now = performance.now();
      if (now < targetWall - 1) {
        window.setTimeout(tick, Math.max(0, targetWall - now - 1));
        return;
      }

      const simTime = Math.min(duration, frame / fps);
      const cam = cameraAtTime(ctx.animation, simTime, ctx.viewport);
      if (hasCameraMotion(ctx.animation)) {
        ctx.map.jumpTo({
          center: [cam.centerLon, cam.centerLat],
          zoom: cam.zoom,
          pitch: cam.pitch,
          bearing: cam.bearing,
        });
      }
      renderCompositeArtboard(c2d, ctx, outW, outH, simTime, cam, { transparent });
      const pct = Math.min(100, Math.round((frame / totalFrames) * 100));
      onProgress?.(pct, `Rendering ${frame} / ${totalFrames}`);

      frame++;
      if (frame <= totalFrames) {
        window.setTimeout(tick, Math.max(1, frameMs * 0.45));
      } else {
        window.setTimeout(resolve, 180);
      }
    };
    tick();
  });

  if (recorder.state !== 'inactive') recorder.stop();
  stream.getTracks().forEach((tr) => tr.stop());

  if (signal?.aborted) return false;

  const blob = await donePromise;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileSlug}-animation${transparent ? '-transparent' : ''}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}
