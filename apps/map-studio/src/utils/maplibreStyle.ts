import type { StyleSpecification } from 'maplibre-gl';
import type {
  BaseMapStyle,
  LayerColors,
  LayerStyleMap,
  LineStyle,
  MapDesignConfig,
  MapMode,
} from '../types/map';

export const OPENFREEMAP_SOURCE_ID = 'openmaptiles';

export function getDashArray(lineStyle: LineStyle): number[] | undefined {
  if (lineStyle === 'dashed') return [3.5, 2.2];
  if (lineStyle === 'dotted') return [0.9, 1.8];
  return undefined;
}

const LINE_GEOM_FILTER = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false];
const POLY_GEOM_FILTER = ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false];

const MAJOR_TRANSPORT_CLASSES = [
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'motorway_link',
  'trunk_link',
  'primary_link',
  'secondary_link',
  'tertiary_link',
  'rail',
  'transit',
  'ferry',
];

const GREEN_LANDUSE_CLASSES = [
  'cemetery',
  'stadium',
  'pitch',
  'playground',
  'park',
  'recreation_ground',
  'village_green',
  'garden',
  'golf_course',
  'forest',
  'farmland',
  'meadow',
  'track',
];

const RASTER_TILES: Record<Exclude<BaseMapStyle, 'vector'>, string[]> = {
  satellite: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
  osm: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
  topo: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}'],
  'dark-tiles': ['https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'],
};

