import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Film,
  Flag,
  MapPin,
  Plus,
  RefreshCw,
  Route,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AnimatedPin,
  AnimatedPinStyle,
  AnimatedRoute,
  AnimationEasing,
  AnimationPickMode,
  AnimationProjectState,
  BaseMapStyle,
  CameraFollowClip,
  CameraKeyframe,
  CountryHighlight,
  GeoGroupEntry,
  LineStyle,
  MapAnnotation,
  MapMode,
  SearchEntry,
  SurfaceTextureMeta,
  TravellerIconType,
  VideoFormat,
  VideoQuality,
  WorldCountryFeature,
} from '../types/map';
import { CAMERA_PRESETS, presetBlockedReason, type CameraPresetKind } from '../utils/cameraPresets';
import { fetchRoadPath, type RoadProfile } from '../utils/roadRouting';
import { searchLocalIndex, searchLocationsOnline } from '../utils/searchService';

type AnimateSubTab = 'quick' | 'camera' | 'route' | 'pins' | 'fx';

interface AnimatePanelProps {
  mode: MapMode;
  onChangeMode: (mode: MapMode) => void;
  animation: AnimationProjectState;
  onChangeAnimation: (updater: (prev: AnimationProjectState) => AnimationProjectState) => void;
  currentTime: number;
  onJumpToTime: (time: number) => void;
  onAddKeyframeAtPlayhead: () => void;
  onUpdateKeyframeAtId: (id: string) => void;
  onCaptureFollowView: (id: string) => void;
  onTiltTransition: (dir: 'flat-to-tilt' | 'tilt-to-flat') => void;
  autoKey: boolean;
  onToggleAutoKey: (on: boolean) => void;
  onApplyCameraPreset: (kind: CameraPresetKind, target: string) => void;
  pickMode: AnimationPickMode;
  onChangePickMode: (mode: AnimationPickMode) => void;
  routeDraft: { name: string; lon: number; lat: number }[];
  onAddRouteDraftPoint: (pt: { name: string; lon: number; lat: number }) => void;
  onRemoveRouteDraftPoint: (idx: number) => void;
  onClearRouteDraft: () => void;
  annotations: MapAnnotation[];
  searchIndex: SearchEntry[];
  worldCountries: WorldCountryFeature[];
  geoGroups: Record<string, GeoGroupEntry>;
  surfaceTextures: SurfaceTextureMeta[];
  activeTemplateId: string | null;
  onApplyTemplate: (templateId: string) => void;
  onLoadDemo: (demoId: 'dhaka-flyover' | 'world-flight' | 'eu-spotlight' | 'clear') => void;
  onExportProjectJson: () => void;
  onImportProjectJson: (file: File) => void;
}

