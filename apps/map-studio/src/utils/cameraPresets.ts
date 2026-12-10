import type {
  AnimatedPin,
  AnimatedRoute,
  AnimationEasing,
  CameraFollowClip,
  CameraKeyframe,
  MapViewport,
} from '../types/map';

export type CameraPresetKind =
  | 'fly-to-place'
  | 'follow-route'
  | 'pin-tour'
  | 'reveal-2d-3d'
  | 'orbit'
  | 'pull-back'
  | 'flyover'
  | 'push-in';

export interface CameraPresetInfo {
  kind: CameraPresetKind;
  label: string;
  hint: string;
}

export const CAMERA_PRESETS: CameraPresetInfo[] = [
  { kind: 'fly-to-place', label: 'Fly to place', hint: 'From a world view down to the target' },
  { kind: 'follow-route', label: 'Follow route', hint: 'Overview, then the camera rides the route and faces its direction' },
  { kind: 'pin-tour', label: 'Pin tour', hint: 'Visits every animated pin in order' },
  { kind: 'reveal-2d-3d', label: '2D → 3D reveal', hint: 'Top-down map tilts into a 3D view' },
  { kind: 'orbit', label: 'Orbit', hint: 'Full 360° turn around the target' },
  { kind: 'pull-back', label: 'Pull-back reveal', hint: 'Starts close and tilted, pulls back to a flat overview' },
  { kind: 'flyover', label: 'Top-down flyover', hint: 'Glides forward while tilting to a low angle' },
  { kind: 'push-in', label: 'Slow push-in', hint: 'Gentle zoom in with a slight drift' },
];

export interface CameraPresetContext {
  duration: number;
  /** The map's current camera. */
  cam: MapViewport;
  routes: AnimatedRoute[];
  pins: AnimatedPin[];
  /** 'view' (current map view), 'route:<id>' or 'pin:<id>'. */
  target: string;
}

export interface CameraPresetResult {
  keyframes: CameraKeyframe[];
  followClips: CameraFollowClip[];
}

