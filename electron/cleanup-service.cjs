const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");

const DAY = 24 * 60 * 60 * 1000;
const MAX_FILES = 12_000;
const MAX_DEPTH = 7;

function isInsideRoot(root, target) {
  const relative = path.relative(path.resolve(root), path.resolve(target));
  return Boolean(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function createCleanupService({ platform = process.platform, env = process.env, tempPath = os.tmpdir(), cachePath = "", userDataPath = "", logsPath = "", fsApi = fs, now = Date.now, makeId = () => crypto.randomUUID(), history = null } = {}) {
  const scans = new Map();
  const ttl = 10 * 60 * 1000;
  const recordHistory = async (event) => { if (history) await history.record(event).catch(() => undefined); };

  function roots() {
    if (platform !== "win32") return [];
    const result = [];
    const add = (id, label, root, minAgeMs = DAY) => { if (root) result.push({ id, label, root: path.resolve(root), minAgeMs }); };
    add("temporary", "Temporary files", tempPath);
    add("mcustock-logs", "MCUSTOCK logs · review", logsPath, 30 * DAY);
    if (cachePath) {
      add("mcustock-cache", "MCUSTOCK cache", cachePath);
      add("mcustock-gpu-cache", "MCUSTOCK graphics cache", path.join(path.dirname(cachePath), "GPUCache"));
    }
    const localAppData = env.LOCALAPPDATA || "";
    const roamingAppData = env.APPDATA || "";
    add("app-discord-cache", "Discord cache", path.join(localAppData, "Discord", "Cache"));
    add("app-slack-cache", "Slack cache", path.join(roamingAppData, "Slack", "Cache"));
    add("app-vscode-cache", "Visual Studio Code cache", path.join(roamingAppData, "Code", "Cache"));
    add("app-vscode-data", "Visual Studio Code cached data", path.join(roamingAppData, "Code", "CachedData"));
    add("app-spotify-cache", "Spotify browser cache", path.join(localAppData, "Spotify", "Browser", "Cache"));
    add("app-npm-cache", "npm package cache", path.join(env.USERPROFILE || os.homedir(), ".npm", "_cacache"));
    add("app-yarn-cache", "Yarn package cache", path.join(localAppData, "Yarn", "Cache"));
    add("app-pnpm-cache", "pnpm package cache", path.join(localAppData, "pnpm", "store"));
    add("crash-dumps", "Application crash reports · review", path.join(localAppData, "CrashDumps"), 30 * DAY);

    const local = localAppData;
    const roaming = roamingAppData;
    for (const browser of [
      { id: "chrome", name: "Chrome", base: path.join(local, "Google", "Chrome", "User Data") },
      { id: "edge", name: "Edge", base: path.join(local, "Microsoft", "Edge", "User Data") },
      { id: "brave", name: "Brave", base: path.join(local, "BraveSoftware", "Brave-Browser", "User Data") },
    ]) add(`${browser.id}-cache`, `${browser.name} cache`, path.join(browser.base, "Default", "Cache"));
    if (roaming) add("firefox-cache", "Firefox cache", path.join(roaming, "Mozilla", "Firefox", "Profiles"));
    const seenRoots = new Set();
    return result.filter((item) => {
      const key = platform === "win32" ? item.root.toLowerCase() : item.root;
      if (seenRoots.has(key)) return false;
      seenRoots.add(key);
      return true;
    });
  }

  async function scan() {
    if (platform !== "win32") return { supported: false, reason: "System Care cleanup is currently available in the Windows desktop app.", categories: [] };
    const entries = [];
    let inaccessible = 0;
    const categories = roots().map(({ id, label }) => ({ id, label, count: 0, bytes: 0, available: false }));
    const byId = new Map(categories.map((item) => [item.id, item]));
    const snapshot = new Map();
    const cutoff = now() - DAY;

    async function visit(root, directory, categoryId, minAgeMs, depth) {
      if (entries.length >= MAX_FILES || depth > MAX_DEPTH) return;
      let dirents;
      try { dirents = await fsApi.readdir(directory, { withFileTypes: true }); } catch (error) { if (!["ENOENT", "ENOTDIR"].includes(error?.code)) inaccessible++; return; }
      for (const dirent of dirents) {
        if (entries.length >= MAX_FILES) break;
        if (dirent.isSymbolicLink()) continue;
        const filePath = path.join(directory, dirent.name);
        if (!isInsideRoot(root, filePath)) continue;
        if (dirent.isDirectory()) { await visit(root, filePath, categoryId, minAgeMs, depth + 1); continue; }
        if (!dirent.isFile()) continue;
        let stats;
        try { stats = await fsApi.stat(filePath); } catch (error) { if (!["ENOENT", "ENOTDIR"].includes(error?.code)) inaccessible++; continue; }
        if (stats.mtimeMs > now() - minAgeMs || stats.mtimeMs > cutoff) continue;
        const token = makeId();
        snapshot.set(token, { filePath, root, size: stats.size, mtimeMs: stats.mtimeMs, categoryId, expiresAt: now() + ttl });
        const category = byId.get(categoryId);
        category.count += 1;
        category.bytes += stats.size;
        category.available = true;
        entries.push({ id: token, categoryId, name: path.basename(filePath), folder: path.basename(path.dirname(filePath)), size: stats.size, modifiedAt: stats.mtimeMs });
      }
    }

    for (const category of roots()) {
      try {
        const chromiumBases = {
          "chrome-cache": path.join(env.LOCALAPPDATA || "", "Google", "Chrome", "User Data"),
          "edge-cache": path.join(env.LOCALAPPDATA || "", "Microsoft", "Edge", "User Data"),
          "brave-cache": path.join(env.LOCALAPPDATA || "", "BraveSoftware", "Brave-Browser", "User Data"),
        };
        if (chromiumBases[category.id]) {
          const profiles = await fsApi.readdir(chromiumBases[category.id], { withFileTypes: true }).catch((error) => { if (!["ENOENT", "ENOTDIR"].includes(error?.code)) inaccessible++; return []; });
          for (const profile of profiles) {
            if (!profile.isDirectory() || profile.isSymbolicLink() || !(profile.name === "Default" || /^Profile \d+$/.test(profile.name))) continue;
            const cacheRoot = path.join(chromiumBases[category.id], profile.name, "Cache");
            try { const stat = await fsApi.lstat(cacheRoot); if (stat.isDirectory() && !stat.isSymbolicLink()) await visit(cacheRoot, cacheRoot, category.id, category.minAgeMs, 0); }
            catch (error) { if (!["ENOENT", "ENOTDIR"].includes(error?.code)) inaccessible++; }
          }
          continue;
        }
        const stat = await fsApi.lstat(category.root);
        if (!stat.isDirectory() || stat.isSymbolicLink()) continue;
        if (category.id === "firefox-cache") {
          const profiles = await fsApi.readdir(category.root, { withFileTypes: true }).catch(() => []);
          for (const profile of profiles) if (profile.isDirectory() && !profile.isSymbolicLink()) {
            const cacheRoot = path.join(category.root, profile.name, "cache2");
            try { const profileCache = await fsApi.lstat(cacheRoot); if (profileCache.isDirectory() && !profileCache.isSymbolicLink()) await visit(cacheRoot, cacheRoot, category.id, category.minAgeMs, 0); }
            catch (error) { if (!["ENOENT", "ENOTDIR"].includes(error?.code)) inaccessible++; }
          }
        } else await visit(category.root, category.root, category.id, category.minAgeMs, 0);
      } catch (error) { if (!["ENOENT", "ENOTDIR"].includes(error?.code)) inaccessible++; /* An uninstalled app or absent cache is shown as empty. */ }
    }
    const scanId = makeId();
    scans.set(scanId, snapshot);
    for (const [key, value] of scans) if (![...value.values()].some((entry) => entry.expiresAt > now())) scans.delete(key);
    return { supported: true, scanId, capped: entries.length >= MAX_FILES, inaccessible, categories, entries };
  }

  async function clean(scanId, ids) {
    if (platform !== "win32") throw new Error("System Care cleanup is only available in the Windows desktop app.");
    if (typeof scanId !== "string" || !Array.isArray(ids) || ids.length > MAX_FILES) throw new Error("Select files from a current scan.");
    const snapshot = scans.get(scanId);
    if (!snapshot) throw new Error("This scan has expired. Scan again before cleaning.");
    const results = { removed: 0, bytes: 0, skipped: 0, log: [] };
    for (const id of new Set(ids)) {
      const item = snapshot.get(id);
      if (!item || item.expiresAt < now() || !isInsideRoot(item.root, item.filePath)) { results.skipped++; results.log.push({ name: "Unknown selection", status: "skipped", reason: "This item is no longer available in the scan." }); continue; }
      try {
        const rootStat = await fsApi.lstat(item.root);
        const realRoot = await fsApi.realpath(item.root);
        const realFile = await fsApi.realpath(item.filePath);
        const canonicalRoot = path.resolve(item.root);
        const normalizedRoot = platform === "win32" ? canonicalRoot.toLowerCase() : canonicalRoot;
        const normalizedRealRoot = platform === "win32" ? path.resolve(realRoot).toLowerCase() : path.resolve(realRoot);
        if (!rootStat.isDirectory() || rootStat.isSymbolicLink() || normalizedRoot !== normalizedRealRoot || !isInsideRoot(realRoot, realFile)) throw new Error("The cache location changed after scanning.");
        const stats = await fsApi.lstat(item.filePath);
        if (!stats.isFile() || stats.isSymbolicLink() || stats.size !== item.size || stats.mtimeMs !== item.mtimeMs || stats.mtimeMs > now() - DAY) { results.skipped++; results.log.push({ name: path.basename(item.filePath), status: "skipped", reason: "Changed after the scan or no longer eligible." }); continue; }
        await fsApi.unlink(item.filePath);
        results.removed++;
        results.bytes += stats.size;
        results.log.push({ name: path.basename(item.filePath), status: "removed" });
        snapshot.delete(id);
      } catch { results.skipped++; results.log.push({ name: path.basename(item.filePath), status: "skipped", reason: "In use or unavailable; permission may be required." }); }
    }
    await recordHistory({ action: "Cache cleanup", summary: `${results.removed} removed, ${results.skipped} skipped`, bytes: results.bytes, items: results.log });
    return results;
  }

  return { scan, clean };
}

module.exports = { createCleanupService, isInsideRoot };
