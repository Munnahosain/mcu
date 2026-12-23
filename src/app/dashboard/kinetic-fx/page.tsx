"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import StudioWorkspace from "@/components/studio/StudioWorkspace";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import { IconButton, SliderRow } from "@/components/ui/SettingsKit";
import { ArrowLeftRight, Copy, Download, Film, ImagePlus, Pause, Play, RotateCcw, Shuffle, Sparkles, Trash2 } from "@/components/ui/kit-icons";
import { EFFECTS, EFFECT_MAP, FAMILIES } from "@/lib/kineticFx/effects";
import { DEFAULT_LOOK, FxRenderer, Look } from "@/lib/kineticFx/renderer";
import { designFor, renderDesign, scaleToLong, clampSide, MAX_SIDE, MIN_SIDE, SIZE_PRESETS } from "@/lib/auraForge/render";
import { copyImage, downloadBlob, encodeGif, encodeVideo, svgToImage, videoSupported } from "@/lib/auraForge/export";
import { Chip, CommitNumber, Divider, Group, OutlineButton, PrimaryButton, Select } from "../aura-forge/parts";

type Tab = "source" | "effect" | "settings" | "look" | "output";
type Format = "png" | "jpg" | "webp" | "gif" | "mp4" | "webm";
type Source = { kind: "sample" | "image" | "video"; id: string; name: string; w: number; h: number };

const SAMPLES = [
  { id: "p01", name: "Satin" },
  { id: "p05", name: "Ember" },
  { id: "p16", name: "Lines" },
  { id: "p20", name: "Grain" },
  { id: "p25", name: "Reeded" },
  { id: "p29", name: "Dunes" },
  { id: "p12", name: "Planet" },
  { id: "p36", name: "Orbit" },
];
const isMotion = (f: Format) => f === "gif" || f === "mp4" || f === "webm";
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const TAU = Math.PI * 2;

const defaultsOf = (id: string) => EFFECT_MAP[id].params.map((p) => p.def);

