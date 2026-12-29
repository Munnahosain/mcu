// MCUSTOCK Cleaner engine (Windows). The web page never sends file paths: it only
// sends ids that this module handed out during a scan, and every destructive action
// is confirmed in a native dialog owned by the main process.
const { execFile, spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fsSync = require("node:fs");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createAssistant } = require("./cleaner-assistant.cjs");
const { createStore } = require("./cleaner-store.cjs");

const DAY = 86_400_000;
const env = (name, fallback) => process.env[name] || fallback;
const HOME = os.homedir();
const LOCAL = env("LOCALAPPDATA", path.join(HOME, "AppData", "Local"));
const ROAMING = env("APPDATA", path.join(HOME, "AppData", "Roaming"));
const WINDIR = env("WINDIR", "C:\\Windows");
const DRIVE = path.parse(HOME).root;

const registry = new Map(); // id -> { kind, ... }
const newId = () => crypto.randomUUID();

let errorLog = null; // set once the user-data folder is known
const logError = (where, error) => {
  if (errorLog) fs.appendFile(errorLog, `${new Date().toISOString()} ${where}: ${error?.stderr || error?.message || error}\n`).catch(() => undefined);
};

const psArgs = (script) => ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command",
  `[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ErrorActionPreference='SilentlyContinue'; ${script}; exit 0`];
const ps = (script) => new Promise((resolve, reject) => {
  execFile("powershell.exe", psArgs(script), { windowsHide: true, maxBuffer: 16 * 1024 * 1024, timeout: 90_000 }, (error, stdout, stderr) => {
    if (!error) return resolve(String(stdout).trim());
    logError("powershell", { stderr: stderr || error.message });
    // The command line itself is never shown to the user.
    reject(new Error("Windows could not read this information. Try Rescan."));
  });
});
// @( … ) lets a script made of statements such as foreach feed the pipeline.
const jsonScript = (script) => `@(${script}) | ConvertTo-Json -Depth 4 -Compress`;
const psJson = async (script) => {
  const out = await ps(jsonScript(script));
  if (!out) return [];
  const value = JSON.parse(out);
  return Array.isArray(value) ? value : [value];
};

// Folders and files the user chose to keep. Scans and cleaning pass over them.
let excluded = [];
const fold = (p) => (process.platform === "win32" ? p.toLowerCase() : p);
const setExcluded = (list) => { excluded = (list || []).map((p) => fold(path.resolve(p))); };
const isExcluded = (target) => {
  if (!excluded.length) return false;
  const full = fold(path.resolve(target));
  return excluded.some((kept) => inside(kept, full));
};

/**
 * Visits every regular file below `root`, several folders at a time.
 * Symlinks and junctions are never followed.
 */
async function walk(root, onFile, { skip, state, job, concurrency = 16, everything = false } = {}) {
  const queue = [root];
  let active = 0;
  const visit = async (dir) => {
    if (job?.cancelled || (!everything && isExcluded(dir))) return;
    let entries;
    try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    if (state) state.current = dir;
    const files = [];
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!skip?.(full, entry.name)) queue.push(full);
      } else if (entry.isFile() && (everything || !isExcluded(full))) files.push(full);
    }
    for (let i = 0; i < files.length && !job?.cancelled; i += 32) {
      await Promise.all(files.slice(i, i + 32).map(async (file) => {
        try { await onFile(file, await fs.lstat(file), dir); } catch { /* locked or gone */ }
      }));
    }
  };
  await new Promise((resolve) => {
    const next = () => {
      if (!queue.length && !active) return resolve();
      while (queue.length && active < concurrency) {
        active += 1;
        visit(queue.pop()).finally(() => { active -= 1; next(); });
      }
    };
    next();
  });
}

const CANCELLED = "Cancelled.";
const stopIfCancelled = (job) => { if (job?.cancelled) throw new Error(CANCELLED); };

async function dirSize(root, minAgeMs = 0, job) {
  let bytes = 0;
  let files = 0;
  const cutoff = Date.now() - minAgeMs;
  await walk(root, (_file, stat) => {
    if (minAgeMs && stat.mtimeMs > cutoff) return;
    bytes += stat.size;
    files += 1;
  }, { job, state: job });
  return { bytes, files };
}

/* ------------------------------------------------------------ cleanup */

const OLD_DOWNLOAD_AGE = 90 * DAY;

