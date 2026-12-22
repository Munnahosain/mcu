"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import StudioWorkspace from "@/components/studio/StudioWorkspace";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import { ColorField, IconButton, SliderRow, TextField, ToggleRow } from "@/components/ui/SettingsKit";
import { ArrowLeftRight, Check, Copy, Download, FileArchive, Film, Lock, Palette, Pause, Play, RefreshCw, Redo2, Save, Send, Shuffle, Sparkles, Trash2, Undo2, Upload, X } from "@/components/ui/kit-icons";
import { usePersistentState } from "@/lib/usePersistentState";
import { idbSet } from "@/lib/safeStorage";
import { ENGINES } from "@/lib/auraForge/engines";
import { COMMON_PARAMS, HARMONY_NAMES, hexToHsl, isHex, makeRng, seedColors } from "@/lib/auraForge/core";
import { PALETTES } from "@/lib/auraForge/palettes";
import { TEMPLATES, TEMPLATE_MAP, paramsFor } from "@/lib/auraForge/templates";
import {
  ASPECTS, AspectId, BLENDS, Blend, Design, LightCfg, FONTS, FontId, MAX_SIDE, MIN_SIDE, MOTIONS, MotionType, SIZE_PRESETS,
  applyPalette, clampSide, createRenderer, designFor, randomizeValues, renderDesign, scaleToLong, signature, sizeFor,
} from "@/lib/auraForge/render";
import { blobToDataUrl, copyImage, downloadBlob, encodeGif, encodeVideo, frameToCanvas, rasterize, toDataUrl, videoSupported, zipFiles } from "@/lib/auraForge/export";
import { Chip, CommitNumber, Divider, Group, Label, OutlineButton, PositionGrid, PrimaryButton, Select, StarButton, TemplateThumb, Thumb } from "./parts";

type Tab = "templates" | "style" | "color" | "effects" | "text" | "motion" | "saved" | "output";
type Format = "png" | "jpg" | "webp" | "svg" | "gif" | "mp4" | "webm";
const isMotionFormat = (f: Format) => f === "gif" || f === "mp4" || f === "webm";
type MotionFormat = "mp4" | "webm" | "gif" | "svg";
type Saved = { id: string; name: string; at: number; design: Design };

const SEEN_KEY = "mcustock_aura_forge_seen";
const newSeed = () => Math.floor(Math.random() * 2147483647);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const MIME: Record<"png" | "jpg" | "webp", "image/png" | "image/jpeg" | "image/webp"> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };

function loadSeen(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SEEN_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}
function saveSeen(seen: Set<string>) {
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-800)));
  } catch {
    /* storage can be unavailable */
  }
}

