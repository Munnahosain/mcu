const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { createSystemCareService, parseWindowsArguments } = require("./system-care-service.cjs");

test("folder review finds exact duplicates and only moves selected copies to Trash", async (t) => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "mcustock-system-care-"));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const folder = path.join(base, "review");
  const trash = path.join(base, "trash");
  await fs.mkdir(folder); await fs.mkdir(trash);
  await fs.writeFile(path.join(folder, "first.bin"), "same data");
  await fs.writeFile(path.join(folder, "second.bin"), "same data");
  await fs.writeFile(path.join(folder, "different.bin"), "other data");
  let counter = 0;
  const service = createSystemCareService({
    platform: "win32",
    userDataPath: base,
    makeId: () => `token-${++counter}`,
    shell: { trashItem: async (source) => fs.rename(source, path.join(trash, path.basename(source))) },
  });
  const result = await service.scanUserFolders([folder], "duplicates");
  assert.equal(result.entries.length, 2);
  const moved = await service.moveReviewedFilesToTrash(result.scanId, [result.entries[0].id]);
  assert.equal(moved.moved, 1);
  assert.equal((await fs.readdir(trash)).length, 1);
  assert.equal((await fs.readdir(folder)).length, 2);
});

test("large file scan only reports files at or above its threshold and rejects drive roots", async (t) => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "mcustock-large-review-"));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  await fs.writeFile(path.join(base, "small.txt"), "small");
  const service = createSystemCareService({ platform: "win32", userDataPath: base });
  const scan = await service.scanUserFolders([base], "large");
  assert.equal(scan.entries.length, 0);
  await assert.rejects(service.scanUserFolders([path.parse(base).root], "large"), /inside a drive/);
});

test("old-file review only returns files older than 90 days", async (t) => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "mcustock-old-files-"));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const oldFile = path.join(base, "old-download.zip");
  await fs.writeFile(oldFile, "old");
  const old = Date.now() - 120 * 86400000;
  await fs.utimes(oldFile, new Date(old), new Date(old));
  await fs.writeFile(path.join(base, "recent-download.zip"), "recent");
  const service = createSystemCareService({ platform: "win32", userDataPath: base });
  const scan = await service.scanUserFolders([base], "old-downloads");
  assert.deepEqual(scan.entries.map((entry) => entry.name), ["old-download.zip"]);
});

test("folder storage map reports real file sizes without moving files", async (t) => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "mcustock-folder-map-"));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const child = path.join(base, "Assets");
  await fs.mkdir(child);
  await fs.writeFile(path.join(child, "asset.bin"), "12345");
  const service = createSystemCareService({ platform: "win32", userDataPath: base });
  const result = await service.folderUsage([base]);
  assert.equal(result.folders[0].children[0].name, "Assets");
  assert.equal(result.folders[0].children[0].bytes, 5);
  assert.equal(await fs.readFile(path.join(child, "asset.bin"), "utf8"), "12345");
});

test("startup toggles preserve and restore the current-user registry command", async (t) => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "mcustock-startup-"));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  let active = true;
  const calls = [];
  const runLine = "    Demo App    REG_SZ    \"C:\\Demo App\\demo.exe\" --startup\r\n";
  const exec = async (_file, args) => {
    calls.push(args);
    if (args[0] === "query" && args.length === 2) return { stdout: active ? runLine : "" };
    if (args[0] === "query" && args[2] === "/v") return { stdout: active ? runLine : "" };
    if (args[0] === "delete") { active = false; return { stdout: "" }; }
    if (args[0] === "add") { active = true; return { stdout: "" }; }
    throw new Error(`Unexpected reg command: ${args.join(" ")}`);
  };
  const service = createSystemCareService({ platform: "win32", userDataPath: base, exec });
  const [item] = await service.startupItems();
  assert.equal(item.name, "Demo App");
  await service.setStartupItemEnabled(item.id, false);
  assert.equal((await service.startupItems())[0].enabled, false);
  await service.setStartupItemEnabled(item.id, true);
  assert.equal((await service.startupItems())[0].enabled, true);
  assert.ok(calls.some((args) => args[0] === "delete"));
  assert.ok(calls.some((args) => args[0] === "add"));
});

test("registered application uninstall opens its executable with safely parsed arguments", async () => {
  let launch;
  const service = createSystemCareService({
    platform: "win32",
    exec: async () => ({ stdout: JSON.stringify({ PSPath: "HKLM:\\Demo", DisplayName: "Demo App", UninstallString: '"C:\\Program Files\\Demo\\unins000.exe" /uninstall /log="a b.log"' }) }),
    spawnProcess: (executable, args, options) => { launch = { executable, args, options }; const child = new EventEmitter(); setImmediate(() => child.emit("spawn")); return child; },
  });
  const { apps } = await service.installedApplications();
  const result = await service.uninstallApplication(apps[0].id);
  assert.equal(result.launched, true);
  assert.equal(launch.executable, "C:\\Program Files\\Demo\\unins000.exe");
  assert.deepEqual(launch.args, ["/uninstall", "/log=a b.log"]);
  assert.equal(launch.options.shell, undefined);
});

test("Windows command-line parser handles quoted paths and escaped quotes", () => {
  assert.deepEqual(parseWindowsArguments('"C:\\Program Files\\Demo\\tool.exe" /flag "a b"'), ["C:\\Program Files\\Demo\\tool.exe", "/flag", "a b"]);
  assert.deepEqual(parseWindowsArguments('tool.exe /value:"a \\\"b\\\""'), ["tool.exe", "/value:a \"b\""]);
});

test("maintenance and storage actions remain Windows-only", async () => {
  const service = createSystemCareService({ platform: "darwin" });
  await assert.rejects(service.storageOverview(), /Windows/);
  await assert.rejects(service.emptyRecycleBin(), /Windows/);
});