export default function KineticFxPage() {
  const [tab, setTab] = useState<Tab>("source");
  const [effectId, setEffectId] = useState("ripple");
  const [paramMap, setParamMap] = useState<Record<string, number[]>>({});
  const [look, setLook] = useState<Look>({ ...DEFAULT_LOOK });
  const [loop, setLoop] = useState(6);
  const [playing, setPlaying] = useState(true);
  const [source, setSource] = useState<Source>({ kind: "sample", id: "p01", name: "Satin", w: 1600, h: 900 });
  const [dims, setDims] = useState({ w: 1280, h: 720 });
  const [family, setFamily] = useState("all");
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [format, setFormat] = useState<Format>("mp4");
  const [fps, setFps] = useState(30);
  const [longSide, setLongSide] = useState(1280);
  const [quality, setQuality] = useState(92);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<FxRenderer | null>(null);
  const mediaRef = useRef<HTMLImageElement | HTMLCanvasElement | HTMLVideoElement | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const cancelRef = useRef(false);
  const startRef = useRef(0);
  const pausedAtRef = useRef(0);
  const liveRef = useRef({ params: [] as number[], look, loop, playing, seed: 7 });
  const sourceCache = useRef<Record<string, HTMLImageElement>>({});
  const urlRef = useRef<string | null>(null);

  const canVideo = typeof window !== "undefined" && videoSupported();
  const effect = EFFECT_MAP[effectId];
  const params = paramMap[effectId] ?? defaultsOf(effectId);
  const note = (text: string, error = false) => setStatus({ text, error });

  useEffect(() => {
    liveRef.current = { ...liveRef.current, params, look, loop, playing };
  }, [params, look, loop, playing]);
  useEffect(() => {
    if (!status) return;
    const t = window.setTimeout(() => setStatus(null), status.error ? 7000 : 3500);
    return () => window.clearTimeout(t);
  }, [status]);

  /* ----------------------------------------------------------- sources */
  const loadSample = useCallback(async (id: string) => {
    if (!sourceCache.current[id]) {
      const svg = renderDesign(designFor(id, 4242), 1600, 900);
      sourceCache.current[id] = await svgToImage(svg);
    }
    return sourceCache.current[id];
  }, []);

  const applySource = useCallback((media: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement, meta: Source) => {
    mediaRef.current = media;
    const r = rendererRef.current;
    if (r) r.setSource(media, meta.w, meta.h);
    setSource(meta);
  }, []);

  const chooseSample = useCallback(async (id: string, name: string) => {
    try {
      const img = await loadSample(id);
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
      }
      applySource(img, { kind: "sample", id, name, w: 1600, h: 900 });
    } catch {
      note("Could not load the sample", true);
    }
  }, [applySource, loadSample]);

  const loadFile = useCallback(async (file: File) => {
    const url = URL.createObjectURL(file);
    try {
      if (file.type.startsWith("video/")) {
        const video = document.createElement("video");
        video.src = url;
        video.loop = true;
        video.muted = true;
        video.playsInline = true;
        video.crossOrigin = "anonymous";
        await new Promise<void>((resolve, reject) => {
          video.onloadeddata = () => resolve();
          video.onerror = () => reject(new Error("This video format is not supported by your browser."));
        });
        await video.play().catch(() => undefined);
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = url;
        applySource(video, { kind: "video", id: file.name, name: file.name, w: video.videoWidth, h: video.videoHeight });
        setDims(scaleToLong(video.videoWidth, video.videoHeight, 1280));
      } else if (file.type.startsWith("image/")) {
        const img = new Image();
        img.src = url;
        await img.decode();
        let media: HTMLImageElement | HTMLCanvasElement = img;
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (Math.max(w, h) > 4096) {
          const k = 4096 / Math.max(w, h);
          const c = document.createElement("canvas");
          c.width = Math.round(w * k);
          c.height = Math.round(h * k);
          c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
          media = c;
          w = c.width;
          h = c.height;
        }
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = url;
        applySource(media, { kind: "image", id: file.name, name: file.name, w, h });
        setDims(scaleToLong(w, h, 1280));
      } else {
        URL.revokeObjectURL(url);
        note("Choose an image or a video file", true);
      }
    } catch (error) {
      URL.revokeObjectURL(url);
      note((error as Error).message || "Could not open this file", true);
    }
  }, [applySource]);

  /* ----------------------------------------------------------- renderer */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: FxRenderer;
    try {
      renderer = new FxRenderer(canvas);
    } catch (error) {
      note((error as Error).message, true);
      return;
    }
    rendererRef.current = renderer;
    try {
      renderer.setEffect("ripple");
    } catch (error) {
      note((error as Error).message, true);
    }
    let raf = 0;
    let dead = false;
    startRef.current = performance.now();
    const tick = (now: number) => {
      if (dead) return;
      const live = liveRef.current;
      const media = mediaRef.current;
      if (media instanceof HTMLVideoElement && media.readyState >= 2) renderer.setSource(media, media.videoWidth, media.videoHeight);
      const elapsed = live.playing ? (now - startRef.current) / 1000 : pausedAtRef.current;
      if (live.playing) pausedAtRef.current = elapsed;
      const phase = ((elapsed % live.loop) / live.loop) * TAU;
      renderer.render(phase, live.params, live.look, live.seed);
      raf = requestAnimationFrame(tick);
    };
    chooseSample("p01", "Satin").then(() => {
      if (dead) return;
      raf = requestAnimationFrame(tick);
    });
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [chooseSample]);

  // Keep the paused clock continuous when toggling play.
  useEffect(() => {
    if (playing) startRef.current = performance.now() - pausedAtRef.current * 1000;
  }, [playing]);

  useEffect(() => {
    const r = rendererRef.current;
    if (!r) return;
    try {
      r.setEffect(effectId);
    } catch (error) {
      note((error as Error).message, true);
    }
  }, [effectId]);

  // Preview resolution follows the output aspect ratio.
  useEffect(() => {
    const r = rendererRef.current;
    if (!r) return;
    const s = scaleToLong(dims.w, dims.h, 1280);
    r.resize(s.w, s.h);
  }, [dims, source]);

  // Effect thumbnails for the current source.
  const thumbKey = `${source.kind}:${source.id}`;
  useEffect(() => {
    if (tab !== "effect") return;
    const media = mediaRef.current;
    if (!media) return;
    let cancelled = false;
    const run = async () => {
      const c = document.createElement("canvas");
      c.width = 240;
      c.height = 135;
      let r: FxRenderer | null = null;
      try {
        r = new FxRenderer(c, true);
        r.setSource(media, source.w, source.h);
        const next: Record<string, string> = {};
        for (const e of EFFECTS) {
          if (cancelled) break;
          r.setEffect(e.id);
          r.render(1.35, defaultsOf(e.id), DEFAULT_LOOK, 3);
          next[e.id] = c.toDataURL("image/jpeg", 0.7);
          await new Promise((res) => setTimeout(res, 0));
        }
        if (!cancelled) setThumbs(next);
      } catch {
        /* thumbnails are optional */
      } finally {
        r?.dispose();
      }
    };
    run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab === "effect", thumbKey]);

  /* ------------------------------------------------------------ editing */
  const setParam = (i: number, v: number) => setParamMap((m) => {
    const cur = [...(m[effectId] ?? defaultsOf(effectId))];
    cur[i] = v;
    return { ...m, [effectId]: cur };
  });
  const resetParams = () => setParamMap((m) => ({ ...m, [effectId]: defaultsOf(effectId) }));
  const randomizeParams = () => setParamMap((m) => ({
    ...m,
    [effectId]: effect.params.map((p) => {
      const val = p.min + (p.max - p.min) * (0.15 + Math.random() * 0.7);
      return Math.round(val / p.step) * p.step;
    }),
  }));
  const randomEffect = () => {
    const pick = EFFECTS[Math.floor(Math.random() * EFFECTS.length)];
    setEffectId(pick.id);
    setParamMap((m) => ({
      ...m,
      [pick.id]: pick.params.map((p) => Math.round((p.min + (p.max - p.min) * (0.2 + Math.random() * 0.6)) / p.step) * p.step),
    }));
  };
  const restart = () => {
    startRef.current = performance.now();
    pausedAtRef.current = 0;
    const m = mediaRef.current;
    if (m instanceof HTMLVideoElement) m.currentTime = 0;
  };
  const setL = (patch: Partial<Look>) => setLook((l) => ({ ...l, ...patch }));

  /* ------------------------------------------------------------- export */
  const fileBase = `${slug(effect.name)}-${slug(source.name).slice(0, 24)}`;

  const withExporter = async (w: number, h: number, job: (r: FxRenderer, canvas: HTMLCanvasElement) => Promise<void>) => {
    const media = mediaRef.current;
    if (!media) throw new Error("Choose a source first.");
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const r = new FxRenderer(canvas, true);
    try {
      r.setEffect(effectId);
      r.setSource(media, source.w, source.h);
      await job(r, canvas);
    } finally {
      r.dispose();
    }
  };

  const run = async (job: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    cancelRef.current = false;
    try {
      await job();
    } catch (error) {
      if ((error as Error).message !== "Cancelled") note((error as Error).message || "Export failed", true);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const snapshotBlob = async (type: "image/png" | "image/jpeg" | "image/webp") => {
    const s = { w: clampSide(dims.w), h: clampSide(dims.h) };
    let blob: Blob | null = null;
    const phase = ((pausedAtRef.current % loop) / loop) * TAU;
    await withExporter(Math.min(s.w, 8192), Math.min(s.h, 8192), async (r, canvas) => {
      r.render(phase, params, look, 7);
      blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, type, quality / 100));
    });
    if (!blob) throw new Error("Could not create the image. Try a smaller size.");
    return blob as Blob;
  };

  const exportStill = () => run(async () => {
    const type = format === "jpg" ? "image/jpeg" : format === "webp" ? "image/webp" : "image/png";
    downloadBlob(await snapshotBlob(type), `${fileBase}.${format}`);
    note(`Saved ${fileBase}.${format}`);
  });

  const copyFrame = () => run(async () => {
    await copyImage(await snapshotBlob("image/png"));
    note("Copied to clipboard");
  });

  const exportMotion = (fmt: Format = format) => run(async () => {
    const isGif = fmt === "gif";
    const size = scaleToLong(dims.w, dims.h, isGif ? Math.min(longSide, 640) : longSide);
    const useFps = isGif ? Math.min(fps, 20) : fps;
    const total = Math.min(isGif ? 120 : 1800, Math.max(2, Math.round(loop * useFps)));
    const video = mediaRef.current instanceof HTMLVideoElement ? mediaRef.current : null;
    const wasPlaying = playing;
    if (video) video.pause();
    setPlaying(false);
    setProgress({ done: 0, total });
    try {
      await withExporter(size.w - (size.w % 2), size.h - (size.h % 2), async (r, canvas) => {
        const seek = async (i: number) => {
          if (!video || !isFinite(video.duration) || video.duration <= 0) return;
          const target = (i / useFps) % video.duration;
          await new Promise<void>((resolve) => {
            const done = () => resolve();
            video.addEventListener("seeked", done, { once: true });
            video.currentTime = target;
            window.setTimeout(done, 800);
          });
          r.setSource(video, video.videoWidth, video.videoHeight);
        };
        const frame = async (i: number) => {
          await seek(i);
          r.render((i / total) * TAU, params, look, 7);
        };
        if (isGif) {
          const flat = document.createElement("canvas");
          flat.width = canvas.width;
          flat.height = canvas.height;
          const ctx = flat.getContext("2d", { willReadFrequently: true });
          if (!ctx) throw new Error("Canvas is not available.");
          const frames: ImageData[] = [];
          for (let i = 0; i < total; i += 1) {
            if (cancelRef.current) throw new Error("Cancelled");
            await frame(i);
            ctx.drawImage(canvas, 0, 0);
            frames.push(ctx.getImageData(0, 0, flat.width, flat.height));
            setProgress({ done: i + 1, total });
            await new Promise((res) => setTimeout(res, 0));
          }
          downloadBlob(encodeGif(frames, flat.width, flat.height, 1000 / (total / loop)), `${fileBase}.gif`);
        } else {
          const blob = await encodeVideo({
            format: fmt as "mp4" | "webm",
            w: canvas.width,
            h: canvas.height,
            fps: total / loop,
            frames: total,
            shouldCancel: () => cancelRef.current,
            onProgress: (done) => setProgress({ done, total }),
            draw: async (i) => {
              await frame(i);
              return canvas;
            },
          });
          downloadBlob(blob, `${fileBase}.${fmt}`);
        }
      });
    } finally {
      if (video) video.play().catch(() => undefined);
      setPlaying(wasPlaying);
    }
    note(`Saved ${fileBase}.${fmt}`);
  });

  const download = () => (isMotion(format) ? exportMotion(format) : exportStill());

  /* -------------------------------------------------------------- layout */
  const visible = useMemo(() => EFFECTS.filter((e) => family === "all" || e.family === family), [family]);
  const matchSource = () => setDims(scaleToLong(source.w, source.h, Math.max(dims.w, dims.h)));
  const presetValue = SIZE_PRESETS.find((p) => p.w === dims.w && p.h === dims.h)?.id ?? "custom";
  const motionLabel = isMotion(format);

  return (
    <StudioWorkspace
      badge={<span className="studio-chip">{effect.name}</span>}
      centerActions={
        <>
          <IconButton label={playing ? "Pause" : "Play"} onClick={() => setPlaying((p) => !p)}>{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</IconButton>
          <IconButton label="Restart" onClick={restart}><RotateCcw className="h-4 w-4" /></IconButton>
          <IconButton label="Random effect" onClick={randomEffect}><Shuffle className="h-4 w-4" /></IconButton>
        </>
      }
      exportOptions={[
        { label: "Download PNG", onClick: () => { void run(async () => { downloadBlob(await snapshotBlob("image/png"), `${fileBase}.png`); }); } },
        { label: "Copy frame", onClick: copyFrame },
        { label: "Download GIF", onClick: () => { void exportMotion("gif"); } },
        ...(canVideo ? [{ label: "Download MP4", onClick: () => { void exportMotion("mp4"); } }] : []),
      ]}
      isExporting={busy}
      hudLeft={<span className="studio-chip studio-mono">{dims.w} × {dims.h}</span>}
      inspectorChip="Kinetic FX"
      inspector={
        <div className="space-y-4 p-4">
          <div className="space-y-2">
            <button type="button" onClick={randomizeParams} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-[15px] font-bold text-[var(--brand-ink,#071b17)] transition hover:brightness-105">
              <Sparkles className="h-4 w-4" /> Randomize
            </button>
          </div>

          <SegmentedToggle<Tab>
            ariaLabel="Settings group"
            columns={5}
            value={tab}
            onChange={setTab}
            options={[
              { id: "source", label: "Source" },
              { id: "effect", label: "Effect" },
              { id: "settings", label: "Settings" },
              { id: "look", label: "Look" },
              { id: "output", label: "Output" },
            ]}
          />

          {tab === "source" && (
            <div className="space-y-4">
              <input ref={fileInput} type="file" accept="image/*,video/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void loadFile(f); e.target.value = ""; }} />
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files?.[0]; if (f) void loadFile(f); }}
                className={`flex h-28 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed text-[13px] font-medium transition-colors ${dragOver ? "border-primary bg-[var(--hover-bg)] text-foreground" : "border-[var(--card-border)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)]"}`}
              >
                <ImagePlus className="h-5 w-5" />
                Upload image or video
              </button>
              {source.kind !== "sample" && (
                <div className="flex items-center gap-3 rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] p-2.5">
                  <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">{source.name}</span>
                  <span className="font-mono text-[12px] text-[var(--text-muted)]">{source.w}×{source.h}</span>
                  <IconButton label="Remove file" onClick={() => void chooseSample("p01", "Satin")}><Trash2 className="h-4 w-4" /></IconButton>
                </div>
              )}
              <Group label="Samples">
                <div className="grid grid-cols-2 gap-2">
                  {SAMPLES.map((s) => (
                    <button key={s.id} type="button" onClick={() => void chooseSample(s.id, s.name)} aria-pressed={source.kind === "sample" && source.id === s.id} className={`h-10 rounded-xl border text-[13px] font-medium transition-colors ${source.kind === "sample" && source.id === s.id ? "border-primary bg-[var(--hover-bg)] text-foreground" : "border-[var(--card-border)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)]"}`}>
                      {s.name}
                    </button>
                  ))}
                </div>
              </Group>
            </div>
          )}

          {tab === "effect" && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                <Chip active={family === "all"} onClick={() => setFamily("all")}>All {EFFECTS.length}</Chip>
                {FAMILIES.map((f) => (
                  <Chip key={f} active={family === f} onClick={() => setFamily(f)}>{f}</Chip>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {visible.map((e) => (
                  <button key={e.id} type="button" onClick={() => { setEffectId(e.id); setTab("settings"); }} aria-pressed={effectId === e.id} className={`overflow-hidden rounded-xl border text-left ${effectId === e.id ? "border-primary ring-2 ring-primary/40" : "border-[var(--card-border)]"}`}>
                    <div className="aspect-video w-full bg-[var(--input-bg)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {thumbs[e.id] && <img src={thumbs[e.id]} alt="" className="h-full w-full object-cover" draggable={false} />}
                    </div>
                    <div className="truncate px-2 py-1.5 text-[12.5px] font-medium text-foreground">{e.name}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === "settings" && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-semibold text-foreground">{effect.name}</span>
                <div className="flex items-center gap-1.5">
                  <IconButton label="Random values" onClick={randomizeParams}><Shuffle className="h-4 w-4" /></IconButton>
                  <IconButton label="Reset values" onClick={resetParams}><RotateCcw className="h-4 w-4" /></IconButton>
                </div>
              </div>
              {effect.params.map((p, i) => (
                <SliderRow key={`${effectId}${p.key}`} label={p.label} value={params[i]} min={p.min} max={p.max} step={p.step} onChange={(v) => setParam(i, v)} />
              ))}
              <Divider title="Loop" />
              <SliderRow label="Loop length" value={loop} min={2} max={20} step={1} unit="s" onChange={setLoop} />
            </div>
          )}

          {tab === "look" && (
            <div className="space-y-5">
              <SliderRow label="Effect strength" value={Math.round(look.mix * 100)} min={0} max={100} step={1} unit="%" onChange={(v) => setL({ mix: v / 100 })} />
              <SliderRow label="Brightness" value={Math.round(look.bright * 100)} min={50} max={150} step={1} unit="%" onChange={(v) => setL({ bright: v / 100 })} />
              <SliderRow label="Contrast" value={Math.round(look.contrast * 100)} min={50} max={150} step={1} unit="%" onChange={(v) => setL({ contrast: v / 100 })} />
              <SliderRow label="Saturation" value={Math.round(look.sat * 100)} min={0} max={200} step={1} unit="%" onChange={(v) => setL({ sat: v / 100 })} />
              <SliderRow label="Film grain" value={Math.round(look.grain * 100)} min={0} max={100} step={1} onChange={(v) => setL({ grain: v / 100 })} />
              <SliderRow label="Vignette" value={Math.round(look.vig * 100)} min={0} max={100} step={1} onChange={(v) => setL({ vig: v / 100 })} />
              <OutlineButton onClick={() => setLook({ ...DEFAULT_LOOK })}><RotateCcw className="h-4 w-4" />Reset look</OutlineButton>
            </div>
          )}

          {tab === "output" && (
            <div className="space-y-5">
              <Group label="Size">
                <div className="flex items-center gap-2">
                  <CommitNumber key={`w${dims.w}`} label="Width" prefix="W" value={dims.w} min={MIN_SIDE} max={MAX_SIDE} onCommit={(w) => setDims((d) => ({ ...d, w: clampSide(w) }))} />
                  <IconButton label="Swap width and height" onClick={() => setDims((d) => ({ w: d.h, h: d.w }))}><ArrowLeftRight className="h-4 w-4" /></IconButton>
                  <CommitNumber key={`h${dims.h}`} label="Height" prefix="H" value={dims.h} min={MIN_SIDE} max={MAX_SIDE} onCommit={(h) => setDims((d) => ({ ...d, h: clampSide(h) }))} />
                </div>
                <Select<string> label="Size preset" value={presetValue} onChange={(id) => { const p = SIZE_PRESETS.find((x) => x.id === id); if (p) setDims({ w: p.w, h: p.h }); }} options={[{ id: "custom", label: "Custom size" }, ...SIZE_PRESETS.map((p) => ({ id: p.id, label: `${p.label}  ${p.w}×${p.h}` }))]} />
                <OutlineButton onClick={matchSource}>Match source ratio</OutlineButton>
              </Group>
              <Group label="Format">
                <SegmentedToggle<Format>
                  ariaLabel="File format"
                  columns={3}
                  value={format}
                  onChange={setFormat}
                  options={[
                    { id: "mp4", label: "MP4" },
                    { id: "webm", label: "WebM" },
                    { id: "gif", label: "GIF" },
                    { id: "png", label: "PNG" },
                    { id: "jpg", label: "JPG" },
                    { id: "webp", label: "WebP" },
                  ].filter((o) => canVideo || (o.id !== "mp4" && o.id !== "webm")) as { id: Format; label: string }[]}
                />
              </Group>
              {motionLabel ? (
                <>
                  <Group label="Size (long side)">
                    <SegmentedToggle<string> ariaLabel="Video size" columns={4} value={String(longSide)} onChange={(v) => setLongSide(Number(v))} options={[{ id: "480", label: "480" }, { id: "720", label: "720" }, { id: "1280", label: "1280" }, { id: "1920", label: "1920" }]} />
                  </Group>
                  <Group label="Frame rate">
                    <SegmentedToggle<string> ariaLabel="Frame rate" columns={3} value={String(fps)} onChange={(v) => setFps(Number(v))} options={[{ id: "15", label: "15" }, { id: "24", label: "24" }, { id: "30", label: "30" }]} />
                  </Group>
                  <SliderRow label="Loop length" value={loop} min={2} max={20} step={1} unit="s" onChange={setLoop} />
                </>
              ) : (
                format !== "png" && <SliderRow label="Quality" value={quality} min={40} max={100} step={1} unit="%" onChange={setQuality} />
              )}
              <PrimaryButton onClick={download} disabled={busy}>
                {motionLabel ? <Film className="h-4 w-4" /> : <Download className="h-4 w-4" />}{busy ? "Exporting..." : `Download ${format.toUpperCase()}`}
              </PrimaryButton>
              <OutlineButton onClick={copyFrame} disabled={busy}><Copy className="h-4 w-4" />Copy current frame</OutlineButton>
            </div>
          )}

          {(progress || status) && (
            <div role="status" aria-live="polite" className={`rounded-xl border px-3 py-2 text-[13px] ${status?.error ? "border-red-500/50 text-red-400" : "border-[var(--card-border)] text-[var(--text-secondary)]"}`}>
              {progress ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span>Rendering {progress.done} / {progress.total}</span>
                    <button type="button" onClick={() => { cancelRef.current = true; }} className="text-[var(--text-muted)] hover:text-foreground">Cancel</button>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[var(--hover-bg)]"><div className="h-full bg-primary transition-all" style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} /></div>
                </div>
              ) : (
                status?.text
              )}
            </div>
          )}
        </div>
      }
      canvas={
        <div
          className="flex h-full w-full items-center justify-center p-6"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) void loadFile(f); }}
        >
          <canvas ref={canvasRef} aria-label={`${effect.name} preview`} className="max-h-full max-w-full rounded-xl object-contain shadow-2xl" />
        </div>
      }
    />
  );
}
