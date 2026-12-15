import { test } from "node:test";
import assert from "node:assert/strict";
import { applyStyle, buildScene, clipPolygon, polygon, sceneToSvg } from "./vector.ts";

const square = (x, y, s) => polygon([[x, y], [x + s, y], [x + s, y + s], [x, y + s]]);
/** A 400 px square with a 200 px hole in the middle. */
const source = [{ color: "#000000", contours: [square(340, 340, 400), square(440, 440, 200)] }];

const base = {
  sourceMode: "text",
  artboardWidth: 1080,
  artboardHeight: 1080,
  activeEffect: "type",
  transform: { x: 0, y: 0, rotate: 0, perspectiveV: 0, perspectiveH: 0 },
  color: { textColor: "#16c784", bgColor: "#051610", transparent: false },
  dither: { shape: "dot", cellSize: 14, dotSize: 1, angle: 45 },
  line: { thickness: 8, gap: 6, angle: 30, offset: 0, seed: 1 },
  slice: { pieces: 8, offset: 30, mode: "alternate", seed: 2 },
  boom: { origin: "center", shape: "triangle", shardSize: 14, spread: 60, seed: 3 },
  crack: { pieces: 20, gap: 6, scatter: 10, spread: 20, seed: 4 },
  warp: { type: "none", amount: 50, frequency: 1 },
  pattern: { size: 20, weight: 0.6, angle: 30, variation: 40, seed: 7 },
  depth: { type: "none", distance: 24, angle: 45, copies: 3, color: "#0f5132" },
  backdrop: { type: "none", color: "#1c2030", density: 4, seed: 3 },
  paint: { mode: "solid", colorB: "#3b82f6", colorC: "#ec4899", angle: 0 },
};
const styles = ["type", "dither", "line", "slice", "boom", "crack", "waves", "crosshatch", "rings", "rays", "mosaic", "lowpoly", "truchet", "confetti"];

test("every fill style produces finite vector outlines", () => {
  for (const activeEffect of styles) {
    const svg = sceneToSvg(buildScene(source, { ...base, activeEffect }));
    assert.ok(svg.includes("<path"), activeEffect);
    assert.ok(!/NaN|Infinity|<image|<text/.test(svg), activeEffect);
    assert.ok(svg.length < 3_000_000, `${activeEffect} is ${svg.length} bytes`);
  }
});

test("patterns leave the hole of a letter empty", () => {
  for (const activeEffect of ["dither", "mosaic", "lowpoly", "confetti", "line"]) {
    const shapes = applyStyle(source, { state: { ...base, activeEffect }, shard: null });
    for (const shape of shapes) {
      const points = shape.contours.flatMap((c) => c.map((segment) => segment[0]));
      const x = points.reduce((sum, p) => sum + p[0], 0) / points.length;
      const y = points.reduce((sum, p) => sum + p[1], 0) / points.length;
      assert.ok(!(x > 470 && x < 610 && y > 470 && y < 610), `${activeEffect} painted inside the hole at ${x},${y}`);
    }
  }
});

test("the same settings give the same file and a new seed gives a different one", () => {
  const state = { ...base, activeEffect: "crack" };
  assert.equal(sceneToSvg(buildScene(source, state)), sceneToSvg(buildScene(source, state)));
  assert.notEqual(sceneToSvg(buildScene(source, state)), sceneToSvg(buildScene(source, { ...state, crack: { ...state.crack, seed: 9 } })));
});

test("distortion, depth, gradient and backdrop all reach the SVG", () => {
  const plain = sceneToSvg(buildScene(source, base));
  for (const patch of [
    { warp: { type: "wave", amount: 60, frequency: 1 } },
    { depth: { ...base.depth, type: "extrude" } },
    { depth: { ...base.depth, type: "outline" } },
    { backdrop: { ...base.backdrop, type: "sunburst" } },
    { paint: { ...base.paint, mode: "gradient" } },
    { transform: { ...base.transform, rotate: 20, x: 40 } },
  ]) {
    assert.notEqual(sceneToSvg(buildScene(source, { ...base, ...patch })), plain, JSON.stringify(patch));
  }
  assert.ok(sceneToSvg(buildScene(source, { ...base, paint: { ...base.paint, mode: "gradient" } })).includes("linearGradient"));
});

test("transparent designs have no background", () => {
  assert.ok(!sceneToSvg(buildScene(source, { ...base, color: { ...base.color, transparent: true } })).includes("<rect"));
});

test("clipping keeps only the requested side", () => {
  const clipped = clipPolygon([[0, 0], [10, 0], [10, 10], [0, 10]], [{ nx: 1, ny: 0, d: 4 }]);
  assert.ok(clipped.length >= 4 && clipped.every(([x]) => x <= 4));
});
