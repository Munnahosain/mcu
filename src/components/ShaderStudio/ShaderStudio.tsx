"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  Film,
  ImagePlus,
  Layers3,
  LoaderCircle,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "@/components/ui/icon-compat";
import { ShaderEngine } from "./ShaderEngine";
import {
  createDefaultStack,
  createShaderEffect,
  EFFECT_DEFINITIONS,
  getEffectDefinition,
  type ShaderEffect,
  type ShaderEffectType,
  type ShaderStack,
} from "./types";

const STORAGE_KEY = "mcustock_shader_stack_v1";

function isShaderStack(value: unknown): value is ShaderStack {
  if (!value || typeof value !== "object") return false;
  const stack = value as Partial<ShaderStack>;
  if (stack.version !== 1 || !Array.isArray(stack.effects)) return false;
  return stack.effects.every((effect) => {
    if (!effect || typeof effect !== "object") return false;
    const candidate = effect as Partial<ShaderEffect>;
    return (
      typeof candidate.id === "string" &&
      typeof candidate.name === "string" &&
      typeof candidate.enabled === "boolean" &&
      typeof candidate.params === "object" &&
      EFFECT_DEFINITIONS.some((definition) => definition.type === candidate.type)
    );
  });
}

function readStoredStack() {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  const parsed: unknown = JSON.parse(raw);
  if (!isShaderStack(parsed)) throw new Error("Saved shader project is not valid.");
  return parsed;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function formatTime(seconds: number) {
  const whole = Math.max(0, seconds);
  return `${whole.toFixed(1)}s`;
}

function supportedMp4Mime() {
  if (typeof MediaRecorder === "undefined") return null;
  return ["video/mp4;codecs=avc1", "video/mp4"].find((mime) =>
    MediaRecorder.isTypeSupported(mime),
  ) ?? null;
}

export default function ShaderStudio() {
  const [stack, setStack] = useState(createDefaultStack);
  const [activeEffectId, setActiveEffectId] = useState(() => stack.effects[0]?.id ?? "");
  const [playing, setPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [mediaName, setMediaName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const engineRef = useRef<ShaderEngine | null>(null);
  const stackRef = useRef(stack);
  const playingRef = useRef(playing);
  const timeRef = useRef(0);
  const durationRef = useRef(stack.duration);

  const activeEffect = useMemo(
    () => stack.effects.find((effect) => effect.id === activeEffectId) ?? stack.effects[0],
    [activeEffectId, stack.effects],
  );
  const activeDefinition = activeEffect ? getEffectDefinition(activeEffect.type) : null;

  useEffect(() => {
    stackRef.current = stack;
    durationRef.current = stack.duration;
  }, [stack]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    try {
      const stored = readStoredStack();
      if (stored) {
        queueMicrotask(() => {
          setStack(stored);
          setActiveEffectId(stored.effects[0]?.id ?? "");
        });
      }
    } catch (cause) {
      queueMicrotask(() => {
        setError(cause instanceof Error ? cause.message : "Saved shader project could not be loaded.");
      });
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let animationFrame = 0;
    let lastFrame = performance.now();
    let lastUiUpdate = 0;
    let engine: ShaderEngine;

    try {
      engine = new ShaderEngine(canvas);
      engine.initialize(stack.width, stack.height);
      engineRef.current = engine;
    } catch (cause) {
      queueMicrotask(() => {
        setError(cause instanceof Error ? cause.message : "Shader renderer could not start.");
      });
      return;
    }

    const tick = (now: number) => {
      const delta = Math.min(0.1, (now - lastFrame) / 1000);
      lastFrame = now;
      if (playingRef.current) {
        timeRef.current = (timeRef.current + delta) % durationRef.current;
      }
      engine.renderFrame(stackRef.current, timeRef.current);
      if (now - lastUiUpdate > 120) {
        setCurrentTime(timeRef.current);
        lastUiUpdate = now;
      }
      animationFrame = requestAnimationFrame(tick);
    };

    animationFrame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(animationFrame);
      engine.dispose();
      engineRef.current = null;
    };
  }, [stack.width, stack.height]);

  const addEffect = (type: ShaderEffectType) => {
    const effect = createShaderEffect(type);
    setStack((previous) => ({ ...previous, effects: [...previous.effects, effect] }));
    setActiveEffectId(effect.id);
    setError(null);
  };

  const updateParam = (key: string, value: number) => {
    if (!activeEffect) return;
    setStack((previous) => ({
      ...previous,
      effects: previous.effects.map((effect) =>
        effect.id === activeEffect.id ? { ...effect, params: { ...effect.params, [key]: value } } : effect,
      ),
    }));
  };

  const toggleEffect = (id: string) => {
    setStack((previous) => ({
      ...previous,
      effects: previous.effects.map((effect) =>
        effect.id === id ? { ...effect, enabled: !effect.enabled } : effect,
      ),
    }));
  };

  const removeEffect = (id: string) => {
    const effects = stack.effects.filter((effect) => effect.id !== id);
    setStack((previous) => ({ ...previous, effects }));
    if (activeEffectId === id) setActiveEffectId(effects[0]?.id ?? "");
  };

  const moveEffect = (id: string, direction: -1 | 1) => {
    setStack((previous) => {
      const index = previous.effects.findIndex((effect) => effect.id === id);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= previous.effects.length) return previous;
      const effects = [...previous.effects];
      [effects[index], effects[nextIndex]] = [effects[nextIndex], effects[index]];
      return { ...previous, effects };
    });
  };

  const applyPreset = () => {
    const preset = createDefaultStack();
    setStack(preset);
    setActiveEffectId(preset.effects[0]?.id ?? "");
    timeRef.current = 0;
    setCurrentTime(0);
    setNotice("Gradient Plating preset applied.");
  };

  const saveProject = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stack));
      setError(null);
      setNotice("Shader project saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Shader project could not be saved.");
    }
  };

  const loadProject = () => {
    try {
      const stored = readStoredStack();
      if (!stored) {
        setError("No saved shader project exists.");
        return;
      }
      setStack(stored);
      setActiveEffectId(stored.effects[0]?.id ?? "");
      setError(null);
      setNotice("Saved shader project loaded.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Shader project could not be loaded.");
    }
  };

  const uploadMedia = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Choose an image file for the shader source.");
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      try {
        engineRef.current?.setSourceImage(bitmap);
      } finally {
        bitmap.close();
      }
      setMediaName(file.name);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Image could not be loaded.");
    }
  };

  const resetMedia = () => {
    engineRef.current?.resetSource();
    setMediaName("");
  };

  const exportPng = async () => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine) return;
    try {
      setExporting(true);
      engine.renderFrame(stackRef.current, timeRef.current);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((value) => {
          if (value) resolve(value);
          else reject(new Error("PNG frame could not be created."));
        }, "image/png");
      });
      downloadBlob(blob, `shader-frame-${Date.now()}.png`);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "PNG export failed.");
    } finally {
      setExporting(false);
    }
  };

  const exportMp4 = async () => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    const mimeType = supportedMp4Mime();
    if (!canvas || !engine || !mimeType) {
      setError("MP4 export is not supported by this browser.");
      return;
    }

    try {
      setExporting(true);
      const stream = canvas.captureStream(stack.fps);
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(stream, { mimeType });
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onerror = () => setError("Video encoding failed.");
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        if (chunks.length) {
          downloadBlob(new Blob(chunks, { type: mimeType }), `shader-video-${Date.now()}.mp4`);
        }
        setExporting(false);
      };

      recorder.start(100);
      const startedAt = performance.now();
      const renderExportFrame = (now: number) => {
        const elapsed = (now - startedAt) / 1000;
        engine.renderFrame(stackRef.current, elapsed);
        if (elapsed < stack.duration) {
          requestAnimationFrame(renderExportFrame);
        } else {
          recorder.stop();
        }
      };
      requestAnimationFrame(renderExportFrame);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "MP4 export failed.");
      setExporting(false);
    }
  };

  return (
    <section className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--card-bg)] text-[var(--s-on-surface)]">
      <header className="flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--s-outline-variant)] px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--s-surface-container)]">
            <Layers3 className="h-5 w-5 text-[var(--primary)]" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-[14px] font-semibold">Shader Studio</h1>
            <p className="truncate text-[11px] text-[var(--s-on-surface-variant)]">GPU effect stack · 1280×720</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={saveProject} className="studio-hbtn hidden sm:inline-flex" title="Save project">
            <Save className="h-4 w-4" />
            Save
          </button>
          <button type="button" onClick={loadProject} className="studio-hbtn hidden sm:inline-flex" title="Load project">
            <RotateCcw className="h-4 w-4" />
            Load
          </button>
          <button type="button" onClick={exportPng} disabled={exporting} className="studio-hbtn" data-studio-export>
            <Download className="h-4 w-4" />
            PNG
          </button>
          <button type="button" onClick={exportMp4} disabled={exporting} className="studio-btn-primary">
            {exporting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Film className="h-4 w-4" />}
            MP4
          </button>
        </div>
      </header>

      {(error || notice) ? (
        <div
          role={error ? "alert" : "status"}
          className={`mx-3 mt-3 flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-[12px] ${
            error
              ? "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-300"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {error ? <AlertCircle className="h-4 w-4 shrink-0" /> : <Save className="h-4 w-4 shrink-0" />}
          <span className="min-w-0 flex-1">{error ?? notice}</span>
          <button type="button" onClick={() => { setError(null); setNotice(null); }} className="text-[11px] font-semibold opacity-70 hover:opacity-100">
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto p-3 lg:grid-cols-[250px_minmax(0,1fr)_285px] lg:overflow-hidden">
        <aside className="flex min-h-0 flex-col gap-3 lg:overflow-y-auto">
          <section className="rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-container-low)] p-3">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[12px] font-semibold">Media Pool</h2>
              {mediaName ? (
                <button type="button" onClick={resetMedia} className="text-[11px] font-semibold text-[var(--primary)]">
                  Reset
                </button>
              ) : null}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void uploadMedia(file);
                event.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center gap-3 rounded-lg border border-dashed border-[var(--s-outline)] px-3 py-3 text-left hover:bg-[var(--s-surface-container)]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--s-surface-container-high)]">
                <ImagePlus className="h-5 w-5 text-[var(--primary)]" />
              </span>
              <span className="min-w-0">
                <span className="block text-[12px] font-semibold">Upload image</span>
                <span className="block truncate text-[10px] text-[var(--s-on-surface-variant)]">{mediaName || "PNG, JPG, or WebP"}</span>
              </span>
            </button>
          </section>

          <section className="flex min-h-0 flex-1 flex-col rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-container-low)] p-3">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[12px] font-semibold">Effect Stack</h2>
              <span className="text-[10px] text-[var(--s-on-surface-variant)]">{stack.effects.length} effects</span>
            </div>
            <div className="no-scrollbar flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
              {stack.effects.length ? stack.effects.map((effect, index) => (
                <div
                  key={effect.id}
                  className={`group flex items-center gap-1 rounded-lg border px-2 py-1.5 ${
                    activeEffectId === effect.id
                      ? "border-[var(--primary)] bg-[var(--s-surface-container-high)]"
                      : "border-transparent hover:border-[var(--s-outline-variant)]"
                  }`}
                >
                  <button type="button" onClick={() => setActiveEffectId(effect.id)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-[11px] font-semibold">{index + 1}. {effect.name}</span>
                    <span className="block text-[9px] text-[var(--s-on-surface-variant)]">{effect.enabled ? "Enabled" : "Disabled"}</span>
                  </button>
                  <button type="button" onClick={() => toggleEffect(effect.id)} aria-label={effect.enabled ? "Disable effect" : "Enable effect"} className="studio-icon-btn h-7 w-7">
                    {effect.enabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                  <button type="button" onClick={() => moveEffect(effect.id, -1)} disabled={index === 0} aria-label="Move effect up" className="studio-icon-btn h-7 w-7 disabled:opacity-30">
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => moveEffect(effect.id, 1)} disabled={index === stack.effects.length - 1} aria-label="Move effect down" className="studio-icon-btn h-7 w-7 disabled:opacity-30">
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => removeEffect(effect.id)} aria-label="Remove effect" className="studio-icon-btn h-7 w-7 text-red-500">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )) : (
                <p className="py-8 text-center text-[11px] text-[var(--s-on-surface-variant)]">Add an effect to start the stack.</p>
              )}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-1.5">
              {EFFECT_DEFINITIONS.map((definition) => (
                <button key={definition.type} type="button" onClick={() => addEffect(definition.type)} className="studio-hbtn justify-center !px-2 text-[10px]">
                  <Plus className="h-3.5 w-3.5" />
                  {definition.name.replace("Displace: ", "").replace("Blur: ", "")}
                </button>
              ))}
            </div>
          </section>

          <button type="button" onClick={applyPreset} className="studio-hbtn w-full justify-center">
            <RotateCcw className="h-4 w-4" />
            Apply Gradient Plating preset
          </button>
        </aside>

        <main className="flex min-h-[480px] min-w-0 flex-col rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-container-low)] p-3 lg:min-h-0">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-[12px] font-semibold">Preview</h2>
              <p className="text-[10px] text-[var(--s-on-surface-variant)]">Live WebGL2 render</p>
            </div>
            <span className="studio-chip">{stack.fps} FPS</span>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-lg bg-black">
            <canvas ref={canvasRef} className="h-auto max-h-full w-full max-w-full object-contain" aria-label="Shader preview" />
          </div>
          <div className="mt-3 flex items-center gap-3">
            <button type="button" onClick={() => setPlaying((value) => !value)} aria-label={playing ? "Pause preview" : "Play preview"} className="studio-icon-btn h-9 w-9">
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={stack.duration}
              step={0.01}
              value={currentTime}
              onChange={(event) => {
                const next = Number(event.target.value);
                timeRef.current = next;
                setCurrentTime(next);
              }}
              className="min-w-0 flex-1 accent-[var(--primary)]"
              aria-label="Timeline position"
            />
            <span className="w-14 text-right text-[10px] tabular-nums text-[var(--s-on-surface-variant)]">{formatTime(currentTime)} / {formatTime(stack.duration)}</span>
          </div>
        </main>

        <aside className="min-h-0 rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-container-low)] p-3 lg:overflow-y-auto">
          {activeEffect && activeDefinition ? (
            <>
              <div className="mb-4">
                <h2 className="text-[12px] font-semibold">{activeDefinition.name}</h2>
                <p className="mt-1 text-[10px] leading-4 text-[var(--s-on-surface-variant)]">{activeDefinition.description}</p>
              </div>
              <div className="space-y-4">
                {activeDefinition.controls.map((control) => {
                  const value = activeEffect.params[control.key] ?? control.defaultValue;
                  return (
                    <label key={control.key} className="block">
                      <span className="mb-1.5 flex items-center justify-between text-[10px]">
                        <span className="font-semibold">{control.label}</span>
                        <span className="tabular-nums text-[var(--s-on-surface-variant)]">{value.toFixed(control.step < 0.1 ? 2 : 1)}</span>
                      </span>
                      <input
                        type="range"
                        min={control.min}
                        max={control.max}
                        step={control.step}
                        value={value}
                        onChange={(event) => updateParam(control.key, Number(event.target.value))}
                        className="w-full accent-[var(--primary)]"
                      />
                    </label>
                  );
                })}
              </div>
              <button type="button" onClick={() => setStack((previous) => ({
                ...previous,
                effects: previous.effects.map((effect) =>
                  effect.id === activeEffect.id
                    ? {
                        ...effect,
                        params: Object.fromEntries(activeDefinition.controls.map((control) => [control.key, control.defaultValue])),
                      }
                    : effect,
                ),
              }))} className="studio-hbtn mt-5 w-full justify-center">
                <RotateCcw className="h-4 w-4" />
                Reset effect
              </button>
            </>
          ) : (
            <div className="flex h-full min-h-48 flex-col items-center justify-center text-center">
              <Upload className="mb-3 h-6 w-6 text-[var(--s-on-surface-variant)]" />
              <p className="text-[12px] font-semibold">Select an effect</p>
              <p className="mt-1 max-w-52 text-[10px] leading-4 text-[var(--s-on-surface-variant)]">Choose an effect from the stack to edit its parameters.</p>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
