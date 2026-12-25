const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const { createReadStream } = require("node:fs");
const { promisify } = require("node:util");
const { execFile, spawn } = require("node:child_process");

const execFileAsync = promisify(execFile);
const MAX_FILES = 20_000;
const MAX_DEPTH = 16;
const LARGE_FILE_THRESHOLDS = new Set([100, 250, 500, 1024].map((value) => value * 1024 * 1024));
const RUN_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";

function parseWindowsArguments(commandLine) {
  const args = [];
  let index = 0;
  while (index < commandLine.length) {
    while (/\s/.test(commandLine[index] || "")) index++;
    if (index >= commandLine.length) break;
    let value = "";
    let quoted = false;
    while (index < commandLine.length) {
      if (commandLine[index] === "\\") {
        let slashes = 0;
        while (commandLine[index] === "\\") { slashes++; index++; }
        if (commandLine[index] === '"') {
          value += "\\".repeat(Math.floor(slashes / 2));
          if (slashes % 2) { value += '"'; index++; }
          else { quoted = !quoted; index++; }
        } else value += "\\".repeat(slashes);
        continue;
      }
      if (commandLine[index] === '"') { quoted = !quoted; index++; continue; }
      if (/\s/.test(commandLine[index]) && !quoted) break;
      value += commandLine[index++];
    }
    args.push(value);
  }
  return args;
}

