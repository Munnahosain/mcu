"use client";

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Download, Film, Loader2, Play, RefreshCw, Settings2, Sparkles } from '@/components/ui/icon-compat';
import { getActiveProvider, getProviderModels } from '@/lib/ai-settings';
import { ensureAccessToken } from '@/lib/auth';
import { convertVideoToMp4 } from '@/components/SvgMotionStudio/exportEngine';
import { recordProceduralVideoToWebM, renderFrameAtT, resolveOutputDimensions } from './setTEngine';
import type { AspectRatio, BackdropArchetype, EffectTemplateId, ProceduralParams } from './types';

const effectOptions: Array<{ id: EffectTemplateId; label: string }> = [
  { id: 'volumetric_backdrop', label: 'Atmospheric backdrop' }, { id: 'neon_pulse', label: 'Neon pulse' },
  { id: 'particles_coalesce', label: 'Particle assembly' }, { id: 'liquid_fill', label: 'Liquid flow' },
  { id: 'chromatic_split', label: 'Prism shift' }, { id: 'fade_in', label: 'Clean reveal' },
];

type Plan = { palette: string[]; background: string; secondaryBackground: string; effect: EffectTemplateId; archetype: BackdropArchetype; camera: ProceduralParams['cameraDrift'] };
type StockMetadata = { title: string; description: string; category: string; keywords: string[] };
const viewBox = { x: 0, y: 0, width: 1280, height: 720 };

function makeParams(plan: Plan, durationSec: number, effect: EffectTemplateId, loop: boolean): ProceduralParams {
  const palette = plan.palette as ProceduralParams['palette'];
  const random = new Uint32Array(1);
  crypto.getRandomValues(random);
  return {
    effect, durationSec, strokeWidth: 4, hatchGap: 12, hatchAngleDeg: 38, fillAngleDeg: random[0] % 360,
    staggerRatio: 0.34, drawPhaseRatio: 0.58, glowIntensity: 0.72, particleDensity: 112,
    motionCurve: loop ? 'linearLoop' : 'easeInOutCubic', cameraDrift: plan.camera,
    backgroundStyle: { mode: 'volumetric_mesh', bgPrimary: plan.background, bgSecondary: plan.secondaryBackground, accentColor: palette[0], secondaryColor: palette[1], grainAmount: 0.035 },
    palette, backdropArchetype: plan.archetype, variationSeed: random[0],
    variationMutation: { hueShiftDeg: random[0] % 32, angleOffsetDeg: random[0] % 50, phaseOffset: (random[0] % 100) / 100, scaleJitter: 1, frequencyScale: 1 },
  };
}

