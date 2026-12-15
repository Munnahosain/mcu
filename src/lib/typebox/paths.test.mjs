import { test } from "node:test";
import assert from "node:assert/strict";
import { booleanObjects, objectToShapes, subToContour, toPathObject, withSubs, worldSubs } from "./paths.ts";
import { buildScene, sceneToSvg, tileScene } from "./vector.ts";

const rect = (id, x, y, w, h, extra = {}) => ({ id, name: id, type: "rectangle", x, y, width: w, height: h, rotation: 0, fill: "#ff0000", stroke: "#000000", strokeWidth: 2, opacity: 1, hidden: false, locked: false, ...extra });
const area = (o) => {
  // Shoelace over the straight-segment outline of a boolean result.
  let total = 0;
  for (const sub of worldSubs(o)) {
    const pts = sub.nodes.map((n) => n.p);
    let a = 0;
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; });
    total += Math.abs(a / 2) * (sub === worldSubs(o)[0] ? 1 : 1);
  }
  return total;
};

test("a rectangle converts to a path with the same corners", () => {
  const path = toPathObject(rect("a", 10, 20, 100, 50));
  assert.equal(path.type, "path");
  const nodes = worldSubs(path)[0].nodes.map((n) => n.p.map(Math.round));
  assert.deepEqual(nodes, [[10, 20], [110, 20], [110, 70], [10, 70]]);
});

test("rotation is baked into a path when its points are rebuilt", () => {
  const path = toPathObject(rect("a", 0, 0, 100, 100, { rotation: 90 }));
  assert.equal(path.rotation, 0);
  const xs = worldSubs(path)[0].nodes.map((n) => Math.round(n.p[0]));
  assert.ok(xs.every((x) => x === 0 || x === 100));
});

test("union, subtract, intersect and exclude give the right areas", () => {
  const a = rect("below", 0, 0, 100, 100), b = rect("top", 50, 50, 100, 100);
  assert.equal(Math.round(area(booleanObjects("union", b, a))), 17500);
  assert.equal(Math.round(area(booleanObjects("subtract", b, a))), 7500);
  assert.equal(Math.round(area(booleanObjects("intersect", b, a))), 2500);
  assert.equal(Math.round(area(booleanObjects("exclude", b, a))), 15000);
});

test("subtracting a shape from inside another leaves a hole", () => {
  const result = booleanObjects("subtract", rect("top", 40, 40, 20, 20), rect("below", 0, 0, 100, 100));
  assert.equal(worldSubs(result).length, 2);
});

test("shapes that do not touch have no intersection", () => {
  assert.equal(booleanObjects("intersect", rect("t", 500, 500, 10, 10), rect("b", 0, 0, 10, 10)), null);
});

test("open pen paths paint as strokes without fill", () => {
  const base = rect("p", 0, 0, 1, 1);
  const line = withSubs(base, [{ closed: false, nodes: [0, 1, 2].map((i) => ({ p: [i * 50, i % 2 * 40], i: [i * 50 - 10, i % 2 * 40], o: [i * 50 + 10, i % 2 * 40] })) }]);
  const [shape] = objectToShapes({ ...line, fill: "none" });
  assert.equal(shape.open, true);
  assert.equal(shape.fill, "none");
  assert.equal(subToContour(worldSubs(line)[0]).length, 2);
});

const state = {
  sourceMode: "text", artboardWidth: 600, artboardHeight: 600, activeEffect: "type",
  transform: { x: 0, y: 0, rotate: 0, perspectiveV: 0, perspectiveH: 0 },
  color: { textColor: "#16c784", bgColor: "#051610", transparent: false },
  warp: { type: "none", amount: 50, frequency: 1 }, pattern: { size: 20, weight: 0.6, angle: 30, variation: 40, seed: 7 },
  depth: { type: "none", distance: 24, angle: 45, copies: 3, color: "#000000" }, backdrop: { type: "none", color: "#111111", density: 4, seed: 3 },
  paint: { mode: "solid", colorB: "#3b82f6", colorC: "#ec4899", angle: 0 },
};
const motif = [{ color: "#000000", contours: [toPathObject(rect("m", 270, 270, 60, 60))].flatMap((o) => worldSubs(o).map(subToContour)) }];
const opts = { layout: "grid", scale: 1, gapX: 20, gapY: 20, rotateVar: 0, scaleVar: 0, seed: 5 };

test("a pattern covers the whole artboard and a seamless tile has the period size", () => {
  const scene = buildScene(motif, state);
  const tiled = tileScene(scene, opts);
  assert.ok(tiled.tile.length >= 49);
  const svg = sceneToSvg(tiled);
  assert.ok(svg.includes("<use") && svg.includes('id="tb-tile"'));
  const tile = tileScene(scene, opts, true);
  assert.equal(tile.width, 80);
  assert.equal(tile.height, 80);
  const brick = tileScene(scene, { ...opts, layout: "brick" }, true);
  assert.equal(brick.height, 160);
  assert.throws(() => tileScene(scene, { ...opts, layout: "scatter" }, true), /Scatter/);
});

test("random variation repeats with the period, so the tile joins up", () => {
  const scene = buildScene(motif, state);
  const tile = tileScene(scene, { ...opts, layout: "mirror", rotateVar: 40, scaleVar: 30 }, true);
  const key = (t) => `${Math.round(t.x * 100) % 16000},${Math.round(t.y * 100) % 16000}`;
  const byCell = new Map();
  for (const t of tile.tile) {
    const k = `${Math.round(((t.x % 160) + 160) % 160)},${Math.round(((t.y % 160) + 160) % 160)}`;
    const sig = `${Math.round(t.rotate * 100)}|${Math.round(t.scale * 1000)}|${t.flipX}|${t.flipY}`;
    if (byCell.has(k)) assert.equal(byCell.get(k), sig); else byCell.set(k, sig);
  }
  assert.ok(byCell.size >= 4);
  void key;
});
