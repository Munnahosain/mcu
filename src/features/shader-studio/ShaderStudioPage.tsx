'use client';

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AspectRatioKey,
  BrandPaletteKit,
  CanvasConfig,
  MediaAsset,
  ModuleType,
  ShaderPreset,
  StackModule,
  TimelineConfig,
} from './types/shader';
import { BUILTIN_PRESETS, STARTUP_HERO_IDS } from './engine/presets';
import {
  deepClone,
  getDefaultParams,
  instantiateModule,
} from './engine/moduleDefs';
import { createBuiltinMediaPool, loadUserMediaFile } from './engine/mediaPool';
import { randomizeSingleModule, RandomizeScope, randomizeStack } from './engine/randomize';
import { applyPaletteToStack } from './engine/colorHarmony';
import { decodeStackFromHash } from './engine/codeExport';
import { WebGLShaderEngine } from './engine/webglEngine';
import { TopBar } from './components/TopBar';
import { LeftSidebar } from './components/LeftSidebar';
import { RightInspector } from './components/RightInspector';
import { CanvasViewport } from './components/CanvasViewport';
import { TemplateGallery } from './components/TemplateGallery';
import { VariationsModal } from './components/VariationsModal';
import { ColorHarmonizer } from './components/ColorHarmonizer';
import { ExportModal } from './components/ExportModal';
import { BatchExportModal } from './components/BatchExportModal';
import './shader-studio.css';

const CUSTOM_PRESETS_KEY = 'mcustock_bg_custom_presets_v1';
const BRAND_KITS_KEY = 'mcustock_bg_brand_kits_v1';
const STUDIO_FONTS_LINK_ID = 'mcustock-shader-studio-fonts';
const STUDIO_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Outfit:wght@500;600;700;800&display=swap';

const RATIO_BASE: Record<AspectRatioKey, [number, number]> = {
  '16:9': [640, 360],
  '1:1': [540, 540],
  '4:5': [480, 600],
  '9:16': [360, 640],
  '4:3': [640, 480],
  '21:9': [735, 315],
};

function instantiatePreset(preset: ShaderPreset): StackModule[] {
  return preset.modules.map((m) => ({
    id: instantiateModule(m.type).id,
    type: m.type,
    enabled: m.enabled,
    params: deepClone(m.params),
  }));
}

