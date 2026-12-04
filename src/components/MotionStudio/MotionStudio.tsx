'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clapperboard, Download, FolderOpen, LoaderCircle, Pause, Play, Save, Sparkles, Upload, WandSparkles,
} from '@/components/ui/icon-compat';
import { AI_DEFAULT_MODELS, AI_PROVIDERS } from '@/lib/ai-models';
import { getActiveProvider, getProviderModels } from '@/lib/ai-settings';
import { convertVideoToMp4, downloadFile } from '@/components/SvgMotionStudio/exportEngine';

type MotionAsset = { name: string; data: string };
type StudioProject = { version: 1; prompt: string; html: string; duration: number; fps: number; resolution: string; format: string; assets: MotionAsset[]; backgroundVideo?: { name: string; data: string }; music?: { name: string; data: string }; brand: { enabled: boolean; primary: string; secondary: string; font: string } };
type MotionProvider = keyof typeof AI_PROVIDERS;

const promptTemplates = [
  { name: 'Neon title', prompt: 'A 5-second neon title that says OPEN SOURCE with a precise glitch reveal and a glowing line sweep on a dark background.' },
  { name: 'Lower third', prompt: 'A clean lower-third name tag: name “Your Name”, role “Your Role”, slides in from the left, transparent background.' },
  { name: 'Logo reveal', prompt: 'Reveal the logo in assets/logo.png with a polished light sweep, subtle particles and a dark background.' },
  { name: 'Subtitle pop', prompt: 'Karaoke-style subtitle that reveals one word at a time, white text with a bright mint highlight, transparent background.' },
  { name: 'Counter', prompt: 'A premium number counter animating from 0 to 10,000 with the label Subscribers and a clean gradient background.' },
  { name: 'Subscribe CTA', prompt: 'A polished subscribe button animation with a gentle bell ring and cursor click, transparent background.' },
];
const resolutions = [
  { id: '1080p', label: '1080p', width: 1920, height: 1080 },
  { id: '2k', label: '2K', width: 2560, height: 1440 },
  { id: '4k', label: '4K', width: 3840, height: 2160 },
];

function fileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

function inlineAssets(html: string, assets: MotionAsset[]) {
  return assets.reduce((result, asset) => result.split(`assets/${asset.name}`).join(asset.data), html);
}

function addPreviewBridge(html: string) {
  const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'self' https://cdnjs.cloudflare.com; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; media-src data: blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">`;
  const bridge = `<script src="/motion-studio/html-to-image.js"><\/script><script>(function(){addEventListener('message',async function(event){var data=event.data;if(!data||data.type!=='mcu-motion-capture')return;try{if(typeof window.seek==='function')window.seek(data.time);else document.getAnimations().forEach(function(animation){animation.pause();animation.currentTime=data.time*1000});await new Promise(function(resolve){requestAnimationFrame(function(){requestAnimationFrame(resolve)})});if(!window.htmlToImage)throw new Error('Frame renderer did not load');var canvas=await window.htmlToImage.toCanvas(document.documentElement,{width:1280,height:720,pixelRatio:1,skipAutoScale:true});parent.postMessage({type:'mcu-motion-frame',id:data.id,image:canvas.toDataURL('image/png')},'*')}catch(error){parent.postMessage({type:'mcu-motion-frame-error',id:data.id,error:String(error&&error.message||error)},'*')}})})();<\/script>`;
  const secured = /<head[^>]*>/i.test(html) ? html.replace(/<head([^>]*)>/i, `<head$1>${policy}`) : `${policy}${html}`;
  return /<\/body\s*>/i.test(secured) ? secured.replace(/<\/body\s*>/i, `${bridge}</body>`) : `${secured}${bridge}`;
}

function downloadJson(value: unknown, filename: string) {
  downloadFile(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }), filename, 'application/json');
}

