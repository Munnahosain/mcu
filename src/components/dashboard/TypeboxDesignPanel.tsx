"use client";

import React, { useState } from "react";
import StudioSlider from "@/components/dashboard/TypeboxSlider";
import ThemedSelect from "@/components/ui/ThemedSelect";
import GradientEditor from "@/components/dashboard/TypeboxGradientEditor";
import { EyeDropperButton } from "@/components/dashboard/EyeDropperButton";
import LocalFontPicker from "@/components/ui/LocalFontPicker";
import type { Brush } from "@/components/dashboard/TypeboxLiquifyLayer";
import type { LiquifyMode, FontFamily, FontWeight, PixelSettings, TextLayer, TileLayout, BackdropType, DepthType, EffectType, PaintMode, TypeboxState, WarpType } from "@/lib/typebox/types";

const options = <T extends string>(entries: [T, string][]) => entries.map(([value, label]) => ({ value, label }));

export const STYLE_OPTIONS = options<EffectType>([
  ["type", "Solid"], ["dither", "Halftone"], ["line", "Lines"], ["waves", "Wavy lines"], ["crosshatch", "Crosshatch"],
  ["rings", "Concentric rings"], ["rays", "Rays"], ["mosaic", "Mosaic"], ["lowpoly", "Low poly"], ["truchet", "Maze tiles"],
  ["confetti", "Confetti fill"], ["slice", "Glitch slice"], ["boom", "Shard boom"], ["crack", "Shatter"], ["pixel", "Pixel split"],
]);
const WARP_OPTIONS = options<WarpType>([
  ["none", "None"], ["wave", "Wave"], ["flag", "Flag"], ["arch", "Arch"], ["bulge", "Bulge"], ["pinch", "Pinch"],
  ["twist", "Twist"], ["ripple", "Ripple"], ["melt", "Melt"], ["rough", "Rough edge"],
]);
const DEPTH_OPTIONS = options<DepthType>([["none", "None"], ["shadow", "Shadow"], ["extrude", "3D extrude"], ["echo", "Echo"], ["outline", "Outline rings"]]);
const BACKDROP_OPTIONS = options<BackdropType>([["none", "None"], ["sunburst", "Sunburst"], ["rings", "Rings"], ["dots", "Dot grid"], ["confetti", "Confetti"], ["blobs", "Blobs"]]);
const PAINT_OPTIONS = options<PaintMode>([["solid", "One colour"], ["gradient", "Gradient"], ["palette", "Three colours"], ["source", "Original colours"]]);

const SECTION = "rounded-[24px] border border-[var(--card-border)] bg-[var(--card-bg)] p-5 space-y-4 shadow-xl";
const LABEL = "text-xs font-bold uppercase tracking-[0.14em] text-[var(--text-secondary)]";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <span className={LABEL}>{label}</span>
      {children}
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className={LABEL}>{label}</span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-9 w-12 cursor-pointer rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] p-1" />
    </label>
  );
}

type Update = <K extends "warp" | "pattern" | "depth" | "backdrop" | "paint">(key: K, patch: Partial<TypeboxState[K]>) => void;

/** One click designs and batch download. */
export function RandomDesignSection({
  onSurprise,
  onBack,
  canBack,
  onBatch,
  busy,
}: {
  onSurprise: (keepColors: boolean) => void;
  onBack: () => void;
  canBack: boolean;
  onBatch: (count: number, keepColors: boolean) => void;
  busy: string | null;
}) {
  const [keepColors, setKeepColors] = useState(false);
  const [count, setCount] = useState(10);

  return (
    <section className={SECTION}>
      <h2 className="text-base font-extrabold">Unique design</h2>
      <div className="flex gap-2">
        <button type="button" className="studio-hbtn flex-1 justify-center !bg-[var(--primary)] !text-[var(--s-on-accent)]" onClick={() => onSurprise(keepColors)}>
          New random design
        </button>
        <button type="button" className="studio-hbtn" onClick={onBack} disabled={!canBack}>Previous</button>
      </div>
      <label className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
        <span>Keep my colours</span>
        <input type="checkbox" checked={keepColors} onChange={(e) => setKeepColors(e.target.checked)} className="accent-[var(--primary)]" />
      </label>
      <div className="space-y-2 border-t border-[var(--card-border)] pt-3">
        <StudioSlider label="Variations" value={count} min={2} max={50} step={1} onChange={(value) => setCount(Math.round(value))} />
        <button type="button" className="studio-hbtn w-full justify-center" onClick={() => onBatch(count, keepColors)} disabled={busy !== null}>
          {busy ?? `Download ${count} SVG designs (ZIP)`}
        </button>
        <p className="text-[11px] text-[var(--text-muted)]">1 credit per design. Every file is different.</p>
      </div>
    </section>
  );
}

