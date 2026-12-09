import type { Map as MapLibreMap, MapGeoJSONFeature } from 'maplibre-gl';
import { ARTBOARD_DIMENSIONS } from '../constants/themes';
import type {
  ArtboardRatio,
  LayerColors,
  LayerStyleMap,
  LineStyle,
  MapAnnotation,
  MapDesignConfig,
  MapDetailsConfig,
  MapViewport,
  DataLayerConfig,
  WorldCountryFeature,
} from '../types/map';
import { buildDataLayerSvg, drawDataLayer } from './dataLayer';
import {
  clipPolygonToRect,
  clipPolylineToRect,
  formatSvgPathD,
  simplifyPoints,
  type Pt,
} from './svgGeometryOptimizer';
import {
  arrowHeadToSvg,
  draw3DPinCanvas,
  drawArrowCanvas,
  drawFlatGroundShapeCanvas,
  getGeoShapePoints,
  mixHexColor,
  toCanvasBlendMode,
} from './annotationGeometry';

export interface ExportContext {
  map: MapLibreMap;
  ratio: ArtboardRatio;
  viewport: MapViewport;
  colors: LayerColors;
  layerStyles: LayerStyleMap;
  design: MapDesignConfig;
  details: MapDetailsConfig;
  annotations: MapAnnotation[];
  dataLayer?: DataLayerConfig;
  worldCountries?: WorldCountryFeature[];
  /** Boundaries the data layer is matched against (defaults to worldCountries). */
  dataRegions?: WorldCountryFeature[];
}

function escXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function dashAttr(lineStyle: LineStyle, sw: number): string {
  if (lineStyle === 'dashed') {
    return ` stroke-dasharray="${(sw * 4).toFixed(1)} ${(sw * 2.6).toFixed(1)}"`;
  }
  if (lineStyle === 'dotted') {
    return ` stroke-dasharray="${(sw * 1.1).toFixed(1)} ${(sw * 2.2).toFixed(1)}"`;
  }
  return '';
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
    const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
    const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
    const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2[0], p2[1]);
  }
  if (closed) ctx.closePath();
}

function smoothSvgPath(pts: Pt[], closed = false): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  if (pts.length === 2) {
    return `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}L${pts[1][0].toFixed(1)},${pts[1][1].toFixed(1)}`;
  }
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i === 0 ? (closed ? pts.length - 1 : 0) : i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2 < pts.length ? i + 2 : closed ? (i + 2) % pts.length : pts.length - 1];
    const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
    const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
    const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  if (closed) d += 'Z';
  return d;
}

export function estimateScaleLabel(zoom: number, lat: number): string {
  const metersPerPixel = (156543.03392 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);
  const metersForBar = metersPerPixel * 90;
  if (metersForBar >= 1000) {
    const km = metersForBar / 1000;
    return km >= 10 ? `${Math.round(km)} km` : `${km.toFixed(1)} km`;
  }
  return `${Math.max(10, Math.round(metersForBar / 10) * 10)} m`;
}

interface ClipBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function projectRing(
  map: MapLibreMap,
  ring: number[][],
  scaleX: number,
  scaleY: number,
  offsetX: number,
  offsetY: number
): Pt[] {
  const pts: Pt[] = new Array(ring.length);
  for (let i = 0; i < ring.length; i++) {
    const pt = map.project([ring[i][0], ring[i][1]]);
    pts[i] = [pt.x * scaleX + offsetX, pt.y * scaleY + offsetY];
  }
  return pts;
}

function isTinyBox(pts: Pt[], minSpan = 1.3): boolean {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return maxX - minX < minSpan && maxY - minY < minSpan;
}

function geometryToClippedSvgD(
  map: MapLibreMap,
  feature: MapGeoJSONFeature,
  scaleX: number,
  scaleY: number,
  offsetX: number,
  offsetY: number,
  clipBox: ClipBox,
  tolerance: number
): string {
  const g = feature.geometry;
  if (!g) return '';

  const parts: string[] = [];

  const handleLine = (ring: number[][]) => {
    const projected = projectRing(map, ring, scaleX, scaleY, offsetX, offsetY);
    const clippedChains = clipPolylineToRect(
      projected,
      clipBox.minX,
      clipBox.minY,
      clipBox.maxX,
      clipBox.maxY
    );
    for (const chain of clippedChains) {
      const simplified = simplifyPoints(chain, tolerance);
      if (simplified.length >= 2 && !isTinyBox(simplified, 1.0)) {
        parts.push(formatSvgPathD(simplified, false));
      }
    }
  };

  const handlePolygonRings = (rings: number[][][]) => {
    for (const ring of rings) {
      const projected = projectRing(map, ring, scaleX, scaleY, offsetX, offsetY);
      const clipped = clipPolygonToRect(
        projected,
        clipBox.minX,
        clipBox.minY,
        clipBox.maxX,
        clipBox.maxY
      );
      if (clipped.length < 3) continue;
      const simplified = simplifyPoints(clipped, tolerance);
      if (simplified.length >= 3 && !isTinyBox(simplified, 1.4)) {
        parts.push(formatSvgPathD(simplified, true));
      }
    }
  };

  if (g.type === 'LineString') {
    handleLine(g.coordinates);
  } else if (g.type === 'MultiLineString') {
    for (const line of g.coordinates) handleLine(line);
  } else if (g.type === 'Polygon') {
    handlePolygonRings(g.coordinates);
  } else if (g.type === 'MultiPolygon') {
    for (const poly of g.coordinates) handlePolygonRings(poly);
  }

  return parts.join(' ');
}

