const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createHistoryStore } = require("./system-care-history.cjs");

test("System Care history stores recent local action summaries without paths", async (t) => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "mcustock-history-"));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const history = createHistoryStore(path.join(base, "care", "history.json"));
  await Promise.all([
    history.record({ action: "Cache cleanup", summary: "One file removed", items: [{ name: "cache.bin", status: "removed", path: "C:\\private\\cache.bin" }] }),
    history.record({ action: "DNS cache flush", summary: "Completed" }),
  ]);
  const items = await history.list();
  assert.equal(items.length, 2);
  assert.equal(items[0].action, "DNS cache flush");
  assert.equal(Object.hasOwn(items[1].items[0], "path"), false);
});
