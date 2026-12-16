import { test } from "node:test";
import assert from "node:assert/strict";
import { applyStyle, buildScene, circle, clipPolygon, line, polygon, sceneToSvg } from "./vector.ts";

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

/* ---------------------------------------------------------- pixel split */
import { pixelSplit, bounds as boundsOf, flatten as flattenOf } from "./vector.ts";

const squareShape = (x, y, w, h, extra = {}) => ({ contours: [polygon([[x, y], [x + w, y], [x + w, y + h], [x, y + h]])], fill: "#ff0000", ...extra });
const areaOf = (shape) => shape.contours.reduce((sum, c) => {
  const pts = flattenOf(c);
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return sum + Math.abs(a / 2);
}, 0);
const pixelBase = { cellW: 20, cellH: 20, gap: 0, shift: 0, rotate: 0, fade: 0, seed: 1 };

test("pixel split cuts a 100x60 box into 5x3 cells of the same colour", () => {
  const out = pixelSplit([squareShape(0, 0, 100, 60)], pixelBase);
  assert.equal(out.length, 15);
  assert.ok(out.every((s) => s.fill === "#ff0000"));
  // Cells overlap by a hair to hide seams, so the area is a little over the original.
  const total = out.reduce((sum, s) => sum + areaOf(s), 0);
  assert.ok(total >= 6000 && total < 6000 * 1.08, String(total));
});

test("pixel split with a gap leaves space between cells", () => {
  const out = pixelSplit([squareShape(0, 0, 100, 60)], { ...pixelBase, gap: 4 });
  assert.equal(out.length, 15);
  assert.ok(Math.abs(areaOf(out[0]) - 16 * 16) < 0.01);
});

test("pixel split only keeps the part of a circle inside each cell", () => {
  const out = pixelSplit([{ contours: [circle(50, 50, 40)], fill: "#00ff00" }], pixelBase);
  const total = out.reduce((sum, s) => sum + areaOf(s), 0);
  const circleArea = Math.PI * 40 * 40;
  assert.ok(Math.abs(total - circleArea) / circleArea < 0.08, String(total));
  const box = boundsOf(out);
  assert.ok(box.minX >= 9.5 && box.maxX <= 90.5);
});

test("pixel split is repeatable and the seed changes the drift", () => {
  const opts = { ...pixelBase, shift: 10, rotate: 20, fade: 40 };
  const a = pixelSplit([squareShape(0, 0, 100, 60)], opts);
  const b = pixelSplit([squareShape(0, 0, 100, 60)], opts);
  const c = pixelSplit([squareShape(0, 0, 100, 60)], { ...opts, seed: 9 });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.ok(a.some((s) => s.opacity !== undefined && s.opacity < 1));
});

test("pixel split keeps a gradient smooth across cells", () => {
  const out = pixelSplit([squareShape(0, 0, 100, 20, { gradient: { a: "#000000", b: "#ffffff", angle: 0 } })], pixelBase);
  const left = out.find((s) => boundsOf([s]).minX < 1);
  const right = out.find((s) => boundsOf([s]).maxX > 99);
  assert.equal(left.gradient.a, "#000000");
  assert.equal(right.gradient.b, "#ffffff");
  // The two ends of a middle cell sit between the original colours.
  const mid = out.find((s) => boundsOf([s]).minX > 39 && boundsOf([s]).minX < 41);
  const level = (hex) => parseInt(hex.slice(1, 3), 16);
  assert.ok(level(mid.gradient.a) > 90 && level(mid.gradient.a) < 110, mid.gradient.a);
  assert.ok(level(mid.gradient.b) > 145 && level(mid.gradient.b) < 160, mid.gradient.b);
});

test("pixel split keeps open lines and caps the cell count", () => {
  const line2 = { contours: [[line([0, 0], [50, 50])]], open: true, fill: "none", stroke: "#000" };
  const out = pixelSplit([squareShape(0, 0, 4000, 4000), line2], { ...pixelBase, cellW: 2, cellH: 2 });
  assert.ok(out.length <= 9100);
  assert.ok(out.includes(line2));
});