function loadSavedPresets(): ShaderPreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadBrandKits(): BrandPaletteKit[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(BRAND_KITS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function pickInitialStartup(): { preset: ShaderPreset; stack: StackModule[]; fromShare: boolean } {
  if (typeof window !== 'undefined' && window.location.hash.startsWith('#s=')) {
    const decoded = decodeStackFromHash(window.location.hash);
    if (decoded && decoded.length > 0) {
      const instantiated = decoded.map((m) => ({
        id: instantiateModule(m.type).id,
        type: m.type,
        enabled: m.enabled !== false,
        locked: Boolean(m.locked),
        params: deepClone(m.params),
      }));
      return { preset: BUILTIN_PRESETS[0], stack: instantiated, fromShare: true };
    }
  }
  const candidates = BUILTIN_PRESETS.filter((p) => STARTUP_HERO_IDS.includes(p.id));
  const pool = candidates.length > 0 ? candidates : BUILTIN_PRESETS;
  const preset = pool[Math.floor(Math.random() * pool.length)];
  const baseStack = instantiatePreset(preset);
  // Gently vary seed/angle/phase so every launch feels fresh & never identical
  const varied = randomizeStack(baseStack, 0.45);
  return { preset, stack: varied, fromShare: false };
}

export function ShaderStudioPage({ active = true }: { active?: boolean } = {}) {
  const [view, setView] = useState<'studio' | 'gallery'>('studio');
  const [customPresets, setCustomPresets] = useState<ShaderPreset[]>(() => loadSavedPresets());
  const allPresets = useMemo(() => [...customPresets, ...BUILTIN_PRESETS], [customPresets]);

  const initial = useMemo(() => pickInitialStartup(), []);
  const [activePresetId, setActivePresetId] = useState<string>(initial.preset.id);
  const [stack, setStack] = useState<StackModule[]>(initial.stack);
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(() => null);

  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>(() =>
    typeof document !== 'undefined' ? createBuiltinMediaPool() : []
  );
  const [activeMediaId, setActiveMediaId] = useState<string>('proc_typography');
  const [lockMedia, setLockMedia] = useState<boolean>(false);

  const [canvasConfig, setCanvasConfig] = useState<CanvasConfig>({
    ratio: '16:9',
    scale: 2,
    bgBrightness: 8,
    zoom: 'fit',
  });

  const [timeline, setTimeline] = useState<TimelineConfig>({
    playing: true,
    frame: 0,
    duration: 10,
    fps: 60,
    loop: true,
    curve: 'linear',
  });

  const [brandKits, setBrandKits] = useState<BrandPaletteKit[]>(() => loadBrandKits());
  const [variationsOpen, setVariationsOpen] = useState(false);
  const [harmonizerOpen, setHarmonizerOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [compareSnapshot, setCompareSnapshot] = useState<string | null>(null);
  const [mouseReactive, setMouseReactive] = useState(false);
  const [audioActive, setAudioActive] = useState(false);
  const [audioLabel, setAudioLabel] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [exportingVideo, setExportingVideo] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);

  // Load Google Fonts non-blockingly so fill_text renders Outfit / DM Sans / JetBrains Mono when online
  // without breaking offline Electron production builds.
  useEffect(() => {
    if (typeof document === 'undefined' || document.getElementById(STUDIO_FONTS_LINK_ID)) return;
    const link = document.createElement('link');
    link.id = STUDIO_FONTS_LINK_ID;
    link.rel = 'stylesheet';
    link.href = STUDIO_FONTS_HREF;
    document.head.appendChild(link);
  }, []);

  // Undo / Redo History refs with smart coalescing for rapid slider drags
  const historyPastRef = useRef<StackModule[][]>([]);
  const historyFutureRef = useRef<StackModule[][]>([]);
  const lastHistoryPushRef = useRef<number>(0);
  const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });

  const syncHistoryState = useCallback(() => {
    setHistoryState({
      canUndo: historyPastRef.current.length > 0,
      canRedo: historyFutureRef.current.length > 0,
    });
  }, []);

  const commitStack = useCallback((updater: (prev: StackModule[]) => StackModule[], coalesce = false) => {
    setStack((prev) => {
      const next = updater(prev);
      if (next === prev) return prev;
      const now = performance.now();
      if (!coalesce || now - lastHistoryPushRef.current > 350) {
        historyPastRef.current = [...historyPastRef.current.slice(-39), deepClone(prev)];
        lastHistoryPushRef.current = now;
      }
      historyFutureRef.current = [];
      setHistoryState({ canUndo: historyPastRef.current.length > 0, canRedo: false });
      return next;
    });
  }, []);

  const { canUndo, canRedo } = historyState;

  // Interactive pointer & Web Audio refs
  const pointerRef = useRef({ x: 0, y: 0 });
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioAnalyserRef = useRef<AnalyserNode | null>(null);
  const audioDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const audioLevelRef = useRef(0);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const stopAudio = useCallback(() => {
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => t.stop());
      audioStreamRef.current = null;
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    audioAnalyserRef.current = null;
    audioDataRef.current = null;
    audioLevelRef.current = 0;
    setAudioActive(false);
    setAudioLabel('');
  }, []);

  const [audioMeter, setAudioMeter] = useState(0);
  const lastMeterSyncRef = useRef(0);
  const lastMeterValRef = useRef(0);

  const handleToggleAudioMic = useCallback(async () => {
    stopAudio();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Microphone API is not supported in this browser');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: true,
        },
      });
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.65;
      src.connect(analyser);
      audioCtxRef.current = ctx;
      audioAnalyserRef.current = analyser;
      audioDataRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      audioStreamRef.current = stream;
      setAudioActive(true);
      setAudioLabel('Live Mic');
      showToast('Live microphone sync enabled — speak or play music');
    } catch (err) {
      const msg = err instanceof Error ? err.name : '';
      if (msg === 'NotAllowedError' || msg === 'PermissionDeniedError') {
        showToast('Microphone blocked — allow mic permission in browser/frame settings');
      } else if (msg === 'NotFoundError') {
        showToast('No microphone device found');
      } else {
        showToast('Could not start microphone audio sync');
      }
    }
  }, [showToast, stopAudio]);

  const handleUploadAudioFile = useCallback(
    async (file: File) => {
      stopAudio();
      try {
        const url = URL.createObjectURL(file);
        const audio = new Audio(url);
        audio.loop = true;
        audio.crossOrigin = 'anonymous';
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        const src = ctx.createMediaElementSource(audio);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.65;
        src.connect(analyser);
        analyser.connect(ctx.destination);
        await audio.play();
        audioCtxRef.current = ctx;
        audioAnalyserRef.current = analyser;
        audioDataRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        audioElRef.current = audio;
        audioUrlRef.current = url;
        setAudioActive(true);
        setAudioLabel(file.name);
        showToast(`Syncing visuals to "${file.name}"`);
      } catch {
        showToast('Could not play audio file');
      }
    },
    [showToast, stopAudio]
  );

  useEffect(() => () => stopAudio(), [stopAudio]);

  // Select first module cleanly on mount
  useEffect(() => {
    if (!selectedModuleId && stack.length > 0) {
      setSelectedModuleId(stack[0].id);
    }
    if (initial.fromShare) {
      showToast('Loaded shared shader stack from link');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist custom presets & brand color kits to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(customPresets));
    } catch {
      // ignore storage quota errors
    }
  }, [customPresets]);

  useEffect(() => {
    try {
      localStorage.setItem(BRAND_KITS_KEY, JSON.stringify(brandKits));
    } catch {
      // ignore storage quota errors
    }
  }, [brandKits]);

  const pixelWidth = RATIO_BASE[canvasConfig.ratio][0] * canvasConfig.scale;
  const pixelHeight = RATIO_BASE[canvasConfig.ratio][1] * canvasConfig.scale;

  // WebGL2 live rendering refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<WebGLShaderEngine | null>(null);
  const stackRef = useRef(stack);
  const mediaRef = useRef(mediaAssets);
  const dimsRef = useRef({ w: pixelWidth, h: pixelHeight });
  const timelineRef = useRef(timeline);

  useEffect(() => {
    stackRef.current = stack;
    mediaRef.current = mediaAssets;
    dimsRef.current = { w: pixelWidth, h: pixelHeight };
    timelineRef.current = timeline;
  }, [stack, mediaAssets, pixelWidth, pixelHeight, timeline]);

  // Init/dispose WebGL engine whenever studio canvas mounts
  useEffect(() => {
    if (view !== 'studio') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const engine = new WebGLShaderEngine(canvas);
      engineRef.current = engine;
      setWebglError(null);
      // Initial frame paint immediately
      const t = timelineRef.current.frame / Math.max(1, timelineRef.current.fps);
      engine.render(stackRef.current, mediaRef.current, dimsRef.current.w, dimsRef.current.h, t, timelineRef.current.duration);
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Unable to initialize WebGL2 context.');
    }
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [view]);

  // Animation loop driving WebGL2 + timeline scrubber smoothly (pauses cleanly when tab is hidden)
  useEffect(() => {
    if (!active || view !== 'studio') return;
    let rafId = 0;
    let lastTs = performance.now();
    let frameFloat = timelineRef.current.frame;
    let lastUiSync = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const tl = timelineRef.current;
      const totalFrames = Math.max(1, tl.duration * tl.fps);

      if (tl.playing && !exportingVideo) {
        frameFloat += dt * tl.fps;
        if (frameFloat >= totalFrames) {
          frameFloat = tl.loop ? frameFloat % totalFrames : totalFrames;
          if (!tl.loop) {
            setTimeline((prev) => ({ ...prev, playing: false, frame: totalFrames }));
          }
        }
        if (now - lastUiSync > 90) {
          lastUiSync = now;
          setTimeline((prev) => (prev.playing ? { ...prev, frame: Math.floor(frameFloat) } : prev));
        }
      } else {
        frameFloat = tl.frame;
      }

      const tSec = frameFloat / Math.max(1, tl.fps);
      if (audioAnalyserRef.current && audioDataRef.current) {
        if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
          audioCtxRef.current.resume().catch(() => {});
        }
        audioAnalyserRef.current.getByteFrequencyData(audioDataRef.current);
        let sum = 0;
        let peak = 0;
        const n = Math.min(32, audioDataRef.current.length);
        for (let i = 0; i < n; i++) {
          const val = audioDataRef.current[i];
          sum += val;
          if (val > peak) peak = val;
        }
        const avg = sum / Math.max(1, n) / 255;
        const energy = Math.min(1, avg * 2.1 + (peak / 255) * 0.45);
        audioLevelRef.current += (energy - audioLevelRef.current) * 0.35;
        if (now - lastMeterSyncRef.current > 60) {
          lastMeterSyncRef.current = now;
          lastMeterValRef.current = audioLevelRef.current;
          setAudioMeter(audioLevelRef.current);
        }
      } else {
        audioLevelRef.current *= 0.88;
        if (lastMeterValRef.current > 0.01 && now - lastMeterSyncRef.current > 100) {
          lastMeterSyncRef.current = now;
          lastMeterValRef.current = 0;
          setAudioMeter(0);
        }
      }

      if (engineRef.current) {
        engineRef.current.render(
          stackRef.current,
          mediaRef.current,
          dimsRef.current.w,
          dimsRef.current.h,
          tSec,
          tl.duration,
          {
            curve: tl.curve,
            pointerX: pointerRef.current.x,
            pointerY: pointerRef.current.y,
            audioLevel: audioLevelRef.current,
          }
        );
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [active, view, exportingVideo]);

  // Handlers
  const applyLockedMedia = useCallback((baseStack: StackModule[], mediaId: string): StackModule[] => {
    const hasMedia = baseStack.some(
      (m) => m.type === 'fill_media' || m.type === 'mask_media' || m.type === 'displace_texture'
    );
    if (hasMedia) {
      return baseStack.map((m) =>
        m.type === 'fill_media' || m.type === 'mask_media' || m.type === 'displace_texture'
          ? { ...m, params: { ...m.params, mediaId } }
          : m
      );
    }
    // Prepend media layer at bottom and make base gradient blend over it so both shine
    const mediaLayer = instantiateModule('fill_media', {
      mediaId,
      scale: 100,
      blendMode: 'normal',
      mix: 1,
      wrapMode: 'clamp',
    });
    const adjusted = baseStack.map((m, idx) =>
      idx === 0 && m.type === 'fill_gradient'
        ? { ...m, params: { ...m.params, blendMode: 'overlay', mix: 0.65 } }
        : m
    );
    return [mediaLayer, ...adjusted];
  }, []);

  const handleUndo = useCallback(() => {
    const past = historyPastRef.current;
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    historyPastRef.current = past.slice(0, -1);
    historyFutureRef.current = [deepClone(stackRef.current), ...historyFutureRef.current.slice(0, 39)];
    setStack(previous);
    syncHistoryState();
    showToast('Undid last change');
  }, [showToast, syncHistoryState]);

  const handleRedo = useCallback(() => {
    const future = historyFutureRef.current;
    if (future.length === 0) return;
    const next = future[0];
    historyFutureRef.current = future.slice(1);
    historyPastRef.current = [...historyPastRef.current.slice(-39), deepClone(stackRef.current)];
    setStack(next);
    syncHistoryState();
    showToast('Redid change');
  }, [showToast, syncHistoryState]);

  const handleLoadPreset = useCallback(
    (preset: ShaderPreset) => {
      let nextStack = instantiatePreset(preset);
      if (lockMedia && activeMediaId) {
        nextStack = applyLockedMedia(nextStack, activeMediaId);
      }
      setActivePresetId(preset.id);
      commitStack(() => nextStack);
      setSelectedModuleId(nextStack[0]?.id ?? null);
      setView('studio');
      showToast(lockMedia ? `Applied "${preset.name}" to your media` : `Loaded preset "${preset.name}"`);
    },
    [activeMediaId, applyLockedMedia, commitStack, lockMedia, showToast]
  );

  const handleResetPreset = useCallback(() => {
    const preset = allPresets.find((p) => p.id === activePresetId) ?? BUILTIN_PRESETS[0];
    handleLoadPreset(preset);
  }, [activePresetId, allPresets, handleLoadPreset]);

  const handleRandomize = useCallback(
    (scope: RandomizeScope = 'all') => {
      commitStack((prev) => randomizeStack(prev, 0.92, scope));
      const msg =
        scope === 'color'
          ? 'Randomized colors (locked layers untouched)'
          : scope === 'motion'
          ? 'Randomized motion & geometry'
          : 'Randomized unlocked layers';
      showToast(msg);
    },
    [commitStack, showToast]
  );

  const handleRandomizeModule = useCallback(
    (moduleId: string) => {
      commitStack((prev) =>
        prev.map((m) => (m.id === moduleId ? randomizeSingleModule(m) : m))
      );
      showToast('Randomized selected layer');
    },
    [commitStack, showToast]
  );

  const handleToggleLockLayer = useCallback((id: string) => {
    commitStack((prev) => prev.map((m) => (m.id === id ? { ...m, locked: !m.locked } : m)));
  }, [commitStack]);

  const handleToggleCompare = useCallback(() => {
    if (compareSnapshot) {
      setCompareSnapshot(null);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    setCompareSnapshot(canvas.toDataURL('image/jpeg', 0.88));
    showToast('Pinned snapshot — drag slider on canvas to compare');
  }, [compareSnapshot, showToast]);

  const handleApplyPalette = useCallback(
    (colors: string[], label?: string) => {
      commitStack((prev) => applyPaletteToStack(prev, colors), !label);
      if (label) showToast(`Applied "${label}" palette`);
    },
    [commitStack, showToast]
  );

  const handleSaveBrandKit = useCallback(
    (name: string, colors: string[]) => {
      const kit: BrandPaletteKit = {
        id: `kit_${Date.now().toString(36)}`,
        name,
        colors: [...colors],
      };
      setBrandKits((prev) => [kit, ...prev]);
      showToast(`Saved Brand Kit "${name}"`);
    },
    [showToast]
  );

  const handleDeleteBrandKit = useCallback(
    (id: string) => {
      setBrandKits((prev) => prev.filter((k) => k.id !== id));
      showToast('Removed Brand Kit');
    },
    [showToast]
  );

  const affectedColorCount = useMemo(() => {
    const colorTypes: ModuleType[] = [
      'fill_gradient',
      'color_gradient_map',
      'fill_color',
      'effect_emboss',
      'effect_halftone',
      'effect_bloom',
      'effect_vignette',
      'effect_film_grain',
      'effect_caustics',
    ];
    return stack.filter((m) => colorTypes.includes(m.type)).length;
  }, [stack]);

  const handleSurpriseMe = useCallback(() => {
    const pick = BUILTIN_PRESETS[Math.floor(Math.random() * BUILTIN_PRESETS.length)];
    let randomized = randomizeStack(instantiatePreset(pick), 0.85);
    if (lockMedia && activeMediaId) {
      randomized = applyLockedMedia(randomized, activeMediaId);
    }
    setActivePresetId(pick.id);
    setStack(randomized);
    setSelectedModuleId(randomized[0]?.id ?? null);
    setView('studio');
    showToast(`Generated unique mix from "${pick.name}"`);
  }, [activeMediaId, applyLockedMedia, lockMedia, showToast]);

  const handleUploadMedia = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files).filter(
        (f) => f.type.startsWith('image/') || f.type.startsWith('video/')
      );
      if (list.length === 0) {
        showToast('Please select image or video files');
        return;
      }
      try {
        const added: MediaAsset[] = [];
        for (const f of list) {
          added.push(await loadUserMediaFile(f));
        }
        setMediaAssets((prev) => [...prev, ...added]);
        const latest = added[added.length - 1];
        setActiveMediaId(latest.id);
        setLockMedia(true);

        // Immediately apply uploaded media as the active background inside the stack
        setStack((prev) => applyLockedMedia(prev, latest.id));
        showToast(`Applied & locked "${latest.name}"`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to load media file');
      }
    },
    [applyLockedMedia, showToast]
  );

  const handleSelectMedia = useCallback(
    (id: string) => {
      setActiveMediaId(id);
      const asset = mediaAssets.find((a) => a.id === id);
      if (!asset) return;
      setStack((prev) => {
        const target =
          prev.find(
            (m) =>
              m.id === selectedModuleId &&
              (m.type === 'fill_media' || m.type === 'mask_media' || m.type === 'displace_texture')
          ) ||
          prev.find(
            (m) => m.type === 'fill_media' || m.type === 'mask_media' || m.type === 'displace_texture'
          );
        if (target) {
          return prev.map((m) =>
            m.id === target.id ? { ...m, params: { ...m.params, mediaId: id } } : m
          );
        }
        return lockMedia ? applyLockedMedia(prev, id) : prev;
      });
      showToast(`Selected "${asset.name}"`);
    },
    [applyLockedMedia, lockMedia, mediaAssets, selectedModuleId, showToast]
  );

  const handleDeleteMedia = useCallback(
    (id: string) => {
      setMediaAssets((prev) => {
        const target = prev.find((a) => a.id === id);
        if (target?.sourceUrl) URL.revokeObjectURL(target.sourceUrl);
        return prev.filter((a) => a.id !== id);
      });
      if (activeMediaId === id) setActiveMediaId('proc_typography');
    },
    [activeMediaId]
  );

  const handleAddModule = useCallback(
    (type: ModuleType) => {
      const overrides =
        type === 'fill_media' || type === 'mask_media' || type === 'displace_texture'
          ? { mediaId: activeMediaId }
          : undefined;
      const mod = instantiateModule(type, overrides);
      commitStack((prev) => [...prev, mod]);
      setSelectedModuleId(mod.id);
    },
    [activeMediaId, commitStack]
  );

  const handleToggleModule = useCallback((id: string) => {
    commitStack((prev) => prev.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m)));
  }, [commitStack]);

  const handleDuplicateModule = useCallback((id: string) => {
    commitStack((prev) => {
      const idx = prev.findIndex((m) => m.id === id);
      if (idx === -1) return prev;
      const src = prev[idx];
      const copy = instantiateModule(src.type, src.params);
      copy.enabled = src.enabled;
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      setSelectedModuleId(copy.id);
      return next;
    });
  }, [commitStack]);

  const handleDeleteModule = useCallback(
    (id: string) => {
      commitStack((prev) => {
        const next = prev.filter((m) => m.id !== id);
        if (selectedModuleId === id) {
          setSelectedModuleId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [commitStack, selectedModuleId]
  );

  const handleReorderStack = useCallback((fromIndex: number, toIndex: number) => {
    commitStack((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, [commitStack]);

  const handleUpdateParam = useCallback((moduleId: string, key: string, value: unknown) => {
    commitStack(
      (prev) =>
        prev.map((m) =>
          m.id === moduleId ? { ...m, params: { ...m.params, [key]: value } } : m
        ),
      true
    );
  }, [commitStack]);

  const handleResetModule = useCallback((moduleId: string) => {
    commitStack((prev) =>
      prev.map((m) => (m.id === moduleId ? { ...m, params: getDefaultParams(m.type) } : m))
    );
    showToast('Reset module parameters');
  }, [commitStack, showToast]);

  const handleSavePreset = useCallback(() => {
    const basePreset = allPresets.find((p) => p.id === activePresetId);
    const num = customPresets.length + 1;
    const name = basePreset ? `${basePreset.name} Mix ${num}` : `Custom Mix ${num}`;
    const newPreset: ShaderPreset = {
      id: `custom_${Date.now().toString(36)}`,
      name,
      category: 'Saved',
      description: `Custom ${stack.length}-pass shader stack saved from studio.`,
      modules: stack.map(({ type, enabled, params }) => ({ type, enabled, params: deepClone(params) })),
      accentColors: ['#27272a', '#71717a', '#f4f4f5'],
      isCustom: true,
    };
    setCustomPresets((prev) => [newPreset, ...prev]);
    setActivePresetId(newPreset.id);
    showToast(`Saved "${name}" to Templates`);
  }, [activePresetId, allPresets, customPresets.length, showToast, stack]);

  const handleDeleteCustomPreset = useCallback(
    (id: string) => {
      setCustomPresets((prev) => prev.filter((p) => p.id !== id));
      if (activePresetId === id) setActivePresetId(BUILTIN_PRESETS[0].id);
      showToast('Removed saved preset');
    },
    [activePresetId, showToast]
  );

  // Keyboard shortcuts: Space (play/pause), R (randomize), Ctrl+Z (undo), Ctrl+Y/Shift+Z (redo)
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && view === 'studio') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y' && view === 'studio') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.code === 'Space' && view === 'studio') {
        e.preventDefault();
        setTimeline((prev) => ({ ...prev, playing: !prev.playing }));
      } else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey && view === 'studio') {
        handleRandomize('all');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, handleRandomize, handleRedo, handleUndo, view]);

  // Export PNG (supports standard, 4K Ultra-HD, and Transparent Alpha)
  const handleExportPng = useCallback(
    (opts?: { scale4k?: boolean; transparent?: boolean }) => {
      const canvas = canvasRef.current;
      const engine = engineRef.current;
      if (!canvas || !engine) {
        showToast('Open the studio canvas to export');
        return;
      }
      const tSec = timelineRef.current.frame / Math.max(1, timelineRef.current.fps);
      const exportW = opts?.scale4k ? Math.max(pixelWidth, 3840) : pixelWidth;
      const exportH = opts?.scale4k
        ? Math.round(exportW * (pixelHeight / Math.max(1, pixelWidth)))
        : pixelHeight;

      engine.render(
        stackRef.current,
        mediaRef.current,
        exportW,
        exportH,
        tSec,
        timelineRef.current.duration,
        {
          curve: timelineRef.current.curve,
          transparentBg: opts?.transparent,
        }
      );
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      const presetName = (allPresets.find((p) => p.id === activePresetId)?.name || 'mcustock-bg')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
      const suffix = opts?.transparent ? '-alpha' : opts?.scale4k ? '-4k' : '';
      a.download = `${presetName}${suffix}-${exportW}x${exportH}.png`;
      a.click();
      showToast(`Exported PNG (${exportW}×${exportH}px${opts?.transparent ? ' · transparent' : ''})`);
    },
    [activePresetId, allPresets, pixelHeight, pixelWidth, showToast]
  );

  const handleImportJson = useCallback(
    (payload: {
      stack?: Omit<StackModule, 'id'>[];
      customPresets?: ShaderPreset[];
      brandKits?: BrandPaletteKit[];
    }) => {
      if (Array.isArray(payload.stack) && payload.stack.length > 0) {
        const loaded = payload.stack.map((m) => ({
          id: instantiateModule(m.type).id,
          type: m.type,
          enabled: m.enabled !== false,
          locked: Boolean(m.locked),
          params: deepClone(m.params),
        }));
        commitStack(() => loaded);
        setSelectedModuleId(loaded[0]?.id ?? null);
        setView('studio');
      }
      if (Array.isArray(payload.customPresets) && payload.customPresets.length > 0) {
        setCustomPresets((prev) => [...payload.customPresets!, ...prev]);
      }
      if (Array.isArray(payload.brandKits) && payload.brandKits.length > 0) {
        setBrandKits((prev) => [...payload.brandKits!, ...prev]);
      }
      showToast('Imported JSON successfully');
    },
    [commitStack, showToast]
  );

  // Export looping video with guaranteed frame-by-frame motion (opaque 2D canvas + manual requestFrame)
  const handleExportVideo = useCallback(() => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine || exportingVideo) return;

    // Prefer universally playable WebM VP9/VP8 or Baseline H.264 MP4
    const mimeCandidates = [
      'video/mp4;codecs=avc1.42E01E',
      'video/mp4;codecs=avc1.42001E',
      'video/mp4',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const mimeType = mimeCandidates.find(
      (m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)
    );
    if (!mimeType) {
      showToast('Video recording is not supported in this browser');
      return;
    }

    // H.264/MP4 encoders strictly require even width/height dimensions
    const exportW = Math.max(64, pixelWidth & ~1);
    const exportH = Math.max(64, pixelHeight & ~1);
    const durationSec = Math.min(timeline.duration, 10);
    const fps = timeline.fps;
    const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';

    // Dedicated opaque 2D staging canvas prevents alpha/WebGL capture stalling
    const stagingCanvas = document.createElement('canvas');
    stagingCanvas.width = exportW;
    stagingCanvas.height = exportH;
    const stagingCtx = stagingCanvas.getContext('2d', { alpha: false });
    if (!stagingCtx) {
      showToast('Could not initialize video capture canvas');
      return;
    }

    // Render frame 0 before starting capture so encoder receives a valid initial keyframe
    engine.render(stackRef.current, mediaRef.current, exportW, exportH, 0, durationSec, {
      curve: timelineRef.current.curve,
      pointerX: pointerRef.current.x,
      pointerY: pointerRef.current.y,
      audioLevel: audioLevelRef.current,
      transparentBg: false,
    });
    stagingCtx.fillStyle = '#000000';
    stagingCtx.fillRect(0, 0, exportW, exportH);
    stagingCtx.drawImage(canvas, 0, 0, exportW, exportH);

    // Use manual frame pushing when supported so zero frames are dropped/frozen
    const supportsManualPush = typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in stagingCanvas;
    if (!supportsManualPush) {
      showToast('Canvas capture is not supported in this browser');
      return;
    }
    const stream = stagingCanvas.captureStream(0);
    const videoTrack = stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void };
    const useTimedStream = !videoTrack || typeof videoTrack.requestFrame !== 'function';
    const activeStream = useTimedStream ? stagingCanvas.captureStream(fps) : stream;

    const recorder = new MediaRecorder(activeStream, {
      mimeType,
      videoBitsPerSecond: 12_000_000,
    });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      activeStream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const presetName = (allPresets.find((p) => p.id === activePresetId)?.name || 'mcustock-bg')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
      a.download = `${presetName}-${durationSec}s.${ext}`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setExportingVideo(false);
      setExportProgress(0);
      showToast(`Exported ${durationSec}s ${ext.toUpperCase()} video (${exportW}×${exportH})`);
    };

    setExportingVideo(true);
    setExportProgress(0);
    // Use timeslice=100ms so MediaRecorder flushes chunks continuously
    recorder.start(100);
    if (!useTimedStream && videoTrack.requestFrame) {
      videoTrack.requestFrame();
    }

    const startTs = performance.now();
    let lastPct = -1;
    let lastFrameTime = 0;
    const minFrameGapMs = 1000 / Math.max(15, fps);

    const recordLoop = (now: number) => {
      const elapsed = (now - startTs) / 1000;
      if (now - lastFrameTime >= minFrameGapMs || elapsed >= durationSec) {
        lastFrameTime = now;
        engine.render(
          stackRef.current,
          mediaRef.current,
          exportW,
          exportH,
          elapsed,
          durationSec,
          {
            curve: timelineRef.current.curve,
            pointerX: pointerRef.current.x,
            pointerY: pointerRef.current.y,
            audioLevel: audioLevelRef.current,
            transparentBg: false,
          }
        );
        stagingCtx.fillStyle = '#000000';
        stagingCtx.fillRect(0, 0, exportW, exportH);
        stagingCtx.drawImage(canvas, 0, 0, exportW, exportH);
        if (!useTimedStream && videoTrack.requestFrame) {
          videoTrack.requestFrame();
        }
      }

      const pct = Math.min(100, Math.round((elapsed / durationSec) * 100));
      if (pct !== lastPct) {
        lastPct = pct;
        setExportProgress(pct);
      }

      if (elapsed < durationSec) {
        requestAnimationFrame(recordLoop);
      } else {
        window.setTimeout(() => {
          if (recorder.state !== 'inactive') recorder.stop();
        }, 120);
      }
    };
    requestAnimationFrame(recordLoop);
  }, [activePresetId, allPresets, exportingVideo, pixelHeight, pixelWidth, showToast, timeline.duration, timeline.fps]);

  const selectedModule = stack.find((m) => m.id === selectedModuleId) ?? null;

  return (
    <div className="shader-studio-root flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--s-surface)] text-[var(--s-on-surface)]">
      <TopBar
        view={view}
        onToggleView={setView}
        onExportPng={() => handleExportPng()}
        onExportVideo={handleExportVideo}
        onOpenExport={() => setExportModalOpen(true)}
        exportingVideo={exportingVideo}
        exportProgress={exportProgress}
        presetCount={allPresets.length}
      />

      {view === 'gallery' ? (
        <TemplateGallery
          presets={allPresets}
          activePresetId={activePresetId}
          mediaAssets={mediaAssets}
          onSelectPreset={handleLoadPreset}
          onSurpriseMe={handleSurpriseMe}
          onDeleteCustomPreset={handleDeleteCustomPreset}
        />
      ) : (
        <div className="flex-1 min-h-0 flex overflow-x-auto overflow-y-hidden">
          <LeftSidebar
            mediaAssets={mediaAssets}
            activeMediaId={activeMediaId}
            lockMedia={lockMedia}
            onToggleLockMedia={() => setLockMedia((v) => !v)}
            onSelectMedia={handleSelectMedia}
            onUploadMedia={handleUploadMedia}
            onDeleteMedia={handleDeleteMedia}
            presets={allPresets}
            activePresetId={activePresetId}
            onLoadPreset={handleLoadPreset}
            onResetPreset={handleResetPreset}
            onRandomize={() => handleRandomize('all')}
            stack={stack}
            selectedModuleId={selectedModuleId}
            onSelectModule={setSelectedModuleId}
            onAddModule={handleAddModule}
            onToggleModule={handleToggleModule}
            onToggleLockLayer={handleToggleLockLayer}
            onDuplicateModule={handleDuplicateModule}
            onDeleteModule={handleDeleteModule}
            onReorderStack={handleReorderStack}
          />

          <CanvasViewport
            canvasRef={canvasRef}
            canvasConfig={canvasConfig}
            onUpdateCanvasConfig={(patch) => setCanvasConfig((p) => ({ ...p, ...patch }))}
            pixelWidth={pixelWidth}
            pixelHeight={pixelHeight}
            timeline={timeline}
            onUpdateTimeline={(patch) => setTimeline((p) => ({ ...p, ...patch }))}
            onRandomize={handleRandomize}
            onOpenHarmonizer={() => setHarmonizerOpen(true)}
            onOpenVariations={() => setVariationsOpen(true)}
            onSavePreset={handleSavePreset}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={handleUndo}
            onRedo={handleRedo}
            compareSnapshot={compareSnapshot}
            onToggleCompare={handleToggleCompare}
            mouseReactive={mouseReactive}
            onToggleMouseReactive={() => {
              setMouseReactive((v) => {
                if (v) pointerRef.current = { x: 0, y: 0 };
                return !v;
              });
            }}
            onPointerMoveCanvas={(nx, ny) => {
              pointerRef.current = { x: nx, y: ny };
            }}
            audioActive={audioActive}
            audioLabel={audioLabel}
            audioMeter={audioMeter}
            onToggleAudioMic={handleToggleAudioMic}
            onUploadAudioFile={handleUploadAudioFile}
            onStopAudio={stopAudio}
            toast={toast}
            onDismissToast={() => setToast(null)}
            webglError={webglError}
          />

          <RightInspector
            selectedModule={selectedModule}
            mediaAssets={mediaAssets}
            onUpdateParam={handleUpdateParam}
            onResetModule={handleResetModule}
            onRandomizeModule={handleRandomizeModule}
          />
        </div>
      )}

      <VariationsModal
        open={variationsOpen}
        onClose={() => setVariationsOpen(false)}
        baseStack={stack}
        mediaAssets={mediaAssets}
        exportWidth={pixelWidth}
        exportHeight={pixelHeight}
        onApplyVariation={(nextStack) => {
          commitStack(() => nextStack);
          setSelectedModuleId(nextStack[0]?.id ?? null);
          showToast('Applied unique variation');
        }}
      />

      <ColorHarmonizer
        open={harmonizerOpen}
        onClose={() => setHarmonizerOpen(false)}
        onApplyPalette={handleApplyPalette}
        affectedCount={affectedColorCount}
        brandKits={brandKits}
        onSaveBrandKit={handleSaveBrandKit}
        onDeleteBrandKit={handleDeleteBrandKit}
      />

      <ExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        stack={stack}
        customPresets={customPresets}
        brandKits={brandKits}
        onExportPng={handleExportPng}
        onOpenBatch={() => setBatchModalOpen(true)}
        onImportJson={handleImportJson}
        onToast={showToast}
      />

      <BatchExportModal
        open={batchModalOpen}
        onClose={() => setBatchModalOpen(false)}
        baseStack={stack}
        mediaAssets={mediaAssets}
        ratio={canvasConfig.ratio}
        onToast={showToast}
      />
    </div>
  );
}

export default ShaderStudioPage;
