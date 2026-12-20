"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import StudioWorkspace from "@/components/studio/StudioWorkspace";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import { IconButton, SliderRow, ToggleRow } from "@/components/ui/SettingsKit";
import { Check, Download, Lock, Palette, RefreshCw, Redo2, Sparkles, Undo2 } from "@/components/ui/kit-icons";
import { ENGINES } from "@/lib/auraForge/engines";
import { COMMON_PARAMS, HARMONY_NAMES, makeRng } from "@/lib/auraForge/core";
import { TEMPLATES, TEMPLATE_MAP, defaultsFor, paramsFor } from "@/lib/auraForge/templates";
import { ASPECTS, AspectId, randomizeValues, renderSvg, signature, sizeFor } from "@/lib/auraForge/render";

type Tab = "templates" | "style" | "color" | "effects" | "output";
type Snapshot = { templateId: string; values: Record<string, number>; seed: number };
type Format = "png" | "svg";

const HISTORY_KEY = "mcustock_aura_forge_seen";
const newSeed = () => Math.floor(Math.random() * 2147483647);
const toDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

function loadSeen(): Set<string> {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}
function saveSeen(seen: Set<string>) {
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify([...seen].slice(-800)));
  } catch {
    /* storage can be unavailable */
  }
}

function Thumb({ templateId, index }: { templateId: string; index: number }) {
  const src = useMemo(() => toDataUrl(renderSvg(templateId, defaultsFor(templateId), 1000 + index * 31, "3:2", 360)), [templateId, index]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className="h-full w-full object-cover" draggable={false} loading="lazy" />;
}

export default function AuraForgePage() {
  const first = TEMPLATES[0].id;
  const [state, setState] = useState<Snapshot>(() => ({ templateId: first, values: defaultsFor(first), seed: 20260101 }));
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  const [tab, setTab] = useState<Tab>("templates");
  const [family, setFamily] = useState("all");
  const [aspect, setAspect] = useState<AspectId>("16:9");
  const [format, setFormat] = useState<Format>("png");
  const [longSide, setLongSide] = useState(1920);
  const [lockColors, setLockColors] = useState(false);
  const [lockLayout, setLockLayout] = useState(false);
  const [busy, setBusy] = useState(false);
  const seenRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    seenRef.current = loadSeen();
  }, []);

  const commit = useCallback((next: Snapshot, record = true) => {
    setState((current) => {
      if (record) {
        setHistory((h) => [...h.slice(-49), current]);
        setFuture([]);
      }
      return next;
    });
  }, []);

  const params = useMemo(() => paramsFor(state.templateId), [state.templateId]);
  const engineParams = useMemo(() => params.filter((p) => !COMMON_PARAMS.some((c) => c.key === p.key)), [params]);

  const previewSvg = useMemo(() => renderSvg(state.templateId, state.values, state.seed, aspect, 1600), [state, aspect]);
  const previewUrl = useMemo(() => toDataUrl(previewSvg), [previewSvg]);

  const generate = useCallback(() => {
    // Every Generate picks new settings and a new seed; signatures already used are skipped.
    let next: Snapshot = state;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const seed = lockLayout ? state.seed : newSeed();
      const rnd = makeRng(seed ^ 0x9e3779b1);
      const values = randomizeValues(state.templateId, state.values, rnd, { lockColors, lockLayout });
      next = { templateId: state.templateId, values, seed };
      if (!seenRef.current.has(signature(next.templateId, next.values, next.seed))) break;
    }
    seenRef.current.add(signature(next.templateId, next.values, next.seed));
    saveSeen(seenRef.current);
    commit(next);
  }, [state, lockColors, lockLayout, commit]);

  const shuffleColors = () => {
    const rnd = makeRng(newSeed());
    commit({ ...state, values: randomizeValues(state.templateId, state.values, rnd, { lockLayout: true }) });
  };

  const newLayout = () => commit({ ...state, seed: newSeed() });

  const chooseTemplate = (id: string) => {
    commit({ templateId: id, values: defaultsFor(id), seed: newSeed() });
    setTab("style");
  };

  const setValue = (key: string, value: number) => setState((s) => ({ ...s, values: { ...s.values, [key]: value } }));

  const undo = () => {
    setHistory((h) => {
      if (!h.length) return h;
      const prev = h[h.length - 1];
      setFuture((fu) => [state, ...fu]);
      setState(prev);
      return h.slice(0, -1);
    });
  };
  const redo = () => {
    setFuture((fu) => {
      if (!fu.length) return fu;
      const [nextState, ...rest] = fu;
      setHistory((h) => [...h, state]);
      setState(nextState);
      return rest;
    });
  };

  const download = async () => {
    setBusy(true);
    try {
      const name = `${TEMPLATE_MAP[state.templateId].name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${state.seed % 100000}`;
      const svg = renderSvg(state.templateId, state.values, state.seed, aspect, longSide);
      let blob: Blob;
      if (format === "svg") {
        blob = new Blob([svg], { type: "image/svg+xml" });
      } else {
        const { w, h } = sizeFor(aspect, longSide);
        const img = new Image();
        img.decoding = "sync";
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Could not render the background."));
          img.src = toDataUrl(svg);
        });
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas is not available.");
        ctx.drawImage(img, 0, 0, w, h);
        blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Export failed."))), "image/png"));
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${name}.${format}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (error) {
      console.error(error);
    } finally {
      setBusy(false);
    }
  };

  const visibleTemplates = TEMPLATES.map((t, i) => ({ t, i })).filter(({ t }) => family === "all" || t.engine === family);
  const template = TEMPLATE_MAP[state.templateId];
  const colorParams = COMMON_PARAMS.filter((p) => ["hue", "sat", "light"].includes(p.key));
  const fxParams = COMMON_PARAMS.filter((p) => ["angle", "grain", "vignette"].includes(p.key));

  return (
    <StudioWorkspace
      badge={<span className="studio-chip">{template.name}</span>}
      centerActions={
        <>
          <button type="button" className="studio-btn-primary !h-8 !px-4 !py-1" onClick={generate}>Generate</button>
          <IconButton label="Undo" onClick={undo} disabled={!history.length}><Undo2 className="h-4 w-4" /></IconButton>
          <IconButton label="Redo" onClick={redo} disabled={!future.length}><Redo2 className="h-4 w-4" /></IconButton>
        </>
      }
      exportOptions={[
        { label: `Download ${format.toUpperCase()}`, onClick: download },
      ]}
      isExporting={busy}
      hudLeft={<span className="studio-chip studio-mono">{sizeFor(aspect, longSide).w} × {sizeFor(aspect, longSide).h}</span>}
      inspectorChip="Aura Forge"
      inspector={
        <div className="space-y-4 p-4">
          <div className="space-y-2">
            <button type="button" onClick={generate} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-[15px] font-bold text-[var(--brand-ink,#071b17)] transition hover:brightness-105">
              <Sparkles className="h-4 w-4" /> Generate new
            </button>
            <div className="grid grid-cols-4 gap-1.5">
              <IconButton label="New layout, same colours" onClick={newLayout}><RefreshCw className="h-4 w-4" /></IconButton>
              <IconButton label="Shuffle colours only" onClick={shuffleColors}><Palette className="h-4 w-4" /></IconButton>
              <IconButton label="Keep colours when generating" onClick={() => setLockColors((v) => !v)} active={lockColors}><span className="flex items-center gap-1 text-[12px]"><Lock className="h-3.5 w-3.5" />Colour</span></IconButton>
              <IconButton label="Keep layout when generating" onClick={() => setLockLayout((v) => !v)} active={lockLayout}><span className="flex items-center gap-1 text-[12px]"><Lock className="h-3.5 w-3.5" />Layout</span></IconButton>
            </div>
          </div>

          <SegmentedToggle<Tab>
            ariaLabel="Settings group"
            columns={5}
            value={tab}
            onChange={setTab}
            options={[
              { id: "templates", label: "Templates" },
              { id: "style", label: "Style" },
              { id: "color", label: "Color" },
              { id: "effects", label: "Effects" },
              { id: "output", label: "Output" },
            ]}
          />

          {tab === "templates" && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {[{ id: "all", name: "All" }, ...ENGINES].map((e) => (
                  <button key={e.id} type="button" onClick={() => setFamily(e.id)} aria-pressed={family === e.id} className={`h-8 rounded-lg border px-2.5 text-[12.5px] font-medium ${family === e.id ? "border-[var(--text-muted)] bg-[var(--hover-bg)] text-foreground" : "border-[var(--card-border)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)]"}`}>{e.name}</button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {visibleTemplates.map(({ t, i }) => (
                  <button key={t.id} type="button" onClick={() => chooseTemplate(t.id)} aria-pressed={state.templateId === t.id} className={`group relative overflow-hidden rounded-xl border text-left ${state.templateId === t.id ? "border-primary ring-2 ring-primary/40" : "border-[var(--card-border)]"}`}>
                    <div className="aspect-[3/2] w-full"><Thumb templateId={t.id} index={i} /></div>
                    <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-[12.5px] font-medium text-foreground">
                      <span className="truncate">{t.name}</span>
                      {state.templateId === t.id && <Check className="h-3.5 w-3.5 text-primary" />}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === "style" && (
            <div className="space-y-5">
              {engineParams.map((p) => (
                <SliderRow key={p.key} label={p.label} value={state.values[p.key] ?? p.def} min={p.min} max={p.max} step={p.step} onChange={(value) => setValue(p.key, value)} />
              ))}
            </div>
          )}

          {tab === "color" && (
            <div className="space-y-5">
              <div className="space-y-2">
                <span className="text-[13px] font-medium text-[var(--text-secondary)]">Harmony</span>
                <SegmentedToggle<string>
                  ariaLabel="Colour harmony"
                  columns={3}
                  value={String(Math.round(state.values.harmony))}
                  onChange={(v) => setValue("harmony", Number(v))}
                  options={HARMONY_NAMES.map((name, i) => ({ id: String(i), label: name }))}
                />
              </div>
              {colorParams.map((p) => (
                <SliderRow key={p.key} label={p.label} value={state.values[p.key]} min={p.min} max={p.max} step={p.step} onChange={(value) => setValue(p.key, value)} />
              ))}
            </div>
          )}

          {tab === "effects" && (
            <div className="space-y-5">
              {fxParams.map((p) => (
                <SliderRow key={p.key} label={p.label} value={state.values[p.key]} min={p.min} max={p.max} step={p.step} onChange={(value) => setValue(p.key, value)} />
              ))}
            </div>
          )}

          {tab === "output" && (
            <div className="space-y-5">
              <div className="space-y-2">
                <span className="text-[13px] font-medium text-[var(--text-secondary)]">Size</span>
                <SegmentedToggle<AspectId> ariaLabel="Aspect ratio" columns={5} value={aspect} onChange={setAspect} options={ASPECTS.map((a) => ({ id: a.id, label: a.id }))} />
              </div>
              <div className="space-y-2">
                <span className="text-[13px] font-medium text-[var(--text-secondary)]">Format</span>
                <SegmentedToggle<Format> ariaLabel="File format" columns={2} value={format} onChange={setFormat} options={[{ id: "png", label: "PNG" }, { id: "svg", label: "SVG" }]} />
              </div>
              <div className="space-y-2">
                <span className="text-[13px] font-medium text-[var(--text-secondary)]">Resolution (long side)</span>
                <SegmentedToggle<string> ariaLabel="Resolution" columns={4} value={String(longSide)} onChange={(v) => setLongSide(Number(v))} options={[{ id: "1920", label: "HD" }, { id: "2560", label: "2K" }, { id: "3840", label: "4K" }, { id: "7680", label: "8K" }]} />
              </div>
              <button type="button" onClick={download} disabled={busy} className="h-11 w-full rounded-xl border border-[var(--card-border)] text-[14px] font-semibold text-foreground hover:bg-[var(--hover-bg)] disabled:opacity-50">
                <span className="inline-flex items-center gap-2"><Download className="h-4 w-4" />{busy ? "Exporting..." : `Download ${format.toUpperCase()}`}</span>
              </button>
              <ToggleRow label="Keep colours when generating" checked={lockColors} onChange={setLockColors} />
              <ToggleRow label="Keep layout when generating" checked={lockLayout} onChange={setLockLayout} />
            </div>
          )}
        </div>
      }
      canvas={
        <div className="flex h-full w-full items-center justify-center p-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewUrl} alt={`${template.name} background preview`} className="max-h-full max-w-full rounded-xl object-contain shadow-2xl" draggable={false} />
        </div>
      }
    />
  );
}