/** Cache folders of common desktop apps. Settings, logins and documents live elsewhere. */
function appCacheDirs() {
  const apps = ["discord", "Slack", "Code", path.join("Microsoft", "Teams")];
  return apps.flatMap((name) => ["Cache", "Code Cache", "GPUCache", "CachedData"].map((leaf) => path.join(ROAMING, name, leaf)));
}

/** Installers that updaters and Windows Update keep after they are done. */
async function updateLeftoverDirs() {
  const dirs = [path.join(WINDIR, "SoftwareDistribution", "Download")];
  try {
    for (const name of await fs.readdir(LOCAL)) if (name.endsWith("-updater")) dirs.push(path.join(LOCAL, name, "pending"));
  } catch { /* no local app data */ }
  return dirs;
}

/** Listed one by one so each file can be reviewed; cleaning moves it to the Recycle Bin. */
async function oldDownloads() {
  const cutoff = Date.now() - OLD_DOWNLOAD_AGE;
  const found = [];
  await walk(path.join(HOME, "Downloads"), (file, stat) => {
    if (stat.mtimeMs < cutoff && stat.atimeMs < cutoff && stat.size >= 1024 * 1024) found.push({ file, stat });
  }, { skip: skipSystem });
  found.sort((a, b) => b.stat.size - a.stat.size);
  return found.slice(0, 100).map(({ file, stat }) => {
    const id = newId();
    registry.set(id, { kind: "file", name: path.basename(file), file, bytes: stat.size, mtime: stat.mtimeMs });
    return { id, name: path.basename(file), path: file, description: "In Downloads and unused for 90 days.", sizeBytes: stat.size, fileCount: 1, category: "downloads", safety: "review" };
  });
}

async function browserCacheDirs() {
  const dirs = [];
  const chromium = [
    path.join(LOCAL, "Google", "Chrome", "User Data"),
    path.join(LOCAL, "Microsoft", "Edge", "User Data"),
    path.join(LOCAL, "BraveSoftware", "Brave-Browser", "User Data"),
  ];
  for (const base of chromium) {
    let profiles = [];
    try { profiles = (await fs.readdir(base)).filter((n) => n === "Default" || n.startsWith("Profile ")); } catch { continue; }
    for (const profile of profiles) for (const leaf of ["Cache", "Code Cache", "GPUCache"]) dirs.push(path.join(base, profile, leaf));
  }
  const firefox = path.join(LOCAL, "Mozilla", "Firefox", "Profiles");
  try { for (const p of await fs.readdir(firefox)) dirs.push(path.join(firefox, p, "cache2")); } catch { /* not installed */ }
  return dirs;
}

async function cleanupGroups() {
  return [
    { key: "temp", name: "Temporary files", category: "system", safety: "safe", minAge: DAY, dirs: [path.join(LOCAL, "Temp")], description: "Leftovers from installers and apps. Anything touched in the last day is kept." },
    { key: "wintemp", name: "Windows temp", category: "system", safety: "safe", minAge: DAY, dirs: [path.join(WINDIR, "Temp")], description: "System-wide temporary files. Files Windows still uses are skipped." },
    { key: "browser", name: "Browser caches", category: "browser", safety: "safe", minAge: 0, dirs: await browserCacheDirs(), description: "Chrome, Edge, Brave and Firefox rebuild these as you browse. Logins and history stay." },
    { key: "apps", name: "App caches", category: "apps", safety: "safe", minAge: DAY, dirs: appCacheDirs(), description: "Discord, Slack, Teams and VS Code rebuild these." },
    { key: "updates", name: "Update leftovers", category: "system", safety: "review", minAge: 7 * DAY, dirs: await updateLeftoverDirs(), description: "Downloaded installers older than a week." },
    { key: "crash", name: "Crash reports", category: "logs", safety: "safe", minAge: 0, dirs: [path.join(LOCAL, "CrashDumps")], description: "Dump files left after an app crashed." },
    { key: "dev", name: "Developer caches", category: "dev", safety: "review", minAge: 0, dirs: [path.join(LOCAL, "npm-cache"), path.join(ROAMING, "npm-cache"), path.join(LOCAL, "pip", "cache"), path.join(LOCAL, "Yarn", "Cache")], description: "npm, pip and Yarn caches. The next install downloads packages again." },
  ];
}

async function recycleBinInfo() {
  if (process.platform !== "win32") return { bytes: 0, files: 0 };
  try {
    const [info] = await psJson("$items=(New-Object -ComObject Shell.Application).Namespace(10).Items(); $sum=[double]0; foreach($i in $items){ $s=$i.ExtendedProperty('System.Size'); if(-not $s){$s=$i.Size}; $sum+=[double]$s }; [pscustomobject]@{bytes=$sum; files=$items.Count}");
    return { bytes: Number(info?.bytes) || 0, files: Number(info?.files) || 0 };
  } catch { return { bytes: 0, files: 0 }; }
}