export function buildMapLibreStyle(
  colors: LayerColors,
  layerStyles: LayerStyleMap,
  design: MapDesignConfig,
  mode: MapMode,
  baseMapStyle: BaseMapStyle = 'vector'
): StyleSpecification {
  const s = design.strokeScale;
  const is3d = mode === '3d';
  const hasRaster = baseMapStyle !== 'vector';

  const vis = (flag: boolean): 'visible' | 'none' => (flag ? 'visible' : 'none');

  return {
    version: 8,
    name: 'MCU Map Studio Custom Style',
    projection: { type: is3d ? 'globe' : 'mercator' },
    sources: {
      [OPENFREEMAP_SOURCE_ID]: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
      },
      ...(hasRaster
        ? {
            'studio-raster': {
              type: 'raster',
              tiles: RASTER_TILES[baseMapStyle as Exclude<BaseMapStyle, 'vector'>],
              tileSize: 256,
              maxzoom: 19,
            },
          }
        : {}),
    },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    layers: [
      {
        id: 'background',
        type: 'background',
        layout: { visibility: vis(layerStyles.land.visible) },
        paint: {
          'background-color': colors.land,
          'background-opacity': hasRaster ? 0 : layerStyles.land.opacity,
        },
      },
      ...(hasRaster
        ? [
            {
              id: 'studio-raster-layer',
              type: 'raster' as const,
              source: 'studio-raster',
              paint: { 'raster-opacity': 1 },
            },
          ]
        : []),
      {
        id: 'landuse-areas',
        type: 'fill',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'landuse',
        minzoom: 5,
        layout: { visibility: vis(layerStyles.parks.visible && !hasRaster) },
        paint: {
          'fill-color': [
            'match',
            ['get', 'class'],
            GREEN_LANDUSE_CLASSES,
            colors.parks,
            colors.buildings,
          ],
          'fill-opacity': [
            'match',
            ['get', 'class'],
            GREEN_LANDUSE_CLASSES,
            layerStyles.parks.opacity * 0.68,
            layerStyles.parks.opacity * 0.44,
          ],
        },
      },
      {
        id: 'parks-landcover',
        type: 'fill',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'landcover',
        filter: [
          'in',
          ['get', 'class'],
          ['literal', ['wood', 'grass', 'wetland', 'farmland', 'scrub', 'sand', 'forest']],
        ],
        layout: { visibility: vis(layerStyles.parks.visible && !hasRaster) },
        paint: {
          'fill-color': colors.parks,
          'fill-opacity': layerStyles.parks.opacity * 0.78,
        },
      },
      {
        id: 'parks-area',
        type: 'fill',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'park',
        filter: POLY_GEOM_FILTER as never,
        layout: { visibility: vis(layerStyles.parks.visible && !hasRaster) },
        paint: {
          'fill-color': colors.parks,
          'fill-opacity': layerStyles.parks.opacity,
        },
      },
      {
        id: 'aeroway-area',
        type: 'fill',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'aeroway',
        minzoom: 10,
        filter: POLY_GEOM_FILTER as never,
        layout: { visibility: vis(layerStyles.parks.visible && !hasRaster) },
        paint: {
          'fill-color': colors.buildings,
          'fill-opacity': layerStyles.buildings.opacity * 0.65,
        },
      },
      {
        id: 'water-fill',
        type: 'fill',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'water',
        layout: { visibility: vis(layerStyles.water.visible) },
        paint: {
          'fill-color': colors.water,
          'fill-opacity': layerStyles.water.opacity,
        },
      },
      {
        id: 'waterway-line',
        type: 'line',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'waterway',
        layout: {
          visibility: vis(layerStyles.water.visible),
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': colors.water,
          'line-opacity': layerStyles.water.opacity,
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            6,
            0.7 * layerStyles.water.strokeWidth * s,
            15,
            3.6 * layerStyles.water.strokeWidth * s,
          ],
          ...(getDashArray(layerStyles.water.lineStyle)
            ? { 'line-dasharray': getDashArray(layerStyles.water.lineStyle) }
            : {}),
        },
      },
      {
        id: 'buildings-2d',
        type: 'fill',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'building',
        minzoom: 12,
        layout: {
          visibility: vis(layerStyles.buildings.visible && !(is3d && design.showBuildings3d)),
        },
        paint: {
          'fill-color': colors.buildings,
          'fill-outline-color': colors.minorStreets,
          'fill-opacity': layerStyles.buildings.opacity,
        },
      },
      {
        id: 'buildings-3d',
        type: 'fill-extrusion',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'building',
        minzoom: 12,
        layout: {
          visibility: vis(layerStyles.buildings.visible && is3d && design.showBuildings3d),
        },
        paint: {
          'fill-extrusion-color': colors.buildings,
          'fill-extrusion-opacity': Math.min(0.95, layerStyles.buildings.opacity),
          'fill-extrusion-height': [
            '*',
            ['coalesce', ['get', 'render_height'], 10],
            design.buildings3dHeightScale,
          ],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        },
      },
      {
        id: 'borders-line',
        type: 'line',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'boundary',
        filter: ['!=', ['get', 'maritime'], 1],
        layout: {
          visibility: vis(layerStyles.borders.visible),
          'line-join': 'round',
        },
        paint: {
          'line-color': colors.borders,
          'line-opacity': [
            'case',
            ['<=', ['coalesce', ['get', 'admin_level'], 2], 2],
            layerStyles.borders.opacity,
            layerStyles.borders.opacity * 0.65,
          ],
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            2,
            0.8 * layerStyles.borders.strokeWidth * s,
            12,
            1.6 * layerStyles.borders.strokeWidth * s,
          ],
          ...(getDashArray(layerStyles.borders.lineStyle)
            ? { 'line-dasharray': getDashArray(layerStyles.borders.lineStyle) }
            : {}),
        },
      },
      {
        id: 'minor-streets-casing',
        type: 'line',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'transportation',
        minzoom: 11,
        filter: [
          'all',
          LINE_GEOM_FILTER,
          ['!', ['in', ['get', 'class'], ['literal', MAJOR_TRANSPORT_CLASSES]]],
        ] as never,
        layout: {
          visibility: vis(layerStyles.minorStreets.visible && design.roadCasing),
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': colors.borders,
          'line-opacity': layerStyles.minorStreets.opacity * 0.34,
          'line-width': [
            'interpolate',
            ['exponential', 1.5],
            ['zoom'],
            11,
            1.3 * layerStyles.minorStreets.strokeWidth * s,
            13,
            2.4 * layerStyles.minorStreets.strokeWidth * s,
            15,
            4.5 * layerStyles.minorStreets.strokeWidth * s,
            18,
            10.2 * layerStyles.minorStreets.strokeWidth * s,
          ],
        },
      },
      {
        id: 'minor-streets-line',
        type: 'line',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'transportation',
        minzoom: 10,
        filter: [
          'all',
          LINE_GEOM_FILTER,
          ['!', ['in', ['get', 'class'], ['literal', MAJOR_TRANSPORT_CLASSES]]],
        ] as never,
        layout: {
          visibility: vis(layerStyles.minorStreets.visible),
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': colors.minorStreets,
          'line-opacity': layerStyles.minorStreets.opacity,
          'line-width': [
            'interpolate',
            ['exponential', 1.5],
            ['zoom'],
            10,
            0.9 * layerStyles.minorStreets.strokeWidth * s,
            12,
            1.5 * layerStyles.minorStreets.strokeWidth * s,
            13,
            2.1 * layerStyles.minorStreets.strokeWidth * s,
            15,
            3.6 * layerStyles.minorStreets.strokeWidth * s,
            18,
            8.6 * layerStyles.minorStreets.strokeWidth * s,
          ],
          ...(getDashArray(layerStyles.minorStreets.lineStyle)
            ? { 'line-dasharray': getDashArray(layerStyles.minorStreets.lineStyle) }
            : {}),
        },
      },
      {
        id: 'main-roads-casing',
        type: 'line',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'transportation',
        minzoom: 5,
        filter: [
          'all',
          LINE_GEOM_FILTER,
          [
            'in',
            ['get', 'class'],
            [
              'literal',
              ['primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'tertiary_link'],
            ],
          ],
        ] as never,
        layout: {
          visibility: vis(layerStyles.mainRoads.visible && design.roadCasing),
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': colors.borders,
          'line-opacity': layerStyles.mainRoads.opacity * 0.48,
          'line-width': [
            'interpolate',
            ['exponential', 1.5],
            ['zoom'],
            5,
            1.1 * layerStyles.mainRoads.strokeWidth * s,
            13,
            5.0 * layerStyles.mainRoads.strokeWidth * s,
            18,
            12.8 * layerStyles.mainRoads.strokeWidth * s,
          ],
        },
      },
      {
        id: 'main-roads-line',
        type: 'line',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'transportation',
        minzoom: 5,
        filter: [
          'all',
          LINE_GEOM_FILTER,
          [
            'in',
            ['get', 'class'],
            [
              'literal',
              ['primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'tertiary_link'],
            ],
          ],
        ] as never,
        layout: {
          visibility: vis(layerStyles.mainRoads.visible),
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': colors.mainRoads,
          'line-opacity': layerStyles.mainRoads.opacity,
          'line-width': [
            'interpolate',
            ['exponential', 1.5],
            ['zoom'],
            5,
            0.7 * layerStyles.mainRoads.strokeWidth * s,
            13,
            3.4 * layerStyles.mainRoads.strokeWidth * s,
            18,
            10.2 * layerStyles.mainRoads.strokeWidth * s,
          ],
          ...(getDashArray(layerStyles.mainRoads.lineStyle)
            ? { 'line-dasharray': getDashArray(layerStyles.mainRoads.lineStyle) }
            : {}),
        },
      },
      {
        id: 'railways-line',
        type: 'line',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'transportation',
        minzoom: 8,
        filter: [
          'all',
          LINE_GEOM_FILTER,
          ['in', ['get', 'class'], ['literal', ['rail', 'transit']]],
        ] as never,
        layout: {
          visibility: vis(layerStyles.railways.visible),
          'line-cap': 'butt',
          'line-join': 'round',
        },
        paint: {
          'line-color': colors.railways,
          'line-opacity': layerStyles.railways.opacity,
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            8,
            0.9 * layerStyles.railways.strokeWidth * s,
            16,
            2.5 * layerStyles.railways.strokeWidth * s,
          ],
          ...(getDashArray(layerStyles.railways.lineStyle)
            ? { 'line-dasharray': getDashArray(layerStyles.railways.lineStyle) }
            : {}),
        },
      },
      {
        id: 'highways-casing',
        type: 'line',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'transportation',
        filter: [
          'all',
          LINE_GEOM_FILTER,
          [
            'in',
            ['get', 'class'],
            ['literal', ['motorway', 'trunk', 'motorway_link', 'trunk_link']],
          ],
        ] as never,
        layout: {
          visibility: vis(layerStyles.highways.visible && design.roadCasing),
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': colors.labels,
          'line-opacity': layerStyles.highways.opacity * 0.35,
          'line-width': [
            'interpolate',
            ['exponential', 1.5],
            ['zoom'],
            4,
            1.4 * layerStyles.highways.strokeWidth * s,
            12,
            4.4 * layerStyles.highways.strokeWidth * s,
            18,
            13.8 * layerStyles.highways.strokeWidth * s,
          ],
        },
      },
      {
        id: 'highways-line',
        type: 'line',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'transportation',
        filter: [
          'all',
          LINE_GEOM_FILTER,
          [
            'in',
            ['get', 'class'],
            ['literal', ['motorway', 'trunk', 'motorway_link', 'trunk_link']],
          ],
        ] as never,
        layout: {
          visibility: vis(layerStyles.highways.visible),
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': colors.highways,
          'line-opacity': layerStyles.highways.opacity,
          'line-width': [
            'interpolate',
            ['exponential', 1.5],
            ['zoom'],
            4,
            0.8 * layerStyles.highways.strokeWidth * s,
            12,
            3.0 * layerStyles.highways.strokeWidth * s,
            18,
            11.2 * layerStyles.highways.strokeWidth * s,
          ],
          ...(getDashArray(layerStyles.highways.lineStyle)
            ? { 'line-dasharray': getDashArray(layerStyles.highways.lineStyle) }
            : {}),
        },
      },
      {
        id: 'labels-roads',
        type: 'symbol',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'transportation_name',
        minzoom: 10,
        layout: {
          visibility: vis(layerStyles.labels.visible),
          'symbol-placement': 'line',
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            10,
            8.5 * design.labelSizeScale,
            17,
            12 * design.labelSizeScale,
          ],
          'text-max-angle': 30,
        },
        paint: {
          'text-color': colors.labels,
          'text-opacity': layerStyles.labels.opacity,
          'text-halo-color': colors.land,
          'text-halo-width': 1.5,
        },
      },
      {
        id: 'labels-places-areas',
        type: 'symbol',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'place',
        minzoom: 11,
        filter: [
          'in',
          ['get', 'class'],
          ['literal', ['suburb', 'quarter', 'neighbourhood', 'locality', 'hamlet']],
        ],
        layout: {
          visibility: vis(layerStyles.labels.visible),
          'symbol-sort-key': ['coalesce', ['get', 'rank'], 15],
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': ['Noto Sans Bold'],
          'text-size': 10 * design.labelSizeScale,
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.05,
        },
        paint: {
          'text-color': colors.labels,
          'text-opacity': layerStyles.labels.opacity * 0.85,
          'text-halo-color': colors.land,
          'text-halo-width': 1.8,
        },
      },
      {
        id: 'labels-places-towns',
        type: 'symbol',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'place',
        minzoom: 6,
        filter: ['in', ['get', 'class'], ['literal', ['town', 'village']]],
        layout: {
          visibility: vis(layerStyles.labels.visible),
          'symbol-sort-key': ['coalesce', ['get', 'rank'], 10],
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': ['Noto Sans Bold'],
          'text-size': [
            'match',
            ['get', 'class'],
            'town',
            11.5 * design.labelSizeScale,
            9.5 * design.labelSizeScale,
          ],
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.05,
        },
        paint: {
          'text-color': colors.labels,
          'text-opacity': layerStyles.labels.opacity,
          'text-halo-color': colors.land,
          'text-halo-width': 1.8,
        },
      },
      {
        id: 'labels-places-major',
        type: 'symbol',
        source: OPENFREEMAP_SOURCE_ID,
        'source-layer': 'place',
        filter: ['in', ['get', 'class'], ['literal', ['country', 'state', 'city']]],
        layout: {
          visibility: vis(layerStyles.labels.visible),
          'symbol-sort-key': ['coalesce', ['get', 'rank'], 5],
          'text-padding': 4,
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': ['Noto Sans Bold'],
          'text-size': [
            'match',
            ['get', 'class'],
            'country',
            13 * design.labelSizeScale,
            'city',
            14.5 * design.labelSizeScale,
            11.5 * design.labelSizeScale,
          ],
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.06,
        },
        paint: {
          'text-color': colors.labels,
          'text-opacity': layerStyles.labels.opacity,
          'text-halo-color': colors.land,
          'text-halo-width': 2,
        },
      },
    ],
  };
}