function safeInside(root, target) {
  const relative = path.relative(path.resolve(root), path.resolve(target));
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

async function hashFile(filePath) {
  const hash = crypto.createHash("sha256");
  for await (const chunk of createReadStream(filePath)) hash.update(chunk);
  return hash.digest("hex");
}

function createSystemCareService({ platform = process.platform, fsApi = fs, shell, userDataPath = os.tmpdir(), makeId = () => crypto.randomUUID(), exec = execFileAsync, spawnProcess = spawn, history = null } = {}) {
  const fileScans = new Map();
  const uninstallCommands = new Map();
  const ttl = 10 * 60 * 1000;
  const startupBackupFile = path.join(userDataPath, "system-care-startup-backup.json");
  const settingsFile = path.join(userDataPath, "system-care-preferences.json");
  const assertWindows = () => { if (platform !== "win32") throw new Error("This System Care feature is currently available in the Windows desktop app."); };
  const recordHistory = async (event) => { if (history) await history.record(event).catch(() => undefined); };

  async function getPreferences() {
    try {
      const data = JSON.parse(await fsApi.readFile(settingsFile, "utf8"));
      return { askBeforeCleaning: data?.askBeforeCleaning !== false, largeFileThreshold: LARGE_FILE_THRESHOLDS.has(Number(data?.largeFileThreshold)) ? Number(data.largeFileThreshold) : 250 * 1024 * 1024 };
    } catch (error) {
      if (error?.code === "ENOENT") return { askBeforeCleaning: true, largeFileThreshold: 250 * 1024 * 1024 };
      throw new Error("System Care preferences could not be read.");
    }
  }

  async function setPreferences(patch) {
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) throw new Error("Choose valid System Care preferences.");
    const current = await getPreferences();
    const next = { ...current };
    if (Object.hasOwn(patch, "askBeforeCleaning")) {
      if (typeof patch.askBeforeCleaning !== "boolean") throw new Error("The cleaning confirmation setting must be on or off.");
      next.askBeforeCleaning = patch.askBeforeCleaning;
    }
    if (Object.hasOwn(patch, "largeFileThreshold")) {
      const threshold = Number(patch.largeFileThreshold);
      if (!LARGE_FILE_THRESHOLDS.has(threshold)) throw new Error("Choose a supported large file threshold.");
      next.largeFileThreshold = threshold;
    }
    await fsApi.mkdir(path.dirname(settingsFile), { recursive: true });
    await fsApi.writeFile(settingsFile, JSON.stringify(next), { encoding: "utf8", mode: 0o600 });
    return next;
  }

  async function storageOverview() {
    assertWindows();
    const script = "$ErrorActionPreference='Stop'; $items = @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | Select-Object DeviceID,VolumeName,Size,FreeSpace); $json = ConvertTo-Json -InputObject $items -Compress; [Console]::Out.Write([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json)))";
    const { stdout } = await exec("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { windowsHide: true, maxBuffer: 1024 * 1024 });
    const encoded = stdout.trim();
    const raw = encoded ? JSON.parse(Buffer.from(encoded, "base64").toString("utf8")) : [];
    const volumes = (Array.isArray(raw) ? raw : [raw]).filter((item) => item?.DeviceID && Number.isFinite(Number(item.Size))).map((item) => ({
      id: String(item.DeviceID), name: String(item.VolumeName || "Local disk"), totalBytes: Number(item.Size), freeBytes: Number(item.FreeSpace),
    }));
    return { volumes };
  }

  async function folderUsage(folders) {
    assertWindows();
    if (!Array.isArray(folders) || !folders.length || folders.length > 8) throw new Error("Choose one or more folders to map.");
    let inaccessible = 0;
    let scannedFiles = 0;
    async function measure(directory, depth = 0) {
      if (depth > MAX_DEPTH || scannedFiles >= MAX_FILES) return 0;
      let children;
      try { children = await fsApi.readdir(directory, { withFileTypes: true }); } catch { inaccessible++; return 0; }
      let total = 0;
      for (const child of children) {
        if (scannedFiles >= MAX_FILES) break;
        if (child.isSymbolicLink()) continue;
        const childPath = path.join(directory, child.name);
        if (child.isDirectory()) total += await measure(childPath, depth + 1);
        else if (child.isFile()) { try { total += (await fsApi.lstat(childPath)).size; scannedFiles++; } catch { inaccessible++; } }
      }
      return total;
    }
    const results = [];
    for (const selectedPath of folders) {
      if (typeof selectedPath !== "string" || !path.isAbsolute(selectedPath) || selectedPath.startsWith("\\\\")) throw new Error("Choose a local folder or drive.");
      const root = path.resolve(selectedPath);
      if (/(?:^|\\)(?:windows|program files(?: \(x86\))?|programdata|\$recycle\.bin|system volume information)(?:\\|$)/i.test(root.slice(path.parse(root).root.length))) throw new Error("System folders are excluded from storage mapping.");
      const stat = await fsApi.lstat(root);
      if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error("Choose a standard local folder without a directory link.");
      const items = await fsApi.readdir(root, { withFileTypes: true });
      const children = [];
      for (const item of items) {
        if (item.isSymbolicLink()) continue;
        const childPath = path.join(root, item.name);
        try {
          const childStat = await fsApi.lstat(childPath);
          const bytes = item.isDirectory() ? await measure(childPath, 1) : item.isFile() ? childStat.size : 0;
          if (bytes) children.push({ name: item.name, bytes, isDirectory: item.isDirectory() });
        } catch { inaccessible++; }
      }
      children.sort((a, b) => b.bytes - a.bytes);
      results.push({ name: path.basename(root) || path.parse(root).root.replace(/[\\/]$/, ""), path: root, totalBytes: children.reduce((sum, child) => sum + child.bytes, 0), children: children.slice(0, 250), capped: scannedFiles >= MAX_FILES });
    }
    return { folders: results, inaccessible };
  }

  async function systemStatus() {
    assertWindows();
    const sample = () => os.cpus().map((cpu) => ({ total: Object.values(cpu.times).reduce((sum, value) => sum + value, 0), idle: cpu.times.idle }));
    const before = sample();
    await new Promise((resolve) => setTimeout(resolve, 250));
    const after = sample();
    let total = 0;
    let idle = 0;
    for (let index = 0; index < Math.min(before.length, after.length); index++) { total += after[index].total - before[index].total; idle += after[index].idle - before[index].idle; }
    return { cpuPercent: total > 0 ? Math.max(0, Math.min(100, (1 - idle / total) * 100)) : 0, memoryTotal: os.totalmem(), memoryFree: os.freemem(), sampledAt: Date.now() };
  }

  async function scanUserFolders(folders, mode) {
    assertWindows();
    if (!Array.isArray(folders) || folders.length < 1 || folders.length > 12 || !["large", "duplicates", "old-downloads"].includes(mode)) throw new Error("Choose one or more local folders to scan.");
    const roots = [];
    for (const selectedPath of folders) {
      if (typeof selectedPath !== "string" || !path.isAbsolute(selectedPath) || selectedPath.startsWith("\\\\")) throw new Error("Network and invalid folders cannot be scanned.");
      const root = path.resolve(selectedPath);
      const parsed = path.parse(root);
      if (root.toLowerCase() === parsed.root.toLowerCase()) throw new Error("Choose a folder inside a drive, not the drive root.");
      const forbidden = /(?:^|\\)(?:windows|program files(?: \(x86\))?|programdata|\$recycle\.bin|system volume information)(?:\\|$)/i;
      if (forbidden.test(root.slice(parsed.root.length))) throw new Error("System and application folders are not available for personal-file review.");
      const rootStats = await fsApi.lstat(root);
      if (!rootStats.isDirectory() || rootStats.isSymbolicLink()) throw new Error("Choose a standard local folder without a directory link.");
      roots.push(root);
    }

    const found = [];
    async function walk(root, directory, depth) {
      if (depth > MAX_DEPTH || found.length >= MAX_FILES) return;
      let children;
      try { children = await fsApi.readdir(directory, { withFileTypes: true }); } catch { return; }
      for (const child of children) {
        if (found.length >= MAX_FILES) break;
        if (child.isSymbolicLink()) continue;
        const filePath = path.join(directory, child.name);
        if (!safeInside(root, filePath)) continue;
        if (child.isDirectory()) { await walk(root, filePath, depth + 1); continue; }
        if (!child.isFile()) continue;
        try {
          const stat = await fsApi.lstat(filePath);
          if (stat.isFile() && !stat.isSymbolicLink()) found.push({ filePath, root, size: stat.size, mtimeMs: stat.mtimeMs });
        } catch { /* Files removed or locked during a scan are skipped. */ }
      }
    }
    for (const root of roots) await walk(root, root, 0);

    const preferences = await getPreferences();
    const groupedBySize = new Map();
    const oldDownloadsCutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
    for (const item of found) {
      if (mode === "old-downloads" && item.mtimeMs > oldDownloadsCutoff) continue;
      if (item.size < preferences.largeFileThreshold && mode === "large") continue;
      const group = groupedBySize.get(item.size) || [];
      group.push(item);
      groupedBySize.set(item.size, group);
    }
    const candidates = mode === "large" || mode === "old-downloads" ? [...groupedBySize.values()].flat() : [...groupedBySize.values()].filter((group) => group.length > 1).flat();
    const groups = new Map();
    if (mode === "duplicates") {
      for (const candidateGroup of groupedBySize.values()) {
        if (candidateGroup.length < 2) continue;
        for (const item of candidateGroup) {
          try {
            const digest = await hashFile(item.filePath);
            item.duplicateKey = `${item.size}:${digest}`;
            const same = groups.get(item.duplicateKey) || [];
            same.push(item);
            groups.set(item.duplicateKey, same);
          } catch { /* In-use or unreadable files do not produce a duplicate candidate. */ }
        }
      }
    }
    const duplicateItems = mode === "duplicates" ? [...groups.values()].filter((group) => group.length > 1).flat() : candidates;
    const entries = duplicateItems.map((item) => ({
      id: makeId(), name: path.basename(item.filePath), folder: path.basename(path.dirname(item.filePath)), size: item.size, modifiedAt: item.mtimeMs,
      duplicateKey: item.duplicateKey || "",
    }));
    const items = new Map(duplicateItems.map((item, index) => [entries[index].id, { ...item, expiresAt: Date.now() + ttl }]));
    const scanId = makeId();
    fileScans.set(scanId, { items, mode });
    return { scanId, mode, entries, capped: found.length >= MAX_FILES, scannedFiles: found.length };
  }

  async function moveReviewedFilesToTrash(scanId, ids) {
    assertWindows();
    if (!shell || typeof shell.trashItem !== "function") throw new Error("The Windows recycle-bin integration is not available.");
    const scan = fileScans.get(scanId);
    if (!scan || !Array.isArray(ids) || ids.length > MAX_FILES) throw new Error("This scan expired. Scan again before reviewing files.");
    const selected = [...new Set(ids)].map((id) => [id, scan.items.get(id)]).filter(([, item]) => item);
    const selectedDuplicateCounts = new Map();
    const allDuplicateCounts = new Map();
    for (const [, item] of selected) if (item.duplicateKey) selectedDuplicateCounts.set(item.duplicateKey, (selectedDuplicateCounts.get(item.duplicateKey) || 0) + 1);
    for (const item of scan.items.values()) if (item.duplicateKey) allDuplicateCounts.set(item.duplicateKey, (allDuplicateCounts.get(item.duplicateKey) || 0) + 1);
    const logs = [];
    let moved = 0;
    let bytes = 0;
    for (const [id, item] of selected) {
      if (item.duplicateKey && selectedDuplicateCounts.get(item.duplicateKey) >= allDuplicateCounts.get(item.duplicateKey)) {
        logs.push({ name: path.basename(item.filePath), status: "skipped", reason: "Keep at least one copy in each duplicate group." });
        continue;
      }
      try {
        if (!safeInside(item.root, item.filePath)) throw new Error("Outside the selected folder.");
        const realRoot = await fsApi.realpath(item.root);
        const realFile = await fsApi.realpath(item.filePath);
        const normalizedRoot = platform === "win32" ? path.resolve(item.root).toLowerCase() : path.resolve(item.root);
        const normalizedRealRoot = platform === "win32" ? path.resolve(realRoot).toLowerCase() : path.resolve(realRoot);
        if (normalizedRoot !== normalizedRealRoot || !safeInside(realRoot, realFile)) throw new Error("The selected folder changed after scanning.");
        const stat = await fsApi.lstat(item.filePath);
        if (!stat.isFile() || stat.isSymbolicLink() || stat.size !== item.size || stat.mtimeMs !== item.mtimeMs) throw new Error("Changed after scan.");
        await shell.trashItem(item.filePath);
        moved++;
        bytes += stat.size;
        logs.push({ name: path.basename(item.filePath), status: "moved", reason: "Sent to the Windows Recycle Bin." });
        scan.items.delete(id);
      } catch (error) { logs.push({ name: path.basename(item.filePath), status: "skipped", reason: error instanceof Error ? error.message : "Unavailable." }); }
    }
    await recordHistory({ action: scan.mode === "old-downloads" ? "Old files review" : scan.mode === "large" ? "Large files review" : "Duplicate files review", summary: `${moved} moved to Recycle Bin`, bytes, items: logs });
    return { moved, bytes, logs };
  }

  async function readStartupBackup() {
    try { return JSON.parse(await fsApi.readFile(startupBackupFile, "utf8")); } catch { return {}; }
  }

  async function writeStartupBackup(value) {
    await fsApi.mkdir(userDataPath, { recursive: true });
    await fsApi.writeFile(startupBackupFile, JSON.stringify(value, null, 2), { mode: 0o600 });
  }

  async function startupItems() {
    assertWindows();
    const backup = await readStartupBackup();
    const { stdout } = await exec("reg.exe", ["query", RUN_KEY], { windowsHide: true, maxBuffer: 1024 * 1024 }).catch((error) => {
      if (error?.code === 1) return { stdout: "" };
      throw error;
    });
    const active = new Map();
    for (const line of stdout.split(/\r?\n/)) {
      const match = line.match(/^\s{2,}(.+?)\s+(REG_SZ|REG_EXPAND_SZ)\s+(.*)$/i);
      if (match) active.set(match[1].trim(), { name: match[1].trim(), type: match[2].toUpperCase(), command: match[3], enabled: true });
    }
    for (const item of Object.values(backup)) if (!active.has(item.name)) active.set(item.name, { ...item, enabled: false });
    return [...active.values()].map((item) => ({ id: crypto.createHash("sha256").update(item.name).digest("hex"), name: item.name, enabled: item.enabled, source: "Current user startup" }));
  }

  async function setStartupItemEnabled(id, enabled) {
    assertWindows();
    if (typeof id !== "string" || typeof enabled !== "boolean") throw new Error("Invalid startup setting.");
    const backup = await readStartupBackup();
    const name = Object.keys(backup).find((key) => crypto.createHash("sha256").update(key).digest("hex") === id);
    if (enabled) {
      if (!name || !backup[name]) throw new Error("Startup backup was not found. Refresh the list.");
      const item = backup[name];
      await exec("reg.exe", ["add", RUN_KEY, "/v", item.name, "/t", item.type, "/d", item.command, "/f"], { windowsHide: true, maxBuffer: 1024 * 1024 });
      delete backup[name];
      await writeStartupBackup(backup);
      await recordHistory({ action: "Startup app restored", summary: item.name });
      return { enabled: true };
    }
    const items = await startupItems();
    const selected = items.find((item) => item.id === id && item.enabled);
    if (!selected) throw new Error("Startup item not found or already disabled.");
    const query = await exec("reg.exe", ["query", RUN_KEY, "/v", selected.name], { windowsHide: true, maxBuffer: 1024 * 1024 });
    const match = query.stdout.split(/\r?\n/).map((line) => line.match(/^\s{2,}(.+?)\s+(REG_SZ|REG_EXPAND_SZ)\s+(.*)$/i)).find((line) => line && line[1].trim() === selected.name);
    if (!match) throw new Error("Startup command could not be read safely.");
    backup[selected.name] = { name: selected.name, type: match[1].toUpperCase(), command: match[2] };
    await writeStartupBackup(backup);
    try { await exec("reg.exe", ["delete", RUN_KEY, "/v", selected.name, "/f"], { windowsHide: true, maxBuffer: 1024 * 1024 }); }
    catch (error) { delete backup[selected.name]; await writeStartupBackup(backup); throw error; }
    await recordHistory({ action: "Startup app disabled", summary: selected.name });
    return { enabled: false };
  }

  async function protectionStatus() {
    assertWindows();
    const script = "$ErrorActionPreference='Stop'; $d=Get-MpComputerStatus; $f=Get-NetFirewallProfile; @{ defender=@{ available=$true; realtime=[bool]$d.RealTimeProtectionEnabled; signaturesUpdated=$d.AntivirusSignatureLastUpdated }; firewall=@{ available=$true; profiles=@($f | ForEach-Object { @{ name=$_.Name; enabled=[bool]$_.Enabled } }) } } | ConvertTo-Json -Compress -Depth 5";
    try {
      const { stdout } = await exec("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { windowsHide: true, maxBuffer: 1024 * 1024 });
      return JSON.parse(stdout.trim());
    } catch { return { defender: { available: false }, firewall: { available: false }, reason: "Windows security status could not be read with the current account." }; }
  }

  async function flushDns() {
    assertWindows();
    const { stdout, stderr } = await exec("ipconfig.exe", ["/flushdns"], { windowsHide: true, maxBuffer: 1024 * 1024 });
    const message = (stdout || stderr || "DNS resolver cache flush completed.").trim();
    await recordHistory({ action: "DNS cache flush", summary: message });
    return { message };
  }

  async function emptyRecycleBin() {
    assertWindows();
    const script = "Clear-RecycleBin -Force -ErrorAction Stop; 'Recycle Bin emptied.'";
    const { stdout } = await exec("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { windowsHide: true, maxBuffer: 1024 * 1024 });
    const message = stdout.trim() || "Recycle Bin emptied.";
    await recordHistory({ action: "Recycle Bin emptied", summary: message });
    return { message };
  }

  async function openApplicationsSettings() {
    assertWindows();
    if (!shell || typeof shell.openExternal !== "function") throw new Error("Windows app settings could not be opened.");
    await shell.openExternal("ms-settings:appsfeatures");
    return { opened: true };
  }

  async function installedApplications() {
    assertWindows();
    const script = "$ErrorActionPreference='SilentlyContinue'; $roots=@('HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'); $apps=foreach($root in $roots){ Get-ItemProperty $root | Where-Object { $_.DisplayName -and ($_.UninstallString -or $_.SystemComponent) } | Select-Object DisplayName,DisplayVersion,Publisher,EstimatedSize,PSPath,UninstallString,DisplayIcon,SystemComponent,NoRemove,NoModify }; $apps | ConvertTo-Json -Compress -Depth 3";
    const { stdout } = await exec("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { windowsHide: true, maxBuffer: 4 * 1024 * 1024 });
    let rows;
    try { const raw = JSON.parse(stdout.trim() || "[]"); rows = Array.isArray(raw) ? raw : [raw]; } catch { rows = []; }
    const apps = [];
    uninstallCommands.clear();
    for (const row of rows) {
      if (!row || typeof row !== "object") continue;
      const registryPath = String(row.PSPath || "");
      const name = String(row.DisplayName || "").trim();
      if (!name || !registryPath) continue;
      const id = crypto.createHash("sha256").update(registryPath).digest("hex");
      uninstallCommands.set(id, { name, command: String(row.UninstallString || "") });
      let iconPath = String(row.DisplayIcon || "").trim();
      const quotedIcon = iconPath.match(/^\"([^\"]+)\"/);
      if (quotedIcon) iconPath = quotedIcon[1];
      else iconPath = iconPath.replace(/,\s*-?\d+\s*$/, "").trim();
      apps.push({ id, name, version: String(row.DisplayVersion || ""), publisher: String(row.Publisher || ""), sizeBytes: Number(row.EstimatedSize || 0) * 1024, iconPath, canUninstall: Boolean(row.UninstallString) && !Boolean(row.NoRemove) && !Boolean(row.SystemComponent) });
    }
    apps.sort((a, b) => a.name.localeCompare(b.name));
    return { apps };
  }

  async function uninstallApplication(id) {
    assertWindows();
    const app = typeof id === "string" ? uninstallCommands.get(id) : null;
    if (!app?.command) throw new Error("Refresh the installed apps list and select an app again.");
    const commandLine = app.command;
    const match = commandLine.match(/^\s*(?:"([^"]+\.exe)"|(.+?\.exe))(?:\s+(.*))?\s*$/i);
    if (!match) throw new Error("This app does not provide a supported Windows uninstaller command.");
    const executable = (match[1] || match[2]).trim();
    let args = parseWindowsArguments(match[3] || "");
    if (/^(?:msiexec(?:\.exe)?)$/i.test(path.basename(executable))) {
      const installIndex = args.findIndex((arg) => /^\/i$/i.test(arg) || /^\/i\{/i.test(arg));
      if (installIndex >= 0) args[installIndex] = args[installIndex].replace(/^\/i/i, "/x");
      else if (args[0]) args[0] = args[0].replace(/^\/i/i, "/x");
    }
    const child = spawnProcess(executable, args, { windowsHide: false, detached: false, stdio: "ignore" });
    await new Promise((resolve, reject) => { child.once("spawn", resolve); child.once("error", reject); });
    await recordHistory({ action: "Application uninstaller opened", summary: app.name });
    return { launched: true };
  }

  return { storageOverview, folderUsage, systemStatus, getPreferences, setPreferences, scanUserFolders, moveReviewedFilesToTrash, startupItems, setStartupItemEnabled, protectionStatus, flushDns, emptyRecycleBin, openApplicationsSettings, installedApplications, uninstallApplication };
}

module.exports = { createSystemCareService, parseWindowsArguments, safeInside };
