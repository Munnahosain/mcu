import type {
  DataClassing,
  DataLayerConfig,
  DataLayerMode,
  DataRow,
  WorldCountryFeature,
} from '../types/map';

/* ------------------------------------------------------------------ */
/* Palettes                                                            */
/* ------------------------------------------------------------------ */

export interface DataPalette {
  id: string;
  name: string;
  stops: string[];
}

export const DATA_PALETTES: DataPalette[] = [
  { id: 'emerald', name: 'Emerald', stops: ['#E3F6EC', '#9BE3BE', '#47E49E', '#16A06B', '#0B5A3C'] },
  { id: 'blues', name: 'Blues', stops: ['#EAF2FB', '#B6D4F0', '#6FA8DC', '#2F6DB5', '#123E7C'] },
  { id: 'oranges', name: 'Oranges', stops: ['#FFF1E0', '#FFD199', '#FFA64D', '#E8701A', '#9C3D08'] },
  { id: 'purples', name: 'Purples', stops: ['#F1ECFB', '#CDBCF0', '#A084E0', '#6F45C4', '#3D1E86'] },
  { id: 'reds', name: 'Reds', stops: ['#FDECEA', '#F9BDB6', '#F0786B', '#D13B2B', '#7F1A10'] },
  { id: 'magma', name: 'Magma', stops: ['#FCF4C4', '#FDB57A', '#F0645F', '#A93A87', '#3B1860'] },
  { id: 'spectral', name: 'Red-Green', stops: ['#D13B2B', '#F5A25D', '#F7E58A', '#8FD18B', '#1E9457'] },
];

