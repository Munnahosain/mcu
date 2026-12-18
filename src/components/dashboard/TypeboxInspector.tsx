"use client";

import React, { useRef, useState } from "react";
import {
  AlignCenter, AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceBetween, AlignLeft, AlignRight,
  AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceBetween, ArrowDownToLine, ArrowUpToLine, ArrowDown, ArrowUp, Ban, Blend, Bomb, CaseSensitive, Circle, CircleDot,
  Combine, Copy, Diamond, Dices, Droplet, FileUp, Frame, Group as GroupIcon, Hash, Hexagon, LayoutGrid, Layers, Maximize2, Merge, Minus, MoveHorizontal, MoveVertical,
  Palette, Percent, Plus, Redo2, RotateCw, Route, Ruler, Scissors, Shapes, Shuffle, SlidersHorizontal, Sparkles, Split, Square, SquareDashed, SquareMinus, Star, Sun, Target,
  Trash2, Triangle, Type, Ungroup, Undo2, Waves, Wand2, Zap, Grid3x3, Spline, Move, ScanLine, Brush, type LucideIcon,
} from "lucide-react";
import type { VectorObject } from "@/lib/typebox/document";
import { fullLook, type Look } from "@/lib/typebox/look";
import type { BoomOrigin, BoomShape, DepthType, DitherShape, EffectType, FontFamily, FontWeight, GradientSpec, PaintMode, SliceMode, TextAlign, TypeboxState, WarpType, BackdropType } from "@/lib/typebox/types";
import type { AlignMode, BooleanOp } from "@/lib/typebox/paths";
import GradientEditor from "@/components/dashboard/TypeboxGradientEditor";
import { EyeDropperButton } from "@/components/dashboard/EyeDropperButton";
import { PatternControls, PixelControls } from "@/components/dashboard/TypeboxDesignPanel";
import TypeboxLayers from "@/components/dashboard/TypeboxLayers";
import { Group, IconBtn, IconChoice, IconSlider, Swatch } from "@/components/dashboard/TypeboxUi";
import { IconButton, SettingsSearch, SettingsSection, TabbedPanel, type SettingsSearchItem, type TabbedPanelTab } from "@/components/ui/SettingsKit";
import { Layers as KitLayers, LayoutGrid as KitLayoutGrid, Palette as KitPalette, RotateCcw as KitRotateCcw, Sparkles as KitSparkles } from "@/components/ui/kit-icons";
import LocalFontPicker from "@/components/ui/LocalFontPicker";
import ThemedSelect from "@/components/ui/ThemedSelect";

export type InspectorTab = "appearance" | "effects" | "layers" | "document";

const opts = <T extends string>(entries: [T, string][]) => entries.map(([value, label]) => ({ value, label }));
const STYLES: { id: EffectType; icon: LucideIcon; title: string }[] = [
  { id: "type", icon: Square, title: "Solid" }, { id: "dither", icon: CircleDot, title: "Halftone" }, { id: "line", icon: Minus, title: "Lines" },
  { id: "waves", icon: Waves, title: "Wavy lines" }, { id: "crosshatch", icon: Hash, title: "Crosshatch" }, { id: "rings", icon: Target, title: "Concentric rings" },
  { id: "rays", icon: Sun, title: "Rays" }, { id: "mosaic", icon: LayoutGrid, title: "Mosaic" }, { id: "lowpoly", icon: Triangle, title: "Low poly" },
  { id: "truchet", icon: Route, title: "Maze tiles" }, { id: "confetti", icon: Sparkles, title: "Confetti fill" }, { id: "slice", icon: Scissors, title: "Glitch slice" },
  { id: "boom", icon: Bomb, title: "Shard boom" }, { id: "crack", icon: Zap, title: "Shatter" }, { id: "pixel", icon: Grid3x3, title: "Pixel split" },
];
const WARPS = opts<WarpType>([["none", "No distortion"], ["wave", "Wave"], ["flag", "Flag"], ["arch", "Arch"], ["bulge", "Bulge"], ["pinch", "Pinch"], ["twist", "Twist"], ["ripple", "Ripple"], ["melt", "Melt"], ["rough", "Rough edge"]]);
const DEPTHS = opts<DepthType>([["none", "No depth"], ["shadow", "Shadow"], ["extrude", "3D extrude"], ["echo", "Echo"], ["outline", "Outline rings"]]);
const BACKDROPS = opts<BackdropType>([["none", "No backdrop"], ["sunburst", "Sunburst"], ["rings", "Rings"], ["dots", "Dot grid"], ["confetti", "Confetti"], ["blobs", "Blobs"]]);
const WEIGHTS = opts<FontWeight>([["100", "Thin 100"], ["300", "Light 300"], ["400", "Regular 400"], ["500", "Medium 500"], ["600", "SemiBold 600"], ["700", "Bold 700"], ["900", "Black 900"]]);
const BOOM_ORIGINS = opts<BoomOrigin>([["center", "Center"], ["glyph", "Per glyph"], ["top", "Top"], ["bottom", "Bottom"], ["left", "Left"], ["right", "Right"], ["top-left", "Top left"], ["top-right", "Top right"], ["bottom-left", "Bottom left"], ["bottom-right", "Bottom right"]]);
const FONTS = ["Pretendard", "Myungjo", "Inter", "Outfit", "Orbitron", "Oswald", "Caveat"].map((value) => ({ value, label: value }));
const NUM = "w-full min-w-0 rounded-[5px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] px-1.5 py-1 text-[12px] tabular-nums text-[var(--s-on-surface)] outline-none focus:border-[var(--primary)]";

