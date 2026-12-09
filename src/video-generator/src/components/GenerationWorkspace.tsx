import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  Film,
  Gauge,
  Image as ImageIcon,
  Layers,
  Loader2,
  Palette,
  Play,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest, downloadLocalVideo, finalizeProceduralVideo } from '../lib/api';
import {
  getProceduralFrameCount,
  testSceneCode,
  recordProceduralVideoToWebM,
  renderKeyframesForQA,
  resolveOutputDimensions,
} from '../lib/setTEngine';
import type {
  AnalyzedAsset,
  AspectRatio,
  EffectTemplateId,
  GenerationJob,
  GenerationMode,
  GenerationSettings,
  ProceduralPlanResponse,
  ProceduralVerifyResponse,
  ProviderSlug,
  ProviderSummary,
  UserPublic,
  VideoRecord,
  VideoResolution,
} from '../types/studio';
import { PromptAssistantDrawer } from './PromptAssistantDrawer';
import { DiscreteIconSlider, IconSlider } from './ui/StudioControls';
import { RenderFilmIcon, VectorUploadIcon } from './ui/TwoToneIcons';

export interface WorkspacePreset {
  mode?: GenerationMode;
  prompt?: string;
  negativePrompt?: string;
  providerSlug?: ProviderSlug;
  modelId?: string;
  settings?: Partial<GenerationSettings>;
}

interface GenerationWorkspaceProps {
  providers: ProviderSummary[];
  defaultProviderSlug: ProviderSlug;
  user?: UserPublic | null;
  jobs: GenerationJob[];
  videos: VideoRecord[];
  preset: WorkspacePreset | null;
  inspectorOpen: boolean;
  onJobsSubmitted: (jobs: GenerationJob[], remainingCredits: number) => void;
  onProceduralVideoCompleted: (
    video: VideoRecord,
    job: GenerationJob,
    remainingCredits: number
  ) => void;
  onVideoUpdated: (video: VideoRecord) => void;
  onOpenMetadata: (videoId: string) => void;
  onNavigateApiProviders: () => void;
}

const EFFECT_TEMPLATE_OPTIONS: Array<{ id: EffectTemplateId | 'auto'; label: string }> = [
  { id: 'auto', label: 'AI writes code (Auto)' },
  { id: 'volumetric_backdrop', label: 'Volumetric Backdrop' },
  { id: 'sketch_reveal', label: 'Sketch Reveal' },
  { id: 'draw_on', label: 'Draw-On Vector' },
  { id: 'liquid_fill', label: 'Liquid Fill' },
  { id: 'particles_coalesce', label: 'Particles Coalesce' },
  { id: 'neon_pulse', label: 'Neon Pulse' },
  { id: 'kinetic_shatter', label: 'Kinetic Assemble' },
  { id: 'extrude_orbit', label: '3D Extrude Orbit' },
  { id: 'chromatic_split', label: 'Chromatic Split' },
  { id: 'glitch_in', label: 'Glitch Lock-In' },
  { id: 'fade_in', label: 'Studio Fade' },
  { id: 'free_form', label: 'Free-Form Code' },
];

const CAMERA_OPTIONS = [
  'Auto',
  'Static Tripod',
  'Slow Dolly In',
  'Orbit Left',
  'Aerial Crane Up',
  'Smooth Tracking Shot',
  'Macro Pan',
  'Handheld Drift',
];

const STYLE_OPTIONS = [
  'Natural',
  'Photorealistic Cinema',
  'Architectural Minimal',
  'Anamorphic 35mm',
  'Abstract Motion Design',
  'Studio Product Macro',
  'Moody Chiaroscuro',
];

function fileToDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      reject(new Error('PNG, JPEG, or WebP only.'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('Max 10 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Read failed.'));
    reader.readAsDataURL(file);
  });
}

async function normalizeVectorizableFile(
  file: File
): Promise<{ fileName: string; mimeType: string; base64Data: string }> {
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Max 15 MB.');
  }
  const lower = file.name.toLowerCase();
  const isJpgOrWebp =
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp') ||
    file.type === 'image/jpeg' ||
    file.type === 'image/webp';

  if (isJpgOrWebp) {
    const bmp = await createImageBitmap(file);
    const maxDim = 900;
    const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(16, Math.round(bmp.width * scale));
    c.height = Math.max(16, Math.round(bmp.height * scale));
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Decode error.');
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    return {
      fileName: file.name,
      mimeType: 'image/png',
      base64Data: c.toDataURL('image/png'),
    };
  }

  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Read error.'));
    reader.readAsDataURL(file);
  });

  return {
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
    base64Data,
  };
}