export function getPalette(id: string): DataPalette {
  return DATA_PALETTES.find((p) => p.id === id) ?? DATA_PALETTES[0];
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Colour at position t (0..1) along the palette. */
export function paletteColorAt(cfg: Pick<DataLayerConfig, 'paletteId' | 'reverse'>, t: number): string {
  const stops = getPalette(cfg.paletteId).stops;
  const u = Math.max(0, Math.min(1, cfg.reverse ? 1 - t : t));
  const pos = u * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(pos));
  const f = pos - i;
  const a = hexToRgb(stops[i]);
  const b = hexToRgb(stops[i + 1]);
  return rgbToHex(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
}

/* ------------------------------------------------------------------ */
/* Number helpers                                                      */
/* ------------------------------------------------------------------ */

export function formatValue(v: number): string {
  const a = Math.abs(v);
  const trim = (n: number, d: number) => {
    const t = n.toFixed(d);
    return t.includes('.') ? t.replace(/\.?0+$/, '') : t;
  };
  if (a >= 1e9) return `${trim(v / 1e9, 2)}B`;
  if (a >= 1e6) return `${trim(v / 1e6, 2)}M`;
  if (a >= 1e4) return `${trim(v / 1e3, 1)}K`;
  if (a >= 100) return trim(v, 0);
  if (a >= 1) return trim(v, 1);
  return trim(v, 2);
}

function parseNumber(raw: string): number | null {
  let s = raw.trim().replace(/[\s$€£৳%]/g, '');
  if (!s) return null;
  if (s.includes(',') && s.includes('.')) s = s.replace(/,/g, '');
  else if (/^-?\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, '');
  else if (s.includes(',')) s = s.replace(',', '.');
  if (!/^-?\d*\.?\d+(e[+-]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/* ------------------------------------------------------------------ */
/* Country matching                                                    */
/* ------------------------------------------------------------------ */

function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');
}

const COUNTRY_ALIASES: Record<string, string> = {
  usa: 'USA',
  us: 'USA',
  unitedstates: 'USA',
  unitedstatesofamerica: 'USA',
  uk: 'GBR',
  greatbritain: 'GBR',
  britain: 'GBR',
  unitedkingdom: 'GBR',
  russianfederation: 'RUS',
  southkorea: 'KOR',
  republicofkorea: 'KOR',
  korearep: 'KOR',
  northkorea: 'PRK',
  democraticpeoplesrepublicofkorea: 'PRK',
  czechrepublic: 'CZE',
  czechia: 'CZE',
  ivorycoast: 'CIV',
  cotedivoire: 'CIV',
  drcongo: 'COD',
  drc: 'COD',
  democraticrepublicofthecongo: 'COD',
  congokinshasa: 'COD',
  congo: 'COG',
  republicofthecongo: 'COG',
  congobrazzaville: 'COG',
  myanmar: 'MMR',
  burma: 'MMR',
  uae: 'ARE',
  unitedarabemirates: 'ARE',
  vietnam: 'VNM',
  vietnam2: 'VNM',
  laos: 'LAO',
  syria: 'SYR',
  iran: 'IRN',
  islamicrepublicofiran: 'IRN',
  turkey: 'TUR',
  turkiye: 'TUR',
  eswatini: 'SWZ',
  swaziland: 'SWZ',
  northmacedonia: 'MKD',
  macedonia: 'MKD',
  thebahamas: 'BHS',
  bahamas: 'BHS',
  gambia: 'GMB',
  thegambia: 'GMB',
  timorleste: 'TLS',
  easttimor: 'TLS',
  capeverde: 'CPV',
  caboverde: 'CPV',
  palestine: 'PSE',
  westbank: 'PSE',
  bolivia: 'BOL',
  venezuela: 'VEN',
  tanzania: 'TZA',
  moldova: 'MDA',
  brunei: 'BRN',
  bruneidarussalam: 'BRN',
  hongkong: 'HKG',
  taiwan: 'TWN',
  holland: 'NLD',
  netherlands: 'NLD',
  bosnia: 'BIH',
  bosniaandherzegovina: 'BIH',
  slovakrepublic: 'SVK',
  kyrgyzrepublic: 'KGZ',
  egyptarabrep: 'EGY',
  iranislamicrep: 'IRN',
};

interface CountryIndex {
  byA3: Map<string, WorldCountryFeature>;
  byIso2: Map<string, WorldCountryFeature>;
  byName: Map<string, WorldCountryFeature>;
}

const indexCache = new WeakMap<WorldCountryFeature[], CountryIndex>();

function getIndex(countries: WorldCountryFeature[]): CountryIndex {
  const cached = indexCache.get(countries);
  if (cached) return cached;
  const idx: CountryIndex = { byA3: new Map(), byIso2: new Map(), byName: new Map() };
  for (const c of countries) {
    idx.byA3.set(c.a3.toUpperCase(), c);
    if (c.iso2) idx.byIso2.set(c.iso2.toUpperCase(), c);
    idx.byName.set(norm(c.name), c);
    if (c.nameLong) idx.byName.set(norm(c.nameLong), c);
    if (c.nameBn) idx.byName.set(norm(c.nameBn), c);
    for (const al of c.aliases ?? []) idx.byName.set(norm(al), c);
  }
  indexCache.set(countries, idx);
  return idx;
}

export function matchCountry(
  key: string,
  countries: WorldCountryFeature[]
): WorldCountryFeature | null {
  const raw = key.trim();
  if (!raw) return null;
  const idx = getIndex(countries);
  const up = raw.toUpperCase();
  if (/^[A-Z]{3}$/.test(up) && idx.byA3.has(up)) return idx.byA3.get(up)!;
  if (/^[A-Z]{2}$/.test(up) && idx.byIso2.has(up)) return idx.byIso2.get(up)!;
  const n = norm(raw);
  if (idx.byName.has(n)) return idx.byName.get(n)!;
  const alias = COUNTRY_ALIASES[n];
  if (alias && idx.byA3.has(alias)) return idx.byA3.get(alias)!;
  return null;
}

/* ------------------------------------------------------------------ */
/* Import                                                              */
/* ------------------------------------------------------------------ */

export const MAX_DATA_ROWS = 20000;

export interface ImportResult {
  rows: DataRow[];
  mode: DataLayerMode;
  valueLabel: string;
  warnings: string[];
}

function detectDelimiter(line: string): string {
  const candidates = [',', ';', '\t', '|'];
  let best = ',';
  let bestCount = -1;
  for (const d of candidates) {
    const count = line.split(d).length - 1;
    if (count > bestCount) {
      best = d;
      bestCount = count;
    }
  }
  return best;
}

function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

const KEY_NAMES = ['country', 'countryname', 'iso3', 'isoa3', 'iso2', 'iso', 'countrycode', 'code', 'nation', 'name', 'region', 'location', 'area'];
const LAT_NAMES = ['lat', 'latitude'];
const LON_NAMES = ['lon', 'lng', 'long', 'longitude'];
const VALUE_NAMES = ['value', 'count', 'total', 'amount', 'population', 'pop', 'score', 'sales', 'revenue', 'qty', 'quantity', 'rate', 'index', 'users', 'visitors', 'gdp', 'size', 'number'];
const LABEL_NAMES = ['label', 'name', 'city', 'place', 'title', 'location'];

function importCsv(text: string): ImportResult {
  const clean = text.replace(/^﻿/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
  const table = parseDelimited(clean, detectDelimiter(firstLine));
  const warnings: string[] = [];
  if (table.length < 2) throw new Error('The file needs a header row and at least one data row.');

  const header = table[0].map((h) => norm(h));
  const body = table.slice(1, MAX_DATA_ROWS + 1);
  if (table.length - 1 > MAX_DATA_ROWS) warnings.push(`Only the first ${MAX_DATA_ROWS} rows were used.`);

  const findCol = (names: string[], skip: number[] = []) =>
    header.findIndex((h, i) => !skip.includes(i) && names.includes(h));

  const latCol = findCol(LAT_NAMES);
  const lonCol = findCol(LON_NAMES);
  const hasCoords = latCol >= 0 && lonCol >= 0;
  const used = [latCol, lonCol].filter((i) => i >= 0);

  const keyCol = hasCoords ? -1 : findCol(KEY_NAMES, used);
  if (keyCol >= 0) used.push(keyCol);

  const numericShare = (col: number) => {
    let ok = 0;
    for (const r of body) if (r[col] != null && parseNumber(r[col]) != null) ok++;
    return body.length ? ok / body.length : 0;
  };

  let valueCol = findCol(VALUE_NAMES, used);
  if (valueCol < 0 || numericShare(valueCol) < 0.5) {
    valueCol = header.findIndex((_, i) => !used.includes(i) && numericShare(i) >= 0.7);
  }

  let keyIdx = keyCol;
  if (!hasCoords && keyIdx < 0) {
    // Fall back to the first non-numeric column as the region key.
    keyIdx = header.findIndex((_, i) => i !== valueCol && numericShare(i) < 0.5);
    if (keyIdx < 0) throw new Error('Could not find a country column. Use a header like "country" or "lat, lon".');
  }
  if (valueCol < 0) {
    if (!hasCoords) throw new Error('Could not find a numeric value column. Add a header like "value".');
    warnings.push('No value column found, every point counts as 1.');
  }

  const labelCol = hasCoords
    ? header.findIndex((h, i) => !used.includes(i) && i !== valueCol && LABEL_NAMES.includes(h))
    : -1;

  const rows: DataRow[] = [];
  let skipped = 0;
  for (const r of body) {
    const value = valueCol >= 0 ? parseNumber(r[valueCol] ?? '') : 1;
    if (value == null) {
      skipped++;
      continue;
    }
    if (hasCoords) {
      const lat = parseNumber(r[latCol] ?? '');
      const lon = parseNumber(r[lonCol] ?? '');
      if (lat == null || lon == null || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        skipped++;
        continue;
      }
      rows.push({ lat, lon, value, label: labelCol >= 0 ? (r[labelCol] ?? '').trim() : undefined });
    } else {
      const key = (r[keyIdx] ?? '').trim();
      if (!key) {
        skipped++;
        continue;
      }
      rows.push({ key, value });
    }
  }
  if (skipped > 0) warnings.push(`${skipped} row${skipped === 1 ? '' : 's'} skipped (missing or invalid values).`);
  if (rows.length === 0) throw new Error('No usable rows found.');

  return {
    rows,
    mode: hasCoords ? 'bubble' : 'choropleth',
    valueLabel: valueCol >= 0 ? table[0][valueCol].trim() : 'Count',
    warnings,
  };
}

type GeoGeom = { type: string; coordinates: unknown } | null;

function geometryCenter(g: GeoGeom): [number, number] | null {
  if (!g) return null;
  if (g.type === 'Point') {
    const c = g.coordinates as number[];
    return [c[0], c[1]];
  }
  let ring: number[][] | null = null;
  if (g.type === 'Polygon') ring = (g.coordinates as number[][][])[0];
  else if (g.type === 'MultiPolygon') ring = (g.coordinates as number[][][][])[0]?.[0];
  else if (g.type === 'LineString') ring = g.coordinates as number[][];
  if (!ring || ring.length === 0) return null;
  let sx = 0;
  let sy = 0;
  for (const p of ring) {
    sx += p[0];
    sy += p[1];
  }
  return [sx / ring.length, sy / ring.length];
}

function importGeoJson(text: string): ImportResult {
  const data = JSON.parse(text) as {
    type?: string;
    features?: { geometry: GeoGeom; properties?: Record<string, unknown> }[];
  };
  const feats = data.type === 'FeatureCollection' ? data.features : null;
  if (!feats || feats.length === 0) throw new Error('GeoJSON must be a FeatureCollection with features.');

  const warnings: string[] = [];
  const sample = feats.find((f) => f.properties)?.properties ?? {};
  const numericProps = Object.keys(sample).filter((k) => typeof sample[k] === 'number');
  const valueProp =
    VALUE_NAMES.find((n) => numericProps.some((k) => norm(k) === n)) !== undefined
      ? numericProps.find((k) => VALUE_NAMES.includes(norm(k)))
      : numericProps[0];
  const labelProp = Object.keys(sample).find(
    (k) => typeof sample[k] === 'string' && LABEL_NAMES.includes(norm(k))
  );
  if (!valueProp) warnings.push('No numeric property found, every feature counts as 1.');

  const rows: DataRow[] = [];
  for (const f of feats.slice(0, MAX_DATA_ROWS)) {
    const c = geometryCenter(f.geometry);
    if (!c || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) continue;
    const raw = valueProp ? f.properties?.[valueProp] : 1;
    const value = typeof raw === 'number' && Number.isFinite(raw) ? raw : valueProp ? null : 1;
    if (value == null) continue;
    rows.push({
      lon: c[0],
      lat: c[1],
      value,
      label: labelProp ? String(f.properties?.[labelProp] ?? '') : undefined,
    });
  }
  if (rows.length === 0) throw new Error('No usable features found.');
  if (feats.length > MAX_DATA_ROWS) warnings.push(`Only the first ${MAX_DATA_ROWS} features were used.`);
  return { rows, mode: 'bubble', valueLabel: valueProp ?? 'Count', warnings };
}

export function importDataText(text: string, filename = ''): ImportResult {
  const trimmed = text.trim();
  const looksJson = /\.(geo)?json$/i.test(filename) || trimmed.startsWith('{') || trimmed.startsWith('[');
  return looksJson ? importGeoJson(trimmed) : importCsv(text);
}

export const SAMPLE_CSV = `country,value
Bangladesh,8
India,6
Pakistan,4
Nepal,3
Sri Lanka,5
Bhutan,2
Maldives,1
Afghanistan,3
Myanmar,4
China,7
`;

/* ------------------------------------------------------------------ */
/* Resolve rows against the map                                        */
/* ------------------------------------------------------------------ */

export interface ResolvedRegion {
  feat: WorldCountryFeature;
  value: number;
  color?: string;
}

export interface ResolvedPoint {
  lon: number;
  lat: number;
  value: number;
  label?: string;
}

export interface DataStats {
  regions: ResolvedRegion[];
  points: ResolvedPoint[];
  unmatched: string[];
  ignored: number;
  /** Category legend (label + color) when regions carry their own colors. */
  categories: { label: string; color: string }[];
  min: number;
  max: number;
  breaks: number[];
  classColors: string[];
  ranges: [number, number][];
}

export function computeBreaks(values: number[], classes: number, classing: DataClassing): number[] {
  const n = Math.max(2, Math.min(9, Math.round(classes)));
  if (values.length === 0) return [];
  const sorted = [...values].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const out: number[] = [];
  for (let i = 1; i < n; i++) {
    if (classing === 'equal') out.push(min + ((max - min) * i) / n);
    else {
      const pos = (sorted.length * i) / n;
      const lo = Math.max(0, Math.min(sorted.length - 1, Math.floor(pos)));
      out.push(sorted[lo]);
    }
  }
  return Array.from(new Set(out)).sort((a, b) => a - b);
}

function classIndex(v: number, breaks: number[]): number {
  let i = 0;
  while (i < breaks.length && v >= breaks[i]) i++;
  return i;
}

export function computeDataStats(cfg: DataLayerConfig, countries: WorldCountryFeature[]): DataStats {
  const regions: ResolvedRegion[] = [];
  const points: ResolvedPoint[] = [];
  const unmatched: string[] = [];
  let ignored = 0;

  const needRegions = cfg.mode === 'choropleth';
  const seen = new Map<string, ResolvedRegion>();
  const categoryMap = new Map<string, string>();

  for (const row of cfg.rows) {
    if (row.key != null) {
      const feat = matchCountry(row.key, countries);
      if (!feat) {
        if (unmatched.length < 200) unmatched.push(row.key);
        continue;
      }
      if (needRegions) {
        const existing = seen.get(feat.a3);
        if (row.color && row.group && !categoryMap.has(row.group)) categoryMap.set(row.group, row.color);
        if (existing) {
          existing.value = row.value;
          if (row.color) existing.color = row.color;
        } else {
          const r: ResolvedRegion = { feat, value: row.value, color: row.color };
          seen.set(feat.a3, r);
          regions.push(r);
        }
      } else {
        points.push({ lon: feat.centroid[0], lat: feat.centroid[1], value: row.value, label: feat.name });
      }
    } else if (row.lon != null && row.lat != null) {
      if (needRegions) ignored++;
      else points.push({ lon: row.lon, lat: row.lat, value: row.value, label: row.label });
    }
  }

  const values = needRegions ? regions.map((r) => r.value) : points.map((p) => p.value);
  const min = values.length ? Math.min(...values) : 0;
  const max = values.length ? Math.max(...values) : 0;
  const breaks = needRegions ? computeBreaks(values, cfg.classes, cfg.classing) : [];
  const n = breaks.length + 1;
  const classColors: string[] = [];
  for (let i = 0; i < n; i++) classColors.push(paletteColorAt(cfg, n === 1 ? 0.6 : i / (n - 1)));
  const edges = [min, ...breaks, max];
  const ranges: [number, number][] = [];
  for (let i = 0; i < n; i++) ranges.push([edges[i], edges[i + 1]]);

  const categories = Array.from(categoryMap, ([label, color]) => ({ label, color }));
  return { regions, points, unmatched, ignored, categories, min, max, breaks, classColors, ranges };
}

/* ------------------------------------------------------------------ */
/* Shared geometry helpers                                             */
/* ------------------------------------------------------------------ */

export type Project = (lon: number, lat: number) => [number, number];

export interface DataBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Project a country into sub-paths, splitting where a ring wraps around the globe edge. */
function featureSubpaths(feat: WorldCountryFeature, project: Project, box: DataBox): [number, number][][] {
  const out: [number, number][][] = [];
  const maxJump = box.w * 0.45;
  for (const poly of feat.polygons) {
    for (const ring of poly) {
      let cur: [number, number][] = [];
      let prev: [number, number] | null = null;
      for (const [lon, lat] of ring) {
        const p = project(lon, lat);
        if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) {
          prev = null;
          continue;
        }
        if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) > maxJump) {
          if (cur.length > 2) out.push(cur);
          cur = [];
        }
        cur.push(p);
        prev = p;
      }
      if (cur.length > 2) out.push(cur);
    }
  }
  return out;
}

function inView(p: [number, number], box: DataBox, margin = 0): boolean {
  return (
    p[0] >= box.x - margin &&
    p[0] <= box.x + box.w + margin &&
    p[1] >= box.y - margin &&
    p[1] <= box.y + box.h + margin
  );
}

function bubbleRadius(value: number, stats: DataStats, cfg: DataLayerConfig, sf: number): number {
  const max = Math.max(Math.abs(stats.max), Math.abs(stats.min), 1e-9);
  return Math.max(2 * sf, Math.sqrt(Math.abs(value) / max) * cfg.bubbleMaxRadius * sf);
}

function normalized(value: number, stats: DataStats): number {
  return stats.max === stats.min ? 0.7 : (value - stats.min) / (stats.max - stats.min);
}

function hexAlpha(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/* ------------------------------------------------------------------ */
/* Heat map raster                                                     */
/* ------------------------------------------------------------------ */

/** Renders the heat layer to an offscreen canvas covering `box` (at 0.5x resolution for speed). */
export function renderHeatCanvas(
  cfg: DataLayerConfig,
  stats: DataStats,
  project: Project,
  box: DataBox,
  sf: number,
  quality = 0.5
): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || stats.points.length === 0) return null;
  const cw = Math.max(2, Math.round(box.w * quality));
  const ch = Math.max(2, Math.round(box.h * quality));
  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const c = cv.getContext('2d', { willReadFrequently: true });
  if (!c) return null;

  const radius = Math.max(4, cfg.heatRadius * sf * quality);
  const pts = stats.points.length > 8000 ? stats.points.filter((_, i) => i % 2 === 0) : stats.points;
  for (const p of pts) {
    const [px, py] = project(p.lon, p.lat);
    const x = (px - box.x) * quality;
    const y = (py - box.y) * quality;
    if (x < -radius || y < -radius || x > cw + radius || y > ch + radius) continue;
    const a = 0.25 + 0.75 * normalized(p.value, stats);
    const g = c.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, `rgba(0,0,0,${(a * 0.7).toFixed(3)})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  const img = c.getImageData(0, 0, cw, ch);
  const lut: [number, number, number][] = [];
  for (let i = 0; i < 256; i++) lut.push(hexToRgb(paletteColorAt(cfg, i / 255)));
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a === 0) continue;
    const rgb = lut[a];
    d[i] = rgb[0];
    d[i + 1] = rgb[1];
    d[i + 2] = rgb[2];
    d[i + 3] = Math.min(255, Math.round(Math.pow(a / 255, 0.7) * 255 * cfg.opacity));
  }
  c.putImageData(img, 0, 0);
  return cv;
}

/* ------------------------------------------------------------------ */
/* Canvas drawing                                                      */
/* ------------------------------------------------------------------ */

function legendTitle(cfg: DataLayerConfig): string {
  const t = cfg.title.trim();
  if (!t && !cfg.unit.trim()) return '';
  return cfg.unit.trim() ? `${t || 'Value'} (${cfg.unit.trim()})` : t;
}

export function drawDataLayer(
  ctx: CanvasRenderingContext2D,
  cfg: DataLayerConfig,
  countries: WorldCountryFeature[],
  project: Project,
  box: DataBox,
  sf: number
): void {
  if (!cfg.enabled || cfg.rows.length === 0) return;
  const stats = computeDataStats(cfg, countries);

  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();

  if (cfg.mode === 'choropleth') {
    for (const r of stats.regions) {
      const color = r.color ?? stats.classColors[classIndex(r.value, stats.breaks)];
      const subs = featureSubpaths(r.feat, project, box);
      if (subs.length === 0) continue;
      ctx.beginPath();
      for (const sp of subs) {
        ctx.moveTo(sp[0][0], sp[0][1]);
        for (let i = 1; i < sp.length; i++) ctx.lineTo(sp[i][0], sp[i][1]);
        ctx.closePath();
      }
      ctx.fillStyle = hexAlpha(color, cfg.opacity);
      ctx.fill('evenodd');
      ctx.strokeStyle = hexAlpha(cfg.borderColor, 0.85);
      ctx.lineWidth = Math.max(0.6, 1.1 * sf);
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    if (cfg.showValues && stats.categories.length === 0) {
      for (const r of stats.regions) {
        const p = project(r.feat.centroid[0], r.feat.centroid[1]);
        if (inView(p, box)) drawValueLabel(ctx, formatValue(r.value), p[0], p[1], sf);
      }
    }
  } else if (cfg.mode === 'bubble') {
    const sorted = [...stats.points].sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
    for (const p of sorted) {
      const [px, py] = project(p.lon, p.lat);
      const rad = bubbleRadius(p.value, stats, cfg, sf);
      if (!inView([px, py], box, rad)) continue;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fillStyle = hexAlpha(paletteColorAt(cfg, 0.25 + 0.75 * normalized(p.value, stats)), cfg.opacity * 0.85);
      ctx.fill();
      ctx.strokeStyle = hexAlpha(cfg.borderColor, 0.9);
      ctx.lineWidth = Math.max(0.8, 1.2 * sf);
      ctx.stroke();
    }
    if (cfg.showValues) {
      for (const p of sorted.slice(0, 400)) {
        const [px, py] = project(p.lon, p.lat);
        if (inView([px, py], box)) drawValueLabel(ctx, formatValue(p.value), px, py, sf);
      }
    }
  } else {
    const heat = renderHeatCanvas(cfg, stats, project, box, sf, 0.5);
    if (heat) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(heat, box.x, box.y, box.w, box.h);
    }
  }
  ctx.restore();

  if (cfg.showLegend) drawLegend(ctx, cfg, stats, box, sf);
}

function drawValueLabel(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, sf: number) {
  ctx.save();
  ctx.font = `600 ${Math.round(11 * sf)}px "Space Grotesk", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3 * sf;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(9,16,11,0.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(text, x, y);
  ctx.restore();
}

interface LegendLayout {
  w: number;
  h: number;
}

function legendRows(cfg: DataLayerConfig, stats: DataStats) {
  const title = legendTitle(cfg);
  if (cfg.mode === 'choropleth' && stats.categories.length > 0) {
    return { title, rows: stats.categories.map((c) => ({ color: c.color, text: c.label })) };
  }
  if (cfg.mode === 'choropleth') {
    const rows = stats.ranges.map((r, i) => ({
      color: stats.classColors[i],
      text: `${formatValue(r[0])} – ${formatValue(r[1])}`,
    }));
    return { title, rows };
  }
  return { title, rows: [] as { color: string; text: string }[] };
}

function legendSize(cfg: DataLayerConfig, stats: DataStats, sf: number): LegendLayout {
  const { title, rows } = legendRows(cfg, stats);
  const pad = 12 * sf;
  const titleH = title ? 18 * sf : 0;
  let body = 0;
  if (cfg.mode === 'choropleth') body = rows.length * 18 * sf;
  else if (cfg.mode === 'heat') body = 34 * sf;
  else body = bubbleRadius(stats.max, stats, cfg, sf) * 1.2 + 24 * sf;
  const w = (cfg.mode === 'bubble' ? Math.max(120 * sf, bubbleRadius(stats.max, stats, cfg, sf) * 2 + 70 * sf) : 150 * sf);
  return { w, h: pad * 2 + titleH + body };
}

export function drawLegend(
  ctx: CanvasRenderingContext2D,
  cfg: DataLayerConfig,
  stats: DataStats,
  box: DataBox,
  sf: number
): void {
  if ((cfg.mode === 'choropleth' && stats.regions.length === 0) || (cfg.mode !== 'choropleth' && stats.points.length === 0)) return;
  const { title, rows } = legendRows(cfg, stats);
  const { w, h } = legendSize(cfg, stats, sf);
  const pad = 12 * sf;
  const x = box.x + box.w - w - 18 * sf;
  const y = box.y + box.h - h - 36 * sf;

  ctx.save();
  ctx.fillStyle = 'rgba(14,21,16,0.86)';
  ctx.strokeStyle = 'rgba(133,148,137,0.45)';
  ctx.lineWidth = Math.max(1, sf);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8 * sf);
  ctx.fill();
  ctx.stroke();

  let cy = y + pad;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  if (title) {
    ctx.font = `700 ${Math.round(11 * sf)}px "Space Grotesk", sans-serif`;
    ctx.fillStyle = '#DCE5DC';
    ctx.fillText(title, x + pad, cy + 7 * sf, w - pad * 2);
    cy += 18 * sf;
  }
  ctx.font = `500 ${Math.round(10 * sf)}px "Space Mono", monospace`;

  if (cfg.mode === 'choropleth') {
    for (const r of rows) {
      ctx.fillStyle = r.color;
      ctx.fillRect(x + pad, cy + 2 * sf, 14 * sf, 12 * sf);
      ctx.fillStyle = '#BBCABE';
      ctx.fillText(r.text, x + pad + 22 * sf, cy + 8 * sf, w - pad * 2 - 22 * sf);
      cy += 18 * sf;
    }
  } else if (cfg.mode === 'heat') {
    const gw = w - pad * 2;
    const g = ctx.createLinearGradient(x + pad, 0, x + pad + gw, 0);
    for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, paletteColorAt(cfg, i / 8));
    ctx.fillStyle = g;
    ctx.fillRect(x + pad, cy + 2 * sf, gw, 10 * sf);
    ctx.fillStyle = '#BBCABE';
    ctx.textAlign = 'left';
    ctx.fillText(formatValue(stats.min), x + pad, cy + 24 * sf);
    ctx.textAlign = 'right';
    ctx.fillText(formatValue(stats.max), x + pad + gw, cy + 24 * sf);
  } else {
    const maxR = bubbleRadius(stats.max, stats, cfg, sf);
    const baseY = cy + maxR * 2 + 2 * sf;
    const cx = x + pad + maxR;
    const sizes = [1, 0.5, 0.2];
    for (const s of sizes) {
      const r = Math.max(2 * sf, maxR * Math.sqrt(s));
      ctx.beginPath();
      ctx.arc(cx, baseY - r, r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(220,229,220,0.75)';
      ctx.lineWidth = Math.max(1, sf);
      ctx.stroke();
      ctx.fillStyle = '#BBCABE';
      ctx.textAlign = 'left';
      const ly = baseY - r * 2;
      ctx.beginPath();
      ctx.moveTo(cx, ly);
      ctx.lineTo(x + pad + maxR * 2 + 10 * sf, ly);
      ctx.strokeStyle = 'rgba(133,148,137,0.6)';
      ctx.stroke();
      ctx.fillText(formatValue(Math.max(Math.abs(stats.max), Math.abs(stats.min)) * s), x + pad + maxR * 2 + 14 * sf, ly);
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* SVG export                                                          */
/* ------------------------------------------------------------------ */

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const f1 = (n: number) => n.toFixed(1);

/** Returns SVG group markup (no wrapper svg) for the data layer and its legend. */
export function buildDataLayerSvg(
  cfg: DataLayerConfig,
  countries: WorldCountryFeature[],
  project: Project,
  box: DataBox,
  sf: number
): { layer: string; legend: string } {
  if (!cfg.enabled || cfg.rows.length === 0) return { layer: '', legend: '' };
  const stats = computeDataStats(cfg, countries);
  const parts: string[] = [];

  if (cfg.mode === 'choropleth') {
    for (const r of stats.regions) {
      const color = r.color ?? stats.classColors[classIndex(r.value, stats.breaks)];
      const subs = featureSubpaths(r.feat, project, box);
      if (subs.length === 0) continue;
      const d = subs
        .map((sp) => `M${sp.map((p) => `${f1(p[0])},${f1(p[1])}`).join('L')}Z`)
        .join('');
      parts.push(
        `<path id="data-${esc(r.feat.a3)}" data-value="${r.value}" d="${d}" fill="${color}" fill-opacity="${cfg.opacity}" fill-rule="evenodd" stroke="${cfg.borderColor}" stroke-opacity="0.85" stroke-width="${(Math.max(0.6, 1.1 * sf)).toFixed(2)}" stroke-linejoin="round"/>`
      );
    }
    if (cfg.showValues && stats.categories.length === 0) {
      for (const r of stats.regions) {
        const p = project(r.feat.centroid[0], r.feat.centroid[1]);
        if (inView(p, box)) parts.push(svgValueLabel(formatValue(r.value), p[0], p[1], sf));
      }
    }
  } else if (cfg.mode === 'bubble') {
    const sorted = [...stats.points].sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
    for (const p of sorted) {
      const [px, py] = project(p.lon, p.lat);
      const rad = bubbleRadius(p.value, stats, cfg, sf);
      if (!inView([px, py], box, rad)) continue;
      const color = paletteColorAt(cfg, 0.25 + 0.75 * normalized(p.value, stats));
      parts.push(
        `<circle cx="${f1(px)}" cy="${f1(py)}" r="${rad.toFixed(1)}" fill="${color}" fill-opacity="${(cfg.opacity * 0.85).toFixed(2)}" stroke="${cfg.borderColor}" stroke-opacity="0.9" stroke-width="${(Math.max(0.8, 1.2 * sf)).toFixed(2)}"><title>${esc(p.label ?? '')} ${p.value}</title></circle>`
      );
    }
    if (cfg.showValues) {
      for (const p of sorted.slice(0, 400)) {
        const [px, py] = project(p.lon, p.lat);
        if (inView([px, py], box)) parts.push(svgValueLabel(formatValue(p.value), px, py, sf));
      }
    }
  } else {
    const heat = renderHeatCanvas(cfg, stats, project, box, sf, 1);
    if (heat) {
      parts.push(
        `<image href="${heat.toDataURL('image/png')}" x="${f1(box.x)}" y="${f1(box.y)}" width="${f1(box.w)}" height="${f1(box.h)}" preserveAspectRatio="none"/>`
      );
    }
  }

  const layer = parts.length ? `<g id="data-layer">\n      ${parts.join('\n      ')}\n    </g>` : '';
  return { layer, legend: cfg.showLegend ? svgLegend(cfg, stats, box, sf) : '' };
}

function svgValueLabel(text: string, x: number, y: number, sf: number): string {
  return `<text x="${f1(x)}" y="${f1(y)}" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif" font-size="${(11 * sf).toFixed(1)}" font-weight="700" fill="#FFFFFF" stroke="#09100B" stroke-opacity="0.85" stroke-width="${(3 * sf).toFixed(1)}" paint-order="stroke" stroke-linejoin="round">${esc(text)}</text>`;
}

function svgLegend(cfg: DataLayerConfig, stats: DataStats, box: DataBox, sf: number): string {
  if ((cfg.mode === 'choropleth' && stats.regions.length === 0) || (cfg.mode !== 'choropleth' && stats.points.length === 0)) return '';
  const { title, rows } = legendRows(cfg, stats);
  const { w, h } = legendSize(cfg, stats, sf);
  const pad = 12 * sf;
  const x = box.x + box.w - w - 18 * sf;
  const y = box.y + box.h - h - 36 * sf;
  const fs = (n: number) => (n * sf).toFixed(1);
  const out: string[] = [
    `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" rx="${fs(8)}" fill="#0E1510" fill-opacity="0.86" stroke="#859489" stroke-opacity="0.45"/>`,
  ];
  let cy = y + pad;
  if (title) {
    out.push(`<text x="${f1(x + pad)}" y="${f1(cy + 7 * sf)}" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif" font-size="${fs(11)}" font-weight="700" fill="#DCE5DC">${esc(title)}</text>`);
    cy += 18 * sf;
  }
  const mono = `font-family="monospace" font-size="${fs(10)}" fill="#BBCABE" dominant-baseline="central"`;
  if (cfg.mode === 'choropleth') {
    for (const r of rows) {
      out.push(`<rect x="${f1(x + pad)}" y="${f1(cy + 2 * sf)}" width="${fs(14)}" height="${fs(12)}" fill="${r.color}"/>`);
      out.push(`<text x="${f1(x + pad + 22 * sf)}" y="${f1(cy + 8 * sf)}" ${mono}>${esc(r.text)}</text>`);
      cy += 18 * sf;
    }
  } else if (cfg.mode === 'heat') {
    const gw = w - pad * 2;
    const stops = Array.from({ length: 9 }, (_, i) => `<stop offset="${i / 8}" stop-color="${paletteColorAt(cfg, i / 8)}"/>`).join('');
    out.push(`<defs><linearGradient id="data-legend-grad" x1="0" x2="1" y1="0" y2="0">${stops}</linearGradient></defs>`);
    out.push(`<rect x="${f1(x + pad)}" y="${f1(cy + 2 * sf)}" width="${f1(gw)}" height="${fs(10)}" fill="url(#data-legend-grad)"/>`);
    out.push(`<text x="${f1(x + pad)}" y="${f1(cy + 24 * sf)}" ${mono}>${esc(formatValue(stats.min))}</text>`);
    out.push(`<text x="${f1(x + pad + gw)}" y="${f1(cy + 24 * sf)}" text-anchor="end" ${mono}>${esc(formatValue(stats.max))}</text>`);
  } else {
    const maxR = bubbleRadius(stats.max, stats, cfg, sf);
    const baseY = cy + maxR * 2 + 2 * sf;
    const cx = x + pad + maxR;
    for (const s of [1, 0.5, 0.2]) {
      const r = Math.max(2 * sf, maxR * Math.sqrt(s));
      const ly = baseY - r * 2;
      out.push(`<circle cx="${f1(cx)}" cy="${f1(baseY - r)}" r="${r.toFixed(1)}" fill="none" stroke="#DCE5DC" stroke-opacity="0.75"/>`);
      out.push(`<line x1="${f1(cx)}" y1="${f1(ly)}" x2="${f1(x + pad + maxR * 2 + 10 * sf)}" y2="${f1(ly)}" stroke="#859489" stroke-opacity="0.6"/>`);
      out.push(`<text x="${f1(x + pad + maxR * 2 + 14 * sf)}" y="${f1(ly)}" ${mono}>${esc(formatValue(Math.max(Math.abs(stats.max), Math.abs(stats.min)) * s))}</text>`);
    }
  }
  return `<g id="data-legend">${out.join('')}</g>`;
}