/** Settings for the fills added by the vector engine. */
export function PatternControls({ state, update }: { state: TypeboxState; update: Update }) {
  const p = state.pattern;
  const effect = state.activeEffect;
  const usesAngle = ["waves", "crosshatch", "rays", "mosaic", "confetti"].includes(effect);
  const usesVariation = ["waves", "rings", "rays", "mosaic", "lowpoly", "confetti"].includes(effect);
  return (
    <div className="space-y-3">
      <StudioSlider label="Size" value={p.size} min={4} max={60} step={1} suffix="px" onChange={(size) => update("pattern", { size })} />
      <StudioSlider label="Weight" value={p.weight} min={0.15} max={1} step={0.05} onChange={(weight) => update("pattern", { weight })} />
      {usesAngle && <StudioSlider label="Angle" value={p.angle} min={0} max={180} step={1} suffix="°" onChange={(angle) => update("pattern", { angle })} />}
      {usesVariation && <StudioSlider label="Variation" value={p.variation} min={0} max={100} step={1} onChange={(variation) => update("pattern", { variation })} />}
      <button type="button" className="studio-hbtn w-full justify-center" onClick={() => update("pattern", { seed: Math.floor(Math.random() * 1000) })}>Shuffle pattern</button>
    </div>
  );
}

/** Distortion, depth, colouring and backdrop. */
export function ShapeAndDepthSections({ state, update }: { state: TypeboxState; update: Update }) {
  const { warp, depth, backdrop, paint } = state;
  return (
    <>
      <section className={SECTION}>
        <h2 className="text-base font-extrabold">Shape distortion</h2>
        <ThemedSelect value={warp.type} options={WARP_OPTIONS} onChange={(type) => update("warp", { type: type as WarpType })} ariaLabel="Distortion" />
        {warp.type !== "none" && (
          <>
            <StudioSlider label="Amount" value={warp.amount} min={-100} max={100} step={1} onChange={(amount) => update("warp", { amount })} />
            <StudioSlider label="Frequency" value={warp.frequency} min={0.5} max={4} step={0.1} onChange={(frequency) => update("warp", { frequency })} />
          </>
        )}
      </section>

      <section className={SECTION}>
        <h2 className="text-base font-extrabold">Depth and outline</h2>
        <ThemedSelect value={depth.type} options={DEPTH_OPTIONS} onChange={(type) => update("depth", { type: type as DepthType })} ariaLabel="Depth" />
        {depth.type !== "none" && (
          <>
            <StudioSlider label="Distance" value={depth.distance} min={2} max={80} step={1} suffix="px" onChange={(distance) => update("depth", { distance })} />
            {depth.type !== "outline" && <StudioSlider label="Direction" value={depth.angle} min={0} max={360} step={1} suffix="°" onChange={(angle) => update("depth", { angle })} />}
            {(depth.type === "echo" || depth.type === "outline") && <StudioSlider label="Copies" value={depth.copies} min={1} max={8} step={1} onChange={(copies) => update("depth", { copies })} />}
            <ColorField label="Depth colour" value={depth.color} onChange={(color) => update("depth", { color })} />
          </>
        )}
      </section>

      <section className={SECTION}>
        <h2 className="text-base font-extrabold">Colouring and backdrop</h2>
        <Field label="Colouring">
          <ThemedSelect
            value={paint.mode}
            options={state.sourceMode === "text" ? PAINT_OPTIONS.filter((o) => o.value !== "source") : PAINT_OPTIONS}
            onChange={(mode) => update("paint", { mode: mode as PaintMode })}
            ariaLabel="Colouring"
          />
        </Field>
        {paint.mode === "palette" && (
          <>
            <ColorField label="Colour 2" value={paint.colorB} onChange={(colorB) => update("paint", { colorB })} />
            <ColorField label="Colour 3" value={paint.colorC} onChange={(colorC) => update("paint", { colorC })} />
          </>
        )}
        {paint.mode === "gradient" && (
          <GradientEditor
            value={paint.gradient ?? { type: "linear", angle: paint.angle, stops: [{ pos: 0, color: state.color.textColor }, { pos: 0.5, color: paint.colorB }, { pos: 1, color: paint.colorC }] }}
            onChange={(gradient) => update("paint", { gradient })}
          />
        )}
        <Field label="Backdrop">
          <ThemedSelect value={backdrop.type} options={BACKDROP_OPTIONS} onChange={(type) => update("backdrop", { type: type as BackdropType })} ariaLabel="Backdrop" />
        </Field>
        {backdrop.type !== "none" && (
          <>
            <StudioSlider label="Density" value={backdrop.density} min={1} max={10} step={1} onChange={(density) => update("backdrop", { density })} />
            <ColorField label="Backdrop colour" value={backdrop.color} onChange={(color) => update("backdrop", { color })} />
          </>
        )}
      </section>
    </>
  );
}