export interface InspectorProps {
  tab: InspectorTab; setTab: (t: InspectorTab) => void;
  state: TypeboxState;
  objects: VectorObject[]; selectedIds: string[];
  canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void;
  /** Applies a change to every selected layer. Pass `commit: false` while a slider is dragged. */
  edit: (fn: (o: VectorObject) => Partial<VectorObject>, commit?: boolean) => void;
  beginEdit: () => void;
  editLook: (fn: (look: Required<Look>) => Look) => void;
  setDoc: (patch: Partial<TypeboxState>) => void;
  onSelect: (id: string, additive: boolean) => void;
  onChangeAll: (next: VectorObject[]) => void;
  onMoveLayer: (ids: string[], target: string, after: boolean) => void;
  onAlign: (mode: AlignMode) => void; onDistribute: (axis: "x" | "y") => void;
  onOrder: (mode: "front" | "back" | "forward" | "backward") => void;
  onGroup: () => void; onUngroup: () => void; onDuplicate: () => void; onDelete: () => void;
  onBoolean: (op: BooleanOp) => void; onToPath: () => void;
  onRandom: (keepColors: boolean) => void;
  onShardUpload: () => void; onFontUpload: () => void;
  textRef: React.RefObject<HTMLTextAreaElement | null>;
}

const ALIGNS: [AlignMode, LucideIcon, string][] = [
  ["left", AlignStartVertical, "Align left"], ["centerX", AlignCenterVertical, "Align centre"], ["right", AlignEndVertical, "Align right"],
  ["top", AlignStartHorizontal, "Align top"], ["centerY", AlignCenterHorizontal, "Align middle"], ["bottom", AlignEndHorizontal, "Align bottom"],
];
const BOOLS: [BooleanOp, LucideIcon, string][] = [["union", Merge, "Union"], ["subtract", SquareMinus, "Subtract"], ["intersect", Combine, "Intersect"], ["exclude", Split, "Exclude"]];
const TABS: [InspectorTab, LucideIcon, string][] = [["appearance", Palette, "Appearance"], ["effects", Wand2, "Effects"], ["layers", Layers, "Layers"], ["document", Frame, "Document"]];

function gradientOf(o: VectorObject): GradientSpec | null {
  if (o.gradient) return o.gradient;
  return o.fillB ? { type: "linear", angle: o.gradientAngle ?? 90, stops: [{ pos: 0, color: o.fill }, { pos: 1, color: o.fillB }] } : null;
}

function Num({ title, icon: Icon, value, onChange, onStart, step = 1 }: { title: string; icon: LucideIcon; value: number; onChange: (v: number) => void; onStart?: () => void; step?: number }) {
  return (
    <label className="flex items-center gap-1" title={title}>
      <Icon width={12} height={12} strokeWidth={1.8} className="shrink-0 text-[var(--s-on-surface-variant)]" aria-hidden />
      <input type="number" step={step} aria-label={title} className={NUM} value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0} onFocus={onStart} onChange={(e) => onChange(Number(e.target.value) || 0)} />
    </label>
  );
}