async function scanCleanup(job) {
  const items = [];
  const groups = await cleanupGroups();
  if (job) { job.done = 0; job.total = groups.length + 2; }
  for (const group of groups) {
    let bytes = 0;
    let files = 0;
    const present = [];
    for (const dir of group.dirs) {
      const size = await dirSize(dir, group.minAge, job);
      stopIfCancelled(job);
      if (size.files) { bytes += size.bytes; files += size.files; present.push(dir); }
    }
    if (job) job.done += 1;
    if (!files) continue;
    const id = `clean:${group.key}`;
    registry.set(id, { kind: "cleanup", name: group.name, bytes, dirs: present, minAge: group.minAge });
    items.push({ id, name: group.name, path: present.join(" · "), description: group.description, sizeBytes: bytes, fileCount: files, category: group.category, safety: group.safety });
  }
  const bin = await recycleBinInfo();
  if (job) job.done += 1;
  if (bin.files) {
    registry.set("clean:recycle", { kind: "recycle", name: "Recycle Bin", bytes: bin.bytes });
    items.push({ id: "clean:recycle", name: "Recycle Bin", path: "Recycle Bin", description: "Files you already deleted. Emptying it removes them permanently.", sizeBytes: bin.bytes, fileCount: bin.files, category: "trash", safety: "permanent" });
  }
  items.push(...await oldDownloads());
  stopIfCancelled(job);
  if (job) job.done += 1;
  return items;
}

/** Deletes the files inside a cache folder; the folder itself stays. */
async function emptyDir(root, minAge, job) {
  let bytes = 0;
  let count = 0;
  let skipped = 0;
  const cutoff = Date.now() - minAge;
  await walk(root, async (file, stat) => {
    if (minAge && stat.mtimeMs > cutoff) return;
    if (job?.cancelled) return;
    try { await fs.unlink(file); bytes += stat.size; count += 1; if (job) job.done += stat.size; } catch { skipped += 1; }
  }, { job, state: job });
  return { bytes, count, skipped };
}

const PEEK_LIMIT = 200;

/** What one cleanup category would delete, biggest first. */
async function listFiles(id) {
  const group = registry.get(id);
  if (group?.kind !== "cleanup") throw new Error("Rescan and try again.");
  const cutoff = Date.now() - group.minAge;
  let found = [];
  let total = 0;
  const trim = () => { found.sort((a, b) => b.stat.size - a.stat.size); found = found.slice(0, PEEK_LIMIT); };
  for (const dir of group.dirs) {
    await walk(dir, (file, stat) => {
      if (group.minAge && stat.mtimeMs > cutoff) return;
      total += 1;
      found.push({ file, stat });
      if (found.length >= PEEK_LIMIT * 20) trim();
    });
  }
  trim();
  const files = found.map(({ file, stat }) => {
    // "peek" ids can be shown or kept, never passed to clean.
    const fileId = `peek:${crypto.createHash("sha1").update(file).digest("hex")}`;
    registry.set(fileId, { kind: "peek", file });
    return { id: fileId, name: path.basename(file), path: file, sizeBytes: stat.size, lastModified: stat.mtimeMs };
  });
  return { total, files };
}

/* ---------------------------------------------------------- files scan */

// System and program folders are left alone on every drive.
const SKIPPED = new Set(["$recycle.bin", "system volume information", "windows", "windows.old", "program files", "program files (x86)", "programdata", "appdata", "recovery", "windowsapps", "steamapps", "epic games", "riot games", "node_modules", ".git"]);
const skipSystem = (_full, name) => SKIPPED.has(name.toLowerCase());

let driveCache = null;
/** Roots of every fixed drive, system drive first. */
async function driveRoots(refresh = false) {
  if (driveCache && !refresh) return driveCache;
  let roots = [DRIVE];
  if (process.platform === "win32") {
    try {
      const rows = await psJson("Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | Select-Object DeviceID");
      const found = rows.map((r) => `${r.DeviceID}\\`).filter((r) => /^[A-Za-z]:\\$/.test(r));
      roots = [...new Set([DRIVE.toUpperCase(), ...found.map((r) => r.toUpperCase())])];
    } catch { /* fall back to the system drive */ }
  }
  driveCache = roots;
  return roots;
}

