import test from "node:test";
import assert from "node:assert/strict";
import { composeScene } from "./compose.ts";
import { polygon } from "./vector.ts";
import { DEFAULT_TYPEBOX_STATE } from "./presets.ts";
import { createVectorObject, createTextObject } from "./document.ts";
import { fullLook, hasEffect, needsPipeline } from "./look.ts";

const state = { ...DEFAULT_TYPEBOX_STATE, artboardWidth: 400, artboardHeight: 400 };
const loaders = {
  pieces: async () => [{ contours: [polygon([[150, 175], [250, 175], [250, 225], [150, 225]])], color: "#000000" }],
  picture: async () => ({}),
  shard: async () => null,
};

test("an empty document has no shapes", async () => {
  const scene = await composeScene(state, [], loaders);
  assert.equal(scene.shapes.length, 0);
});

test("a plain shape needs no pipeline, an effect does", async () => {
  const o = createVectorObject("rectangle", 10, 10, 100, 100);
  assert.equal(needsPipeline(o), false);
  const fx = { ...o, look: { ...fullLook(o), activeEffect: "line" } };
  assert.equal(hasEffect(fx), true);
  assert.equal(needsPipeline(fx), true);
  const plain = await composeScene(state, [o], loaders);
  const styled = await composeScene(state, [fx], loaders);
  assert.equal(plain.shapes.length, 1);
  assert.ok(styled.shapes.length > 1);
});

test("hidden layers are skipped and gradients get their own id", async () => {
  const a = { ...createVectorObject("rectangle", 0, 0, 80, 80), hidden: true };
  const b = { ...createVectorObject("ellipse", 0, 0, 80, 80), gradient: { type: "linear", angle: 0, stops: [{ pos: 0, color: "#ff0000" }, { pos: 1, color: "#0000ff" }] }, look: { ...fullLook({}), activeEffect: "dither" } };
  const scene = await composeScene(state, [a, b], loaders);
  assert.ok(scene.shapes.length > 0);
  assert.ok(Object.keys(scene.gradients ?? {}).length >= 1);
});

test("text layers go through the pipeline", async () => {
  const t = createTextObject(100, 100, 200, 100, "Hi", "#112233");
  assert.equal(needsPipeline(t), true);
  const scene = await composeScene(state, [t], loaders);
  assert.ok(scene.shapes.length > 0);
});
