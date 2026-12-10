export type ArtboardRatio = '3:2' | '4:3' | '16:9' | '1:1';

export type MapMode = '2d' | '3d';

export type ToolMode =
  | 'move'
  | 'hand'
  | 'pin'
  | 'rect'
  | 'line'
  | 'arrow'
  | 'ellipse'
  | 'polygon'
  | 'star'
  | 'pen'
  | 'pencil'
  | 'text';

export type SidebarTab = 'design' | 'colors' | 'layers' | 'details' | 'data' | 'animate';

export type LineStyle = 'solid' | 'dashed' | 'dotted';

export type BlendMode =
  | 'normal'
  | 'darken'
  | 'multiply'
  | 'plus-darker'
  | 'color-burn'
  | 'lighten'
  | 'screen'
  | 'plus-lighter'
  | 'color-dodge'
  | 'overlay'
  | 'soft-light'
  | 'hard-light'
  | 'difference'
  | 'exclusion';

export type StrokeCap = 'butt' | 'round' | 'square';

export type StrokeJoin = 'miter' | 'round' | 'bevel';

export type ArrowHeadStyle = 'none' | 'dot' | 'triangle' | 'open';

export interface LayerColors {
  land: string;
  water: string;
  parks: string;
  buildings: string;
  highways: string;
  mainRoads: string;
  minorStreets: string;
  railways: string;
  borders: string;
  labels: string;
  frameBg: string;
}

export type LayerKey =
  | 'land'
  | 'water'
  | 'parks'
  | 'buildings'
  | 'borders'
  | 'minorStreets'
  | 'mainRoads'
  | 'highways'
  | 'railways'
  | 'labels'
  | 'annotations';

export interface LayerStyle {
  visible: boolean;
  strokeWidth: number;
  lineStyle: LineStyle;
  opacity: number;
}

export type LayerStyleMap = Record<LayerKey, LayerStyle>;

export interface ThemePreset {
  id: string;
  name: string;
  colors: LayerColors;
}

export interface MapTemplatePreset {
  id: string;
  name: string;
  subtitle: string;
  themeId: string;
  ratio?: ArtboardRatio;
  mode?: MapMode;
  baseMapStyle?: BaseMapStyle;
  texture?: SurfaceTextureConfig;
  designPatch?: Partial<MapDesignConfig>;
  detailsPatch?: Partial<MapDetailsConfig>;
  layerPatch?: Partial<Record<LayerKey, Partial<LayerStyle>>>;
}

export type SvgSimplifyLevel = 'off' | 'balanced' | 'compact';

export type FrameStyle = 'clean' | 'poster-footer' | 'full-bleed';

export interface MapDesignConfig {
  strokeScale: number;
  borderRadius: number;
  buildings3dHeightScale: number;
  showBuildings3d: boolean;
  labelSizeScale: number;
  roadCasing: boolean;
  svgBleedPx: number;
  svgSimplify: SvgSimplifyLevel;
}

export interface MapDetailsConfig {
  title: string;
  subtitle: string;
  showTitleCard: boolean;
  showCompass: boolean;
  showScaleBar: boolean;
  showFrameBorder: boolean;
  showAttribution: boolean;
  frameStyle: FrameStyle;
  showGridOverlay: boolean;
}

export interface MapViewport {
  centerLon: number;
  centerLat: number;
  zoom: number;
  pitch: number;
  bearing: number;
}

export interface ActiveToolStyle {
  color: string;
  fillColor: string;
  fillOpacity: number;
  strokeOpacity: number;
  strokeWidth: number;
  lineStyle: LineStyle;
  strokeCap: StrokeCap;
  strokeJoin: StrokeJoin;
  startArrow: ArrowHeadStyle;
  endArrow: ArrowHeadStyle;
  blendMode: BlendMode;
  smoothCurve: boolean;
}

export interface PinAnnotation {
  id: string;
  kind: 'pin';
  lon: number;
  lat: number;
  label: string;
  color: string;
  strokeColor: string;
  strokeWidth: number;
  size: number;
  blendMode?: BlendMode;
}

export interface ShapeAnnotation {
  id: string;
  kind: 'rect' | 'ellipse' | 'polygon' | 'star';
  lon1: number;
  lat1: number;
  lon2: number;
  lat2: number;
  color: string;
  fillColor: string;
  fillOpacity: number;
  strokeOpacity?: number;
  strokeWidth: number;
  lineStyle: LineStyle;
  strokeCap?: StrokeCap;
  strokeJoin?: StrokeJoin;
  blendMode?: BlendMode;
}

export interface PenPathAnnotation {
  id: string;
  kind: 'path';
  points: [number, number][];
  controlPoint?: [number, number] | null;
  color: string;
  fillColor?: string;
  fillOpacity?: number;
  strokeOpacity?: number;
  strokeWidth: number;
  lineStyle: LineStyle;
  strokeCap?: StrokeCap;
  strokeJoin?: StrokeJoin;
  startArrow?: ArrowHeadStyle;
  endArrow?: ArrowHeadStyle;
  blendMode?: BlendMode;
  smoothCurve: boolean;
  closed: boolean;
}

export interface TextAnnotation {
  id: string;
  kind: 'text';
  lon: number;
  lat: number;
  text: string;
  color: string;
  fontSize: number;
  blendMode?: BlendMode;
}

export type MapAnnotation =
  | PinAnnotation
  | ShapeAnnotation
  | PenPathAnnotation
  | TextAnnotation;

