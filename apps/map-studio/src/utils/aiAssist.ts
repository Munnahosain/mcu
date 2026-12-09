import type { DataLayerConfig, DataRow, WorldCountryFeature } from '../types/map';
import { matchCountry } from './dataLayer';

export interface AiGroup {
  label: string;
  color: string;
  countries: string[];
}

export interface AiMapConfig {
  title: string;
  subtitle: string;
  groups: AiGroup[];
  view: 'fit' | 'world';
}

export interface AiMetadata {
  title: string;
  description: string;
  keywords: string[];
  category: string;
}

async function callAssist<T>(payload: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api/map-studio/assist', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  if (res.status === 404) throw new Error('The AI assistant is only available inside the Data Studio app.');
  let data: { success?: boolean; result?: T; error?: string } = {};
  try {
    data = await res.json();
  } catch {
    // fall through to the generic message
  }
  if (!res.ok || !data.success || !data.result) {
    if (res.status === 401) throw new Error('Sign in to the main app first, then try again.');
    throw new Error(data.error || 'The AI request failed. Please try again.');
  }
  return data.result;
}

export const requestMapConfig = (prompt: string) =>
  callAssist<AiMapConfig>({ task: 'configure', prompt });

export const requestMetadata = (context: Record<string, unknown>) =>
  callAssist<AiMetadata>({ task: 'metadata', context });

/** Turns the AI's color groups into category rows for the data layer. */
export function groupsToDataLayer(
  groups: AiGroup[],
  base: DataLayerConfig,
  countries: WorldCountryFeature[]
): { config: DataLayerConfig; matched: WorldCountryFeature[]; unmatched: string[] } {
  const rows: DataRow[] = [];
  const matched: WorldCountryFeature[] = [];
  const unmatched: string[] = [];
  for (const g of groups) {
    for (const name of g.countries) {
      const feat = matchCountry(name, countries);
      if (!feat) {
        unmatched.push(name);
        continue;
      }
      rows.push({ key: feat.a3, value: 1, color: g.color, group: g.label });
      matched.push(feat);
    }
  }
  return {
    config: {
      ...base,
      enabled: true,
      regionSet: 'world',
      mode: 'choropleth',
      rows,
      sourceName: 'AI map',
      title: '',
      unit: '',
      showValues: false,
      showLegend: true,
      opacity: Math.max(base.opacity, 0.85),
    },
    matched,
    unmatched,
  };
}

/** Bounding box of the countries' main landmass, as [west, south, east, north]. */
export function boundsOfCountries(features: WorldCountryFeature[]): [number, number, number, number] | null {
  let w = 180;
  let s = 90;
  let e = -180;
  let n = -90;
  for (const f of features) {
    let best: { area: number; box: [number, number, number, number] } | null = null;
    for (const poly of f.polygons) {
      const outer = poly[0];
      if (!outer || outer.length < 3) continue;
      let pw = 180;
      let ps = 90;
      let pe = -180;
      let pn = -90;
      for (const [lon, lat] of outer) {
        if (lon < pw) pw = lon;
        if (lon > pe) pe = lon;
        if (lat < ps) ps = lat;
        if (lat > pn) pn = lat;
      }
      const area = (pe - pw) * (pn - ps);
      if (!best || area > best.area) best = { area, box: [pw, ps, pe, pn] };
    }
    if (!best) continue;
    w = Math.min(w, best.box[0]);
    s = Math.min(s, best.box[1]);
    e = Math.max(e, best.box[2]);
    n = Math.max(n, best.box[3]);
  }
  return w <= e && s <= n ? [w, s, e, n] : null;
}
