import type { WorldCountryFeature } from '../types/map';

export type RegionSetId = 'world' | 'bd-adm1' | 'bd-adm2' | 'bd-adm3';

export const REGION_SETS: { id: RegionSetId; label: string; count?: number }[] = [
  { id: 'world', label: 'World countries' },
  { id: 'bd-adm1', label: 'Bangladesh divisions', count: 8 },
  { id: 'bd-adm2', label: 'Bangladesh districts', count: 64 },
  { id: 'bd-adm3', label: 'Bangladesh upazilas', count: 544 },
];

/** [west, south, east, north] of Bangladesh, used to frame the map when a Bangladesh set is chosen. */
export const BANGLADESH_BOUNDS: [number, number, number, number] = [88.0, 20.55, 92.7, 26.65];

interface RawRegion {
  n: string;
  p: [number, number][][][];
  a?: string[];
  i?: string;
}

const cache = new Map<RegionSetId, WorldCountryFeature[]>();

function ringCentroid(ring: [number, number][]): [number, number] {
  let sx = 0;
  let sy = 0;
  for (const [x, y] of ring) {
    sx += x;
    sy += y;
  }
  return [sx / ring.length, sy / ring.length];
}

/** Loads a Bangladesh boundary set (geoBoundaries, CC BY 4.0) the first time it is needed. */
export async function loadRegionSet(id: RegionSetId): Promise<WorldCountryFeature[]> {
  const hit = cache.get(id);
  if (hit) return hit;
  const level = id.slice(-1);
  const res = await fetch(`${import.meta.env.BASE_URL}studio-assets/data/bd-adm${level}.json`);
  if (!res.ok) throw new Error('Could not load the boundary data.');
  const raw = (await res.json()) as RawRegion[];
  const out: WorldCountryFeature[] = raw.map((r, idx) => {
    let biggest = r.p[0]?.[0] ?? [];
    for (const poly of r.p) if ((poly[0]?.length ?? 0) > biggest.length) biggest = poly[0];
    return {
      a3: `BD${level}-${idx + 1}`,
      iso2: r.i,
      name: r.n,
      aliases: r.a,
      polygons: r.p,
      centroid: biggest.length ? ringCentroid(biggest) : [90.3, 23.7],
    };
  });
  cache.set(id, out);
  return out;
}

/** Deterministic demo values so "Load sample" works for every region set. */
export function sampleCsvForRegions(regions: WorldCountryFeature[]): string {
  const lines = ['name,value'];
  for (const r of regions) {
    let h = 0;
    for (let i = 0; i < r.name.length; i++) h = (h * 31 + r.name.charCodeAt(i)) % 997;
    lines.push(`"${r.name.replace(/"/g, '""')}",${10 + (h % 90)}`);
  }
  return lines.join('\n');
}