/** Text that follows a selected shape or pen path. */
export function TextPathControls({
  state,
  update,
  selectedId,
  selectedName,
}: {
  state: TypeboxState;
  update: (patch: Partial<TypeboxState["textPath"]>) => void;
  selectedId: string | null;
  selectedName: string | null;
}) {
  const t = state.textPath;
  return (
    <div className="space-y-3 rounded-2xl border border-[var(--card-border)] bg-[var(--input-bg)] p-3">
      <label className="flex items-center justify-between">
        <span className={LABEL}>Text on path</span>
        <input type="checkbox" checked={t.enabled} onChange={(e) => update({ enabled: e.target.checked })} className="accent-[var(--primary)]" aria-label="Text on path" />
      </label>
      {t.enabled && (
        <>
          <button type="button" className="studio-hbtn w-full justify-center" disabled={!selectedId} onClick={() => update({ objectId: selectedId })}>
            {selectedId ? `Use ${selectedName ?? "selected shape"}` : "Select a shape or pen path first"}
          </button>
          <p className="text-[11px] text-[var(--text-muted)]">{t.objectId ? "Following the chosen path." : "Draw a pen path or shape, select it, then press the button."}</p>
          <StudioSlider label="Position" value={t.offset} min={0} max={100} step={1} suffix="%" onChange={(offset) => update({ offset })} />
          <label className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Flip side</span>
            <input type="checkbox" checked={t.flip} onChange={(e) => update({ flip: e.target.checked })} className="accent-[var(--primary)]" />
          </label>
        </>
      )}
    </div>
  );
}

const LAYOUT_OPTIONS = options<TileLayout>([["grid", "Grid"], ["halfdrop", "Half drop"], ["brick", "Brick"], ["mirror", "Mirror"], ["scatter", "Scatter"]]);

