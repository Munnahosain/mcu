import { useCallback, useEffect, useRef, useState } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { LeftSidebar } from './components/LeftSidebar';
import { MapViewportCanvas } from './components/MapViewportCanvas';
import { TimelineDock } from './components/TimelineDock';
import { TopBar } from './components/TopBar';
import { MAP_TEMPLATES, THEME_PRESETS } from './constants/themes';
import type {
  ActiveToolStyle,
  AnimationPickMode,
  AnimationProjectState,
  ArtboardRatio,
  GeoGroupEntry,
  LayerColors,
  LayerKey,
  LayerStyle,
  LayerStyleMap,
  MapAnnotation,
  MapDesignConfig,
  DataLayerConfig,
  MapDetailsConfig,
  MapMode,
  MapViewport,
  SearchEntry,
  SidebarTab,
  SurfaceTextureMeta,
  ToolMode,
  WorldCountryFeature,
} from './types/map';
import { cameraAtTime, hasCameraMotion, hitTestWorldCountry } from './utils/animationEngine';
import {
  buildCameraPreset,
  CAMERA_PRESETS,
  presetBlockedReason,
  type CameraPresetKind,
} from './utils/cameraPresets';
import {
  loadGeoGroups,
  loadSurfaceTextures,
  loadTextureImage,
  loadWorldCountries,
} from './utils/studioAssets';
import { exportRasterFile, exportSvgFile, exportVisibleCsv } from './utils/exportMap';
import { DEFAULT_ADVANCED_OPTIONS, runAdvancedExport, type AdvancedExportOptions } from './utils/exportAdvanced';
import { ExportDialog } from './components/ExportDialog';
import { itemId, payForDownload } from './utils/credits';
import { boundsOfCountries, groupsToDataLayer, requestMapConfig, requestMetadata } from './utils/aiAssist';
import { loadLocalSearchIndex } from './utils/searchService';
import {
  clearStudioSettings,
  DEFAULT_ANIMATION_STATE,
  DEFAULT_DATA_LAYER,
  getDefaultStudioState,
  loadStudioSettings,
  saveStudioSettings,
  type PersistedStudioState,
} from './utils/storage';
import { exportMapAnimationVideo } from './utils/videoExporter';
import { BANGLADESH_BOUNDS, loadRegionSet, type RegionSetId } from './utils/regionSets';
import { exportMapAnimationGif } from './utils/gifExporter';