function formatElapsed(createdAt: string, completedAt: string | null): string {
  const start = Date.parse(createdAt);
  const end = completedAt ? Date.parse(completedAt) : Date.now();
  const sec = Math.max(0, Math.floor((end - start) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}

function AspectBoxGlyph({ ratio }: { ratio: AspectRatio }) {
  const cls =
    ratio === '16:9'
      ? 'w-5 h-3'
      : ratio === '9:16'
        ? 'w-2.5 h-4'
        : ratio === '1:1'
          ? 'w-3.5 h-3.5'
          : 'w-4 h-3';
  return <span className={`${cls} rounded-[2px] border border-current inline-block`} />;
}

export const GenerationWorkspace: React.FC<GenerationWorkspaceProps> = ({
  providers,
  defaultProviderSlug,
  jobs,
  videos,
  preset,
  inspectorOpen,
  onJobsSubmitted,
  onProceduralVideoCompleted,
  onVideoUpdated,
  onOpenMetadata,
  onNavigateApiProviders,
}) => {
  const initialProvider =
    providers.find((p) => p.enabled && p.slug === defaultProviderSlug) ||
    providers.find((p) => p.enabled) ||
    providers.find((p) => p.slug === defaultProviderSlug) ||
    providers[0];

  const [providerSlug, setProviderSlug] = useState<ProviderSlug>(
    initialProvider?.slug || defaultProviderSlug
  );
  const activeProvider = useMemo(
    () => providers.find((p) => p.slug === providerSlug) || providers[0],
    [providers, providerSlug]
  );

  const [modelId, setModelId] = useState<string>(
    activeProvider?.defaultModel || activeProvider?.models[0]?.id || ''
  );

  const activeModel = useMemo(
    () => activeProvider?.models.find((m) => m.id === modelId) || activeProvider?.models[0],
    [activeProvider, modelId]
  );

  const [prompt, setPrompt] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('');
  const [requestedEffect, setRequestedEffect] = useState<EffectTemplateId | 'auto'>('auto');
  const [durationSec, setDurationSec] = useState(5);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [batchMode, setBatchMode] = useState(false);
  const [batchRatios, setBatchRatios] = useState<AspectRatio[]>(['16:9', '9:16']);
  const [resolution, setResolution] = useState<VideoResolution>('1080p');
  const [fps, setFps] = useState<number>(30);
  const [cameraMovement, setCameraMovement] = useState('Slow Dolly In');
  const [motionIntensity, setMotionIntensity] = useState<'low' | 'medium' | 'high'>('medium');
  const [visualStyle, setVisualStyle] = useState('Photorealistic Cinema');
  const [promptStrength, setPromptStrength] = useState(7);
  const [seed, setSeed] = useState<string>('');
  const [loop, setLoop] = useState(true);

  const [firstFrame, setFirstFrame] = useState<string | null>(null);
  const [endFrame, setEndFrame] = useState<string | null>(null);
  const [referenceImages, setReferenceImages] = useState<string[]>([]);

  const [analyzedAsset, setAnalyzedAsset] = useState<AnalyzedAsset | null>(null);
  const [analyzingAsset, setAnalyzingAsset] = useState(false);

  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [proceduralStageText, setProceduralStageText] = useState<string | null>(null);
  const [proceduralQaScore, setProceduralQaScore] = useState<number | null>(null);
  const [isProceduralRendering, setIsProceduralRendering] = useState(false);
  const [planNotice, setPlanNotice] = useState<string | null>(null);

  const [generatingMeta, setGeneratingMeta] = useState(false);
  const [embeddingMeta, setEmbeddingMeta] = useState(false);
  const [metaError, setMetaError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!providers.length) return;
    const current = providers.find((p) => p.slug === providerSlug);
    if (!current || (!current.enabled && providers.some((p) => p.enabled))) {
      const next =
        providers.find((p) => p.enabled && p.slug === defaultProviderSlug) ||
        providers.find((p) => p.enabled) ||
        providers[0];
      if (next) {
        setProviderSlug(next.slug);
        setModelId(next.defaultModel || next.models[0]?.id || '');
      }
    }
  }, [providers, defaultProviderSlug, providerSlug]);

  useEffect(() => {
    const hasActive = jobs.some(
      (j) =>
        j.status === 'queued' ||
        j.status === 'submitting' ||
        j.status === 'processing' ||
        j.status === 'downloading'
    );
    if (!hasActive) return;
    const timer = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [jobs]);

  useEffect(() => {
    if (!preset) return;
    if (preset.providerSlug) setProviderSlug(preset.providerSlug);
    if (preset.modelId) setModelId(preset.modelId);
    if (preset.prompt !== undefined) setPrompt(preset.prompt);
    if (preset.negativePrompt !== undefined) setNegativePrompt(preset.negativePrompt);
    if (preset.settings) {
      if (preset.settings.durationSec) setDurationSec(preset.settings.durationSec);
      if (preset.settings.aspectRatio) setAspectRatio(preset.settings.aspectRatio);
      if (preset.settings.resolution) setResolution(preset.settings.resolution);
      if (preset.settings.fps) setFps(preset.settings.fps);
      if (preset.settings.cameraMovement) setCameraMovement(preset.settings.cameraMovement);
      if (preset.settings.motionIntensity) setMotionIntensity(preset.settings.motionIntensity);
      if (preset.settings.visualStyle) setVisualStyle(preset.settings.visualStyle);
      if (typeof preset.settings.promptStrength === 'number') setPromptStrength(preset.settings.promptStrength);
      if (preset.settings.seed !== undefined && preset.settings.seed !== null) {
        setSeed(String(preset.settings.seed));
      }
      if (typeof preset.settings.loop === 'boolean') setLoop(preset.settings.loop);
    }
  }, [preset]);

  useEffect(() => {
    if (!activeModel) return;
    if (!activeModel.durationsSec.includes(durationSec)) setDurationSec(activeModel.durationsSec[0]);
    if (!activeModel.aspectRatios.includes(aspectRatio)) setAspectRatio(activeModel.aspectRatios[0]);
    if (!activeModel.resolutions.includes(resolution)) setResolution(activeModel.resolutions[0]);
    if (activeModel.fpsOptions.length > 0 && !activeModel.fpsOptions.includes(fps)) {
      setFps(activeModel.fpsOptions[0]);
    }
    setBatchRatios((prev) => {
      const valid = prev.filter((r) => activeModel.aspectRatios.includes(r));
      return valid.length > 0 ? valid : [activeModel.aspectRatios[0]];
    });
  }, [activeModel, durationSec, aspectRatio, resolution, fps]);

  function handleProviderChange(slug: ProviderSlug) {
    setProviderSlug(slug);
    const nextProv = providers.find((p) => p.slug === slug);
    if (nextProv) {
      setModelId(nextProv.defaultModel || nextProv.models[0]?.id || '');
    }
  }

  async function handleVectorAssetUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setSubmitError(null);
    setAnalyzingAsset(true);
    try {
      const normalized = await normalizeVectorizableFile(files[0]);
      const analyzed = await apiRequest<AnalyzedAsset>('/api/assets/analyze', {
        method: 'POST',
        body: JSON.stringify(normalized),
      });
      setAnalyzedAsset(analyzed);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Asset analysis failed.');
    } finally {
      setAnalyzingAsset(false);
    }
  }

  async function handleImageUpload(
    files: FileList | null,
    target: 'first' | 'end' | 'reference'
  ) {
    if (!files || files.length === 0) return;
    setSubmitError(null);
    try {
      if (target === 'first') {
        setFirstFrame(await fileToDataUri(files[0]));
      } else if (target === 'end') {
        setEndFrame(await fileToDataUri(files[0]));
      } else {
        const maxRefs = activeModel?.maxReferenceImages || 4;
        const next: string[] = [...referenceImages];
        for (const f of Array.from(files)) {
          if (next.length >= maxRefs) break;
          next.push(await fileToDataUri(f));
        }
        setReferenceImages(next);
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Image upload failed.');
    }
  }

  function toggleBatchRatio(ratio: AspectRatio) {
    setBatchRatios((prev) => {
      if (prev.includes(ratio)) return prev.length > 1 ? prev.filter((r) => r !== ratio) : prev;
      return [...prev, ratio];
    });
  }

  async function runProceduralCodePipeline() {
    if (!activeProvider || !activeModel) return;
    setIsProceduralRendering(true);
    setPlanNotice(null);
    setProceduralQaScore(null);
    setProceduralStageText('Planning effect & parameters...');

    const selectedRatios = batchMode ? batchRatios : [aspectRatio];
    const targetRatio = selectedRatios[0];

    const planRes = await apiRequest<
      ProceduralPlanResponse & { job: GenerationJob; remainingCredits: number }
    >('/api/procedural/plan', {
      method: 'POST',
      body: JSON.stringify({
        providerSlug: activeProvider.slug,
        modelId: activeModel.id,
        prompt: prompt.trim(),
        negativePrompt: negativePrompt.trim(),
        requestedEffect,
        codeMode: requestedEffect === 'auto' || requestedEffect === 'free_form',
        assetSummary: analyzedAsset?.summary ?? null,
        settings: {
          durationSec,
          aspectRatio: targetRatio,
          resolution,
          fps,
          cameraMovement,
          motionIntensity,
          visualStyle,
          promptStrength,
          loop,
        },
      }),
    });

    onJobsSubmitted([planRes.job], planRes.remainingCredits);
    setSelectedJobId(planRes.job.id);
    if (planRes.params.planSource === 'prompt-fallback') setPlanNotice(planRes.params.planNote || 'The AI planner was unavailable, so a local plan built from your prompt was used.');

    const shapes = analyzedAsset?.shapes ?? [];
    const viewBox = analyzedAsset?.summary.viewBox ?? { x: 0, y: 0, width: 1280, height: 720 };
    let activeParams = planRes.params;

    if (activeParams.sceneCode) {
      // Code mode: run the AI's code, and ask the AI to fix it when it errors or draws nothing.
      for (let attempt = 1; attempt <= 3; attempt++) {
        setProceduralStageText(attempt === 1 ? 'Testing animation code...' : `Fixing animation code (${attempt - 1}/2)...`);
        await new Promise((r) => setTimeout(r, 0));
        const problem = testSceneCode(activeParams, shapes);
        if (!problem) break;
        if (attempt === 3) {
          activeParams = { ...activeParams, sceneCode: undefined, planSource: 'prompt-fallback' };
          setPlanNotice(`The generated code did not run cleanly (${problem.slice(0, 120)}), so a local look built from your prompt was used.`);
          break;
        }
        try {
          const fix = await apiRequest<{ sceneCode: string }>('/api/procedural/code', {
            method: 'POST',
            body: JSON.stringify({
              providerSlug: planRes.providerUsed,
              modelId: planRes.modelUsed,
              prompt: prompt.trim(),
              negativePrompt: negativePrompt.trim(),
              settings: { durationSec, aspectRatio: targetRatio, resolution, fps, cameraMovement, motionIntensity, visualStyle, promptStrength, loop },
              assetSummary: analyzedAsset?.summary ?? null,
              palette: activeParams.palette,
              previousCode: activeParams.sceneCode,
              error: problem,
            }),
          });
          activeParams = { ...activeParams, sceneCode: fix.sceneCode };
        } catch {
          activeParams = { ...activeParams, sceneCode: undefined, planSource: 'prompt-fallback' };
          setPlanNotice('The generated code could not be repaired, so a local look built from your prompt was used.');
          break;
        }
      }
    }

    if (activeParams.sceneCode) {
      // Look at the result like a reviewer: render frames, let the vision model judge them against the prompt,
      // and let the AI revise its code once if the frames do not match.
      try {
        setProceduralStageText('Reviewing frames against your prompt...');
        const frames = renderKeyframesForQA(activeParams, shapes, viewBox);
        const qa = await apiRequest<ProceduralVerifyResponse>('/api/procedural/verify', {
          method: 'POST',
          body: JSON.stringify({
            providerSlug: planRes.providerUsed,
            modelId: planRes.modelUsed,
            prompt: prompt.trim(),
            keyframePngDataUris: frames,
            referencePngDataUri: analyzedAsset?.referencePngDataUri,
            currentParams: activeParams,
            hasAsset: shapes.length > 0,
            iteration: 1,
          }),
        });
        setProceduralQaScore(qa.score);
        if (!qa.passed && qa.issues.length > 0) {
          setProceduralStageText('Improving animation code from review...');
          const fix = await apiRequest<{ sceneCode: string }>('/api/procedural/code', {
            method: 'POST',
            body: JSON.stringify({
              providerSlug: planRes.providerUsed,
              modelId: planRes.modelUsed,
              prompt: prompt.trim(),
              negativePrompt: negativePrompt.trim(),
              settings: { durationSec, aspectRatio: targetRatio, resolution, fps, cameraMovement, motionIntensity, visualStyle, promptStrength, loop },
              assetSummary: analyzedAsset?.summary ?? null,
              palette: activeParams.palette,
              previousCode: activeParams.sceneCode,
              error: `Visual review of the rendered frames found problems: ${qa.issues.slice(0, 5).join('; ')}. Keep what works and fix these.`,
            }),
          });
          const revised = { ...activeParams, sceneCode: fix.sceneCode };
          if (!testSceneCode(revised, shapes)) activeParams = revised;
        }
      } catch {
        /* the review is optional; keep the tested code */
      }
    }

    for (let iter = 1; iter <= (activeParams.sceneCode ? 0 : 3); iter++) {
      setProceduralStageText(
        planRes.failoverNote
          ? `${planRes.failoverNote} · QA ${iter}/3...`
          : `Vision QA ${iter}/3...`
      );
      const keyframes = renderKeyframesForQA(activeParams, shapes, viewBox);
      if (keyframes.length < 2) break;

      const qa = await apiRequest<ProceduralVerifyResponse>('/api/procedural/verify', {
        method: 'POST',
        body: JSON.stringify({
          providerSlug: planRes.providerUsed,
          modelId: planRes.modelUsed,
          prompt: prompt.trim(),
          keyframePngDataUris: keyframes,
          referencePngDataUri: analyzedAsset?.referencePngDataUri,
          currentParams: activeParams,
          hasAsset: shapes.length > 0,
          iteration: iter,
        }),
      });
      activeParams = qa.adjustedParams;
      setProceduralQaScore(qa.score);
      if (qa.passed) break;
    }

    await new Promise((r) => requestAnimationFrame(r));
    const canvas = liveCanvasRef.current;
    if (!canvas) throw new Error('Canvas unavailable.');

    const { width, height } = resolveOutputDimensions(targetRatio, resolution);
    setProceduralStageText(`Rendering ${width}×${height}...`);

    const webmBlob = await recordProceduralVideoToWebM({
      canvas,
      width,
      height,
      params: activeParams,
      shapes,
      viewBox,
      fps,
      onProgress: (frame, total) => {
        setProceduralStageText(`${activeParams.effect} · ${frame}/${total}`);
      },
    });

    const finalized = await finalizeProceduralVideo(planRes.job, webmBlob, {
      fps,
      frameCount: getProceduralFrameCount(activeParams.durationSec, fps),
      onStage: (text) => setProceduralStageText(text),
    });
    if (finalized.note) setPlanNotice((prev) => [prev, finalized.note].filter(Boolean).join(' '));

    onProceduralVideoCompleted(finalized.video, finalized.job, planRes.remainingCredits);
    setSelectedJobId(finalized.job.id);
  }

  function handleClearForm() {
    if (submitting || isProceduralRendering) return;
    setPrompt('');
    setNegativePrompt('');
    setSeed('');
    setAnalyzedAsset(null);
    setFirstFrame(null);
    setEndFrame(null);
    setReferenceImages([]);
    setSubmitError(null);
    setPlanNotice(null);
    setProceduralStageText(null);
    setProceduralQaScore(null);
    setSelectedJobId(null);
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProvider || !activeModel) return;

    setSubmitError(null);
    setSubmitting(true);
    try {
      if (activeProvider.isCodeEngine) {
        try {
          await runProceduralCodePipeline();
        } catch (err) {
          setSubmitError(err instanceof Error ? err.message : 'Video generation failed.');
        } finally {
          // Always leave the rendering state, otherwise the preview canvas hides the finished video.
          setIsProceduralRendering(false);
          setProceduralStageText(null);
        }
        return;
      }

      const supported = activeModel.supportedModes;
      let inferredMode: GenerationMode = supported[0] || 'text_to_video';
      if (firstFrame && endFrame && supported.includes('start_end_frames')) {
        inferredMode = 'start_end_frames';
      } else if (firstFrame) {
        inferredMode =
          supported.find((m) => m === 'image_to_video' || m === 'first_frame' || m === 'start_end_frames') ||
          supported[0];
      } else if (referenceImages.length > 0 && supported.includes('reference_images')) {
        inferredMode = 'reference_images';
      } else if (supported.includes('text_to_video')) {
        inferredMode = 'text_to_video';
      }

      const selectedRatios = batchMode ? batchRatios : [aspectRatio];
      const parsedSeed = seed.trim() ? Number.parseInt(seed.trim(), 10) : null;

      const payload = {
        mode: inferredMode,
        providerSlug: activeProvider.slug,
        modelId: activeModel.id,
        prompt: prompt.trim(),
        negativePrompt: activeModel.supportsNegativePrompt ? negativePrompt.trim() : '',
        aspectRatios: selectedRatios,
        settings: {
          durationSec,
          aspectRatio: selectedRatios[0],
          resolution,
          ...(activeModel.fpsOptions.length > 0 ? { fps } : {}),
          ...(activeModel.supportsCameraMovement ? { cameraMovement } : {}),
          ...(activeModel.supportsMotionIntensity ? { motionIntensity } : {}),
          ...(activeModel.supportsVisualStyle ? { visualStyle } : {}),
          ...(activeModel.supportsPromptStrength ? { promptStrength } : {}),
          ...(activeModel.supportsSeed && parsedSeed !== null && !Number.isNaN(parsedSeed)
            ? { seed: parsedSeed }
            : {}),
          ...(activeModel.supportsLoop ? { loop } : {}),
        },
        ...(firstFrame ? { firstFrameDataUri: firstFrame } : {}),
        ...(endFrame ? { endFrameDataUri: endFrame } : {}),
        ...(referenceImages.length > 0 ? { referenceImageDataUris: referenceImages } : {}),
      };

      const res = await apiRequest<{ jobs: GenerationJob[]; remainingCredits: number }>(
        '/api/jobs',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      onJobsSubmitted(res.jobs, res.remainingCredits);
      if (res.jobs[0]) setSelectedJobId(res.jobs[0].id);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Generation failed.');
      setIsProceduralRendering(false);
      setProceduralStageText(null);
    } finally {
      setSubmitting(false);
    }
  }

  const focusedJob = useMemo(() => {
    if (selectedJobId) {
      const match = jobs.find((j) => j.id === selectedJobId);
      if (match) return match;
    }
    return jobs[0] || null;
  }, [jobs, selectedJobId]);

  const focusedVideo = useMemo(() => {
    if (!focusedJob?.videoId) return null;
    return videos.find((v) => v.id === focusedJob.videoId) || null;
  }, [focusedJob, videos]);

  useEffect(() => {
    setMetaError(null);
  }, [focusedVideo?.id]);

  async function handleStageGenerateMetadata() {
    if (!focusedVideo) return;
    setMetaError(null);
    setGeneratingMeta(true);
    try {
      const res = await apiRequest<{ video: VideoRecord }>(
        `/api/videos/${encodeURIComponent(focusedVideo.id)}/metadata/generate`,
        { method: 'POST' }
      );
      onVideoUpdated(res.video);
    } catch (err) {
      setMetaError(err instanceof Error ? err.message : 'Metadata generation failed.');
    } finally {
      setGeneratingMeta(false);
    }
  }

  async function handleStageEmbedMetadata() {
    if (!focusedVideo) return;
    setMetaError(null);
    setEmbeddingMeta(true);
    try {
      let target = focusedVideo;
      if (!target.stockMetadata) {
        const genRes = await apiRequest<{ video: VideoRecord }>(
          `/api/videos/${encodeURIComponent(target.id)}/metadata/generate`,
          { method: 'POST' }
        );
        target = genRes.video;
        onVideoUpdated(target);
      }
      const embedRes = await apiRequest<{ video: VideoRecord }>(
        `/api/videos/${encodeURIComponent(target.id)}/metadata/embed`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: target.stockMetadata?.title || target.title,
            description: target.stockMetadata?.description || target.prompt,
            category: target.stockMetadata?.category || 'Graphic Resources',
            keywords: target.stockMetadata?.keywords || [],
          }),
        }
      );
      onVideoUpdated(embedRes.video);
    } catch (err) {
      setMetaError(err instanceof Error ? err.message : 'MP4 embedding failed.');
    } finally {
      setEmbeddingMeta(false);
    }
  }

  const providerReady = Boolean(
    activeProvider?.enabled && (activeProvider?.hasApiKey || activeProvider?.usesBuiltInEnvKey)
  );
  const isCodeEngine = Boolean(activeProvider?.isCodeEngine);
  const supportsFrames = Boolean(
    !isCodeEngine &&
      activeModel?.supportedModes.some(
        (m) => m === 'image_to_video' || m === 'first_frame' || m === 'start_end_frames'
      )
  );
  const supportsEndFrame = Boolean(
    !isCodeEngine && activeModel?.supportedModes.includes('start_end_frames')
  );
  const supportsRefs = Boolean(
    !isCodeEngine && activeModel?.supportedModes.includes('reference_images')
  );

  return (
    <form onSubmit={handleGenerate} className="flex-1 min-w-0 min-h-0 flex">
      {/* REGION 3: CENTRAL WORKSPACE CANVAS */}
      <div className="flex-1 min-w-0 overflow-y-auto p-4 lg:p-5 space-y-4">
        {/* Unified Asset & Prompt Input */}
        <div className="rounded-[10px] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] p-3.5 space-y-3">

          {/* Step 1: Vector / Raster Asset Upload */}
          {isCodeEngine && (
            <div className="rounded-[8px] border border-dashed border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3">
              {analyzedAsset ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-16 h-12 rounded-[6px] border border-[var(--outline-variant)] bg-[var(--surface-container)] flex items-center justify-center p-1 shrink-0 overflow-hidden"
                      dangerouslySetInnerHTML={{ __html: analyzedAsset.normalizedSvg }}
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs font-medium text-[var(--on-surface)] truncate">
                        {analyzedAsset.summary.fileName}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--on-surface-variant)]">
                        <span>{analyzedAsset.summary.shapeCount} shapes</span>
                        <span>{analyzedAsset.summary.totalPathLength}px</span>
                        <div className="flex items-center gap-1">
                          {analyzedAsset.summary.colors.slice(0, 5).map((c) => (
                            <span
                              key={c}
                              className="w-2.5 h-2.5 rounded-[2px] border border-white/20"
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="cursor-pointer rounded-[6px] border border-[var(--outline-variant)] bg-[var(--surface-container)] hover:bg-[var(--surface-container-high)] px-2.5 py-1 text-xs font-medium text-[var(--on-surface)]">
                      Replace
                      <input
                        type="file"
                        accept=".svg,.png,.jpg,.jpeg,.webp,.pdf,.ai,image/svg+xml,image/png,image/jpeg,application/pdf"
                        className="hidden"
                        onChange={(e) => void handleVectorAssetUpload(e.target.files)}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setAnalyzedAsset(null)}
                      className="p-1.5 rounded-[6px] text-[var(--on-surface-variant)] hover:text-[var(--error)]"
                      aria-label="Remove file"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div className="flex items-center gap-3">
                    <VectorUploadIcon size={32} />
                    <div>
                      <div className="text-xs font-medium text-[var(--on-surface)]">
                        {analyzingAsset ? 'Vectorizing...' : 'SVG · PNG · JPG · PDF · AI'}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--on-surface-variant)]">
                        Optional vector input
                      </div>
                    </div>
                  </div>
                  <span className="rounded-[6px] border border-[var(--outline-variant)] bg-[var(--surface-container)] px-3 py-1.5 text-xs font-medium text-[var(--on-surface)]">
                    Select File
                  </span>
                  <input
                    type="file"
                    accept=".svg,.png,.jpg,.jpeg,.webp,.pdf,.ai,image/svg+xml,image/png,image/jpeg,application/pdf"
                    className="hidden"
                    onChange={(e) => void handleVectorAssetUpload(e.target.files)}
                  />
                </label>
              )}
            </div>
          )}

          {/* External Frame Upload Slots (inferred directly without redundant mode tabs) */}
          {(supportsFrames || supportsRefs) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {supportsFrames && (
                <div className="rounded-[8px] border border-dashed border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-[var(--on-surface)]">
                      {supportsEndFrame ? 'Start Frame (Optional)' : 'Source Frame (Optional)'}
                    </span>
                    {firstFrame && (
                      <button
                        type="button"
                        onClick={() => setFirstFrame(null)}
                        className="text-xs text-[var(--error)]"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {firstFrame ? (
                    <img src={firstFrame} alt="Start frame" className="w-full h-28 object-cover rounded-[6px]" />
                  ) : (
                    <label className="flex items-center justify-center gap-2 h-20 cursor-pointer text-[var(--on-surface-variant)] hover:text-[var(--on-surface)]">
                      <Upload className="w-5 h-5 text-[var(--icon-blue)]" />
                      <span className="text-xs">PNG / JPG / WebP</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => void handleImageUpload(e.target.files, 'first')}
                      />
                    </label>
                  )}
                </div>
              )}

              {supportsEndFrame && (
                <div className="rounded-[8px] border border-dashed border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-[var(--on-surface)]">End Frame (Optional)</span>
                    {endFrame && (
                      <button
                        type="button"
                        onClick={() => setEndFrame(null)}
                        className="text-xs text-[var(--error)]"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {endFrame ? (
                    <img src={endFrame} alt="End frame" className="w-full h-28 object-cover rounded-[6px]" />
                  ) : (
                    <label className="flex items-center justify-center gap-2 h-20 cursor-pointer text-[var(--on-surface-variant)] hover:text-[var(--on-surface)]">
                      <ImageIcon className="w-5 h-5 text-[var(--icon-teal)]" />
                      <span className="text-xs">End Keyframe</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => void handleImageUpload(e.target.files, 'end')}
                      />
                    </label>
                  )}
                </div>
              )}

              {supportsRefs && (
                <div className="sm:col-span-2 rounded-[8px] border border-dashed border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-[var(--on-surface)]">
                      References ({referenceImages.length}/{activeModel?.maxReferenceImages || 6})
                    </span>
                    <label className="text-xs text-[var(--primary)] hover:underline cursor-pointer">
                      + Add
                      <input
                        type="file"
                        multiple
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => void handleImageUpload(e.target.files, 'reference')}
                      />
                    </label>
                  </div>
                  {referenceImages.length > 0 && (
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {referenceImages.map((uri, idx) => (
                        <div key={idx} className="relative group">
                          <img src={uri} alt={`Ref ${idx + 1}`} className="w-full h-16 object-cover rounded-[6px]" />
                          <button
                            type="button"
                            onClick={() => setReferenceImages((prev) => prev.filter((_, i) => i !== idx))}
                            className="absolute top-1 right-1 p-1 rounded bg-black/75 text-white opacity-0 group-hover:opacity-100"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Prompt Input */}
          <textarea
            id="studio-prompt"
            rows={3}
            required
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe scene, palette, lighting, and motion..."
            className="w-full rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3.5 py-2.5 text-sm text-[var(--on-surface)] placeholder:text-[var(--outline)] focus:border-[var(--primary)] focus:outline-none resize-y"
          />

          {activeModel?.supportsNegativePrompt && (
            <input
              id="studio-neg-prompt"
              type="text"
              value={negativePrompt}
              onChange={(e) => setNegativePrompt(e.target.value)}
              placeholder="Negative prompt (optional)"
              className="w-full rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-1.5 text-xs text-[var(--on-surface)] placeholder:text-[var(--outline)] focus:border-[var(--primary)] focus:outline-none"
            />
          )}
        </div>

        {/* AI Prompt Assistant */}
        <PromptAssistantDrawer
          prompt={prompt}
          providerName={`${activeProvider?.name || ''} ${activeModel?.label || ''}`.trim()}
          onApplyPrompt={(next) => setPrompt(next)}
          onApplyNegativePrompt={(neg) => setNegativePrompt(neg)}
          onApplySuggestions={(s) => {
            if (activeModel?.supportsCameraMovement) setCameraMovement(s.cameraMovement);
            if (activeModel?.supportsMotionIntensity) setMotionIntensity(s.motionIntensity);
            if (activeModel?.supportsVisualStyle) setVisualStyle(s.visualStyle);
            if (activeModel?.aspectRatios.includes(s.aspectRatio)) setAspectRatio(s.aspectRatio);
          }}
        />

        {/* Render Stage */}
        <div className="rounded-[10px] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Film className="w-4 h-4 text-[var(--primary)]" />
              <h3 className="font-display text-sm font-semibold text-[var(--on-surface)]">Stage</h3>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono text-[var(--on-surface-variant)]">
              {proceduralQaScore !== null && (
                <span className="inline-flex items-center gap-1 text-[var(--primary)]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  QA {proceduralQaScore}%
                </span>
              )}
              <span>{jobs.length} jobs</span>
            </div>
          </div>

          {isProceduralRendering && (
            <div className="space-y-2.5">
              <div className="overflow-hidden rounded-[8px] border border-[var(--primary)]/50 bg-black">
                <canvas
                  ref={liveCanvasRef}
                  className="w-full max-h-[420px] mx-auto block object-contain bg-black"
                />
              </div>
              <div className="flex items-center gap-2 text-xs font-mono text-[var(--primary)]">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>{proceduralStageText}</span>
              </div>
            </div>
          )}

          {planNotice && (
            <div className="rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-2 text-xs text-[var(--on-surface-variant)]">
              {planNotice}
            </div>
          )}

          {!isProceduralRendering && focusedVideo && focusedVideo.streamUrl ? (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-[8px] border border-[var(--outline-variant)] bg-black">
                <video
                  key={focusedVideo.id}
                  src={focusedVideo.streamUrl}
                  controls
                  loop
                  playsInline
                  className="w-full max-h-[420px] mx-auto"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[var(--on-surface-variant)]">
                <span>
                  {focusedVideo.aspectRatio} · {focusedVideo.resolution} · {focusedVideo.durationSec}s
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {isCodeEngine && prompt.trim() && (
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] hover:bg-[var(--surface-container-high)] px-3 py-1.5 text-xs font-medium text-[var(--on-surface)]"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[var(--primary)]" />
                      <span>Variation</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={generatingMeta || embeddingMeta}
                    onClick={() => void handleStageGenerateMetadata()}
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--primary)]/50 bg-[var(--primary-container)]/15 hover:bg-[var(--primary-container)]/25 px-3 py-1.5 text-xs font-semibold text-[var(--primary)] disabled:opacity-50"
                  >
                    {generatingMeta ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{generatingMeta ? 'Generating...' : 'Generate Metadata'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={embeddingMeta || generatingMeta}
                    onClick={() => void handleStageEmbedMetadata()}
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] hover:bg-[var(--surface-container-high)] px-3 py-1.5 text-xs font-semibold text-[var(--on-surface)] disabled:opacity-50"
                  >
                    {embeddingMeta ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--primary)]" />
                    ) : (
                      <FileCheck2 className="w-3.5 h-3.5 text-[var(--primary)]" />
                    )}
                    <span>
                      {embeddingMeta
                        ? 'Embedding...'
                        : focusedVideo.stockMetadata?.embeddedInMp4
                          ? 'Re-embed MP4'
                          : 'Embed into MP4'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenMetadata(focusedVideo.id)}
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] hover:bg-[var(--surface-container-high)] px-2.5 py-1.5 text-xs font-medium text-[var(--on-surface)]"
                  >
                    <Tag className="w-3.5 h-3.5 text-[var(--icon-purple)]" />
                    <span>Edit Tags</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void downloadLocalVideo(focusedVideo.id).catch((err) =>
                        setMetaError(err instanceof Error ? err.message : 'Download failed.')
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-[8px] bg-[var(--primary-container)] hover:bg-[var(--brand-emerald-bright)] px-3.5 py-1.5 text-xs font-semibold text-[var(--on-primary-container)]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{focusedVideo.mimeType.includes('mp4') ? 'MP4' : 'WebM'}</span>
                  </button>
                </div>
              </div>

              {(focusedVideo.stockMetadata || metaError) && (
                <div className="rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3 space-y-2">
                  {metaError ? (
                    <div className="text-xs text-[var(--error)]">{metaError}</div>
                  ) : focusedVideo.stockMetadata ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--on-surface)] truncate">
                          {focusedVideo.stockMetadata.title}
                        </span>
                        <div className="flex items-center gap-2 text-[11px] font-mono">
                          <span className="text-[var(--on-surface-variant)]">
                            {focusedVideo.stockMetadata.category} · {focusedVideo.stockMetadata.keywords.length} tags
                          </span>
                          {focusedVideo.stockMetadata.embeddedInMp4 && (
                            <span className="inline-flex items-center gap-1 text-[var(--primary)] font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Embedded
                            </span>
                          )}
                        </div>
                      </div>
                      {focusedVideo.stockMetadata.keywords.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {focusedVideo.stockMetadata.keywords.slice(0, 10).map((kw) => (
                            <span
                              key={kw}
                              className="px-2 py-0.5 rounded-[5px] bg-[var(--surface-container)] border border-[var(--outline-variant)]/60 text-[11px] font-mono text-[var(--on-surface-variant)]"
                            >
                              {kw}
                            </span>
                          ))}
                          {focusedVideo.stockMetadata.keywords.length > 10 && (
                            <button
                              type="button"
                              onClick={() => onOpenMetadata(focusedVideo.id)}
                              className="px-2 py-0.5 text-[11px] font-mono text-[var(--primary)] hover:underline"
                            >
                              +{focusedVideo.stockMetadata.keywords.length - 10} more
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  ) : null}
                </div>
              )}
            </div>
          ) : !isProceduralRendering && focusedJob ? (
            <div className="rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {focusedJob.status === 'failed' ? (
                    <AlertTriangle className="w-4 h-4 text-[var(--icon-red)]" />
                  ) : focusedJob.status === 'completed' ? (
                    <CheckCircle2 className="w-4 h-4 text-[var(--primary)]" />
                  ) : (
                    <Loader2 className="w-4 h-4 text-[var(--primary)] animate-spin" />
                  )}
                  <span className="text-xs font-semibold uppercase font-mono text-[var(--on-surface)]">
                    {focusedJob.status}
                  </span>
                </div>
                <span className="text-xs font-mono text-[var(--on-surface-variant)] flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {formatElapsed(focusedJob.createdAt, focusedJob.completedAt)}
                </span>
              </div>
              {focusedJob.error && (
                <div className="space-y-2">
                  <div className="text-xs text-[var(--error)]">{focusedJob.error}</div>
                  {/api key|api vault|api providers/i.test(focusedJob.error) && (
                    <button
                      type="button"
                      onClick={onNavigateApiProviders}
                      className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--primary)]/50 bg-[var(--primary-container)]/15 hover:bg-[var(--primary-container)]/25 px-3 py-1 text-xs font-semibold text-[var(--primary)]"
                    >
                      <span>Open API Vault →</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : !isProceduralRendering ? (
            <div className="rounded-[8px] border border-[var(--outline-variant)]/70 bg-[var(--surface-container-lowest)] py-14 flex flex-col items-center justify-center gap-2">
              <RenderFilmIcon size={44} />
              <span className="font-display text-sm font-semibold text-[var(--on-surface-variant)]">
                Canvas Ready
              </span>
            </div>
          ) : null}

          {jobs.length > 0 && (
            <div className="divide-y divide-[var(--outline-variant)]/50 border-t border-[var(--outline-variant)]/60 pt-2">
              {jobs.slice(0, 5).map((j) => (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => setSelectedJobId(j.id)}
                  className={`w-full py-2 px-2.5 rounded-[6px] flex items-center justify-between gap-3 text-left transition-colors ${
                    focusedJob?.id === j.id
                      ? 'bg-[var(--surface-container-high)]'
                      : 'hover:bg-[var(--surface-container)]'
                  }`}
                >
                  <span className="text-xs text-[var(--on-surface)] truncate flex-1">{j.prompt}</span>
                  <span className="text-[11px] font-mono text-[var(--on-surface-variant)] shrink-0">
                    {j.settings.aspectRatio} · {j.status}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* REGION 4: RIGHT CONTEXTUAL INSPECTOR (296px collapsible) */}
      <aside
        className={`shrink-0 border-l border-[var(--outline-variant)] bg-[var(--surface-container-low)] overflow-y-auto transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          inspectorOpen ? 'w-[260px] lg:w-[296px] p-3.5 lg:p-4' : 'w-0 p-0 border-l-0 overflow-hidden'
        }`}
      >
        <div className="w-[264px] space-y-3">
          {/* Provider & Model */}
          <div className="rounded-[10px] bg-[var(--surface-container)] border border-[var(--outline-variant)]/70 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-display text-xs font-semibold text-[var(--on-surface)]">Engine</span>
              <button
                type="button"
                onClick={onNavigateApiProviders}
                className="text-[11px] font-medium text-[var(--primary)] hover:underline"
              >
                API Vault
              </button>
            </div>

            <select
              id="provider-select"
              value={providerSlug}
              onChange={(e) => handleProviderChange(e.target.value as ProviderSlug)}
              className="w-full rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-2.5 py-2 text-xs text-[var(--on-surface)] focus:border-[var(--primary)] focus:outline-none"
            >
              {providers.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.name}
                </option>
              ))}
            </select>

            {!providerReady && activeProvider && (
              <button
                type="button"
                onClick={onNavigateApiProviders}
                className="w-full rounded-[6px] border border-[var(--icon-yellow)]/40 bg-[var(--icon-yellow)]/10 px-2.5 py-1.5 text-[11px] text-[var(--icon-yellow-2)] text-left"
              >
                Add {activeProvider.name} Key →
              </button>
            )}

            <select
              id="model-select"
              value={activeModel?.id || ''}
              onChange={(e) => setModelId(e.target.value)}
              className="w-full rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-2.5 py-2 text-xs text-[var(--on-surface)] focus:border-[var(--primary)] focus:outline-none"
            >
              {activeProvider?.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>

            {isCodeEngine && (
              <select
                id="effect-select"
                value={requestedEffect}
                onChange={(e) => setRequestedEffect(e.target.value as EffectTemplateId | 'auto')}
                aria-label="Effect Template"
                className="w-full rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-2.5 py-2 text-xs text-[var(--on-surface)] focus:border-[var(--primary)] focus:outline-none"
              >
                {EFFECT_TEMPLATE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Visual Aspect Ratio Boxes */}
          {activeModel && (
            <div className="rounded-[10px] bg-[var(--surface-container)] border border-[var(--outline-variant)]/70 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-display text-xs font-semibold text-[var(--on-surface)]">Frame</span>
                {!isCodeEngine && activeModel.aspectRatios.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setBatchMode((b) => !b)}
                    className={`inline-flex items-center gap-1 text-[11px] font-mono ${
                      batchMode ? 'text-[var(--primary)]' : 'text-[var(--on-surface-variant)]'
                    }`}
                  >
                    <Layers className="w-3 h-3" />
                    <span>{batchMode ? 'Batch' : 'Single'}</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {activeModel.aspectRatios.map((r) => {
                  const selected = batchMode && !isCodeEngine ? batchRatios.includes(r) : aspectRatio === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => (batchMode && !isCodeEngine ? toggleBatchRatio(r) : setAspectRatio(r))}
                      className={`py-2 rounded-[8px] flex flex-col items-center justify-center gap-1 text-[11px] font-mono border transition-colors duration-120 ${
                        selected
                          ? 'border-[var(--primary)] bg-[var(--primary-container)]/20 text-[var(--primary)]'
                          : 'border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] text-[var(--on-surface-variant)] hover:text-[var(--on-surface)]'
                      }`}
                    >
                      <AspectBoxGlyph ratio={r} />
                      <span>{r}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Icon Sliders */}
          {activeModel && (
            <IconSlider
              label="Duration"
              value={durationSec}
              min={activeModel.durationsSec[0] ?? 4}
              max={activeModel.durationsSec[activeModel.durationsSec.length - 1] ?? 12}
              step={1}
              unit="s"
              icon={<Clock className="w-4 h-4 text-[var(--icon-teal)]" />}
              onChange={(v) => setDurationSec(v)}
            />
          )}

          {activeModel && (
            <DiscreteIconSlider
              label="Resolution"
              value={resolution}
              options={activeModel.resolutions.map((r) => ({ value: r, label: r }))}
              icon={<Sparkles className="w-4 h-4 text-[var(--icon-purple)]" />}
              onChange={(v) => setResolution(v)}
            />
          )}

          {activeModel && activeModel.fpsOptions.length > 0 && (
            <DiscreteIconSlider
              label="Frame Rate"
              value={fps}
              options={activeModel.fpsOptions.map((f) => ({ value: f, label: `${f}` }))}
              icon={<Gauge className="w-4 h-4 text-[var(--icon-blue)]" />}
              onChange={(v) => setFps(v)}
            />
          )}

          {activeModel?.supportsMotionIntensity && (
            <DiscreteIconSlider
              label="Motion"
              value={motionIntensity}
              options={[
                { value: 'low', label: 'Low' },
                { value: 'medium', label: 'Med' },
                { value: 'high', label: 'High' },
              ]}
              icon={<SlidersHorizontal className="w-4 h-4 text-[var(--icon-orange)]" />}
              onChange={(v) => setMotionIntensity(v)}
            />
          )}

          {activeModel?.supportsPromptStrength && !isCodeEngine && (
            <IconSlider
              label="Guidance"
              value={promptStrength}
              min={1}
              max={15}
              step={0.5}
              icon={<SlidersHorizontal className="w-4 h-4 text-[var(--icon-pink)]" />}
              onChange={(v) => setPromptStrength(v)}
            />
          )}

          {/* Camera & Style */}
          <div className="rounded-[10px] bg-[var(--surface-container)] border border-[var(--outline-variant)]/70 p-3 space-y-2.5">
            {activeModel?.supportsCameraMovement && (
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-[var(--icon-blue)] shrink-0" />
                <select
                  value={cameraMovement}
                  onChange={(e) => setCameraMovement(e.target.value)}
                  aria-label="Camera movement"
                  className="flex-1 rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-2 py-1.5 text-xs text-[var(--on-surface)] focus:border-[var(--primary)] focus:outline-none"
                >
                  {CAMERA_OPTIONS.map((cam) => (
                    <option key={cam} value={cam}>
                      {cam}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeModel?.supportsVisualStyle && (
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-[var(--icon-pink)] shrink-0" />
                <select
                  value={visualStyle}
                  onChange={(e) => setVisualStyle(e.target.value)}
                  aria-label="Visual style"
                  className="flex-1 rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-2 py-1.5 text-xs text-[var(--on-surface)] focus:border-[var(--primary)] focus:outline-none"
                >
                  {STYLE_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeModel?.supportsLoop && (
              <label className="flex items-center justify-between cursor-pointer pt-0.5">
                <span className="text-xs font-medium text-[var(--on-surface)]">Seamless Loop</span>
                <input
                  type="checkbox"
                  checked={loop}
                  onChange={(e) => setLoop(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--primary-container)]"
                />
              </label>
            )}
          </div>

          {submitError && (
            <div className="rounded-[8px] border border-[var(--error)]/40 bg-[var(--error-container)]/40 px-3 py-2 text-xs text-[var(--error)] space-y-1.5">
              <div>{submitError}</div>
              {/api key|api vault/i.test(submitError) && (
                <button
                  type="button"
                  onClick={onNavigateApiProviders}
                  className="text-[11px] font-semibold text-[var(--primary)] hover:underline"
                >
                  Open API Vault →
                </button>
              )}
            </div>
          )}

          <div className="pt-1 flex items-center gap-2">
            <button
              type="button"
              onClick={handleClearForm}
              disabled={submitting || isProceduralRendering}
              className="shrink-0 rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] hover:bg-[var(--surface-container-high)] disabled:opacity-50 px-4 py-2.5 text-xs font-medium text-[var(--on-surface)] transition-colors duration-120"
            >
              Clear
            </button>
            <button
              type="submit"
              disabled={submitting || !prompt.trim()}
              className="min-w-0 flex-1 flex items-center justify-center gap-2 rounded-[8px] bg-[var(--primary-container)] hover:bg-[var(--brand-emerald-bright)] disabled:opacity-50 px-4 py-2.5 text-xs font-semibold text-[var(--on-primary-container)] transition-colors duration-120 whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                {submitting
                  ? 'Rendering...'
                  : isCodeEngine
                    ? 'Generate MP4'
                    : batchMode
                      ? `Generate ${batchRatios.length}`
                      : 'Generate'}
              </span>
            </button>
          </div>
        </div>
      </aside>
    </form>
  );
};
