import test from "node:test";
import assert from "node:assert/strict";
import { createVectorObject, isVectorDocumentV1, vectorObjectsToSvg } from "./document.ts";

test("creates serializable shape objects with stable editable defaults", () => {
  const shape = createVectorObject("rectangle", 12, 24, 80, 40);
  assert.equal(shape.type, "rectangle");
  assert.deepEqual([shape.x, shape.y, shape.width, shape.height], [12, 24, 80, 40]);
  assert.equal(typeof shape.id, "string");
  assert.equal(shape.locked, false);
});

test("accepts a valid versioned document and rejects malformed geometry", () => {
  const shape = createVectorObject("ellipse", 0, 0);
  assert.equal(isVectorDocumentV1({ version: 1, objects: [shape] }), true);
  assert.equal(isVectorDocumentV1({ version: 2, objects: [shape] }), false);
  assert.equal(isVectorDocumentV1({ version: 1, objects: [{ ...shape, x: Number.NaN }] }), false);
});

test("serializes editable SVG geometry and omits hidden objects", () => {
  const visible = { ...createVectorObject("star", 20, 30, 100, 100), name: "A&B <star>" };
  const hidden = { ...createVectorObject("rectangle", 0, 0), hidden: true };
  const svg = vectorObjectsToSvg([visible, hidden]);
  assert.match(svg, /<polygon points=/);
  assert.match(svg, /data-name="A&amp;B &lt;star&gt;"/);
  assert.doesNotMatch(svg, /<rect/);
});