/** Text box that commits a pasted list of hex colours on Enter / blur. */
function HexListInput({ onCommit }: { onCommit: (colors: string[]) => void }) {
  const [text, setText] = useState("");
  const commit = () => {
    const found = (text.match(/#?[0-9a-f]{6}\b/gi) ?? []).map((c) => (c.startsWith("#") ? c : `#${c}`).toLowerCase());
    if (found.length) {
      onCommit(found.slice(0, 5));
      setText("");
    }
  };
  return (
    <input
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      placeholder="Paste hex colours, e.g. #ff5a36 #1b2a49"
      aria-label="Paste hex colours"
      className="h-10 w-full rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] px-3 text-[13px] text-foreground outline-none focus-visible:border-primary"
    />
  );
}

export default function AuraForgePage() {
  const router = useRouter();
  const first = TEMPLATES[0].id;
  const [design, setDesign] = useState<Design>(() => designFor(first));
  const designRef = useRef(design);
  const [history, setHistory] = useState<Design[]>([]);
  const [future, setFuture] = useState<Design[]>([]);
  const lastEdit = useRef(0);

  const [tab, setTab] = useState<Tab>("templates");
  const [filter, setFilter] = useState<"all" | "premium" | "fav" | "recent">("all");
  const [family, setFamily] = useState("all");
  const [query, setQuery] = useState("");
  const [dims, setDims] = useState({ w: 1920, h: 1080 });
  const [format, setFormat] = useState<Format>("png");
  const [quality, setQuality] = useState(92);
  const [batch, setBatch] = useState(10);
  const [motionFormat, setMotionFormat] = useState<MotionFormat>("gif");
  const [videoLong, setVideoLong] = useState(1280);
  const [fps, setFps] = useState(30);
  const [lockColors, setLockColors] = useState(false);
  const [lockLayout, setLockLayout] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const canVideo = useSyncExternalStore(() => () => {}, videoSupported, () => false);
  const cancelRef = useRef(false);
  const seenRef = useRef<Set<string>>(new Set());
  const logoInput = useRef<HTMLInputElement>(null);

  const [favs, setFavs] = usePersistentState<string[]>("mcustock_aura_forge_favs", []);
  const [recent, setRecent] = usePersistentState<string[]>("mcustock_aura_forge_recent", []);
  const [saved, setSaved] = usePersistentState<Saved[]>("mcustock_aura_forge_saved", []);

  useEffect(() => {
    seenRef.current = loadSeen();
  }, []);
  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(null), status.error ? 7000 : 3500);
    return () => window.clearTimeout(timer);
  }, [status]);

  /* ----------------------------------------------------------- editing */
  const apply = useCallback((fn: (d: Design) => Design, discrete = false) => {
    const cur = designRef.current;
    const next = fn(cur);
    const now = Date.now();
    if (discrete || now - lastEdit.current > 900) {
      setHistory((h) => [...h.slice(-59), cur]);
      setFuture([]);
    }
    lastEdit.current = discrete ? 0 : now;
    designRef.current = next;
    setDesign(next);
  }, []);

  const undo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setFuture((fu) => [designRef.current, ...fu]);
    designRef.current = prev;
    setDesign(prev);
    lastEdit.current = 0;
  };
  const redo = () => {
    const [next, ...rest] = future;
    if (!next) return;
    setFuture(rest);
    setHistory((h) => [...h, designRef.current]);
    designRef.current = next;
    setDesign(next);
    lastEdit.current = 0;
  };

  const setValue = (key: string, value: number) => apply((d) => ({ ...d, values: { ...d.values, [key]: value } }));

  /** Picks new seed + settings; signatures that were already produced are skipped. */
  const variation = useCallback((base: Design, lockC: boolean, lockL: boolean): Design => {
    let next = base;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const seed = lockL ? base.seed : newSeed();
      const rnd = makeRng(seed ^ 0x9e3779b1);
      const values = randomizeValues(base.templateId, base.values, rnd, { lockColors: lockC || (!!base.colors && !base.paletteId), lockLayout: lockL });
      next = { ...base, seed, values };
      if (!lockC && base.paletteId) {
        const others = PALETTES.filter((p) => p.id !== base.paletteId);
        next = applyPalette(next, others[Math.floor(rnd() * others.length)].id);
      }
      if (!seenRef.current.has(signature(next))) break;
    }
    seenRef.current.add(signature(next));
    return next;
  }, []);

  const generate = () => {
    const next = variation(designRef.current, lockColors, lockLayout);
    saveSeen(seenRef.current);
    apply(() => next, true);
  };
  const shuffleColors = () => {
    const rnd = makeRng(newSeed());
    apply((d) => {
      if (d.paletteId || !d.colors) {
        if (d.paletteId) {
          const others = PALETTES.filter((p) => p.id !== d.paletteId);
          return applyPalette(d, others[Math.floor(rnd() * others.length)].id);
        }
      }
      return { ...d, colors: null, bg: null, paletteId: null, values: randomizeValues(d.templateId, d.values, rnd, { lockLayout: true }) };
    }, true);
  };
  const newLayout = () => apply((d) => ({ ...d, seed: newSeed() }), true);

  const chooseTemplate = (id: string) => {
    apply((d) => {
      const fresh = designFor(id, newSeed());
      const userColours = !!d.colors && !d.paletteId;
      const colours = userColours || !TEMPLATE_MAP[id].palette ? { colors: d.colors, bg: d.bg, paletteId: d.paletteId } : { colors: fresh.colors, bg: fresh.bg, paletteId: fresh.paletteId };
      return { ...fresh, ...colours, tone: d.tone, light: d.light, frame: d.frame, mix: d.mix, text: d.text, logo: d.logo, motion: d.motion, transparent: d.transparent };
    }, true);
    setRecent((r) => [id, ...r.filter((x) => x !== id)].slice(0, 12));
    setTab("style");
  };
  const toggleFav = (id: string) => setFavs((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));

  /* ------------------------------------------------------------ derived */
  const template = TEMPLATE_MAP[design.templateId];
  const params = useMemo(() => paramsFor(design.templateId), [design.templateId]);
  const engineParams = useMemo(() => params.filter((p) => !COMMON_PARAMS.some((c) => c.key === p.key)), [params]);
  const animated = design.motion.type !== "none";

  const previewDims = useMemo(() => scaleToLong(dims.w, dims.h, 1600), [dims]);
  const previewSvg = useMemo(
    () => renderDesign(design, previewDims.w, previewDims.h, { mode: animated && playing ? "smil" : "static" }),
    [design, previewDims, animated, playing],
  );
  const previewUrl = useMemo(() => toDataUrl(previewSvg), [previewSvg]);

  const visibleTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = TEMPLATES.map((t, i) => ({ t, i }));
    if (filter === "premium") list = list.filter(({ t }) => t.premium);
    if (filter === "fav") list = list.filter(({ t }) => favs.includes(t.id));
    if (filter === "recent") list = recent.map((id) => list.find(({ t }) => t.id === id)).filter((x): x is { t: (typeof TEMPLATES)[number]; i: number } => !!x);
    if (family !== "all") list = list.filter(({ t }) => t.engine === family);
    if (q) list = list.filter(({ t }) => t.name.toLowerCase().includes(q) || (ENGINES.find((e) => e.id === t.engine)?.name ?? "").toLowerCase().includes(q));
    return list;
  }, [filter, family, query, favs, recent]);

  const fileBase = `${slug(template.name)}-${design.seed % 100000}`;
  const note = (text: string, error = false) => setStatus({ text, error });

  /* ------------------------------------------------------------- export */
  const renderBlob = useCallback(async (d: Design, fmt: "png" | "jpg" | "webp" | "svg", w: number, h: number): Promise<Blob> => {
    if (fmt === "svg") return new Blob([renderDesign(d, w, h, { mode: d.motion.type !== "none" ? "smil" : "static" })], { type: "image/svg+xml" });
    return rasterize(renderDesign(d, w, h), w, h, MIME[fmt], quality / 100, d.transparent);
  }, [quality]);

  const run = async (label: string, job: () => Promise<void>) => {
    if (busy) return;
    setBusy(label);
    cancelRef.current = false;
    try {
      await job();
    } catch (error) {
      if ((error as Error).message !== "Cancelled") note((error as Error).message || "Something went wrong.", true);
    } finally {
      setBusy(null);
      setProgress(null);
    }
  };

  const download = () => {
    if (isMotionFormat(format)) {
      setMotionFormat(format as MotionFormat);
      return exportMotion(format as MotionFormat);
    }
    return downloadStill();
  };
  const downloadStill = () => run("download", async () => {
    const blob = await renderBlob(designRef.current, format as "png" | "jpg" | "webp" | "svg", dims.w, dims.h);
    downloadBlob(blob, `${fileBase}.${format}`);
    note(`Saved ${fileBase}.${format}`);
  });

  const copy = () => run("copy", async () => {
    const s = scaleToLong(dims.w, dims.h, Math.min(2048, Math.max(dims.w, dims.h)));
    const blob = await rasterize(renderDesign(designRef.current, s.w, s.h), s.w, s.h, "image/png", 1, designRef.current.transparent);
    await copyImage(blob);
    note("Copied to clipboard");
  });

  const sendToRasterLab = () => run("send", async () => {
    const d = designRef.current;
    const s = scaleToLong(dims.w, dims.h, Math.min(2048, Math.max(dims.w, dims.h)));
    const blob = await rasterize(renderDesign(d, s.w, s.h), s.w, s.h, d.transparent ? "image/png" : "image/jpeg", 0.93, d.transparent);
    const dataUrl = await blobToDataUrl(blob);
    await idbSet("mcustock_ascii_source_image", { dataUrl, name: `${fileBase}.${d.transparent ? "png" : "jpg"}` });
    router.push("/dashboard/ascii");
  });

  const exportBatch = () => run("batch", async () => {
    const files: { name: string; blob: Blob }[] = [];
    let cursor = designRef.current;
    setProgress({ done: 0, total: batch });
    for (let i = 0; i < batch; i += 1) {
      if (cancelRef.current) throw new Error("Cancelled");
      cursor = variation(cursor, lockColors, lockLayout);
      const still = isMotionFormat(format) ? "png" : (format as "png" | "jpg" | "webp" | "svg");
      const blob = await renderBlob(cursor, still, dims.w, dims.h);
      files.push({ name: `${slug(template.name)}-${String(i + 1).padStart(2, "0")}-${cursor.seed % 100000}.${still}`, blob });
      setProgress({ done: i + 1, total: batch });
      await new Promise((r) => setTimeout(r, 0));
    }
    saveSeen(seenRef.current);
    downloadBlob(await zipFiles(files), `aura-forge-${slug(template.name)}-${batch}.zip`);
    note(`Exported ${batch} variations`);
  });

  const exportMotion = (fmt: MotionFormat = motionFormat) => run("motion", async () => {
    if (designRef.current.motion.type === "none") apply((x) => ({ ...x, motion: { ...x.motion, type: "flow" } }), true);
    const d = designRef.current;
    if (fmt === "svg") {
      downloadBlob(new Blob([renderDesign(d, dims.w, dims.h, { mode: "smil" })], { type: "image/svg+xml" }), `${fileBase}-animated.svg`);
      note("Saved animated SVG");
      return;
    }
    const isGif = fmt === "gif";
    const long = isGif ? Math.min(videoLong, 640) : videoLong;
    const size = scaleToLong(dims.w, dims.h, long);
    const useFps = isGif ? Math.min(fps, 20) : fps;
    const total = Math.min(isGif ? 120 : 1800, Math.max(2, Math.round(d.motion.seconds * useFps)));
    const compose = createRenderer(d, size.w, size.h);
    setProgress({ done: 0, total });
    const tAt = (i: number) => (i / total) * d.motion.seconds;
    if (isGif) {
      const frames: ImageData[] = [];
      for (let i = 0; i < total; i += 1) {
        if (cancelRef.current) throw new Error("Cancelled");
        const { ctx } = await frameToCanvas(compose({ mode: "static", t: tAt(i) }), size.w, size.h);
        frames.push(ctx.getImageData(0, 0, size.w, size.h));
        setProgress({ done: i + 1, total });
      }
      await new Promise((r) => setTimeout(r, 0));
      downloadBlob(encodeGif(frames, size.w, size.h, 1000 / (total / d.motion.seconds)), `${fileBase}.gif`);
    } else {
      const blob = await encodeVideo({
        format: fmt as "mp4" | "webm",
        w: size.w,
        h: size.h,
        fps: total / d.motion.seconds,
        frames: total,
        shouldCancel: () => cancelRef.current,
        onProgress: (done) => setProgress({ done, total }),
        draw: async (i) => (await frameToCanvas(compose({ mode: "static", t: tAt(i) }), size.w - (size.w % 2), size.h - (size.h % 2))).canvas,
      });
      downloadBlob(blob, `${fileBase}.${fmt}`);
    }
    note(`Saved ${fileBase}.${fmt}`);
  });

  /* --------------------------------------------------------- size helpers */
  const matchingAspect = ASPECTS.find((a) => Math.abs(dims.w / dims.h - a.w / a.h) < 0.004)?.id ?? "custom";
  const longSide = Math.max(dims.w, dims.h);
  const setAspect = (id: AspectId) => setDims(sizeFor(id, Math.min(Math.max(longSide, 1280), MAX_SIDE)));
  const presetValue = SIZE_PRESETS.find((p) => p.w === dims.w && p.h === dims.h)?.id ?? "custom";

  /* ------------------------------------------------------------ colours */
  const setCustom = (colors: string[] | null) => apply((d) => ({ ...d, colors, paletteId: null, bg: colors ? d.bg : null }), true);
  const editColor = (i: number, hex: string) =>
    apply((d) => {
      const list = [...(d.colors ?? seedColors(d.values))];
      list[i] = hex;
      return { ...d, colors: list, paletteId: null };
    });
  const setBrand = (hex: string) => {
    const [h, s, l] = hexToHsl(hex);
    apply((d) => ({ ...d, colors: null, bg: null, paletteId: null, values: { ...d.values, hue: h, sat: Math.max(35, s), light: Math.min(80, Math.max(30, l)) } }));
  };

  /* --------------------------------------------------------------- logo */
  const loadLogo = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result);
      const img = new Image();
      img.onload = () => apply((d) => ({ ...d, logo: { ...d.logo, src, ratio: img.width && img.height ? img.width / img.height : 1 } }), true);
      img.onerror = () => note("Could not read this image", true);
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  /* -------------------------------------------------------------- saved */
  const saveCurrent = () => {
    const d = designRef.current;
    const entry: Saved = { id: `${Date.now()}`, name: `${template.name} ${d.seed % 1000}`, at: Date.now(), design: { ...d, logo: { ...d.logo, src: null } } };
    setSaved((list) => [entry, ...list].slice(0, 60));
    note("Saved to your library");
  };
  const loadSaved = (s: Saved) => apply((d) => ({ ...designFor(s.design.templateId), ...s.design, logo: d.logo }), true);

  const mixOptions = useMemo(
    () => ENGINES.map((e) => ({ engine: e, items: TEMPLATES.filter((t) => t.engine === e.id) })),
    [],
  );
  const randomMix = () => {
    const pickT = TEMPLATES[Math.floor(Math.random() * TEMPLATES.length)];
    apply((d) => ({ ...d, mix: { ...d.mix, templateId: pickT.id } }), true);
  };

  const colorParams = COMMON_PARAMS.filter((p) => ["hue", "sat", "light"].includes(p.key));
  const fxParams = COMMON_PARAMS.filter((p) => ["angle", "grain", "grainSize", "vignette"].includes(p.key));
  const setTone = (patch: Partial<Design["tone"]>) => apply((d) => ({ ...d, tone: { ...d.tone, ...patch } }));
  const setLight = (patch: Partial<LightCfg>, discrete = false) => apply((d) => ({ ...d, light: { ...d.light, ...patch } }), discrete);
  const setFrame = (patch: Partial<Design["frame"]>, discrete = false) => apply((d) => ({ ...d, frame: { ...d.frame, ...patch } }), discrete);
  const paletteList = design.colors ?? seedColors(design.values);
  const dimsText = `${dims.w} × ${dims.h}`;
  const isBusy = busy !== null;

  const dimsRow = (
    <div className="flex items-center gap-2">
      <CommitNumber key={`w${dims.w}`} label="Width" prefix="W" value={dims.w} min={MIN_SIDE} max={MAX_SIDE} onCommit={(w) => setDims((d) => ({ ...d, w: clampSide(w) }))} />
      <IconButton label="Swap width and height" onClick={() => setDims((d) => ({ w: d.h, h: d.w }))}><ArrowLeftRight className="h-4 w-4" /></IconButton>
      <CommitNumber key={`h${dims.h}`} label="Height" prefix="H" value={dims.h} min={MIN_SIDE} max={MAX_SIDE} onCommit={(h) => setDims((d) => ({ ...d, h: clampSide(h) }))} />
    </div>
  );

  return (
    <StudioWorkspace
      badge={<span className="studio-chip">{template.name}</span>}
      centerActions={
        <>
          <button type="button" className="studio-btn-primary !h-8 !px-4 !py-1" onClick={generate}>Generate</button>
          <IconButton label="Undo" onClick={undo} disabled={!history.length}><Undo2 className="h-4 w-4" /></IconButton>
          <IconButton label="Redo" onClick={redo} disabled={!future.length}><Redo2 className="h-4 w-4" /></IconButton>
          {animated && (
            <IconButton label={playing ? "Pause preview" : "Play preview"} onClick={() => setPlaying((p) => !p)}>
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </IconButton>
          )}
        </>
      }
      exportOptions={[
        { label: `Download ${format.toUpperCase()}`, onClick: download },
        { label: "Copy image", onClick: copy },
        { label: "Export GIF", onClick: () => exportMotion("gif") },
        ...(canVideo ? [{ label: "Export MP4", onClick: () => exportMotion("mp4") }, { label: "Export WebM", onClick: () => exportMotion("webm") }] : []),
      ]}
      isExporting={isBusy}
      hudLeft={<span className="studio-chip studio-mono">{dimsText}</span>}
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
            columns={4}
            value={tab}
            onChange={setTab}
            options={[
              { id: "templates", label: "Templates" },
              { id: "style", label: "Style" },
              { id: "color", label: "Colour" },
              { id: "effects", label: "Effects" },
              { id: "text", label: "Text" },
              { id: "motion", label: "Motion" },
              { id: "saved", label: "Saved" },
              { id: "output", label: "Output" },
            ]}
          />

          {tab === "templates" && (
            <div className="space-y-3">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search templates"
                aria-label="Search templates"
                className="h-10 w-full rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] px-3 text-[13px] text-foreground outline-none focus-visible:border-primary"
              />
              <div className="flex flex-wrap gap-1.5">
                <Chip active={filter === "all"} onClick={() => setFilter("all")}>All {TEMPLATES.length}</Chip>
                <Chip active={filter === "premium"} onClick={() => setFilter("premium")}>Premium</Chip>
                <Chip active={filter === "fav"} onClick={() => setFilter("fav")}>Favourites {favs.length}</Chip>
                <Chip active={filter === "recent"} onClick={() => setFilter("recent")}>Recent</Chip>
              </div>
              <Select<string> label="Style family" value={family} onChange={setFamily} options={[{ id: "all", label: "All styles" }, ...ENGINES.map((e) => ({ id: e.id, label: e.name }))]} />
              {visibleTemplates.length === 0 ? (
                <p className="py-6 text-center text-[13px] text-[var(--text-muted)]">{filter === "fav" ? "Star a template to keep it here." : "No templates found."}</p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {visibleTemplates.map(({ t, i }) => (
                    <div key={t.id} className="group relative">
                      <button type="button" onClick={() => chooseTemplate(t.id)} aria-pressed={design.templateId === t.id} className={`block w-full overflow-hidden rounded-xl border text-left ${design.templateId === t.id ? "border-primary ring-2 ring-primary/40" : "border-[var(--card-border)]"}`}>
                        <div className="aspect-[3/2] w-full"><TemplateThumb templateId={t.id} index={i} /></div>
                        <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-[12.5px] font-medium text-foreground">
                          <span className="truncate">{t.name}</span>
                          {design.templateId === t.id && <Check className="h-3.5 w-3.5 text-primary" />}
                        </div>
                      </button>
                      <StarButton on={favs.includes(t.id)} onClick={() => toggleFav(t.id)} label={favs.includes(t.id) ? "Remove favourite" : "Add favourite"} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "style" && (
            <div className="space-y-5">
              {engineParams.map((p) => (
                <SliderRow key={p.key} label={p.label} value={design.values[p.key] ?? p.def} min={p.min} max={p.max} step={p.step} onChange={(value) => setValue(p.key, value)} />
              ))}
            </div>
          )}

          {tab === "color" && (
            <div className="space-y-5">
              <Group label="Palettes">
                <div className="grid grid-cols-4 gap-2">
                  {PALETTES.map((p) => (
                    <button key={p.id} type="button" title={p.name} aria-label={`${p.name} palette`} aria-pressed={design.paletteId === p.id} onClick={() => apply((d) => applyPalette(d, p.id), true)} className={`overflow-hidden rounded-lg border ${design.paletteId === p.id ? "border-primary ring-2 ring-primary/40" : "border-[var(--card-border)]"}`}>
                      <span className="block h-6 w-full" style={{ background: `linear-gradient(135deg, ${p.bg[0]}, ${p.bg[1]})` }} />
                      <span className="flex h-3 w-full">{p.colors.slice(0, 5).map((c) => <span key={c} className="h-full flex-1" style={{ backgroundColor: c }} />)}</span>
                    </button>
                  ))}
                </div>
              </Group>
              <ColorField label="Brand colour" value={design.colors ? design.colors[0] : "#ffffff"} onChange={setBrand} />
              {!design.colors && (
                <>
                  <Group label="Harmony">
                    <SegmentedToggle<string>
                      ariaLabel="Colour harmony"
                      columns={3}
                      value={String(Math.round(design.values.harmony))}
                      onChange={(v) => setValue("harmony", Number(v))}
                      options={HARMONY_NAMES.map((name, i) => ({ id: String(i), label: name }))}
                    />
                  </Group>
                  {colorParams.map((p) => (
                    <SliderRow key={p.key} label={p.label} value={design.values[p.key]} min={p.min} max={p.max} step={p.step} onChange={(value) => setValue(p.key, value)} />
                  ))}
                </>
              )}
              <Divider title="Palette" />
              <div className="flex gap-1.5" aria-label="Current palette">
                {paletteList.map((c, i) => (
                  <span key={`${c}${i}`} className="h-8 flex-1 rounded-lg border border-[var(--card-border)]" style={{ backgroundColor: c }} />
                ))}
              </div>
              <ToggleRow label="Use my own colours" checked={!!design.colors} onChange={(on) => setCustom(on ? seedColors(design.values) : null)} />
              {design.colors && (
                <div className="space-y-3">
                  {paletteList.map((c, i) => (
                    <ColorField key={i} label={`Colour ${i + 1}`} value={c} onChange={(hex) => editColor(i, hex)} />
                  ))}
                  <ColorField label="Background A" value={design.bg?.[0] ?? "#0b0d12"} onChange={(hex) => apply((d) => ({ ...d, paletteId: null, bg: [hex, d.bg?.[1] ?? hex] }))} />
                  <ColorField label="Background B" value={design.bg?.[1] ?? "#161a24"} onChange={(hex) => apply((d) => ({ ...d, paletteId: null, bg: [d.bg?.[0] ?? hex, hex] }))} />
                  <HexListInput onCommit={(list) => setCustom(list)} />
                </div>
              )}
              <ToggleRow label="Keep colours when generating" checked={lockColors} onChange={setLockColors} />
            </div>
          )}

          {tab === "effects" && (
            <div className="space-y-5">
              <Divider title="Tone" />
              <SliderRow label="Brightness" value={design.tone.brightness} min={50} max={150} step={1} unit="%" onChange={(v) => setTone({ brightness: v })} />
              <SliderRow label="Contrast" value={design.tone.contrast} min={50} max={150} step={1} unit="%" onChange={(v) => setTone({ contrast: v })} />
              <SliderRow label="Saturation" value={design.tone.saturation} min={0} max={200} step={1} unit="%" onChange={(v) => setTone({ saturation: v })} />
              <SliderRow label="Blur" value={design.tone.blur} min={0} max={40} step={1} onChange={(v) => setTone({ blur: v })} />
              <Divider title="Depth" />
              <SliderRow label="Bevel" value={design.depth?.bevel ?? 0} min={0} max={100} step={1} onChange={(v) => apply((d) => ({ ...d, depth: { ...d.depth, bevel: v } }))} />
              <SliderRow label="Shadow" value={design.depth?.shadow ?? 0} min={0} max={100} step={1} onChange={(v) => apply((d) => ({ ...d, depth: { ...d.depth, shadow: v } }))} />
              <Divider title="Light" />
              <ToggleRow label="Light glow" checked={design.light.on} onChange={(on) => setLight({ on }, true)} />
              {design.light.on && (
                <>
                  <SliderRow label="Position X" value={design.light.x} min={-20} max={120} step={1} unit="%" onChange={(v) => setLight({ x: v })} />
                  <SliderRow label="Position Y" value={design.light.y} min={-20} max={120} step={1} unit="%" onChange={(v) => setLight({ y: v })} />
                  <SliderRow label="Size" value={design.light.size} min={10} max={150} step={1} unit="%" onChange={(v) => setLight({ size: v })} />
                  <SliderRow label="Intensity" value={design.light.intensity} min={5} max={100} step={1} unit="%" onChange={(v) => setLight({ intensity: v })} />
                  <Group label="Blend">
                    <SegmentedToggle<LightCfg["blend"]> ariaLabel="Light blend" columns={3} value={design.light.blend} onChange={(blend) => setLight({ blend }, true)} options={[{ id: "screen", label: "Screen" }, { id: "soft-light", label: "Soft" }, { id: "overlay", label: "Overlay" }]} />
                  </Group>
                  <ColorField label="Light colour" value={isHex(design.light.color) ? design.light.color : "#ffffff"} onChange={(color) => setLight({ color })} />
                </>
              )}
              <Divider title="Texture" />
              {fxParams.map((p) => (
                <SliderRow key={p.key} label={p.label} value={design.values[p.key] ?? p.def} min={p.min} max={p.max} step={p.step} onChange={(value) => setValue(p.key, value)} />
              ))}
              <Divider title="Frame" />
              <ToggleRow label="Inner frame" checked={design.frame.on} onChange={(on) => setFrame({ on }, true)} />
              {design.frame.on && (
                <>
                  <SliderRow label="Inset" value={design.frame.inset} min={1} max={15} step={0.5} unit="%" onChange={(v) => setFrame({ inset: v })} />
                  <SliderRow label="Line width" value={design.frame.width} min={0.5} max={8} step={0.5} onChange={(v) => setFrame({ width: v })} />
                  <SliderRow label="Corner radius" value={design.frame.radius} min={0} max={20} step={0.5} unit="%" onChange={(v) => setFrame({ radius: v })} />
                  <SliderRow label="Opacity" value={design.frame.opacity} min={10} max={100} step={1} unit="%" onChange={(v) => setFrame({ opacity: v })} />
                </>
              )}
              <Divider title="Layer mix" />
              <div className="flex items-center gap-2">
                <select
                  aria-label="Second layer"
                  value={design.mix.templateId ?? ""}
                  onChange={(e) => apply((d) => ({ ...d, mix: { ...d.mix, templateId: e.target.value || null } }), true)}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] px-3 text-[13px] text-foreground outline-none focus-visible:border-primary"
                >
                  <option value="">No second layer</option>
                  {mixOptions.map(({ engine, items }) => (
                    <optgroup key={engine.id} label={engine.name}>
                      {items.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <IconButton label="Random second layer" onClick={randomMix}><Shuffle className="h-4 w-4" /></IconButton>
              </div>
              {design.mix.templateId && (
                <>
                  <SliderRow label="Strength" value={design.mix.opacity} min={5} max={100} step={1} unit="%" onChange={(v) => apply((d) => ({ ...d, mix: { ...d.mix, opacity: v } }))} />
                  <Group label="Blend">
                    <SegmentedToggle<Blend> ariaLabel="Blend mode" columns={3} value={design.mix.blend} onChange={(b) => apply((d) => ({ ...d, mix: { ...d.mix, blend: b } }), true)} options={BLENDS.map((b) => ({ id: b.id, label: b.label }))} />
                  </Group>
                </>
              )}
            </div>
          )}

          {tab === "text" && (
            <div className="space-y-5">
              <ToggleRow label="Show text" checked={design.text.on} onChange={(on) => apply((d) => ({ ...d, text: { ...d.text, on } }), true)} />
              {design.text.on && (
                <>
                  <div className="space-y-2">
                    <TextField label="Title" value={design.text.title} placeholder="Title" onChange={(v) => apply((d) => ({ ...d, text: { ...d.text, title: v } }))} />
                    <TextField label="Subtitle" value={design.text.sub} placeholder="Subtitle" onChange={(v) => apply((d) => ({ ...d, text: { ...d.text, sub: v } }))} />
                  </div>
                  <Select<FontId> label="Font" value={design.text.font} onChange={(font) => apply((d) => ({ ...d, text: { ...d.text, font } }), true)} options={FONTS.map((x) => ({ id: x.id, label: x.label }))} />
                  <SliderRow label="Size" value={design.text.size} min={3} max={30} step={0.5} onChange={(v) => apply((d) => ({ ...d, text: { ...d.text, size: v } }))} />
                  <SliderRow label="Weight" value={design.text.weight} min={300} max={900} step={100} onChange={(v) => apply((d) => ({ ...d, text: { ...d.text, weight: v } }))} />
                  <div className="flex items-start justify-between gap-4">
                    <Label>Position</Label>
                    <PositionGrid label="Text position" value={design.text.pos} onChange={(pos) => apply((d) => ({ ...d, text: { ...d.text, pos } }), true)} />
                  </div>
                  <Group label="Colour">
                    <SegmentedToggle<string> ariaLabel="Text colour" columns={2} value={isHex(design.text.color) ? "custom" : "auto"} onChange={(v) => apply((d) => ({ ...d, text: { ...d.text, color: v === "auto" ? "auto" : "#ffffff" } }), true)} options={[{ id: "auto", label: "Auto contrast" }, { id: "custom", label: "Custom" }]} />
                  </Group>
                  {isHex(design.text.color) && <ColorField label="Text colour" value={design.text.color} onChange={(c) => apply((d) => ({ ...d, text: { ...d.text, color: c } }))} />}
                  <SliderRow label="Opacity" value={design.text.opacity} min={10} max={100} step={1} unit="%" onChange={(v) => apply((d) => ({ ...d, text: { ...d.text, opacity: v } }))} />
                  <SliderRow label="Shadow" value={design.text.shadow} min={0} max={10} step={1} onChange={(v) => apply((d) => ({ ...d, text: { ...d.text, shadow: v } }))} />
                </>
              )}
              <Divider title="Logo" />
              <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) loadLogo(file); e.target.value = ""; }} />
              {design.logo.src ? (
                <>
                  <div className="flex items-center gap-3 rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={design.logo.src} alt="Logo" className="h-12 w-12 rounded-lg object-contain" />
                    <span className="flex-1 text-[13px] text-[var(--text-secondary)]">Logo added</span>
                    <IconButton label="Replace logo" onClick={() => logoInput.current?.click()}><Upload className="h-4 w-4" /></IconButton>
                    <IconButton label="Remove logo" onClick={() => apply((d) => ({ ...d, logo: { ...d.logo, src: null } }), true)}><X className="h-4 w-4" /></IconButton>
                  </div>
                  <SliderRow label="Size" value={design.logo.size} min={4} max={60} step={1} unit="%" onChange={(v) => apply((d) => ({ ...d, logo: { ...d.logo, size: v } }))} />
                  <div className="flex items-start justify-between gap-4">
                    <Label>Position</Label>
                    <PositionGrid label="Logo position" value={design.logo.pos} onChange={(pos) => apply((d) => ({ ...d, logo: { ...d.logo, pos } }), true)} />
                  </div>
                  <SliderRow label="Opacity" value={design.logo.opacity} min={10} max={100} step={1} unit="%" onChange={(v) => apply((d) => ({ ...d, logo: { ...d.logo, opacity: v } }))} />
                </>
              ) : (
                <OutlineButton onClick={() => logoInput.current?.click()}><Upload className="h-4 w-4" />Add logo</OutlineButton>
              )}
            </div>
          )}

          {tab === "motion" && (
            <div className="space-y-5">
              <Group label="Animation">
                <SegmentedToggle<MotionType> ariaLabel="Motion type" columns={3} value={design.motion.type} onChange={(type) => apply((d) => ({ ...d, motion: { ...d.motion, type } }), true)} options={MOTIONS.map((m) => ({ id: m.id, label: m.label }))} />
              </Group>
              {animated && (
                <>
                  <SliderRow label="Loop length" value={design.motion.seconds} min={2} max={30} step={1} unit="s" onChange={(v) => apply((d) => ({ ...d, motion: { ...d.motion, seconds: v } }))} />
                  <SliderRow label="Amount" value={design.motion.amount} min={5} max={100} step={1} unit="%" onChange={(v) => apply((d) => ({ ...d, motion: { ...d.motion, amount: v } }))} />
                </>
              )}
                  <Divider title="Export" />
                  {!animated && <p className="text-[13px] text-[var(--text-muted)]">No motion selected, Flow is applied when you export.</p>}
                  <SegmentedToggle<MotionFormat>
                    ariaLabel="Animation format"
                    columns={4}
                    value={motionFormat}
                    onChange={setMotionFormat}
                    options={[
                      { id: "mp4", label: "MP4" },
                      { id: "webm", label: "WebM" },
                      { id: "gif", label: "GIF" },
                      { id: "svg", label: "SVG" },
                    ]}
                  />
                  {(motionFormat === "mp4" || motionFormat === "webm") && !canVideo && (
                    <p className="text-[13px] text-[var(--text-muted)]">Video export needs a recent Chrome, Edge or Safari. Use GIF or SVG here.</p>
                  )}
                  {motionFormat !== "svg" && (
                    <>
                      <Group label="Size (long side)">
                        <SegmentedToggle<string> ariaLabel="Video size" columns={4} value={String(videoLong)} onChange={(v) => setVideoLong(Number(v))} options={[{ id: "480", label: "480" }, { id: "720", label: "720" }, { id: "1280", label: "1280" }, { id: "1920", label: "1920" }]} />
                      </Group>
                      <Group label="Frame rate">
                        <SegmentedToggle<string> ariaLabel="Frame rate" columns={3} value={String(fps)} onChange={(v) => setFps(Number(v))} options={[{ id: "15", label: "15" }, { id: "24", label: "24" }, { id: "30", label: "30" }]} />
                      </Group>
                    </>
                  )}
                  <PrimaryButton onClick={() => exportMotion()} disabled={isBusy || ((motionFormat === "mp4" || motionFormat === "webm") && !canVideo)}>
                    <Film className="h-4 w-4" />{busy === "motion" ? "Exporting..." : `Export ${motionFormat.toUpperCase()}`}
                  </PrimaryButton>
            </div>
          )}

          {tab === "saved" && (
            <div className="space-y-3">
              <PrimaryButton onClick={saveCurrent}><Save className="h-4 w-4" />Save this design</PrimaryButton>
              {saved.length === 0 ? (
                <p className="py-6 text-center text-[13px] text-[var(--text-muted)]">Saved designs appear here.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {saved.map((s) => (
                    <div key={s.id} className="group relative overflow-hidden rounded-xl border border-[var(--card-border)]">
                      <button type="button" onClick={() => loadSaved(s)} className="block w-full text-left">
                        <div className="aspect-[3/2] w-full"><Thumb design={s.design} /></div>
                        <div className="truncate px-2 py-1.5 text-[12.5px] font-medium text-foreground">{s.name}</div>
                      </button>
                      <button type="button" aria-label="Delete saved design" title="Delete" onClick={() => setSaved((list) => list.filter((x) => x.id !== s.id))} className="!absolute right-1.5 top-1.5 flex !h-7 !w-7 items-center justify-center rounded-lg bg-black/45 text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 focus-visible:opacity-100">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "output" && (
            <div className="space-y-5">
              <Group label="Size">
                <SegmentedToggle<string> ariaLabel="Aspect ratio" columns={5} value={matchingAspect} onChange={(v) => v !== "custom" && setAspect(v as AspectId)} options={[...ASPECTS.map((a) => ({ id: a.id as string, label: a.id }))]} />
                {dimsRow}
                <Select<string> label="Size preset" value={presetValue} onChange={(id) => { const p = SIZE_PRESETS.find((x) => x.id === id); if (p) setDims({ w: p.w, h: p.h }); }} options={[{ id: "custom", label: "Custom size" }, ...SIZE_PRESETS.map((p) => ({ id: p.id, label: `${p.label}  ${p.w}×${p.h}` }))]} />
                <SegmentedToggle<string> ariaLabel="Resolution" columns={4} value={String(longSide)} onChange={(v) => setDims((d) => scaleToLong(d.w, d.h, Number(v)))} options={[{ id: "1920", label: "HD" }, { id: "2560", label: "2K" }, { id: "3840", label: "4K" }, { id: "7680", label: "8K" }]} />
              </Group>
              <Group label="Format">
                <SegmentedToggle<Format> ariaLabel="File format" columns={4} value={format} onChange={(f) => { setFormat(f); if (isMotionFormat(f)) setMotionFormat(f as MotionFormat); }} options={[{ id: "png", label: "PNG" }, { id: "jpg", label: "JPG" }, { id: "webp", label: "WebP" }, { id: "svg", label: "SVG" }, { id: "gif", label: "GIF" }, ...(canVideo ? [{ id: "mp4" as Format, label: "MP4" }, { id: "webm" as Format, label: "WebM" }] : [])]} />
              </Group>
              {(format === "jpg" || format === "webp") && <SliderRow label="Quality" value={quality} min={40} max={100} step={1} unit="%" onChange={setQuality} />}
              <ToggleRow label="Transparent background" checked={design.transparent} onChange={(on) => apply((d) => ({ ...d, transparent: on }), true)} />
              <PrimaryButton onClick={download} disabled={isBusy}>
                <Download className="h-4 w-4" />{busy === "download" || busy === "motion" ? "Exporting..." : `Download ${format.toUpperCase()}`}
              </PrimaryButton>
              <div className="grid grid-cols-2 gap-2">
                <OutlineButton onClick={copy} disabled={isBusy}><Copy className="h-4 w-4" />Copy</OutlineButton>
                <OutlineButton onClick={sendToRasterLab} disabled={isBusy} title="Open in Raster Lab"><Send className="h-4 w-4" />Raster Lab</OutlineButton>
              </div>
              <Divider title="Batch" />
              <SegmentedToggle<string> ariaLabel="Variation count" columns={3} value={String(batch)} onChange={(v) => setBatch(Number(v))} options={[{ id: "5", label: "5" }, { id: "10", label: "10" }, { id: "20", label: "20" }]} />
              <OutlineButton onClick={exportBatch} disabled={isBusy}><FileArchive className="h-4 w-4" />{busy === "batch" ? "Exporting..." : `${batch} new variations (.zip)`}</OutlineButton>
              <ToggleRow label="Keep colours when generating" checked={lockColors} onChange={setLockColors} />
              <ToggleRow label="Keep layout when generating" checked={lockLayout} onChange={setLockLayout} />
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
        <div className="flex h-full w-full items-center justify-center p-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt={`${template.name} background preview`}
            className="max-h-full max-w-full rounded-xl object-contain shadow-2xl"
            draggable={false}
            style={design.transparent ? { backgroundImage: "repeating-conic-gradient(var(--s-surface-high) 0% 25%, var(--s-surface-low) 0% 50%)", backgroundSize: "20px 20px" } : undefined}
          />
        </div>
      }
    />
  );
}
