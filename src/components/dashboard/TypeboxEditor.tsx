"use client";

import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Droplets, Grid3x3, Maximize2, RotateCw, Shuffle, Undo2, ZoomIn, ZoomOut, Scan, Move, X, Download, Check, Dices, Layers, Maximize } from "lucide-react";
import JSZip from "jszip";
import StudioWorkspace, { StudioActiveContext } from "@/components/studio/StudioWorkspace";
import { downloadBlob, downloadDataUrl, downloadText } from "@/lib/downloadHelper";
import { itemId, payForDownload } from "@/lib/feature-credits";
import { DEFAULT_TYPEBOX_STATE } from "@/lib/typebox/presets";
import type { TypeboxState, LiquifyMode, TileLayout, EffectType, WarpType, DepthType } from "@/lib/typebox/types";
import { createScene, drawScene, generateSvgExport, measureTextLayer } from "@/lib/typebox/engine";
import { sceneToEps, sceneToPdf } from "@/lib/typebox/vector-files";
import { importSvg } from "@/lib/typebox/svg-import";
import { randomDesign } from "@/lib/typebox/random";
import { LOOK_KEYS, defaultLook, fullLook, type Look } from "@/lib/typebox/look";
import { createImageObject, createTextObject, createVectorObject, type VectorObject, type VectorShapeKind } from "@/lib/typebox/document";
import {
  alignObjects, booleanObjects, distributeObjects, duplicateObjects, expandGroups, expandSelection, groupObjects, moveObjectsTo,
  reorderObjects, toPathObject, ungroupObjects, withSubs, type AlignMode, type BooleanOp, type WorldSub,
} from "@/lib/typebox/paths";
import type { Guide } from "@/lib/typebox/snap";
import VectorObjectLayer from "@/components/dashboard/VectorObjectLayer";
import LiquifyLayer, { type Brush } from "@/components/dashboard/TypeboxLiquifyLayer";
import TypeboxRulers, { RULER_THICKNESS } from "@/components/dashboard/TypeboxRulers";
import TypeboxMenuBar, { type Menu } from "@/components/dashboard/TypeboxMenuBar";
import TypeboxToolbar, { SHAPE_TOOLS, type Tool } from "@/components/dashboard/TypeboxToolbar";
import TypeboxInspector, { type InspectorTab } from "@/components/dashboard/TypeboxInspector";
import TypeboxNewDocument from "@/components/dashboard/TypeboxNewDocument";
import { IconBtn, IconChoice, IconSlider, TB_STYLES } from "@/components/dashboard/TypeboxUi";
import { ArrowUpDown, Brush as BrushIcon, Minimize2 as Pinch } from "lucide-react";

const DOC_KEY = "mcustock_typebox_doc_v2";
const NO_OBJECTS: VectorObject[] = [];
const EMPTY_STATE: TypeboxState = {
  ...DEFAULT_TYPEBOX_STATE, language: "en", text: "", svgContent: null, svgFileName: null, imageContent: null, imageFileName: null,
  color: { ...DEFAULT_TYPEBOX_STATE.color, bgColor: "#ffffff", transparent: false }, textLayers: [], liquify: { gestures: [] },
  tile: { ...DEFAULT_TYPEBOX_STATE.tile, enabled: false }, textPath: { ...DEFAULT_TYPEBOX_STATE.textPath, enabled: false },
};
type Snapshot = { o: VectorObject[]; s: TypeboxState };
type Draw = { fill: string; stroke: string };
const clampZoom = (z: number) => Math.min(4, Math.max(0.1, Number(z.toFixed(3))));
const typing = (t: EventTarget | null) => { const el = t as HTMLElement | null; return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable); };

function mergeState(saved: Partial<TypeboxState> | undefined): TypeboxState {
  const s = { ...EMPTY_STATE, ...(saved ?? {}) } as TypeboxState;
  for (const k of ["transform", "color", "dither", "line", "slice", "boom", "crack", "pixel", "warp", "pattern", "depth", "backdrop", "paint", "trace", "textPath", "tile"] as const) {
    (s as unknown as Record<string, unknown>)[k] = { ...(EMPTY_STATE[k] as object), ...((saved?.[k] as object) ?? {}) };
  }
  s.liquify = { gestures: Array.isArray(saved?.liquify?.gestures) ? saved!.liquify!.gestures : [] };
  s.textLayers = [];
  s.customFontUrl = null; s.customFontName = null;
  return s;
}

/** Gives every selected layer a new random look. Pure, so batch export can use it too. */
function randomizeLooks(state: TypeboxState, objects: VectorObject[], ids: string[], seed: number, keepColors: boolean): { state: TypeboxState; objects: VectorObject[] } {
  let docBg = state.color.bgColor;
  let n = 0;
  const next = objects.map((o) => {
    if (!ids.includes(o.id) || o.hidden || o.locked || o.type === "line") return o;
    const base = { ...state, ...fullLook(o), sourceMode: o.type === "text" ? "text" : "svg", color: { ...state.color, textColor: o.fill === "none" ? "#16c784" : o.fill } } as TypeboxState;
    const r = randomDesign(base, seed + n * 131, keepColors);
    if (n++ === 0 && !keepColors) docBg = r.color.bgColor;
    const look: Look = {};
    for (const k of LOOK_KEYS) (look as Record<string, unknown>)[k] = r[k];
    return { ...o, look, ...(keepColors || o.fill === "none" || o.gradient ? {} : { fill: r.color.textColor }) };
  });
  return { state: keepColors ? state : { ...state, color: { ...state.color, bgColor: docBg } }, objects: next };
}

function PatternPanel({ state, setDoc, onSeamless, onClose }: { state: TypeboxState; setDoc: (patch: Partial<TypeboxState>) => void; onSeamless: () => void; onClose: () => void }) {
  const t = state.tile;
  const set = (patch: Partial<TypeboxState["tile"]>) => setDoc({ tile: { ...t, ...patch } });
  const layouts: { id: TileLayout; icon: typeof Grid3x3; title: string }[] = [{ id: "grid", icon: Grid3x3, title: "Grid" }, { id: "halfdrop", icon: ArrowUpDown, title: "Half drop" }, { id: "brick", icon: Layers, title: "Brick" }, { id: "mirror", icon: Maximize, title: "Mirror" }, { id: "scatter", icon: Dices, title: "Scatter" }];
  return (
    <div className="tb-pop w-60 space-y-2 p-2.5" role="dialog" aria-label="Pattern maker">
      <div className="flex items-center justify-between">
        <IconBtn icon={Grid3x3} title="Repeat as pattern" active={t.enabled} onClick={() => set({ enabled: !t.enabled })} />
        <IconBtn icon={X} title="Close" onClick={onClose} />
      </div>
      <IconChoice<TileLayout> value={t.layout} onChange={(layout) => set({ layout })} options={layouts} />
      <IconSlider icon={Maximize2} title="Size" value={t.scale} min={0.2} max={2} step={0.05} onChange={(scale) => set({ scale })} />
      <IconSlider icon={Move} title="Gap X" value={t.gapX} min={0} max={200} onChange={(gapX) => set({ gapX })} />
      <IconSlider icon={Move} title="Gap Y" value={t.gapY} min={0} max={200} onChange={(gapY) => set({ gapY })} />
      <IconSlider icon={RotateCw} title="Random rotation" value={t.rotateVar} min={0} max={180} suffix="°" onChange={(rotateVar) => set({ rotateVar })} />
      <IconSlider icon={Scan} title="Random size" value={t.scaleVar} min={0} max={80} suffix="%" onChange={(scaleVar) => set({ scaleVar })} />
      <div className="flex gap-1">
        <IconBtn icon={Shuffle} title="Shuffle" onClick={() => set({ seed: Math.floor(Math.random() * 1000) })} />
        <IconBtn icon={Download} title="Download seamless tile (SVG)" disabled={t.layout === "scatter" || !t.enabled} onClick={onSeamless} className="ml-auto" />
      </div>
    </div>
  );
}