export default function TypeboxInspector({ textRef, ...p }: InspectorProps) {
  const { state, objects, selectedIds, edit, beginEdit, editLook } = p;
  const chosen = objects.filter((o) => selectedIds.includes(o.id));
  const sel = chosen[chosen.length - 1] ?? null;
  const multi = chosen.length > 1;
  const [keepColors, setKeepColors] = useState(false);
  const grad = sel ? gradientOf(sel) : null;
  const look = sel ? fullLook(sel) : null;
  const pseudo = look ? ({ ...state, ...look } as TypeboxState) : state;
  const lookPatch = <K extends "dither" | "line" | "slice" | "boom" | "crack" | "pixel" | "warp" | "pattern" | "depth" | "paint">(key: K, patch: Partial<Look[K] & object>) =>
    editLook((l) => ({ [key]: { ...l[key], ...patch } } as Look));
  const effect = look?.activeEffect ?? "type";
  const fontInput = useRef<HTMLInputElement | null>(null);
  void fontInput;

  const setFill = (fill: string, commit = false) => edit(() => ({ fill }), commit);
  const isLine = sel?.type === "line";

  const appearance = sel ? (
    <>
      <Group icon={Move} title="Position and size">
        <div className="grid grid-cols-2 gap-1.5">
          <Num title="X" icon={MoveHorizontal} value={sel.x} onStart={beginEdit} onChange={(x) => edit(() => ({ x }), false)} />
          <Num title="Y" icon={MoveVertical} value={sel.y} onStart={beginEdit} onChange={(y) => edit(() => ({ y }), false)} />
          {sel.type !== "text" ? <Num title="Width" icon={Maximize2} value={Math.abs(sel.width)} onStart={beginEdit} onChange={(width) => edit(() => ({ width: Math.max(1, width) }), false)} /> : null}
          {sel.type !== "text" ? <Num title="Height" icon={Maximize2} value={Math.abs(sel.height)} onStart={beginEdit} onChange={(height) => edit(() => ({ height: Math.max(1, height) }), false)} /> : null}
          <Num title="Rotate" icon={RotateCw} value={sel.rotation} onStart={beginEdit} onChange={(rotation) => edit(() => ({ rotation }), false)} />
        </div>
      </Group>

      {sel.type === "text" ? (
        <Group icon={Type} title="Text">
          <textarea
            ref={textRef} rows={2} value={sel.text ?? ""} aria-label="Text" onFocus={beginEdit}
            onChange={(e) => edit(() => ({ text: e.target.value, name: e.target.value.split("\n")[0].slice(0, 24) || "Text" }), false)}
            className={`${NUM} resize-y font-sans text-[13px]`}
          />
          <LocalFontPicker
            value={sel.fontFamily ?? "Pretendard"} onChange={(v) => edit(() => ({ fontFamily: v as FontFamily }))} ariaLabel="Font" className="w-full"
            builtInOptions={[...FONTS, { value: "Custom", label: "My font" }]}
          />
          <div className="flex items-center gap-1.5">
            <div className="min-w-0 flex-1"><ThemedSelect value={sel.fontWeight ?? "900"} options={WEIGHTS} onChange={(v) => edit(() => ({ fontWeight: v as FontWeight }))} ariaLabel="Weight" /></div>
            <IconBtn icon={FileUp} title="Upload font file" onClick={p.onFontUpload} />
          </div>
          <IconChoice<TextAlign> value={sel.textAlign ?? "center"} onChange={(textAlign) => edit(() => ({ textAlign }))} options={[{ id: "left", icon: AlignLeft, title: "Left" }, { id: "center", icon: AlignCenter, title: "Centre" }, { id: "right", icon: AlignRight, title: "Right" }]} />
          <IconSlider icon={CaseSensitive} title="Font size" value={sel.fontSize ?? 120} min={8} max={600} suffix="" onStart={beginEdit} onChange={(fontSize) => edit(() => ({ fontSize }), false)} />
          <IconSlider icon={MoveHorizontal} title="Letter spacing" value={sel.letterSpacing ?? 0} min={-30} max={120} onStart={beginEdit} onChange={(letterSpacing) => edit(() => ({ letterSpacing }), false)} />
          <IconSlider icon={MoveVertical} title="Line height" value={sel.lineHeight ?? 1.1} min={0.6} max={3} step={0.05} onStart={beginEdit} onChange={(lineHeight) => edit(() => ({ lineHeight }), false)} />
        </Group>
      ) : null}

      <Group icon={Droplet} title="Fill and stroke">
        <div className="flex flex-wrap items-center gap-1.5">
          <Swatch title="Fill" icon={Square} value={sel.fill} disabled={isLine} onStart={beginEdit} onChange={(v) => setFill(v, false)} />
          <EyeDropperButton onPick={(hex) => setFill(hex, true)} />
          {sel.type !== "text" && sel.type !== "image" && !isLine ? <IconBtn icon={Ban} title="No fill" active={sel.fill === "none"} onClick={() => edit((o) => ({ fill: o.fill === "none" ? "#16c784" : "none" }))} /> : null}
          <IconBtn icon={Blend} title="Gradient" active={!!grad} disabled={isLine || sel.fill === "none"} onClick={() => edit((o) => ({ fillB: undefined, gradient: gradientOf(o) ? undefined : { type: "linear", angle: 90, stops: [{ pos: 0, color: o.fill }, { pos: 1, color: "#3b82f6" }] } }))} />
        </div>
        {grad ? <GradientEditor value={grad} onCommit={beginEdit} onChange={(gradient) => edit(() => ({ fillB: undefined, gradient }), false)} /> : null}
        {sel.type !== "text" && sel.type !== "image" ? (
          <>
            <div className="flex items-center gap-1.5">
              <Swatch title="Stroke" icon={SquareDashed} value={sel.stroke} onStart={beginEdit} onChange={(stroke) => edit(() => ({ stroke }), false)} />
              <EyeDropperButton onPick={(stroke) => edit(() => ({ stroke }))} />
            </div>
            <IconSlider icon={Ruler} title="Stroke width" value={sel.strokeWidth} min={0} max={60} onStart={beginEdit} onChange={(strokeWidth) => edit(() => ({ strokeWidth }), false)} />
          </>
        ) : null}
        <IconSlider icon={Percent} title="Opacity" value={sel.opacity} min={0} max={1} step={0.05} onStart={beginEdit} onChange={(opacity) => edit(() => ({ opacity }), false)} />
        {sel.type === "rectangle" ? <IconSlider icon={Square} title="Corner radius" value={sel.radius ?? 0} min={0} max={Math.max(1, Math.round(Math.min(Math.abs(sel.width), Math.abs(sel.height)) / 2))} onStart={beginEdit} onChange={(radius) => edit(() => ({ radius }), false)} /> : null}
      </Group>

      <SettingsSection title="Advanced" defaultOpen={false}>
        {!isLine && sel.type !== "image" && sel.type !== "text" ? (
          <Group icon={Layers} title="Shadow and split" action={<div className="flex gap-1">
            <IconBtn icon={Copy} title="Shadow" active={!!sel.shadow} onClick={() => edit((o) => ({ shadow: o.shadow ? undefined : { x: 12, y: 12, color: "#000000", opacity: 0.35 } }))} />
            <IconBtn icon={Grid3x3} title="Pixel split" active={!!sel.split} disabled={sel.fill === "none"} onClick={() => edit((o) => ({ split: o.split ? undefined : { cellW: 20, cellH: 20, gap: 0, shift: 0, rotate: 0, fade: 0, seed: 1 } }))} />
          </div>}>
            {sel.shadow ? (
              <>
                <IconSlider icon={MoveHorizontal} title="Shadow X" value={sel.shadow.x} min={-80} max={80} onStart={beginEdit} onChange={(x) => edit((o) => ({ shadow: o.shadow && { ...o.shadow, x } }), false)} />
                <IconSlider icon={MoveVertical} title="Shadow Y" value={sel.shadow.y} min={-80} max={80} onStart={beginEdit} onChange={(y) => edit((o) => ({ shadow: o.shadow && { ...o.shadow, y } }), false)} />
                <div className="flex items-center gap-2">
                  <Swatch title="Shadow colour" value={sel.shadow.color} onStart={beginEdit} onChange={(color) => edit((o) => ({ shadow: o.shadow && { ...o.shadow, color } }), false)} />
                  <div className="min-w-0 flex-1"><IconSlider icon={Percent} title="Shadow strength" value={sel.shadow.opacity} min={0.05} max={1} step={0.05} onStart={beginEdit} onChange={(opacity) => edit((o) => ({ shadow: o.shadow && { ...o.shadow, opacity } }), false)} /></div>
                </div>
              </>
            ) : null}
            {sel.split ? <PixelControls value={sel.split} onChange={(patch) => edit((o) => ({ split: o.split && { ...o.split, ...patch } }), false)} /> : null}
          </Group>
        ) : null}

        {sel.type === "image" ? (
          <Group icon={Shapes} title="Trace to vector" action={<IconBtn icon={Shapes} title="Trace to vector (needed for SVG output)" active={!!sel.vector} onClick={() => edit((o) => ({ vector: !o.vector }))} />}>
            {sel.vector ? (
              <>
                <IconSlider icon={Spline} title="Smoothness" value={fullLook(sel).trace.smoothness} min={0} max={100} onChange={(smoothness) => editLook((l) => ({ trace: { ...l.trace, smoothness } }))} />
                <IconSlider icon={Diamond} title="Corner sharpness" value={fullLook(sel).trace.corners} min={0} max={100} onChange={(corners) => editLook((l) => ({ trace: { ...l.trace, corners } }))} />
                <IconSlider icon={Palette} title="Colours" value={fullLook(sel).trace.colors} min={2} max={12} onChange={(colors) => editLook((l) => ({ trace: { ...l.trace, colors } }))} />
              </>
            ) : null}
          </Group>
        ) : null}

        <Group icon={Shapes} title="Arrange and combine">
          <div className="grid grid-cols-6 gap-1">
            <IconBtn icon={ArrowUpToLine} title="Bring to front" onClick={() => p.onOrder("front")} className="!w-full" />
            <IconBtn icon={ArrowUp} title="Bring forward" onClick={() => p.onOrder("forward")} className="!w-full" />
            <IconBtn icon={ArrowDown} title="Send backward" onClick={() => p.onOrder("backward")} className="!w-full" />
            <IconBtn icon={ArrowDownToLine} title="Send to back" onClick={() => p.onOrder("back")} className="!w-full" />
            <IconBtn icon={GroupIcon} title="Group" disabled={!multi} onClick={p.onGroup} className="!w-full" />
            <IconBtn icon={Ungroup} title="Ungroup" disabled={!chosen.some((o) => o.groupId)} onClick={p.onUngroup} className="!w-full" />
          </div>
          <div className="grid grid-cols-6 gap-1">
            {BOOLS.map(([op, icon, title]) => <IconBtn key={op} icon={icon} title={title} disabled={chosen.length !== 2 || chosen.some((o) => o.type === "text" || o.type === "image")} onClick={() => p.onBoolean(op)} className="!w-full" />)}
            <IconBtn icon={Spline} title="Convert to editable path" disabled={sel.type === "path" || sel.type === "text" || sel.type === "image"} onClick={p.onToPath} className="!w-full" />
            <IconBtn icon={Copy} title="Duplicate" onClick={p.onDuplicate} className="!w-full" />
          </div>
        </Group>
      </SettingsSection>
    </>
  ) : (
    <div className="flex h-28 items-center justify-center text-[12px] text-[var(--s-on-surface-variant)]" aria-label="Nothing selected">Select a layer</div>
  );

  const effects = sel && look ? (
    <>
      <Group icon={Wand2} title="Style" action={<div className="flex items-center gap-1">
        <IconBtn icon={Palette} title="Keep colours when randomising" active={keepColors} size={13} onClick={() => setKeepColors((v) => !v)} />
        <IconBtn icon={Dices} title="Random design for the selected layers" size={14} onClick={() => p.onRandom(keepColors)} />
      </div>}>
        <div className="grid grid-cols-5 gap-1" role="radiogroup" aria-label="Fill style">
          {STYLES.map((s) => <IconBtn key={s.id} icon={s.icon} title={s.title} active={effect === s.id} className="!w-full" onClick={() => editLook(() => ({ activeEffect: s.id }))} />)}
        </div>
        {effect === "dither" ? (
          <>
            <IconChoice<DitherShape> columns={8} value={look.dither.shape} onChange={(shape) => lookPatch("dither", { shape })} options={([["dot", Circle], ["square", Square], ["diamond", Diamond], ["triangle", Triangle], ["hexagon", Hexagon], ["star", Star], ["cross", Plus], ["ring", CircleDot]] as [DitherShape, LucideIcon][]).map(([id, icon]) => ({ id, icon, title: id }))} />
            <IconSlider icon={Maximize2} title="Cell size" value={look.dither.cellSize} min={3} max={45} onChange={(cellSize) => lookPatch("dither", { cellSize })} />
            <IconSlider icon={Circle} title="Dot size" value={look.dither.dotSize} min={0.1} max={1.5} step={0.05} onChange={(dotSize) => lookPatch("dither", { dotSize })} />
            <IconSlider icon={RotateCw} title="Angle" value={look.dither.angle} min={0} max={360} suffix="°" onChange={(angle) => lookPatch("dither", { angle })} />
          </>
        ) : null}
        {effect === "line" ? (
          <>
            <IconSlider icon={Minus} title="Thickness" value={look.line.thickness} min={1} max={30} onChange={(thickness) => lookPatch("line", { thickness })} />
            <IconSlider icon={MoveVertical} title="Gap" value={look.line.gap} min={1} max={40} onChange={(gap) => lookPatch("line", { gap })} />
            <IconSlider icon={RotateCw} title="Angle" value={look.line.angle} min={0} max={360} suffix="°" onChange={(angle) => lookPatch("line", { angle })} />
            <IconSlider icon={Move} title="Offset" value={look.line.offset} min={0} max={100} onChange={(offset) => lookPatch("line", { offset })} />
            <IconBtn icon={Shuffle} title="Shuffle" onClick={() => lookPatch("line", { seed: Math.random() * 1000 })} />
          </>
        ) : null}
        {["waves", "crosshatch", "rings", "rays", "mosaic", "lowpoly", "truchet", "confetti"].includes(effect) ? (
          <PatternControls state={pseudo} update={(key, patch) => lookPatch(key as "pattern", patch as never)} />
        ) : null}
        {effect === "slice" ? (
          <>
            <div className="flex items-center gap-1.5">
              <div className="min-w-0 flex-1"><IconChoice<SliceMode> value={look.slice.mode} onChange={(mode) => lookPatch("slice", { mode })} options={[{ id: "alternate", icon: ScanLine, title: "Alternate" }, { id: "random", icon: Shuffle, title: "Random" }]} /></div>
              <IconBtn icon={Dices} title="Shuffle" onClick={() => lookPatch("slice", { seed: Math.random() * 1000 })} />
            </div>
            <IconSlider icon={Scissors} title="Pieces" value={look.slice.pieces} min={2} max={60} onChange={(pieces) => lookPatch("slice", { pieces })} />
            <IconSlider icon={MoveHorizontal} title="Offset shift" value={look.slice.offset} min={-180} max={180} onChange={(offset) => lookPatch("slice", { offset })} />
          </>
        ) : null}
        {effect === "boom" ? (
          <>
            <div className="flex items-center gap-1.5">
              <div className="min-w-0 flex-1"><ThemedSelect value={look.boom.origin} options={BOOM_ORIGINS} onChange={(v) => lookPatch("boom", { origin: v as BoomOrigin })} ariaLabel="Boom origin" /></div>
              <IconBtn icon={Dices} title="Shuffle" onClick={() => lookPatch("boom", { seed: Math.random() * 1000 })} />
            </div>
            <IconChoice<BoomShape> value={look.boom.shape} onChange={(shape) => lookPatch("boom", { shape })} options={[{ id: "dot", icon: Circle, title: "Dot" }, { id: "square", icon: Square, title: "Square" }, { id: "triangle", icon: Triangle, title: "Triangle" }, { id: "svg", icon: FileUp, title: "Your SVG shard" }]} />
            {look.boom.shape === "svg" ? <IconBtn icon={FileUp} title={look.boom.shardSvgName ? `Shard: ${look.boom.shardSvgName}` : "Load shard SVG"} onClick={p.onShardUpload} /> : null}
            <IconSlider icon={Maximize2} title="Shard size" value={look.boom.shardSize} min={2} max={50} onChange={(shardSize) => lookPatch("boom", { shardSize })} />
            <IconSlider icon={Sparkles} title="Spread" value={look.boom.spread} min={0} max={200} onChange={(spread) => lookPatch("boom", { spread })} />
          </>
        ) : null}
        {effect === "crack" ? (
          <>
            <IconSlider icon={Zap} title="Pieces" value={look.crack.pieces} min={4} max={80} onChange={(pieces) => lookPatch("crack", { pieces })} />
            <IconSlider icon={MoveHorizontal} title="Gap" value={look.crack.gap} min={0} max={30} onChange={(gap) => lookPatch("crack", { gap })} />
            <IconSlider icon={Shuffle} title="Scatter" value={look.crack.scatter} min={0} max={100} onChange={(scatter) => lookPatch("crack", { scatter })} />
            <IconSlider icon={Sparkles} title="Spread" value={look.crack.spread} min={0} max={100} onChange={(spread) => lookPatch("crack", { spread })} />
            <IconBtn icon={Dices} title="Shuffle" onClick={() => lookPatch("crack", { seed: Math.random() * 1000 })} />
          </>
        ) : null}
        {effect === "pixel" ? <PixelControls value={look.pixel} onChange={(patch) => lookPatch("pixel", patch)} /> : null}
      </Group>

      <SettingsSection title="Advanced" defaultOpen={false}>
        <Group icon={Waves} title="Distortion">
          <ThemedSelect value={look.warp.type} options={WARPS} onChange={(v) => lookPatch("warp", { type: v as WarpType })} ariaLabel="Distortion" />
          {look.warp.type !== "none" ? (
            <>
              <IconSlider icon={SlidersHorizontal} title="Amount" value={look.warp.amount} min={-100} max={100} onChange={(amount) => lookPatch("warp", { amount })} />
              <IconSlider icon={Waves} title="Frequency" value={look.warp.frequency} min={0.5} max={4} step={0.1} onChange={(frequency) => lookPatch("warp", { frequency })} />
            </>
          ) : null}
        </Group>

        <Group icon={Layers} title="Depth">
          <ThemedSelect value={look.depth.type} options={DEPTHS} onChange={(v) => lookPatch("depth", { type: v as DepthType })} ariaLabel="Depth" />
          {look.depth.type !== "none" ? (
            <>
              <IconSlider icon={MoveHorizontal} title="Distance" value={look.depth.distance} min={2} max={80} onChange={(distance) => lookPatch("depth", { distance })} />
              {look.depth.type !== "outline" ? <IconSlider icon={RotateCw} title="Direction" value={look.depth.angle} min={0} max={360} suffix="°" onChange={(angle) => lookPatch("depth", { angle })} /> : null}
              {look.depth.type === "echo" || look.depth.type === "outline" ? <IconSlider icon={Copy} title="Copies" value={look.depth.copies} min={1} max={8} onChange={(copies) => lookPatch("depth", { copies })} /> : null}
              <Swatch title="Depth colour" value={look.depth.color} onChange={(color) => lookPatch("depth", { color })} />
            </>
          ) : null}
        </Group>
      </SettingsSection>

      <Group icon={Palette} title="Colouring">
        <IconChoice<PaintMode> value={look.paint.mode} onChange={(mode) => lookPatch("paint", { mode })} options={[{ id: "solid", icon: Droplet, title: "One colour" }, { id: "palette", icon: Palette, title: "Three colours" }, ...(sel.type === "text" ? [] : [{ id: "source" as PaintMode, icon: Brush, title: "Original colours" }])]} />
        {look.paint.mode === "palette" ? (
          <div className="flex gap-1.5">
            <Swatch title="Colour 2" value={look.paint.colorB} onChange={(colorB) => lookPatch("paint", { colorB })} />
            <Swatch title="Colour 3" value={look.paint.colorC} onChange={(colorC) => lookPatch("paint", { colorC })} />
          </div>
        ) : null}
      </Group>
    </>
  ) : (
    <div className="flex h-28 items-center justify-center text-[12px] text-[var(--s-on-surface-variant)]" aria-label="Select a layer to apply effects">Select a layer</div>
  );

  const doc = (
    <>
      <Group icon={Frame} title="Artboard">
        <div className="grid grid-cols-2 gap-1.5">
          <Num title="Width" icon={MoveHorizontal} value={state.artboardWidth} onChange={(v) => p.setDoc({ artboardWidth: Math.min(8000, Math.max(16, Math.round(v))) })} />
          <Num title="Height" icon={MoveVertical} value={state.artboardHeight} onChange={(v) => p.setDoc({ artboardHeight: Math.min(8000, Math.max(16, Math.round(v))) })} />
        </div>
        <div className="flex items-center gap-1.5">
          <Swatch title="Background" value={state.color.bgColor} disabled={state.color.transparent} onChange={(bgColor) => p.setDoc({ color: { ...state.color, bgColor } })} />
          <IconBtn icon={Ban} title="Transparent background" active={state.color.transparent} onClick={() => p.setDoc({ color: { ...state.color, transparent: !state.color.transparent } })} />
        </div>
        <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label="Export scale">
          {([1, 2, 3, 4] as const).map((n) => <button key={n} type="button" title={`PNG ${n}×`} aria-pressed={state.exportScale === n} onClick={() => p.setDoc({ exportScale: n })} className={`tb-icon-btn !w-full text-[13px] tabular-nums ${state.exportScale === n ? "is-active" : ""}`}>{n}×</button>)}
        </div>
      </Group>
      <Group icon={Sun} title="Backdrop">
        <ThemedSelect value={state.backdrop.type} options={BACKDROPS} onChange={(v) => p.setDoc({ backdrop: { ...state.backdrop, type: v as BackdropType } })} ariaLabel="Backdrop" />
        {state.backdrop.type !== "none" ? (
          <>
            <IconSlider icon={Hash} title="Density" value={state.backdrop.density} min={1} max={10} onChange={(density) => p.setDoc({ backdrop: { ...state.backdrop, density } })} />
            <Swatch title="Backdrop colour" value={state.backdrop.color} onChange={(color) => p.setDoc({ backdrop: { ...state.backdrop, color } })} />
          </>
        ) : null}
      </Group>
    </>
  );

  const searchItems: SettingsSearchItem[] = [
    { id: "tb-pos", label: "Position, size & rotation", tabId: "appearance", tabLabel: "Style" },
    { id: "tb-fill", label: "Fill, stroke & opacity", tabId: "appearance", tabLabel: "Style" },
    { id: "tb-shadow", label: "Shadow & pixel split", tabId: "appearance", tabLabel: "Style" },
    { id: "tb-effect", label: "Fill style & effects", tabId: "effects", tabLabel: "Effects" },
    { id: "tb-warp", label: "Distortion & depth", tabId: "effects", tabLabel: "Effects" },
    { id: "tb-layers", label: "Layers", tabId: "layers", tabLabel: "Layers" },
    { id: "tb-artboard", label: "Artboard size & background", tabId: "document", tabLabel: "Layout" },
    { id: "tb-backdrop", label: "Backdrop", tabId: "document", tabLabel: "Layout" },
  ];

  const tabs: TabbedPanelTab[] = [
    {
      id: "appearance",
      label: "Style",
      icon: <KitPalette className="h-4 w-4" />,
      content: (
        <div className="space-y-2">
          {sel ? (
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-foreground">{sel.name || "Layer"}</span>
              <IconButton label="Reset appearance" onClick={() => edit(() => ({ opacity: 1, rotation: 0, shadow: undefined, split: undefined }))}>
                <KitRotateCcw className="h-3.5 w-3.5" />
              </IconButton>
            </div>
          ) : null}
          {appearance}
        </div>
      ),
    },
    {
      id: "effects",
      label: "Effects",
      icon: <KitSparkles className="h-4 w-4" />,
      content: (
        <div className="space-y-2">
          {sel ? (
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-foreground">Effects</span>
              <IconButton label="Reset effects" onClick={() => editLook(() => ({ activeEffect: "type", warp: { type: "none", amount: 0, frequency: 1 }, depth: { type: "none", distance: 12, angle: 45, copies: 3, color: "#000000" } }))}>
                <KitRotateCcw className="h-3.5 w-3.5" />
              </IconButton>
            </div>
          ) : null}
          {effects}
        </div>
      ),
    },
    {
      id: "layers",
      label: "Layers",
      icon: <KitLayers className="h-4 w-4" />,
      content: <TypeboxLayers objects={objects} selectedIds={selectedIds} onSelect={p.onSelect} onChange={p.onChangeAll} onMove={p.onMoveLayer} />,
    },
    {
      id: "document",
      label: "Layout",
      icon: <KitLayoutGrid className="h-4 w-4" />,
      content: (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-foreground">Document</span>
            <IconButton label="Reset document" onClick={() => p.setDoc({ artboardWidth: 1080, artboardHeight: 1080, exportScale: 2, backdrop: { ...state.backdrop, type: "none" } })}>
              <KitRotateCcw className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          {doc}
        </div>
      ),
    },
  ];

  void TABS;

  return (
    <div className="mono-icons flex min-h-0 flex-col" data-typebox-inspector>
      <div className="flex items-center justify-end gap-0.5 border-b border-[var(--s-outline-variant)] bg-[var(--s-surface-container)] px-2 py-1">
        <IconBtn icon={Undo2} title="Undo (Ctrl+Z)" disabled={!p.canUndo} onClick={p.onUndo} />
        <IconBtn icon={Redo2} title="Redo (Ctrl+Shift+Z)" disabled={!p.canRedo} onClick={p.onRedo} />
        <IconBtn icon={Trash2} title="Delete" danger disabled={!selectedIds.length} onClick={p.onDelete} />
      </div>
      {selectedIds.length > 0 && p.tab !== "document" ? (
        <div className="flex flex-wrap items-center gap-0.5 border-b border-[var(--s-outline-variant)] px-2 py-1.5" aria-label="Align">
          {ALIGNS.map(([mode, icon, title]) => <IconBtn key={mode} icon={icon} title={multi ? title : `${title} to artboard`} onClick={() => p.onAlign(mode)} />)}
          <IconBtn icon={AlignHorizontalSpaceBetween} title="Space evenly across" disabled={selectedIds.length < 3} onClick={() => p.onDistribute("x")} />
          <IconBtn icon={AlignVerticalSpaceBetween} title="Space evenly down" disabled={selectedIds.length < 3} onClick={() => p.onDistribute("y")} />
        </div>
      ) : null}
      <TabbedPanel
        tabs={tabs}
        activeId={p.tab}
        onChange={(tabId) => p.setTab(tabId as InspectorTab)}
        headerRight={<SettingsSearch items={searchItems} onNavigate={(item) => p.setTab(item.tabId as InspectorTab)} />}
      />
    </div>
  );
}
