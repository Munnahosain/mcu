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

import { alignObjects, distributeObjects, expandSelection, insertNode, nearestOnSub, objectBounds, removeNode } from "./paths.ts";

test("align and distribute use the real outline", () => {
  const a = rect("a", 0, 0, 10, 10), b = rect("b", 100, 40, 30, 10), c = rect("c", 400, 90, 20, 10);
  const left = alignObjects([a, b, c], ["a", "b", "c"], "left", { width: 1000, height: 1000 });
  assert.deepEqual(left.map((o) => o.x), [0, 0, 0]);
  const one = alignObjects([rect("s", 10, 10, 100, 100)], ["s"], "centerX", { width: 1000, height: 1000 });
  assert.equal(one[0].x, 450);
  const spread = distributeObjects([a, b, c], ["a", "b", "c"], "x");
  const boxes = spread.map(objectBounds);
  assert.ok(Math.abs((boxes[1].minX - boxes[0].maxX) - (boxes[2].minX - boxes[1].maxX)) < 1e-6);
});

test("clicking one member selects its whole group, shift adds and removes", () => {
  const objects = [rect("a", 0, 0, 1, 1, { groupId: "g" }), rect("b", 0, 0, 1, 1, { groupId: "g" }), rect("c", 0, 0, 1, 1)];
  assert.deepEqual(expandSelection(objects, [], "a", false), ["a", "b"]);
  assert.deepEqual(expandSelection(objects, ["a", "b"], "c", true), ["a", "b", "c"]);
  assert.deepEqual(expandSelection(objects, ["a", "b", "c"], "a", true), ["c"]);
});

test("adding a point keeps the curve and removing one keeps the minimum", () => {
  const sub = worldSubs(toPathObject(rect("r", 0, 0, 100, 100)))[0];
  const hit = nearestOnSub(sub, [50, 1]);
  assert.ok(hit.dist < 2 && hit.seg === 0);
  const more = insertNode(sub, hit.seg, hit.t);
  assert.equal(more.nodes.length, 5);
  assert.ok(Math.abs(more.nodes[1].p[0] - 50) < 1 && Math.abs(more.nodes[1].p[1]) < 1);
  assert.equal(removeNode(more, 1).nodes.length, 4);
  assert.equal(removeNode(sub, 0).nodes.length, 3);
  const triangle = { closed: true, nodes: sub.nodes.slice(0, 3) };
  assert.equal(removeNode(triangle, 0).nodes.length, 3);
});

import { snapBox, snapPoint, snapTargets } from "./snap.ts";

test("a box snaps its edge or centre to a nearby target and ignores far ones", () => {
  const s = { on: true, grid: 0, guides: [{ axis: "x", pos: 300 }], artboard: { width: 1000, height: 1000 } };
  const t = snapTargets([rect("other", 600, 100, 100, 100)], [], s);
  const near = snapBox({ minX: 296, maxX: 346, minY: 405, maxY: 455 }, t, 0, 6);
  assert.equal(near.dx, 4);
  assert.deepEqual(near.lines, [{ axis: "x", pos: 300 }]);
  const far = snapBox({ minX: 150, maxX: 190, minY: 405, maxY: 455 }, t, 0, 6);
  assert.deepEqual([far.dx, far.dy, far.lines.length], [0, 0, 0]);
  assert.equal(snapBox({ minX: 23, maxX: 63, minY: 0, maxY: 0 }, { x: [], y: [] }, 20, 6).dx, -3);
  assert.deepEqual(snapPoint({ x: 497, y: 503 }, t, 0, 6), { x: 500, y: 500 });
});

import { duplicateObjects, expandGroups, groupObjects, moveObjectsTo, objectsInRect, reorderObjects, ungroupObjects } from "./paths.ts";

const ids = (list) => list.map((o) => o.id).join("");
const abcd = () => ["a", "b", "c", "d"].map((id, i) => rect(id, i * 100, 0, 50, 50));

test("layers move to front, back, forward and backward together", () => {
  assert.equal(ids(reorderObjects(abcd(), ["b"], "front")), "acdb");
  assert.equal(ids(reorderObjects(abcd(), ["c"], "back")), "cabd");
  assert.equal(ids(reorderObjects(abcd(), ["a", "b"], "forward")), "cabd");
  assert.equal(ids(reorderObjects(abcd(), ["c", "d"], "backward")), "acdb");
  assert.equal(ids(reorderObjects(abcd(), ["d"], "forward")), "abcd");
});

test("dropping in the list puts layers where they are dropped", () => {
  assert.equal(ids(moveObjectsTo(abcd(), ["a"], "c", true)), "bcad");
  assert.equal(ids(moveObjectsTo(abcd(), ["d"], "b", false)), "adbc");
  assert.equal(ids(moveObjectsTo(abcd(), ["a", "b"], "d", true)), "cdab");
  assert.equal(ids(moveObjectsTo(abcd(), ["a"], "a", true)), "abcd");
});

test("group, ungroup, copy and rectangle selection", () => {
  const grouped = groupObjects(abcd(), ["a", "b"], "g1");
  assert.deepEqual(expandGroups(grouped, ["a"]), ["a", "b"]);
  assert.equal(groupObjects(abcd(), ["a"], "g").some((o) => o.groupId), false);
  assert.equal(ungroupObjects(grouped, ["b"]).some((o) => o.groupId), false);
  const copy = duplicateObjects(grouped, ["a", "b"], 16, 5);
  assert.equal(copy.objects.length, 6);
  const [x, y] = copy.objects.slice(4);
  assert.ok(x.groupId && x.groupId === y.groupId && x.groupId !== "g1");
  assert.equal(x.x, 16);
  assert.deepEqual(objectsInRect(abcd(), { minX: 90, minY: 10, maxX: 210, maxY: 20 }), ["b", "c"]);
  assert.deepEqual(objectsInRect([rect("l", 0, 0, 10, 10, { locked: true })], { minX: 0, minY: 0, maxX: 5, maxY: 5 }), []);
});
