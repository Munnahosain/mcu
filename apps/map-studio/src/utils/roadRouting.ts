export type RoadProfile = 'car' | 'bike' | 'foot';

export interface RoadStop {
  lon: number;
  lat: number;
}

const ENDPOINTS: Record<RoadProfile, string> = {
  car: 'https://routing.openstreetmap.de/routed-car',
  bike: 'https://routing.openstreetmap.de/routed-bike',
  foot: 'https://routing.openstreetmap.de/routed-foot',
};

/** Keeps long road geometries light: thins a polyline to at most `max` points. */
function thin(path: [number, number][], max: number): [number, number][] {
  if (path.length <= max) return path;
  const out: [number, number][] = [];
  const step = (path.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) out.push(path[Math.round(i * step)]);
  return out;
}

/**
 * Fetches a road-following polyline through the stops, in order.
 * Returns null when no road route could be found (offline, no road, service limit).
 */
export async function fetchRoadPath(
  stops: RoadStop[],
  profile: RoadProfile,
  signal?: AbortSignal
): Promise<[number, number][] | null> {
  if (stops.length < 2) return null;
  const coords = stops.map((s) => `${s.lon.toFixed(6)},${s.lat.toFixed(6)}`).join(';');
  const url = `${ENDPOINTS[profile]}/route/v1/driving/${coords}?overview=full&geometries=geojson&continue_straight=false`;
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      code?: string;
      routes?: { geometry?: { coordinates?: [number, number][] } }[];
    };
    const line = json.routes?.[0]?.geometry?.coordinates;
    if (json.code !== 'Ok' || !line || line.length < 2) return null;
    return thin(line, 2500);
  } catch {
    return null;
  }
}
