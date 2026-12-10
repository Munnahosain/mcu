import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  BarChart3,
  Circle,
  Eye,
  EyeOff,
  FileText,
  Film,
  Hexagon,
  Info,
  Layers,
  MapPin,
  Palette,
  PenTool,
  Pipette,
  RotateCcw,
  Search,
  Sliders,
  Square,
  Star,
  Trash2,
  Type,
} from 'lucide-react';
import {
  ARTBOARD_DIMENSIONS,
  LAYER_META,
  MAP_TEMPLATES,
  QUICK_LOCATION_PRESETS,
  THEME_PRESETS,
} from '../constants/themes';
import type {
  ActiveToolStyle,
  AnimationPickMode,
  AnimationProjectState,
  ArrowHeadStyle,
  ArtboardRatio,
  BlendMode,
  DataLayerConfig,
  FrameStyle,
  GeoGroupEntry,
  LayerColors,
  LayerKey,
  LayerStyle,
  LayerStyleMap,
  LineStyle,
  MapAnnotation,
  MapDesignConfig,
  MapDetailsConfig,
  MapMode,
  SearchEntry,
  SidebarTab,
  StrokeCap,
  StrokeJoin,
  SurfaceTextureMeta,
  SvgSimplifyLevel,
  WorldCountryFeature,
} from '../types/map';
import { AnimatePanel } from './AnimatePanel';
import { DataPanel } from './DataPanel';
import type { CameraPresetKind } from '../utils/cameraPresets';
import { getAnnotationDisplayName } from '../utils/annotationGeometry';
import {
  geocodeLocationOnline,
  searchLocalIndex,
  searchLocationsOnline,
} from '../utils/searchService';

interface LeftSidebarProps {
  collapsed?: boolean;
  searchIndex: SearchEntry[];
  onSelectLocation: (entry: SearchEntry) => void;
  ratio: ArtboardRatio;
  onChangeRatio: (ratio: ArtboardRatio) => void;
  activeTab: SidebarTab;
  onChangeTab: (tab: SidebarTab) => void;
  activeThemeId: string;
  onApplyTheme: (themeId: string) => void;
  activeTemplateId: string | null;
  onApplyTemplate: (templateId: string) => void;
  onResetDefaults: () => void;
  colors: LayerColors;
  onChangeColor: (key: keyof LayerColors, value: string) => void;
  layerStyles: LayerStyleMap;
  onChangeLayerStyle: (key: LayerKey, patch: Partial<LayerStyle>) => void;
  design: MapDesignConfig;
  onChangeDesign: (patch: Partial<MapDesignConfig>) => void;
  details: MapDetailsConfig;
  onChangeDetails: (patch: Partial<MapDetailsConfig>) => void;
  annotations: MapAnnotation[];
  selectedId: string | null;
  onSelectAnnotation: (id: string | null) => void;
  onUpdateAnnotation: (id: string, patch: Partial<MapAnnotation>, recordHistory?: boolean) => void;
  onDeleteAnnotation: (id: string) => void;
  onClearAnnotations: () => void;
  toolStyle: ActiveToolStyle;
  onChangeToolStyle: (patch: Partial<ActiveToolStyle>) => void;
  animation: AnimationProjectState;
  onChangeAnimation: (updater: (prev: AnimationProjectState) => AnimationProjectState) => void;
  mode: MapMode;
  onChangeMode: (mode: MapMode) => void;
  currentTime: number;
  onJumpToTime: (time: number) => void;
  onAddKeyframeAtPlayhead: () => void;
  onUpdateKeyframeAtId: (id: string) => void;
  onCaptureFollowView: (id: string) => void;
  onTiltTransition: (dir: 'flat-to-tilt' | 'tilt-to-flat') => void;
  autoKey: boolean;
  onToggleAutoKey: (on: boolean) => void;
  onApplyCameraPreset: (kind: CameraPresetKind, target: string) => void;
  animationPickMode: AnimationPickMode;
  onChangeAnimationPickMode: (mode: AnimationPickMode) => void;
  routeDraft: { name: string; lon: number; lat: number }[];
  onAddRouteDraftPoint: (pt: { name: string; lon: number; lat: number }) => void;
  onRemoveRouteDraftPoint: (idx: number) => void;
  onClearRouteDraft: () => void;
  worldCountries: WorldCountryFeature[];
  dataLayer: DataLayerConfig;
  onChangeDataLayer: (patch: Partial<DataLayerConfig>) => void;
  onReplaceDataLayer: (next: DataLayerConfig) => void;
  onClearDataLayer: () => void;
  onAiGenerate: (prompt: string) => Promise<{ message: string; warning?: string }>;
  dataRegions: WorldCountryFeature[];
  onRegionSetChange: (id: 'world' | 'bd-adm1' | 'bd-adm2' | 'bd-adm3') => void;
  geoGroups: Record<string, GeoGroupEntry>;
  surfaceTextures: SurfaceTextureMeta[];
  onLoadAnimationDemo: (demoId: 'dhaka-flyover' | 'world-flight' | 'eu-spotlight' | 'clear') => void;
  onExportProjectJson: () => void;
  onImportProjectJson: (file: File) => void;
}

const COLOR_ROWS: { key: keyof LayerColors; label: string }[] = [
  { key: 'land', label: 'Land / Background' },
  { key: 'water', label: 'Water & Rivers' },
  { key: 'parks', label: 'Parks & Nature' },
  { key: 'buildings', label: 'Buildings' },
  { key: 'highways', label: 'Highways' },
  { key: 'mainRoads', label: 'Main Roads' },
  { key: 'minorStreets', label: 'Minor Streets & Alleys' },
  { key: 'railways', label: 'Railways' },
  { key: 'borders', label: 'Country & Admin Borders' },
  { key: 'labels', label: 'Map Labels' },
  { key: 'frameBg', label: 'Frame & Card BG' },
];

const BLEND_MODES: { id: BlendMode; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'darken', label: 'Darken' },
  { id: 'multiply', label: 'Multiply' },
  { id: 'plus-darker', label: 'Plus darker' },
  { id: 'color-burn', label: 'Color burn' },
  { id: 'lighten', label: 'Lighten' },
  { id: 'screen', label: 'Screen' },
  { id: 'plus-lighter', label: 'Plus lighter' },
  { id: 'color-dodge', label: 'Color dodge' },
  { id: 'overlay', label: 'Overlay' },
  { id: 'soft-light', label: 'Soft light' },
  { id: 'hard-light', label: 'Hard light' },
  { id: 'difference', label: 'Difference' },
  { id: 'exclusion', label: 'Exclusion' },
];

