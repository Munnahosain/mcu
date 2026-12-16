import { test } from "node:test";
import assert from "node:assert/strict";
import { sceneToEps, sceneToPdf } from "./vector-files.ts";
import { circle, polygon, tileScene } from "./vector.ts";

const scene = {
  width: 200, height: 100, background: "#102030", gradient: null,
  shapes: [
    { contours: [polygon([[10, 10], [60, 10], [60, 60], [10, 60]])], fill: "#ff0000", opacity: 0.5, stroke: "#00ff00", strokeWidth: 3 },
    { contours: [circle(120, 50, 30)], fill: "#0000ff", gradient: { a: "#00ffff", b: "#ff00ff", angle: 0 } },
  ],
};

test("PDF has a valid cross-reference table", () => {
  const text = new TextDecoder().decode(sceneToPdf(scene));
  assert.ok(text.startsWith("%PDF-1.4") && text.trimEnd().endsWith("%%EOF"));
  const start = Number(/startxref\n(\d+)/.exec(text)[1]);
  assert.ok(text.slice(start).startsWith("xref"));
  const offsets = [...text.slice(start).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
  offsets.forEach((o, i) => assert.ok(text.slice(o).startsWith(`${i + 1} 0 obj`), `object ${i + 1}`));
  assert.ok(text.includes("/ca 0.5") && text.includes("B*") && text.includes("0 1 1 rg"));
});

test("PDF and EPS repeat a pattern tile", () => {
  const tiled = tileScene(scene, { layout: "grid", scale: 1, gapX: 10, gapY: 10, rotateVar: 0, scaleVar: 0, seed: 1 });
  assert.equal((new TextDecoder().decode(sceneToPdf(tiled)).match(/\/Tile Do/g) ?? []).length, tiled.tile.length);
  const eps = sceneToEps(tiled);
  assert.ok(eps.startsWith("%!PS-Adobe-3.0 EPSF-3.0") && eps.includes("/tile {") && eps.includes("%%BoundingBox: 0 0 200 100"));
});