async function scanLargeFiles(minMb, state, roots) {
  const min = Math.max(50, Math.min(4096, Number(minMb) || 500)) * 1024 * 1024;
  const found = [];
  for (const root of roots || await driveRoots()) {
    await walk(root, (file, stat) => { if (stat.size >= min) found.push({ file, stat }); }, { skip: skipSystem, state, job: state });
    stopIfCancelled(state);
  }
  found.sort((a, b) => b.stat.size - a.stat.size);
  return found.slice(0, 300).map(({ file, stat }) => {
    const id = newId();
    registry.set(id, { kind: "file", name: path.basename(file), file, bytes: stat.size, mtime: stat.mtimeMs });
    return { id, name: path.basename(file), path: file, sizeBytes: stat.size, lastModified: stat.mtimeMs };
  });
}

const hashFile = (file, limit) => new Promise((resolve, reject) => {
  const hash = crypto.createHash("sha256");
  fsSync.createReadStream(file, limit ? { end: limit - 1 } : {}).on("data", (d) => hash.update(d)).on("end", () => resolve(hash.digest("hex"))).on("error", reject);
});

async function regroup(groups, keyOf) {
  const out = [];
  for (const group of groups) {
    const map = new Map();
    for (const item of group) {
      try {
        const key = await keyOf(item);
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(item);
      } catch (error) { if (error.message === CANCELLED) throw error; /* otherwise unreadable */ }
    }
    for (const next of map.values()) if (next.length > 1) out.push(next);
  }
  return out;
}

async function scanDuplicates(state, roots) {
  const all = [];
  for (const root of roots || await driveRoots()) {
    await walk(root, (file, stat) => { if (stat.size >= 1024 * 1024) all.push({ file, size: stat.size, mtime: stat.mtimeMs }); }, { skip: skipSystem, state, job: state });
    stopIfCancelled(state);
  }
  let groups = await regroup([all], (i) => i.size);
  groups = await regroup(groups, (i) => { stopIfCancelled(state); if (state) state.current = i.file; return hashFile(i.file, 65536); });
  stopIfCancelled(state);
  if (state) { state.done = 0; state.total = groups.reduce((n, g) => n + g.length, 0); }
  groups = await regroup(groups, (i) => { stopIfCancelled(state); if (state) { state.current = i.file; state.done += 1; } return hashFile(i.file); });
  stopIfCancelled(state);
  const items = [];
  groups.sort((a, b) => b[0].size * (b.length - 1) - a[0].size * (a.length - 1));
  for (const group of groups.slice(0, 200)) {
    const groupId = newId();
    group.sort((a, b) => b.mtime - a.mtime); // newest copy is kept
    group.forEach((entry, index) => {
      const id = newId();
      registry.set(id, { kind: "file", name: path.basename(entry.file), file: entry.file, bytes: entry.size, mtime: entry.mtime, group: groupId, groupSize: group.length });
      items.push({ id, name: path.basename(entry.file), path: entry.file, sizeBytes: entry.size, lastModified: entry.mtime, duplicateGroupId: groupId, keep: index === 0 });
    });
  }
  return items;
}

/* ----------------------------------------------------------- space map */

// One walk records the size of every folder below a root, so drilling in is instant.
const indexes = new Map(); // root -> Promise<Map<folder, bytes>>
const inside = (parent, child) => child === parent || child.startsWith(parent.endsWith(path.sep) ? parent : parent + path.sep);

function indexTree(root, state, concurrency) {
  for (const [known, index] of indexes) if (inside(known, root)) return index;
  const job = (async () => {
    const sizes = new Map();
    await walk(root, (_file, stat, dir) => { sizes.set(dir, (sizes.get(dir) || 0) + stat.size); }, { state, concurrency, everything: true });
    const totals = new Map();
    for (const [dir, bytes] of sizes) {
      for (let at = dir; ; at = path.dirname(at)) {
        totals.set(at, (totals.get(at) || 0) + bytes);
        if (at === root || path.dirname(at) === at) break;
      }
    }
    return totals;
  })();
  indexes.set(root, job);
  return job;
}

async function usage(root) {
  const stat = await fs.statfs(root);
  const total = stat.blocks * stat.bsize;
  return { label: root.replace(/\\$/, ""), totalBytes: total, usedBytes: total - stat.bavail * stat.bsize };
}

