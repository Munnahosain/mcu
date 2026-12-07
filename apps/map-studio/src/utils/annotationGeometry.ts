import type {
  ArrowHeadStyle,
  BlendMode,
  LineStyle,
  MapAnnotation,
  ShapeAnnotation,
  StrokeCap,
  StrokeJoin,
} from '../types/map';

export type Pt2 = [number, number];

export function toCanvasBlendMode(mode?: BlendMode): GlobalCompositeOperation {
  if (!mode || mode === 'normal') return 'source-over';
  if (mode === 'plus-lighter') return 'lighter';
  if (mode === 'plus-darker') return 'multiply';
  return mode as GlobalCompositeOperation;
}

/**
 * Computes shape vertices in geographic [lon, lat] space so that when projected
 * via MapLibre in 2D or tilted 3D mode, shapes lie completely FLAT on the ground plane.
 */
export function getGeoShapePoints(
  kind: ShapeAnnotation['kind'],
  lon1: number,
  lat1: number,
  lon2: number,
  lat2: number
): Pt2[] {
  const minLon = Math.min(lon1, lon2);
  const maxLon = Math.max(lon1, lon2);
  const minLat = Math.min(lat1, lat2);
  const maxLat = Math.max(lat1, lat2);
  const cLon = (minLon + maxLon) / 2;
  const cLat = (minLat + maxLat) / 2;
  const rx = Math.max(1e-6, (maxLon - minLon) / 2);
  const ry = Math.max(1e-6, (maxLat - minLat) / 2);

  if (kind === 'ellipse') {
    const steps = 48;
    const pts: Pt2[] = [];
    for (let i = 0; i < steps; i++) {
      const a = (Math.PI * 2 * i) / steps;
      pts.push([cLon + rx * Math.cos(a), cLat + ry * Math.sin(a)]);
    }
    return pts;
  }

  if (kind === 'polygon') {
    const sides = 6;
    const pts: Pt2[] = [];
    for (let i = 0; i < sides; i++) {
      const a = (Math.PI * 2 * i) / sides + Math.PI / 2;
      pts.push([cLon + rx * Math.cos(a), cLat + ry * Math.sin(a)]);
    }
    return pts;
  }

  if (kind === 'star') {
    const spikes = 5;
    const innerScale = 0.42;
    const pts: Pt2[] = [];
    for (let i = 0; i < spikes * 2; i++) {
      const a = (Math.PI * i) / spikes + Math.PI / 2;
      const mult = i % 2 === 0 ? 1 : innerScale;
      pts.push([cLon + rx * mult * Math.cos(a), cLat + ry * mult * Math.sin(a)]);
    }
    return pts;
  }

  // Subdivided rectangle corners so perspective projection along edges stays exact
  return [
    [minLon, maxLat],
    [cLon, maxLat],
    [maxLon, maxLat],
    [maxLon, cLat],
    [maxLon, minLat],
    [cLon, minLat],
    [minLon, minLat],
    [minLon, cLat],
  ];
}

export function getShapeVertices(
  kind: ShapeAnnotation['kind'],
  x1: number,
  y1: number,
  x2: number,
  y2: number
): Pt2[] {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = Math.max(6, (maxX - minX) / 2);
  const ry = Math.max(6, (maxY - minY) / 2);

  if (kind === 'polygon') {
    const sides = 6;
    const pts: Pt2[] = [];
    for (let i = 0; i < sides; i++) {
      const angle = (Math.PI * 2 * i) / sides - Math.PI / 2;
      pts.push([cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)]);
    }
    return pts;
  }

  if (kind === 'star') {
    const spikes = 5;
    const pts: Pt2[] = [];
    const innerScale = 0.42;
    for (let i = 0; i < spikes * 2; i++) {
      const angle = (Math.PI * i) / spikes - Math.PI / 2;
      const mult = i % 2 === 0 ? 1 : innerScale;
      pts.push([cx + rx * mult * Math.cos(angle), cy + ry * mult * Math.sin(angle)]);
    }
    return pts;
  }

  return [
    [minX, minY],
    [maxX, minY],
    [maxX, maxY],
    [minX, maxY],
  ];
}

export function pointInPolygon(px: number, py: number, poly: Pt2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Given curve endpoints p0, p1 and optional quadratic Bezier control point cp,
 * returns the point on the curve at t = 0.5 (for the draggable midpoint handle).
 */
export function getQuadraticMidpoint(p0: Pt2, p1: Pt2, cp?: Pt2 | null): Pt2 {
  if (!cp) {
    return [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
  }
  return [
    0.25 * p0[0] + 0.5 * cp[0] + 0.25 * p1[0],
    0.25 * p0[1] + 0.5 * cp[1] + 0.25 * p1[1],
  ];
}

/**
 * Converts a desired midpoint M (at t=0.5) into the quadratic Bezier control point C
 * so that the curve passes directly through M.
 */
export function controlPointFromMidpoint(p0: Pt2, p1: Pt2, mid: Pt2): Pt2 {
  return [2 * mid[0] - 0.5 * (p0[0] + p1[0]), 2 * mid[1] - 0.5 * (p0[1] + p1[1])];
}

function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  if (clean.length >= 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0,
    ];
  }
  return [239, 68, 68];
}