/** Repeats the whole design (text, image, effects and shapes) as a pattern. */
export function PatternSection({
  state,
  update,
  onSeamless,
}: {
  state: TypeboxState;
  update: (patch: Partial<TypeboxState["tile"]>) => void;
  onSeamless: () => void;
}) {
  const t = state.tile;
  return (
    <section className={SECTION}>
      <label className="flex items-center justify-between">
        <h2 className="text-base font-extrabold">Pattern maker</h2>
        <input type="checkbox" checked={t.enabled} onChange={(e) => update({ enabled: e.target.checked })} className="accent-[var(--primary)]" aria-label="Repeat design as pattern" />
      </label>
      <p className="text-[11px] text-[var(--text-muted)]">Repeats everything on the artboard, shapes and pen paths included. Turn it off to edit shapes.</p>
      {t.enabled && (
        <>
          <Field label="Layout">
            <ThemedSelect value={t.layout} options={LAYOUT_OPTIONS} onChange={(layout) => update({ layout: layout as TileLayout })} ariaLabel="Pattern layout" />
          </Field>
          <StudioSlider label="Size" value={t.scale} min={0.2} max={2} step={0.05} suffix="x" onChange={(scale) => update({ scale })} />
          <div className="grid grid-cols-2 gap-3">
            <StudioSlider label="Gap X" value={t.gapX} min={0} max={200} step={1} suffix="px" onChange={(gapX) => update({ gapX })} />
            <StudioSlider label="Gap Y" value={t.gapY} min={0} max={200} step={1} suffix="px" onChange={(gapY) => update({ gapY })} />
          </div>
          <StudioSlider label="Random rotation" value={t.rotateVar} min={0} max={180} step={1} suffix="°" onChange={(rotateVar) => update({ rotateVar })} />
          <StudioSlider label="Random size" value={t.scaleVar} min={0} max={80} step={1} suffix="%" onChange={(scaleVar) => update({ scaleVar })} />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="studio-hbtn justify-center" onClick={() => update({ seed: Math.floor(Math.random() * 1000) })}>Shuffle</button>
            <button type="button" className="studio-hbtn justify-center" onClick={onSeamless} disabled={t.layout === "scatter"}>Seamless tile SVG</button>
          </div>
        </>
      )}
    </section>
  );
}


const NUMBER_INPUT = "w-full bg-[var(--input-bg)] border border-[var(--card-border)] rounded-xl px-3 py-2 text-xs font-bold text-foreground font-mono";

/** Cell size plus how far the cells drift apart. Equal width and height stay linked. */
export function PixelControls({ value, onChange }: { value: PixelSettings; onChange: (patch: Partial<PixelSettings>) => void }) {
  const linked = value.cellW === value.cellH;
  const size = (key: "cellW" | "cellH") => (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = Math.min(400, Math.max(2, parseInt(event.target.value) || 2));
    onChange(linked ? { cellW: next, cellH: next } : { [key]: next });
  };
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button onClick={() => onChange({ seed: Math.random() * 1000 })} className="text-xs font-bold text-primary hover:underline">Shuffle</button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Cell width (px)">
          <input type="number" value={value.cellW} onChange={size("cellW")} className={NUMBER_INPUT} />
        </Field>
        <Field label="Cell height (px)">
          <input type="number" value={value.cellH} onChange={size("cellH")} className={NUMBER_INPUT} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <StudioSlider label="Gap" value={value.gap} min={0} max={40} step={0.5} suffix="px" onChange={(gap) => onChange({ gap })} />
        <StudioSlider label="Shift" value={value.shift} min={0} max={80} step={1} suffix="px" onChange={(shift) => onChange({ shift })} />
        <StudioSlider label="Turn" value={value.rotate} min={0} max={45} step={1} suffix="°" onChange={(rotate) => onChange({ rotate })} />
        <StudioSlider label="Fade" value={value.fade} min={0} max={80} step={1} suffix="%" onChange={(fade) => onChange({ fade })} />
      </div>
    </div>
  );
}


const WEIGHT_OPTIONS = options<FontWeight>([["100", "Thin 100"], ["300", "Light 300"], ["400", "Regular 400"], ["500", "Medium 500"], ["600", "SemiBold 600"], ["700", "Bold 700"], ["900", "Black 900"]]);
const FONT_CHOICES = ["Pretendard", "Myungjo", "Inter", "Outfit", "Orbitron", "Oswald", "Caveat"].map((value) => ({ value, label: value }));

