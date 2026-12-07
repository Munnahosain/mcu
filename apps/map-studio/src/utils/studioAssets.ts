import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type {
  GeoGroupEntry,
  SurfaceTextureMeta,
  WorldCountryFeature,
} from '../types/map';

let cachedCountries: WorldCountryFeature[] | null = null;
let cachedGroups: Record<string, GeoGroupEntry> | null = null;
let cachedTextures: SurfaceTextureMeta[] | null = null;
const textureImageCache = new Map<string, HTMLImageElement>();

function computeCentroid(rings: [number, number][][]): [number, number] {
  const outer = rings[0];
  if (!outer || outer.length === 0) return [0, 0];
  let sumX = 0;
  let sumY = 0;
  for (const [x, y] of outer) {
    sumX += x;
    sumY += y;
  }
  return [sumX / outer.length, sumY / outer.length];
}

export async function loadWorldCountries(): Promise<WorldCountryFeature[]> {
  if (cachedCountries) return cachedCountries;
  try {
    const res = await fetch(import.meta.env.BASE_URL + 'studio-assets/data/countries-world.json');
    if (!res.ok) return [];
    const topo = (await res.json()) as Topology<{ countries: GeometryCollection }>;
    const fc = feature(topo, topo.objects.countries);
    const out: WorldCountryFeature[] = [];

    for (const f of fc.features) {
      const props = (f.properties || {}) as Record<string, unknown>;
      const a3 = String(props.a3 || props.iso3 || '');
      const name = String(props.name || props.name_long || a3);
      if (!a3 || !f.geometry) continue;

      let polygons: [number, number][][][] = [];
      if (f.geometry.type === 'Polygon') {
        polygons = [f.geometry.coordinates as [number, number][][]];
      } else if (f.geometry.type === 'MultiPolygon') {
        polygons = f.geometry.coordinates as [number, number][][][];
      }
      if (polygons.length === 0) continue;

      const lx = typeof props.label_x === 'number' ? props.label_x : null;
      const ly = typeof props.label_y === 'number' ? props.label_y : null;
      const centroid: [number, number] =
        lx !== null && ly !== null ? [lx, ly] : computeCentroid(polygons[0]);

      out.push({
        a3,
        iso2: typeof props.iso2 === 'string' ? props.iso2 : undefined,
        name,
        nameLong: typeof props.name_long === 'string' ? props.name_long : undefined,
        nameBn: typeof props.n_bn === 'string' ? props.n_bn : undefined,
        polygons,
        centroid,
      });
    }
    cachedCountries = out;
    return out;
  } catch {
    return [];
  }
}

export async function loadGeoGroups(): Promise<Record<string, GeoGroupEntry>> {
  if (cachedGroups) return cachedGroups;
  try {
    const res = await fetch(import.meta.env.BASE_URL + 'studio-assets/data/groups.json');
    if (!res.ok) return {};
    const data = (await res.json()) as { groups?: Record<string, GeoGroupEntry> };
    cachedGroups = data.groups || {};
    return cachedGroups;
  } catch {
    return {};
  }
}

export async function loadSurfaceTextures(): Promise<SurfaceTextureMeta[]> {
  if (cachedTextures) return cachedTextures;
  try {
    const res = await fetch(import.meta.env.BASE_URL + 'studio-assets/textures/library.json');
    if (!res.ok) return [];
    const data = (await res.json()) as SurfaceTextureMeta[];
    cachedTextures = Array.isArray(data) ? data : [];
    return cachedTextures;
  } catch {
    return [];
  }
}

export function getCachedTextureImage(textureId: string): HTMLImageElement | null {
  if (!textureId || textureId === 'none') return null;
  return textureImageCache.get(textureId) ?? null;
}

export async function loadTextureImage(
  textureId: string,
  library: SurfaceTextureMeta[]
): Promise<HTMLImageElement | null> {
  if (!textureId || textureId === 'none') return null;
  const existing = textureImageCache.get(textureId);
  if (existing && existing.complete) return existing;

  const entry = library.find((t) => t.id === textureId);
  if (!entry) return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      textureImageCache.set(textureId, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = `${import.meta.env.BASE_URL}studio-assets/textures/${entry.file}`;
  });
}
