const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createCleanupService, isInsideRoot } = require("./cleanup-service.cjs");

test("cleanup only removes selected unchanged files older than a day", async (t) => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "mcustock-care-"));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const temp = path.join(base, "Temp");
  await fs.mkdir(temp);
  const oldFile = path.join(temp, "old.tmp");
  const recentFile = path.join(temp, "recent.tmp");
  await fs.writeFile(oldFile, "old cache data");
  await fs.writeFile(recentFile, "recent cache data");
  const now = Date.now();
  await fs.utimes(oldFile, new Date(now - 2 * 86400000), new Date(now - 2 * 86400000));
  const service = createCleanupService({ platform: "win32", tempPath: temp, env: {}, now: () => now, makeId: (() => { let id = 0; return () => `id-${++id}`; })() });

  const scan = await service.scan();
  assert.equal(scan.entries.length, 1);
  assert.equal(scan.entries[0].name, "old.tmp");
  assert.equal(await fs.stat(recentFile).then(() => true), true);
  const result = await service.clean(scan.scanId, [scan.entries[0].id]);
  assert.equal(result.removed, 1);
  assert.equal(result.log[0].status, "removed");
  assert.equal(await fs.stat(oldFile).then(() => false, () => true), true);
  assert.equal(await fs.stat(recentFile).then(() => true), true);
});

test("cleanup preview skips a file that changed after scanning", async (t) => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "mcustock-care-change-"));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const target = path.join(base, "old.tmp");
  await fs.writeFile(target, "old");
  const now = Date.now();
  await fs.utimes(target, new Date(now - 2 * 86400000), new Date(now - 2 * 86400000));
  const service = createCleanupService({ platform: "win32", tempPath: base, env: {}, now: () => now });
  const scan = await service.scan();
  await fs.writeFile(target, "new contents after preview");
  const result = await service.clean(scan.scanId, [scan.entries[0].id]);
  assert.equal(result.removed, 0);
  assert.equal(result.skipped, 1);
  assert.equal(result.log[0].status, "skipped");
  assert.equal(await fs.readFile(target, "utf8"), "new contents after preview");
});

test("cleanup rejects stale scan ids and never accepts renderer paths", async () => {
  const service = createCleanupService({ platform: "win32", tempPath: path.join(os.tmpdir(), "missing-mcustock-care"), env: {} });
  await assert.rejects(service.clean("unknown", ["C:\\Windows\\System32\\important.dll"]), /expired/);
});

test("cleanup is disabled outside the supported Windows desktop target", async () => {
  const service = createCleanupService({ platform: "darwin" });
  assert.equal((await service.scan()).supported, false);
  await assert.rejects(service.clean("scan", []), /Windows/);
});

test("cleanup path containment rejects roots and traversal", () => {
  const root = path.resolve(os.tmpdir(), "mcustock-safe-root");
  assert.equal(isInsideRoot(root, path.join(root, "cache.tmp")), true);
  assert.equal(isInsideRoot(root, root), false);
  assert.equal(isInsideRoot(root, path.resolve(root, "..", "outside.tmp")), false);
});