/** Extra text on the artboard. Each layer has its own text, font, colour, style and position. */
export function TextLayersSection({
  state, setState, activeId, setActiveId,
}: {
  state: TypeboxState;
  setState: React.Dispatch<React.SetStateAction<TypeboxState>>;
  activeId: string | null;
  setActiveId: (id: string | null) => void;
}) {
  const layers = state.textLayers;
  const active = layers.find((l) => l.id === activeId) ?? null;
  const patch = (id: string, change: Partial<TextLayer>) =>
    setState((prev) => ({ ...prev, textLayers: prev.textLayers.map((l) => (l.id === id ? { ...l, ...change } : l)) }));
  const add = () => {
    const id = `text-${Date.now().toString(36)}`;
    const layer: TextLayer = {
      id, name: `Text ${layers.length + 1}`, text: "New text", fontFamily: state.fontFamily, fontWeight: "900",
      fontSize: 120, textAlign: "center", letterSpacing: 0, lineHeight: 1.1, color: state.color.textColor,
      effect: "type", x: 0, y: Math.min(380, 200 + layers.length * 60), rotate: 0,
    };
    setState((prev) => ({ ...prev, textLayers: [...prev.textLayers, layer] }));
    setActiveId(id);
  };
  const remove = (id: string) => {
    setState((prev) => ({ ...prev, textLayers: prev.textLayers.filter((l) => l.id !== id) }));
    if (activeId === id) setActiveId(null);
  };
  const duplicate = (layer: TextLayer) => {
    const id = `text-${Date.now().toString(36)}`;
    setState((prev) => ({ ...prev, textLayers: [...prev.textLayers, { ...layer, id, name: `${layer.name} copy`, x: layer.x + 30, y: layer.y + 30 }] }));
    setActiveId(id);
  };
  const number = (key: "x" | "y" | "rotate") => (event: React.ChangeEvent<HTMLInputElement>) => active && patch(active.id, { [key]: Number(event.target.value) || 0 });

  return (
    <section className={SECTION}>
      <div className="flex items-center justify-between">
        <h2 className="text-base font-extrabold">Text layers</h2>
        <button onClick={add} className="text-xs font-bold text-primary hover:underline">Add text</button>
      </div>
      {!layers.length && <p className="text-[11px] text-[var(--text-muted)]">Add more text, each with its own font, colour and style. Hold Alt and drag on the artboard to move the selected one.</p>}
      {layers.length > 0 && (
        <ul className="space-y-1">
          {layers.map((layer) => (
            <li key={layer.id} className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 text-xs ${layer.id === activeId ? "border-primary bg-primary/10" : "border-[var(--card-border)]"}`}>
              <button className="min-w-0 flex-1 truncate text-left font-bold" onClick={() => setActiveId(layer.id === activeId ? null : layer.id)}>{layer.name}</button>
              <button className="text-[var(--text-secondary)] hover:text-foreground" onClick={() => patch(layer.id, { hidden: !layer.hidden })}>{layer.hidden ? "Show" : "Hide"}</button>
              <button className="text-[var(--text-secondary)] hover:text-foreground" onClick={() => duplicate(layer)}>Copy</button>
              <button className="text-[var(--text-secondary)] hover:text-foreground" onClick={() => remove(layer.id)}>Delete</button>
            </li>
          ))}
        </ul>
      )}
      {active && (
        <div className="space-y-3">
          <Field label="Text">
            <textarea value={active.text} rows={2} onChange={(e) => patch(active.id, { text: e.target.value })} className={`${NUMBER_INPUT} font-sans`} aria-label="Text layer content" />
          </Field>
          <Field label="Font">
            <LocalFontPicker value={active.fontFamily} onChange={(value) => patch(active.id, { fontFamily: value as FontFamily })} ariaLabel="Text layer font" className="w-full" builtInOptions={FONT_CHOICES} />
          </Field>
          <Field label="Weight">
            <ThemedSelect value={active.fontWeight} options={WEIGHT_OPTIONS} onChange={(value) => patch(active.id, { fontWeight: value as FontWeight })} ariaLabel="Text layer weight" />
          </Field>
          <Field label="Style">
            <ThemedSelect value={active.effect} options={STYLE_OPTIONS} onChange={(value) => patch(active.id, { effect: value as EffectType })} ariaLabel="Text layer style" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <StudioSlider label="Size" value={active.fontSize} min={10} max={400} step={1} suffix="px" onChange={(fontSize) => patch(active.id, { fontSize })} />
            <StudioSlider label="Spacing" value={active.letterSpacing} min={-30} max={100} step={1} onChange={(letterSpacing) => patch(active.id, { letterSpacing })} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="X"><input type="number" value={active.x} onChange={number("x")} className={NUMBER_INPUT} /></Field>
            <Field label="Y"><input type="number" value={active.y} onChange={number("y")} className={NUMBER_INPUT} /></Field>
            <Field label="Turn"><input type="number" value={active.rotate} onChange={number("rotate")} className={NUMBER_INPUT} /></Field>
          </div>
          <Field label="Colour">
            <div className="flex items-center gap-2"><input type="color" value={active.color} onChange={(e) => patch(active.id, { color: e.target.value })} className="h-9 w-full cursor-pointer rounded-xl border border-[var(--card-border)] bg-transparent" aria-label="Text layer colour" /><EyeDropperButton onPick={(color) => patch(active.id, { color })} /></div>
          </Field>
        </div>
      )}
    </section>
  );
}


const LIQUIFY_MODES = options<LiquifyMode>([["push", "Push (drag to smear)"], ["pinch", "Pinch (pull in)"], ["bulge", "Bulge (push out)"], ["twirl", "Twirl"]]);

/** Brush settings for the liquify tool, plus undo and reset for the strokes made so far. */
export function LiquifySection({
  state, setState, brush, setBrush, on, setOn,
}: {
  state: TypeboxState;
  setState: React.Dispatch<React.SetStateAction<TypeboxState>>;
  brush: Brush;
  setBrush: React.Dispatch<React.SetStateAction<Brush>>;
  on: boolean;
  setOn: (on: boolean) => void;
}) {
  const count = state.liquify.gestures.length;
  return (
    <section className={SECTION}>
      <label className="flex items-center justify-between">
        <h2 className="text-base font-extrabold">Liquify brush</h2>
        <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} className="accent-[var(--primary)]" aria-label="Liquify brush" />
      </label>
      <p className="text-[11px] text-[var(--text-muted)]">Drag on the artboard to push the artwork around like liquid. It bends the final result, text layers included, not shape objects.</p>
      {on && (
        <>
          <Field label="Brush">
            <ThemedSelect value={brush.mode} options={LIQUIFY_MODES} onChange={(mode) => setBrush((b) => ({ ...b, mode: mode as LiquifyMode }))} ariaLabel="Liquify brush mode" />
          </Field>
          <StudioSlider label="Brush size" value={brush.size} min={10} max={600} step={1} suffix="px" onChange={(size) => setBrush((b) => ({ ...b, size }))} />
          <StudioSlider label="Strength" value={brush.strength} min={5} max={100} step={1} suffix="%" onChange={(strength) => setBrush((b) => ({ ...b, strength }))} />
          <StudioSlider label="Hardness" value={brush.hardness} min={0} max={90} step={1} suffix="%" onChange={(hardness) => setBrush((b) => ({ ...b, hardness }))} />
        </>
      )}
      <div className="flex items-center justify-between text-xs">
        <span className="text-[var(--text-secondary)]">{count} stroke{count === 1 ? "" : "s"}</span>
        <div className="flex gap-3">
          <button disabled={!count} onClick={() => setState((prev) => ({ ...prev, liquify: { gestures: prev.liquify.gestures.slice(0, -1) } }))} className="font-bold text-primary hover:underline disabled:opacity-40">Undo stroke</button>
          <button disabled={!count} onClick={() => setState((prev) => ({ ...prev, liquify: { gestures: [] } }))} className="font-bold text-primary hover:underline disabled:opacity-40">Reset</button>
        </div>
      </div>
    </section>
  );
}