export interface SearchEntry {
  id: string;
  name: string;
  subtitle: string;
  kind: 'country' | 'city' | 'region';
  lon: number;
  lat: number;
  zoom: number;
  pop?: number;
  aliases?: string[];
}

export type AnimationEasing = 'linear' | 'easeInOutCubic' | 'easeOutCubic' | 'easeOutExpo';

export interface CameraKeyframe {
  id: string;
  time: number;
  centerLon: number;
  centerLat: number;
  zoom: number;
  pitch: number;
  bearing: number;
  easing: AnimationEasing;
  /** Easing for tilt (pitch) and rotation (bearing) into this keyframe; defaults to `easing`. */
  viewEasing?: AnimationEasing;
}

/**
 * A time range where the camera tracks a target instead of (or blended over) the keyframe camera.
 * 'route' follows a route's traveller, 'pin' holds on one animated pin, 'pin-tour' glides pin to pin
 * in start-time order.
 */
export type CameraFollowTarget = 'route' | 'pin' | 'pin-tour';

export interface CameraFollowClip {
  id: string;
  targetType: CameraFollowTarget;
  /** Route or pin id; unused for 'pin-tour'. */
  targetId: string;
  startTime: number;
  endTime: number;
  /** Camera values while following; null keeps whatever the keyframes give at that moment. */
  zoom: number | null;
  pitch: number | null;
  bearing: number | null;
  /** Rotate the camera to face the direction of travel (routes and pin tours). */
  autoBearing: boolean;
  /** Seconds used to blend into and out of the follow. */
  blend: number;
}

export type TravellerIconType = 'plane' | 'arrow' | 'ship' | 'dot' | 'none';

export interface AnimatedRoute {
  id: string;
  name: string;
  waypoints: { name: string; lon: number; lat: number }[];
  color: string;
  width: number;
  dashStyle: LineStyle;
  icon: TravellerIconType;
  glow: boolean;
  startTime: number;
  endTime: number;
  easing: AnimationEasing;
  /** Lifts the path into a flight-style arc (0 = flat on the map). */
  arc?: number;
  /** Camera follows the traveller while this route plays. */
  followCamera?: boolean;
  /** Road-following geometry through all waypoints; when set it replaces the straight/arc path. */
  roadPath?: [number, number][];
}

export type AnimatedPinStyle = 'callout' | 'pulse' | 'teardrop';

export type BaseMapStyle = 'vector' | 'satellite' | 'osm' | 'topo' | 'dark-tiles';

export type VideoQuality = '720p' | '1080p' | '4k';

export type VideoFormat = 'video' | 'webm-alpha' | 'gif';

export interface AnimatedPin {
  id: string;
  label: string;
  subtitle: string;
  lon: number;
  lat: number;
  style: AnimatedPinStyle;
  color: string;
  fontSize: number;
  startTime: number;
  endTime?: number | null;
}

export interface CountryHighlight {
  id: string;
  label: string;
  codes: string[];
  color: string;
  borderColor: string;
  fillOpacity: number;
  glow: boolean;
  showLabel: boolean;
  startTime: number;
  fadeDuration: number;
  endTime?: number | null;
}

export interface SurfaceTextureConfig {
  textureId: string;
  blendMode: 'overlay' | 'multiply' | 'soft-light';
  opacity: number;
}

export interface AnimationProjectState {
  duration: number;
  fps: 24 | 30 | 60;
  videoQuality: VideoQuality;
  videoFormat?: VideoFormat;
  baseMapStyle: BaseMapStyle;
  labelLang: 'en' | 'bn';
  particles: boolean;
  vignette: number;
  keyframes: CameraKeyframe[];
  /** Camera follow clips (route / pin tracking). Optional so older saved projects still load. */
  followClips?: CameraFollowClip[];
  routes: AnimatedRoute[];
  animatedPins: AnimatedPin[];
  countryHighlights: CountryHighlight[];
  texture: SurfaceTextureConfig;
}

export type AnimationPickMode = 'route-point' | 'anim-pin' | 'country' | null;

export interface WorldCountryFeature {
  a3: string;
  iso2?: string;
  name: string;
  nameLong?: string;
  nameBn?: string;
  aliases?: string[];
  polygons: [number, number][][][];
  centroid: [number, number];
}

export interface GeoGroupEntry {
  label: string;
  members: string[];
}

export interface SurfaceTextureMeta {
  id: string;
  name: string;
  kind: string;
  file: string;
}

export type DataLayerMode = 'choropleth' | 'bubble' | 'heat';
export type DataClassing = 'quantile' | 'equal';

export interface DataRow {
  /** Country name / ISO2 / ISO3 for region rows. */
  key?: string;
  lon?: number;
  lat?: number;
  value: number;
  label?: string;
  /** Fixed color for this region (category mode, set by the AI assistant). */
  color?: string;
  /** Legend label for category rows. */
  group?: string;
}

export interface DataLayerConfig {
  enabled: boolean;
  mode: DataLayerMode;
  title: string;
  unit: string;
  sourceName: string;
  rows: DataRow[];
  paletteId: string;
  reverse: boolean;
  classes: number;
  classing: DataClassing;
  opacity: number;
  bubbleMaxRadius: number;
  heatRadius: number;
  showLegend: boolean;
  showValues: boolean;
  noDataColor: string;
  borderColor: string;
  /** Which boundaries the rows are matched against. Defaults to world countries. */
  regionSet?: 'world' | 'bd-adm1' | 'bd-adm2' | 'bd-adm3';
}