function queryLayerPaths(
  map: MapLibreMap,
  layerIds: string[],
  scaleX: number,
  scaleY: number,
  offsetX: number,
  offsetY: number,
  clipBox: ClipBox,
  tolerance: number
): string[] {
  const existing = layerIds.filter((id) => Boolean(map.getLayer(id)));
  if (existing.length === 0) return [];
  const features = map.queryRenderedFeatures({ layers: existing });
  const paths: string[] = [];
  const seen = new Set<string>();

  for (const f of features) {
    const d = geometryToClippedSvgD(
      map,
      f,
      scaleX,
      scaleY,
      offsetX,
      offsetY,
      clipBox,
      tolerance
    );
    if (!d) continue;
    const sig = `${d.slice(0, 32)}_${d.length}`;
    if (seen.has(sig)) continue;
    seen.add(sig);
    paths.push(d);
  }
  return paths;
}

export function buildLayeredSvgString(ctx: ExportContext): string {
  const dims = ARTBOARD_DIMENSIONS[ctx.ratio];
  const width = dims.width;
  const height = dims.height;
  const { map, viewport, colors, layerStyles, design, details, annotations } = ctx;

  const isPosterFooter = details.frameStyle === 'poster-footer';
  const isFullBleed = details.frameStyle === 'full-bleed';
  const framePad = isFullBleed ? 0 : Math.round(Math.min(width, height) * 0.032);
  const footerH = isPosterFooter ? Math.round(height * 0.13) : 0;

  const mapX = framePad;
  const mapY = framePad;
  const mapW = width - framePad * 2;
  const mapH = height - framePad * 2 - footerH;

  const bleed = Math.max(0, design.svgBleedPx);
  const clipBox: ClipBox = {
    minX: mapX - bleed,
    minY: mapY - bleed,
    maxX: mapX + mapW + bleed,
    maxY: mapY + mapH + bleed,
  };

  const simplifyTolerance =
    design.svgSimplify === 'off' ? 0 : design.svgSimplify === 'balanced' ? 0.55 : 1.15;

  // Layout size, NOT getBoundingClientRect(): the artboard is CSS-scaled for
  // display, and map.project() returns unscaled container coordinates.
  const srcW = map.getCanvas().clientWidth || mapW;
  const srcH = map.getCanvas().clientHeight || mapH;
  const scaleX = mapW / srcW;
  const scaleY = mapH / srcH;
  const s = design.strokeScale;

  const mapGroups: string[] = [];

  if (layerStyles.land.visible) {
    mapGroups.push(
      `<g id="land" opacity="${layerStyles.land.opacity}"><rect x="${mapX}" y="${mapY}" width="${mapW}" height="${mapH}" fill="${colors.land}"/></g>`
    );
  }

  if (layerStyles.parks.visible) {
    const landusePaths = queryLayerPaths(
      map,
      ['landuse-areas'],
      scaleX,
      scaleY,
      mapX,
      mapY,
      clipBox,
      Math.max(0.6, simplifyTolerance)
    );
    const paths = queryLayerPaths(
      map,
      ['parks-landcover', 'parks-area', 'aeroway-area'],
      scaleX,
      scaleY,
      mapX,
      mapY,
      clipBox,
      simplifyTolerance
    );
    if (landusePaths.length > 0 || paths.length > 0) {
      const landuseContent = landusePaths.map(
        (d) => `<path d="${d}" fill="${colors.buildings}" fill-opacity="0.44" fill-rule="evenodd" stroke="none"/>`
      );
      const parkContent = paths.map(
        (d) => `<path d="${d}" fill="${colors.parks}" fill-rule="evenodd" stroke="none"/>`
      );
      mapGroups.push(
        `<g id="parks" opacity="${layerStyles.parks.opacity}">\n      ${[
          ...landuseContent,
          ...parkContent,
        ].join('\n      ')}\n    </g>`
      );
    }
  }

  if (layerStyles.water.visible) {
    const waterPolys = queryLayerPaths(
      map,
      ['water-fill'],
      scaleX,
      scaleY,
      mapX,
      mapY,
      clipBox,
      simplifyTolerance
    );
    const waterways = queryLayerPaths(
      map,
      ['waterway-line'],
      scaleX,
      scaleY,
      mapX,
      mapY,
      clipBox,
      simplifyTolerance
    );
    const sw = Math.max(0.8, layerStyles.water.strokeWidth * s);
    const waterContent = [
      ...waterPolys.map(
        (d) => `<path d="${d}" fill="${colors.water}" fill-rule="evenodd" stroke="none"/>`
      ),
      ...waterways.map(
        (d) =>
          `<path d="${d}" fill="none" stroke="${colors.water}" stroke-width="${sw.toFixed(1)}" stroke-linecap="round"${dashAttr(layerStyles.water.lineStyle, sw)}/>`
      ),
    ];
    if (waterContent.length > 0) {
      mapGroups.push(
        `<g id="water" opacity="${layerStyles.water.opacity}">\n      ${waterContent.join('\n      ')}\n    </g>`
      );
    }
  }

  if (layerStyles.buildings.visible) {
    const paths = queryLayerPaths(
      map,
      ['buildings-2d', 'buildings-3d'],
      scaleX,
      scaleY,
      mapX,
      mapY,
      clipBox,
      Math.max(0.4, simplifyTolerance)
    );
    if (paths.length > 0) {
      mapGroups.push(
        `<g id="buildings" opacity="${layerStyles.buildings.opacity}" fill="${colors.buildings}" stroke="${colors.minorStreets}" stroke-width="0.35">\n      ${paths
          .map((d) => `<path d="${d}" fill-rule="evenodd"/>`)
          .join('\n      ')}\n    </g>`
      );
    }
  }

  if (layerStyles.borders.visible) {
    const paths = queryLayerPaths(
      map,
      ['borders-line'],
      scaleX,
      scaleY,
      mapX,
      mapY,
      clipBox,
      simplifyTolerance
    );
    if (paths.length > 0) {
      const sw = layerStyles.borders.strokeWidth * s;
      mapGroups.push(
        `<g id="borders" opacity="${layerStyles.borders.opacity}" fill="none" stroke="${colors.borders}" stroke-width="${sw.toFixed(1)}" stroke-linejoin="round"${dashAttr(layerStyles.borders.lineStyle, sw)}>\n      ${paths
          .map((d) => `<path d="${d}"/>`)
          .join('\n      ')}\n    </g>`
      );
    }
  }

  if (layerStyles.minorStreets.visible) {
    const paths = queryLayerPaths(
      map,
      ['minor-streets-line'],
      scaleX,
      scaleY,
      mapX,
      mapY,
      clipBox,
      simplifyTolerance
    );
    if (paths.length > 0) {
      const sw = Math.max(0.7, layerStyles.minorStreets.strokeWidth * s * 1.4);
      mapGroups.push(
        `<g id="minor-streets" opacity="${layerStyles.minorStreets.opacity}" fill="none" stroke="${colors.minorStreets}" stroke-width="${sw.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"${dashAttr(layerStyles.minorStreets.lineStyle, sw)}>\n      ${paths
          .map((d) => `<path d="${d}"/>`)
          .join('\n      ')}\n    </g>`
      );
    }
  }

  if (layerStyles.mainRoads.visible) {
    const paths = queryLayerPaths(
      map,
      ['main-roads-line'],
      scaleX,
      scaleY,
      mapX,
      mapY,
      clipBox,
      simplifyTolerance
    );
    if (paths.length > 0) {
      const sw = Math.max(1.2, layerStyles.mainRoads.strokeWidth * s * 1.6);
      if (design.roadCasing) {
        mapGroups.push(
          `<g id="main-roads-casing" opacity="${(layerStyles.mainRoads.opacity * 0.45).toFixed(2)}" fill="none" stroke="${colors.borders}" stroke-width="${(sw * 1.45).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round">\n      ${paths
            .map((d) => `<path d="${d}"/>`)
            .join('\n      ')}\n    </g>`
        );
      }
      mapGroups.push(
        `<g id="main-roads" opacity="${layerStyles.mainRoads.opacity}" fill="none" stroke="${colors.mainRoads}" stroke-width="${sw.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"${dashAttr(layerStyles.mainRoads.lineStyle, sw)}>\n      ${paths
          .map((d) => `<path d="${d}"/>`)
          .join('\n      ')}\n    </g>`
      );
    }
  }

  if (layerStyles.railways.visible) {
    const paths = queryLayerPaths(
      map,
      ['railways-line'],
      scaleX,
      scaleY,
      mapX,
      mapY,
      clipBox,
      simplifyTolerance
    );
    if (paths.length > 0) {
      const sw = Math.max(0.9, layerStyles.railways.strokeWidth * s);
      mapGroups.push(
        `<g id="railways" opacity="${layerStyles.railways.opacity}" fill="none" stroke="${colors.railways}" stroke-width="${sw.toFixed(1)}" stroke-linecap="round"${dashAttr(layerStyles.railways.lineStyle, sw)}>\n      ${paths
          .map((d) => `<path d="${d}"/>`)
          .join('\n      ')}\n    </g>`
      );
    }
  }

  if (layerStyles.highways.visible) {
    const paths = queryLayerPaths(
      map,
      ['highways-line'],
      scaleX,
      scaleY,
      mapX,
      mapY,
      clipBox,
      simplifyTolerance
    );
    if (paths.length > 0) {
      const sw = Math.max(1.8, layerStyles.highways.strokeWidth * s * 1.7);
      if (design.roadCasing) {
        mapGroups.push(
          `<g id="highways-casing" opacity="${(layerStyles.highways.opacity * 0.35).toFixed(2)}" fill="none" stroke="${colors.labels}" stroke-width="${(sw * 1.35).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round">\n      ${paths
            .map((d) => `<path d="${d}"/>`)
            .join('\n      ')}\n    </g>`
        );
      }
      mapGroups.push(
        `<g id="highways" opacity="${layerStyles.highways.opacity}" fill="none" stroke="${colors.highways}" stroke-width="${sw.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"${dashAttr(layerStyles.highways.lineStyle, sw)}>\n      ${paths
          .map((d) => `<path d="${d}"/>`)
          .join('\n      ')}\n    </g>`
      );
    }
  }

  if (details.showGridOverlay) {
    const gridLines: string[] = [];
    const step = 64;
    for (let gx = mapX + step; gx < mapX + mapW; gx += step) {
      gridLines.push(`<line x1="${gx}" y1="${mapY}" x2="${gx}" y2="${mapY + mapH}"/>`);
    }
    for (let gy = mapY + step; gy < mapY + mapH; gy += step) {
      gridLines.push(`<line x1="${mapX}" y1="${gy}" x2="${mapX + mapW}" y2="${gy}"/>`);
    }
    mapGroups.push(
      `<g id="grid-overlay" stroke="${colors.borders}" stroke-width="0.5" opacity="0.25">\n      ${gridLines.join('\n      ')}\n    </g>`
    );
  }

  const placeLayers = ['labels-places-major', 'labels-places-towns', 'labels-places-areas'].filter(
    (id) => Boolean(map.getLayer(id))
  );
  if (layerStyles.labels.visible && placeLayers.length > 0) {
    const labelFeats = map.queryRenderedFeatures({ layers: placeLayers });
    const seenLabels = new Set<string>();
    const labelElems: string[] = [];
    for (const f of labelFeats) {
      if (f.geometry.type !== 'Point') continue;
      const name = (f.properties?.['name:en'] || f.properties?.name) as string | undefined;
      if (!name || seenLabels.has(name)) continue;
      seenLabels.add(name);
      const pt = map.project([f.geometry.coordinates[0], f.geometry.coordinates[1]]);
      const x = pt.x * scaleX + mapX;
      const y = pt.y * scaleY + mapY;
      if (x < mapX + 8 || x > mapX + mapW - 8 || y < mapY + 8 || y > mapY + mapH - 8) continue;
      const cls = f.properties?.class;
      const fs = Math.round(
        (cls === 'country' || cls === 'city' ? 14 : 11) * design.labelSizeScale
      );
      labelElems.push(
        `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif" font-size="${fs}" font-weight="700" fill="${colors.labels}">${escXml(name.toUpperCase())}</text>`
      );
    }
    if (labelElems.length > 0) {
      mapGroups.push(
        `<g id="map-labels" opacity="${layerStyles.labels.opacity}">\n      ${labelElems.join('\n      ')}\n    </g>`
      );
    }
  }

  const pinGradDefs: string[] = [];
  let dataLegendSvg = '';
  if (ctx.dataLayer && (ctx.dataRegions ?? ctx.worldCountries) && (ctx.dataRegions ?? ctx.worldCountries)!.length > 0) {
    const built = buildDataLayerSvg(
      ctx.dataLayer,
      (ctx.dataRegions ?? ctx.worldCountries)!,
      (lon, lat) => {
        const pt = map.project([lon, lat]);
        return [pt.x * scaleX + mapX, pt.y * scaleY + mapY];
      },
      { x: mapX, y: mapY, w: mapW, h: mapH },
      Math.min(mapW, mapH) / 720
    );
    if (built.layer) mapGroups.push(built.layer);
    dataLegendSvg = built.legend;
  }

  if (layerStyles.annotations.visible && annotations.length > 0) {
    const annElems: string[] = [];
    const pitchRad = (map.getPitch() * Math.PI) / 180;

    for (const ann of annotations) {
      const blendAttr =
        ann.blendMode && ann.blendMode !== 'normal'
          ? ` style="mix-blend-mode:${ann.blendMode}"`
          : '';
      if (ann.kind === 'path') {
        const pts: Pt[] = ann.points.map((p) => {
          const pr = map.project(p);
          return [pr.x * scaleX + mapX, pr.y * scaleY + mapY];
        });
        if (pts.length >= 2) {
          const sw = ann.strokeWidth * s;
          const cap = ann.strokeCap ?? 'round';
          const join = ann.strokeJoin ?? 'round';
          const op = ann.strokeOpacity ?? 1;
          let d = '';
          let startFrom: Pt = pts[1];
          let endFrom: Pt = pts[pts.length - 2];

          if (pts.length === 2 && ann.controlPoint) {
            const cpPr = map.project(ann.controlPoint);
            const cp: Pt = [cpPr.x * scaleX + mapX, cpPr.y * scaleY + mapY];
            d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)} Q${cp[0].toFixed(1)},${cp[1].toFixed(1)} ${pts[1][0].toFixed(1)},${pts[1][1].toFixed(1)}`;
            startFrom = cp;
            endFrom = cp;
          } else if (ann.smoothCurve && pts.length > 2) {
            d = smoothSvgPath(pts, ann.closed);
          } else {
            d = formatSvgPathD(pts, ann.closed);
          }

          if (ann.closed && pts.length >= 3) {
            const fillC = ann.fillColor ?? ann.color;
            const fillOp = ann.fillOpacity ?? 0.2;
            const fillLayer =
              fillOp > 0
                ? `<path d="${d}" fill="${fillC}" fill-opacity="${fillOp}" stroke="none"/>`
                : '';
            annElems.push(
              `<g id="${ann.id}"${blendAttr}>${fillLayer}<path d="${d}" fill="none" stroke="${ann.color}" stroke-opacity="${op}" stroke-width="${sw.toFixed(1)}" stroke-linecap="${cap}" stroke-linejoin="${join}"${dashAttr(ann.lineStyle, sw)}/></g>`
            );
          } else {
            const startArrowSvg =
              ann.startArrow && ann.startArrow !== 'none'
                ? arrowHeadToSvg(pts[0], startFrom, ann.startArrow, ann.color, sw)
                : '';
            const endArrowSvg =
              ann.endArrow && ann.endArrow !== 'none'
                ? arrowHeadToSvg(pts[pts.length - 1], endFrom, ann.endArrow, ann.color, sw)
                : '';

            annElems.push(
              `<g id="${ann.id}" opacity="${op}"${blendAttr}><path d="${d}" fill="none" stroke="${ann.color}" stroke-width="${sw.toFixed(1)}" stroke-linecap="${cap}" stroke-linejoin="${join}"${dashAttr(ann.lineStyle, sw)}/>${startArrowSvg}${endArrowSvg}</g>`
            );
          }
        }
      } else if (
        ann.kind === 'rect' ||
        ann.kind === 'ellipse' ||
        ann.kind === 'polygon' ||
        ann.kind === 'star'
      ) {
        const pts = getGeoShapePoints(ann.kind, ann.lon1, ann.lat1, ann.lon2, ann.lat2).map((p) => {
          const pr = map.project(p);
          return [pr.x * scaleX + mapX, pr.y * scaleY + mapY] as Pt;
        });
        const ptsAttr = pts.map((v) => `${v[0].toFixed(1)},${v[1].toFixed(1)}`).join(' ');
        const sw = ann.strokeWidth * s;
        const cap = ann.strokeCap ?? 'round';
        const join = ann.strokeJoin ?? 'round';
        const strokeOp = ann.strokeOpacity ?? 1;
        const fillEl =
          ann.fillOpacity > 0
            ? `<polygon points="${ptsAttr}" fill="${ann.fillColor}" fill-opacity="${ann.fillOpacity}" stroke="none"/>`
            : '';
        const strokeEl =
          strokeOp > 0 && sw > 0
            ? `<polygon points="${ptsAttr}" fill="none" stroke="${ann.color}" stroke-opacity="${strokeOp}" stroke-width="${sw.toFixed(1)}" stroke-linecap="${cap}" stroke-linejoin="${join}"${dashAttr(ann.lineStyle, sw)}/>`
            : '';
        annElems.push(`<g id="${ann.id}"${blendAttr}>${fillEl}${strokeEl}</g>`);
      } else if (ann.kind === 'pin') {
        const pt = map.project([ann.lon, ann.lat]);
        const px = pt.x * scaleX + mapX;
        const py = pt.y * scaleY + mapY;
        const sz = ann.size * 1.15;
        const r = sz * 0.54;
        const cy = -sz * 1.14;
        const pinSquash = Math.max(0.65, Math.cos(pitchRad));
        const gradId = `pin-3d-${pinGradDefs.length}`;
        pinGradDefs.push(
          `<radialGradient id="${gradId}" cx="35%" cy="28%" r="72%"><stop offset="0%" stop-color="${mixHexColor(ann.color, '#FFFFFF', 0.34)}"/><stop offset="45%" stop-color="${ann.color}"/><stop offset="100%" stop-color="${mixHexColor(ann.color, '#08100B', 0.24)}"/></radialGradient>`
        );
        const pinPath = `M0,0 C${(-sz * 0.16).toFixed(1)},${(-sz * 0.28).toFixed(1)} ${(-r).toFixed(1)},${(cy + r * 0.62).toFixed(1)} ${(-r).toFixed(1)},${cy.toFixed(1)} A${r.toFixed(1)},${r.toFixed(1)} 0 0,1 ${r.toFixed(1)},${cy.toFixed(1)} C${r.toFixed(1)},${(cy + r * 0.62).toFixed(1)} ${(sz * 0.16).toFixed(1)},${(-sz * 0.28).toFixed(1)} 0,0 Z`;
        const shadowSvg = `<ellipse cx="0" cy="${(sz * 0.12).toFixed(1)}" rx="${(sz * 0.42).toFixed(1)}" ry="${(sz * 0.15 * pinSquash).toFixed(1)}" fill="#0F1612" fill-opacity="0.26"/>`;
        const holeSvg = `<circle cx="0" cy="${cy.toFixed(1)}" r="${(r * 0.41).toFixed(1)}" fill="${ann.strokeColor}"/>`;
        const labelSvg = ann.label
          ? `<text x="0" y="17" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="11" font-weight="600" fill="${colors.labels}">${escXml(ann.label)}</text>`
          : '';
        annElems.push(
          `<g id="${ann.id}" transform="translate(${px.toFixed(1)}, ${py.toFixed(1)})"${blendAttr}>${shadowSvg}<path d="${pinPath}" fill="url(#${gradId})" stroke="${ann.strokeColor}" stroke-width="${Math.max(2, ann.strokeWidth).toFixed(1)}" stroke-linejoin="round"/>${holeSvg}${labelSvg}</g>`
        );
      } else if (ann.kind === 'text') {
        const pt = map.project([ann.lon, ann.lat]);
        const px = pt.x * scaleX + mapX;
        const py = pt.y * scaleY + mapY;
        annElems.push(
          `<text id="${ann.id}" x="${px.toFixed(1)}" y="${py.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif" font-size="${ann.fontSize}" font-weight="700" fill="${ann.color}"${blendAttr}>${escXml(ann.text)}</text>`
        );
      }
    }
    mapGroups.push(
      `<g id="annotations" opacity="${layerStyles.annotations.opacity}">\n      ${annElems.join('\n      ')}\n    </g>`
    );
  }

  const overlays: string[] = [];
  if (details.showTitleCard && !isPosterFooter && (details.title || details.subtitle)) {
    overlays.push(
      `<g id="title-card"><rect x="${mapX + 18}" y="${mapY + 18}" width="250" height="${details.subtitle ? 64 : 42}" rx="6" fill="${colors.frameBg}" fill-opacity="0.9" stroke="${colors.borders}" stroke-width="0.8"/><text x="${mapX + 34}" y="${mapY + 42}" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="700" fill="${colors.labels}">${escXml(details.title.toUpperCase())}</text>${
        details.subtitle
          ? `<text x="${mapX + 34}" y="${mapY + 62}" font-family="monospace" font-size="11" fill="${colors.labels}" opacity="0.72">${escXml(details.subtitle)}</text>`
          : ''
      }</g>`
    );
  }
  if (details.showCompass) {
    const cx = mapX + mapW - 36;
    const cy = mapY + 38;
    overlays.push(
      `<g id="compass" transform="translate(${cx},${cy})" opacity="0.85"><circle cx="0" cy="0" r="16" fill="none" stroke="${colors.labels}" stroke-width="1.2"/><polygon points="0,-13 4.5,5.5 0,2 -4.5,5.5" fill="${colors.labels}"/><text x="0" y="-20" text-anchor="middle" font-family="Arial, sans-serif" font-size="9" font-weight="700" fill="${colors.labels}">N</text></g>`
    );
  }
  if (details.showScaleBar) {
    const bx = mapX + 20;
    const by = mapY + mapH - 22;
    overlays.push(
      `<g id="scale-bar" opacity="0.8"><polyline points="${bx},${by - 4} ${bx},${by} ${bx + 76},${by} ${bx + 76},${by - 4}" fill="none" stroke="${colors.labels}" stroke-width="1.5"/><text x="${bx}" y="${by - 8}" font-family="monospace" font-size="10" fill="${colors.labels}">${escXml(estimateScaleLabel(viewport.zoom, viewport.centerLat))}</text></g>`
    );
  }
  if (overlays.length > 0) {
    mapGroups.push(`<g id="cartographic-overlays">${overlays.join('')}</g>`);
  }
  if (dataLegendSvg) mapGroups.push(dataLegendSvg);

  const posterFooterSvg = isPosterFooter
    ? `<g id="poster-footer"><text x="${width / 2}" y="${mapY + mapH + footerH * 0.46}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="700" letter-spacing="4" fill="${colors.labels}">${escXml((details.title || 'CITY MAP').toUpperCase())}</text><text x="${width / 2}" y="${mapY + mapH + footerH * 0.76}" text-anchor="middle" font-family="monospace" font-size="11" fill="${colors.labels}" opacity="0.7">${escXml(details.subtitle || `${viewport.centerLat.toFixed(2)}° N · ${viewport.centerLon.toFixed(2)}° E`)}</text></g>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Vector Map Studio · Clipped Viewport SVG (${bleed}px bleed) · Map data © OpenStreetMap contributors (ODbL) -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <clipPath id="artboard-clip">
      <rect x="${mapX}" y="${mapY}" width="${mapW}" height="${mapH}" rx="${design.borderRadius}"/>
    </clipPath>
    ${pinGradDefs.join('\n    ')}
  </defs>
  <g id="frame-background">
    <rect x="0" y="0" width="${width}" height="${height}" fill="${colors.frameBg}"/>
  </g>
  <g clip-path="url(#artboard-clip)">
    ${mapGroups.join('\n    ')}
  </g>
  ${posterFooterSvg}
  ${
    details.showFrameBorder && !isFullBleed
      ? `<g id="poster-frame"><rect x="${mapX}" y="${mapY}" width="${mapW}" height="${mapH}" rx="${design.borderRadius}" fill="none" stroke="${colors.borders}" stroke-width="1.2"/></g>`
      : ''
  }
</svg>`;
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportSvgFile(ctx: ExportContext, fileSlug: string): number {
  const svg = buildLayeredSvgString(ctx);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `${fileSlug}-layered-map.svg`);
  return blob.size;
}

export interface RasterRenderOptions {
  /** Output size in pixels. Defaults to the artboard's standard export size. */
  exportW?: number;
  exportH?: number;
  /** Leave the frame margin (and rounded corners) transparent instead of filling it. */
  transparentFrame?: boolean;
}

/** Composes the current map, data layer and annotations into an offscreen canvas. */
export function renderRasterCanvas(
  ctx: ExportContext,
  opts: RasterRenderOptions = {}
): HTMLCanvasElement | null {
  const dims = ARTBOARD_DIMENSIONS[ctx.ratio];
  const outW = opts.exportW ?? dims.exportW;
  const outH = opts.exportH ?? dims.exportH;
  const offscreen = document.createElement('canvas');
  offscreen.width = outW;
  offscreen.height = outH;
  const c2d = offscreen.getContext('2d');
  if (!c2d) return null;

  const scaleFactor = outW / dims.width;
  const isPosterFooter = ctx.details.frameStyle === 'poster-footer';
  const isFullBleed = ctx.details.frameStyle === 'full-bleed';
  const framePad = isFullBleed ? 0 : Math.round(Math.min(outW, outH) * 0.032);
  const footerH = isPosterFooter ? Math.round(outH * 0.13) : 0;

  const mapX = framePad;
  const mapY = framePad;
  const mapW = outW - framePad * 2;
  const mapH = outH - framePad * 2 - footerH;

  if (!opts.transparentFrame) {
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
  c2d.drawImage(mapCanvas, mapX, mapY, mapW, mapH);

  // Layout size (unaffected by the artboard's CSS display scale) matches map.project().
  const sx = mapW / (mapCanvas.clientWidth || dims.width);
  const sy = mapH / (mapCanvas.clientHeight || dims.height);

  if (ctx.dataLayer && (ctx.dataRegions ?? ctx.worldCountries) && (ctx.dataRegions ?? ctx.worldCountries)!.length > 0) {
    drawDataLayer(
      c2d,
      ctx.dataLayer,
      (ctx.dataRegions ?? ctx.worldCountries)!,
      (lon, lat) => {
        const pt = ctx.map.project([lon, lat]);
        return [pt.x * sx + mapX, pt.y * sy + mapY];
      },
      { x: mapX, y: mapY, w: mapW, h: mapH },
      Math.min(mapW, mapH) / 720
    );
  }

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
                if (ann.smoothCurve && pts.length > 2) {
                  drawSmoothCanvasPath(c2d, pts, true);
                } else {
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
        c2d.font = `700 ${Math.round(ann.fontSize * scaleFactor)}px "Plus Jakarta Sans", sans-serif`;
        c2d.fillStyle = ann.color;
        c2d.textAlign = 'center';
        c2d.fillText(ann.text, pt.x * sx + mapX, pt.y * sy + mapY);
      }
      c2d.restore();
    }
    c2d.restore();
  }

  c2d.restore();

  if (isPosterFooter) {
    c2d.save();
    c2d.fillStyle = ctx.colors.labels;
    c2d.textAlign = 'center';
    c2d.font = `700 ${Math.round(22 * scaleFactor)}px "Plus Jakarta Sans", sans-serif`;
    c2d.fillText(
      (ctx.details.title || 'CITY MAP').toUpperCase(),
      outW / 2,
      mapY + mapH + footerH * 0.48
    );
    c2d.globalAlpha = 0.7;
    c2d.font = `500 ${Math.round(11 * scaleFactor)}px "JetBrains Mono", monospace`;
    c2d.fillText(
      ctx.details.subtitle ||
        `${ctx.viewport.centerLat.toFixed(2)}° N · ${ctx.viewport.centerLon.toFixed(2)}° E`,
      outW / 2,
      mapY + mapH + footerH * 0.78
    );
    c2d.restore();
  }

  return offscreen;
}

export function exportRasterFile(
  ctx: ExportContext,
  format: 'png' | 'jpg',
  fileSlug: string
): void {
  const dims = ARTBOARD_DIMENSIONS[ctx.ratio];
  const offscreen = renderRasterCanvas(ctx);
  if (!offscreen) return;
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  offscreen.toBlob(
    (blob) => {
      if (blob) triggerDownload(blob, `${fileSlug}-${dims.exportW}x${dims.exportH}.${format}`);
    },
    mime,
    0.95
  );
}

export function exportVisibleCsv(ctx: ExportContext, fileSlug: string): void {
  const rows: string[] = ['Type,Name,Category,Longitude,Latitude'];
  const layers = [
    'labels-places-major',
    'labels-places-towns',
    'labels-places-areas',
    'labels-roads',
  ].filter((id) => Boolean(ctx.map.getLayer(id)));
  const seen = new Set<string>();

  if (layers.length > 0) {
    const feats = ctx.map.queryRenderedFeatures({ layers });
    for (const f of feats) {
      const name = (f.properties?.['name:en'] || f.properties?.name) as string | undefined;
      if (!name || seen.has(name)) continue;
      seen.add(name);
      let lon = ctx.viewport.centerLon;
      let lat = ctx.viewport.centerLat;
      if (f.geometry.type === 'Point') {
        lon = f.geometry.coordinates[0];
        lat = f.geometry.coordinates[1];
      } else if (f.geometry.type === 'LineString' && f.geometry.coordinates.length > 0) {
        lon = f.geometry.coordinates[0][0];
        lat = f.geometry.coordinates[0][1];
      }
      const cat = String(f.properties?.class || 'place');
      rows.push(`MapFeature,"${name.replace(/"/g, '""')}",${cat},${lon.toFixed(5)},${lat.toFixed(5)}`);
    }
  }

  for (const ann of ctx.annotations) {
    if (ann.kind === 'pin') {
      rows.push(`CustomPin,"${ann.label.replace(/"/g, '""')}",Custom,${ann.lon.toFixed(5)},${ann.lat.toFixed(5)}`);
    } else if (ann.kind === 'text') {
      rows.push(`CustomLabel,"${ann.text.replace(/"/g, '""')}",Custom,${ann.lon.toFixed(5)},${ann.lat.toFixed(5)}`);
    }
  }

  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
  triggerDownload(blob, `${fileSlug}-viewport-data.csv`);
}