export function mixHexColor(hex: string, targetHex: string, amount: number): string {
  const [r1, g1, b1] = parseHexColor(hex);
  const [r2, g2, b2] = parseHexColor(targetHex);
  const t = Math.max(0, Math.min(1, amount));
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b
    .toString(16)
    .padStart(2, '0')}`;
}

function applyCanvasLineDash(ctx: CanvasRenderingContext2D, lineStyle: LineStyle, sw: number) {
  if (lineStyle === 'dashed') ctx.setLineDash([sw * 4, sw * 2.5]);
  else if (lineStyle === 'dotted') ctx.setLineDash([sw * 1.1, sw * 2.2]);
  else ctx.setLineDash([]);
}

export interface FlatGroundShapeOptions {
  fillColor: string;
  fillOpacity: number;
  strokeColor: string;
  strokeOpacity: number;
  strokeWidth: number;
  lineStyle: LineStyle;
  strokeCap: StrokeCap;
  strokeJoin: StrokeJoin;
  layerOpacity: number;
}

/**
 * Renders closed shapes cleanly FLAT on the map ground plane (no floating 3D shadow/extrusion).
 */
export function drawFlatGroundShapeCanvas(
  ctx: CanvasRenderingContext2D,
  tracePath: () => void,
  opts: FlatGroundShapeOptions
): void {
  const {
    fillColor,
    fillOpacity,
    strokeColor,
    strokeOpacity,
    strokeWidth,
    lineStyle,
    strokeCap,
    strokeJoin,
    layerOpacity,
  } = opts;

  if (fillOpacity > 0) {
    ctx.save();
    tracePath();
    ctx.globalAlpha = fillOpacity * layerOpacity;
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.restore();
  }

  if (strokeOpacity > 0 && strokeWidth > 0) {
    ctx.save();
    tracePath();
    ctx.globalAlpha = strokeOpacity * layerOpacity;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeWidth;
    ctx.lineCap = strokeCap;
    ctx.lineJoin = strokeJoin;
    applyCanvasLineDash(ctx, lineStyle, strokeWidth);
    ctx.stroke();
    ctx.restore();
  }
}

export interface Pin3DCanvasOptions {
  x: number;
  y: number;
  size: number;
  color: string;
  strokeColor: string;
  strokeWidth: number;
  label?: string;
  labelColor?: string;
  scaleFactor?: number;
  pitchDeg?: number;
}

/**
 * Renders a clean 3D teardrop drop marker pin matching the reference style:
 * - Soft gray ground oval contact shadow beneath the tip
 * - Crisp outer border (white by default) with subtle elevation shadow
 * - Volumetric 3D spherical shading & subtle specular rim on the teardrop face
 * - Clean solid center hole with subtle 3D inner recess
 */
export function draw3DPinCanvas(ctx: CanvasRenderingContext2D, opts: Pin3DCanvasOptions): void {
  const sf = opts.scaleFactor ?? 1;
  const s = opts.size * 1.15;
  const pitchRad = ((opts.pitchDeg ?? 0) * Math.PI) / 180;
  const groundSquash = Math.max(0.65, Math.cos(pitchRad));
  const { x, y, color, strokeColor, strokeWidth, label, labelColor } = opts;

  const r = s * 0.54;
  const cy = -s * 1.14;

  const tracePinTeardrop = () => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-s * 0.16, -s * 0.28, -r, cy + r * 0.62, -r, cy);
    ctx.arc(0, cy, r, Math.PI, 0, false);
    ctx.bezierCurveTo(r, cy + r * 0.62, s * 0.16, -s * 0.28, 0, 0);
    ctx.closePath();
  };

  ctx.save();
  ctx.translate(x, y);

  // 1. Soft neutral oval contact shadow directly beneath the pin tip
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, s * 0.12, s * 0.42, s * 0.15 * groundSquash, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 22, 18, 0.26)';
  ctx.fill();
  ctx.restore();

  // 2. Volumetric 3D teardrop body + crisp border + subtle elevation shadow
  ctx.save();
  ctx.shadowColor = 'rgba(12, 18, 14, 0.22)';
  ctx.shadowBlur = Math.max(3, s * 0.24);
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = Math.max(1.5, s * 0.08);

  tracePinTeardrop();
  const faceGrad = ctx.createRadialGradient(-r * 0.34, cy - r * 0.38, r * 0.08, 0, cy + r * 0.15, r * 1.55);
  faceGrad.addColorStop(0, mixHexColor(color, '#FFFFFF', 0.34));
  faceGrad.addColorStop(0.45, color);
  faceGrad.addColorStop(1, mixHexColor(color, '#08100B', 0.24));
  ctx.fillStyle = faceGrad;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = Math.max(2 * sf, strokeWidth);
  ctx.strokeStyle = strokeColor;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  // 3. Subtle 3D specular arc on upper-left dome
  ctx.save();
  tracePinTeardrop();
  ctx.clip();
  ctx.beginPath();
  ctx.arc(0, cy, r * 0.84, Math.PI * 1.08, Math.PI * 1.68, false);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = Math.max(1.2, s * 0.08);
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();

  // 4. Clean center dot with subtle 3D inner rim
  const holeR = r * 0.41;
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, cy, holeR, 0, Math.PI * 2);
  ctx.fillStyle = strokeColor;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, cy, holeR, Math.PI * 1.1, Math.PI * 1.9, false);
  ctx.strokeStyle = 'rgba(8, 16, 11, 0.16)';
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.stroke();
  ctx.restore();

  if (label && labelColor) {
    ctx.font = `600 ${Math.round(11 * sf)}px "Space Grotesk", "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = Math.max(2, 2.5 * sf);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.strokeText(label, 0, 17 * sf);
    ctx.fillStyle = labelColor;
    ctx.fillText(label, 0, 17 * sf);
  }

  ctx.restore();
}