export function AnimatePanel({
  mode,
  onChangeMode,
  animation,
  onChangeAnimation,
  currentTime,
  onJumpToTime,
  onAddKeyframeAtPlayhead,
  onUpdateKeyframeAtId,
  onCaptureFollowView,
  onTiltTransition,
  autoKey,
  onToggleAutoKey,
  onApplyCameraPreset,
  pickMode,
  onChangePickMode,
  routeDraft,
  onAddRouteDraftPoint,
  onRemoveRouteDraftPoint,
  onClearRouteDraft,
  annotations,
  searchIndex,
  worldCountries,
  geoGroups,
  surfaceTextures,
  activeTemplateId,
  onApplyTemplate,
  onLoadDemo,
  onExportProjectJson,
  onImportProjectJson,
}: AnimatePanelProps) {
  const [subTab, setSubTab] = useState<AnimateSubTab>('quick');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [routeSearch, setRouteSearch] = useState('');
  const [routeRemoteHits, setRouteRemoteHits] = useState<SearchEntry[]>([]);
  const [routeIcon, setRouteIcon] = useState<TravellerIconType>('plane');
  const [routeLine, setRouteLine] = useState<LineStyle>('solid');
  const [routeColor, setRouteColor] = useState('#16C784');

  const [pinSearch, setPinSearch] = useState('');
  const [pinRemoteHits, setPinRemoteHits] = useState<SearchEntry[]>([]);
  const [pinStyle, setPinStyle] = useState<AnimatedPinStyle>('callout');
  const [pinColor, setPinColor] = useState('#FF7A1A');

  const [presetTarget, setPresetTarget] = useState('view');
  const presetOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [{ value: 'view', label: 'Current map view' }];
    for (const r of animation.routes) opts.push({ value: `route:${r.id}`, label: `Route · ${r.name}` });
    for (const p of animation.animatedPins) opts.push({ value: `pin:${p.id}`, label: `Pin · ${p.label || 'Untitled'}` });
    return opts;
  }, [animation.routes, animation.animatedPins]);
  const presetTargetValue = presetOptions.some((o) => o.value === presetTarget) ? presetTarget : 'view';

  const [followPick, setFollowPick] = useState('');
  const followOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [];
    for (const r of animation.routes) opts.push({ value: `route:${r.id}`, label: `Route · ${r.name}` });
    for (const p of animation.animatedPins) opts.push({ value: `pin:${p.id}`, label: `Pin · ${p.label || 'Untitled'}` });
    if (animation.animatedPins.length > 1) opts.push({ value: 'pin-tour:', label: 'Pin tour (all pins in order)' });
    return opts;
  }, [animation.routes, animation.animatedPins]);
  const followValue = followOptions.some((o) => o.value === followPick) ? followPick : followOptions[0]?.value ?? '';

  const addFollowClip = () => {
    if (!followValue) return;
    const sep = followValue.indexOf(':');
    const targetType = followValue.slice(0, sep) as CameraFollowClip['targetType'];
    const targetId = followValue.slice(sep + 1);
    const dur = animation.duration;
    let start = Math.min(Number(currentTime.toFixed(1)), Math.max(0, dur - 1));
    let end = start + 4;
    if (targetType === 'route') {
      const rt = animation.routes.find((r) => r.id === targetId);
      if (rt && rt.endTime > start + 0.5) end = rt.endTime;
    } else if (targetType === 'pin') {
      const pin = animation.animatedPins.find((p) => p.id === targetId);
      if (pin?.endTime != null && pin.endTime > start + 0.5) end = pin.endTime;
      else end = start + 3;
    } else {
      const last = Math.max(...animation.animatedPins.map((p) => p.startTime));
      if (last + 2 > start + 0.5) end = last + 2;
    }
    end = Math.min(dur, Number(end.toFixed(1)));
    if (end - start < 0.5) start = Math.max(0, Number((end - 2).toFixed(1)));
    const clip: CameraFollowClip = {
      id: `follow-${Date.now()}`,
      targetType,
      targetId,
      startTime: start,
      endTime: end,
      zoom: null,
      pitch: null,
      bearing: null,
      autoBearing: targetType !== 'pin',
      blend: 0.8,
    };
    onChangeAnimation((prev) => ({ ...prev, followClips: [...(prev.followClips ?? []), clip] }));
  };

  const updateFollowClip = (id: string, patch: Partial<CameraFollowClip>) => {
    onChangeAnimation((prev) => ({
      ...prev,
      followClips: (prev.followClips ?? []).map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const updateKeyframe = (id: string, patch: Partial<CameraKeyframe>) => {
    onChangeAnimation((prev) => ({
      ...prev,
      keyframes: prev.keyframes.map((k) => (k.id === id ? { ...k, ...patch } : k)),
    }));
  };

  const followClipLabel = (c: CameraFollowClip) => {
    if (c.targetType === 'route') {
      const rt = animation.routes.find((r) => r.id === c.targetId);
      return rt ? `Route · ${rt.name}` : 'Route (missing)';
    }
    if (c.targetType === 'pin') {
      const pin = animation.animatedPins.find((p) => p.id === c.targetId);
      return pin ? `Pin · ${pin.label || 'Untitled'}` : 'Pin (missing)';
    }
    return 'Pin tour';
  };

  const [countrySearch, setCountrySearch] = useState('');
  const [highlightColor, setHighlightColor] = useState('#16C784');

  useEffect(() => {
    const q = routeSearch.trim();
    if (q.length < 2) {
      setRouteRemoteHits([]);
      return;
    }
    const ctrl = new AbortController();
    const tid = window.setTimeout(async () => {
      const hits = await searchLocationsOnline(q, ctrl.signal);
      if (!ctrl.signal.aborted) setRouteRemoteHits(hits);
    }, 320);
    return () => {
      ctrl.abort();
      window.clearTimeout(tid);
    };
  }, [routeSearch]);

  useEffect(() => {
    const q = pinSearch.trim();
    if (q.length < 2) {
      setPinRemoteHits([]);
      return;
    }
    const ctrl = new AbortController();
    const tid = window.setTimeout(async () => {
      const hits = await searchLocationsOnline(q, ctrl.signal);
      if (!ctrl.signal.aborted) setPinRemoteHits(hits);
    }, 320);
    return () => {
      ctrl.abort();
      window.clearTimeout(tid);
    };
  }, [pinSearch]);

  const routeCityHits = useMemo(() => {
    const q = routeSearch.trim();
    if (!q) return [];
    const local = searchLocalIndex(searchIndex, q).slice(0, 4);
    return [...local, ...routeRemoteHits].slice(0, 8);
  }, [searchIndex, routeSearch, routeRemoteHits]);

  const pinCityHits = useMemo(() => {
    const q = pinSearch.trim();
    if (!q) return [];
    const local = searchLocalIndex(searchIndex, q).slice(0, 4);
    return [...local, ...pinRemoteHits].slice(0, 8);
  }, [searchIndex, pinSearch, pinRemoteHits]);

  const countryHits = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return [];
    return worldCountries
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.nameBn && c.nameBn.toLowerCase().includes(q)) ||
          c.a3.toLowerCase() === q
      )
      .slice(0, 8);
  }, [worldCountries, countrySearch]);

  const applyQuickLook = (nextMode: MapMode, baseMapStyle: BaseMapStyle) => {
    onChangeMode(nextMode);
    onChangeAnimation((prev) => ({
      ...prev,
      baseMapStyle,
    }));
  };

  // ---- Route from pins ----
  const pins = useMemo(
    () => annotations.filter((a): a is Extract<MapAnnotation, { kind: 'pin' }> => a.kind === 'pin'),
    [annotations]
  );
  const [pinOrder, setPinOrder] = useState<string[]>([]);
  const [pinOff, setPinOff] = useState<Record<string, boolean>>({});
  const [pinMode, setPinMode] = useState<'road' | 'flat' | 'arc'>('road');
  const [pinProfile, setPinProfile] = useState<RoadProfile>('car');
  const [pinStatus, setPinStatus] = useState('');
  const [pinBusy, setPinBusy] = useState(false);

  useEffect(() => {
    setPinOrder((prev) => {
      const ids = pins.map((p) => p.id);
      const kept = prev.filter((id) => ids.includes(id));
      return [...kept, ...ids.filter((id) => !kept.includes(id))];
    });
  }, [pins]);

  const orderedPins = pinOrder
    .map((id) => pins.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => !!p);
  const activePins = orderedPins.filter((p) => !pinOff[p.id]);

  const movePin = (id: string, dir: -1 | 1) => {
    setPinOrder((prev) => {
      const i = prev.indexOf(id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  };

  const createRouteFromPins = async () => {
    if (activePins.length < 2 || pinBusy) return;
    const waypoints = activePins.map((p, i) => ({
      name: p.label || `Pin ${i + 1}`,
      lon: p.lon,
      lat: p.lat,
    }));
    setPinBusy(true);
    let roadPath: [number, number][] | undefined;
    let note = '';
    if (pinMode === 'road') {
      const path = await fetchRoadPath(waypoints, pinProfile);
      if (path) roadPath = path;
      else note = 'No road found (offline or no road link), so a straight route was used.';
    }
    const start = Number(currentTime.toFixed(1));
    const end = Math.min(animation.duration, Number((start + Math.max(4, waypoints.length * 2)).toFixed(1)));
    const newRoute: AnimatedRoute = {
      id: `rt-${Date.now()}`,
      name: waypoints.map((w) => w.name).join(' → '),
      waypoints,
      color: routeColor,
      width: 3.5,
      dashStyle: routeLine,
      icon: pinMode === 'road' && pinProfile === 'car' && routeIcon === 'plane' ? 'arrow' : routeIcon,
      glow: true,
      startTime: start,
      endTime: Math.max(start + 0.5, end),
      easing: 'easeInOutCubic',
      arc: pinMode === 'arc' ? 0.6 : 0,
      roadPath,
    };
    onChangeAnimation((prev) => ({ ...prev, routes: [...prev.routes, newRoute] }));
    onJumpToTime(newRoute.endTime);
    setPinStatus(note);
    setPinBusy(false);
  };

  const createRoute = () => {
    if (routeDraft.length < 2) return;
    const start = Number(currentTime.toFixed(1));
    const end = Math.min(animation.duration, Number((start + 4).toFixed(1)));
    const newRoute: AnimatedRoute = {
      id: `rt-${Date.now()}`,
      name: routeDraft.map((w) => w.name).join(' → '),
      waypoints: [...routeDraft],
      color: routeColor,
      width: 3.5,
      dashStyle: routeLine,
      icon: routeIcon,
      glow: true,
      startTime: start,
      endTime: Math.max(start + 0.5, end),
      easing: 'easeInOutCubic',
    };
    onChangeAnimation((prev) => ({
      ...prev,
      routes: [...prev.routes, newRoute],
    }));
    onClearRouteDraft();
    onChangePickMode(null);
  };

  const addPin = (name: string, subtitle: string, lon: number, lat: number) => {
    const newPin: AnimatedPin = {
      id: `apin-${Date.now()}`,
      label: name,
      subtitle,
      lon,
      lat,
      style: pinStyle,
      color: pinColor,
      fontSize: 14,
      startTime: Number(currentTime.toFixed(1)),
      endTime: null,
    };
    onChangeAnimation((prev) => ({
      ...prev,
      animatedPins: [...prev.animatedPins, newPin],
    }));
    setPinSearch('');
  };

  const addCountryHighlight = (label: string, codes: string[], showLabel = true) => {
    const hl: CountryHighlight = {
      id: `hl-${Date.now()}`,
      label,
      codes,
      color: highlightColor,
      borderColor: '#FFFFFF',
      fillOpacity: 0.48,
      glow: true,
      showLabel,
      startTime: Number(currentTime.toFixed(1)),
      fadeDuration: 0.6,
      endTime: null,
    };
    onChangeAnimation((prev) => ({
      ...prev,
      countryHighlights: [...prev.countryHighlights, hl],
    }));
    setCountrySearch('');
  };

  const looks: {
    id: string;
    label: string;
    sub: string;
    dot: string;
    mode: MapMode;
    baseMap: BaseMapStyle;
  }[] = [
    { id: 'vec-2d', label: 'Vector Flat', sub: 'Editable streets', dot: '#16C784', mode: '2d', baseMap: 'vector' },
    { id: 'vec-globe', label: '3D Globe', sub: 'Sphere + 3D tilt', dot: '#2F80FF', mode: '3d', baseMap: 'vector' },
    { id: 'sat', label: 'Satellite', sub: 'World imagery', dot: '#14B8A6', mode: '2d', baseMap: 'satellite' },
    { id: 'sat-3d', label: '3D Satellite', sub: 'Globe imagery', dot: '#9D7BFF', mode: '3d', baseMap: 'satellite' },
    { id: 'osm', label: 'Local OSM', sub: 'All alleys & roads', dot: '#FF7A1A', mode: '2d', baseMap: 'osm' },
    { id: 'dark-t', label: 'Night Roads', sub: 'Dark carto tiles', dot: '#FFB800', mode: '2d', baseMap: 'dark-tiles' },
  ];

  return (
    <div className="space-y-3">
      {/* Clean 5-Pill Sub-Navigation */}
      <div className="grid grid-cols-5 gap-0.5 bg-[#0E1510] p-0.5 rounded-[8px] border border-[#3C4A41]">
        {(
          [
            { id: 'quick', label: 'Quick' },
            { id: 'camera', label: 'Cam' },
            { id: 'route', label: 'Route' },
            { id: 'pins', label: 'Pins' },
            { id: 'fx', label: 'FX' },
          ] as { id: AnimateSubTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`py-1.5 rounded-[6px] text-[10px] font-semibold transition-colors duration-[120ms] cursor-pointer ${
              subTab === t.id
                ? 'bg-[#16C784] text-[#003822]'
                : 'text-[#BBCABE] hover:text-[#DCE5DC] hover:bg-[#1A211C]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: QUICK */}
      {subTab === 'quick' && (
        <div className="space-y-3">
          <div className="p-2.5 rounded-[10px] bg-[#1A211C] border border-[#3C4A41] space-y-2">
            <div className="flex items-center gap-1.5 font-display text-[13px] font-semibold text-[#DCE5DC]">
              <Sparkles className="w-3.5 h-3.5 text-[#47E49E]" />
              <span>Studio Style Templates</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'tpl-cyber-neon', name: 'Cyber Neon', sub: 'Purple & Cyan', sw: ['#091019', '#6C35D9', '#22E6F2'] },
                { id: 'tpl-classic-light', name: 'Classic Light', sub: 'Warm Carto', sw: ['#A9C8DF', '#F2EFE4', '#D89232'] },
                { id: 'tpl-satellite-hybrid', name: 'Satellite Hybrid', sub: 'Sat + Roads', sw: ['#0D2448', '#2C4A2B', '#F5B83D'] },
                { id: 'tpl-vintage-ink', name: 'Vintage Ink', sub: 'Ink on Paper', sw: ['#EBE8DF', '#C7CEB5', '#1F2421'] },
                { id: 'tpl-white-blueprint', name: 'White Blueprint', sub: 'Navy & White', sw: ['#09234D', '#5A87C4', '#FFFFFF'] },
                { id: 'tpl-terracotta-paper', name: 'Terracotta', sub: 'Rust & Sand', sw: ['#B8C8CE', '#EDE4CF', '#8C2D19'] },
              ].map((tpl) => {
                const active = activeTemplateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onApplyTemplate(tpl.id)}
                    className={`p-2 rounded-[8px] border text-left transition-colors duration-[120ms] cursor-pointer ${
                      active
                        ? 'bg-[#1E5239] border-[#16C784]'
                        : 'bg-[#0E1510] border-[#3C4A41] hover:bg-[#242C27]'
                    }`}
                  >
                    <div className="flex items-center gap-1 mb-1">
                      {tpl.sw.map((hex, i) => (
                        <span
                          key={i}
                          className="w-3.5 h-2 rounded-[2px] border border-white/15"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    <div className="text-[11px] font-semibold text-[#DCE5DC] truncate">{tpl.name}</div>
                    <div className="text-[10px] text-[#859489] truncate">{tpl.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-2.5 rounded-[10px] bg-[#1A211C] border border-[#3C4A41] space-y-2">
            <div className="flex items-center gap-1.5 font-display text-[13px] font-semibold text-[#DCE5DC]">
              <Sparkles className="w-3.5 h-3.5 text-[#8CC4FF]" />
              <span>1-Click Projection &amp; Tiles</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {looks.map((lk) => {
                const active = mode === lk.mode && animation.baseMapStyle === lk.baseMap;
                return (
                  <button
                    key={lk.id}
                    type="button"
                    onClick={() => applyQuickLook(lk.mode, lk.baseMap)}
                    className={`p-2 rounded-[8px] border text-left transition-colors duration-[120ms] cursor-pointer ${
                      active
                        ? 'bg-[#1E5239] border-[#16C784]'
                        : 'bg-[#0E1510] border-[#3C4A41] hover:bg-[#242C27]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: lk.dot }}
                      />
                      <span className="text-[11px] font-semibold text-[#DCE5DC] truncate">
                        {lk.label}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#859489] mt-0.5 truncate">{lk.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-2.5 rounded-[10px] bg-[#1A211C] border border-[#3C4A41] space-y-2">
            <div className="flex items-center gap-1.5 font-display text-[13px] font-semibold text-[#DCE5DC]">
              <Film className="w-3.5 h-3.5 text-[#FFC24D]" />
              <span>Ready Animation Templates</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={() => onLoadDemo('dhaka-flyover')}
                className="px-2.5 py-1.5 rounded-[8px] bg-[#0E1510] hover:bg-[#242C27] border border-[#3C4A41] text-xs font-medium text-[#DCE5DC] text-left cursor-pointer"
              >
                Dhaka Local Streets Flyover
              </button>
              <button
                type="button"
                onClick={() => onLoadDemo('world-flight')}
                className="px-2.5 py-1.5 rounded-[8px] bg-[#0E1510] hover:bg-[#242C27] border border-[#3C4A41] text-xs font-medium text-[#DCE5DC] text-left cursor-pointer"
              >
                World Flight (3D Globe + Countries)
              </button>
              <button
                type="button"
                onClick={() => onLoadDemo('eu-spotlight')}
                className="px-2.5 py-1.5 rounded-[8px] bg-[#0E1510] hover:bg-[#242C27] border border-[#3C4A41] text-xs font-medium text-[#DCE5DC] text-left cursor-pointer"
              >
                European Union 2.5D Spotlight
              </button>
              <button
                type="button"
                onClick={() => onLoadDemo('clear')}
                className="py-1 rounded-[6px] text-[11px] text-[#859489] hover:text-[#FFB4AB] hover:bg-[#93000A]/25 cursor-pointer"
              >
                Clear animation items
              </button>
            </div>
          </div>

          <div className="p-2.5 rounded-[10px] bg-[#1A211C] border border-[#3C4A41] space-y-2">
            <div className="font-display text-[13px] font-semibold text-[#DCE5DC]">
              Project File
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={onExportProjectJson}
                className="py-1.5 px-2 rounded-[8px] bg-[#0E1510] hover:bg-[#242C27] border border-[#3C4A41] text-xs font-medium text-[#DCE5DC] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#47E49E]" />
                <span>Save JSON</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="py-1.5 px-2 rounded-[8px] bg-[#0E1510] hover:bg-[#242C27] border border-[#3C4A41] text-xs font-medium text-[#DCE5DC] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#8CC4FF]" />
                <span>Open JSON</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onImportProjectJson(f);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: CAMERA */}
      {subTab === 'camera' && (
        <div className="space-y-3">
          <div className="p-2.5 rounded-[10px] bg-[#1A211C] border border-[#3C4A41] space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-display text-[13px] font-semibold text-[#DCE5DC]">
                <Camera className="w-3.5 h-3.5 text-[#8CC4FF]" />
                <span>Camera Stops</span>
              </span>
              <span className="font-mono text-[11px] text-[#859489]">
                {animation.keyframes.length}
              </span>
            </div>

            <button
              type="button"
              onClick={onAddKeyframeAtPlayhead}
              className="w-full py-2 px-2.5 rounded-[8px] bg-[#16C784] text-[#003822] hover:bg-[#27E39A] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="font-mono">Save view @ {currentTime.toFixed(1)}s</span>
            </button>

            <label
              className="flex items-center gap-1.5 text-[11px] text-[#BBCABE] cursor-pointer"
              title="While on, moving the map by hand saves a keyframe at the playhead"
            >
              <input
                type="checkbox"
                checked={autoKey}
                onChange={(e) => onToggleAutoKey(e.target.checked)}
                className="accent-[#16C784] cursor-pointer"
              />
              <span>Auto-key: save a keyframe when I move the map</span>
            </label>

            <div className="pt-1 space-y-1">
              <div className="text-[11px] text-[#859489]">2D / 3D transition at playhead</div>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => onTiltTransition('flat-to-tilt')}
                  className="py-1.5 px-1 rounded-[6px] bg-[#0E1510] hover:bg-[#242C27] border border-[#3C4A41] text-[10px] font-medium text-[#DCE5DC] cursor-pointer"
                >
                  Flat → Tilt
                </button>
                <button
                  type="button"
                  onClick={() => onTiltTransition('tilt-to-flat')}
                  className="py-1.5 px-1 rounded-[6px] bg-[#0E1510] hover:bg-[#242C27] border border-[#3C4A41] text-[10px] font-medium text-[#DCE5DC] cursor-pointer"
                >
                  Tilt → Flat
                </button>
              </div>
            </div>

            <div className="pt-1 space-y-1.5">
              <div className="text-[11px] text-[#859489]">Camera presets (replace camera keyframes and follow clips)</div>
              <select
                value={presetTargetValue}
                onChange={(e) => setPresetTarget(e.target.value)}
                className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-1 text-[11px] text-[#DCE5DC]"
              >
                {presetOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    Target: {o.label}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-1">
                {CAMERA_PRESETS.map((preset) => {
                  const blocked = presetBlockedReason(preset.kind, {
                    routes: animation.routes,
                    pins: animation.animatedPins,
                  });
                  return (
                    <button
                      key={preset.kind}
                      type="button"
                      disabled={!!blocked}
                      title={blocked ?? preset.hint}
                      onClick={() => onApplyCameraPreset(preset.kind, presetTargetValue)}
                      className="py-1.5 px-1 rounded-[6px] bg-[#0E1510] hover:bg-[#242C27] border border-[#3C4A41] text-[10px] font-medium text-[#DCE5DC] cursor-pointer disabled:opacity-40 disabled:cursor-default disabled:hover:bg-[#0E1510]"
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-[10px] bg-[#1A211C] border border-[#3C4A41] space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-display text-[13px] font-semibold text-[#DCE5DC]">Camera Follow</span>
              <span className="font-mono text-[11px] text-[#859489]">{animation.followClips?.length ?? 0}</span>
            </div>
            {followOptions.length === 0 ? (
              <p className="text-[11px] text-[#859489]">Add a route or an animated pin to follow it with the camera.</p>
            ) : (
              <>
                <select
                  value={followValue}
                  onChange={(e) => setFollowPick(e.target.value)}
                  className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-1 text-[11px] text-[#DCE5DC]"
                >
                  {followOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={addFollowClip}
                  className="w-full py-1.5 px-2.5 rounded-[8px] bg-[#0E1510] hover:bg-[#242C27] border border-[#3C4A41] text-xs font-semibold text-[#DCE5DC] cursor-pointer"
                >
                  <span className="font-mono">Follow from {currentTime.toFixed(1)}s</span>
                </button>
              </>
            )}

            {[...(animation.followClips ?? [])]
              .sort((a, b) => a.startTime - b.startTime)
              .map((c) => {
                const field =
                  'w-full bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-0.5 text-[11px] font-mono text-[#DCE5DC] focus:outline-none focus:border-[#16C784]';
                const optNum = (v: string) => (v.trim() === '' || Number.isNaN(Number(v)) ? null : Number(v));
                return (
                  <div key={c.id} className="p-2 rounded-[8px] bg-[#0E1510] border border-[#3C4A41] space-y-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => onJumpToTime(c.startTime)}
                        className="text-[11px] text-[#8CC4FF] hover:underline truncate text-left cursor-pointer"
                      >
                        {followClipLabel(c)}
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onCaptureFollowView(c.id)}
                          title="Use the map's current zoom, tilt and rotation for this follow"
                          className="px-1.5 py-0.5 rounded-[4px] text-[10px] text-[#BBCABE] hover:text-[#47E49E] border border-[#3C4A41] cursor-pointer"
                        >
                          Use current view
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeAnimation((prev) => ({
                              ...prev,
                              followClips: (prev.followClips ?? []).filter((x) => x.id !== c.id),
                            }))
                          }
                          className="p-1 text-[#859489] hover:text-[#FFB4AB] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-[10px] text-[#859489]">
                      <label className="space-y-0.5">
                        <span>Start (s)</span>
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          max={animation.duration}
                          value={c.startTime}
                          onChange={(e) =>
                            updateFollowClip(c.id, {
                              startTime: Math.max(0, Math.min(c.endTime - 0.2, Number(e.target.value) || 0)),
                            })
                          }
                          className={field}
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span>End (s)</span>
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          max={animation.duration}
                          value={c.endTime}
                          onChange={(e) =>
                            updateFollowClip(c.id, {
                              endTime: Math.min(animation.duration, Math.max(c.startTime + 0.2, Number(e.target.value) || 0)),
                            })
                          }
                          className={field}
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span>Blend (s)</span>
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          max={5}
                          value={c.blend}
                          onChange={(e) => updateFollowClip(c.id, { blend: Math.max(0, Math.min(5, Number(e.target.value) || 0)) })}
                          className={field}
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span>Zoom</span>
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          max={20}
                          placeholder="keep"
                          value={c.zoom ?? ''}
                          onChange={(e) => updateFollowClip(c.id, { zoom: optNum(e.target.value) })}
                          className={field}
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span>Tilt</span>
                        <input
                          type="number"
                          step={1}
                          min={0}
                          max={85}
                          placeholder="keep"
                          value={c.pitch ?? ''}
                          onChange={(e) => updateFollowClip(c.id, { pitch: optNum(e.target.value) })}
                          className={field}
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span>Rotation</span>
                        <input
                          type="number"
                          step={1}
                          placeholder={c.autoBearing && c.targetType !== 'pin' ? 'auto' : 'keep'}
                          disabled={c.autoBearing && c.targetType !== 'pin'}
                          value={c.bearing ?? ''}
                          onChange={(e) => updateFollowClip(c.id, { bearing: optNum(e.target.value) })}
                          className={`${field} disabled:opacity-40`}
                        />
                      </label>
                    </div>
                    {c.targetType !== 'pin' && (
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-[#BBCABE] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={c.autoBearing}
                          onChange={(e) => updateFollowClip(c.id, { autoBearing: e.target.checked })}
                          className="accent-[#16C784] cursor-pointer"
                        />
                        <span>Rotate to face direction of travel</span>
                      </label>
                    )}
                  </div>
                );
              })}
          </div>

          <div className="space-y-1.5">
            {[...animation.keyframes]
              .sort((a, b) => a.time - b.time)
              .map((kf) => (
                <div
                  key={kf.id}
                  className="p-2 rounded-[8px] bg-[#1A211C] border border-[#3C4A41] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => onJumpToTime(kf.time)}
                      className="font-mono text-[11px] text-[#47E49E] hover:underline cursor-pointer"
                    >
                      {kf.time.toFixed(1)}s · z{kf.zoom.toFixed(1)} · p{Math.round(kf.pitch)}°
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onUpdateKeyframeAtId(kf.id)}
                        title="Overwrite with current map camera"
                        className="p-1 rounded-[4px] text-[#BBCABE] hover:text-[#47E49E] hover:bg-[#0E1510] cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeAnimation((prev) => ({
                            ...prev,
                            keyframes: prev.keyframes.filter((k) => k.id !== kf.id),
                          }))
                        }
                        className="p-1 text-[#859489] hover:text-[#FFB4AB] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      step={0.1}
                      min={0}
                      max={animation.duration}
                      value={kf.time}
                      onChange={(e) => {
                        const t = Math.max(
                          0,
                          Math.min(animation.duration, Number(e.target.value) || 0)
                        );
                        onChangeAnimation((prev) => ({
                          ...prev,
                          keyframes: prev.keyframes.map((k) =>
                            k.id === kf.id ? { ...k, time: t } : k
                          ),
                        }));
                      }}
                      className="bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-0.5 text-[11px] font-mono text-[#DCE5DC]"
                    />
                    <select
                      value={kf.easing}
                      onChange={(e) => {
                        const easing = e.target.value as AnimationEasing;
                        onChangeAnimation((prev) => ({
                          ...prev,
                          keyframes: prev.keyframes.map((k) =>
                            k.id === kf.id ? { ...k, easing } : k
                          ),
                        }));
                      }}
                      className="bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-0.5 text-[11px] text-[#DCE5DC]"
                    >
                      <option value="easeInOutCubic">Ease In-Out</option>
                      <option value="easeOutCubic">Ease Out</option>
                      <option value="easeOutExpo">Expo Out</option>
                      <option value="linear">Linear</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-[10px] text-[#859489]">
                    <label className="space-y-0.5">
                      <span>Zoom</span>
                      <input
                        type="number"
                        step={0.1}
                        min={0}
                        max={20}
                        value={Number(kf.zoom.toFixed(2))}
                        onChange={(e) => updateKeyframe(kf.id, { zoom: Math.max(0, Math.min(20, Number(e.target.value) || 0)) })}
                        className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-0.5 text-[11px] font-mono text-[#DCE5DC]"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span>Tilt</span>
                      <input
                        type="number"
                        step={1}
                        min={0}
                        max={85}
                        value={Math.round(kf.pitch)}
                        onChange={(e) => updateKeyframe(kf.id, { pitch: Math.max(0, Math.min(85, Number(e.target.value) || 0)) })}
                        className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-0.5 text-[11px] font-mono text-[#DCE5DC]"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span>Rotation</span>
                      <input
                        type="number"
                        step={1}
                        value={Math.round(kf.bearing)}
                        onChange={(e) => updateKeyframe(kf.id, { bearing: Number(e.target.value) || 0 })}
                        className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-0.5 text-[11px] font-mono text-[#DCE5DC]"
                      />
                    </label>
                  </div>
                  <label className="flex items-center justify-between gap-2 text-[10px] text-[#859489]">
                    <span>Tilt / rotate ease</span>
                    <select
                      value={kf.viewEasing ?? ''}
                      onChange={(e) =>
                        updateKeyframe(kf.id, { viewEasing: (e.target.value || undefined) as AnimationEasing | undefined })
                      }
                      className="bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-0.5 text-[11px] text-[#DCE5DC]"
                    >
                      <option value="">Same as move</option>
                      <option value="easeInOutCubic">Ease In-Out</option>
                      <option value="easeOutCubic">Ease Out</option>
                      <option value="easeOutExpo">Expo Out</option>
                      <option value="linear">Linear</option>
                    </select>
                  </label>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: ROUTE */}
      {subTab === 'route' && (
        <div className="space-y-3">
          <div className="p-2.5 rounded-[10px] bg-[#1A211C] border border-[#3C4A41] space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-display text-[13px] font-semibold text-[#DCE5DC]">Route from pins</span>
              <span className="font-mono text-[11px] text-[#859489]">{activePins.length}/{pins.length}</span>
            </div>
            {pins.length < 2 ? (
              <p className="text-[11px] text-[#859489]">Add two or more pins to start.</p>
            ) : (
              <>
                <div className="rounded-[8px] bg-[#0E1510] border border-[#3C4A41] divide-y divide-[#3C4A41]">
                  {orderedPins.map((p, i) => (
                    <div key={p.id} className="flex items-center gap-2 px-2 py-1.5 text-xs text-[#DCE5DC]">
                      <input
                        type="checkbox"
                        checked={!pinOff[p.id]}
                        onChange={(e) => setPinOff((prev) => ({ ...prev, [p.id]: !e.target.checked }))}
                        className="accent-[#16C784]"
                      />
                      <span className="font-mono text-[10px] text-[#859489] w-4">{i + 1}</span>
                      <span className="truncate flex-1">{p.label || 'Pin'}</span>
                      <button
                        type="button"
                        disabled={i === 0}
                        onClick={() => movePin(p.id, -1)}
                        className="px-1.5 text-[#BBCABE] hover:text-[#DCE5DC] disabled:opacity-30 cursor-pointer"
                        aria-label="Move up"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={i === orderedPins.length - 1}
                        onClick={() => movePin(p.id, 1)}
                        className="px-1.5 text-[#BBCABE] hover:text-[#DCE5DC] disabled:opacity-30 cursor-pointer"
                        aria-label="Move down"
                      >
                        ↓
                      </button>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={pinMode}
                    onChange={(e) => setPinMode(e.target.value as 'road' | 'flat' | 'arc')}
                    className="bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-1 text-[11px] text-[#DCE5DC]"
                  >
                    <option value="road">Follow roads</option>
                    <option value="flat">Straight line</option>
                    <option value="arc">Flight arc</option>
                  </select>
                  <select
                    value={pinProfile}
                    disabled={pinMode !== 'road'}
                    onChange={(e) => setPinProfile(e.target.value as RoadProfile)}
                    className="bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-1 text-[11px] text-[#DCE5DC] disabled:opacity-40"
                  >
                    <option value="car">Car</option>
                    <option value="bike">Bicycle</option>
                    <option value="foot">Walking</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={createRouteFromPins}
                  disabled={activePins.length < 2 || pinBusy}
                  className="w-full py-1.5 px-2 rounded-[8px] bg-[#16C784] text-[#003822] hover:bg-[#27E39A] disabled:opacity-40 text-[11px] font-semibold cursor-pointer"
                >
                  {pinBusy ? 'Finding roads...' : 'Create route from pins'}
                </button>
                {pinStatus && <p className="text-[10px] text-[#BBCABE]">{pinStatus}</p>}
              </>
            )}
          </div>

          <div className="p-2.5 rounded-[10px] bg-[#1A211C] border border-[#3C4A41] space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-display text-[13px] font-semibold text-[#DCE5DC]">
                <Route className="w-3.5 h-3.5 text-[#FFC24D]" />
                <span>Build Travel Route</span>
              </span>
              <span className="font-mono text-[11px] text-[#859489]">{animation.routes.length}</span>
            </div>

            <input
              type="text"
              value={routeSearch}
              onChange={(e) => setRouteSearch(e.target.value)}
              placeholder="Search any city or street stop..."
              className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2.5 py-1.5 text-xs text-[#DCE5DC] placeholder:text-[#859489] focus:outline-none focus:border-[#16C784]"
            />
            {routeCityHits.length > 0 && (
              <div className="rounded-[8px] bg-[#0E1510] border border-[#3C4A41] divide-y divide-[#3C4A41] max-h-36 overflow-y-auto">
                {routeCityHits.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onAddRouteDraftPoint({ name: c.name, lon: c.lon, lat: c.lat });
                      setRouteSearch('');
                    }}
                    className="w-full px-2.5 py-1.5 text-left text-xs text-[#DCE5DC] hover:bg-[#1E5239] flex justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate">{c.name}</span>
                    <span className="font-mono text-[10px] text-[#47E49E] shrink-0">+ Stop</span>
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-3 gap-1.5">
              <select
                value={routeIcon}
                onChange={(e) => setRouteIcon(e.target.value as TravellerIconType)}
                className="bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-1 text-[11px] text-[#DCE5DC]"
              >
                <option value="plane">Plane</option>
                <option value="arrow">Arrow</option>
                <option value="ship">Ship</option>
                <option value="dot">Dot</option>
                <option value="none">No Icon</option>
              </select>
              <select
                value={routeLine}
                onChange={(e) => setRouteLine(e.target.value as LineStyle)}
                className="bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-1 text-[11px] text-[#DCE5DC]"
              >
                <option value="solid">Solid</option>
                <option value="dashed">Dashed</option>
                <option value="dotted">Dotted</option>
              </select>
              <input
                type="color"
                value={routeColor}
                onChange={(e) => setRouteColor(e.target.value)}
                className="w-full h-7 rounded-[6px] bg-[#0E1510] border border-[#3C4A41] cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onChangePickMode(pickMode === 'route-point' ? null : 'route-point')}
                className={`py-1.5 px-2 rounded-[8px] text-[11px] font-medium border cursor-pointer ${
                  pickMode === 'route-point'
                    ? 'bg-[#1E5239] border-[#16C784] text-[#47E49E]'
                    : 'bg-[#0E1510] border-[#3C4A41] text-[#BBCABE] hover:text-[#DCE5DC]'
                }`}
              >
                {pickMode === 'route-point' ? 'Picking map...' : 'Pick on map'}
              </button>
              <button
                type="button"
                onClick={createRoute}
                disabled={routeDraft.length < 2}
                className="py-1.5 px-2 rounded-[8px] bg-[#16C784] text-[#003822] hover:bg-[#27E39A] disabled:opacity-40 text-[11px] font-semibold cursor-pointer"
              >
                Create ({routeDraft.length})
              </button>
            </div>

            {routeDraft.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {routeDraft.map((wp, idx) => (
                  <span
                    key={`${wp.name}-${idx}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#0E1510] border border-[#3C4A41] text-[10px] text-[#DCE5DC]"
                  >
                    {idx + 1}. {wp.name}
                    <button
                      type="button"
                      onClick={() => onRemoveRouteDraftPoint(idx)}
                      className="text-[#859489] hover:text-[#FFB4AB] cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {animation.routes.map((rt) => (
            <div
              key={rt.id}
              className="p-2.5 rounded-[10px] bg-[#1A211C] border border-[#3C4A41] space-y-2"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-medium text-[#DCE5DC] truncate">{rt.name}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="color"
                    value={rt.color}
                    onChange={(e) =>
                      onChangeAnimation((prev) => ({
                        ...prev,
                        routes: prev.routes.map((r) =>
                          r.id === rt.id ? { ...r, color: e.target.value } : r
                        ),
                      }))
                    }
                    className="w-5 h-5 rounded-[4px] bg-[#0E1510] border border-[#3C4A41] cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onChangeAnimation((prev) => ({
                        ...prev,
                        routes: prev.routes.filter((r) => r.id !== rt.id),
                      }))
                    }
                    className="p-0.5 text-[#859489] hover:text-[#FFB4AB] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <label className="text-[10px] text-[#859489] flex items-center justify-between bg-[#0E1510] px-2 py-1 rounded-[6px] border border-[#3C4A41]">
                  <span>Start (s)</span>
                  <input
                    type="number"
                    step={0.1}
                    min={0}
                    value={rt.startTime}
                    onChange={(e) => {
                      const startTime = Math.max(0, Number(e.target.value) || 0);
                      onChangeAnimation((prev) => ({
                        ...prev,
                        routes: prev.routes.map((r) => (r.id === rt.id ? { ...r, startTime } : r)),
                      }));
                    }}
                    className="w-11 bg-transparent text-right font-mono text-[#DCE5DC] focus:outline-none"
                  />
                </label>
                <label className="text-[10px] text-[#859489] flex items-center justify-between bg-[#0E1510] px-2 py-1 rounded-[6px] border border-[#3C4A41]">
                  <span>End (s)</span>
                  <input
                    type="number"
                    step={0.1}
                    min={0.2}
                    value={rt.endTime}
                    onChange={(e) => {
                      const endTime = Math.max(rt.startTime + 0.2, Number(e.target.value) || 1);
                      onChangeAnimation((prev) => ({
                        ...prev,
                        routes: prev.routes.map((r) => (r.id === rt.id ? { ...r, endTime } : r)),
                      }));
                    }}
                    className="w-11 bg-transparent text-right font-mono text-[#DCE5DC] focus:outline-none"
                  />
                </label>
                <select
                  value={rt.icon}
                  onChange={(e) =>
                    onChangeAnimation((prev) => ({
                      ...prev,
                      routes: prev.routes.map((r) =>
                        r.id === rt.id ? { ...r, icon: e.target.value as TravellerIconType } : r
                      ),
                    }))
                  }
                  className="bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-1 text-[11px] text-[#DCE5DC]"
                >
                  <option value="plane">Plane</option>
                  <option value="arrow">Arrow</option>
                  <option value="ship">Ship</option>
                  <option value="dot">Dot</option>
                  <option value="none">No Icon</option>
                </select>
                <select
                  value={rt.dashStyle}
                  onChange={(e) =>
                    onChangeAnimation((prev) => ({
                      ...prev,
                      routes: prev.routes.map((r) =>
                        r.id === rt.id ? { ...r, dashStyle: e.target.value as LineStyle } : r
                      ),
                    }))
                  }
                  className="bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-1 text-[11px] text-[#DCE5DC]"
                >
                  <option value="solid">Solid</option>
                  <option value="dashed">Dashed</option>
                  <option value="dotted">Dotted</option>
                </select>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-[#BBCABE]">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rt.glow}
                    onChange={(e) =>
                      onChangeAnimation((prev) => ({
                        ...prev,
                        routes: prev.routes.map((r) =>
                          r.id === rt.id ? { ...r, glow: e.target.checked } : r
                        ),
                      }))
                    }
                    className="accent-[#16C784]"
                  />
                  <span>Glow</span>
                </label>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-[#859489]">Width</span>
                  <input
                    type="range"
                    min={1.5}
                    max={10}
                    step={0.5}
                    value={rt.width}
                    onChange={(e) =>
                      onChangeAnimation((prev) => ({
                        ...prev,
                        routes: prev.routes.map((r) =>
                          r.id === rt.id ? { ...r, width: Number(e.target.value) } : r
                        ),
                      }))
                    }
                    className="w-20 accent-[#16C784]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] text-[#BBCABE]">
                <label className="flex items-center gap-1.5">
                  <span className="text-[10px] text-[#859489]">Arc</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.1}
                    value={rt.arc ?? 0}
                    onChange={(e) =>
                      onChangeAnimation((prev) => ({
                        ...prev,
                        routes: prev.routes.map((r) =>
                          r.id === rt.id ? { ...r, arc: Number(e.target.value) } : r
                        ),
                      }))
                    }
                    className="min-w-0 flex-1 accent-[#16C784]"
                  />
                </label>
                <select
                  value={rt.easing || 'easeInOutCubic'}
                  onChange={(e) =>
                    onChangeAnimation((prev) => ({
                      ...prev,
                      routes: prev.routes.map((r) =>
                        r.id === rt.id ? { ...r, easing: e.target.value as AnimationEasing } : r
                      ),
                    }))
                  }
                  className="bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-1 text-[11px] text-[#DCE5DC]"
                >
                  <option value="linear">Linear</option>
                  <option value="easeInOutCubic">Ease in-out</option>
                  <option value="easeOutCubic">Ease out</option>
                  <option value="easeOutExpo">Ease out (fast)</option>
                </select>
                <label className="col-span-2 flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!rt.followCamera}
                    onChange={(e) =>
                      onChangeAnimation((prev) => ({
                        ...prev,
                        routes: prev.routes.map((r) =>
                          r.id === rt.id ? { ...r, followCamera: e.target.checked } : r
                        ),
                      }))
                    }
                    className="accent-[#16C784]"
                  />
                  <span>Camera follows the traveller</span>
                </label>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SUB-TAB 4: PINS & COUNTRIES */}
      {subTab === 'pins' && (
        <div className="space-y-3">
          {/* Animated Pins */}
          <div className="p-2.5 rounded-[10px] bg-[#1A211C] border border-[#3C4A41] space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-display text-[13px] font-semibold text-[#DCE5DC]">
                <MapPin className="w-3.5 h-3.5 text-[#FFA3C4]" />
                <span>Animated Pins</span>
              </span>
              <span className="font-mono text-[11px] text-[#859489]">
                {animation.animatedPins.length}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <select
                value={pinStyle}
                onChange={(e) => setPinStyle(e.target.value as AnimatedPinStyle)}
                className="col-span-2 bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-2 py-1 text-[11px] text-[#DCE5DC]"
              >
                <option value="callout">Callout Card</option>
                <option value="pulse">Pulse Dot</option>
                <option value="teardrop">Teardrop Pin</option>
              </select>
              <input
                type="color"
                value={pinColor}
                onChange={(e) => setPinColor(e.target.value)}
                className="w-full h-7 rounded-[6px] bg-[#0E1510] border border-[#3C4A41] cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={() => onChangePickMode(pickMode === 'anim-pin' ? null : 'anim-pin')}
              className={`w-full py-1.5 px-2.5 rounded-[8px] text-xs font-medium border cursor-pointer ${
                pickMode === 'anim-pin'
                  ? 'bg-[#1E5239] border-[#16C784] text-[#47E49E]'
                  : 'bg-[#0E1510] border-[#3C4A41] text-[#DCE5DC] hover:bg-[#242C27]'
              }`}
            >
              {pickMode === 'anim-pin' ? 'Click map to place pin...' : 'Click map to drop pin'}
            </button>

            <input
              type="text"
              value={pinSearch}
              onChange={(e) => setPinSearch(e.target.value)}
              placeholder="Or search city/place..."
              className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2.5 py-1.5 text-xs text-[#DCE5DC] placeholder:text-[#859489] focus:outline-none focus:border-[#16C784]"
            />
            {pinCityHits.length > 0 && (
              <div className="rounded-[8px] bg-[#0E1510] border border-[#3C4A41] divide-y divide-[#3C4A41] max-h-32 overflow-y-auto">
                {pinCityHits.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => addPin(c.name, c.subtitle || 'LOCATION', c.lon, c.lat)}
                    className="w-full px-2.5 py-1.5 text-left text-xs text-[#DCE5DC] hover:bg-[#1E5239] flex justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate">{c.name}</span>
                    <span className="font-mono text-[10px] text-[#47E49E] shrink-0">+ Pin</span>
                  </button>
                ))}
              </div>
            )}

            {animation.animatedPins.map((pin) => (
              <div
                key={pin.id}
                className="p-2 rounded-[8px] bg-[#0E1510] border border-[#3C4A41] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <input
                    type="text"
                    value={pin.label}
                    onChange={(e) =>
                      onChangeAnimation((prev) => ({
                        ...prev,
                        animatedPins: prev.animatedPins.map((p) =>
                          p.id === pin.id ? { ...p, label: e.target.value } : p
                        ),
                      }))
                    }
                    className="flex-1 bg-[#161D18] border border-[#3C4A41] rounded-[6px] px-2 py-0.5 text-[11px] text-[#DCE5DC]"
                  />
                  <input
                    type="color"
                    value={pin.color}
                    onChange={(e) =>
                      onChangeAnimation((prev) => ({
                        ...prev,
                        animatedPins: prev.animatedPins.map((p) =>
                          p.id === pin.id ? { ...p, color: e.target.value } : p
                        ),
                      }))
                    }
                    className="w-5 h-5 rounded-[4px] bg-[#161D18] border border-[#3C4A41] cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onChangeAnimation((prev) => ({
                        ...prev,
                        animatedPins: prev.animatedPins.filter((p) => p.id !== pin.id),
                      }))
                    }
                    className="p-0.5 text-[#859489] hover:text-[#FFB4AB] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <input
                    type="text"
                    value={pin.subtitle}
                    placeholder="Subtitle"
                    onChange={(e) =>
                      onChangeAnimation((prev) => ({
                        ...prev,
                        animatedPins: prev.animatedPins.map((p) =>
                          p.id === pin.id ? { ...p, subtitle: e.target.value } : p
                        ),
                      }))
                    }
                    className="col-span-2 bg-[#161D18] border border-[#3C4A41] rounded-[6px] px-1.5 py-0.5 text-[10px] font-mono text-[#BBCABE]"
                  />
                  <input
                    type="number"
                    step={0.1}
                    min={0}
                    title="Appear time (s)"
                    value={pin.startTime}
                    onChange={(e) => {
                      const startTime = Math.max(0, Number(e.target.value) || 0);
                      onChangeAnimation((prev) => ({
                        ...prev,
                        animatedPins: prev.animatedPins.map((p) =>
                          p.id === pin.id ? { ...p, startTime } : p
                        ),
                      }));
                    }}
                    className="bg-[#161D18] border border-[#3C4A41] rounded-[6px] px-1.5 py-0.5 text-[10px] font-mono text-right text-[#DCE5DC]"
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Country & Bloc Highlights */}
          <div className="p-2.5 rounded-[10px] bg-[#1A211C] border border-[#3C4A41] space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-display text-[13px] font-semibold text-[#DCE5DC]">
                <Flag className="w-3.5 h-3.5 text-[#7FE3D6]" />
                <span>Country Highlights</span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onChangeAnimation((prev) => ({
                      ...prev,
                      labelLang: prev.labelLang === 'en' ? 'bn' : 'en',
                    }))
                  }
                  className="px-1.5 py-0.5 rounded-[4px] bg-[#0E1510] border border-[#3C4A41] text-[10px] font-mono text-[#47E49E] cursor-pointer"
                >
                  {animation.labelLang === 'bn' ? 'বাংলা' : 'EN'}
                </button>
                <input
                  type="color"
                  value={highlightColor}
                  onChange={(e) => setHighlightColor(e.target.value)}
                  className="w-6 h-6 rounded-[4px] bg-[#0E1510] border border-[#3C4A41] cursor-pointer"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onChangePickMode(pickMode === 'country' ? null : 'country')}
              className={`w-full py-1.5 px-2.5 rounded-[8px] text-xs font-medium border cursor-pointer ${
                pickMode === 'country'
                  ? 'bg-[#1E5239] border-[#16C784] text-[#47E49E]'
                  : 'bg-[#0E1510] border-[#3C4A41] text-[#DCE5DC] hover:bg-[#242C27]'
              }`}
            >
              {pickMode === 'country' ? 'Click any country on map...' : 'Click country on map'}
            </button>

            <input
              type="text"
              value={countrySearch}
              onChange={(e) => setCountrySearch(e.target.value)}
              placeholder="Search country (EN / বাংলা)..."
              className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2.5 py-1.5 text-xs text-[#DCE5DC] placeholder:text-[#859489] focus:outline-none focus:border-[#16C784]"
            />
            {countryHits.length > 0 && (
              <div className="rounded-[8px] bg-[#0E1510] border border-[#3C4A41] divide-y divide-[#3C4A41] max-h-32 overflow-y-auto">
                {countryHits.map((c) => (
                  <button
                    key={c.a3}
                    type="button"
                    onClick={() => addCountryHighlight(c.name, [c.a3], true)}
                    className="w-full px-2.5 py-1.5 text-left text-xs text-[#DCE5DC] hover:bg-[#1E5239] flex justify-between cursor-pointer"
                  >
                    <span className="truncate">{c.name}</span>
                    <span className="font-mono text-[10px] text-[#47E49E]">{c.a3}</span>
                  </button>
                ))}
              </div>
            )}

            <select
              value=""
              onChange={(e) => {
                const g = geoGroups[e.target.value];
                if (g) addCountryHighlight(g.label, [...g.members], false);
              }}
              className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2 py-1.5 text-xs text-[#DCE5DC]"
            >
              <option value="">+ Add political bloc (EU, BRICS, ASEAN...)</option>
              {Object.entries(geoGroups).map(([k, g]) => (
                <option key={k} value={k}>
                  {g.label} ({g.members.length})
                </option>
              ))}
            </select>

            {animation.countryHighlights.map((hl) => (
              <div
                key={hl.id}
                className="p-2 rounded-[8px] bg-[#0E1510] border border-[#3C4A41] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] font-medium text-[#DCE5DC] truncate flex-1">
                    {hl.label}
                  </span>
                  <input
                    type="color"
                    value={hl.color}
                    onChange={(e) =>
                      onChangeAnimation((prev) => ({
                        ...prev,
                        countryHighlights: prev.countryHighlights.map((h) =>
                          h.id === hl.id ? { ...h, color: e.target.value } : h
                        ),
                      }))
                    }
                    className="w-5 h-5 rounded-[4px] bg-[#161D18] border border-[#3C4A41] cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onChangeAnimation((prev) => ({
                        ...prev,
                        countryHighlights: prev.countryHighlights.filter((h) => h.id !== hl.id),
                      }))
                    }
                    className="p-0.5 text-[#859489] hover:text-[#FFB4AB] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 text-[10px] text-[#BBCABE]">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hl.glow}
                      onChange={(e) =>
                        onChangeAnimation((prev) => ({
                          ...prev,
                          countryHighlights: prev.countryHighlights.map((h) =>
                            h.id === hl.id ? { ...h, glow: e.target.checked } : h
                          ),
                        }))
                      }
                      className="accent-[#16C784]"
                    />
                    <span>Glow</span>
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hl.showLabel}
                      onChange={(e) =>
                        onChangeAnimation((prev) => ({
                          ...prev,
                          countryHighlights: prev.countryHighlights.map((h) =>
                            h.id === hl.id ? { ...h, showLabel: e.target.checked } : h
                          ),
                        }))
                      }
                      className="accent-[#16C784]"
                    />
                    <span>Label</span>
                  </label>
                  <input
                    type="number"
                    step={0.1}
                    min={0}
                    title="Start time (s)"
                    value={hl.startTime}
                    onChange={(e) => {
                      const startTime = Math.max(0, Number(e.target.value) || 0);
                      onChangeAnimation((prev) => ({
                        ...prev,
                        countryHighlights: prev.countryHighlights.map((h) =>
                          h.id === hl.id ? { ...h, startTime } : h
                        ),
                      }));
                    }}
                    className="w-12 bg-[#161D18] border border-[#3C4A41] rounded-[4px] px-1 py-0.5 font-mono text-right text-[#DCE5DC]"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB 5: FX & VIDEO */}
      {subTab === 'fx' && (
        <div className="space-y-3">
          <div className="p-2.5 rounded-[10px] bg-[#1A211C] border border-[#3C4A41] space-y-2.5">
            <div className="font-display text-[13px] font-semibold text-[#DCE5DC]">
              Paper &amp; Film Texture
            </div>
            <select
              value={animation.texture.textureId}
              onChange={(e) =>
                onChangeAnimation((prev) => ({
                  ...prev,
                  texture: { ...prev.texture, textureId: e.target.value },
                }))
              }
              className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[8px] px-2 py-1.5 text-xs text-[#DCE5DC]"
            >
              <option value="none">None</option>
              {surfaceTextures.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.kind})
                </option>
              ))}
            </select>

            {animation.texture.textureId !== 'none' && (
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={animation.texture.blendMode}
                  onChange={(e) =>
                    onChangeAnimation((prev) => ({
                      ...prev,
                      texture: {
                        ...prev.texture,
                        blendMode: e.target.value as 'overlay' | 'multiply' | 'soft-light',
                      },
                    }))
                  }
                  className="bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-2 py-1 text-[11px] text-[#DCE5DC]"
                >
                  <option value="overlay">Overlay</option>
                  <option value="multiply">Multiply</option>
                  <option value="soft-light">Soft Light</option>
                </select>

                <div className="flex items-center gap-1.5">
                  <input
                    type="range"
                    min={0}
                    max={85}
                    value={Math.round(animation.texture.opacity * 100)}
                    onChange={(e) =>
                      onChangeAnimation((prev) => ({
                        ...prev,
                        texture: { ...prev.texture, opacity: Number(e.target.value) / 100 },
                      }))
                    }
                    className="w-full accent-[#16C784] cursor-pointer"
                  />
                  <span className="font-mono text-[10px] text-[#BBCABE] w-8 text-right">
                    {Math.round(animation.texture.opacity * 100)}%
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="p-2.5 rounded-[10px] bg-[#1A211C] border border-[#3C4A41] space-y-2.5">
            <div className="font-display text-[13px] font-semibold text-[#DCE5DC]">
              Atmosphere &amp; Particles
            </div>
            <label className="flex items-center justify-between text-xs text-[#DCE5DC] cursor-pointer">
              <span>Sparkle trail &amp; dust particles</span>
              <input
                type="checkbox"
                checked={animation.particles}
                onChange={(e) =>
                  onChangeAnimation((prev) => ({ ...prev, particles: e.target.checked }))
                }
                className="accent-[#16C784] w-4 h-4"
              />
            </label>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-[#BBCABE]">
                <span>Cinematic vignette</span>
                <span className="font-mono">{Math.round(animation.vignette * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={80}
                value={Math.round(animation.vignette * 100)}
                onChange={(e) =>
                  onChangeAnimation((prev) => ({
                    ...prev,
                    vignette: Number(e.target.value) / 100,
                  }))
                }
                className="w-full accent-[#16C784] cursor-pointer"
              />
            </div>
          </div>

          <div className="p-2.5 rounded-[10px] bg-[#1A211C] border border-[#3C4A41] space-y-2">
            <div className="font-display text-[13px] font-semibold text-[#DCE5DC]">
              Video Export Settings
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-[#BBCABE] block">Resolution</span>
                <select
                  value={animation.videoQuality}
                  onChange={(e) =>
                    onChangeAnimation((prev) => ({
                      ...prev,
                      videoQuality: e.target.value as VideoQuality,
                    }))
                  }
                  className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-2 py-1 text-xs text-[#DCE5DC]"
                >
                  <option value="720p">720p HD</option>
                  <option value="1080p">1080p Full HD</option>
                  <option value="4k">4K UHD</option>
                </select>
              </label>
              <label className="space-y-1 col-span-2">
                <span className="text-[11px] text-[#BBCABE] block">Format</span>
                <select
                  value={animation.videoFormat ?? 'video'}
                  onChange={(e) =>
                    onChangeAnimation((prev) => ({
                      ...prev,
                      videoFormat: e.target.value as VideoFormat,
                    }))
                  }
                  className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-2 py-1 text-xs text-[#DCE5DC]"
                >
                  <option value="video">Video (MP4 / WebM)</option>
                  <option value="webm-alpha">WebM, transparent (overlay only)</option>
                  <option value="gif">GIF (max 800 px, 15 fps)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#BBCABE] block">Frame Rate</span>
                <select
                  value={animation.fps}
                  onChange={(e) =>
                    onChangeAnimation((prev) => ({
                      ...prev,
                      fps: Number(e.target.value) as 24 | 30 | 60,
                    }))
                  }
                  className="w-full bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-2 py-1 text-xs font-mono text-[#DCE5DC]"
                >
                  <option value={24}>24 FPS</option>
                  <option value={30}>30 FPS</option>
                  <option value={60}>60 FPS</option>
                </select>
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