/** Why a preset cannot run with the current project, or null when it can. */
export function presetBlockedReason(kind: CameraPresetKind, ctx: Pick<CameraPresetContext, 'routes' | 'pins'>): string | null {
  if (kind === 'follow-route' && ctx.routes.length === 0) return 'Add a route first';
  if (kind === 'pin-tour' && ctx.pins.length < 2) return 'Add at least two animated pins first';
  return null;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const r2 = (v: number) => Math.round(v * 100) / 100;
const MAX_ZOOM = 18.5;

/** Center and zoom that roughly fit the given points in view. */
export function fitPoints(points: [number, number][], fallbackZoom = 4): { lon: number; lat: number; zoom: number } {
  if (points.length === 0) return { lon: 0, lat: 0, zoom: fallbackZoom };
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  // Unwrap longitudes around the first point so routes crossing the antimeridian stay compact.
  const base = points[0][0];
  for (const [lon, lat] of points) {
    const l = base + (((lon - base + 540) % 360) - 180);
    minLon = Math.min(minLon, l);
    maxLon = Math.max(maxLon, l);
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
  }
  const lonSpan = Math.max(maxLon - minLon, 0.0005);
  const latSpan = Math.max((maxLat - minLat) * 1.5, 0.0005);
  const span = Math.max(lonSpan, latSpan);
  return {
    lon: (minLon + maxLon) / 2,
    lat: (minLat + maxLat) / 2,
    zoom: clamp(Math.log2(492 / span) - 0.4, 0.8, 16),
  };
}

function resolveBase(ctx: CameraPresetContext): { lon: number; lat: number; zoom: number } {
  const [type, id] = ctx.target.split(':');
  if (type === 'pin') {
    const pin = ctx.pins.find((p) => p.id === id);
    if (pin) return { lon: pin.lon, lat: pin.lat, zoom: Math.max(ctx.cam.zoom, 11) };
  }
  if (type === 'route') {
    const rt = ctx.routes.find((r) => r.id === id);
    if (rt && rt.waypoints.length > 0) return fitPoints(rt.waypoints.map((w) => [w.lon, w.lat]));
  }
  return { lon: ctx.cam.centerLon, lat: ctx.cam.centerLat, zoom: ctx.cam.zoom };
}

export function buildCameraPreset(kind: CameraPresetKind, ctx: CameraPresetContext, stamp = Date.now()): CameraPresetResult {
  const D = Math.max(4, ctx.duration);
  const base = resolveBase(ctx);
  let n = 0;
  const kf = (
    time: number,
    c: { lon: number; lat: number; zoom: number; pitch: number; bearing: number },
    easing: AnimationEasing,
    viewEasing?: AnimationEasing
  ): CameraKeyframe => ({
    id: `kf-${stamp}-${++n}`,
    time: r2(clamp(time, 0, D)),
    centerLon: c.lon,
    centerLat: clamp(c.lat, -85, 85),
    zoom: r2(clamp(c.zoom, 0.6, MAX_ZOOM)),
    pitch: Math.round(clamp(c.pitch, 0, 85)),
    bearing: Math.round(c.bearing),
    easing,
    ...(viewEasing ? { viewEasing } : {}),
  });
  const at = (pitch: number, bearing: number, zoom = base.zoom, lon = base.lon, lat = base.lat) => ({
    lon,
    lat,
    zoom,
    pitch,
    bearing,
  });
  const none: CameraFollowClip[] = [];

  switch (kind) {
    case 'fly-to-place': {
      const startLon = base.lon - 30;
      const startLat = clamp(base.lat * 0.35, -45, 45);
      const midT = 0.65;
      const dest = at(Math.max(45, ctx.cam.pitch), ctx.cam.bearing - 18);
      return {
        keyframes: [
          kf(0, at(0, 0, 1.8, startLon, startLat), 'easeInOutCubic'),
          kf(
            D * 0.45,
            at(10, -6, Math.max(2.8, base.zoom * 0.45), startLon + (base.lon - startLon) * midT, startLat + (base.lat - startLat) * midT),
            'easeInOutCubic'
          ),
          kf(D, dest, 'easeInOutCubic', 'easeOutCubic'),
        ],
        followClips: none,
      };
    }

    case 'follow-route': {
      const [, id] = ctx.target.split(':');
      const route = ctx.routes.find((r) => r.id === id) ?? ctx.routes[0];
      const over = fitPoints(route.waypoints.map((w) => [w.lon, w.lat]));
      const start = clamp(route.startTime, 0, D - 1);
      const end = clamp(route.endTime + 0.6, start + 1, D);
      const followZoom = clamp(over.zoom + 2.5, 4, 15);
      return {
        keyframes: [
          kf(0, at(0, 0, over.zoom - 0.2, over.lon, over.lat), 'easeInOutCubic'),
          kf(D, at(0, 0, over.zoom - 0.2, over.lon, over.lat), 'easeInOutCubic'),
        ],
        followClips: [
          {
            id: `follow-${stamp}`,
            targetType: 'route',
            targetId: route.id,
            startTime: r2(start),
            endTime: r2(end),
            zoom: r2(followZoom),
            pitch: 50,
            bearing: null,
            autoBearing: true,
            blend: r2(Math.min(1.2, (end - start) / 3)),
          },
        ],
      };
    }

    case 'pin-tour': {
      const sorted = [...ctx.pins].sort((a, b) => a.startTime - b.startTime);
      const over = fitPoints(sorted.map((p) => [p.lon, p.lat]));
      const start = clamp(sorted[0].startTime - 1, 0, D - 1);
      const end = clamp(sorted[sorted.length - 1].startTime + 2.5, start + 1, D);
      return {
        keyframes: [
          kf(0, at(0, 0, over.zoom - 0.2, over.lon, over.lat), 'easeInOutCubic'),
          kf(D, at(0, 0, over.zoom - 0.2, over.lon, over.lat), 'easeInOutCubic'),
        ],
        followClips: [
          {
            id: `follow-${stamp}`,
            targetType: 'pin-tour',
            targetId: '',
            startTime: r2(start),
            endTime: r2(end),
            zoom: r2(clamp(over.zoom + 2, 3, 14)),
            pitch: 45,
            bearing: null,
            autoBearing: true,
            blend: r2(Math.min(1.2, (end - start) / 4)),
          },
        ],
      };
    }

    case 'reveal-2d-3d':
      return {
        keyframes: [
          kf(0, at(0, 0, base.zoom - 0.3), 'easeInOutCubic'),
          kf(D * 0.15, at(0, 0, base.zoom - 0.3), 'easeInOutCubic'),
          kf(D, at(60, -28, base.zoom + 1), 'easeInOutCubic', 'easeOutCubic'),
        ],
        followClips: none,
      };

    case 'orbit': {
      const pitch = Math.max(45, ctx.cam.pitch);
      const b0 = ctx.target === 'view' ? ctx.cam.bearing : 0;
      return {
        keyframes: [0, 1, 2, 3].map((i) => kf((D * i) / 3, at(pitch, b0 + 120 * i), 'linear')),
        followClips: none,
      };
    }

    case 'pull-back':
      return {
        keyframes: [
          kf(0, at(55, -20, Math.min(MAX_ZOOM, base.zoom + 2.5)), 'easeOutCubic', 'easeInOutCubic'),
          kf(D, at(0, 0, Math.max(0.8, base.zoom - 1.5)), 'easeOutCubic', 'easeInOutCubic'),
        ],
        followClips: none,
      };

    case 'flyover': {
      const shift = (360 / Math.pow(2, base.zoom)) * 1.1;
      return {
        keyframes: [
          kf(0, at(0, 0, base.zoom), 'easeInOutCubic'),
          kf(D * 0.5, at(40, 0, base.zoom + 0.5, base.lon, base.lat + shift * 0.45), 'easeInOutCubic', 'easeInOutCubic'),
          kf(D, at(68, 0, base.zoom + 1, base.lon, base.lat + shift), 'easeInOutCubic', 'easeInOutCubic'),
        ],
        followClips: none,
      };
    }

    case 'push-in':
    default:
      return {
        keyframes: [
          kf(0, at(ctx.cam.pitch, ctx.cam.bearing), 'easeInOutCubic'),
          kf(D, at(Math.min(85, ctx.cam.pitch + 8), ctx.cam.bearing + 6, base.zoom + 1.4), 'easeInOutCubic'),
        ],
        followClips: none,
      };
  }
}
