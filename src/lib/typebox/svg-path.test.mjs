import test from "node:test";
import assert from "node:assert/strict";
import { parseSvgPath, shapeToPathData, transformSubs } from "./svg-path.ts";
import { objectToShapes, objectSubs } from "./paths.ts";
import { createVectorObject } from "./document.ts";
import { bounds } from "./vector.ts";

test("path parser reads lines, relative moves and close", () => {
  const subs = parseSvgPath("M10 10 L50 10 l0 40 H10 Z m5 5 l10 0 l0 10");
  assert.equal(subs.length, 2);
  assert.equal(subs[0].closed, true);
  assert.equal(subs[0].nodes.length, 4);
  assert.deepEqual(subs[1].nodes[0].p, [15, 15]);
  assert.equal(subs[1].closed, false);
});

test("path parser reads curves, smooth curves and compressed arc flags", () => {
  const curve = parseSvgPath("M0 0 C10 0 20 10 20 20 S30 40 40 40");
  assert.equal(curve[0].nodes.length, 3);
  // The smooth curve mirrors the previous control point.
  assert.deepEqual(curve[0].nodes[1].o, [20, 30]);
  const arc = parseSvgPath("M0 0 a10 10 0 0120 0");
  assert.ok(arc[0].nodes.length >= 2);
  assert.ok(Math.abs(arc[0].nodes[arc[0].nodes.length - 1].p[0] - 20) < 1e-6);
});

test("a circle becomes a closed outline with the right size", () => {
  const d = shapeToPathData("circle", (n) => ({ cx: 50, cy: 50, r: 20 })[n] ?? 0, "");
  const [sub] = parseSvgPath(d);
  assert.equal(sub.closed, true);
  const xs = sub.nodes.map((n) => n.p[0]);
  assert.ok(Math.min(...xs) > 29.9 && Math.max(...xs) < 70.1);
});

test("matrix moves and scales every handle", () => {
  const [sub] = transformSubs(parseSvgPath("M0 0 L10 0"), { a: 2, b: 0, c: 0, d: 2, e: 5, f: 5 });
  assert.deepEqual(sub.nodes[1].p, [25, 5]);
});

test("rounded rectangles have eight nodes and stay inside the box", () => {
  const o = { ...createVectorObject("rectangle", 10, 20, 200, 100), radius: 30 };
  const [sub] = objectSubs(o);
  assert.equal(sub.nodes.length, 8);
  const [shape] = objectToShapes(o);
  const box = bounds([shape]);
  assert.ok(Math.abs(box.minX - 10) < 0.5 && Math.abs(box.maxX - 210) < 0.5 && Math.abs(box.minY - 20) < 0.5);
});

test("shadow is a moved copy drawn first", () => {
  const o = { ...createVectorObject("rectangle", 0, 0, 100, 50), shadow: { x: 10, y: 20, color: "#000000", opacity: 0.5 } };
  const shapes = objectToShapes(o);
  assert.equal(shapes.length, 2);
  assert.equal(shapes[0].fill, "#000000");
  const a = bounds([shapes[0]]), b = bounds([shapes[1]]);
  assert.ok(Math.abs(a.minX - b.minX - 10) < 1e-6 && Math.abs(a.minY - b.minY - 20) < 1e-6);
});