export default function App() {
  const [savedInit] = useState<PersistedStudioState>(() => loadStudioSettings());
  const [searchIndex, setSearchIndex] = useState<SearchEntry[]>([]);
  const mapInstanceRef = useRef<MapLibreMap | null>(null);

  const [ratio, setRatio] = useState<ArtboardRatio>(savedInit.ratio);
  const [mode, setMode] = useState<MapMode>(savedInit.mode);
  const [activeTab, setActiveTab] = useState<SidebarTab>(savedInit.activeTab);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(savedInit.inspectorOpen);
  const [timelineOpen, setTimelineOpen] = useState<boolean>(savedInit.timelineOpen);
  const [activeThemeId, setActiveThemeId] = useState<string>(savedInit.activeThemeId);
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(
    savedInit.activeTemplateId
  );
  const [colors, setColors] = useState<LayerColors>(savedInit.colors);
  const [layerStyles, setLayerStyles] = useState<LayerStyleMap>(savedInit.layerStyles);

  const [design, setDesign] = useState<MapDesignConfig>(savedInit.design);
  const [details, setDetails] = useState<MapDetailsConfig>(savedInit.details);
  const [viewport, setViewport] = useState<MapViewport>(savedInit.viewport);

  const [flyToTarget, setFlyToTarget] = useState<{
    lon: number;
    lat: number;
    zoom: number;
    seq: number;
  } | null>(null);
  const flySeqRef = useRef(0);

  const [locationSlug, setLocationSlug] = useState(savedInit.locationSlug);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((msg: string) => {
    setExportNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setExportNotice(null);
    }, 5000);
  }, []);

  const [tool, setTool] = useState<ToolMode>('move');
  const [toolStyle, setToolStyle] = useState<ActiveToolStyle>(savedInit.toolStyle);

  const [annotations, setAnnotations] = useState<MapAnnotation[]>(savedInit.annotations);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const historyRef = useRef<MapAnnotation[][]>([savedInit.annotations]);
  const historyIdxRef = useRef<number>(0);
  const [, setHistoryVersion] = useState(0);

  // Motion & Surface Texture State
  const [animation, setAnimationRaw] = useState<AnimationProjectState>(savedInit.animation);
  const animationRef = useRef<AnimationProjectState>(animation);
  animationRef.current = animation;
  const animHistoryRef = useRef<{ past: AnimationProjectState[]; future: AnimationProjectState[] }>({
    past: [],
    future: [],
  });
  const animBatchRef = useRef<{ snapshot: AnimationProjectState; pushed: boolean } | null>(null);
  const animLastPushRef = useRef(0);
  const [, setAnimHistoryVersion] = useState(0);

  // All animation edits go through here so they can be undone. Drags run as one batch (one undo step);
  // rapid-fire edits (sliders, typing) are coalesced.
  const setAnimation = useCallback(
    (updater: AnimationProjectState | ((prev: AnimationProjectState) => AnimationProjectState)) => {
      const prev = animationRef.current;
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next === prev) return;
      const hist = animHistoryRef.current;
      const batch = animBatchRef.current;
      if (batch) {
        if (!batch.pushed) {
          hist.past.push(batch.snapshot);
          batch.pushed = true;
          hist.future = [];
        }
      } else {
        const now = performance.now();
        if (now - animLastPushRef.current > 400) {
          hist.past.push(prev);
          hist.future = [];
        }
        animLastPushRef.current = now;
      }
      if (hist.past.length > 100) hist.past.shift();
      animationRef.current = next;
      setAnimationRaw(next);
      setAnimHistoryVersion((v) => v + 1);
    },
    []
  );

  const beginAnimBatch = useCallback(() => {
    animBatchRef.current = { snapshot: animationRef.current, pushed: false };
  }, []);
  const endAnimBatch = useCallback(() => {
    animBatchRef.current = null;
    animLastPushRef.current = 0;
  }, []);
  const [dataLayer, setDataLayer] = useState<DataLayerConfig>(savedInit.dataLayer);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [exportOptions, setExportOptions] = useState<AdvancedExportOptions>({
    ...DEFAULT_ADVANCED_OPTIONS,
    ratios: [savedInit.ratio],
  });
  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [autoKey, setAutoKey] = useState(false);
  const [animationPickMode, setAnimationPickMode] = useState<AnimationPickMode>(null);
  const [routeDraft, setRouteDraft] = useState<{ name: string; lon: number; lat: number }[]>([]);

  const [worldCountries, setWorldCountries] = useState<WorldCountryFeature[]>([]);
  const [regionData, setRegionData] = useState<WorldCountryFeature[]>([]);
  const [geoGroups, setGeoGroups] = useState<Record<string, GeoGroupEntry>>({});
  const [surfaceTextures, setSurfaceTextures] = useState<SurfaceTextureMeta[]>([]);
  const [textureImage, setTextureImage] = useState<HTMLImageElement | null>(null);

  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [videoProgressLabel, setVideoProgressLabel] = useState<string | null>(null);
  const videoAbortRef = useRef<AbortController | null>(null);

  const pushHistory = useCallback((next: MapAnnotation[]) => {
    const truncated = historyRef.current.slice(0, historyIdxRef.current + 1);
    truncated.push(next);
    historyRef.current = truncated;
    historyIdxRef.current = truncated.length - 1;
    setAnnotations(next);
    setHistoryVersion((v) => v + 1);
  }, []);

  const canUndo = historyIdxRef.current > 0;
  const canRedo = historyIdxRef.current < historyRef.current.length - 1;

  const handleUndo = useCallback(() => {
    if (historyIdxRef.current <= 0) return;
    historyIdxRef.current -= 1;
    setAnnotations(historyRef.current[historyIdxRef.current]);
    setSelectedId(null);
    setHistoryVersion((v) => v + 1);
  }, []);

  const handleRedo = useCallback(() => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    historyIdxRef.current += 1;
    setAnnotations(historyRef.current[historyIdxRef.current]);
    setSelectedId(null);
    setHistoryVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    loadLocalSearchIndex().then(setSearchIndex).catch(() => {});
    loadWorldCountries().then(setWorldCountries).catch(() => {});
    loadGeoGroups().then(setGeoGroups).catch(() => {});
    loadSurfaceTextures().then(setSurfaceTextures).catch(() => {});
  }, []);

  useEffect(() => {
    const texId = animation.texture.textureId;
    if (!texId || texId === 'none') {
      setTextureImage(null);
      return;
    }
    if (surfaceTextures.length === 0) return;
    loadTextureImage(texId, surfaceTextures).then(setTextureImage).catch(() => {});
  }, [animation.texture.textureId, surfaceTextures]);

  // Sync camera with animation keyframes at time `t`
  const syncCameraToTime = useCallback(
    (t: number) => {
      const map = mapInstanceRef.current;
      if (!map || !hasCameraMotion(animation)) return;
      const cam = cameraAtTime(animation, t, viewport);
      map.jumpTo({
        center: [cam.centerLon, cam.centerLat],
        zoom: cam.zoom,
        pitch: cam.pitch,
        bearing: cam.bearing,
      });
    },
    [animation, viewport]
  );

  // Latest-value refs so timeline callbacks created mid-drag never read a stale animation/time.
  const syncCameraRef = useRef(syncCameraToTime);
  syncCameraRef.current = syncCameraToTime;
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;

  const handleResyncCamera = useCallback(() => {
    requestAnimationFrame(() => syncCameraRef.current(currentTimeRef.current));
  }, []);

  const handleAnimationUndo = useCallback(() => {
    const hist = animHistoryRef.current;
    const prev = hist.past.pop();
    if (!prev) return;
    hist.future.push(animationRef.current);
    animationRef.current = prev;
    setAnimationRaw(prev);
    setAnimHistoryVersion((v) => v + 1);
    handleResyncCamera();
  }, [handleResyncCamera]);

  const handleAnimationRedo = useCallback(() => {
    const hist = animHistoryRef.current;
    const next = hist.future.pop();
    if (!next) return;
    hist.past.push(animationRef.current);
    animationRef.current = next;
    setAnimationRaw(next);
    setAnimHistoryVersion((v) => v + 1);
    handleResyncCamera();
  }, [handleResyncCamera]);

  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const isExportingRef = useRef(isExportingVideo);
  isExportingRef.current = isExportingVideo;

  // While an animation drives the camera, keep the saved viewport still. Updating it on every
  // frame re-rendered the whole studio and restarted the playback loop, which made it stutter.
  const handleViewportSync = useCallback((next: MapViewport) => {
    if (!isPlayingRef.current && !isExportingRef.current) setViewport(next);
  }, []);

  const wasAnimatingRef = useRef(false);
  useEffect(() => {
    const animating = isPlaying || isExportingVideo;
    const map = mapInstanceRef.current;
    if (wasAnimatingRef.current && !animating && map) {
      const c = map.getCenter();
      setViewport({ centerLon: c.lng, centerLat: c.lat, zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() });
    }
    wasAnimatingRef.current = animating;
  }, [isPlaying, isExportingVideo]);

  const readMapCamera = useCallback((): MapViewport => {
    const map = mapInstanceRef.current;
    if (!map) return viewportRef.current;
    const c = map.getCenter();
    return {
      centerLon: c.lng,
      centerLat: c.lat,
      zoom: map.getZoom(),
      pitch: map.getPitch(),
      bearing: map.getBearing(),
    };
  }, []);

  /** Creates or overwrites the camera keyframe at `time` (within 0.05s). Returns the rounded time. */
  const upsertKeyframeAt = useCallback(
    (time: number, cam: MapViewport): number => {
      const t = Number(time.toFixed(2));
      setAnimation((prev) => {
        const existing = prev.keyframes.find((k) => Math.abs(k.time - t) < 0.05);
        const keyframes = existing
          ? prev.keyframes.map((k) => (k.id === existing.id ? { ...k, ...cam } : k))
          : [
              ...prev.keyframes,
              { id: `kf-${Date.now()}`, time: t, ...cam, easing: 'easeInOutCubic' as const },
            ];
        return { ...prev, keyframes };
      });
      return t;
    },
    [setAnimation]
  );

  // Auto-key: when on, finishing a pan / zoom / tilt / rotate by hand saves a keyframe at the playhead.
  useEffect(() => {
    if (!autoKey) return;
    const map = mapInstanceRef.current;
    if (!map) return;
    const onMoveEnd = (e: { originalEvent?: unknown }) => {
      if (!e.originalEvent || isPlayingRef.current) return;
      upsertKeyframeAt(currentTimeRef.current, readMapCamera());
    };
    map.on('moveend', onMoveEnd);
    return () => {
      map.off('moveend', onMoveEnd);
    };
  }, [autoKey, upsertKeyframeAt, readMapCamera]);

  // Playback Loop
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      setCurrentTime((prev) => {
        let next = prev + dt;
        if (next >= animation.duration) {
          if (loop) {
            next = 0;
          } else {
            next = animation.duration;
            setIsPlaying(false);
          }
        }
        syncCameraToTime(next);
        return next;
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, animation.duration, loop, syncCameraToTime]);

  // Auto-save all studio settings, styles, viewport, annotations, and animation state
  const latestStateRef = useRef<PersistedStudioState>(savedInit);
  useEffect(() => {
    const snapshot: PersistedStudioState = {
      ratio,
      mode,
      activeTab,
      inspectorOpen,
      timelineOpen,
      activeThemeId,
      activeTemplateId,
      colors,
      layerStyles,
      design,
      details,
      viewport,
      locationSlug,
      toolStyle,
      annotations,
      animation,
      dataLayer,
    };
    latestStateRef.current = snapshot;
    const timer = window.setTimeout(() => {
      saveStudioSettings(snapshot);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [
    ratio,
    mode,
    activeTab,
    inspectorOpen,
    timelineOpen,
    activeThemeId,
    activeTemplateId,
    colors,
    layerStyles,
    design,
    details,
    viewport,
    locationSlug,
    toolStyle,
    annotations,
    animation,
    dataLayer,
  ]);

  useEffect(() => {
    const flushSave = () => saveStudioSettings(latestStateRef.current);
    window.addEventListener('beforeunload', flushSave);
    return () => window.removeEventListener('beforeunload', flushSave);
  }, []);

  const handleApplyTheme = (themeId: string) => {
    const preset = THEME_PRESETS.find((t) => t.id === themeId);
    if (!preset) return;
    setActiveThemeId(preset.id);
    setActiveTemplateId(null);
    setColors({ ...preset.colors });
  };

  const handleApplyTemplate = (templateId: string) => {
    const tpl = MAP_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    setActiveTemplateId(tpl.id);
    const theme = THEME_PRESETS.find((t) => t.id === tpl.themeId);
    if (theme) {
      setActiveThemeId(theme.id);
      setColors({ ...theme.colors });
    }
    if (tpl.ratio) setRatio(tpl.ratio);
    if (tpl.mode) setMode(tpl.mode);
    if (tpl.designPatch) {
      setDesign((prev) => ({ ...prev, ...tpl.designPatch }));
    }
    if (tpl.detailsPatch) {
      setDetails((prev) => ({ ...prev, ...tpl.detailsPatch }));
    }
    if (tpl.layerPatch) {
      setLayerStyles((prev) => {
        const next = { ...prev };
        for (const [k, patch] of Object.entries(tpl.layerPatch!)) {
          const key = k as LayerKey;
          next[key] = { ...next[key], ...patch };
        }
        return next;
      });
    }
    setAnimation((prev) => ({
      ...prev,
      baseMapStyle: tpl.baseMapStyle ?? 'vector',
      ...(tpl.texture ? { texture: tpl.texture } : {}),
    }));
  };

  const handleChangeColor = (key: keyof LayerColors, value: string) => {
    setColors((prev) => ({ ...prev, [key]: value }));
  };

  const handleChangeLayerStyle = (key: LayerKey, patch: Partial<LayerStyle>) => {
    setLayerStyles((prev) => ({
      ...prev,
      [key]: { ...prev[key], ...patch },
    }));
  };

  const flyTo = (lon: number, lat: number, zoom: number) => {
    flySeqRef.current += 1;
    setFlyToTarget({ lon, lat, zoom, seq: flySeqRef.current });
  };

  const handleSelectLocation = (entry: SearchEntry) => {
    flyTo(entry.lon, entry.lat, entry.zoom);
    setLocationSlug(entry.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'map');
    setDetails((prev) => ({
      ...prev,
      title: entry.name.toUpperCase(),
      subtitle: `${entry.lat.toFixed(2)}° N, ${entry.lon.toFixed(2)}° E`,
    }));
  };

  const handleAddAnnotation = (ann: MapAnnotation) => {
    pushHistory([...annotations, ann]);
  };

  const handleUpdateAnnotation = (
    id: string,
    patch: Partial<MapAnnotation>,
    recordHistory = true
  ) => {
    const next = annotations.map((a) =>
      a.id === id ? ({ ...a, ...patch } as MapAnnotation) : a
    );
    if (recordHistory) {
      pushHistory(next);
    } else {
      setAnnotations(next);
      historyRef.current[historyIdxRef.current] = next;
    }
  };

  const handleDeleteAnnotation = (id: string) => {
    pushHistory(annotations.filter((a) => a.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const handleClearAnnotations = () => {
    if (annotations.length === 0) return;
    pushHistory([]);
    setSelectedId(null);
  };

  const handleResetDefaults = () => {
    clearStudioSettings();
    const def = getDefaultStudioState();
    setRatio(def.ratio);
    setMode(def.mode);
    setActiveThemeId(def.activeThemeId);
    setActiveTemplateId(def.activeTemplateId);
    setColors(def.colors);
    setLayerStyles(def.layerStyles);
    setDesign(def.design);
    setDetails(def.details);
    setToolStyle(def.toolStyle);
    setLocationSlug(def.locationSlug);
    setAnimation(def.animation);
    setDataLayer(def.dataLayer);
    setCurrentTime(0);
    setIsPlaying(false);
    pushHistory([]);
    setSelectedId(null);
    flyTo(def.viewport.centerLon, def.viewport.centerLat, def.viewport.zoom);
    showNotice('Settings reset to defaults');
  };

  const handleAddKeyframeAtPlayhead = () => {
    const t = upsertKeyframeAt(currentTime, readMapCamera());
    setTimelineOpen(true);
    showNotice(`Camera stop saved @ ${t.toFixed(1)}s`);
  };

  // One-click 2D <-> 3D camera move: two keyframes at the playhead that tilt/rotate the current view.
  const handleTiltTransition = (dir: 'flat-to-tilt' | 'tilt-to-flat') => {
    const cam = readMapCamera();
    const dur = animation.duration;
    const span = Math.min(2.5, dur);
    let t0 = Number(currentTime.toFixed(2));
    if (t0 + span > dur) t0 = Math.max(0, Number((dur - span).toFixed(2)));
    const t1 = Number((t0 + span).toFixed(2));
    const TILT = 55;
    const TURN = -24;
    const tilted = cam.pitch > 5;
    const from: MapViewport =
      dir === 'flat-to-tilt'
        ? { ...cam, pitch: 0 }
        : tilted
          ? cam
          : { ...cam, pitch: TILT, bearing: cam.bearing + TURN };
    const to: MapViewport =
      dir === 'flat-to-tilt' ? { ...cam, pitch: TILT, bearing: cam.bearing + TURN } : { ...cam, pitch: 0, bearing: 0 };
    const stamp = Date.now();
    setAnimation((prev) => ({
      ...prev,
      keyframes: [
        ...prev.keyframes.filter((k) => k.time < t0 - 0.05 || k.time > t1 + 0.05),
        { id: `kf-${stamp}-a`, time: t0, ...from, easing: 'easeInOutCubic', viewEasing: 'easeInOutCubic' },
        { id: `kf-${stamp}-b`, time: t1, ...to, easing: 'easeInOutCubic', viewEasing: 'easeInOutCubic' },
      ],
    }));
    setTimelineOpen(true);
    setIsPlaying(false);
    setCurrentTime(t0);
    handleResyncCamera();
    showNotice(dir === 'flat-to-tilt' ? `2D to 3D tilt ${t0.toFixed(1)}s to ${t1.toFixed(1)}s` : `3D to 2D ${t0.toFixed(1)}s to ${t1.toFixed(1)}s`);
  };

  const handleJumpToTime = (t: number) => {
    setIsPlaying(false);
    setCurrentTime(t);
    syncCameraToTime(t);
  };

  const handleUpdateKeyframeAtId = (id: string) => {
    const map = mapInstanceRef.current;
    const c = map ? map.getCenter() : { lng: viewport.centerLon, lat: viewport.centerLat };
    const zoom = map ? map.getZoom() : viewport.zoom;
    const pitch = map ? map.getPitch() : viewport.pitch;
    const bearing = map ? map.getBearing() : viewport.bearing;
    setAnimation((prev) => ({
      ...prev,
      keyframes: prev.keyframes.map((k) =>
        k.id === id ? { ...k, centerLon: c.lng, centerLat: c.lat, zoom, pitch, bearing } : k
      ),
    }));
    showNotice('Camera stop updated');
  };

  const handleCaptureFollowView = (id: string) => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const zoom = Number(map.getZoom().toFixed(2));
    const pitch = Math.round(map.getPitch());
    const bearing = Math.round(map.getBearing());
    setAnimation((prev) => ({
      ...prev,
      followClips: (prev.followClips ?? []).map((c) =>
        c.id === id ? { ...c, zoom, pitch, bearing: c.autoBearing ? c.bearing : bearing } : c
      ),
    }));
    showNotice('Follow camera view saved');
  };

  const handleCameraPreset = (kind: CameraPresetKind, target: string) => {
    const reason = presetBlockedReason(kind, { routes: animation.routes, pins: animation.animatedPins });
    if (reason) {
      showNotice(reason);
      return;
    }
    const { keyframes, followClips } = buildCameraPreset(kind, {
      duration: animation.duration,
      cam: readMapCamera(),
      routes: animation.routes,
      pins: animation.animatedPins,
      target,
    });
    setAnimation((prev) => ({ ...prev, keyframes, followClips }));
    setTimelineOpen(true);
    setCurrentTime(0);
    setIsPlaying(true);
    showNotice(`${CAMERA_PRESETS.find((p) => p.kind === kind)?.label ?? 'Camera'} preset applied`);
  };

  const handleAnimationMapClick = (lon: number, lat: number) => {
    if (animationPickMode === 'country') {
      const hit = hitTestWorldCountry(lon, lat, worldCountries);
      if (hit) {
        setAnimation((prev) => ({
          ...prev,
          countryHighlights: [
            ...prev.countryHighlights,
            {
              id: `hl-${Date.now()}`,
              label: hit.name,
              codes: [hit.a3],
              color: '#16C784',
              borderColor: '#FFFFFF',
              fillOpacity: 0.48,
              glow: true,
              showLabel: true,
              startTime: Number(currentTime.toFixed(1)),
              fadeDuration: 0.6,
              endTime: null,
            },
          ],
        }));
        setTimelineOpen(true);
        showNotice(`Highlighted ${hit.name}`);
      } else {
        showNotice('No country at clicked point');
      }
      return;
    }
    if (animationPickMode === 'route-point') {
      setRouteDraft((prev) => [
        ...prev,
        { name: `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`, lon, lat },
      ]);
      showNotice(`Route stop added (${lat.toFixed(2)}°, ${lon.toFixed(2)}°)`);
    } else if (animationPickMode === 'anim-pin') {
      setAnimation((prev) => ({
        ...prev,
        animatedPins: [
          ...prev.animatedPins,
          {
            id: `apin-${Date.now()}`,
            label: 'Location',
            subtitle: `${lat.toFixed(2)}° N, ${lon.toFixed(2)}° E`,
            lon,
            lat,
            style: 'callout',
            color: '#16C784',
            fontSize: 14,
            startTime: Number(currentTime.toFixed(1)),
            endTime: null,
          },
        ],
      }));
      setAnimationPickMode(null);
      setTimelineOpen(true);
      showNotice('Animated pin dropped');
    }
  };

  const handleLoadAnimationDemo = (
    demoId: 'dhaka-flyover' | 'world-flight' | 'eu-spotlight' | 'clear'
  ) => {
    setIsPlaying(false);
    setCurrentTime(0);
    if (demoId === 'clear') {
      setAnimation({ ...DEFAULT_ANIMATION_STATE });
      showNotice('Animation cleared');
      return;
    }

    setTimelineOpen(true);
    if (demoId === 'dhaka-flyover') {
      const next: AnimationProjectState = {
        ...DEFAULT_ANIMATION_STATE,
        duration: 10,
        fps: 30,
        keyframes: [
          { id: 'kf-d1', time: 0, centerLon: 90.3686, centerLat: 23.8069, zoom: 12.6, pitch: 25, bearing: 0, easing: 'easeInOutCubic' },
          { id: 'kf-d2', time: 5, centerLon: 90.3985, centerLat: 23.758, zoom: 13.8, pitch: 52, bearing: -24, easing: 'easeInOutCubic' },
          { id: 'kf-d3', time: 10, centerLon: 90.4175, centerLat: 23.733, zoom: 14.5, pitch: 56, bearing: 12, easing: 'easeInOutCubic' },
        ],
        routes: [
          {
            id: 'rt-dhaka',
            name: 'Mirpur → Hatirjheel → Motijheel',
            waypoints: [
              { name: 'Mirpur 10', lon: 90.3686, lat: 23.8069 },
              { name: 'Farmgate', lon: 90.3892, lat: 23.7561 },
              { name: 'Hatirjheel', lon: 90.4085, lat: 23.7525 },
              { name: 'Motijheel', lon: 90.4175, lat: 23.733 },
            ],
            color: '#16C784',
            width: 4,
            dashStyle: 'solid',
            icon: 'arrow',
            glow: true,
            startTime: 0.6,
            endTime: 9.0,
            easing: 'easeInOutCubic',
          },
        ],
        animatedPins: [
          { id: 'p-m', label: 'Mirpur 10', subtitle: 'START', lon: 90.3686, lat: 23.8069, style: 'callout', color: '#16C784', fontSize: 14, startTime: 0.2, endTime: null },
          { id: 'p-h', label: 'Hatirjheel', subtitle: 'DHAKA', lon: 90.4085, lat: 23.7525, style: 'pulse', color: '#2F80FF', fontSize: 14, startTime: 4.5, endTime: null },
          { id: 'p-mo', label: 'Motijheel', subtitle: 'FINISH', lon: 90.4175, lat: 23.733, style: 'callout', color: '#FF7A1A', fontSize: 14, startTime: 8.2, endTime: null },
        ],
        countryHighlights: [],
        texture: { textureId: 'grain-fine', blendMode: 'overlay', opacity: 0.16 },
      };
      setAnimation(next);
      setLocationSlug('dhaka-flyover');
      mapInstanceRef.current?.jumpTo({ center: [90.3686, 23.8069], zoom: 12.6, pitch: 25, bearing: 0 });
      showNotice('Loaded Dhaka Local Streets Flyover');
      return;
    }

    if (demoId === 'eu-spotlight') {
      const euCodes = geoGroups['EU']?.members || ['FRA', 'DEU', 'ITA', 'ESP', 'POL', 'NLD', 'BEL', 'SWE'];
      const next: AnimationProjectState = {
        ...DEFAULT_ANIMATION_STATE,
        duration: 8,
        fps: 30,
        keyframes: [
          { id: 'kf-eu1', time: 0, centerLon: 10, centerLat: 46, zoom: 2.8, pitch: 0, bearing: 0, easing: 'easeInOutCubic' },
          { id: 'kf-eu2', time: 8, centerLon: 13, centerLat: 50, zoom: 3.9, pitch: 38, bearing: -12, easing: 'easeInOutCubic' },
        ],
        countryHighlights: [
          { id: 'hl-eu', label: 'European Union', codes: euCodes, color: '#16C784', borderColor: '#FFFFFF', fillOpacity: 0.45, glow: true, showLabel: false, startTime: 0.6, fadeDuration: 0.9, endTime: null },
        ],
        animatedPins: [
          { id: 'p-bru', label: 'Brussels', subtitle: 'EU HEADQUARTERS', lon: 4.3517, lat: 50.8503, style: 'callout', color: '#FF7A1A', fontSize: 14, startTime: 2.2, endTime: null },
        ],
        texture: { textureId: 'paper-rough', blendMode: 'overlay', opacity: 0.2 },
      };
      setAnimation(next);
      setLocationSlug('eu-spotlight');
      mapInstanceRef.current?.jumpTo({ center: [10, 46], zoom: 2.8, pitch: 0, bearing: 0 });
      showNotice('Loaded EU 2.5D Spotlight');
      return;
    }

    const next: AnimationProjectState = {
      ...DEFAULT_ANIMATION_STATE,
      duration: 10,
      fps: 30,
      keyframes: [
        { id: 'kf-w1', time: 0, centerLon: 90.4066, centerLat: 23.725, zoom: 3.4, pitch: 0, bearing: 0, easing: 'easeInOutCubic' },
        { id: 'kf-w2', time: 5, centerLon: 55.2708, centerLat: 25.2048, zoom: 3.8, pitch: 18, bearing: 0, easing: 'easeInOutCubic' },
        { id: 'kf-w3', time: 10, centerLon: -0.1187, centerLat: 51.5019, zoom: 4.4, pitch: 25, bearing: 0, easing: 'easeInOutCubic' },
      ],
      routes: [
        {
          id: 'rt-world',
          name: 'Dhaka → Dubai → London',
          waypoints: [
            { name: 'Dhaka', lon: 90.4066, lat: 23.725 },
            { name: 'Dubai', lon: 55.2708, lat: 25.2048 },
            { name: 'London', lon: -0.1187, lat: 51.5019 },
          ],
          color: '#FF7A1A',
          width: 4,
          dashStyle: 'solid',
          icon: 'plane',
          glow: true,
          startTime: 0.8,
          endTime: 9.0,
          easing: 'easeInOutCubic',
        },
      ],
      animatedPins: [
        { id: 'p-dac', label: 'Dhaka', subtitle: 'DEPARTURE', lon: 90.4066, lat: 23.725, style: 'callout', color: '#16C784', fontSize: 15, startTime: 0.2, endTime: null },
        { id: 'p-dxb', label: 'Dubai', subtitle: 'TRANSIT', lon: 55.2708, lat: 25.2048, style: 'pulse', color: '#2F80FF', fontSize: 14, startTime: 4.5, endTime: null },
        { id: 'p-lhr', label: 'London', subtitle: 'ARRIVAL', lon: -0.1187, lat: 51.5019, style: 'callout', color: '#FF7A1A', fontSize: 15, startTime: 8.2, endTime: null },
      ],
      countryHighlights: [
        { id: 'hl-bgd', label: 'Bangladesh', codes: ['BGD'], color: '#16C784', borderColor: '#FFFFFF', fillOpacity: 0.48, glow: true, showLabel: true, startTime: 0.2, fadeDuration: 0.6, endTime: null },
        { id: 'hl-gbr', label: 'United Kingdom', codes: ['GBR'], color: '#FF7A1A', borderColor: '#FFFFFF', fillOpacity: 0.48, glow: true, showLabel: true, startTime: 6.5, fadeDuration: 0.7, endTime: null },
      ],
      texture: { textureId: 'grain-fine', blendMode: 'overlay', opacity: 0.16 },
    };
    setAnimation(next);
    setLocationSlug('world-flight');
    mapInstanceRef.current?.jumpTo({ center: [90.4066, 23.725], zoom: 3.4, pitch: 0, bearing: 0 });
    showNotice('Loaded World Flight Animation');
  };

  const handleExportProjectJson = () => {
    const blob = new Blob([JSON.stringify(latestStateRef.current, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${locationSlug || 'map-studio'}.mapstudio.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    showNotice('Project JSON saved');
  };

  const handleImportProjectJson = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as Partial<PersistedStudioState>;
      if (parsed.ratio) setRatio(parsed.ratio);
      if (parsed.mode) setMode(parsed.mode);
      if (parsed.colors) setColors(parsed.colors);
      if (parsed.layerStyles) setLayerStyles(parsed.layerStyles);
      if (parsed.design) setDesign(parsed.design);
      if (parsed.details) setDetails(parsed.details);
      if (Array.isArray(parsed.annotations)) pushHistory(parsed.annotations);
      if (parsed.animation) {
        setAnimation({ ...DEFAULT_ANIMATION_STATE, ...parsed.animation });
        setTimelineOpen(true);
      }
      if (parsed.dataLayer) {
        setDataLayer({ ...DEFAULT_DATA_LAYER, ...parsed.dataLayer, rows: Array.isArray(parsed.dataLayer.rows) ? parsed.dataLayer.rows : [] });
      }
      if (parsed.viewport) {
        flyTo(parsed.viewport.centerLon, parsed.viewport.centerLat, parsed.viewport.zoom);
      }
      showNotice('Project loaded');
    } catch {
      showNotice('Invalid project file');
    }
  };

  const getExportCtx = () => {
    const map = mapInstanceRef.current;
    if (!map) return null;
    return {
      map,
      ratio,
      viewport,
      colors,
      layerStyles,
      design,
      details,
      annotations,
      dataLayer,
      worldCountries,
      dataRegions,
    };
  };

  const exportCtxRef = useRef<() => ReturnType<typeof getExportCtx>>(() => null);
  useEffect(() => {
    exportCtxRef.current = getExportCtx;
  });

  const regionSet = dataLayer.regionSet ?? 'world';
  const dataRegions = regionSet === 'world' ? worldCountries : regionData;

  // Load the Bangladesh boundaries the first time a saved or chosen set needs them.
  useEffect(() => {
    if (regionSet === 'world') return;
    let cancelled = false;
    loadRegionSet(regionSet)
      .then((r) => {
        if (!cancelled) setRegionData(r);
      })
      .catch(() => {
        if (!cancelled) showNotice('Could not load the boundary data');
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regionSet]);

  const handleRegionSetChange = (id: RegionSetId) => {
    setRegionData([]);
    setDataLayer((prev) => ({ ...prev, regionSet: id, rows: [], sourceName: '', mode: 'choropleth' }));
    const map = mapInstanceRef.current;
    if (!map) return;
    if (id === 'world') map.flyTo({ center: [20, 20], zoom: 1.5, duration: 1200 });
    else {
      const [w, s, e, n] = BANGLADESH_BOUNDS;
      map.fitBounds([[w, s], [e, n]], { padding: 60, duration: 1200, maxZoom: 8 });
    }
  };

  const handleAiGenerate = async (prompt: string) => {
    const cfg = await requestMapConfig(prompt);
    if (cfg.groups.length === 0) {
      throw new Error('The AI could not find countries in that request. Try naming countries or a region.');
    }
    const { config, matched, unmatched } = groupsToDataLayer(cfg.groups, dataLayer, worldCountries);
    setRegionData([]);
    if (matched.length === 0) throw new Error('None of the countries could be matched on the map.');
    setDataLayer(config);
    if (cfg.title || cfg.subtitle) {
      setDetails((prev) => ({
        ...prev,
        title: cfg.title || prev.title,
        subtitle: cfg.subtitle || prev.subtitle,
        showTitleCard: true,
      }));
    }
    const map = mapInstanceRef.current;
    if (map) {
      const box = cfg.view === 'world' ? null : boundsOfCountries(matched);
      if (box) map.fitBounds([[box[0], box[1]], [box[2], box[3]]], { padding: 70, maxZoom: 6, duration: 1200 });
      else map.flyTo({ center: [20, 20], zoom: 1.5, duration: 1200 });
    }
    return {
      message: `${matched.length} countries in ${cfg.groups.length} group${cfg.groups.length === 1 ? '' : 's'}.`,
      warning: unmatched.length ? `Not found: ${unmatched.slice(0, 5).join(', ')}${unmatched.length > 5 ? '…' : ''}.` : undefined,
    };
  };

  const handleGenerateMetadata = () => {
    const tpl = MAP_TEMPLATES.find((t) => t.id === activeTemplateId);
    const groupLabels = Array.from(new Set(dataLayer.rows.map((r) => r.group).filter(Boolean)));
    return requestMetadata({
      place: locationSlug,
      posterTitle: details.title,
      posterSubtitle: details.subtitle,
      style: tpl?.name ?? 'custom',
      mode: mode === '3d' ? '3D' : '2D',
      aspectRatio: ratio,
      dataLayer: dataLayer.rows.length
        ? { type: dataLayer.mode, title: dataLayer.title, groups: groupLabels, regionCount: dataLayer.rows.length }
        : null,
    });
  };

  /** What is on the poster, not the file format or size: the same design is charged once a day. */
  const mapItem = (kind: string, artboard: string = ratio) =>
    itemId(kind, artboard, locationSlug, viewport, colors, layerStyles, design, details, annotations, dataLayer);

  const handleAdvancedExport = async () => {
    setExportError(null);
    const ratios = exportOptions.ratios.length > 0 ? exportOptions.ratios : [ratio];
    if (!(await payForDownload(ratios.map((r) => mapItem('image', r))))) return;
    setExportBusy('Starting…');
    try {
      const name = await runAdvancedExport(exportOptions, {
        getCtx: () => exportCtxRef.current(),
        setRatio,
        currentRatio: ratio,
        slug: locationSlug,
        onProgress: setExportBusy,
      });
      setExportDialogOpen(false);
      showNotice(`Saved ${name}`);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExportBusy(null);
    }
  };

  const handleExportVideo = async () => {
    const map = mapInstanceRef.current;
    if (!map || isExportingVideo) return;
    if (!(await payForDownload([itemId(mapItem('video'), animation)]))) return;
    setIsPlaying(false);
    setIsExportingVideo(true);
    setVideoProgressLabel('Preparing video...');
    const abortCtrl = new AbortController();
    videoAbortRef.current = abortCtrl;

    try {
      const videoCtx = {
          map,
          ratio,
          viewport,
          colors,
          layerStyles,
          design,
          details,
          annotations,
          animation,
          worldCountries,
          dataRegions,
          dataLayer,
          textureImage,
      };
      const format = animation.videoFormat ?? 'video';
      const onProgress = (pct: number, label: string) => setVideoProgressLabel(`${label} (${pct}%)`);
      const ok =
        format === 'gif'
          ? await exportMapAnimationGif(videoCtx, locationSlug, onProgress, abortCtrl.signal)
          : await exportMapAnimationVideo(videoCtx, locationSlug, onProgress, abortCtrl.signal, {
              transparent: format === 'webm-alpha',
            });
      if (ok) showNotice('Animation video exported');
      else showNotice('Video export cancelled');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Video export failed');
    } finally {
      setIsExportingVideo(false);
      setVideoProgressLabel(null);
      videoAbortRef.current = null;
    }
  };

  const handleFlyToWorld = () => {
    setLocationSlug('world');
    flyTo(20, 20, 1.5);
  };

  const handleResetView = () => {
    setLocationSlug('dhaka');
    flyTo(90.3915, 23.7635, 14.0);
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0E1510] text-[#DCE5DC] overflow-hidden">
      <TopBar
        ratio={ratio}
        exportNotice={exportNotice}
        inspectorOpen={inspectorOpen}
        timelineOpen={timelineOpen}
        isExportingVideo={isExportingVideo}
        videoProgressLabel={videoProgressLabel}
        onToggleInspector={() => setInspectorOpen((o) => !o)}
        onToggleTimeline={() => setTimelineOpen((o) => !o)}
        disabled={false}
        onOpenExport={() => {
          setExportOptions((o) => ({ ...o, ratios: o.ratios.includes(ratio) ? o.ratios : [ratio] }));
          setExportError(null);
          setExportDialogOpen(true);
        }}
        onExportPng={async () => {
          const ctx = getExportCtx();
          if (ctx && (await payForDownload([mapItem('image')]))) {
            exportRasterFile(ctx, 'png', locationSlug);
            showNotice('PNG exported');
          }
        }}
        onExportJpg={async () => {
          const ctx = getExportCtx();
          if (ctx && (await payForDownload([mapItem('image')]))) {
            exportRasterFile(ctx, 'jpg', locationSlug);
            showNotice('JPG exported');
          }
        }}
        onExportSvg={async () => {
          const ctx = getExportCtx();
          if (ctx && (await payForDownload([mapItem('image')]))) {
            const bytes = exportSvgFile(ctx, locationSlug);
            const kb = bytes / 1024;
            const formatted =
              kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${Math.round(kb)} KB`;
            showNotice(`SVG saved · ${formatted}`);
          }
        }}
        onExportCsv={async () => {
          const ctx = getExportCtx();
          if (ctx && (await payForDownload([mapItem('data')]))) {
            exportVisibleCsv(ctx, locationSlug);
            showNotice('CSV exported');
          }
        }}
        onExportVideo={handleExportVideo}
        onCancelVideoExport={() => videoAbortRef.current?.abort()}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <MapViewportCanvas
            ratio={ratio}
            mode={mode}
            onToggleMode={() => setMode((m) => (m === '2d' ? '3d' : '2d'))}
            viewport={viewport}
            onViewportSync={handleViewportSync}
            onFlyToWorld={handleFlyToWorld}
            onResetView={handleResetView}
            colors={colors}
            layerStyles={layerStyles}
            design={design}
            details={details}
            tool={tool}
            onChangeTool={setTool}
            toolStyle={toolStyle}
            onChangeToolStyle={(patch) => setToolStyle((prev) => ({ ...prev, ...patch }))}
            annotations={annotations}
            selectedId={selectedId}
            onSelectAnnotation={setSelectedId}
            onAddAnnotation={handleAddAnnotation}
            onUpdateAnnotation={handleUpdateAnnotation}
            onDeleteAnnotation={handleDeleteAnnotation}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onMapReady={(m) => {
              mapInstanceRef.current = m;
            }}
            flyToTarget={flyToTarget}
            onOpenDesignTab={() => {
              setActiveTab('design');
              setInspectorOpen(true);
            }}
            animation={animation}
            currentTime={currentTime}
            worldCountries={worldCountries}
            dataRegions={dataRegions}
            dataLayer={dataLayer}
            textureImage={textureImage}
            animationPickMode={animationPickMode}
            onAnimationMapClick={handleAnimationMapClick}
          />

          <TimelineDock
            open={timelineOpen}
            onToggleOpen={() => setTimelineOpen((o) => !o)}
            animation={animation}
            currentTime={currentTime}
            isPlaying={isPlaying}
            loop={loop}
            onTogglePlay={() => {
              if (!isPlaying && currentTime >= animation.duration) setCurrentTime(0);
              setIsPlaying((p) => !p);
            }}
            onRewind={() => handleJumpToTime(0)}
            onScrub={(t) => handleJumpToTime(t)}
            onToggleLoop={setLoop}
            onChangeDuration={(duration) => setAnimation((prev) => ({ ...prev, duration }))}
            onChangeFps={(fps) => setAnimation((prev) => ({ ...prev, fps }))}
            onJumpToTime={handleJumpToTime}
            onChangeAnimation={setAnimation}
            onAddKeyframe={handleAddKeyframeAtPlayhead}
            onUndo={handleAnimationUndo}
            onRedo={handleAnimationRedo}
            canUndo={animHistoryRef.current.past.length > 0}
            canRedo={animHistoryRef.current.future.length > 0}
            onBeginBatch={beginAnimBatch}
            onEndBatch={endAnimBatch}
            onResyncCamera={handleResyncCamera}
            autoKey={autoKey}
            onToggleAutoKey={setAutoKey}
          />
        </div>

        <LeftSidebar
          collapsed={!inspectorOpen}
          searchIndex={searchIndex}
          onSelectLocation={handleSelectLocation}
          ratio={ratio}
          onChangeRatio={setRatio}
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          activeThemeId={activeThemeId}
          onApplyTheme={handleApplyTheme}
          activeTemplateId={activeTemplateId}
          onApplyTemplate={handleApplyTemplate}
          onResetDefaults={handleResetDefaults}
          colors={colors}
          onChangeColor={handleChangeColor}
          layerStyles={layerStyles}
          onChangeLayerStyle={handleChangeLayerStyle}
          design={design}
          onChangeDesign={(patch) => setDesign((prev) => ({ ...prev, ...patch }))}
          details={details}
          onChangeDetails={(patch) => setDetails((prev) => ({ ...prev, ...patch }))}
          annotations={annotations}
          selectedId={selectedId}
          onSelectAnnotation={setSelectedId}
          onUpdateAnnotation={handleUpdateAnnotation}
          onDeleteAnnotation={handleDeleteAnnotation}
          onClearAnnotations={handleClearAnnotations}
          toolStyle={toolStyle}
          onChangeToolStyle={(patch) => setToolStyle((prev) => ({ ...prev, ...patch }))}
          animation={animation}
          onChangeAnimation={setAnimation}
          mode={mode}
          onChangeMode={setMode}
          currentTime={currentTime}
          onJumpToTime={handleJumpToTime}
          onAddKeyframeAtPlayhead={handleAddKeyframeAtPlayhead}
          onUpdateKeyframeAtId={handleUpdateKeyframeAtId}
          onCaptureFollowView={handleCaptureFollowView}
          onTiltTransition={handleTiltTransition}
          autoKey={autoKey}
          onToggleAutoKey={setAutoKey}
          onApplyCameraPreset={handleCameraPreset}
          animationPickMode={animationPickMode}
          onChangeAnimationPickMode={setAnimationPickMode}
          routeDraft={routeDraft}
          onAddRouteDraftPoint={(pt) => setRouteDraft((prev) => [...prev, pt])}
          onRemoveRouteDraftPoint={(idx) =>
            setRouteDraft((prev) => prev.filter((_, i) => i !== idx))
          }
          onClearRouteDraft={() => setRouteDraft([])}
          worldCountries={worldCountries}
          dataRegions={dataRegions}
          onRegionSetChange={handleRegionSetChange}
          dataLayer={dataLayer}
          onChangeDataLayer={(patch) => setDataLayer((prev) => ({ ...prev, ...patch }))}
          onReplaceDataLayer={setDataLayer}
          onAiGenerate={handleAiGenerate}
          onClearDataLayer={() => setDataLayer((prev) => ({ ...DEFAULT_DATA_LAYER, paletteId: prev.paletteId, reverse: prev.reverse }))}
          geoGroups={geoGroups}
          surfaceTextures={surfaceTextures}
          onLoadAnimationDemo={handleLoadAnimationDemo}
          onExportProjectJson={handleExportProjectJson}
          onImportProjectJson={handleImportProjectJson}
        />
      </div>
      <ExportDialog
        open={exportDialogOpen}
        busyLabel={exportBusy}
        error={exportError}
        options={exportOptions}
        onChange={setExportOptions}
        onClose={() => setExportDialogOpen(false)}
        onExport={() => void handleAdvancedExport()}
        onGenerateMetadata={handleGenerateMetadata}
      />
    </div>
  );
}