export function drawArrowCanvas(
  ctx: CanvasRenderingContext2D,
  tip: Pt2,
  from: Pt2,
  style: ArrowHeadStyle,
  color: string,
  strokeWidth: number
): void {
  if (style === 'none') return;
  const angle = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
  const size = Math.max(7, strokeWidth * 3.1);

  ctx.save();
  ctx.translate(tip[0], tip[1]);
  ctx.rotate(angle);
  ctx.setLineDash([]);

  if (style === 'dot') {
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(3, strokeWidth * 1.35), 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  } else if (style === 'triangle') {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-size * 1.15, -size * 0.55);
    ctx.lineTo(-size * 0.88, 0);
    ctx.lineTo(-size * 1.15, size * 0.55);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  } else if (style === 'open') {
    ctx.beginPath();
    ctx.moveTo(-size, -size * 0.55);
    ctx.lineTo(0, 0);
    ctx.lineTo(-size, size * 0.55);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, strokeWidth);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  ctx.restore();
}

export function arrowHeadToSvg(
  tip: Pt2,
  from: Pt2,
  style: ArrowHeadStyle,
  color: string,
  strokeWidth: number
): string {
  if (style === 'none') return '';
  const angleDeg = (Math.atan2(tip[1] - from[1], tip[0] - from[0]) * 180) / Math.PI;
  const size = Math.max(7, strokeWidth * 3.1);
  const tx = tip[0].toFixed(1);
  const ty = tip[1].toFixed(1);

  if (style === 'dot') {
    const r = Math.max(3, strokeWidth * 1.35).toFixed(1);
    return `<circle cx="${tx}" cy="${ty}" r="${r}" fill="${color}"/>`;
  }
  if (style === 'triangle') {
    const d = `M0,0 L${(-size * 1.15).toFixed(1)},${(-size * 0.55).toFixed(1)} L${(-size * 0.88).toFixed(1)},0 L${(-size * 1.15).toFixed(1)},${(size * 0.55).toFixed(1)} Z`;
    return `<path d="${d}" fill="${color}" transform="translate(${tx},${ty}) rotate(${angleDeg.toFixed(1)})"/>`;
  }
  if (style === 'open') {
    const d = `M${(-size).toFixed(1)},${(-size * 0.55).toFixed(1)} L0,0 L${(-size).toFixed(1)},${(size * 0.55).toFixed(1)}`;
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${Math.max(1.5, strokeWidth).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" transform="translate(${tx},${ty}) rotate(${angleDeg.toFixed(1)})"/>`;
  }
  return '';
}

export function getAnnotationDisplayName(ann: MapAnnotation, index: number): string {
  const num = index + 1;
  if (ann.kind === 'ellipse') return `Ellipse #${num}`;
  if (ann.kind === 'rect') return `Rectangle #${num}`;
  if (ann.kind === 'polygon') return `Polygon #${num}`;
  if (ann.kind === 'star') return `Star #${num}`;
  if (ann.kind === 'pin') return ann.label ? `${ann.label} #${num}` : `Pin #${num}`;
  if (ann.kind === 'text') return `Text "${ann.text.slice(0, 14)}"`;
  if (ann.kind === 'path') {
    return ann.closed ? `Shape (${ann.points.length} pts)` : `Path (${ann.points.length} pts)`;
  }
  return `Layer #${num}`;
}