function LiquifyPanel({ state, brush, setBrush, onUndoStroke, onReset, onClose }: { state: TypeboxState; brush: Brush; setBrush: React.Dispatch<React.SetStateAction<Brush>>; onUndoStroke: () => void; onReset: () => void; onClose: () => void }) {
  const n = state.liquify.gestures.length;
  return (
    <div className="tb-pop w-60 space-y-2 p-2.5" role="dialog" aria-label="Liquify brush">
      <div className="flex items-center justify-between">
        <IconChoice<LiquifyMode> value={brush.mode} onChange={(mode) => setBrush((b) => ({ ...b, mode }))} options={[{ id: "push", icon: BrushIcon, title: "Push" }, { id: "pinch", icon: Pinch, title: "Pinch" }, { id: "bulge", icon: Maximize2, title: "Bulge" }, { id: "twirl", icon: RotateCw, title: "Twirl" }]} />
        <IconBtn icon={X} title="Close" onClick={onClose} className="ml-1" />
      </div>
      <IconSlider icon={Droplets} title="Brush size" value={brush.size} min={10} max={600} onChange={(size) => setBrush((b) => ({ ...b, size }))} />
      <IconSlider icon={Move} title="Strength" value={brush.strength} min={5} max={100} suffix="%" onChange={(strength) => setBrush((b) => ({ ...b, strength }))} />
      <IconSlider icon={Scan} title="Hardness" value={brush.hardness} min={0} max={90} suffix="%" onChange={(hardness) => setBrush((b) => ({ ...b, hardness }))} />
      <div className="flex items-center gap-1 text-[13px] text-[var(--s-on-surface-variant)]">
        <IconBtn icon={Undo2} title="Undo last stroke" disabled={!n} onClick={onUndoStroke} />
        <IconBtn icon={X} title="Reset strokes" disabled={!n} onClick={onReset} />
        <span className="tabular-nums">{n}</span>
      </div>
    </div>
  );
}

