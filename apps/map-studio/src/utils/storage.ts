import {
  DEFAULT_DESIGN_CONFIG,
  DEFAULT_DETAILS_CONFIG,
  DEFAULT_LAYER_STYLES,
  DEFAULT_TOOL_STYLE,
  DEFAULT_VIEWPORT,
  THEME_PRESETS,
} from '../constants/themes';
import type {
  ActiveToolStyle,
  AnimationProjectState,
  ArtboardRatio,
  DataLayerConfig,
  LayerColors,
  LayerKey,
  LayerStyleMap,
  MapAnnotation,
  MapDesignConfig,
  MapDetailsConfig,
  MapMode,
  MapViewport,
  SidebarTab,
} from '../types/map';

const STORAGE_KEY = 'vector-map-studio:settings:v1';

export const DEFAULT_ANIMATION_STATE: AnimationProjectState = {
  duration: 10,
  fps: 30,
  videoQuality: '1080p',
  videoFormat: 'video',
  baseMapStyle: 'vector',
  labelLang: 'en',
  particles: true,
  vignette: 0.25,
  keyframes: [],
  followClips: [],
  routes: [],
  animatedPins: [],
  countryHighlights: [],
  texture: {
    textureId: 'none',
    blendMode: 'overlay',
    opacity: 0.24,
  },
};

export const DEFAULT_DATA_LAYER: DataLayerConfig = {
  enabled: true,
  mode: 'choropleth',
  title: '',
  unit: '',
  sourceName: '',
  rows: [],
  paletteId: 'emerald',
  reverse: false,
  classes: 5,
  classing: 'quantile',
  opacity: 0.85,
  bubbleMaxRadius: 38,
  heatRadius: 46,
  showLegend: true,
  showValues: false,
  noDataColor: '#7C8A80',
  borderColor: '#FFFFFF',
  regionSet: 'world',
};

export interface PersistedStudioState {
  ratio: ArtboardRatio;
  mode: MapMode;
  activeTab: SidebarTab;
  inspectorOpen: boolean;
  timelineOpen: boolean;
  activeThemeId: string;
  activeTemplateId: string | null;
  colors: LayerColors;
  layerStyles: LayerStyleMap;
  design: MapDesignConfig;
  details: MapDetailsConfig;
  viewport: MapViewport;
  locationSlug: string;
  toolStyle: ActiveToolStyle;
  annotations: MapAnnotation[];
  animation: AnimationProjectState;
  dataLayer: DataLayerConfig;
}

export function getDefaultStudioState(): PersistedStudioState {
  return {
    ratio: '3:2',
    mode: '2d',
    activeTab: 'colors',
    inspectorOpen: true,
    timelineOpen: false,
    activeThemeId: THEME_PRESETS[0].id,
    activeTemplateId: 'tpl-classic-editorial',
    colors: { ...THEME_PRESETS[0].colors },
    layerStyles: { ...DEFAULT_LAYER_STYLES },
    design: { ...DEFAULT_DESIGN_CONFIG },
    details: { ...DEFAULT_DETAILS_CONFIG },
    viewport: { ...DEFAULT_VIEWPORT },
    locationSlug: 'dhaka',
    toolStyle: { ...DEFAULT_TOOL_STYLE },
    annotations: [],
    animation: { ...DEFAULT_ANIMATION_STATE },
    dataLayer: { ...DEFAULT_DATA_LAYER },
  };
}

export function loadStudioSettings(): PersistedStudioState {
  const defaults = getDefaultStudioState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedStudioState>;
    if (!parsed || typeof parsed !== 'object') return defaults;

    const mergedLayerStyles = { ...defaults.layerStyles };
    if (parsed.layerStyles && typeof parsed.layerStyles === 'object') {
      for (const key of Object.keys(defaults.layerStyles) as LayerKey[]) {
        if (parsed.layerStyles[key]) {
          mergedLayerStyles[key] = {
            ...defaults.layerStyles[key],
            ...parsed.layerStyles[key],
          };
        }
      }
    }

    return {
      ratio:
        parsed.ratio && ['3:2', '4:3', '16:9', '1:1'].includes(parsed.ratio)
          ? parsed.ratio
          : defaults.ratio,
      mode: parsed.mode === '3d' ? '3d' : '2d',
      activeTab:
        parsed.activeTab &&
        ['design', 'colors', 'layers', 'details', 'data', 'animate'].includes(parsed.activeTab)
          ? parsed.activeTab
          : defaults.activeTab,
      inspectorOpen:
        typeof parsed.inspectorOpen === 'boolean' ? parsed.inspectorOpen : defaults.inspectorOpen,
      timelineOpen:
        typeof parsed.timelineOpen === 'boolean' ? parsed.timelineOpen : defaults.timelineOpen,
      activeThemeId:
        typeof parsed.activeThemeId === 'string' ? parsed.activeThemeId : defaults.activeThemeId,
      activeTemplateId:
        typeof parsed.activeTemplateId === 'string' || parsed.activeTemplateId === null
          ? parsed.activeTemplateId
          : defaults.activeTemplateId,
      colors: { ...defaults.colors, ...(parsed.colors ?? {}) },
      layerStyles: mergedLayerStyles,
      design: { ...defaults.design, ...(parsed.design ?? {}) },
      details: { ...defaults.details, ...(parsed.details ?? {}) },
      viewport: { ...defaults.viewport, ...(parsed.viewport ?? {}) },
      locationSlug:
        typeof parsed.locationSlug === 'string' && parsed.locationSlug.length > 0
          ? parsed.locationSlug
          : defaults.locationSlug,
      toolStyle: { ...defaults.toolStyle, ...(parsed.toolStyle ?? {}) },
      annotations: Array.isArray(parsed.annotations) ? parsed.annotations : [],
      dataLayer: {
        ...DEFAULT_DATA_LAYER,
        ...(parsed.dataLayer ?? {}),
        rows: Array.isArray(parsed.dataLayer?.rows) ? parsed.dataLayer.rows : [],
      },
      animation: parsed.animation
        ? {
            duration: parsed.animation.duration ?? 10,
            fps: parsed.animation.fps ?? 30,
            videoQuality: parsed.animation.videoQuality ?? '1080p',
            videoFormat: parsed.animation.videoFormat ?? 'video',
            baseMapStyle: parsed.animation.baseMapStyle ?? 'vector',
            labelLang: parsed.animation.labelLang === 'bn' ? 'bn' : 'en',
            particles: parsed.animation.particles ?? true,
            vignette: parsed.animation.vignette ?? 0.25,
            keyframes: Array.isArray(parsed.animation.keyframes) ? parsed.animation.keyframes : [],
            followClips: Array.isArray(parsed.animation.followClips) ? parsed.animation.followClips : [],
            routes: Array.isArray(parsed.animation.routes) ? parsed.animation.routes : [],
            animatedPins: Array.isArray(parsed.animation.animatedPins)
              ? parsed.animation.animatedPins
              : [],
            countryHighlights: Array.isArray(parsed.animation.countryHighlights)
              ? parsed.animation.countryHighlights
              : [],
            texture: {
              ...DEFAULT_ANIMATION_STATE.texture,
              ...(parsed.animation.texture ?? {}),
            },
          }
        : { ...DEFAULT_ANIMATION_STATE },
    };
  } catch {
    return defaults;
  }
}

export function saveStudioSettings(state: PersistedStudioState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private-mode errors safely
  }
}

export function clearStudioSettings(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore errors safely
  }
}
