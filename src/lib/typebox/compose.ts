import type { TypeboxState } from "./types";
import type { VectorObject } from "./document.ts";
import { objectToShapes } from "./paths.ts";
import { layerState, needsPipeline } from "./look.ts";
import { backdropShapes, buildScene, gradientId, liquifyShapes, mapPieces, polygon, tileScene, type Contour, type Gradient, type Piece, type Pt, type Scene, type Shape } from "./vector.ts";

/** What composing needs from the browser: tracing text and pictures, and loading a picture. */
export interface LayerLoaders {
  /** Outlines of a text or image layer, centred on the artboard. */
  pieces(o: VectorObject, state: TypeboxState): Promise<Piece[]>;
  /** The picture of an image layer, ready to draw. */
  picture(o: VectorObject): Promise<unknown>;
  /** The custom shard of the shard effect. */
  shard(state: TypeboxState): Promise<Contour[] | null>;
}

/** Moves outlines drawn around the artboard centre to the layer's place and turns them. */
export function placeAtLayer(pieces: Piece[], o: VectorObject, artboardWidth: number, artboardHeight: number): Piece[] {
  const cx = o.x + o.width / 2, cy = o.y + o.height / 2;
  const a = (o.rotation * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  return mapPieces(pieces, ([x, y]): Pt => {
    const dx = x - artboardWidth / 2, dy = y - artboardHeight / 2;
    return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
  });
}

/** Plain filled shapes become pieces for the effects. */
function shapePieces(o: VectorObject): Piece[] {
  const base: VectorObject = { ...o, shadow: undefined, split: undefined, gradient: undefined, fillB: undefined, strokeWidth: 0 };
  return objectToShapes(base).filter((s) => !s.open && s.fill !== "none").map((s) => ({ contours: s.contours, color: s.fill }));
}

function pictureShape(o: VectorObject, el: unknown): Shape {
  const cx = o.x + o.width / 2, cy = o.y + o.height / 2;
  const a = (o.rotation * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  const hw = Math.abs(o.width) / 2, hh = Math.abs(o.height) / 2;
  const corners = ([[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]] as Pt[]).map(([x, y]): Pt => [cx + x * cos - y * sin, cy + x * sin + y * cos]);
  return { contours: [polygon(corners)], fill: "none", opacity: o.opacity, image: { el, src: o.src ?? "", w: Math.abs(o.width), h: Math.abs(o.height), rotate: o.rotation } };
}

/**
 * Every layer in order, bottom first: plain shapes as they are, text, pictures and layers with
 * effects through the outline pipeline with their own look. Backdrop, liquify and pattern are shared.
 */
export async function composeScene(state: TypeboxState, objects: VectorObject[], loaders: LayerLoaders, seamless = false): Promise<Scene> {
  const tiled = state.tile.enabled || seamless;
  const gradients: Record<string, Gradient> = {};
  const layers: Shape[] = [];
  let index = 0;

  for (const o of objects) {
    if (o.hidden) continue;
    if (o.type === "image" && !needsPipeline(o)) {
      if (o.src) layers.push(pictureShape(o, await loaders.picture(o)));
      continue;
    }
    if (!needsPipeline(o)) {
      layers.push(...objectToShapes(o));
      continue;
    }
    const st = layerState(state, o);
    const traced = o.type === "text" || o.type === "image";
    const pieces = traced ? placeAtLayer(await loaders.pieces(o, st), o, state.artboardWidth, state.artboardHeight) : shapePieces(o);
    if (!pieces.length) continue;
    const shard = st.activeEffect === "boom" && st.boom.shape === "svg" ? await loaders.shard(st) : null;
    const scene = buildScene(pieces, st, shard?.length ? shard : null);
    const id = `tb-gradient-${index++}`;
    if (scene.gradient) gradients[id] = scene.gradient;
    for (const shape of scene.shapes) {
      const fill = gradientId(shape.fill) ? `url(#${id})` : shape.fill;
      const stroke = shape.stroke && gradientId(shape.stroke) ? `url(#${id})` : shape.stroke;
      layers.push({ ...shape, fill, ...(stroke ? { stroke } : {}), ...(o.opacity < 1 ? { opacity: (shape.opacity ?? 1) * o.opacity } : {}) });
    }
  }

  const strokes = state.liquify?.gestures ?? [];
  const body = strokes.length ? liquifyShapes(layers, strokes) : layers;
  const scene: Scene = {
    width: state.artboardWidth,
    height: state.artboardHeight,
    background: state.color.transparent ? null : state.color.bgColor,
    gradient: null,
    gradients,
    shapes: [...(tiled ? [] : backdropShapes(state)), ...body],
  };
  return tiled && scene.shapes.length ? tileScene(scene, state.tile, seamless) : scene;
}