export default function TypeboxEditor() {
  const active = useContext(StudioActiveContext);
  const [state, setStateRaw] = useState<TypeboxState>(EMPTY_STATE);
  const [objects, setObjectsRaw] = useState<VectorObject[]>(NO_OBJECTS);
  const [created, setCreated] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [tool, setToolRaw] = useState<Tool>("select");
  const [lastShape, setLastShape] = useState<VectorShapeKind>("rectangle");
  const [tab, setTab] = useState<InspectorTab>("appearance");
  const [zoom, setZoom] = useState(0.8);
  const [draw, setDraw] = useState<Draw>({ fill: "#16c784", stroke: "#0b0d12" });
  const [popover, setPopover] = useState<"pattern" | "liquify" | null>(null);
  const [brush, setBrush] = useState<Brush>({ mode: "push", size: 160, strength: 70, hardness: 20 });
  const [guides, setGuides] = useState<Guide[]>([]);
  const [snapOn, setSnapOn] = useState(true);
  const [gridSize, setGridSize] = useState(0);
  const [showRulers, setShowRulers] = useState(true);
  const [fontVersion, setFontVersion] = useState(0);
  const [renderNote, setRenderNote] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [past, setPast] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  const [hasClip, setHasClip] = useState(false);
  const [docName, setDocName] = useState("Untitled");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewBoxRef = useRef<HTMLDivElement | null>(null);
  const artboardRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLTextAreaElement | null>(null);
  const placeInput = useRef<HTMLInputElement | null>(null);
  const fontInput = useRef<HTMLInputElement | null>(null);
  const shardInput = useRef<HTMLInputElement | null>(null);
  const clipboard = useRef<VectorObject[]>([]);
  const fit = useRef(new Map<string, { size: number; w: number; h: number; key: string }>());
  const lastPush = useRef({ key: "", at: 0 });
  const live = useRef({ state, objects, selectedIds, tool });
  useLayoutEffect(() => { live.current = { state, objects, selectedIds, tool }; });

  const flash = useCallback((message: string, ms = 3000) => { setNotice(message); setTimeout(() => setNotice((n) => (n === message ? null : n)), ms); }, []);

  // ---- history -----------------------------------------------------------------
  /** Remembers the current document so Undo can come back to it. Quick repeats with the same key count as one step. */
  const push = useCallback((key = "", before?: VectorObject[]) => {
    const now = Date.now();
    if (key && lastPush.current.key === key && now - lastPush.current.at < 700) { lastPush.current.at = now; return; }
    lastPush.current = { key, at: now };
    const snap = { o: before ?? live.current.objects, s: live.current.state };
    setPast((p) => [...p.slice(-59), snap]);
    setFuture([]);
  }, []);
  const setObjects = useCallback((next: VectorObject[]) => { live.current.objects = next; setObjectsRaw(next); }, []);
  const setState = useCallback((fn: (s: TypeboxState) => TypeboxState) => { const next = fn(live.current.state); live.current.state = next; setStateRaw(next); }, []);
  const change = useCallback((next: VectorObject[], ids?: string[]) => { push(); setObjects(next); if (ids) setSelectedIds(ids); }, [push, setObjects]);
  const undo = useCallback(() => {
    setPast((p) => {
      const snap = p[p.length - 1];
      if (!snap) return p;
      setFuture((f) => [...f, { o: live.current.objects, s: live.current.state }]);
      setObjects(snap.o); setState(() => snap.s);
      setSelectedIds((ids) => ids.filter((id) => snap.o.some((o) => o.id === id)));
      return p.slice(0, -1);
    });
  }, [setObjects, setState]);
  const redo = useCallback(() => {
    setFuture((f) => {
      const snap = f[f.length - 1];
      if (!snap) return f;
      setPast((p) => [...p, { o: live.current.objects, s: live.current.state }]);
      setObjects(snap.o); setState(() => snap.s);
      return f.slice(0, -1);
    });
  }, [setObjects, setState]);

  const setTool = useCallback((t: Tool) => {
    setToolRaw(t);
    if (SHAPE_TOOLS.some((s) => s.tool === t)) setLastShape(t as VectorShapeKind);
  }, []);
  const setDoc = useCallback((patch: Partial<TypeboxState>) => { push("doc"); setState((s) => ({ ...s, ...patch })); }, [push, setState]);

  // ---- persistence -------------------------------------------------------------
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DOC_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as { name?: string; created?: boolean; state?: Partial<TypeboxState>; objects?: VectorObject[]; draw?: Draw };
        if (saved.created) { setCreated(true); setStateRaw(mergeState(saved.state)); live.current.state = mergeState(saved.state); }
        if (Array.isArray(saved.objects)) { setObjectsRaw(saved.objects); live.current.objects = saved.objects; }
        if (saved.draw) setDraw(saved.draw);
        if (typeof saved.name === "string" && saved.name.trim()) setDocName(saved.name);
      }
    } catch { /* an unreadable save starts a fresh document */ }
    setHydrated(true);
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    const id = setTimeout(() => {
      try {
        localStorage.setItem(DOC_KEY, JSON.stringify({ name: docName, created, state: { ...state, customFontUrl: null, customFontName: null }, objects, draw }));
      } catch { /* storage can be full when a large picture is placed */ }
    }, 400);
    return () => clearTimeout(id);
  }, [created, docName, state, objects, draw, hydrated]);

  // ---- fonts -------------------------------------------------------------------
  useEffect(() => {
    const sheets = [
      { id: "typebox-google-fonts", href: "https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;700;900&family=Orbitron:wght@400;700;900&family=Outfit:wght@400;600;700;900&family=Caveat:wght@600;700&family=Oswald:wght@500;700&display=swap" },
      { id: "typebox-pretendard-font", href: "https://cdn.jsdelivr.net/gh/orioncactus/pretendard/dist/web/static/pretendard.css" },
    ];
    let on = true;
    for (const { id, href } of sheets) {
      let link = document.getElementById(id) as HTMLLinkElement | null;
      if (!link) { link = document.createElement("link"); link.id = id; link.rel = "stylesheet"; link.href = href; document.head.appendChild(link); }
      if (link.dataset.loaded === "true" || link.sheet) { link.dataset.loaded = "true"; setFontVersion((v) => v + 1); continue; }
      const l = link;
      l.onload = () => { l.dataset.loaded = "true"; if (on) setFontVersion((v) => v + 1); };
      l.onerror = () => { if (on) setFontVersion((v) => v + 1); };
    }
    return () => { on = false; };
  }, []);

  // ---- text boxes follow their text -------------------------------------------
  useEffect(() => {
    if (!active) return;
    let stale = false;
    const texts = objects.filter((o) => o.type === "text");
    if (!texts.length) return;
    void (async () => {
      const updates = new Map<string, Partial<VectorObject>>();
      for (const o of texts) {
        const key = [o.text, o.fontFamily, o.fontWeight, o.letterSpacing, o.lineHeight, state.customFontName].join("|");
        const last = fit.current.get(o.id);
        // Nothing about this text changed (it was only moved): no need to measure it again.
        if (last && last.key === key && last.size === o.fontSize && Math.abs(o.width - last.w) <= 1 && Math.abs(o.height - last.h) <= 1) continue;
        const m = await measureTextLayer(o, state.customFontName);
        if (stale) return;
        const cx = o.x + o.width / 2, cy = o.y + o.height / 2;
        const sameContent = last && last.key === key && last.size === o.fontSize;
        if (sameContent && Math.abs(o.width - last.w) > 1 && last.w > 0) {
          // The box was dragged larger or smaller: the letters scale with it.
          const size = Math.max(6, Math.round((o.fontSize ?? 120) * (Math.abs(o.width) / last.w)));
          const m2 = await measureTextLayer({ ...o, fontSize: size }, state.customFontName);
          if (stale) return;
          fit.current.set(o.id, { size, w: m2.width, h: m2.height, key });
          updates.set(o.id, { fontSize: size, width: m2.width, height: m2.height, x: o.x, y: o.y });
        } else if (!last || !sameContent || Math.abs(o.width - m.width) > 1 || Math.abs(o.height - m.height) > 1) {
          fit.current.set(o.id, { size: o.fontSize ?? 120, w: m.width, h: m.height, key });
          if (Math.abs(o.width - m.width) > 1 || Math.abs(o.height - m.height) > 1) updates.set(o.id, { width: m.width, height: m.height, x: cx - m.width / 2, y: cy - m.height / 2 });
        }
      }
      if (updates.size && !stale) setObjects(live.current.objects.map((o) => (updates.has(o.id) ? { ...o, ...updates.get(o.id) } : o)));
    })();
    return () => { stale = true; };
  }, [objects, state.customFontName, fontVersion, active, setObjects]);

  // ---- drawing -----------------------------------------------------------------
  const tiled = state.tile.enabled;
  const sceneObjects = objects;
  // One drawing at a time. While a heavy one runs, only the newest change waits for its turn,
  // so dragging a slider never piles up work and freezes the page.
  const drawing = useRef({ busy: false, again: false });
  const drawLatest = useCallback(async () => {
    const d = drawing.current;
    if (d.busy) { d.again = true; return; }
    d.busy = true;
    try {
      do {
        d.again = false;
        const canvas = canvasRef.current;
        if (!canvas) break;
        try {
          const scene = await createScene(live.current.state, live.current.objects);
          if (!d.again) { drawScene(canvas, scene); setRenderNote(null); }
        } catch (err) { setRenderNote(err instanceof Error ? err.message : "Unable to draw this design."); }
        await new Promise((resolve) => setTimeout(resolve, 0));
      } while (d.again);
    } finally { d.busy = false; }
  }, []);
  useEffect(() => {
    if (!active || !created) return;
    const id = setTimeout(() => void drawLatest(), 30);
    return () => clearTimeout(id);
  }, [state, sceneObjects, fontVersion, active, created, drawLatest]);

  /** Zoom keeping the point under the mouse where it is. */
  const anchor = useRef<{ ax: number; ay: number; cx: number; cy: number } | null>(null);
  const zoomAt = useCallback((factor: number, clientX?: number, clientY?: number) => {
    const box = previewBoxRef.current, art = artboardRef.current;
    if (box && art && clientX !== undefined && clientY !== undefined) {
      const a = art.getBoundingClientRect(), b = box.getBoundingClientRect();
      const z = a.width / live.current.state.artboardWidth || 1;
      anchor.current = { ax: (clientX - a.left) / z, ay: (clientY - a.top) / z, cx: clientX - b.left, cy: clientY - b.top };
    } else anchor.current = null;
    setZoom((z) => clampZoom(z * factor));
  }, []);
  useLayoutEffect(() => {
    const box = previewBoxRef.current, art = artboardRef.current, an = anchor.current;
    if (!box || !art || !an) return;
    anchor.current = null;
    const a = art.getBoundingClientRect(), b = box.getBoundingClientRect();
    box.scrollLeft += a.left + an.ax * zoom - (b.left + an.cx);
    box.scrollTop += a.top + an.ay * zoom - (b.top + an.cy);
  }, [zoom]);
  const centerArtboard = useCallback(() => {
    const box = previewBoxRef.current, art = artboardRef.current;
    if (!box || !art) return;
    const a = art.getBoundingClientRect(), b = box.getBoundingClientRect();
    box.scrollLeft += a.left + a.width / 2 - (b.left + b.width / 2);
    box.scrollTop += a.top + a.height / 2 - (b.top + b.height / 2);
  }, []);
  const zoomToSelection = useCallback(() => {
    const box = previewBoxRef.current;
    const chosen = live.current.objects.filter((o) => live.current.selectedIds.includes(o.id));
    if (!box || !chosen.length) return;
    const x0 = Math.min(...chosen.map((o) => Math.min(o.x, o.x + o.width))), x1 = Math.max(...chosen.map((o) => Math.max(o.x, o.x + o.width)));
    const y0 = Math.min(...chosen.map((o) => Math.min(o.y, o.y + o.height))), y1 = Math.max(...chosen.map((o) => Math.max(o.y, o.y + o.height)));
    const z = clampZoom(Math.min((box.clientWidth - 120) / Math.max(1, x1 - x0), (box.clientHeight - 120) / Math.max(1, y1 - y0), 4));
    setZoom(z);
    requestAnimationFrame(() => {
      const art = artboardRef.current;
      if (!art) return;
      const a = art.getBoundingClientRect(), b = box.getBoundingClientRect();
      box.scrollLeft += a.left + ((x0 + x1) / 2) * z - (b.left + b.width / 2);
      box.scrollTop += a.top + ((y0 + y1) / 2) * z - (b.top + b.height / 2);
    });
  }, []);
  const fitToScreen = useCallback(() => {
    const box = previewBoxRef.current;
    if (!box || !box.clientWidth || !box.clientHeight) return;
    const k = Math.min((box.clientWidth - 150) / state.artboardWidth, (box.clientHeight - 90) / state.artboardHeight, 1);
    setZoom(clampZoom(Math.max(0.1, k)));
    requestAnimationFrame(centerArtboard);
  }, [state.artboardWidth, state.artboardHeight, centerArtboard]);
  useLayoutEffect(() => { if (hydrated && created && active) fitToScreen(); }, [fitToScreen, hydrated, created, active]);

  // ---- adding things -----------------------------------------------------------
  const style = useCallback((o: VectorObject): VectorObject => (o.type === "line" ? { ...o, stroke: draw.fill, strokeWidth: 4, fill: "none" } : { ...o, fill: draw.fill, stroke: draw.stroke }), [draw]);
  const addShape = useCallback((kind: VectorShapeKind, x: number, y: number, w: number, h: number) => {
    const small = Math.abs(w) < 6 && Math.abs(h) < 6;
    const o = style(createVectorObject(kind, small ? x - 90 : x, small ? y - 60 : y, small ? 180 : w, small ? 120 : h));
    change([...live.current.objects, o], [o.id]);
    setToolRaw("select");
  }, [change, style]);
  const addPath = useCallback((subs: WorldSub[]) => {
    const base = createVectorObject("rectangle", 0, 0);
    const open = subs.every((s) => !s.closed);
    const o = withSubs({ ...base, name: `Path ${base.id.slice(-4)}`, type: "path", fill: open ? "none" : draw.fill, stroke: open ? draw.fill : draw.stroke, strokeWidth: open ? 4 : 2 }, subs);
    change([...live.current.objects, o], [o.id]);
    setToolRaw("node");
  }, [change, draw]);
  const addText = useCallback((x: number, y: number) => {
    const o = createTextObject(x - 60, y - 66, 120, 132, "Text", draw.fill);
    change([...live.current.objects, o], [o.id]);
    setToolRaw("select"); setTab("appearance");
    setTimeout(() => { textRef.current?.focus(); textRef.current?.select(); }, 60);
  }, [change, draw.fill]);
  const editText = useCallback((id: string) => {
    setSelectedIds([id]); setTab("appearance");
    setTimeout(() => { textRef.current?.focus(); textRef.current?.select(); }, 60);
  }, []);

  const placeFile = useCallback(async (file: File) => {
    const { artboardWidth: aw, artboardHeight: ah } = live.current.state;
    try {
      if (file.type === "image/svg+xml" || /\.svg$/i.test(file.name)) {
        const imported = importSvg(await file.text(), aw, ah);
        if (!imported.length) { flash("That SVG has nothing the editor can use."); return; }
        change([...live.current.objects, ...imported], imported.map((o) => o.id));
        return;
      }
      if (!file.type.startsWith("image/")) { flash("Choose an SVG, PNG, JPG or WebP file."); return; }
      const url: string = await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(r.error); r.readAsDataURL(file); });
      const img = await new Promise<HTMLImageElement>((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error("The picture could not be read.")); i.src = url; });
      let src = url, nw = img.naturalWidth, nh = img.naturalHeight;
      const cap = 3000;
      if (Math.max(nw, nh) > cap) {
        const k = cap / Math.max(nw, nh);
        const c = document.createElement("canvas"); c.width = Math.round(nw * k); c.height = Math.round(nh * k);
        c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
        src = c.toDataURL("image/png"); nw = c.width; nh = c.height;
      }
      const k = Math.min(1, (aw * 0.7) / nw, (ah * 0.7) / nh);
      const w = Math.round(nw * k), h = Math.round(nh * k);
      const o = createImageObject(src, file.name.replace(/\.[^.]+$/, "").slice(0, 30) || "Image", Math.round((aw - w) / 2), Math.round((ah - h) / 2), w, h);
      change([...live.current.objects, o], [o.id]);
    } catch (err) { flash(err instanceof Error ? err.message : "Could not place that file."); }
  }, [change, flash]);

  // Paste: SVG code or a picture from the clipboard.
  useEffect(() => {
    if (!active || !created) return;
    const onPaste = (event: ClipboardEvent) => {
      if (typing(event.target)) return;
      const file = Array.from(event.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
      if (file) { event.preventDefault(); void placeFile(file); return; }
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (!/<svg[\s>]/i.test(text)) return;
      event.preventDefault();
      const imported = importSvg(text, live.current.state.artboardWidth, live.current.state.artboardHeight);
      if (!imported.length) { flash("That SVG has nothing the editor can use."); return; }
      change([...live.current.objects, ...imported], imported.map((o) => o.id));
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [active, created, change, flash, placeFile]);

  // ---- edits on the selection ----------------------------------------------------
  const edit = useCallback((fn: (o: VectorObject) => Partial<VectorObject>, commit = true) => {
    const ids = live.current.selectedIds;
    if (commit) push();
    setObjects(live.current.objects.map((o) => (ids.includes(o.id) ? { ...o, ...fn(o) } : o)));
  }, [push, setObjects]);
  const beginEdit = useCallback(() => push("edit"), [push]);
  const editLook = useCallback((fn: (look: Required<Look>) => Look) => {
    const ids = live.current.selectedIds;
    push("look");
    setObjects(live.current.objects.map((o) => (ids.includes(o.id) ? { ...o, look: { ...fullLook(o), ...fn(fullLook(o)) } } : o)));
  }, [push, setObjects]);

  const select = useCallback((id: string | null, additive = false) => setSelectedIds((cur) => (id ? expandSelection(live.current.objects, cur, id, additive) : [])), []);
  const act = {
    align: (mode: AlignMode) => change(alignObjects(objects, selectedIds, mode, { width: state.artboardWidth, height: state.artboardHeight })),
    distribute: (axis: "x" | "y") => change(distributeObjects(objects, selectedIds, axis)),
    order: (mode: "front" | "back" | "forward" | "backward") => change(reorderObjects(objects, selectedIds, mode)),
    group: () => change(groupObjects(objects, selectedIds, `group-${Date.now()}`)),
    ungroup: () => change(ungroupObjects(objects, selectedIds)),
    duplicate: () => { const c = duplicateObjects(objects, selectedIds, 16); change(c.objects, c.ids); },
    remove: () => change(objects.filter((o) => !selectedIds.includes(o.id)), []),
    toPath: () => change(objects.map((o) => (selectedIds.includes(o.id) && o.type !== "text" && o.type !== "image" ? toPathObject(o) : o))),
    boolean: (op: BooleanOp) => {
      const two = objects.filter((o) => selectedIds.includes(o.id));
      if (two.length !== 2) return;
      const [below, top] = two;
      const r = booleanObjects(op, top, below);
      if (!r) { flash("These shapes leave nothing after combining."); return; }
      change(objects.filter((o) => o.id !== top.id && o.id !== below.id).concat(r), [r.id]);
    },
    random: (keepColors: boolean) => {
      const ids = selectedIds.length ? selectedIds : objects.filter((o) => !o.hidden).map((o) => o.id);
      if (!ids.length) { flash("Add something to the artboard first."); return; }
      const r = randomizeLooks(state, objects, ids, Math.random() * 1e6, keepColors);
      push(); setObjects(r.objects); setState(() => r.state);
    },
    clearEffects: () => change(objects.map((o) => (selectedIds.includes(o.id) ? { ...o, look: { ...defaultLook(), paint: o.type === "image" ? { ...defaultLook().paint, mode: "source" as const } : defaultLook().paint } } : o))),
    selectAll: () => setSelectedIds(objects.filter((o) => !o.hidden && !o.locked).map((o) => o.id)),
    copy: () => { clipboard.current = objects.filter((o) => selectedIds.includes(o.id)); setHasClip(true); },
    cut: () => { clipboard.current = objects.filter((o) => selectedIds.includes(o.id)); setHasClip(true); change(objects.filter((o) => !selectedIds.includes(o.id)), []); },
    paste: () => {
      if (!clipboard.current.length) return;
      const c = duplicateObjects(clipboard.current, clipboard.current.map((o) => o.id), 16);
      const fresh = c.objects.slice(clipboard.current.length);
      change([...objects, ...fresh], c.ids);
      clipboard.current = fresh;
    },
  };

  // ---- keyboard ----------------------------------------------------------------
  useEffect(() => {
    if (!active || !created) return;
    const onKey = (event: KeyboardEvent) => {
      if (typing(event.target) || newOpen) return;
      const { objects: objs, selectedIds: ids } = live.current;
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const has = ids.length > 0;
      if (mod && (key === "z" || key === "y")) { event.preventDefault(); if (key === "y" || event.shiftKey) redo(); else undo(); return; }
      if (mod && key === "a") { event.preventDefault(); act.selectAll(); return; }
      if (mod && key === "g" && has) { event.preventDefault(); if (event.shiftKey) act.ungroup(); else act.group(); return; }
      if (mod && (event.key === "]" || event.key === "[" || event.key === "}" || event.key === "{") && has) {
        event.preventDefault();
        const front = event.key === "]" || event.key === "}";
        act.order(event.shiftKey ? (front ? "front" : "back") : front ? "forward" : "backward");
        return;
      }
      if (mod && key === "c" && has) { event.preventDefault(); act.copy(); return; }
      if (mod && key === "x" && has) { event.preventDefault(); act.cut(); return; }
      if (mod && key === "v" && clipboard.current.length) { event.preventDefault(); act.paste(); return; }
      if (mod && key === "d" && has) { event.preventDefault(); act.duplicate(); return; }
      if ((event.key === "Delete" || event.key === "Backspace") && has) { event.preventDefault(); act.remove(); return; }
      if (event.key === "Escape") { setSelectedIds([]); return; }
      if (event.shiftKey && !mod && (event.code === "Digit1" || event.code === "Digit2")) { event.preventDefault(); if (event.code === "Digit1") fitToScreen(); else zoomToSelection(); return; }
      if (mod && (event.key === "=" || event.key === "+" || event.key === "-")) { event.preventDefault(); zoomAt(event.key === "-" ? 0.8 : 1.25); return; }
      if (has && event.key.startsWith("Arrow")) {
        event.preventDefault();
        const d = event.shiftKey ? 10 : 1;
        const dx = event.key === "ArrowLeft" ? -d : event.key === "ArrowRight" ? d : 0;
        const dy = event.key === "ArrowUp" ? -d : event.key === "ArrowDown" ? d : 0;
        push("nudge");
        setObjects(objs.map((o) => (ids.includes(o.id) && !o.locked ? { ...o, x: o.x + dx, y: o.y + dy } : o)));
        return;
      }
      if (!mod && !event.altKey) {
        const tools: Record<string, Tool> = { v: "select", a: "node", p: "pen", r: "rectangle", e: "ellipse", y: "triangle", s: "star", l: "line", t: "text", h: "hand", z: "zoom", i: "eyedropper" };
        if (tools[key]) setTool(tools[key]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, created, newOpen, objects, selectedIds, state, fitToScreen, zoomToSelection, zoomAt]);

  // ---- pan, zoom tool, eyedropper tool, wheel zoom --------------------------------
  const applyPick = useCallback((hex: string) => {
    if (live.current.selectedIds.length) edit(() => ({ fill: hex }));
    setDraw((d) => ({ ...d, fill: hex }));
  }, [edit]);
  useEffect(() => {
    if (!active || !created) return;
    let space = false;
    let pan: { x: number; y: number; el: HTMLElement; left: number; top: number } | null = null;
    const scroller = () => previewBoxRef.current;
    const onDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || typing(e.target) || (e.target as HTMLElement | null)?.tagName === "BUTTON") return;
      e.preventDefault(); space = true; document.body.style.cursor = "grab";
    };
    const onUp = (e: KeyboardEvent) => { if (e.code === "Space") { space = false; pan = null; document.body.style.cursor = ""; } };
    const onPointerDown = (e: PointerEvent) => {
      const el = scroller();
      if (!el || !el.contains(e.target as Node) || (e.target as HTMLElement).closest("[role=toolbar], [role=dialog]")) return;
      const t = live.current.tool;
      if (space || t === "hand" || e.button === 1) {
        e.preventDefault(); e.stopPropagation();
        pan = { x: e.clientX, y: e.clientY, el, left: el.scrollLeft, top: el.scrollTop };
        document.body.style.cursor = "grabbing";
      } else if (t === "zoom") {
        e.preventDefault(); e.stopPropagation();
        setZoom((z) => clampZoom(z * (e.altKey ? 0.8 : 1.25)));
      } else if (t === "eyedropper") {
        const ED = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
        if (!ED) return;
        e.preventDefault(); e.stopPropagation();
        new ED().open().then((r) => applyPick(r.sRGBHex)).catch(() => undefined);
      }
    };
    const onMove = (e: PointerEvent) => { if (pan) { pan.el.scrollLeft = pan.left - (e.clientX - pan.x); pan.el.scrollTop = pan.top - (e.clientY - pan.y); } };
    const onEnd = () => { if (pan) { pan = null; document.body.style.cursor = space ? "grab" : ""; } };
    const onWheel = (e: WheelEvent) => {
      const el = scroller();
      if (!el || !el.contains(e.target as Node) || (e.target as HTMLElement).closest("[role=dialog], [role=toolbar], [role=menu]")) return;
      e.preventDefault();
      // Scrolling zooms around the mouse. Shift and scroll moves sideways.
      if (e.shiftKey) { el.scrollLeft += e.deltaY || e.deltaX; return; }
      zoomAt(Math.exp(-Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120) * 0.0015), e.clientX, e.clientY);
    };
    window.addEventListener("keydown", onDown); window.addEventListener("keyup", onUp);
    window.addEventListener("pointerdown", onPointerDown, true); window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", onEnd);
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("keydown", onDown); window.removeEventListener("keyup", onUp);
      window.removeEventListener("pointerdown", onPointerDown, true); window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("wheel", onWheel); document.body.style.cursor = "";
    };
  }, [active, created, applyPick, zoomAt]);

  // ---- new document ----------------------------------------------------------
  const createDocument = (v: { width: number; height: number; transparent: boolean; bg: string }) => {
    const next: TypeboxState = { ...EMPTY_STATE, artboardWidth: v.width, artboardHeight: v.height, color: { ...EMPTY_STATE.color, bgColor: v.bg, transparent: v.transparent } };
    live.current.state = next; live.current.objects = NO_OBJECTS;
    setStateRaw(next); setObjectsRaw(NO_OBJECTS); setSelectedIds([]); setPast([]); setFuture([]); setGuides([]); fit.current.clear();
    setPopover(null); setToolRaw("select"); setCreated(true); setNewOpen(false);
  };

  // ---- uploads for fonts and shards -----------------------------------------------
  const onFontFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const name = `TypeboxFont${Date.now()}`;
      const face = await new FontFace(name, await file.arrayBuffer()).load();
      document.fonts.add(face);
      setState((s) => ({ ...s, customFontName: name, customFontUrl: file.name }));
      edit(() => ({ fontFamily: "Custom" }));
      setFontVersion((v) => v + 1);
    } catch { flash("That font file could not be read."); }
  };
  const onShardFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    editLook((l) => ({ boom: { ...l.boom, shape: "svg", shardSvgContent: text, shardSvgName: file.name } }));
  };

  // ---- export ------------------------------------------------------------------
  const keyFor = (extra: object) => itemId({ ...state, ...extra, exportScale: 0, objects });
  const guard = async (name: string, fn: () => Promise<void>) => {
    if (!objects.length && !state.backdrop.type) { flash("The artboard is empty."); return; }
    setBusy(name);
    try { await fn(); } catch (err) { flash(`${name} failed: ${err instanceof Error ? err.message : "unknown error"}`, 4500); } finally { setBusy(null); }
  };
  const exportPng = () => guard("PNG", async () => {
    if (!(await payForDownload("typebox_generation", [keyFor({})]))) return;
    const canvas = document.createElement("canvas");
    drawScene(canvas, await createScene(state, objects), state.exportScale);
    downloadDataUrl(canvas.toDataURL("image/png"), `typebox-${state.artboardWidth}x${state.artboardHeight}@${state.exportScale}x.png`);
    flash("PNG exported");
  });
  const exportPack = () => guard("PNG pack", async () => {
    if (!(await payForDownload("typebox_generation", [keyFor({ pack: true })]))) return;
    const scene = await createScene(state, objects);
    const zip = new JSZip();
    for (const scale of [1, 2, 4]) {
      const canvas = document.createElement("canvas");
      drawScene(canvas, scene, scale);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("The image could not be made.");
      zip.file(`typebox-${state.artboardWidth * scale}x${state.artboardHeight * scale}@${scale}x.png`, blob);
    }
    downloadBlob(await zip.generateAsync({ type: "blob" }), "typebox-png-sizes.zip");
  });
  const exportSvg = () => guard("SVG", async () => {
    if (!(await payForDownload("typebox_generation", [keyFor({})]))) return;
    downloadText(await generateSvgExport(state, objects), "typebox.svg", "image/svg+xml;charset=utf-8");
    flash("SVG exported");
  });
  const exportTile = () => guard("Tile", async () => {
    if (!(await payForDownload("typebox_generation", [keyFor({ seamless: true })]))) return;
    downloadText(await generateSvgExport(state, objects, true), `typebox-seamless-${state.tile.layout}.svg`, "image/svg+xml;charset=utf-8");
  });
  const exportVector = (kind: "pdf" | "eps") => guard(kind.toUpperCase(), async () => {
    const scene = await createScene(state, objects, false);
    if (!(await payForDownload("typebox_generation", [keyFor({ file: kind })]))) return;
    if (kind === "pdf") downloadBlob(new Blob([sceneToPdf(scene) as BlobPart], { type: "application/pdf" }), "typebox.pdf");
    else downloadText(sceneToEps(scene), "typebox.eps", "application/postscript");
    flash(`${kind.toUpperCase()} exported`);
  });
  const exportBatch = (count: number) => guard("Batch", async () => {
    const ids = selectedIds.length ? selectedIds : objects.map((o) => o.id);
    const zip = new JSZip();
    const keys: string[] = [];
    const base = Math.random() * 1e6;
    for (let i = 0; i < count; i++) {
      setBusy(`Creating ${i + 1} of ${count}…`);
      const r = randomizeLooks(state, objects, ids, base + i * 7919, false);
      keys.push(itemId({ ...r.state, exportScale: 0, objects: r.objects }));
      zip.file(`design-${String(i + 1).padStart(2, "0")}.svg`, await generateSvgExport(r.state, r.objects));
      await new Promise((resolve) => setTimeout(resolve));
    }
    const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
    if (!(await payForDownload("typebox_generation", keys))) return;
    downloadBlob(blob, `typebox-${count}-designs.zip`);
  });

  // ---- menus -------------------------------------------------------------------
  const has = selectedIds.length > 0;
  const setStyleFor = (id: EffectType) => editLook(() => ({ activeEffect: id }));
  /* eslint-disable react-hooks/refs -- the menu items only call these functions when clicked */
  const menus: Menu[] = useMemo(() => [
    { label: "File", items: [
      { label: "New artboard…", onClick: () => setNewOpen(true) },
      { label: "Place image or SVG…", onClick: () => placeInput.current?.click() },
      "sep",
      { label: "Export", submenu: [
        { label: `PNG (${state.exportScale}×)`, onClick: exportPng },
        { label: "PNG 1×, 2×, 4× (ZIP)", onClick: exportPack },
        { label: "SVG", onClick: exportSvg },
        { label: "PDF", onClick: () => exportVector("pdf") },
        { label: "EPS", onClick: () => exportVector("eps") },
        { label: "Seamless tile (SVG)", onClick: exportTile, disabled: !state.tile.enabled || state.tile.layout === "scatter" },
      ] },
      { label: "Document setup", onClick: () => setTab("document") },
      { label: "Rename file", onClick: () => { const n = window.prompt("File name", docName); if (n && n.trim()) setDocName(n.trim().slice(0, 60)); } },
    ] },
    { label: "Edit", items: [
      { label: "Undo", shortcut: "Ctrl+Z", onClick: undo, disabled: !past.length },
      { label: "Redo", shortcut: "Ctrl+Shift+Z", onClick: redo, disabled: !future.length },
      "sep",
      { label: "Cut", shortcut: "Ctrl+X", onClick: act.cut, disabled: !has },
      { label: "Copy", shortcut: "Ctrl+C", onClick: act.copy, disabled: !has },
      { label: "Paste", shortcut: "Ctrl+V", onClick: act.paste, disabled: !hasClip },
      { label: "Duplicate", shortcut: "Ctrl+D", onClick: act.duplicate, disabled: !has },
      { label: "Delete", shortcut: "Del", onClick: act.remove, disabled: !has },
      "sep",
      { label: "Select all", shortcut: "Ctrl+A", onClick: act.selectAll, disabled: !objects.length },
      { label: "Deselect", shortcut: "Esc", onClick: () => setSelectedIds([]), disabled: !has },
    ] },
    { label: "Object", items: [
      { label: "Group", shortcut: "Ctrl+G", onClick: act.group, disabled: selectedIds.length < 2 },
      { label: "Ungroup", shortcut: "Ctrl+Shift+G", onClick: act.ungroup, disabled: !objects.some((o) => selectedIds.includes(o.id) && o.groupId) },
      { label: "Arrange", disabled: !has, submenu: [
        { label: "Bring to front", shortcut: "Ctrl+Shift+]", onClick: () => act.order("front") }, { label: "Bring forward", shortcut: "Ctrl+]", onClick: () => act.order("forward") },
        { label: "Send backward", shortcut: "Ctrl+[", onClick: () => act.order("backward") }, { label: "Send to back", shortcut: "Ctrl+Shift+[", onClick: () => act.order("back") },
      ] },
      { label: "Align", disabled: !has, submenu: (["left", "centerX", "right", "top", "centerY", "bottom"] as AlignMode[]).map((m) => ({ label: { left: "Left", centerX: "Centre", right: "Right", top: "Top", centerY: "Middle", bottom: "Bottom" }[m], onClick: () => act.align(m) })) },
      { label: "Pathfinder", disabled: selectedIds.length !== 2, submenu: (["union", "subtract", "intersect", "exclude"] as BooleanOp[]).map((m) => ({ label: m[0].toUpperCase() + m.slice(1), onClick: () => act.boolean(m) })) },
      { label: "Convert to editable path", onClick: act.toPath, disabled: !has },
      "sep",
      { label: "Lock selection", onClick: () => edit(() => ({ locked: true })), disabled: !has },
      { label: "Unlock all", onClick: () => change(objects.map((o) => ({ ...o, locked: false }))), disabled: !objects.some((o) => o.locked) },
      { label: "Hide selection", onClick: () => edit(() => ({ hidden: true })), disabled: !has },
      { label: "Show all", onClick: () => change(objects.map((o) => ({ ...o, hidden: false }))), disabled: !objects.some((o) => o.hidden) },
    ] },
    { label: "Effect", items: [
      { label: "Fill style", disabled: !has, submenu: ([["type", "Solid"], ["dither", "Halftone"], ["line", "Lines"], ["waves", "Wavy lines"], ["crosshatch", "Crosshatch"], ["rings", "Concentric rings"], ["rays", "Rays"], ["mosaic", "Mosaic"], ["lowpoly", "Low poly"], ["truchet", "Maze tiles"], ["confetti", "Confetti fill"], ["slice", "Glitch slice"], ["boom", "Shard boom"], ["crack", "Shatter"], ["pixel", "Pixel split"]] as [EffectType, string][]).map(([id, label]) => ({ label, onClick: () => setStyleFor(id) })) },
      { label: "Distortion", disabled: !has, submenu: ([["none", "None"], ["wave", "Wave"], ["flag", "Flag"], ["arch", "Arch"], ["bulge", "Bulge"], ["pinch", "Pinch"], ["twist", "Twist"], ["ripple", "Ripple"], ["melt", "Melt"], ["rough", "Rough edge"]] as [WarpType, string][]).map(([id, label]) => ({ label, onClick: () => editLook((l) => ({ warp: { ...l.warp, type: id } })) })) },
      { label: "Depth", disabled: !has, submenu: ([["none", "None"], ["shadow", "Shadow"], ["extrude", "3D extrude"], ["echo", "Echo"], ["outline", "Outline rings"]] as [DepthType, string][]).map(([id, label]) => ({ label, onClick: () => editLook((l) => ({ depth: { ...l.depth, type: id } })) })) },
      { label: "Remove effects", onClick: act.clearEffects, disabled: !has },
      "sep",
      { label: "Random design", onClick: () => act.random(false), disabled: !objects.length },
      { label: "Random design, keep colours", onClick: () => act.random(true), disabled: !objects.length },
      { label: "Download variations (ZIP)", disabled: !objects.length, submenu: [5, 10, 25, 50].map((n) => ({ label: `${n} designs`, onClick: () => void exportBatch(n) })) },
      "sep",
      { label: "Pattern maker", checked: state.tile.enabled || popover === "pattern", onClick: () => setPopover((p) => (p === "pattern" ? null : "pattern")) },
      { label: "Liquify brush", checked: popover === "liquify", onClick: () => setPopover((p) => (p === "liquify" ? null : "liquify")) },
    ] },
    { label: "View", items: [
      { label: "Zoom in", shortcut: "Ctrl+=", onClick: () => zoomAt(1.25) },
      { label: "Zoom out", shortcut: "Ctrl+-", onClick: () => zoomAt(0.8) },
      { label: "Fit artboard", shortcut: "Shift+1", onClick: fitToScreen },
      { label: "Zoom to selection", shortcut: "Shift+2", onClick: zoomToSelection, disabled: !has },
      { label: "Zoom to 50%", onClick: () => setZoom(0.5) },
      { label: "Zoom to 200%", onClick: () => setZoom(2) },
      { label: "Actual size (100%)", onClick: () => setZoom(1) },
      "sep",
      { label: "Rulers", checked: showRulers, onClick: () => setShowRulers((v) => !v) },
      { label: "Snap", checked: snapOn, onClick: () => setSnapOn((v) => !v) },
      { label: "Grid", submenu: [0, 10, 20, 50, 100].map((n) => ({ label: n ? `${n} px` : "Off", checked: gridSize === n, onClick: () => setGridSize(n) })) },
      { label: "Clear guides", onClick: () => setGuides([]), disabled: !guides.length },
    ] },
    { label: "Window", items: ([["appearance", "Appearance"], ["effects", "Effects"], ["layers", "Layers"], ["document", "Document"]] as [InspectorTab, string][]).map(([id, label]) => ({ label, checked: tab === id, onClick: () => setTab(id) })),
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [state, objects, selectedIds, docName, hasClip, past.length, future.length, popover, showRulers, snapOn, gridSize, guides.length, tab, draw]);

  /* eslint-enable react-hooks/refs */
  const sel = objects.find((o) => o.id === selectedIds[selectedIds.length - 1]);
  const exportOptions = [
    { label: busy ? `${busy}` : `Download PNG (${state.exportScale}×)`, onClick: exportPng },
    { label: "Download PNG 1×, 2×, 4× (ZIP)", onClick: exportPack },
    { label: "Download Vector SVG", onClick: exportSvg },
    { label: "Download PDF", onClick: () => exportVector("pdf") },
    { label: "Download EPS", onClick: () => exportVector("eps") },
  ];
  const cursor = tool === "hand" ? "grab" : tool === "zoom" ? "zoom-in" : tool === "eyedropper" ? "crosshair" : "default";

  return (
    <>
      <style>{TB_STYLES}</style>
      <input ref={placeInput} type="file" accept="image/*,.svg" className="hidden" aria-label="Place image or SVG" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void placeFile(f); }} />
      <input ref={fontInput} type="file" accept=".ttf,.otf,.woff,.woff2" className="hidden" aria-label="Upload font" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void onFontFile(f); }} />
      <input ref={shardInput} type="file" accept=".svg" className="hidden" aria-label="Load shard SVG" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void onShardFile(f); }} />
      <StudioWorkspace
        exportOptions={created ? exportOptions : undefined}
        exportDisabled={!!busy}
        isExporting={!!busy}
        canvasClassName="typebox-vector-workspace"
        canvasRef={previewBoxRef}
        hudLeft={created ? (
          <div className="flex items-center gap-0.5 rounded-[8px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] pr-1">
            <TypeboxMenuBar menus={menus} />
            <span className="mx-0.5 h-4 w-px bg-[var(--s-outline-variant)]" aria-hidden />
            <input
              value={docName} aria-label="File name" title="File name" spellCheck={false} maxLength={60}
              onChange={(e) => setDocName(e.target.value)} onBlur={() => { if (!docName.trim()) setDocName("Untitled"); }}
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
              className="h-7 w-28 min-w-0 rounded bg-transparent px-1.5 text-[12px] font-medium text-[var(--s-on-surface)] outline-none focus:bg-[var(--s-surface-high)]"
            />
            <span className="mx-0.5 h-4 w-px bg-[var(--s-outline-variant)]" aria-hidden />
            <IconBtn icon={ZoomOut} title="Zoom out" onClick={() => zoomAt(0.8)} />
            <span className="studio-mono w-10 text-center text-[12px] tabular-nums text-[var(--s-on-surface)]" title={`${state.artboardWidth} × ${state.artboardHeight}`}>{Math.round(zoom * 100)}%</span>
            <IconBtn icon={ZoomIn} title="Zoom in" onClick={() => zoomAt(1.25)} />
            <IconBtn icon={Maximize} title="Fit artboard (Shift+1)" onClick={fitToScreen} />
          </div>
        ) : null}
        hudRight={null}
        inspector={created ? (
          <TypeboxInspector
            tab={tab} setTab={setTab} state={state} objects={objects} selectedIds={selectedIds}
            canUndo={past.length > 0} canRedo={future.length > 0} onUndo={undo} onRedo={redo}
            edit={edit} beginEdit={beginEdit} editLook={editLook} setDoc={setDoc}
            onSelect={(id, additive) => select(id, additive)} onChangeAll={(next) => change(next)}
            onMoveLayer={(ids, target, after) => change(moveObjectsTo(objects, ids, target, after))}
            onAlign={act.align} onDistribute={act.distribute} onOrder={act.order} onGroup={act.group} onUngroup={act.ungroup}
            onDuplicate={act.duplicate} onDelete={act.remove} onBoolean={act.boolean} onToPath={act.toPath} onRandom={act.random}
            onShardUpload={() => shardInput.current?.click()} onFontUpload={() => fontInput.current?.click()} textRef={textRef}
          />
        ) : <div />}
        canvas={
          <div
            className="relative flex w-max min-w-full items-center justify-center" style={{ visibility: hydrated ? "visible" : "hidden", minHeight: "100%", padding: "300px 420px" }}
            onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
            onDrop={(e) => { const f = e.dataTransfer.files[0]; if (f) { e.preventDefault(); void placeFile(f); } }}
          >
            {created ? (
              <>
                <TypeboxToolbar
                  tool={tool} setTool={(t) => { setTool(t); }} lastShape={lastShape} setLastShape={setLastShape} onPlace={() => placeInput.current?.click()}
                  fill={sel && sel.fill !== undefined ? sel.fill : draw.fill} stroke={sel ? sel.stroke : draw.stroke}
                  onFill={(hex) => { setDraw((d) => ({ ...d, fill: hex })); if (has) edit(() => ({ fill: hex }), false); }}
                  onStroke={(hex) => { setDraw((d) => ({ ...d, stroke: hex })); if (has) edit(() => ({ stroke: hex }), false); }}
                  onFillStart={() => { if (has) push("swatch"); }}
                  patternOn={state.tile.enabled || popover === "pattern"} onPattern={() => setPopover((p) => (p === "pattern" ? null : "pattern"))}
                  liquifyOn={popover === "liquify"} onLiquify={() => setPopover((p) => (p === "liquify" ? null : "liquify"))}
                  onRandom={() => act.random(false)} boundsRef={previewBoxRef}
                >
                  {popover === "pattern" ? <PatternPanel state={state} setDoc={setDoc} onSeamless={exportTile} onClose={() => setPopover(null)} /> : null}
                  {popover === "liquify" ? (
                  <LiquifyPanel state={state} brush={brush} setBrush={setBrush} onClose={() => setPopover(null)}
                    onUndoStroke={() => setState((s) => ({ ...s, liquify: { gestures: s.liquify.gestures.slice(0, -1) } }))}
                    onReset={() => setState((s) => ({ ...s, liquify: { gestures: [] } }))} />
                ) : null}
                </TypeboxToolbar>
                <div className="flex min-w-0 flex-col items-center gap-2">
                  <div className="relative" style={{ paddingTop: showRulers ? RULER_THICKNESS : 0, paddingLeft: showRulers ? RULER_THICKNESS : 0 }}>
                    {showRulers ? <TypeboxRulers width={state.artboardWidth} height={state.artboardHeight} zoom={zoom} artboardRef={artboardRef} onAddGuide={(g) => setGuides((cur) => [...cur, g])} /> : null}
                    <div
                      ref={artboardRef} data-artboard
                      className="relative overflow-hidden shadow-2xl"
                      style={{ width: state.artboardWidth * zoom, height: state.artboardHeight * zoom, cursor, background: state.color.transparent ? "repeating-conic-gradient(#d4d4d8 0% 25%, #fff 0% 50%) 0 0 / 16px 16px" : undefined }}
                    >
                      <canvas ref={canvasRef} className="block select-none" style={{ width: state.artboardWidth * zoom, height: state.artboardHeight * zoom }} />
                      {popover === "liquify" ? (
                        <LiquifyLayer
                          width={state.artboardWidth} height={state.artboardHeight} zoom={zoom} brush={brush}
                          onStart={(gesture) => { push(); setState((s) => ({ ...s, liquify: { gestures: [...s.liquify.gestures, gesture] } })); }}
                          onPoint={(point) => setState((s) => {
                            const g = s.liquify.gestures;
                            if (!g.length) return s;
                            return { ...s, liquify: { gestures: [...g.slice(0, -1), { ...g[g.length - 1], points: [...g[g.length - 1].points, point] }] } };
                          })}
                        />
                      ) : (
                        <VectorObjectLayer
                          width={state.artboardWidth} height={state.artboardHeight} zoom={zoom} objects={tiled ? NO_OBJECTS : objects}
                          selectedId={selectedIds[selectedIds.length - 1] ?? null} selectedIds={selectedIds} tool={tool}
                          onSelect={(id, additive) => select(id, !!additive)}
                          onChange={(next) => setObjects(next)} onCommit={(before) => push("", before)}
                          onCreate={(kind, x, y, w, h) => addShape(kind as VectorShapeKind, x, y, w, h)} onCreatePath={addPath}
                          onCreateText={addText} onEditText={editText}
                          snap={{ on: snapOn, grid: gridSize, guides, artboard: { width: state.artboardWidth, height: state.artboardHeight } }}
                          onGuides={setGuides} onSelectIds={(ids) => setSelectedIds(expandGroups(objects, ids))}
                        />
                      )}
                    </div>
                  </div>
                  {renderNote ? <span role="alert" className="text-[12px] text-[var(--error,#ef4444)]">{renderNote}</span> : null}
                </div>
              </>
            ) : null}
            {hydrated && (!created || newOpen) ? (
              <TypeboxNewDocument
                initial={{ width: created ? state.artboardWidth : 1080, height: created ? state.artboardHeight : 1080, transparent: state.color.transparent, bg: state.color.bgColor }}
                onCreate={createDocument} onCancel={created ? () => setNewOpen(false) : undefined}
              />
            ) : null}
          </div>
        }
      />
      {notice ? (
        <div className="fixed bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-[8px] bg-[var(--primary)] px-4 py-2 text-[12px] font-semibold text-[var(--s-on-accent)] shadow-xl">
          <Check className="h-4 w-4" />{notice}
        </div>
      ) : null}
    </>
  );
}