async function scanSpace(nodeId, state, fresh = false) {
  if (fresh) indexes.clear();
  if (!nodeId || nodeId === "computer") {
    const nodes = [];
    for (const root of await driveRoots(fresh)) {
      try {
        const info = await usage(root);
        const id = `drive:${info.label}`;
        registry.set(id, { kind: "folder", dir: root });
        nodes.push({ id, name: info.label || root, path: root, sizeBytes: info.usedBytes, folder: true });
      } catch { /* drive not ready */ }
    }
    return { path: "", nodes };
  }
  const root = registry.get(nodeId)?.kind === "folder" ? registry.get(nodeId).dir : null;
  if (!root) throw new Error("That folder is no longer part of the scan. Rescan and try again.");
  const index = await indexTree(root, state);
  const entries = await fs.readdir(root, { withFileTypes: true });
  const nodes = [];
  let looseBytes = 0;
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) {
      const bytes = index.get(full) || 0;
      if (bytes < 1024 * 1024) continue;
      const id = newId();
      registry.set(id, { kind: "folder", dir: full });
      nodes.push({ id, name: entry.name, path: full, sizeBytes: bytes, folder: true });
    } else if (entry.isFile()) {
      try { looseBytes += (await fs.lstat(full)).size; } catch { /* locked */ }
    }
  }
  if (looseBytes > 1024 * 1024) nodes.push({ id: "loose", name: "Files here", path: root, sizeBytes: looseBytes, folder: false });
  return { path: root, nodes: nodes.sort((a, b) => b.sizeBytes - a.sizeBytes) };
}

async function disk() {
  const drives = [];
  for (const root of await driveRoots()) {
    try { drives.push(await usage(root)); } catch { /* drive not ready */ }
  }
  return { ...(drives[0] || await usage(DRIVE)), drives };
}

/* ------------------------------------------------- startup, apps, safety */

const RUN = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const APPROVED = "Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved";
const STARTUP_DIR = "Microsoft\\Windows\\Start Menu\\Programs\\Startup";

// Two places Windows starts programs from: the registry and the Startup folders.
const startupScript = `foreach($h in 'HKCU','HKLM'){
  $k=Get-Item "\${h}:\\${RUN}"; $a=Get-Item "\${h}:\\${APPROVED}\\Run"
  foreach($n in $k.Property){ $b=$null; if($a){$b=$a.GetValue($n)}; [pscustomobject]@{hive=$h;source='run';name=$n;command=[string]$k.GetValue($n);enabled=(-not $b -or ($b[0] % 2) -eq 0)} }
  $root=if($h -eq 'HKCU'){$env:APPDATA}else{$env:ProgramData}; $f=Get-Item "\${h}:\\${APPROVED}\\StartupFolder"; $w=New-Object -ComObject WScript.Shell
  foreach($i in Get-ChildItem -LiteralPath "$root\\${STARTUP_DIR}" -File){ if($i.Name -eq 'desktop.ini'){continue}; $b=$null; if($f){$b=$f.GetValue($i.Name)}; $t=$i.FullName; if($i.Extension -eq '.lnk'){$t=$w.CreateShortcut($i.FullName).TargetPath}; [pscustomobject]@{hive=$h;source='folder';name=$i.Name;command=[string]$t;enabled=(-not $b -or ($b[0] % 2) -eq 0)} }
}`;

async function startupItems() {
  if (process.platform !== "win32") return [];
  const rows = await psJson(startupScript);
  return rows.filter((r) => r.name).map((r) => {
    const folder = r.source === "folder";
    const id = `startup:${r.hive}:${r.source}:${r.name}`;
    registry.set(id, { kind: "startup", hive: r.hive, source: r.source, name: r.name });
    const who = r.hive === "HKCU" ? "current user" : "all users";
    return { id, name: folder ? r.name.replace(/\.(lnk|url|bat|cmd|exe)$/i, "") : r.name, command: r.command, location: `${folder ? "Startup folder" : "Registry"} (${who})`, needsAdmin: r.hive !== "HKCU", enabled: Boolean(r.enabled) };
  });
}