const ARROW_OPTIONS: { id: ArrowHeadStyle; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'dot', label: 'Dot' },
  { id: 'triangle', label: 'Triangle arrow' },
  { id: 'open', label: 'Open arrow' },
];

function AnnotationIcon({ kind }: { kind: MapAnnotation['kind'] }) {
  switch (kind) {
    case 'pin':
      return <MapPin className="w-3.5 h-3.5 text-[#859489] shrink-0" />;
    case 'ellipse':
      return <Circle className="w-3.5 h-3.5 text-[#859489] shrink-0" />;
    case 'rect':
      return <Square className="w-3.5 h-3.5 text-[#859489] shrink-0" />;
    case 'polygon':
      return <Hexagon className="w-3.5 h-3.5 text-[#859489] shrink-0" />;
    case 'star':
      return <Star className="w-3.5 h-3.5 text-[#859489] shrink-0" />;
    case 'text':
      return <Type className="w-3.5 h-3.5 text-[#859489] shrink-0" />;
    default:
      return <PenTool className="w-3.5 h-3.5 text-[#859489] shrink-0" />;
  }
}

export function LeftSidebar({
  collapsed = false,
  searchIndex,
  onSelectLocation,
  ratio,
  onChangeRatio,
  activeTab,
  onChangeTab,
  activeThemeId,
  onApplyTheme,
  activeTemplateId,
  onApplyTemplate,
  onResetDefaults,
  colors,
  onChangeColor,
  layerStyles,
  onChangeLayerStyle,
  design,
  onChangeDesign,
  details,
  onChangeDetails,
  annotations,
  selectedId,
  onSelectAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onClearAnnotations,
  toolStyle,
  onChangeToolStyle,
  animation,
  onChangeAnimation,
  mode,
  onChangeMode,
  currentTime,
  onJumpToTime,
  onAddKeyframeAtPlayhead,
  onUpdateKeyframeAtId,
  onCaptureFollowView,
  onTiltTransition,
  autoKey,
  onToggleAutoKey,
  onApplyCameraPreset,
  animationPickMode,
  onChangeAnimationPickMode,
  routeDraft,
  onAddRouteDraftPoint,
  onRemoveRouteDraftPoint,
  onClearRouteDraft,
  worldCountries,
  dataLayer,
  onChangeDataLayer,
  onReplaceDataLayer,
  onClearDataLayer,
  onAiGenerate,
  dataRegions,
  onRegionSetChange,
  geoGroups,
  surfaceTextures,
  onLoadAnimationDemo,
  onExportProjectJson,
  onImportProjectJson,
}: LeftSidebarProps) {
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [remoteResults, setRemoteResults] = useState<SearchEntry[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [expandedLayer, setExpandedLayer] = useState<LayerKey | null>('highways');
  const fillColorInputRef = useRef<HTMLInputElement | null>(null);
  const strokeColorInputRef = useRef<HTMLInputElement | null>(null);

  const localResults = useMemo(() => searchLocalIndex(searchIndex, query), [searchIndex, query]);

  // Live debounced global geocoding (ArcGIS + Photon + Open-Meteo) with abort cleanup
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setRemoteResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const hits = await searchLocationsOnline(trimmed, controller.signal);
      if (!controller.signal.aborted) {
        setRemoteResults(hits);
      }
    }, 360);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  const combinedResults = useMemo(() => {
    const seen = new Set<string>();
    const merged: SearchEntry[] = [];
    for (const item of [...localResults, ...remoteResults]) {
      const key = `${item.name.toLowerCase()}|${item.lon.toFixed(2)}|${item.lat.toFixed(2)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
      if (merged.length >= 10) break;
    }
    return merged;
  }, [localResults, remoteResults]);

  const handleRemoteSearch = async (term: string) => {
    setSearchingRemote(true);
    setSearchError(null);
    const hit = await geocodeLocationOnline(term);
    setSearchingRemote(false);
    if (hit) {
      onSelectLocation(hit);
      setQuery(hit.name);
      setSearchFocused(false);
    } else {
      setSearchError(`"${term}" not found.`);
    }
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearchError(null);

    const exactLocal = localResults.find(
      (item) =>
        item.name.toLowerCase() === trimmed.toLowerCase() ||
        item.aliases?.some((a) => a.toLowerCase() === trimmed.toLowerCase())
    );
    if (exactLocal) {
      onSelectLocation(exactLocal);
      setSearchFocused(false);
      return;
    }

    setSearchingRemote(true);
    const remote = await geocodeLocationOnline(trimmed);
    setSearchingRemote(false);
    if (remote) {
      onSelectLocation(remote);
      setQuery(remote.name);
      setSearchFocused(false);
    } else if (localResults.length > 0) {
      onSelectLocation(localResults[0]);
      setQuery(localResults[0].name);
      setSearchFocused(false);
    } else {
      setSearchError(`"${trimmed}" not found.`);
    }
  };

  const selectedAnn = annotations.find((a) => a.id === selectedId) ?? null;

  const isClosedShape =
    selectedAnn?.kind === 'rect' ||
    selectedAnn?.kind === 'ellipse' ||
    selectedAnn?.kind === 'polygon' ||
    selectedAnn?.kind === 'star' ||
    (selectedAnn?.kind === 'path' && selectedAnn.closed);

  const currentFillColor =
    selectedAnn && isClosedShape
      ? ((selectedAnn.kind === 'path' ? selectedAnn.fillColor : selectedAnn.fillColor) ??
        selectedAnn.color)
      : toolStyle.fillColor;
  const currentFillOpacity =
    selectedAnn && isClosedShape
      ? ((selectedAnn.kind === 'path' ? selectedAnn.fillOpacity : selectedAnn.fillOpacity) ?? 0.2)
      : toolStyle.fillOpacity;

  const currentBlend: BlendMode = selectedAnn?.blendMode ?? toolStyle.blendMode;
  const currentStrokeColor = selectedAnn ? selectedAnn.color : toolStyle.color;
  const currentStrokeOpacity =
    selectedAnn && 'strokeOpacity' in selectedAnn
      ? (selectedAnn.strokeOpacity ?? 1)
      : toolStyle.strokeOpacity;
  const currentStrokeWidth =
    selectedAnn && 'strokeWidth' in selectedAnn ? selectedAnn.strokeWidth : toolStyle.strokeWidth;
  const currentLineStyle: LineStyle =
    selectedAnn && 'lineStyle' in selectedAnn ? selectedAnn.lineStyle : toolStyle.lineStyle;
  const currentCap: StrokeCap =
    selectedAnn && 'strokeCap' in selectedAnn
      ? (selectedAnn.strokeCap ?? 'round')
      : toolStyle.strokeCap;
  const currentJoin: StrokeJoin =
    selectedAnn && 'strokeJoin' in selectedAnn
      ? (selectedAnn.strokeJoin ?? 'round')
      : toolStyle.strokeJoin;
  const currentStartArrow: ArrowHeadStyle =
    selectedAnn?.kind === 'path' ? (selectedAnn.startArrow ?? 'none') : toolStyle.startArrow;
  const currentEndArrow: ArrowHeadStyle =
    selectedAnn?.kind === 'path' ? (selectedAnn.endArrow ?? 'none') : toolStyle.endArrow;

  const patchActiveOrSelected = (patch: Record<string, unknown>) => {
    if (selectedAnn) {
      onUpdateAnnotation(selectedAnn.id, patch as Partial<MapAnnotation>);
    } else {
      onChangeToolStyle(patch as Partial<ActiveToolStyle>);
    }
  };

  const pickColorWithEyedropper = async (
    fallbackInput: HTMLInputElement | null,
    onPicked: (hex: string) => void
  ) => {
    const win = window as unknown as {
      EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
    };
    if (win.EyeDropper) {
      try {
        const dropper = new win.EyeDropper();
        const result = await dropper.open();
        if (result?.sRGBHex) {
          onPicked(result.sRGBHex);
          return;
        }
      } catch {
        // Cancelled or unavailable — fall back gracefully
        return;
      }
    }
    fallbackInput?.click();
  };

  return (
    <aside
      aria-label="Contextual Inspector"
      className={`shrink-0 bg-[#161D18] flex flex-col h-full overflow-hidden transition-[width] duration-[200ms] [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] ${
        collapsed ? 'w-0 border-l-0' : 'w-[296px] border-l border-[#3C4A41]'
      }`}
    >
      <div className="w-[296px] h-full flex flex-col overflow-hidden">
        {/* Search + Quick Presets + Artboard Ratio */}
        <div className="p-3 border-b border-[#3C4A41] space-y-2.5 shrink-0">
          <div className="relative">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#859489] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 200)}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSearchError(null);
                    setSearchFocused(true);
                  }}
                  placeholder="Search city, district, street..."
                  className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[8px] pl-8 pr-2.5 py-1.5 text-xs text-[#DCE5DC] placeholder:text-[#859489] focus:outline-none focus:border-[#16C784] transition-colors duration-[120ms]"
                />
              </div>
              <button
                type="submit"
                disabled={searchingRemote}
                className="px-2.5 py-1.5 rounded-[8px] bg-[#16C784] hover:bg-[#27E39A] text-[#003822] text-xs font-semibold transition-colors duration-[120ms] cursor-pointer shrink-0 disabled:opacity-50"
              >
                {searchingRemote ? '...' : 'Go'}
              </button>
            </form>

            {searchError && (
              <div className="mt-1.5 text-[11px] text-[#FFB4AB]">{searchError}</div>
            )}

            {searchFocused && query.trim().length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-[#2F3731] border border-[#3C4A41] rounded-[8px] z-30 max-h-60 overflow-y-auto studio-scroll">
                {combinedResults.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onSelectLocation(entry);
                      setQuery(entry.name);
                      setSearchFocused(false);
                    }}
                    className="w-full px-2.5 py-2 text-left hover:bg-[#242C27] flex items-center justify-between gap-2 border-b border-[#3C4A41]/60 cursor-pointer"
                  >
                    <span className="text-xs font-medium text-[#DCE5DC] truncate">
                      {entry.name}
                    </span>
                    <span className="text-[11px] text-[#BBCABE] shrink-0 truncate max-w-[125px]">
                      {entry.subtitle}
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    void handleRemoteSearch(query);
                  }}
                  className="w-full px-2.5 py-2 text-left hover:bg-[#242C27] text-[11px] text-[#47E49E] font-medium cursor-pointer"
                >
                  Find exact street / area &ldquo;{query.trim()}&rdquo;
                </button>
              </div>
            )}
          </div>

          {/* Quick presets */}
          <div className="flex flex-wrap gap-1">
            {QUICK_LOCATION_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setQuery(preset.name === 'World' ? '' : preset.name);
                  onSelectLocation(preset);
                }}
                className="px-2 py-1 rounded-[4px] text-[11px] font-medium bg-[#1A211C] hover:bg-[#242C27] text-[#BBCABE] hover:text-[#DCE5DC] border border-[#3C4A41] transition-colors duration-[120ms] cursor-pointer whitespace-nowrap"
              >
                {preset.name}
              </button>
            ))}
          </div>

          {/* Artboard Ratio */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] font-medium text-[#BBCABE] whitespace-nowrap">
              Artboard Ratio
            </span>
            <div className="flex items-center gap-0.5 bg-[#0E1510] p-0.5 rounded-[8px] border border-[#3C4A41]">
              {(Object.keys(ARTBOARD_DIMENSIONS) as ArtboardRatio[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onChangeRatio(r)}
                  className={`px-2 py-0.5 rounded-[4px] text-[11px] font-mono tabular-nums transition-colors duration-[120ms] cursor-pointer whitespace-nowrap ${
                    ratio === r
                      ? 'bg-[#16C784] text-[#003822] font-bold'
                      : 'text-[#BBCABE] hover:text-[#DCE5DC]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-6 border-b border-[#3C4A41] bg-[#0E1510] shrink-0">
          {(
            [
              {
                id: 'design',
                label: annotations.length > 0 ? `Design (${annotations.length})` : 'Design',
                icon: Sliders,
              },
              { id: 'colors', label: 'Colors', icon: Palette },
              { id: 'layers', label: 'Layers', icon: Layers },
              { id: 'details', label: 'Details', icon: FileText },
              { id: 'data', label: 'Data', icon: BarChart3 },
              { id: 'animate', label: 'Animate', icon: Film },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`py-2 px-0.5 flex items-center justify-center gap-1 text-[10px] font-medium border-b-2 transition-colors duration-[120ms] cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-[#16C784] text-[#47E49E] bg-[#161D18]'
                    : 'border-transparent text-[#859489] hover:text-[#DCE5DC]'
                }`}
              >
                <Icon className="hidden" aria-hidden />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Inspector Body */}
        <div className="flex-1 overflow-y-auto studio-scroll p-3 space-y-3.5">
          {activeTab === 'design' && (
            <div className="space-y-3.5">
              {/* Blending Mode */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-display text-[13px] font-semibold tracking-[0.1px] text-[#DCE5DC]">
                    Blending Mode
                  </span>
                  <span className="text-[11px] text-[#BBCABE]">
                    {selectedAnn ? 'Selected layer' : 'Default tool'}
                  </span>
                </div>
                <select
                  value={currentBlend}
                  onChange={(e) => patchActiveOrSelected({ blendMode: e.target.value as BlendMode })}
                  className="w-full bg-[#1A211C] border border-[#3C4A41] rounded-[8px] px-2.5 py-1.5 text-xs text-[#DCE5DC] focus:outline-none focus:border-[#16C784] cursor-pointer"
                >
                  {BLEND_MODES.map((m) => (
                    <option key={m.id} value={m.id} className="bg-[#161D18]">
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Fill & Stroke Inspector */}
              <div className="p-3 rounded-[10px] bg-[#1A211C] border border-[#3C4A41] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-display text-[13px] font-semibold tracking-[0.1px] text-[#DCE5DC]">
                    Fill &amp; Stroke
                  </span>
                  {selectedAnn && (
                    <button
                      type="button"
                      onClick={() => onDeleteAnnotation(selectedAnn.id)}
                      title="Delete Selected Annotation"
                      className="p-1 rounded-[4px] text-[#FFB4AB] hover:bg-[#93000A]/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Fill (for closed shapes or default tool) */}
                {(isClosedShape || !selectedAnn) && (
                  <div className="space-y-1">
                    <div className="text-[11px] text-[#BBCABE]">Fill</div>
                    <div className="flex items-center gap-2 bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2 py-1.5">
                      <label className="relative w-4 h-4 rounded-[4px] border border-[#859489]/60 overflow-hidden cursor-pointer shrink-0">
                        <span
                          className="block w-full h-full"
                          style={{ backgroundColor: currentFillColor }}
                        />
                        <input
                          ref={fillColorInputRef}
                          type="color"
                          value={currentFillColor}
                          onChange={(e) => patchActiveOrSelected({ fillColor: e.target.value })}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                      </label>
                      <span className="font-mono text-[11px] text-[#DCE5DC] flex-1">
                        {currentFillColor.replace('#', '').toUpperCase()}
                      </span>
                      <button
                        type="button"
                        title="Pick Fill Color"
                        onClick={() =>
                          pickColorWithEyedropper(fillColorInputRef.current, (hex) =>
                            patchActiveOrSelected({ fillColor: hex })
                          )
                        }
                        className="p-0.5 rounded-[4px] text-[#859489] hover:text-[#DCE5DC] cursor-pointer"
                      >
                        <Pipette className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={Math.round(currentFillOpacity * 100)}
                        onChange={(e) => {
                          const pct = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                          patchActiveOrSelected({ fillOpacity: pct / 100 });
                        }}
                        className="w-10 bg-transparent text-right font-mono text-[11px] text-[#DCE5DC] focus:outline-none"
                      />
                      <span className="text-[11px] text-[#859489]">%</span>
                    </div>
                  </div>
                )}

                {/* Stroke Color + Opacity */}
                <div className="space-y-1">
                  <div className="text-[11px] text-[#BBCABE]">Stroke</div>
                  <div className="flex items-center gap-2 bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2 py-1.5">
                    <label className="relative w-4 h-4 rounded-[4px] border border-[#859489]/60 overflow-hidden cursor-pointer shrink-0">
                      <span
                        className="block w-full h-full"
                        style={{ backgroundColor: currentStrokeColor }}
                      />
                      <input
                        ref={strokeColorInputRef}
                        type="color"
                        value={currentStrokeColor}
                        onChange={(e) => patchActiveOrSelected({ color: e.target.value })}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                      />
                    </label>
                    <span className="font-mono text-[11px] text-[#DCE5DC] flex-1">
                      {currentStrokeColor.replace('#', '').toUpperCase()}
                    </span>
                    <button
                      type="button"
                      title="Pick Stroke Color"
                      onClick={() =>
                        pickColorWithEyedropper(strokeColorInputRef.current, (hex) =>
                          patchActiveOrSelected({ color: hex })
                        )
                      }
                      className="p-0.5 rounded-[4px] text-[#859489] hover:text-[#DCE5DC] cursor-pointer"
                    >
                      <Pipette className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={Math.round(currentStrokeOpacity * 100)}
                      onChange={(e) => {
                        const pct = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                        patchActiveOrSelected({ strokeOpacity: pct / 100 });
                      }}
                      className="w-10 bg-transparent text-right font-mono text-[11px] text-[#DCE5DC] focus:outline-none"
                    />
                    <span className="text-[11px] text-[#859489]">%</span>
                  </div>
                </div>

                {/* Weight (pt) */}
                {selectedAnn?.kind !== 'text' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#BBCABE]">Weight (pt)</span>
                    <div className="flex items-center gap-1.5 bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2 py-1 w-24">
                      <input
                        type="number"
                        min={0.5}
                        max={16}
                        step={0.5}
                        value={currentStrokeWidth}
                        onChange={(e) => {
                          const val = Math.max(0.5, Math.min(16, parseFloat(e.target.value) || 1));
                          patchActiveOrSelected({ strokeWidth: val });
                        }}
                        className="w-full bg-transparent font-mono text-xs text-[#DCE5DC] focus:outline-none"
                      />
                      <span className="text-[11px] text-[#859489]">pt</span>
                    </div>
                  </div>
                )}

                {/* Cap & Corner */}
                {selectedAnn?.kind !== 'pin' && selectedAnn?.kind !== 'text' && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#BBCABE]">Cap</span>
                      <div className="grid grid-cols-3 bg-[#0E1510] p-0.5 rounded-[8px] border border-[#3C4A41] w-40">
                        {(['butt', 'round', 'square'] as StrokeCap[]).map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => patchActiveOrSelected({ strokeCap: c })}
                            className={`py-1 rounded-[4px] text-[11px] capitalize cursor-pointer transition-colors duration-[120ms] ${
                              currentCap === c
                                ? 'bg-[#16C784] text-[#003822] font-semibold'
                                : 'text-[#BBCABE] hover:text-[#DCE5DC]'
                            }`}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#BBCABE]">Corner</span>
                      <div className="grid grid-cols-3 bg-[#0E1510] p-0.5 rounded-[8px] border border-[#3C4A41] w-40">
                        {(['miter', 'round', 'bevel'] as StrokeJoin[]).map((j) => (
                          <button
                            key={j}
                            type="button"
                            onClick={() => patchActiveOrSelected({ strokeJoin: j })}
                            className={`py-1 rounded-[4px] text-[11px] capitalize cursor-pointer transition-colors duration-[120ms] ${
                              currentJoin === j
                                ? 'bg-[#16C784] text-[#003822] font-semibold'
                                : 'text-[#BBCABE] hover:text-[#DCE5DC]'
                            }`}
                          >
                            {j}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {/* Start & End point arrows */}
                {((selectedAnn?.kind === 'path' && !selectedAnn.closed) || !selectedAnn) && (
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <div className="space-y-1">
                      <span className="text-[11px] text-[#BBCABE] block">Start point</span>
                      <select
                        value={currentStartArrow}
                        onChange={(e) =>
                          patchActiveOrSelected({ startArrow: e.target.value as ArrowHeadStyle })
                        }
                        className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2 py-1 text-[11px] text-[#DCE5DC] focus:outline-none focus:border-[#16C784] cursor-pointer"
                      >
                        {ARROW_OPTIONS.map((o) => (
                          <option key={o.id} value={o.id} className="bg-[#161D18]">
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[11px] text-[#BBCABE] block">End point</span>
                      <select
                        value={currentEndArrow}
                        onChange={(e) =>
                          patchActiveOrSelected({ endArrow: e.target.value as ArrowHeadStyle })
                        }
                        className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2 py-1 text-[11px] text-[#DCE5DC] focus:outline-none focus:border-[#16C784] cursor-pointer"
                      >
                        {ARROW_OPTIONS.map((o) => (
                          <option key={o.id} value={o.id} className="bg-[#161D18]">
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* Dashed / Dotted toggle */}
                {selectedAnn?.kind !== 'pin' && selectedAnn?.kind !== 'text' && (
                  <div className="flex items-center justify-between pt-0.5">
                    <label className="flex items-center gap-2 text-xs text-[#DCE5DC] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={currentLineStyle !== 'solid'}
                        onChange={(e) =>
                          patchActiveOrSelected({
                            lineStyle: e.target.checked ? 'dashed' : 'solid',
                          })
                        }
                        className="accent-[#16C784] w-3.5 h-3.5 cursor-pointer"
                      />
                      <span>Dashed line</span>
                    </label>
                    {currentLineStyle !== 'solid' && (
                      <div className="flex items-center gap-0.5 bg-[#0E1510] p-0.5 rounded-[4px] border border-[#3C4A41]">
                        {(['dashed', 'dotted'] as LineStyle[]).map((ls) => (
                          <button
                            key={ls}
                            type="button"
                            onClick={() => patchActiveOrSelected({ lineStyle: ls })}
                            className={`px-2 py-0.5 rounded-[4px] text-[10px] capitalize cursor-pointer ${
                              currentLineStyle === ls
                                ? 'bg-[#16C784] text-[#003822] font-semibold'
                                : 'text-[#BBCABE]'
                            }`}
                          >
                            {ls}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Straighten curved 2-pt line */}
                {selectedAnn?.kind === 'path' &&
                  selectedAnn.points.length === 2 &&
                  selectedAnn.controlPoint && (
                    <button
                      type="button"
                      onClick={() => onUpdateAnnotation(selectedAnn.id, { controlPoint: null })}
                      className="w-full py-1.5 rounded-[8px] bg-[#0E1510] hover:bg-[#242C27] border border-[#3C4A41] text-[11px] text-[#DCE5DC] cursor-pointer"
                    >
                      Straighten curve
                    </button>
                  )}

                {/* Label edit for Pin or Text */}
                {(selectedAnn?.kind === 'pin' || selectedAnn?.kind === 'text') && (
                  <div className="space-y-1">
                    <span className="text-[11px] text-[#BBCABE] block">Label text</span>
                    <input
                      type="text"
                      value={selectedAnn.kind === 'pin' ? selectedAnn.label : selectedAnn.text}
                      onChange={(e) => {
                        if (selectedAnn.kind === 'pin') {
                          onUpdateAnnotation(selectedAnn.id, { label: e.target.value });
                        } else {
                          onUpdateAnnotation(selectedAnn.id, { text: e.target.value });
                        }
                      }}
                      className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2.5 py-1.5 text-xs text-[#DCE5DC] focus:outline-none focus:border-[#16C784]"
                    />
                  </div>
                )}
              </div>

              {/* Map Annotations List */}
              <div className="space-y-2 pt-2.5 border-t border-[#3C4A41]">
                <div className="flex items-center justify-between">
                  <span className="font-display text-[13px] font-semibold tracking-[0.1px] text-[#DCE5DC]">
                    Map Annotations ({annotations.length})
                  </span>
                  {annotations.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearAnnotations}
                      className="text-[11px] text-[#FFB4AB] hover:underline cursor-pointer"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {annotations.length === 0 ? (
                  <p className="text-[11px] text-[#859489]">
                    Draw pins, lines, arrows, shapes, or text from the canvas toolbar to customize them here.
                  </p>
                ) : (
                  <div className="space-y-1 max-h-44 overflow-y-auto studio-scroll">
                    {annotations.map((ann, idx) => {
                      const active = ann.id === selectedId;
                      return (
                        <div
                          key={ann.id}
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[8px] border transition-colors duration-[120ms] ${
                            active
                              ? 'bg-[#1E5239] border-[#16C784] text-[#DCE5DC]'
                              : 'bg-[#1A211C] border-[#3C4A41] text-[#BBCABE] hover:bg-[#242C27]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectAnnotation(ann.id)}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <AnnotationIcon kind={ann.kind} />
                            <span className="text-xs truncate">
                              {getAnnotationDisplayName(ann, idx)}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteAnnotation(ann.id)}
                            title="Remove"
                            className="p-1 rounded-[4px] text-[#859489] hover:text-[#FFB4AB] cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Map Vector Geometry & Scale */}
              <div className="space-y-3 pt-2.5 border-t border-[#3C4A41]">
                <div className="font-display text-[13px] font-semibold tracking-[0.1px] text-[#DCE5DC]">
                  Map Geometry &amp; Export
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#BBCABE]">Global stroke scale</span>
                    <span className="font-mono text-[#DCE5DC]">{design.strokeScale.toFixed(1)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={2.4}
                    step={0.1}
                    value={design.strokeScale}
                    onChange={(e) => onChangeDesign({ strokeScale: parseFloat(e.target.value) })}
                    className="w-full accent-[#16C784] cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#BBCABE]">Label font scale</span>
                    <span className="font-mono text-[#DCE5DC]">{design.labelSizeScale.toFixed(1)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.6}
                    step={0.1}
                    value={design.labelSizeScale}
                    onChange={(e) => onChangeDesign({ labelSizeScale: parseFloat(e.target.value) })}
                    className="w-full accent-[#16C784] cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#BBCABE]">Artboard corner radius</span>
                    <span className="font-mono text-[#DCE5DC]">{design.borderRadius}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={28}
                    step={2}
                    value={design.borderRadius}
                    onChange={(e) => onChangeDesign({ borderRadius: parseInt(e.target.value, 10) })}
                    className="w-full accent-[#16C784] cursor-pointer"
                  />
                </div>

                <label className="flex items-center justify-between py-0.5 text-xs text-[#DCE5DC] cursor-pointer">
                  <span>Road casing outline</span>
                  <input
                    type="checkbox"
                    checked={design.roadCasing}
                    onChange={(e) => onChangeDesign({ roadCasing: e.target.checked })}
                    className="accent-[#16C784] w-4 h-4 cursor-pointer"
                  />
                </label>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#BBCABE] whitespace-nowrap">SVG bleed</span>
                  <div className="flex items-center gap-0.5 bg-[#0E1510] p-0.5 rounded-[8px] border border-[#3C4A41]">
                    {[
                      { label: '0px', value: 0 },
                      { label: '8px', value: 8 },
                      { label: '24px', value: 24 },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onChangeDesign({ svgBleedPx: opt.value })}
                        className={`px-2 py-0.5 rounded-[4px] text-[11px] font-mono transition-colors duration-[120ms] cursor-pointer whitespace-nowrap ${
                          design.svgBleedPx === opt.value
                            ? 'bg-[#16C784] text-[#003822] font-bold'
                            : 'text-[#BBCABE] hover:text-[#DCE5DC]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#BBCABE] whitespace-nowrap">Simplification</span>
                  <div className="flex items-center gap-0.5 bg-[#0E1510] p-0.5 rounded-[8px] border border-[#3C4A41]">
                    {(
                      [
                        { id: 'off', label: 'Off' },
                        { id: 'balanced', label: 'Balanced' },
                        { id: 'compact', label: 'Compact' },
                      ] as { id: SvgSimplifyLevel; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeDesign({ svgSimplify: opt.id })}
                        className={`px-1.5 py-0.5 rounded-[4px] text-[11px] transition-colors duration-[120ms] cursor-pointer whitespace-nowrap ${
                          design.svgSimplify === opt.id
                            ? 'bg-[#16C784] text-[#003822] font-bold'
                            : 'text-[#BBCABE] hover:text-[#DCE5DC]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between py-0.5 text-xs text-[#DCE5DC] cursor-pointer">
                  <span>Extrude 3D buildings</span>
                  <input
                    type="checkbox"
                    checked={design.showBuildings3d}
                    onChange={(e) => onChangeDesign({ showBuildings3d: e.target.checked })}
                    className="accent-[#16C784] w-4 h-4 cursor-pointer"
                  />
                </label>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#BBCABE]">Building height scale</span>
                    <span className="font-mono text-[#DCE5DC]">
                      {design.buildings3dHeightScale.toFixed(1)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={3}
                    step={0.1}
                    value={design.buildings3dHeightScale}
                    onChange={(e) =>
                      onChangeDesign({ buildings3dHeightScale: parseFloat(e.target.value) })
                    }
                    className="w-full accent-[#16C784] cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'colors' && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-display text-[13px] font-semibold tracking-[0.1px] text-[#DCE5DC]">
                    Map Templates
                  </span>
                  <span className="text-[11px] text-[#859489]">{MAP_TEMPLATES.length}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {MAP_TEMPLATES.map((tpl) => {
                    const selected = activeTemplateId === tpl.id;
                    const tplTheme = THEME_PRESETS.find((t) => t.id === tpl.themeId);
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => onApplyTemplate(tpl.id)}
                        className={`p-2.5 rounded-[10px] text-left border transition-colors duration-[120ms] cursor-pointer ${
                          selected
                            ? 'bg-[#1E5239] border-[#16C784]'
                            : 'bg-[#1A211C] border-[#3C4A41] hover:bg-[#242C27]'
                        }`}
                      >
                        {tplTheme && (
                          <div className="flex items-center gap-1 mb-1.5">
                            {[
                              tplTheme.colors.land,
                              tplTheme.colors.water,
                              tplTheme.colors.highways,
                              tplTheme.colors.frameBg,
                            ].map((hex, i) => (
                              <span
                                key={i}
                                className="w-3 h-3 rounded-full border border-white/25 shrink-0"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                        )}
                        <div className="text-xs font-medium text-[#DCE5DC] truncate">
                          {tpl.name}
                        </div>
                        <div className="text-[10px] text-[#859489] truncate mt-0.5">
                          {tpl.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2.5 border-t border-[#3C4A41]">
                <div className="flex items-center justify-between">
                  <span className="font-display text-[13px] font-semibold tracking-[0.1px] text-[#DCE5DC]">
                    Theme Presets
                  </span>
                  <span className="text-[11px] text-[#859489]">{THEME_PRESETS.length}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {THEME_PRESETS.map((theme) => {
                    const selected = activeThemeId === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => onApplyTheme(theme.id)}
                        className={`p-2.5 rounded-[10px] text-left border transition-colors duration-[120ms] cursor-pointer ${
                          selected
                            ? 'bg-[#1E5239] border-[#16C784]'
                            : 'bg-[#1A211C] border-[#3C4A41] hover:bg-[#242C27]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 mb-1.5">
                          {[
                            theme.colors.land,
                            theme.colors.water,
                            theme.colors.parks,
                            theme.colors.highways,
                          ].map((hex, i) => (
                            <span
                              key={i}
                              className="w-3.5 h-3.5 rounded-full border border-white/25 shrink-0"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        <div className="text-xs font-medium text-[#DCE5DC] truncate">
                          {theme.name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2.5 border-t border-[#3C4A41]">
                <div className="font-display text-[13px] font-semibold tracking-[0.1px] text-[#DCE5DC]">
                  Custom Layer Colors
                </div>
                <div className="space-y-1.5">
                  {COLOR_ROWS.map((row) => {
                    const val = colors[row.key];
                    return (
                      <div
                        key={row.key}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[8px] bg-[#1A211C] border border-[#3C4A41]"
                      >
                        <span className="text-xs text-[#DCE5DC] truncate">{row.label}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="text"
                            value={val.toUpperCase()}
                            onChange={(e) => {
                              const next = e.target.value;
                              if (/^#[0-9A-Fa-f]{0,6}$/.test(next)) {
                                onChangeColor(row.key, next);
                              }
                            }}
                            className="w-16 bg-transparent text-right font-mono text-[11px] text-[#BBCABE] focus:text-[#DCE5DC] focus:outline-none"
                          />
                          <label className="relative w-5 h-5 rounded-[4px] border border-[#859489]/60 overflow-hidden cursor-pointer shrink-0">
                            <span
                              className="block w-full h-full"
                              style={{ backgroundColor: val }}
                            />
                            <input
                              type="color"
                              value={/^#[0-9A-Fa-f]{6}$/.test(val) ? val : '#ffffff'}
                              onChange={(e) => onChangeColor(row.key, e.target.value)}
                              className="absolute inset-0 opacity-0 cursor-pointer"
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {activeTab === 'layers' && (
            <div className="space-y-2">
              <div className="font-display text-[13px] font-semibold tracking-[0.1px] text-[#DCE5DC]">
                Vector Layers
              </div>

              <div className="space-y-1.5">
                {LAYER_META.map((layer) => {
                  const style = layerStyles[layer.key];
                  const isExpanded = expandedLayer === layer.key;
                  const layerColor = layer.colorKey ? colors[layer.colorKey] : '#16C784';

                  return (
                    <div
                      key={layer.key}
                      className="rounded-[10px] bg-[#1A211C] border border-[#3C4A41] overflow-hidden"
                    >
                      <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                        <button
                          type="button"
                          onClick={() => setExpandedLayer(isExpanded ? null : layer.key)}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-[#859489] shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-[#859489] shrink-0" />
                          )}
                          <span className="text-xs font-medium text-[#DCE5DC] truncate">
                            {layer.label}
                          </span>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          {layer.colorKey && (
                            <label
                              title="Edit layer color"
                              className="relative w-4 h-4 rounded-[4px] border border-[#859489]/60 overflow-hidden cursor-pointer"
                            >
                              <span
                                className="block w-full h-full"
                                style={{ backgroundColor: layerColor }}
                              />
                              <input
                                type="color"
                                value={
                                  /^#[0-9A-Fa-f]{6}$/.test(layerColor)
                                    ? layerColor
                                    : '#ffffff'
                                }
                                onChange={(e) => onChangeColor(layer.colorKey!, e.target.value)}
                                className="absolute inset-0 opacity-0 cursor-pointer"
                              />
                            </label>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              onChangeLayerStyle(layer.key, { visible: !style.visible })
                            }
                            aria-label={`Toggle ${layer.label}`}
                            className="p-1 rounded-[4px] hover:bg-[#242C27] text-[#DCE5DC] cursor-pointer"
                          >
                            {style.visible ? (
                              <Eye className="w-3.5 h-3.5 text-[#47E49E]" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5 text-[#859489]" />
                            )}
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="px-3 pb-3 pt-2 border-t border-[#3C4A41] space-y-2.5 bg-[#0E1510]">
                          <div className="flex items-center justify-between text-[11px] text-[#859489]">
                            <span>SVG group</span>
                            <span className="font-mono text-[#BBCABE]">#{layer.svgId}</span>
                          </div>

                          {layer.hasStroke && (
                            <>
                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="text-[#BBCABE]">Stroke width</span>
                                  <span className="font-mono text-[#DCE5DC]">
                                    {style.strokeWidth.toFixed(1)} px
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={0.2}
                                  max={5}
                                  step={0.1}
                                  value={style.strokeWidth}
                                  onChange={(e) =>
                                    onChangeLayerStyle(layer.key, {
                                      strokeWidth: parseFloat(e.target.value),
                                    })
                                  }
                                  className="w-full accent-[#16C784] cursor-pointer"
                                />
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] text-[#BBCABE]">Line style</span>
                                <div className="flex items-center gap-0.5 bg-[#1A211C] p-0.5 rounded-[8px] border border-[#3C4A41]">
                                  {(['solid', 'dashed', 'dotted'] as LineStyle[]).map((ls) => (
                                    <button
                                      key={ls}
                                      type="button"
                                      onClick={() =>
                                        onChangeLayerStyle(layer.key, { lineStyle: ls })
                                      }
                                      className={`px-2 py-0.5 rounded-[4px] text-[10px] capitalize cursor-pointer ${
                                        style.lineStyle === ls
                                          ? 'bg-[#16C784] text-[#003822] font-semibold'
                                          : 'text-[#BBCABE] hover:text-[#DCE5DC]'
                                      }`}
                                    >
                                      {ls}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </>
                          )}

                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-[#BBCABE]">Opacity</span>
                              <span className="font-mono text-[#DCE5DC]">
                                {Math.round(style.opacity * 100)}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0.1}
                              max={1}
                              step={0.05}
                              value={style.opacity}
                              onChange={(e) =>
                                onChangeLayerStyle(layer.key, {
                                  opacity: parseFloat(e.target.value),
                                })
                              }
                              className="w-full accent-[#16C784] cursor-pointer"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'details' && (
            <div className="space-y-4">
              <div className="space-y-2.5">
                <div className="font-display text-[13px] font-semibold tracking-[0.1px] text-[#DCE5DC]">
                  Poster Title &amp; Overlays
                </div>

                <div className="space-y-1.5 pb-1">
                  <span className="text-xs text-[#BBCABE] block">Frame layout style</span>
                  <div className="grid grid-cols-3 gap-1 bg-[#0E1510] p-0.5 rounded-[8px] border border-[#3C4A41]">
                    {(
                      [
                        { id: 'clean', label: 'Clean' },
                        { id: 'poster-footer', label: 'Poster' },
                        { id: 'full-bleed', label: 'Full Bleed' },
                      ] as { id: FrameStyle; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeDetails({ frameStyle: opt.id })}
                        className={`px-2 py-1 rounded-[4px] text-[11px] transition-colors duration-[120ms] cursor-pointer whitespace-nowrap ${
                          details.frameStyle === opt.id
                            ? 'bg-[#16C784] text-[#003822] font-semibold'
                            : 'text-[#BBCABE] hover:text-[#DCE5DC]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between py-0.5 text-xs text-[#DCE5DC] cursor-pointer">
                  <span>Show title card</span>
                  <input
                    type="checkbox"
                    checked={details.showTitleCard}
                    onChange={(e) => onChangeDetails({ showTitleCard: e.target.checked })}
                    className="accent-[#16C784] w-4 h-4 cursor-pointer"
                  />
                </label>

                <div className="space-y-2">
                  <input
                    type="text"
                    value={details.title}
                    onChange={(e) => onChangeDetails({ title: e.target.value })}
                    placeholder="Map Title (e.g. DHAKA)"
                    className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2.5 py-1.5 text-xs text-[#DCE5DC] placeholder:text-[#859489] focus:outline-none focus:border-[#16C784]"
                  />
                  <input
                    type="text"
                    value={details.subtitle}
                    onChange={(e) => onChangeDetails({ subtitle: e.target.value })}
                    placeholder="Subtitle / Coordinates"
                    className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2.5 py-1.5 text-xs font-mono text-[#BBCABE] placeholder:text-[#859489] focus:outline-none focus:border-[#16C784]"
                  />
                </div>

                <label className="flex items-center justify-between py-0.5 text-xs text-[#DCE5DC] cursor-pointer">
                  <span>Show compass rose</span>
                  <input
                    type="checkbox"
                    checked={details.showCompass}
                    onChange={(e) => onChangeDetails({ showCompass: e.target.checked })}
                    className="accent-[#16C784] w-4 h-4 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between py-0.5 text-xs text-[#DCE5DC] cursor-pointer">
                  <span>Show scale bar</span>
                  <input
                    type="checkbox"
                    checked={details.showScaleBar}
                    onChange={(e) => onChangeDetails({ showScaleBar: e.target.checked })}
                    className="accent-[#16C784] w-4 h-4 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between py-0.5 text-xs text-[#DCE5DC] cursor-pointer">
                  <span>Show cartographic grid</span>
                  <input
                    type="checkbox"
                    checked={details.showGridOverlay}
                    onChange={(e) => onChangeDetails({ showGridOverlay: e.target.checked })}
                    className="accent-[#16C784] w-4 h-4 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between py-0.5 text-xs text-[#DCE5DC] cursor-pointer">
                  <span>Show poster frame border</span>
                  <input
                    type="checkbox"
                    checked={details.showFrameBorder}
                    onChange={(e) => onChangeDetails({ showFrameBorder: e.target.checked })}
                    className="accent-[#16C784] w-4 h-4 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between py-0.5 text-xs text-[#DCE5DC] cursor-pointer">
                  <span>Show OSM attribution note</span>
                  <input
                    type="checkbox"
                    checked={details.showAttribution}
                    onChange={(e) => onChangeDetails({ showAttribution: e.target.checked })}
                    className="accent-[#16C784] w-4 h-4 cursor-pointer"
                  />
                </label>
              </div>

              <div className="space-y-2 pt-3 border-t border-[#3C4A41]">
                <div className="font-display text-[13px] font-semibold tracking-[0.1px] text-[#DCE5DC]">
                  Data Source &amp; License
                </div>
                <div className="p-2.5 rounded-[10px] bg-[#1A211C] border border-[#3C4A41] space-y-2 text-[11px] text-[#BBCABE]">
                  <div className="flex items-start gap-2">
                    <Info className="w-3.5 h-3.5 text-[#47E49E] shrink-0 mt-0.5" />
                    <span>
                      Worldwide streets, alleys, landuse areas, buildings &amp; railways stream on GPU from OpenStreetMap via OpenFreeMap (ODbL).
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Info className="w-3.5 h-3.5 text-[#FFC24D] shrink-0 mt-0.5" />
                    <span>
                      ODbL requires &ldquo;© OpenStreetMap contributors&rdquo; attribution for commercial/microstock use of OSM-derived maps.
                    </span>
                  </div>
                </div>
              </div>
              <div className="space-y-2 pt-3 border-t border-[#3C4A41]">
                <div className="font-display text-[13px] font-semibold tracking-[0.1px] text-[#DCE5DC]">
                  Saved Workspace
                </div>
                <button
                  type="button"
                  onClick={onResetDefaults}
                  className="w-full py-2 px-3 rounded-[8px] bg-[#1A211C] hover:bg-[#242C27] border border-[#3C4A41] text-xs font-medium text-[#BBCABE] hover:text-[#DCE5DC] flex items-center justify-center gap-2 transition-colors duration-[120ms] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Saved Settings</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'data' && (
            <DataPanel
              dataLayer={dataLayer}
              worldCountries={dataRegions}
              onRegionSetChange={onRegionSetChange}
              onChange={onChangeDataLayer}
              onReplace={onReplaceDataLayer}
              onClear={onClearDataLayer}
              onAiGenerate={onAiGenerate}
            />
          )}

          {activeTab === 'animate' && (
            <AnimatePanel
              mode={mode}
              onChangeMode={onChangeMode}
              animation={animation}
              onChangeAnimation={onChangeAnimation}
              currentTime={currentTime}
              onJumpToTime={onJumpToTime}
              onAddKeyframeAtPlayhead={onAddKeyframeAtPlayhead}
              onUpdateKeyframeAtId={onUpdateKeyframeAtId}
              onCaptureFollowView={onCaptureFollowView}
              onTiltTransition={onTiltTransition}
              autoKey={autoKey}
              onToggleAutoKey={onToggleAutoKey}
              onApplyCameraPreset={onApplyCameraPreset}
              pickMode={animationPickMode}
              onChangePickMode={onChangeAnimationPickMode}
              routeDraft={routeDraft}
              onAddRouteDraftPoint={onAddRouteDraftPoint}
              onRemoveRouteDraftPoint={onRemoveRouteDraftPoint}
              onClearRouteDraft={onClearRouteDraft}
              annotations={annotations}
              searchIndex={searchIndex}
              worldCountries={worldCountries}
              geoGroups={geoGroups}
              surfaceTextures={surfaceTextures}
              activeTemplateId={activeTemplateId}
              onApplyTemplate={onApplyTemplate}
              onLoadDemo={onLoadAnimationDemo}
              onExportProjectJson={onExportProjectJson}
              onImportProjectJson={onImportProjectJson}
            />
          )}
        </div>
      </div>
    </aside>
  );
}
