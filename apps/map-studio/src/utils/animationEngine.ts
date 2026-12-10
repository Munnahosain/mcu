import type { Map as MapLibreMap } from 'maplibre-gl';
import type {
  AnimatedPin,
  AnimatedRoute,
  AnimationEasing,
  AnimationProjectState,
  CameraFollowClip,
  CameraKeyframe,
  MapViewport,
  TravellerIconType,
  WorldCountryFeature,
} from '../types/map';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function applyEasing(name: AnimationEasing, t: number): number {
  const u = clamp(t, 0, 1);
  switch (name) {
    case 'linear':
      return u;
    case 'easeOutCubic':
      return 1 - Math.pow(1 - u, 3);
    case 'easeOutExpo':
      return u === 1 ? 1 : 1 - Math.pow(2, -10 * u);
    case 'easeInOutCubic':
    default:
      return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = ((b - a + 540) % 360) - 180;
  return a + diff * t;
}

function pointInRing(lon: number, lat: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    if (Math.abs(xi - xj) > 180) continue;
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function hitTestWorldCountry(
  lon: number,
  lat: number,
  countries: WorldCountryFeature[]
): WorldCountryFeature | null {
  for (const c of countries) {
    for (const poly of c.polygons) {
      if (poly.length > 0 && pointInRing(lon, lat, poly[0])) {
        let inHole = false;
        for (let h = 1; h < poly.length; h++) {
          if (pointInRing(lon, lat, poly[h])) {
            inHole = true;
            break;
          }
        }
        if (!inHole) return c;
      }
    }
  }
  return null;
}

export function evaluateCameraAtTime(
  keyframes: CameraKeyframe[],
  timeSec: number,
  fallback: MapViewport
): MapViewport {
  if (!keyframes || keyframes.length === 0) return fallback;
  const sorted = [...keyframes].sort((a, b) => a.time - b.time);

  if (timeSec <= sorted[0].time) {
    const k = sorted[0];
    return {
      centerLon: k.centerLon,
      centerLat: k.centerLat,
      zoom: k.zoom,
      pitch: k.pitch,
      bearing: k.bearing,
    };
  }
  const last = sorted[sorted.length - 1];
  if (timeSec >= last.time) {
    return {
      centerLon: last.centerLon,
      centerLat: last.centerLat,
      zoom: last.zoom,
      pitch: last.pitch,
      bearing: last.bearing,
    };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const k0 = sorted[i];
    const k1 = sorted[i + 1];
    if (timeSec >= k0.time && timeSec <= k1.time) {
      const span = Math.max(0.0001, k1.time - k0.time);
      const raw = (timeSec - k0.time) / span;
      const u = applyEasing(k1.easing || 'easeInOutCubic', raw);
      const uView = k1.viewEasing ? applyEasing(k1.viewEasing, raw) : u;
      return {
        centerLon: lerpAngle(k0.centerLon, k1.centerLon, u),
        centerLat: lerp(k0.centerLat, k1.centerLat, u),
        zoom: lerp(k0.zoom, k1.zoom, u),
        pitch: lerp(k0.pitch, k1.pitch, uView),
        bearing: lerpAngle(k0.bearing, k1.bearing, uView),
      };
    }
  }
  return fallback;
}

function interpolateGreatCircle(
  p1: [number, number],
  p2: [number, number],
  t: number
): [number, number] {
  const lon1 = p1[0] * DEG2RAD;
  const lat1 = p1[1] * DEG2RAD;
  const lon2 = p2[0] * DEG2RAD;
  const lat2 = p2[1] * DEG2RAD;

  const x1 = Math.cos(lat1) * Math.cos(lon1);
  const y1 = Math.cos(lat1) * Math.sin(lon1);
  const z1 = Math.sin(lat1);

  const x2 = Math.cos(lat2) * Math.cos(lon2);
  const y2 = Math.cos(lat2) * Math.sin(lon2);
  const z2 = Math.sin(lat2);

  const dot = clamp(x1 * x2 + y1 * y2 + z1 * z2, -1, 1);
  const omega = Math.acos(dot);
  if (omega < 1e-6) return [p1[0], p1[1]];

  const sinOmega = Math.sin(omega);
  const a = Math.sin((1 - t) * omega) / sinOmega;
  const b = Math.sin(t * omega) / sinOmega;

  const x = a * x1 + b * x2;
  const y = a * y1 + b * y2;
  const z = a * z1 + b * z2;

  return [
    Math.atan2(y, x) * RAD2DEG,
    Math.atan2(z, Math.hypot(x, y)) * RAD2DEG,
  ];
}

function sampleRouteWaypoints(
  waypoints: { lon: number; lat: number }[],
  segmentsPerLeg = 42
): [number, number][] {
  if (waypoints.length < 2) return [];
  const out: [number, number][] = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a: [number, number] = [waypoints[i].lon, waypoints[i].lat];
    const b: [number, number] = [waypoints[i + 1].lon, waypoints[i + 1].lat];
    for (let s = 0; s <= segmentsPerLeg; s++) {
      if (i > 0 && s === 0) continue;
      out.push(interpolateGreatCircle(a, b, s / segmentsPerLeg));
    }
  }
  return out;
}

const ROUTE_SEGMENTS = 42;

/** The polyline a route travels along: road geometry when present, else great-circle legs. */
function routeSamples(rt: AnimatedRoute): [number, number][] {
  if (rt.roadPath && rt.roadPath.length >= 2) return rt.roadPath;
  return sampleRouteWaypoints(rt.waypoints, ROUTE_SEGMENTS);
}

/** Fraction (0..1) along the road path where each waypoint sits (nearest path vertex). */
function waypointFractions(rt: AnimatedRoute, samples: [number, number][]): number[] {
  let last = 0;
  return rt.waypoints.map((w, i) => {
    if (i === 0) return 0;
    if (i === rt.waypoints.length - 1) return 1;
    let best = last;
    let bestD = Infinity;
    for (let k = last; k < samples.length; k++) {
      const d = (samples[k][0] - w.lon) ** 2 + (samples[k][1] - w.lat) ** 2;
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    last = best;
    return best / (samples.length - 1);
  });
}

/** Screen-space lift for flight-style arcs: 0 at both ends of a leg, highest in the middle. */
function arcLift(sampleIdx: number, arc: number, legPx: number): number {
  if (!arc || sampleIdx <= 0) return 0;
  const k = ((sampleIdx - 1) % ROUTE_SEGMENTS) + 1;
  return Math.sin((k / ROUTE_SEGMENTS) * Math.PI) * arc * legPx * 0.28;
}

/** Position of the route's traveller (lon/lat) at a given time, or null before it starts. */
export function routeHeadLonLat(rt: AnimatedRoute, timeSec: number): [number, number] | null {
  if (rt.waypoints.length < 2 || timeSec < rt.startTime) return null;
  const span = Math.max(0.1, rt.endTime - rt.startTime);
  const progress = applyEasing(rt.easing || 'easeInOutCubic', (timeSec - rt.startTime) / span);
  const samples = routeSamples(rt);
  const f = progress * (samples.length - 1);
  const i = Math.min(samples.length - 2, Math.floor(f));
  const a = samples[i];
  const b = samples[i + 1];
  return [lerp(a[0], b[0], f - i), lerp(a[1], b[1], f - i)];
}

/** Moves the camera center onto the active followCamera route (smoothly blended in and out). */
export function applyRouteFollow(cam: MapViewport, routes: AnimatedRoute[], timeSec: number): MapViewport {
  for (const rt of routes) {
    if (!rt.followCamera) continue;
    const head = routeHeadLonLat(rt, timeSec);
    if (!head || timeSec > rt.endTime + 0.6) continue;
    const blendIn = clamp((timeSec - rt.startTime) / 0.8, 0, 1);
    const blendOut = clamp((rt.endTime + 0.6 - timeSec) / 0.6, 0, 1);
    const w = Math.min(blendIn, blendOut);
    return {
      ...cam,
      centerLon: lerp(cam.centerLon, head[0], w),
      centerLat: lerp(cam.centerLat, head[1], w),
    };
  }
  return cam;
}

function hexToRgba(hex: string, alpha: number): string {
  if (!hex || !hex.startsWith('#')) return hex;
  let c = hex.slice(1);
  if (c.length === 3) c = c.split('').map((ch) => ch + ch).join('');
  const num = parseInt(c, 16);
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
}

const AMBIENT_DUST = Array.from({ length: 48 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898) * 43758.5453;
  const s2 = Math.sin(i * 78.233) * 24634.6345;
  return {
    nx: s1 - Math.floor(s1),
    ny: s2 - Math.floor(s2),
    r: 0.7 + (i % 3) * 0.55,
    speed: 0.35 + (i % 4) * 0.2,
    phase: i * 0.9,
  };
});

function drawTravellerIcon(
  ctx: CanvasRenderingContext2D,
  icon: TravellerIconType,
  x: number,
  y: number,
  angle: number,
  size: number,
  color: string
) {
  if (icon === 'none') return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.2, size * 0.1);

  if (icon === 'dot') {
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (icon === 'arrow') {
    const s = size * 0.55;
    ctx.beginPath();
    ctx.moveTo(s, 0);
    ctx.lineTo(-s * 0.7, -s * 0.65);
    ctx.lineTo(-s * 0.3, 0);
    ctx.lineTo(-s * 0.7, s * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (icon === 'ship') {
    const s = size * 0.55;
    ctx.beginPath();
    ctx.moveTo(s, 0);
    ctx.lineTo(s * 0.25, -s * 0.45);
    ctx.lineTo(-s * 0.85, -s * 0.35);
    ctx.lineTo(-s * 0.85, s * 0.35);
    ctx.lineTo(s * 0.25, s * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    const s = size * 0.08;
    ctx.beginPath();
    ctx.moveTo(11 * s, 0);
    ctx.lineTo(4 * s, -1.8 * s);
    ctx.lineTo(-2 * s, -9.5 * s);
    ctx.lineTo(-4.5 * s, -9.5 * s);
    ctx.lineTo(-1 * s, -1.8 * s);
    ctx.lineTo(-7 * s, -1.5 * s);
    ctx.lineTo(-9.5 * s, -4.5 * s);
    ctx.lineTo(-11 * s, -4.5 * s);
    ctx.lineTo(-9.5 * s, 0);
    ctx.lineTo(-11 * s, 4.5 * s);
    ctx.lineTo(-9.5 * s, 4.5 * s);
    ctx.lineTo(-7 * s, 1.5 * s);
    ctx.lineTo(-1 * s, 1.8 * s);
    ctx.lineTo(-4.5 * s, 9.5 * s);
    ctx.lineTo(-2 * s, 9.5 * s);
    ctx.lineTo(4 * s, 1.8 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawAnimationOverlay(
  ctx: CanvasRenderingContext2D,
  map: MapLibreMap,
  width: number,
  height: number,
  animation: AnimationProjectState,
  timeSec: number,
  worldCountries: WorldCountryFeature[],
  textureImage: HTMLImageElement | null,
  scaleX = 1,
  scaleY = 1,
  offsetX = 0,
  offsetY = 0
): void {
  const sf = Math.min(width, height) / 720;
  const project = (lon: number, lat: number): [number, number] => {
    const pt = map.project([lon, lat]);
    return [pt.x * scaleX + offsetX, pt.y * scaleY + offsetY];
  };

  // 0. Subtle Ambient Particles when enabled
  if (animation.particles && (animation.routes.length > 0 || animation.keyframes.length > 0)) {
    ctx.save();
    for (const p of AMBIENT_DUST) {
      const px = offsetX + ((p.nx + timeSec * 0.008 * p.speed) % 1) * width;
      const py = offsetY + ((p.ny + timeSec * 0.004 * p.speed) % 1) * height;
      const alpha = 0.08 + 0.12 * (0.5 + 0.5 * Math.sin(timeSec * 1.4 + p.phase));
      ctx.fillStyle = `rgba(220, 235, 225, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px, py, p.r * sf, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 1. Country / Political Bloc Highlights
  if (animation.countryHighlights.length > 0 && worldCountries.length > 0) {
    const byCode = new Map<string, WorldCountryFeature>();
    for (const c of worldCountries) byCode.set(c.a3, c);

    for (const hl of animation.countryHighlights) {
      if (timeSec < hl.startTime) continue;
      if (hl.endTime != null && hl.endTime > hl.startTime && timeSec > hl.endTime) continue;

      const fade = Math.max(0.05, hl.fadeDuration);
      let alpha = applyEasing('easeOutCubic', clamp((timeSec - hl.startTime) / fade, 0, 1));
      if (hl.endTime != null && hl.endTime > hl.startTime && timeSec > hl.endTime - fade) {
        alpha *= 1 - applyEasing('easeInOutCubic', (timeSec - (hl.endTime - fade)) / fade);
      }
      if (alpha <= 0.01) continue;

      for (const code of hl.codes) {
        const feat = byCode.get(code);
        if (!feat) continue;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        for (const poly of feat.polygons) {
          for (const ring of poly) {
            let started = false;
            let prev: [number, number] | null = null;
            for (const [lon, lat] of ring) {
              const p = project(lon, lat);
              if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) > width * 0.45) {
                started = false;
              }
              if (!started) {
                ctx.moveTo(p[0], p[1]);
                started = true;
              } else {
                ctx.lineTo(p[0], p[1]);
              }
              prev = p;
            }
          }
        }

        if (hl.glow) {
          ctx.shadowColor = hl.color;
          ctx.shadowBlur = 16 * sf * alpha;
        }
        ctx.fillStyle = hexToRgba(hl.color, hl.fillOpacity);
        ctx.fill('evenodd');

        ctx.shadowBlur = 0;
        ctx.strokeStyle = hl.borderColor || '#FFFFFF';
        ctx.lineWidth = Math.max(1, 1.8 * sf);
        ctx.stroke();

        if (hl.showLabel) {
          const [lx, ly] = project(feat.centroid[0], feat.centroid[1]);
          const displayLabel =
            animation.labelLang === 'bn' ? feat.nameBn || feat.name : feat.name;
          ctx.font = `600 ${Math.round(13 * sf)}px "Space Grotesk", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = 3.5 * sf;
          ctx.strokeStyle = 'rgba(9, 16, 11, 0.85)';
          ctx.strokeText(displayLabel, lx, ly);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(displayLabel, lx, ly);
        }
        ctx.restore();
      }
    }
  }

  // 2. Animated Travel Routes
  for (const rt of animation.routes) {
    if (rt.waypoints.length < 2 || timeSec < rt.startTime) continue;
    const span = Math.max(0.1, rt.endTime - rt.startTime);
    const progress = applyEasing(rt.easing || 'easeInOutCubic', (timeSec - rt.startTime) / span);
    if (progress <= 0.002) continue;

    const samples = routeSamples(rt);
    const isRoad = !!(rt.roadPath && rt.roadPath.length >= 2);
    const wpFracs = isRoad ? waypointFractions(rt, samples) : null;
    const maxIdx = Math.floor(progress * (samples.length - 1));
    const frac = progress * (samples.length - 1) - maxIdx;
    const pts: [number, number][] = [];
    const arc = isRoad ? 0 : rt.arc ?? 0;
    // Screen length of the leg a sample belongs to, used to scale the arc height.
    const legPxAt = (idx: number) => {
      const leg = Math.floor(Math.max(0, idx - 1) / ROUTE_SEGMENTS);
      const a = rt.waypoints[Math.min(leg, rt.waypoints.length - 2)];
      const b = rt.waypoints[Math.min(leg + 1, rt.waypoints.length - 1)];
      const pa = project(a.lon, a.lat);
      const pb = project(b.lon, b.lat);
      return Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
    };
    const place = (lon: number, lat: number, idx: number): [number, number] => {
      const p = project(lon, lat);
      return arc ? [p[0], p[1] - arcLift(idx, arc, legPxAt(idx))] : p;
    };

    for (let i = 0; i <= maxIdx; i++) {
      pts.push(place(samples[i][0], samples[i][1], i));
    }
    if (maxIdx < samples.length - 1 && frac > 0) {
      const a = samples[maxIdx];
      const b = samples[maxIdx + 1];
      pts.push(place(lerp(a[0], b[0], frac), lerp(a[1], b[1], frac), maxIdx + frac));
    }
    if (pts.length < 2) continue;

    ctx.save();
    ctx.strokeStyle = rt.color;
    ctx.lineWidth = Math.max(1.5, rt.width * sf);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (rt.glow) {
      ctx.shadowColor = rt.color;
      ctx.shadowBlur = 12 * sf;
    }
    if (rt.dashStyle === 'dashed') ctx.setLineDash([10 * sf, 6 * sf]);
    else if (rt.dashStyle === 'dotted') ctx.setLineDash([2.5 * sf, 6 * sf]);

    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      if (Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) > width * 0.45) {
        ctx.moveTo(pts[i][0], pts[i][1]);
      } else {
        ctx.lineTo(pts[i][0], pts[i][1]);
      }
    }
    ctx.stroke();
    ctx.restore();

    // Particle Sparkle Trail behind active traveller
    if (animation.particles && progress > 0.02 && progress < 0.995) {
      for (let k = 1; k <= 9; k++) {
        const idx = Math.max(0, pts.length - 1 - k * 2);
        const tp = pts[idx];
        const jx = Math.sin(timeSec * 9 + k * 2.1) * 3.5 * sf;
        const jy = Math.cos(timeSec * 8 + k * 1.7) * 3.5 * sf;
        ctx.save();
        ctx.fillStyle = hexToRgba('#FFFFFF', Math.max(0, 0.7 - k * 0.07));
        ctx.beginPath();
        ctx.arc(tp[0] + jx, tp[1] + jy, Math.max(0.8, (2.8 - k * 0.22) * sf), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Waypoint markers
    for (let wi = 0; wi < rt.waypoints.length; wi++) {
      const wpT = wpFracs ? wpFracs[wi] : wi / (rt.waypoints.length - 1);
      if (progress + 0.01 < wpT) continue;
      const [wx, wy] = project(rt.waypoints[wi].lon, rt.waypoints[wi].lat);
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = rt.color;
      ctx.lineWidth = 2.2 * sf;
      ctx.beginPath();
      ctx.arc(wx, wy, 4.5 * sf, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Moving Traveller Icon
    const head = pts[pts.length - 1];
    const prev = pts[Math.max(0, pts.length - 3)];
    const angle = Math.atan2(head[1] - prev[1], head[0] - prev[0]);
    drawTravellerIcon(ctx, rt.icon, head[0], head[1], angle, 22 * sf, rt.color);
  }

  // 3. Animated Pins & Callouts
  for (const pin of animation.animatedPins) {
    if (timeSec < pin.startTime) continue;
    if (pin.endTime != null && pin.endTime > pin.startTime && timeSec > pin.endTime) continue;

    const raw = clamp((timeSec - pin.startTime) / 0.42, 0, 1);
    const pop = raw === 1 ? 1 : 1 - Math.pow(2, -10 * raw) * Math.cos(raw * Math.PI * 2.5);
    const [px, py] = project(pin.lon, pin.lat);

    ctx.save();
    ctx.translate(px, py);

    if (pin.style === 'pulse') {
      const wave = ((timeSec - pin.startTime) * 1.1) % 1;
      ctx.strokeStyle = hexToRgba(pin.color, (1 - wave) * 0.75);
      ctx.lineWidth = 2 * sf;
      ctx.beginPath();
      ctx.arc(0, 0, (7 + wave * 22) * sf * pop, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = pin.color;
      ctx.beginPath();
      ctx.arc(0, 0, 5.5 * sf * pop, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.8 * sf;
      ctx.stroke();
    } else if (pin.style === 'teardrop') {
      ctx.scale(sf * pop, sf * pop);
      ctx.fillStyle = pin.color;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-11, -14, -12, -26, 0, -26);
      ctx.bezierCurveTo(12, -26, 11, -14, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, -17, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (pin.label) {
      const fSize = Math.round((pin.fontSize || 14) * sf);
      const sSize = Math.round(fSize * 0.78);

      if (pin.style === 'callout') {
        ctx.font = `600 ${fSize}px "Space Grotesk", sans-serif`;
        const tw = ctx.measureText(pin.label).width;
        ctx.font = `400 ${sSize}px "Space Mono", monospace`;
        const sw = pin.subtitle ? ctx.measureText(pin.subtitle).width : 0;

        const padX = 10 * sf;
        const padY = 6 * sf;
        const boxW = Math.max(tw, sw) + padX * 2;
        const boxH = (pin.subtitle ? fSize + sSize + 5 * sf : fSize) + padY * 2;
        const ox = 14 * sf;
        const oy = -28 * sf - boxH;

        ctx.strokeStyle = pin.color;
        ctx.lineWidth = 1.8 * sf;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(ox * 0.7, oy + boxH);
        ctx.lineTo(ox, oy + boxH * 0.5);
        ctx.stroke();

        ctx.fillStyle = pin.color;
        ctx.beginPath();
        ctx.arc(0, 0, 4 * sf, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = clamp(pop, 0, 1);
        ctx.fillStyle = 'rgba(14, 21, 16, 0.92)';
        ctx.strokeStyle = pin.color;
        ctx.lineWidth = 1.5 * sf;
        ctx.beginPath();
        ctx.roundRect(ox, oy, boxW, boxH, 6 * sf);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#DCE5DC';
        ctx.font = `600 ${fSize}px "Space Grotesk", sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(pin.label, ox + padX, oy + padY);

        if (pin.subtitle) {
          ctx.fillStyle = pin.color;
          ctx.font = `400 ${sSize}px "Space Mono", monospace`;
          ctx.fillText(pin.subtitle, ox + padX, oy + padY + fSize + 3 * sf);
        }
      } else {
        const ly = pin.style === 'teardrop' ? -32 * sf * pop : -12 * sf;
        ctx.globalAlpha = clamp(pop, 0, 1);
        ctx.font = `600 ${fSize}px "Space Grotesk", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.lineWidth = 3.5 * sf;
        ctx.strokeStyle = 'rgba(9, 16, 11, 0.9)';
        ctx.strokeText(pin.label, 0, ly);
        ctx.fillStyle = '#DCE5DC';
        ctx.fillText(pin.label, 0, ly);
      }
    }
    ctx.restore();
  }

  // 4. Studio Paper / Grain Texture Overlay
  if (textureImage && animation.texture.textureId !== 'none' && animation.texture.opacity > 0.005) {
    ctx.save();
    ctx.globalCompositeOperation = animation.texture.blendMode || 'overlay';
    ctx.globalAlpha = clamp(animation.texture.opacity, 0, 1);
    ctx.drawImage(textureImage, offsetX, offsetY, width, height);
    ctx.restore();
  }

  // 5. Cinematic Vignette Pass
  if (animation.vignette > 0.01) {
    ctx.save();
    const cx = offsetX + width * 0.5;
    const cy = offsetY + height * 0.5;
    const rad = Math.hypot(width, height) * 0.58;
    const g = ctx.createRadialGradient(cx, cy, rad * 0.42, cx, cy, rad);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${clamp(animation.vignette, 0, 0.85)})`);
    ctx.fillStyle = g;
    ctx.fillRect(offsetX, offsetY, width, height);
    ctx.restore();
  }
}

function smoothstep(u: number): number {
  const x = clamp(u, 0, 1);
  return x * x * (3 - 2 * x);
}

/** Compass heading (0 = north, clockwise) from point a to point b. */
function headingDeg(a: [number, number], b: [number, number]): number {
  const dLon = ((b[0] - a[0] + 540) % 360) - 180;
  const dx = dLon * Math.cos(((a[1] + b[1]) / 2) * DEG2RAD);
  const dy = b[1] - a[1];
  return (Math.atan2(dx, dy) * RAD2DEG + 360) % 360;
}

/** Averages several headings (as unit vectors) so sharp waypoint turns do not snap the camera. */
function averageHeading(headings: number[]): number | null {
  if (headings.length === 0) return null;
  let sx = 0;
  let sy = 0;
  for (const h of headings) {
    sx += Math.sin(h * DEG2RAD);
    sy += Math.cos(h * DEG2RAD);
  }
  if (Math.hypot(sx, sy) < 1e-6) return headings[0];
  return (Math.atan2(sx, sy) * RAD2DEG + 360) % 360;
}

const HEADING_LOOKAHEADS = [0.4, 1.0, 1.8];

/** Direction of travel of a route's traveller at time t, looking a little ahead (or back at the end). */
function routeHeadingAt(rt: AnimatedRoute, timeSec: number): number | null {
  const here = routeHeadLonLat(rt, timeSec);
  if (!here) return null;
  const hs: number[] = [];
  for (const off of HEADING_LOOKAHEADS) {
    const ahead = routeHeadLonLat(rt, Math.min(timeSec + off, rt.endTime));
    if (ahead && Math.hypot(ahead[0] - here[0], ahead[1] - here[1]) > 1e-7) hs.push(headingDeg(here, ahead));
  }
  if (hs.length === 0) {
    const back = routeHeadLonLat(rt, Math.max(rt.startTime, timeSec - HEADING_LOOKAHEADS[1]));
    if (back && Math.hypot(here[0] - back[0], here[1] - back[1]) > 1e-7) hs.push(headingDeg(back, here));
  }
  return averageHeading(hs);
}

interface FollowTarget {
  pos: [number, number];
  heading: number | null;
}

/**
 * Where a pin tour's camera is at time t: holds on a pin, then glides to the next just before it appears.
 * The heading holds the direction the camera arrived from and turns toward the next leg during the glide,
 * so the rotation never jumps when the tour moves on to the next pin.
 */
function pinTourAt(pins: AnimatedPin[], timeSec: number): FollowTarget | null {
  if (pins.length === 0) return null;
  const sorted = [...pins].sort((a, b) => a.startTime - b.startTime);
  const pos = (p: AnimatedPin): [number, number] => [p.lon, p.lat];
  const leg = (i: number): number | null =>
    i >= 0 && i < sorted.length - 1 ? headingDeg(pos(sorted[i]), pos(sorted[i + 1])) : null;
  let i = -1;
  for (let k = 0; k < sorted.length; k++) if (sorted[k].startTime <= timeSec) i = k;
  if (i === -1) return { pos: pos(sorted[0]), heading: leg(0) };
  const cur = sorted[i];
  const arrival = leg(i - 1) ?? leg(i);
  if (i === sorted.length - 1) return { pos: pos(cur), heading: arrival };
  const next = sorted[i + 1];
  const travel = Math.max(0.2, Math.min(1.4, (next.startTime - cur.startTime) * 0.6));
  const travelStart = next.startTime - travel;
  const outgoing = leg(i);
  if (timeSec <= travelStart) return { pos: pos(cur), heading: arrival };
  const u = smoothstep((timeSec - travelStart) / travel);
  return {
    pos: [lerpAngle(cur.lon, next.lon, u), lerp(cur.lat, next.lat, u)],
    heading: arrival != null && outgoing != null ? lerpAngle(arrival, outgoing, u) : outgoing ?? arrival,
  };
}

function followTargetAt(animation: AnimationProjectState, clip: CameraFollowClip, timeSec: number): FollowTarget | null {
  if (clip.targetType === 'route') {
    const rt = animation.routes.find((r) => r.id === clip.targetId);
    if (!rt) return null;
    const head = routeHeadLonLat(rt, timeSec);
    if (head) return { pos: head, heading: routeHeadingAt(rt, timeSec) };
    const w0 = rt.waypoints[0];
    return w0 ? { pos: [w0.lon, w0.lat], heading: null } : null;
  }
  if (clip.targetType === 'pin') {
    const pin = animation.animatedPins.find((p) => p.id === clip.targetId);
    return pin ? { pos: [pin.lon, pin.lat], heading: null } : null;
  }
  return pinTourAt(animation.animatedPins, timeSec);
}

/** Blends the camera onto every follow clip that is active at time t (later clips win). */
export function applyFollowClips(cam: MapViewport, animation: AnimationProjectState, timeSec: number): MapViewport {
  const clips = animation.followClips;
  if (!clips || clips.length === 0) return cam;
  const active = clips
    .filter((c) => timeSec >= c.startTime && timeSec <= c.endTime)
    .sort((a, b) => a.startTime - b.startTime);
  let out = cam;
  for (const clip of active) {
    const target = followTargetAt(animation, clip, timeSec);
    if (!target) continue;
    const span = Math.max(0.0001, clip.endTime - clip.startTime);
    const blend = clamp(clip.blend, 0, span / 2);
    const w =
      blend <= 0
        ? 1
        : smoothstep(Math.min((timeSec - clip.startTime) / blend, (clip.endTime - timeSec) / blend));
    const bearingGoal =
      clip.autoBearing && target.heading != null ? target.heading : clip.bearing ?? out.bearing;
    out = {
      centerLon: lerpAngle(out.centerLon, target.pos[0], w),
      centerLat: lerp(out.centerLat, target.pos[1], w),
      zoom: lerp(out.zoom, clip.zoom ?? out.zoom, w),
      pitch: lerp(out.pitch, clip.pitch ?? out.pitch, w),
      bearing: lerpAngle(out.bearing, bearingGoal, w),
    };
  }
  return out;
}

/** Camera at time t: keyframes first, then legacy route follow, then follow clips on top. */
export function cameraAtTime(animation: AnimationProjectState, timeSec: number, fallback: MapViewport): MapViewport {
  const base = applyRouteFollow(
    evaluateCameraAtTime(animation.keyframes, timeSec, fallback),
    animation.routes,
    timeSec
  );
  return applyFollowClips(base, animation, timeSec);
}

export function hasCameraMotion(animation: AnimationProjectState): boolean {
  return (
    animation.keyframes.length > 0 ||
    (animation.followClips?.length ?? 0) > 0 ||
    animation.routes.some((r) => r.followCamera)
  );
}