export default function MotionStudio() {
  const [mode, setMode] = useState<'prompt' | 'presets'>('prompt');
  const [provider, setProvider] = useState<MotionProvider>('Groq');
  const [model, setModel] = useState(AI_DEFAULT_MODELS.Groq);
  const [prompt, setPrompt] = useState('');
  const [duration, setDuration] = useState(5);
  const [fps, setFps] = useState(30);
  const [resolution, setResolution] = useState('1080p');
  const [format, setFormat] = useState<'mp4' | 'webm'>('mp4');
  const [html, setHtml] = useState('');
  const [assets, setAssets] = useState<MotionAsset[]>([]);
  const [backgroundVideo, setBackgroundVideo] = useState<File | null>(null);
  const [music, setMusic] = useState<File | null>(null);
  const [brandEnabled, setBrandEnabled] = useState(false);
  const [brandPrimary, setBrandPrimary] = useState('#16c784');
  const [brandSecondary, setBrandSecondary] = useState('#4f8cff');
  const [brandFont, setBrandFont] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState<'generate' | 'render' | null>(null);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('Ready for a new motion scene');
  const [projectName, setProjectName] = useState('Untitled motion');
  const [modelLabel, setModelLabel] = useState('');
  const [presetEngine, setPresetEngine] = useState('');
  const previewRef = useRef<HTMLIFrameElement>(null);
  const presetRef = useRef<HTMLIFrameElement>(null);
  const loadRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const playClock = useRef<number | null>(null);
  const lastTick = useRef(0);

  const models = AI_PROVIDERS[provider] || [];
  const selectedResolution = resolutions.find((item) => item.id === resolution) || resolutions[0];
  const previewDocument = useMemo(() => html ? addPreviewBridge(inlineAssets(html, assets)) : '', [html, assets]);

  const syncAiSettings = useCallback(() => {
    const active = getActiveProvider() as MotionProvider;
    const nextProvider = AI_PROVIDERS[active] ? active : 'Groq';
    setProvider(nextProvider);
    setModel(getProviderModels()[nextProvider] || AI_DEFAULT_MODELS[nextProvider]);
  }, []);

  useEffect(() => {
    syncAiSettings();
    window.addEventListener('mcustock-ai-settings-changed', syncAiSettings);
    window.addEventListener('storage', syncAiSettings);
    return () => {
      window.removeEventListener('mcustock-ai-settings-changed', syncAiSettings);
      window.removeEventListener('storage', syncAiSettings);
    };
  }, [syncAiSettings]);

  useEffect(() => {
    void fetch('/motion-studio/engine.js').then((response) => {
      if (!response.ok) throw new Error('Preset engine is unavailable.');
      return response.text();
    }).then(setPresetEngine).catch((error) => setStatus(error instanceof Error ? error.message : 'Preset engine is unavailable.'));
  }, []);

  const sendTheme = useCallback(() => {
    const frame = presetRef.current?.contentWindow;
    if (!frame) return;
    const css = getComputedStyle(document.documentElement);
    const token = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    frame.postMessage({ type: 'mcu-motion-theme', engine: presetEngine, theme: {
      bg: token('--main-bg', '#0f1014'), panel: token('--card-bg', '#17181e'), panel2: token('--input-bg', '#202229'),
      border: token('--card-border', 'rgba(255,255,255,.08)'), text: token('--foreground', '#eef1f4'), muted: token('--text-secondary', '#a8b1c4'),
      primary: token('--primary', '#16c784'), secondary: token('--secondary', '#4f8cff'),
    } }, '*');
  }, [presetEngine]);

  useEffect(() => {
    sendTheme();
    const observer = new MutationObserver(sendTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme-palette', 'data-theme-palette-dark', 'data-theme-palette-light'] });
    return () => observer.disconnect();
  }, [sendTheme]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source === presetRef.current?.contentWindow && event.data?.type === 'ams-scene' && typeof event.data.html === 'string') {
        setHtml(event.data.html);
        setDuration(Math.max(1, Math.min(60, Number(event.data.duration) || 5)));
        setCurrentTime(0);
        setStatus('Preset scene is ready · open AI Prompt to preview and render');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    if (!previewRef.current || !html) return;
    previewRef.current.contentWindow?.postMessage({ seek: currentTime }, '*');
  }, [currentTime, html]);

  useEffect(() => {
    if (!playing) {
      if (playClock.current !== null) cancelAnimationFrame(playClock.current);
      playClock.current = null;
      return;
    }
    lastTick.current = performance.now();
    const tick = (now: number) => {
      const delta = (now - lastTick.current) / 1000;
      lastTick.current = now;
      setCurrentTime((value) => value + delta >= duration ? 0 : value + delta);
      playClock.current = requestAnimationFrame(tick);
    };
    playClock.current = requestAnimationFrame(tick);
    return () => { if (playClock.current !== null) cancelAnimationFrame(playClock.current); };
  }, [playing, duration]);

  const addAssets = async (files: FileList | null) => {
    if (!files?.length) return;
    try {
      const incoming = await Promise.all(Array.from(files).filter((file) => file.type.startsWith('image/')).map(async (file) => ({ name: file.name, data: await fileToDataUrl(file) })));
      setAssets((current) => [...current, ...incoming].slice(0, 10));
      setStatus(`${incoming.length} image asset${incoming.length === 1 ? '' : 's'} added`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not add those assets.');
    }
  };

  const generate = async () => {
    if (!prompt.trim()) { setStatus('Describe the scene you want to create first.'); return; }
    setBusy('generate');
    setStatus('Designing your motion scene…');
    try {
      const brand = brandEnabled ? `Brand kit: primary ${brandPrimary}, secondary ${brandSecondary}${brandFont.trim() ? `, font-family ${brandFont.trim()}` : ''}.` : '';
      const response = await fetch('/api/motion-studio/generate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim(), duration, provider, model, assets: assets.map(({ name }) => ({ name })), current: html || undefined, brand }),
      });
      const result = await response.json() as { success?: boolean; html?: string; error?: string; model?: string };
      if (!response.ok || !result.html) throw new Error(result.error || 'Motion generation failed.');
      setHtml(result.html);
      setCurrentTime(0);
      setPlaying(false);
      setModelLabel(result.model || model);
      setStatus('Scene ready · preview, refine, then export');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Motion generation failed.');
    } finally {
      setBusy(null);
    }
  };

  const addCaptureFrame = (time: number, index: number) => new Promise<string>((resolve, reject) => {
    const frameWindow = previewRef.current?.contentWindow;
    if (!frameWindow) { reject(new Error('Preview is not ready yet.')); return; }
    const id = `${Date.now()}-${index}`;
    const timeout = window.setTimeout(() => { window.removeEventListener('message', onMessage); reject(new Error('The scene could not render a frame. Check external assets and retry.')); }, 12_000);
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameWindow || event.data?.id !== id) return;
      window.clearTimeout(timeout);
      window.removeEventListener('message', onMessage);
      if (event.data.type === 'mcu-motion-frame-error') reject(new Error(event.data.error || 'Frame rendering failed.'));
      else if (event.data.type === 'mcu-motion-frame' && typeof event.data.image === 'string') resolve(event.data.image);
    };
    window.addEventListener('message', onMessage);
    frameWindow.postMessage({ type: 'mcu-motion-capture', id, time }, '*');
  });

  const renderVideo = async () => {
    if (!html) { setStatus('Generate a scene or choose a preset before exporting.'); return; }
    if (typeof MediaRecorder === 'undefined' || (!MediaRecorder.isTypeSupported('video/webm;codecs=vp9') && !MediaRecorder.isTypeSupported('video/webm'))) {
      setStatus('This browser cannot record video. Try the current desktop app or Chrome.'); return;
    }
    setPlaying(false);
    setBusy('render');
    setProgress(0);
    setStatus(`Rendering ${resolution} frames… keep this window open`);
    const canvas = document.createElement('canvas');
    canvas.width = selectedResolution.width;
    canvas.height = selectedResolution.height;
    const context = canvas.getContext('2d', { alpha: format === 'webm' });
    if (!context || typeof canvas.captureStream !== 'function') {
      setBusy(null); setStatus('Frame-accurate video export is not supported in this browser.'); return;
    }
    const stream = canvas.captureStream(0);
    const videoTrack = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined;
    if (!videoTrack?.requestFrame) {
      stream.getTracks().forEach((track) => track.stop()); setBusy(null); setStatus('Frame-accurate video export is not supported in this browser.'); return;
    }
    let background: HTMLVideoElement | null = null;
    let backgroundUrl: string | null = null;
    let audioElement: HTMLAudioElement | null = null;
    let audioUrl: string | null = null;
    let audioContext: AudioContext | null = null;
    const chunks: Blob[] = [];
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: resolution === '4k' ? 24_000_000 : 12_000_000 });
    const finished = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => reject(new Error('Video recording failed. Try a lower resolution.'));
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    });
    try {
      if (backgroundVideo) {
        background = document.createElement('video');
        backgroundUrl = URL.createObjectURL(backgroundVideo);
        background.src = backgroundUrl;
        background.loop = true;
        background.muted = true;
        background.playsInline = true;
        await new Promise<void>((resolve, reject) => {
          if (!background) return reject(new Error('Background video is unavailable.'));
          background.onloadedmetadata = () => resolve();
          background.onerror = () => reject(new Error('Background video could not be opened.'));
          background.load();
        });
        await background.play();
      }
      if (music) {
        audioElement = document.createElement('audio');
        audioUrl = URL.createObjectURL(music);
        audioElement.src = audioUrl;
        audioElement.loop = true;
        audioContext = new AudioContext();
        const source = audioContext.createMediaElementSource(audioElement);
        const destination = audioContext.createMediaStreamDestination();
        source.connect(destination);
        await audioContext.resume();
        const audioTrack = destination.stream.getAudioTracks()[0];
        if (audioTrack) stream.addTrack(audioTrack);
      }
      recorder.start(250);
      if (audioElement) await audioElement.play();
      const frames = Math.ceil(duration * fps);
      for (let frame = 0; frame < frames; frame += 1) {
        if (document.visibilityState !== 'visible') throw new Error('Keep this window visible until the export finishes.');
        const imageUrl = await addCaptureFrame(frame / fps, frame);
        const image = await createImageBitmap(await (await fetch(imageUrl)).blob());
        context.clearRect(0, 0, canvas.width, canvas.height);
        if (background && background.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          const scale = Math.max(canvas.width / background.videoWidth, canvas.height / background.videoHeight);
          const width = background.videoWidth * scale;
          const height = background.videoHeight * scale;
          context.drawImage(background, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        image.close();
        videoTrack.requestFrame();
        setProgress(Math.round(((frame + 1) / frames) * 90));
        await new Promise((resolve) => window.setTimeout(resolve, Math.max(8, Math.floor(1000 / fps))));
      }
      recorder.stop();
      let output = await finished;
      if (format === 'mp4') {
        setStatus('Encoding MP4… keep this window open');
        output = await convertVideoToMp4(output, fps, (percent) => setProgress(90 + Math.round(percent * 0.1)));
      }
      const cleanName = projectName.trim().replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '') || 'motion';
      downloadFile(output, `${cleanName}.${format}`, output.type);
      setProgress(100);
      setStatus(`${format.toUpperCase()} export is ready`);
    } catch (error) {
      if (recorder.state === 'recording') recorder.stop();
      setStatus(error instanceof Error ? error.message : 'Video export failed.');
    } finally {
      stream.getTracks().forEach((track) => track.stop());
      audioElement?.pause();
      background?.pause();
      if (audioContext) await audioContext.close().catch(() => undefined);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      if (backgroundUrl) URL.revokeObjectURL(backgroundUrl);
      setBusy(null);
    }
  };

  const saveProject = () => {
    void (async () => {
      const project: StudioProject = {
        version: 1, prompt, html, duration, fps, resolution, format, assets,
        backgroundVideo: backgroundVideo ? { name: backgroundVideo.name, data: await fileToDataUrl(backgroundVideo) } : undefined,
        music: music ? { name: music.name, data: await fileToDataUrl(music) } : undefined,
        brand: { enabled: brandEnabled, primary: brandPrimary, secondary: brandSecondary, font: brandFont },
      };
      downloadJson(project, `${projectName.trim().replace(/[^a-z0-9-_]+/gi, '-') || 'motion-project'}.json`);
      setStatus('Project file saved');
    })().catch((error) => setStatus(error instanceof Error ? error.message : 'Project file could not be saved.'));
  };

  const loadProject = async (file: File) => {
    try {
      const project = JSON.parse(await file.text()) as Partial<StudioProject>;
      if (project.version !== 1) throw new Error('This project file version is not supported.');
      setPrompt(project.prompt || ''); setHtml(project.html || ''); setDuration(Math.max(1, Math.min(60, Number(project.duration) || 5)));
      setFps([24, 30, 60].includes(Number(project.fps)) ? Number(project.fps) : 30);
      setResolution(resolutions.some((option) => option.id === project.resolution) ? project.resolution || '1080p' : '1080p');
      setFormat(project.format === 'webm' ? 'webm' : 'mp4');
      setAssets(Array.isArray(project.assets) ? project.assets.filter((asset) => asset?.name && asset?.data).slice(0, 10) : []);
      setBackgroundVideo(project.backgroundVideo?.data
        ? new File([await (await fetch(project.backgroundVideo.data)).blob()], project.backgroundVideo.name || 'background-video')
        : null);
      setMusic(project.music?.data
        ? new File([await (await fetch(project.music.data)).blob()], project.music.name || 'motion-audio')
        : null);
      setBrandEnabled(Boolean(project.brand?.enabled)); setBrandPrimary(project.brand?.primary || '#16c784'); setBrandSecondary(project.brand?.secondary || '#4f8cff'); setBrandFont(project.brand?.font || '');
      setProjectName(file.name.replace(/\.json$/i, '') || 'Imported motion'); setCurrentTime(0); setStatus('Project loaded');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Project file could not be opened.');
    }
  };

  const exportHtml = () => {
    if (!html) { setStatus('Create a scene before exporting HTML.'); return; }
    const cleanName = projectName.trim().replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '') || 'motion';
    downloadFile(inlineAssets(html, assets), `${cleanName}.html`, 'text/html');
    setStatus('Standalone HTML scene downloaded');
  };

  return (
    <div className="motion-studio-shell flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--main-bg)] text-foreground">
      <input ref={uploadRef} className="hidden" type="file" accept="image/*" multiple onChange={(event) => { void addAssets(event.currentTarget.files); event.currentTarget.value = ''; }} />
      <input ref={loadRef} className="hidden" type="file" accept=".json,application/json" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void loadProject(file); event.currentTarget.value = ''; }} />
      <input ref={videoInputRef} className="hidden" type="file" accept="video/*" onChange={(event) => { setBackgroundVideo(event.currentTarget.files?.[0] || null); event.currentTarget.value = ''; }} />
      <input ref={audioInputRef} className="hidden" type="file" accept="audio/*" onChange={(event) => { setMusic(event.currentTarget.files?.[0] || null); event.currentTarget.value = ''; }} />

      <header className="flex min-h-14 shrink-0 items-center gap-3 border-b border-[var(--card-border)] bg-[var(--card-bg)] px-3 sm:px-5">
        <span className="motion-studio-brandmark"><Clapperboard className="h-[17px] w-[17px]" /></span>
        <div className="min-w-0"><div className="text-sm font-semibold tracking-tight">Motion Studio</div><div className="hidden text-[10px] text-[var(--text-secondary)] sm:block">AI motion design · preview · export</div></div>
        <div className="ml-2 flex h-9 items-center gap-1 rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] p-1">
          <button type="button" onClick={() => setMode('prompt')} className={`h-7 rounded-md px-3 text-xs font-medium transition-colors ${mode === 'prompt' ? 'bg-[var(--card-bg)] text-primary shadow-sm' : 'text-[var(--text-secondary)] hover:text-foreground'}`}><span className="flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5" />AI Prompt</span></button>
          <button type="button" onClick={() => setMode('presets')} className={`h-7 rounded-md px-3 text-xs font-medium transition-colors ${mode === 'presets' ? 'bg-[var(--card-bg)] text-primary shadow-sm' : 'text-[var(--text-secondary)] hover:text-foreground'}`}><span className="flex items-center gap-1.5"><Clapperboard className="h-3.5 w-3.5" />Presets</span></button>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <button type="button" onClick={() => loadRef.current?.click()} title="Open project" className="motion-studio-icon-button"><FolderOpen className="h-4 w-4" /><span className="hidden lg:inline">Open</span></button>
          <button type="button" onClick={saveProject} title="Save project" className="motion-studio-icon-button"><Save className="h-4 w-4" /><span className="hidden lg:inline">Save</span></button>
          <button type="button" onClick={exportHtml} disabled={!html} className="motion-studio-icon-button disabled:cursor-not-allowed disabled:opacity-45"><Download className="h-4 w-4" /><span className="hidden lg:inline">HTML</span></button>
          <button type="button" onClick={() => void renderVideo()} disabled={!html || busy !== null} className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-xs font-semibold text-[var(--brand-ink,#071b17)] shadow-sm transition hover:brightness-105 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45">
            {busy === 'render' ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}{busy === 'render' ? `${progress}%` : 'Render video'}
          </button>
        </div>
      </header>

      {busy === 'render' && <div className="h-0.5 shrink-0 bg-[var(--input-bg)]"><div className="h-full bg-primary transition-[width]" style={{ width: `${progress}%` }} /></div>}

      <div className={`motion-studio-grid flex min-h-0 flex-1 gap-3 overflow-hidden p-3 ${mode === 'presets' ? 'motion-studio-grid-presets' : ''}`}>
        <aside className={`motion-studio-panel min-h-0 overflow-y-auto rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3.5 ${mode === 'presets' ? 'hidden' : ''}`}>
          <div className="mb-4 flex items-center justify-between"><div><div className="text-xs font-semibold">Create a scene</div><div className="mt-0.5 text-[10px] text-[var(--text-secondary)]">Describe the motion. Refine it in place.</div></div><WandSparkles className="h-4 w-4 text-primary" /></div>
          <label className="motion-label" htmlFor="motion-project-name">Project name</label>
          <input id="motion-project-name" className="motion-input" value={projectName} onChange={(event) => setProjectName(event.target.value)} maxLength={60} />

          <div className="my-4 h-px bg-[var(--card-border)]" />
          <div className="mb-2 flex items-center justify-between"><span className="text-[11px] font-semibold">AI settings</span><button type="button" onClick={() => window.open('/dashboard/settings', '_blank')} className="text-[10px] text-primary hover:underline">Manage in Settings</button></div>
          <div className="flex items-center gap-3 rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] px-3 py-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><Sparkles className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1"><span className="block text-[11px] font-semibold">{provider}</span><span className="block truncate text-[9px] text-[var(--text-secondary)]">{models.find((item) => item.id === model)?.label || model}</span></span>
            <span className="shrink-0 rounded-full border border-primary/20 bg-primary/10 px-2 py-1 text-[9px] font-medium text-primary">Settings</span>
          </div>
          <p className="mt-1.5 text-[9px] leading-relaxed text-[var(--text-secondary)]">Motion Studio uses your active provider and saved API keys from MCUSTOCK Settings.</p>

          <label className="motion-label mt-3" htmlFor="motion-template">Starter prompt</label>
          <select id="motion-template" className="motion-input" value="" onChange={(event) => { const item = promptTemplates[Number(event.target.value)]; if (item) setPrompt(item.prompt); }}>
            <option value="">Choose a starting point…</option>{promptTemplates.map((item, index) => <option key={item.name} value={index}>{item.name}</option>)}
          </select>
          <label className="motion-label mt-3" htmlFor="motion-prompt">Motion prompt</label>
          <textarea id="motion-prompt" className="motion-input min-h-28 resize-y leading-relaxed" maxLength={4000} value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="A cinematic title reveal with a slow light sweep and subtle grain…" />
          <div className="mt-1 flex items-center justify-between text-[9px] text-[var(--text-secondary)]"><span>Be specific about timing, color and movement</span><span>{prompt.length}/4000</span></div>

          <button type="button" onClick={() => uploadRef.current?.click()} className="mt-4 flex w-full items-center justify-between rounded-lg border border-dashed border-[var(--card-border)] bg-[var(--input-bg)] px-3 py-2.5 text-left transition hover:border-primary/50">
            <span className="flex items-center gap-2"><Upload className="h-4 w-4 text-primary" /><span><span className="block text-[11px] font-medium">Add image assets</span><span className="text-[9px] text-[var(--text-secondary)]">Logos, artwork · up to 10 files</span></span></span><span className="text-[10px] text-[var(--text-secondary)]">{assets.length}</span>
          </button>
          {assets.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{assets.map((asset, index) => <button key={`${asset.name}-${index}`} type="button" title="Remove image asset" onClick={() => setAssets((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="max-w-full truncate rounded-md border border-[var(--card-border)] bg-[var(--input-bg)] px-2 py-1 text-[9px] text-[var(--text-secondary)] hover:border-primary/50">{asset.name} <span className="ml-1 text-primary">×</span></button>)}</div>}

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => videoInputRef.current?.click()} className="min-w-0 rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] p-2 text-left transition hover:border-primary/50"><span className="block text-[10px] font-medium">Background video</span><span className="mt-0.5 block truncate text-[9px] text-[var(--text-secondary)]">{backgroundVideo?.name || 'Add overlay footage'}</span></button>
            <button type="button" onClick={() => audioInputRef.current?.click()} className="min-w-0 rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] p-2 text-left transition hover:border-primary/50"><span className="block text-[10px] font-medium">Music / voice</span><span className="mt-0.5 block truncate text-[9px] text-[var(--text-secondary)]">{music?.name || 'Add an audio track'}</span></button>
          </div>

          <div className="my-4 h-px bg-[var(--card-border)]" />
          <div className="mb-2 text-[11px] font-semibold">Output settings</div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="motion-label" htmlFor="motion-duration">Duration</label><div className="relative"><input id="motion-duration" className="motion-input pr-9" type="number" min={1} max={60} value={duration} onChange={(event) => setDuration(Math.max(1, Math.min(60, Number(event.target.value) || 1)))} /><span className="pointer-events-none absolute right-3 top-2 text-[10px] text-[var(--text-secondary)]">sec</span></div></div>
            <div><label className="motion-label" htmlFor="motion-fps">Frame rate</label><select id="motion-fps" className="motion-input" value={fps} onChange={(event) => setFps(Number(event.target.value))}><option value={24}>24 FPS</option><option value={30}>30 FPS</option><option value={60}>60 FPS</option></select></div>
            <div><label className="motion-label" htmlFor="motion-resolution">Resolution</label><select id="motion-resolution" className="motion-input" value={resolution} onChange={(event) => setResolution(event.target.value)}>{resolutions.map((item) => <option key={item.id} value={item.id}>{item.label} · {item.width}×{item.height}</option>)}</select></div>
            <div><label className="motion-label" htmlFor="motion-format">Format</label><select id="motion-format" className="motion-input" value={format} onChange={(event) => setFormat(event.target.value as 'mp4' | 'webm')}><option value="mp4">MP4</option><option value="webm">WebM · alpha</option></select></div>
          </div>

          <div className="my-4 h-px bg-[var(--card-border)]" />
          <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium"><input type="checkbox" className="accent-primary" checked={brandEnabled} onChange={(event) => setBrandEnabled(event.target.checked)} />Use brand kit</label>
          {brandEnabled && <div className="mt-2 grid grid-cols-[40px_40px_1fr] items-center gap-2"><input aria-label="Primary brand color" type="color" className="motion-color" value={brandPrimary} onChange={(event) => setBrandPrimary(event.target.value)} /><input aria-label="Secondary brand color" type="color" className="motion-color" value={brandSecondary} onChange={(event) => setBrandSecondary(event.target.value)} /><input className="motion-input" value={brandFont} onChange={(event) => setBrandFont(event.target.value)} placeholder="Brand font" /></div>}

          <button type="button" onClick={() => void generate()} disabled={busy !== null} className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-xs font-bold text-[var(--brand-ink,#071b17)] transition hover:brightness-105 active:translate-y-px disabled:cursor-wait disabled:opacity-60">
            {busy === 'generate' ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{busy === 'generate' ? 'Generating scene…' : html ? 'Generate refinement' : 'Generate motion'}
          </button>
        </aside>

        <section className={`motion-studio-preview-panel flex min-w-0 min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] ${mode === 'presets' ? 'hidden' : ''}`}>
          <div className="flex min-h-11 shrink-0 items-center gap-2 border-b border-[var(--card-border)] px-3 sm:px-4">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" /><span className="text-[11px] font-semibold">Preview</span>
            <span className="truncate text-[10px] text-[var(--text-secondary)]">{modelLabel || `${selectedResolution.width} × ${selectedResolution.height}`}</span>
            {html && <span className="ml-auto truncate text-[10px] text-[var(--text-secondary)]">{projectName}</span>}
          </div>
          <div className="motion-stage-wrap flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3 sm:p-6">
            <div className="motion-stage relative aspect-video w-full max-w-5xl overflow-hidden rounded-lg border border-[var(--card-border)] bg-[#101114] shadow-2xl">
              {html ? <iframe ref={previewRef} key={html} title="Motion scene preview" sandbox="allow-scripts" srcDoc={previewDocument} className="h-full w-full border-0" /> : <div className="motion-empty-scene absolute inset-0 grid place-items-center overflow-hidden"><div className="motion-grid-lines absolute inset-0 opacity-30" /><div className="relative text-center"><div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.04] text-primary shadow-[0_0_55px_rgba(22,199,132,.14)]"><Clapperboard className="h-6 w-6" /></div><div className="text-sm font-semibold text-white">Your canvas is ready</div><div className="mt-1 text-xs text-white/50">Describe a motion or choose a preset to begin</div><div className="mx-auto mt-5 flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[10px] text-white/60"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />1280 × 720 · transparent export available</div></div></div>}
            </div>
          </div>
          <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-2 border-t border-[var(--card-border)] px-3 sm:px-4">
            <button type="button" aria-label={playing ? 'Pause preview' : 'Play preview'} disabled={!html} onClick={() => setPlaying((current) => !current)} className="motion-play-button disabled:opacity-40">{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
            <span className="w-24 font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">{currentTime.toFixed(2)} / {duration.toFixed(2)}s</span>
            <input aria-label="Preview timeline" disabled={!html} type="range" min={0} max={duration} step={0.01} value={Math.min(currentTime, duration)} onChange={(event) => { setPlaying(false); setCurrentTime(Number(event.target.value)); }} className="motion-scrubber min-w-20 flex-1" />
            <button type="button" onClick={() => { setPlaying(false); setCurrentTime(0); }} className="ml-1 h-8 rounded-md border border-[var(--card-border)] px-2.5 text-[10px] text-[var(--text-secondary)] hover:border-primary/50 hover:text-foreground">Reset</button>
          </div>
          <div className="flex min-h-9 shrink-0 items-center border-t border-[var(--card-border)] px-3 sm:px-4"><span className="truncate text-[10px] text-[var(--text-secondary)]" role="status" aria-live="polite">{status}</span><span className="ml-auto shrink-0 pl-2 text-[9px] text-[var(--text-secondary)]">{format.toUpperCase()} · {fps} FPS · {resolution.toUpperCase()}</span></div>
        </section>

        {mode === 'presets' && <section className="motion-studio-presets-panel min-h-0 min-w-0 flex-1 overflow-hidden rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)]"><iframe ref={presetRef} title="One-click motion presets" src="/motion-studio/presets.html" onLoad={sendTheme} sandbox="allow-scripts" className="h-full w-full border-0" /></section>}
      </div>
      <div className="flex min-h-7 shrink-0 items-center gap-2 border-t border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-[9px] text-[var(--text-secondary)]"><span className="h-1.5 w-1.5 rounded-full bg-primary/80" />{busy === 'render' ? 'Rendering frame by frame · keep this workspace open' : busy === 'generate' ? 'AI is building the scene' : 'Workspace ready'}<span className="ml-auto hidden sm:inline">MCUSTOCK Motion Studio</span></div>
    </div>
  );
}