export default function VideoStudio() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [prompt, setPrompt] = useState('Cinematic waves of luminous teal and gold flowing through a deep ocean atmosphere');
  const [style, setStyle] = useState('Cinematic');
  const [provider, setProvider] = useState(() => getActiveProvider());
  const [duration, setDuration] = useState(6);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [effect, setEffect] = useState<EffectTemplateId>('volumetric_backdrop');
  const [loop, setLoop] = useState(true);
  const [params, setParams] = useState<ProceduralParams | null>(null);
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [downloadName, setDownloadName] = useState('mcustock-video.mp4');
  const [metadata, setMetadata] = useState<StockMetadata | null>(null);
  const [metadataBusy, setMetadataBusy] = useState(false);

  const providerModel = getProviderModels()[provider];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let frame = 0;
    let raf = 0;
    const animate = (now: number) => {
      const t = ((now / 1000) % (params?.durationSec ?? 6)) / (params?.durationSec ?? 6);
      if (params) renderFrameAtT(ctx, canvas.width, canvas.height, t, params, [], viewBox);
      else {
        const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
        gradient.addColorStop(0, '#071c21'); gradient.addColorStop(1, '#112c29');
        ctx.fillStyle = gradient; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = 'rgba(54,220,178,.16)';
        for (let i = 0; i < 18; i++) { const x = (i * 137 + now * .018) % canvas.width; const y = (i * 79 + now * .01) % canvas.height; ctx.beginPath(); ctx.arc(x, y, 12 + i % 24, 0, Math.PI * 2); ctx.fill(); }
      }
      frame++; raf = requestAnimationFrame(animate);
    };
    canvas.width = 1280; canvas.height = 720; raf = requestAnimationFrame(animate);
    return () => { cancelAnimationFrame(raf); void frame; };
  }, [params]);

  useEffect(() => () => { if (videoUrl) URL.revokeObjectURL(videoUrl); }, [videoUrl]);

  async function generate() {
    if (!prompt.trim()) { setError('Write a scene prompt first.'); return; }
    setError(''); setVideoUrl(''); setStage('Planning the motion with your selected API…');
    try {
      const response = await fetch('/api/video-studio/plan', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, style, provider, model: providerModel }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Video planning failed.');
      const nextParams = makeParams(data.plan as Plan, duration, effect === 'volumetric_backdrop' ? data.plan.effect : effect, loop);
      setParams(nextParams);
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const canvas = canvasRef.current;
      if (!canvas) throw new Error('The video canvas could not be started.');
      const { width, height } = resolveOutputDimensions(aspectRatio, '720p');
      setStage('Rendering video frames…');
      const ratioViewBox = { x: 0, y: 0, width, height };
      const webm = await recordProceduralVideoToWebM({ canvas, width, height, params: nextParams, shapes: [], viewBox: ratioViewBox, fps: 24, onProgress: (n, total) => setStage(`Rendering frames ${n} / ${total}…`) });
      setStage('Encoding MP4…');
      const mp4 = await convertVideoToMp4(webm, 24, (percent) => setStage(`Encoding MP4 ${percent}%…`));
      const url = URL.createObjectURL(mp4);
      setVideoUrl(url);
      setDownloadName(`mcustock-${nextParams.effect}-${Date.now()}.mp4`);
      setStage('Your video is ready.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Video generation failed.');
      setStage('');
    }
  }

  async function generateMetadata() {
    if (!videoUrl) return;
    setMetadataBusy(true); setError('');
    try {
      const video = document.createElement('video');
      video.src = videoUrl; video.muted = true; video.preload = 'auto';
      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => resolve();
        video.onerror = () => reject(new Error('Could not read the generated video for metadata.'));
      });
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        await new Promise<void>((resolve, reject) => {
          video.onloadeddata = () => resolve();
          video.onerror = () => reject(new Error('Could not read the generated video frames.'));
        });
      }
      const sheet = document.createElement('canvas');
      sheet.width = 1024; sheet.height = 576;
      const ctx = sheet.getContext('2d');
      if (!ctx) throw new Error('Could not prepare video frames.');
      const durationSec = Number.isFinite(video.duration) ? video.duration : 6;
      for (let index = 0; index < 4; index++) {
        const time = Math.min(Math.max(0, durationSec - 0.05), durationSec * index / 4);
        if (Math.abs(video.currentTime - time) > 0.01) {
          await new Promise<void>((resolve, reject) => {
            video.onseeked = () => resolve();
            video.onerror = () => reject(new Error('Could not read a video frame.'));
            video.currentTime = time;
          });
        }
        const scale = Math.min(512 / video.videoWidth, 288 / video.videoHeight);
        const frameWidth = video.videoWidth * scale;
        const frameHeight = video.videoHeight * scale;
        const x = (index % 2) * 512 + (512 - frameWidth) / 2;
        const y = Math.floor(index / 2) * 288 + (288 - frameHeight) / 2;
        ctx.fillStyle = '#111'; ctx.fillRect((index % 2) * 512, Math.floor(index / 2) * 288, 512, 288);
        ctx.drawImage(video, x, y, frameWidth, frameHeight);
      }
      const imageBlob = await new Promise<Blob>((resolve, reject) => sheet.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not prepare the video frames.')), 'image/jpeg', 0.88));
      const form = new FormData();
      form.append('image', new File([imageBlob], 'video-contact-sheet.jpg', { type: 'image/jpeg' }));
      form.append('contentType', 'video'); form.append('provider', provider); form.append('model', providerModel || ''); form.append('platform', 'Adobe Stock'); form.append('keywordsCount', '49');
      const token = await ensureAccessToken();
      const response = await fetch('/api/generate', { method: 'POST', body: form, credentials: 'include', headers: token ? { Authorization: `Bearer ${token}` } : {} });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Metadata generation failed.');
      setMetadata(data.metadata as StockMetadata);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not generate stock metadata.');
    } finally { setMetadataBusy(false); }
  }

  return <div className="mx-auto w-full max-w-[1500px] space-y-5 p-3 pb-10 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-foreground/10 pb-4">
      <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary"><Film className="h-5 w-5" /></span><div><h1 className="text-lg font-semibold">Video Generation Studio</h1><p className="text-xs text-foreground/55">Create animated stock videos with your existing MCUSTOCK AI provider.</p></div></div>
      <Link href="/dashboard/settings" className="inline-flex items-center gap-2 rounded-lg border border-foreground/10 px-3 py-2 text-xs font-medium text-foreground/70 hover:bg-foreground/5"><Settings2 className="h-4 w-4" /> API Settings</Link>
    </div>

    <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,.8fr)]">
      <section className="min-w-0 space-y-4 rounded-2xl border border-foreground/10 bg-foreground/[0.025] p-3 sm:p-5">
        <div className={`relative mx-auto max-h-[70vh] overflow-hidden rounded-xl border border-foreground/10 bg-[#071412] ${aspectRatio === '9:16' ? 'aspect-[9/16] w-auto h-[min(70vh,720px)]' : aspectRatio === '1:1' ? 'aspect-square w-full max-w-[720px]' : aspectRatio === '4:3' ? 'aspect-[4/3] w-full' : 'aspect-video w-full'}`}>
          <canvas ref={canvasRef} className="block h-full w-full object-contain" aria-label="Animated video preview" />
          <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full border border-white/10 bg-black/50 px-3 py-1.5 text-[10px] text-white/80 backdrop-blur"><Play className="h-3 w-3 text-primary" /> Preview · {aspectRatio} · 720p</div>
        </div>
        {videoUrl ? <div className="space-y-3"><video src={videoUrl} controls playsInline loop className="max-h-[480px] w-full rounded-xl bg-black" /><div className="flex flex-wrap gap-2"><a href={videoUrl} download={downloadName} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-xs font-bold text-white"><Download className="h-4 w-4" /> Download MP4</a><button type="button" onClick={() => void generateMetadata()} disabled={metadataBusy} className="inline-flex items-center gap-2 rounded-lg border border-foreground/15 px-4 py-2.5 text-xs font-semibold hover:bg-foreground/5 disabled:opacity-60">{metadataBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Generate stock metadata</button></div>
          {metadata ? <div className="space-y-2 rounded-xl border border-foreground/10 bg-background/40 p-3"><p className="text-sm font-semibold">{metadata.title}</p><p className="text-xs leading-relaxed text-foreground/65">{metadata.description}</p><p className="text-[10px] font-medium text-primary">{metadata.category}</p><div className="flex flex-wrap gap-1">{metadata.keywords.map((word, index) => <span key={`${word}-${index}`} className="rounded-full border border-foreground/10 px-2 py-1 text-[10px] text-foreground/65">{word}</span>)}</div></div> : null}
        </div> : null}
        {stage ? <p className="flex items-center gap-2 text-xs text-primary/90">{stage === 'Your video is ready.' ? <Sparkles className="h-4 w-4" /> : <Loader2 className="h-4 w-4 animate-spin" />}{stage}</p> : null}
        {error ? <p role="alert" className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-300">{error}</p> : null}
      </section>

      <section className="space-y-4 rounded-2xl border border-foreground/10 bg-foreground/[0.025] p-4 sm:p-5">
        <div><label htmlFor="video-prompt" className="mb-2 block text-xs font-semibold">Describe your video</label><textarea id="video-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={5} maxLength={1200} placeholder="Describe motion, lighting, colors, and mood…" className="w-full resize-y rounded-xl border border-foreground/10 bg-background/70 p-3 text-sm outline-none focus:border-primary/50"/><p className="mt-1 text-right text-[10px] text-foreground/45">{prompt.length}/1200</p></div>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs font-medium">AI provider<select value={provider} onChange={(e) => setProvider(e.target.value)} className="mt-1.5 w-full rounded-lg border border-foreground/10 bg-background px-2.5 py-2 text-xs">{['Google Gemini','Groq','OpenRouter','OpenAI','Mistral AI'].map((name) => <option key={name}>{name}</option>)}</select></label>
          <label className="text-xs font-medium">Visual style<select value={style} onChange={(e) => setStyle(e.target.value)} className="mt-1.5 w-full rounded-lg border border-foreground/10 bg-background px-2.5 py-2 text-xs">{['Cinematic','Abstract','Nature','Technology','Luxury','Minimal'].map((name) => <option key={name}>{name}</option>)}</select></label>
          <label className="text-xs font-medium">Motion template<select value={effect} onChange={(e) => setEffect(e.target.value as EffectTemplateId)} className="mt-1.5 w-full rounded-lg border border-foreground/10 bg-background px-2.5 py-2 text-xs">{effectOptions.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}</select></label>
          <label className="text-xs font-medium">Duration<select value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="mt-1.5 w-full rounded-lg border border-foreground/10 bg-background px-2.5 py-2 text-xs"><option value={4}>4 seconds</option><option value={6}>6 seconds</option><option value={8}>8 seconds</option></select></label>
          <label className="col-span-2 text-xs font-medium">Aspect ratio<select value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value as AspectRatio)} className="mt-1.5 w-full rounded-lg border border-foreground/10 bg-background px-2.5 py-2 text-xs"><option value="16:9">16:9 Landscape</option><option value="9:16">9:16 Portrait</option><option value="1:1">1:1 Square</option><option value="4:3">4:3 Classic</option></select></label>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground/75"><input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} className="accent-primary" /> Seamless loop</label>
        <button type="button" onClick={() => void generate()} disabled={Boolean(stage && stage !== 'Your video is ready.')} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white shadow-lg shadow-primary/10 transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60"><Sparkles className="h-4 w-4" /> Generate video</button>
        <button type="button" onClick={() => { setParams(null); setVideoUrl(''); setMetadata(null); setStage(''); setError(''); }} className="flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs text-foreground/60 hover:bg-foreground/5"><RefreshCw className="h-3.5 w-3.5" /> Reset workspace</button>
        <p className="text-[10px] leading-relaxed text-foreground/45">Uses the API key and provider selected in MCUSTOCK Settings for motion planning. Video frames are rendered in your browser; no Veo or external video-generation API is used.</p>
      </section>
    </div>
  </div>;
}