/* ------------------------------------------------------- custom gradients */
import { colorAt, sliceStops, shapesToSvg as shapesToSvgG } from "./vector.ts";

const threeStops = [{ pos: 0, color: "#000000" }, { pos: 0.5, color: "#ff0000" }, { pos: 1, color: "#ffffff" }];

test("colour at a position blends between the surrounding stops", () => {
  assert.equal(colorAt(threeStops, 0), "#000000");
  assert.equal(colorAt(threeStops, 0.5), "#ff0000");
  assert.equal(colorAt(threeStops, 0.25), "#800000");
  assert.equal(colorAt(threeStops, 2), "#ffffff");
});

test("slicing keeps the stops inside the range and the colours at its ends", () => {
  const part = sliceStops(threeStops, 0.25, 0.75);
  assert.equal(part.length, 3);
  assert.equal(part[0].color, "#800000");
  assert.equal(part[1].pos, 0.5);
  assert.equal(part[2].color, "#ff8080");
});

test("shape gradients write every stop, and radial ones become radialGradient", () => {
  const shape = squareShape(0, 0, 100, 100, { gradient: { a: "#000000", b: "#ffffff", angle: 0, stops: threeStops } });
  const linear = shapesToSvgG([shape], "g").defs;
  assert.equal((linear.match(/<stop /g) ?? []).length, 3);
  assert.ok(linear.includes("<linearGradient"));
  const radial = shapesToSvgG([{ ...shape, gradient: { ...shape.gradient, radial: true } }], "g").defs;
  assert.ok(radial.includes("<radialGradient"));
});

test("pixel split slices a multi-stop gradient and fills radial cells with solid colours", () => {
  const linear = pixelSplit([squareShape(0, 0, 100, 20, { gradient: { a: "#000000", b: "#ffffff", angle: 0, stops: threeStops } })], pixelBase);
  const centre = linear.find((s) => boundsOf([s]).minX > 39 && boundsOf([s]).minX < 41);
  assert.ok(centre.gradient.stops.length >= 3);
  const radial = pixelSplit([squareShape(0, 0, 100, 20, { gradient: { a: "#000000", b: "#ffffff", angle: 0, stops: threeStops, radial: true } })], pixelBase);
  assert.ok(radial.every((s) => !s.gradient && /^#[0-9a-f]{6}$/.test(s.fill)));
});

/* ---------------------------------------------------------------- liquify */
import { liquifyShapes } from "./vector.ts";

const gesture = (mode, points) => ({ mode, radius: 40, strength: 1, hardness: 0, points });

test("push moves outlines under the brush along the drag and leaves far shapes alone", () => {
  const near = squareShape(0, 0, 40, 40), far = squareShape(500, 500, 40, 40);
  const [a, b] = liquifyShapes([near, far], [gesture("push", [[20, 20, 30, 0]])]);
  assert.ok(boundsOf([a]).cx > boundsOf([near]).cx + 5);
  assert.equal(b, far);
});

test("pinch pulls points in and bulge pushes them out", () => {
  const base = squareShape(-20, -20, 40, 40);
  const pinched = boundsOf(liquifyShapes([base], [gesture("pinch", [[0, 0, 0, 0]])]));
  const bulged = boundsOf(liquifyShapes([base], [gesture("bulge", [[0, 0, 0, 0]])]));
  assert.ok(pinched.w < 40 && bulged.w > 40, `${pinched.w} ${bulged.w}`);
});

test("liquify with no strokes returns the same shapes and repeats exactly", () => {
  const shapes = [squareShape(0, 0, 40, 40)];
  assert.equal(liquifyShapes(shapes, []), shapes);
  const strokes = [gesture("twirl", [[20, 20, 0, 0], [20, 20, 0, 0]])];
  assert.deepEqual(liquifyShapes(shapes, strokes), liquifyShapes(shapes, strokes));
});