// PowerShell also treats curly quotes as string delimiters.
const quote = (text) => text.replace(/['\u2018\u2019\u201a\u201b]/g, "$&$&");

/** Same switch Task Manager uses; nothing is deleted. */
async function setStartup(id, enabled) {
  const item = registry.get(id);
  if (item?.kind !== "startup") throw new Error("Refresh the list and try again.");
  const key = `${item.hive}:\\${APPROVED}\\${item.source === "folder" ? "StartupFolder" : "Run"}`;
  const script = `New-Item -Path '${key}' -ErrorAction SilentlyContinue | Out-Null; Set-ItemProperty -Path '${key}' -Name '${quote(item.name)}' -Type Binary -Value ([byte[]](${enabled ? 2 : 3},0,0,0,0,0,0,0,0,0,0,0))`;
  if (item.hive === "HKCU") await ps(script);
  else {
    // Windows asks for administrator permission; only this one value is written.
    const encoded = Buffer.from(script, "utf16le").toString("base64");
    await ps(`Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile','-EncodedCommand','${encoded}'`);
  }
  const now = (await startupItems()).find((entry) => entry.id === id);
  if (now?.enabled !== Boolean(enabled)) throw new Error("Windows did not allow the change.");
  return { enabled: now.enabled };
}

async function installedApps() {
  if (process.platform !== "win32") return [];
  const rows = await psJson("Get-ItemProperty 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' | Where-Object { $_.DisplayName -and -not $_.SystemComponent -and -not $_.ParentKeyName } | Select-Object DisplayName,Publisher,DisplayVersion,EstimatedSize,UninstallString");
  const seen = new Set();
  return rows.filter((r) => !seen.has(`${r.DisplayName}|${r.DisplayVersion}`) && seen.add(`${r.DisplayName}|${r.DisplayVersion}`)).map((r) => {
    const id = newId();
    registry.set(id, { kind: "app", name: r.DisplayName, uninstall: r.UninstallString || "" });
    return { id, name: r.DisplayName, publisher: r.Publisher || "", version: r.DisplayVersion || "", sizeBytes: (Number(r.EstimatedSize) || 0) * 1024, builtIn: !r.UninstallString };
  });
}

async function protection() {
  if (process.platform !== "win32") return [];
  const [d] = await psJson("$s=Get-MpComputerStatus; [pscustomobject]@{av=$s.AntivirusEnabled;rt=$s.RealTimeProtectionEnabled;age=$s.AntivirusSignatureAge;scan=$s.QuickScanAge}").catch(() => []);
  const fw = await psJson("Get-NetFirewallProfile | Select-Object Name,@{n='on';e={[bool]($_.Enabled -eq 'True' -or $_.Enabled -eq 1)}}").catch(() => []);
  const checks = [];
  const add = (id, title, subtitle, ok, statusLabel, icon) => checks.push({ id, title, subtitle, ok, statusLabel, icon });
  if (d && d.av !== null) {
    add("av", "Antivirus", "Microsoft Defender", Boolean(d.av), d.av ? "On" : "Off", "shield");
    add("rt", "Real-time protection", "Checks files as they are opened", Boolean(d.rt), d.rt ? "On" : "Off", "bolt");
    add("sig", "Definitions", `${d.age} day(s) old`, d.age <= 3, d.age <= 3 ? "Up to date" : "Old", "clock");
    add("scan", "Last quick scan", d.scan > 3650 ? "Never" : `${d.scan} day(s) ago`, d.scan <= 14, d.scan <= 14 ? "Recent" : "Due", "check");
  }
  if (fw.length) {
    const on = fw.every((p) => p.on);
    add("fw", "Firewall", "Blocks unwanted network connections", on, on ? "On" : "Off", "globe");
  }
  return checks;
}

/* ----------------------------------------------------------------- IPC */

function registerCleaner({ ipcMain, shell, dialog, safeStorage, userDataPath, isTrusted, getWindow }) {
  const store = createStore(userDataPath);
  const assistant = createAssistant({ safeStorage, userDataPath });
  let busy = null;
  const state = { current: "", done: 0, total: 0, cancelled: false };
  const percent = () => (state.total ? Math.min(100, Math.round((state.done / state.total) * 100)) : null);
  errorLog = path.join(userDataPath, "cleaner-errors.log");

  const confirm = async ({ title, note, rows = [], confirmLabel }) => {
    try {
      return await require("./confirm-window.cjs").askInAppStyle(getWindow(), { title, note, rows, confirmLabel });
    } catch (error) {
      // Never skip the question: fall back to the Windows dialog.
      logError("confirm", error);
      const detail = [note, ...rows.map((row) => `• ${row.name} ${row.value || ""} ${row.tag || ""}`)].filter(Boolean).join("\n");
      const { response } = await dialog.showMessageBox(getWindow(), { type: "warning", title: "MCUSTOCK System Care", message: title, detail, buttons: ["Cancel", confirmLabel], defaultId: 0, cancelId: 0, noLink: true });
      return response === 1;
    }
  };
  const handle = (name, fn) => ipcMain.handle(`mcustock:cleaner:${name}`, async (event, ...args) => {
    if (!isTrusted(event)) throw new Error("System Care is only available inside the MCUSTOCK desktop app.");
    return fn(...args);
  });
  const loadExcluded = async () => setExcluded((await store.settings()).excluded);
  // One disk-heavy job at a time.
  const exclusive = async (fn) => {
    if (busy) await busy.catch(() => undefined);
    Object.assign(state, { done: 0, total: 0, cancelled: false });
    busy = loadExcluded().then(fn);
    try { return await busy; } finally { busy = null; Object.assign(state, { current: "", done: 0, total: 0, cancelled: false }); }
  };

  // Read-only scan that runs when the app opens, so the page has results waiting.
  const snapshot = { scanning: false, stage: "", version: 0, stamps: {}, disk: null, space: null, protection: null, startup: null, apps: null, junk: null };
  const publish = (key, value) => {
    snapshot[key] = value;
    snapshot.version += 1;
    snapshot.stamps[key] = snapshot.version;
  };
  let finished = 0;
  let stopped = false;
  const step = async (key, job) => {
    try { publish(key, await job()); } catch (error) { if (error.message !== CANCELLED) logError(key, error); }
    finished += 1;
  };
  const runScan = async () => {
    if (snapshot.scanning) return;
    snapshot.scanning = true;
    finished = 0;
    stopped = false;
    snapshot.stage = "Scanning";
    try {
      await Promise.all([
        step("disk", disk),
        step("space", async () => (await scanSpace("computer", state, true)).nodes),
        step("protection", protection),
        step("startup", startupItems),
        step("apps", installedApps),
      ]);
      await step("junk", () => exclusive(() => { stopIfCancelled({ cancelled: stopped }); return scanCleanup(state); }));
      if (stopped) return;
      snapshot.stage = "Mapping drives";
      for (const root of await driveRoots()) await indexTree(root, null, 6).catch((error) => logError("index", error));
    } finally {
      snapshot.scanning = false;
      snapshot.stage = "";
      snapshot.version += 1;
    }
  };
  if (process.platform === "win32") {
    setTimeout(() => void store.settings().then((settings) => settings.scanOnStart && runScan()).catch((error) => logError("startup-scan", error)), 4000).unref?.();
  }
  const gb = (n) => (n >= 1e9 ? `${(n / 1024 ** 3).toFixed(1)} GB` : `${Math.round(n / 1024 ** 2)} MB`);

  handle("disk", () => disk());
  handle("snapshot", () => ({
    ...snapshot,
    current: state.current,
    // Five quick checks count for 40%, the cache scan for the rest.
    percent: snapshot.stage === "Scanning" ? Math.min(99, Math.min(finished, 5) * 8 + Math.round((percent() || 0) * 0.6)) : null,
  }));
  handle("cancel", () => { stopped = true; if (busy) state.cancelled = true; });
  handle("start-scan", () => { void runScan(); });
  handle("progress", () => ({ current: state.current, percent: percent() }));
  handle("scan-cleanup", () => exclusive(async () => {
    const items = await scanCleanup(state);
    if (snapshot.junk) publish("junk", items);
    return items;
  }));
  handle("files", async (id) => { await loadExcluded(); return listFiles(String(id)); });
  // Kept paths only ever come from a scan id or the native folder picker.
  const keep = async (target) => {
    const next = await store.exclude(target);
    setExcluded(next.excluded);
    return next;
  };
  handle("keep-file", async (id) => {
    const item = registry.get(String(id));
    return item?.kind === "peek" ? keep(item.file) : store.settings();
  });
  handle("exclude-folder", async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), { title: "Keep this folder", properties: ["openDirectory"] });
    return canceled || !filePaths[0] ? store.settings() : keep(filePaths[0]);
  });
  handle("exclude-remove", async (target) => {
    const next = await store.include(String(target));
    setExcluded(next.excluded);
    return next;
  });
  handle("scan-large", (minMb) => exclusive(() => scanLargeFiles(minMb, state)));
  handle("scan-duplicates", () => exclusive(() => scanDuplicates(state)));
  handle("scan-space", (nodeId, fresh) => scanSpace(String(nodeId || "computer"), state, Boolean(fresh)));
  handle("startup-list", () => startupItems());
  handle("startup-set", (id, enabled) => setStartup(String(id), Boolean(enabled)));
  handle("apps", () => installedApps());
  handle("protection", () => protection());

  handle("settings", () => store.settings());
  handle("settings-save", async (patch) => {
    // Turning the safety prompt off is itself confirmed natively.
    if (patch?.askBeforeCleaning === false && !(await confirm({ title: "Stop asking before cleaning?", note: "Cleaning will start as soon as you press Clean.", confirmLabel: "Stop asking" }))) return store.settings();
    return store.saveSettings(patch);
  });
  handle("history", () => store.history());
  handle("history-clear", () => store.clearHistory());
  handle("assistant-status", () => assistant.status());
  handle("assistant-key-save", (provider, key) => assistant.saveKey(provider, key));
  handle("assistant-key-remove", (provider) => assistant.removeKey(provider));
  handle("assistant-ask", (provider, question, context) => assistant.ask(provider, question, context));

  handle("open", (id) => {
    const item = registry.get(String(id));
    const target = item?.file || item?.dir;
    if (target) shell.showItemInFolder(target);
  });

  handle("clean", async (ids) => {
    const picked = [...new Set(Array.isArray(ids) ? ids : [])].map((id) => [id, registry.get(id)]).filter(([, v]) => v && ["cleanup", "recycle", "file"].includes(v.kind));
    if (!picked.length) return { cancelled: true };
    // Never remove every copy of a duplicate.
    const perGroup = new Map();
    for (const [, v] of picked) if (v.group) perGroup.set(v.group, (perGroup.get(v.group) || 0) + 1);
    for (const [, v] of picked) if (v.group && perGroup.get(v.group) >= v.groupSize) throw new Error("Keep at least one copy of each duplicate.");

    const total = picked.reduce((sum, [, v]) => sum + v.bytes, 0);
    const rows = picked.slice(0, 12).map(([, v]) => ({ name: v.name, value: gb(v.bytes), tag: v.kind === "file" ? "to Recycle Bin" : "permanent" }));
    if (picked.length > 12) rows.push({ name: `…and ${picked.length - 12} more` });
    const { askBeforeCleaning } = await store.settings();
    if (askBeforeCleaning && !(await confirm({ title: `Clean ${gb(total)}?`, rows, confirmLabel: "Clean" }))) return { cancelled: true };

    return exclusive(async () => {
      const done = [];
      let bytes = 0;
      let skipped = 0;
      const removed = [];
      state.total = total;
      for (const [id, v] of picked) {
        if (state.cancelled) break;
        const before = bytes;
        try {
          if (v.kind === "file") {
            if (isExcluded(v.file)) { skipped += 1; continue; }
            const stat = await fs.lstat(v.file);
            if (!stat.isFile() || stat.size !== v.bytes || stat.mtimeMs !== v.mtime) { skipped += 1; continue; } // changed since the scan
            await shell.trashItem(v.file);
            bytes += v.bytes;
          } else if (v.kind === "recycle") {
            await ps("Clear-RecycleBin -Force");
            bytes += v.bytes;
          } else {
            for (const dir of v.dirs) {
              const result = await emptyDir(dir, v.minAge, state);
              bytes += result.bytes;
              skipped += result.skipped;
            }
            if (state.cancelled) {
              v.bytes = Math.max(0, v.bytes - (bytes - before));
              removed.push(v.name);
              break;
            }
          }
          if (v.kind !== "cleanup") state.done += v.bytes;
          registry.delete(id);
          done.push(id);
          removed.push(v.name);
        } catch (error) { logError("clean", error); skipped += 1; }
      }
      if (snapshot.junk) publish("junk", snapshot.junk.filter((item) => !done.includes(item.id)).map((item) => ({ ...item, sizeBytes: registry.get(item.id)?.bytes ?? item.sizeBytes })));
      indexes.clear();
      if (removed.length) {
        await store.record({ action: "Cleaned", bytes, count: removed.length, names: removed.slice(0, 20) }).catch(() => undefined);
      }
      return { cancelled: false, done, bytes, skipped };
    });
  });

  handle("uninstall", async (id) => {
    const item = registry.get(String(id));
    if (item?.kind !== "app" || !item.uninstall) throw new Error("This app cannot be removed from here.");
    if (!(await confirm({ title: `Uninstall ${item.name}?`, note: "Its own uninstaller will open.", confirmLabel: "Uninstall" }))) return { cancelled: true };
    // The command comes from the Windows registry, never from the page.
    spawn(item.uninstall, { shell: true, detached: true, stdio: "ignore" }).unref();
    await store.record({ action: "Uninstaller opened", bytes: 0, count: 1, names: [item.name] }).catch(() => undefined);
    return { cancelled: false };
  });
}

module.exports = { registerCleaner, _test: { jsonScript, psArgs, startupScript, oldDownloads, listFiles, setExcluded, walk, dirSize, emptyDir, scanDuplicates, scanSpace, registry } };
