import type { TypeboxState } from "./types";
import { DEFAULT_TYPEBOX_STATE } from "./presets.ts";
import type { VectorObject } from "./document.ts";

/** The settings every layer has of its own. The rest of the document (artboard, backdrop, pattern) is shared. */
export const LOOK_KEYS = ["activeEffect", "dither", "line", "slice", "boom", "crack", "pixel", "warp", "pattern", "depth", "paint", "trace"] as const;

export type Look = Partial<Pick<TypeboxState, (typeof LOOK_KEYS)[number]>>;

/** Defaults for every look setting. */
export function defaultLook(): Required<Look> {
  return Object.fromEntries(LOOK_KEYS.map((key) => [key, structuredClone(DEFAULT_TYPEBOX_STATE[key])])) as Required<Look>;
}

/** The look of a layer with every setting filled in. */
export function fullLook(o: Pick<VectorObject, "look">): Required<Look> {
  return { ...defaultLook(), ...(o.look ?? {}) };
}

/** True when the layer has a style or effect that has to run on its outlines. */
export function hasEffect(o: Pick<VectorObject, "look">): boolean {
  const look = o.look;
  if (!look) return false;
  return (!!look.activeEffect && look.activeEffect !== "type")
    || (!!look.warp && look.warp.type !== "none")
    || (!!look.depth && look.depth.type !== "none")
    || (!!look.paint && look.paint.mode === "palette");
}

/** Layers that go through the outline pipeline. The others are drawn as they are. */
export function needsPipeline(o: VectorObject): boolean {
  if (o.type === "text") return true;
  if (o.type === "image") return !!o.vector || hasEffect(o);
  if (o.type === "line" || o.fill === "none") return false;
  return hasEffect(o);
}

/** The state the pipeline uses for one layer: its own look and text, placed in the middle of the artboard. */
export function layerState(state: TypeboxState, o: VectorObject): TypeboxState {
  const look = fullLook(o);
  const paint = o.gradient && look.paint.mode !== "palette"
    ? { ...look.paint, mode: "gradient" as const, gradient: o.gradient }
    : look.paint;
  return {
    ...state,
    ...look,
    paint,
    sourceMode: o.type === "text" ? "text" : o.type === "image" ? "image" : "svg",
    text: o.text ?? "",
    textAlign: o.textAlign ?? "center",
    fontFamily: o.fontFamily ?? "Pretendard",
    fontWeight: o.fontWeight ?? "900",
    fontSize: o.fontSize ?? 120,
    letterSpacing: o.letterSpacing ?? 0,
    lineHeight: o.lineHeight ?? 1.1,
    color: { ...state.color, textColor: o.fill === "none" ? "#000000" : o.fill },
    transform: { x: 0, y: 0, rotate: 0, perspectiveV: 0, perspectiveH: 0 },
    tile: { ...state.tile, enabled: false },
    backdrop: { ...state.backdrop, type: "none" },
    textPath: { ...state.textPath, enabled: false },
  };
}
