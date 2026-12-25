const { app, BrowserWindow, ipcMain, shell, session, dialog, safeStorage } = require("electron");
const { exiftool } = require("exiftool-vendored");
const { autoUpdater } = require("electron-updater");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { createCleanupService } = require("./cleanup-service.cjs");
const { createSystemCareService } = require("./system-care-service.cjs");
const { createSystemCareAssistant } = require("./system-care-assistant.cjs");
const { createHistoryStore } = require("./system-care-history.cjs");

// Prefer Chromium GPU acceleration and WebGL while keeping Electron's normal
// software rendering fallback when GPU acceleration is unavailable.
app.commandLine.appendSwitch("enable-gpu-rasterization");
app.commandLine.appendSwitch("ignore-gpu-blocklist");

const REMOTE_APP_URL = "https://mcumetadata.vercel.app";
let APP_URL = process.env.MCUSTOCK_APP_URL || (app.isPackaged
  ? new URL("/dashboard", REMOTE_APP_URL).toString()
  : "http://localhost:3000/dashboard");
const DOWNLOAD_PAGE_URL = new URL(
  "/download",
  process.env.MCUSTOCK_APP_URL || (app.isPackaged ? REMOTE_APP_URL : "http://localhost:3000")
).toString();
const WRITABLE_EXTENSIONS = new Set([
  ".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp", ".gif", ".pdf", ".ai", ".eps", ".epsf", ".mp4", ".m4v", ".mov",
]);
const LINKABLE_EXTENSIONS = new Set([...WRITABLE_EXTENSIONS, ".svg", ".webm", ".bmp", ".avif", ".heic"]);
const MAX_LINKED_FILES = 5000;
const ALLOWED_ORIGINS = new Set([new URL(APP_URL).origin, "http://localhost:3000", "http://127.0.0.1:3000"]);
let mainWindow = null;
let externalLoginState = "";
let updateDownloadInProgress = false;
let updateCheckTimer = null;
let deferredUpdateVersion = "";
let linkedFiles = null;
let fileQueue = Promise.resolve();
const systemCareHistory = createHistoryStore(path.join(app.getPath("userData"), "system-care-history.json"));
const cleanupService = createCleanupService({
  platform: process.platform,
  env: process.env,
  tempPath: require("node:os").tmpdir(),
  cachePath: app.getPath("cache"),
  userDataPath: app.getPath("userData"),
  logsPath: app.getPath("logs"),
  history: systemCareHistory,
});
const systemCareService = createSystemCareService({ platform: process.platform, userDataPath: app.getPath("userData"), shell, history: systemCareHistory });
const systemCareAssistant = createSystemCareAssistant({ safeStorage, userDataPath: app.getPath("userData") });
const updateState = {
  status: "idle",
  currentVersion: app.getVersion(),
  version: "",
  percent: 0,
  prompt: false,
  error: "",
};

function publishUpdateState(patch = {}) {
  Object.assign(updateState, patch);
  const snapshot = { ...updateState };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("mcustock:update-state", snapshot);
  }
  return snapshot;
}

function getUpdateState() {
  return { ...updateState };
}

function safeUpdateError(error, phase) {
  const status = Number(error?.statusCode || error?.status || error?.response?.status || 0);
  if (status === 404) return "The update feed or release file is unavailable. Try again later or download the latest installer.";
  if (status === 401 || status === 403) return "The update service denied access. Please download the latest installer from MCUSTOCK.";
  return phase === "download"
    ? "The update could not be downloaded. Check your connection and try again."
    : "MCUSTOCK could not check for updates. Check your connection and try again.";
}

function logUpdateFailure(phase, error) {
  const status = Number(error?.statusCode || error?.status || error?.response?.status || 0);
  console.warn(`[MCUSTOCK updater] ${phase} failed${status ? ` (HTTP ${status})` : ""}.`);
}

function getAppWebOrigin() {
  return new URL(APP_URL).origin;
}


function escapeXml(value) {
  return String(value ?? "").replace(/[<>&'\"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '\"': "&quot;" })[char]);
}

function svgMetadata(metadata) {
  const keywords = [...new Set((metadata.keywords || []).map((word) => String(word).trim()).filter(Boolean))];
  return `<metadata id="mcustock-xmp-metadata"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(metadata.title)}</rdf:li></rdf:Alt></dc:title><dc:description><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(metadata.description)}</rdf:li></rdf:Alt></dc:description><dc:subject><rdf:Bag>${keywords.map((word) => `<rdf:li>${escapeXml(word)}</rdf:li>`).join("")}</rdf:Bag></dc:subject>${metadata.category ? `<photoshop:Category>${escapeXml(metadata.category)}</photoshop:Category>` : ""}</rdf:Description></rdf:RDF></metadata>`;
}

async function embedSvg(filePath, metadata) {
  const original = await fs.readFile(filePath, "utf8");
  if (!/<svg(?:\s|>)/i.test(original)) throw new Error("The selected SVG is not valid XML/SVG.");
  const cleaned = original.replace(/<metadata\b[^>]*id=["']mcustock-xmp-metadata["'][^>]*>[\s\S]*?<\/metadata\s*>/gi, "");
  const closingSvg = cleaned.lastIndexOf("</svg>");
  if (closingSvg < 0) throw new Error("This SVG has no closing svg element.");
  const updated = `${cleaned.slice(0, closingSvg)}${svgMetadata(metadata)}${cleaned.slice(closingSvg)}`;
  const stat = await fs.stat(filePath);
  const backupPath = await createBackup(filePath);
  try {
    await fs.writeFile(filePath, updated, "utf8");
    await fs.utimes(filePath, stat.atime, stat.mtime);
  } catch (error) {
    await fs.copyFile(backupPath, filePath).catch(() => undefined);
    throw new Error(`Could not write SVG metadata; the original was restored from backup. ${error instanceof Error ? error.message : ""}`);
  }
  return backupPath;
}

async function createBackup(filePath) {
  const backupDirectory = path.join(app.getPath("userData"), "metadata-backups");
  await fs.mkdir(backupDirectory, { recursive: true });
  const backupPath = path.join(backupDirectory, `${new Date().toISOString().replace(/[:.]/g, "-")}-${crypto.randomUUID()}-${path.basename(filePath)}`);
  await fs.copyFile(filePath, backupPath);
  return backupPath;
}

function safeMetadataBasename(title, extension) {
  const cleaned = String(title || "").normalize("NFKC")
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, " ")
    .replace(/[. ]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i, "_$1")
    .slice(0, 160);
  return `${cleaned || "MCUSTOCK Asset"}${extension}`;
}

async function renameWithMetadataTitle(filePath, title) {
  const directory = path.dirname(filePath);
  const extension = path.extname(filePath);
  const desiredName = safeMetadataBasename(title, extension);
  if (desiredName.toLowerCase() === path.basename(filePath).toLowerCase()) return filePath;

  const stem = path.basename(desiredName, extension);
  let candidate = path.join(directory, desiredName);
  let suffix = 2;
  while (true) {
    try {
      await fs.access(candidate);
      if (candidate.toLowerCase() === filePath.toLowerCase()) return filePath;
      candidate = path.join(directory, `${stem} (${suffix++})${extension}`);
    } catch {
      break;
    }
  }
  await fs.rename(filePath, candidate);
  return candidate;
}

function senderOrigin(event) {
  try {
    return new URL(event.senderFrame.url).origin;
  } catch {
    return "";
  }
}

function isGoogleSignInUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const hostname = url.hostname.toLowerCase();
    return hostname === "google.com"
      || hostname.endsWith(".google.com")
      || hostname === "googleusercontent.com"
      || hostname.endsWith(".googleusercontent.com")
      || hostname === "gstatic.com"
      || hostname.endsWith(".gstatic.com")
      || hostname === "googleapis.com"
      || hostname.endsWith(".googleapis.com")
      || hostname === "youtube.com"
      || hostname.endsWith(".youtube.com")
      || /^([^.]+\.)*google\.[a-z.]+$/.test(hostname);
  } catch {
    return false;
  }
}

function isAppUrl(value) {
  try {
    return new URL(value).origin === new URL(APP_URL).origin;
  } catch {
    return false;
  }
}

ipcMain.handle("mcustock:open-external-login", async (event, loginUrl) => {
  if (!ALLOWED_ORIGINS.has(senderOrigin(event))) throw new Error("External login is only available to the MCUSTOCK app.");
  try {
    const url = new URL(loginUrl);
    if (url.origin !== getAppWebOrigin()) throw new Error("Invalid login URL.");
  } catch (error) {
    throw error instanceof Error ? error : new Error("Invalid login URL.");
  }

  externalLoginState = crypto.randomBytes(32).toString("base64url");
  const url = new URL(loginUrl);
  url.searchParams.set("desktop", "1");
  url.searchParams.set("desktop_state", externalLoginState);
  await shell.openExternal(url.toString());
  return { opened: true };
});

ipcMain.handle("mcustock:open-download-page", async (event) => {
  if (!ALLOWED_ORIGINS.has(senderOrigin(event))) throw new Error("Download page is only available to the MCUSTOCK app.");
  await shell.openExternal(DOWNLOAD_PAGE_URL);
  return { opened: true };
});

function googlePopupOptions() {
  return {
    width: 500,
    height: 650,
    minWidth: 420,
    minHeight: 520,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "auth-popup-preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      partition: "persist:mcustock-google",
    },
  };
}

// File operations run one at a time, so two files with the same title can never claim the same name.
function queueFileTask(task) {
  const result = fileQueue.then(task);
  fileQueue = result.catch(() => undefined);
  return result;
}

// The web page only ever holds an opaque reference to a file the user added; paths stay in this process.
function linkedFilesPath() {
  return path.join(app.getPath("userData"), "linked-files.json");
}

async function loadLinkedFiles() {
  if (linkedFiles) return linkedFiles;
  try {
    linkedFiles = new Map(Object.entries(JSON.parse(await fs.readFile(linkedFilesPath(), "utf8"))));
  } catch {
    linkedFiles = new Map();
  }
  return linkedFiles;
}

async function saveLinkedFiles() {
  while (linkedFiles.size > MAX_LINKED_FILES) linkedFiles.delete(linkedFiles.keys().next().value);
  await fs.mkdir(app.getPath("userData"), { recursive: true });
  await fs.writeFile(linkedFilesPath(), JSON.stringify(Object.fromEntries(linkedFiles)), "utf8");
}

async function fileEntry(filePath) {
  const stat = await fs.stat(filePath);
  return { path: filePath, size: stat.size, mtimeMs: Math.round(stat.mtimeMs) };
}

async function linkFile(requestedPath) {
  if (typeof requestedPath !== "string" || !path.isAbsolute(requestedPath)) throw new Error("Choose a local file first.");
  const filePath = path.resolve(requestedPath);
  if (!LINKABLE_EXTENSIONS.has(path.extname(filePath).toLowerCase())) throw new Error("This file type cannot be linked.");
  const entry = await fileEntry(filePath);
  const files = await loadLinkedFiles();
  for (const [ref, known] of files) {
    if (known.path !== filePath) continue;
    if (known.size === entry.size && known.mtimeMs === entry.mtimeMs) return ref;
    files.delete(ref);
  }
  const ref = crypto.randomUUID();
  files.set(ref, entry);
  await saveLinkedFiles();
  return ref;
}

async function resolveLinkedFile(ref) {
  const known = (await loadLinkedFiles()).get(ref);
  if (!known) throw new Error("This file is no longer linked. Remove it and add it again.");
  let current;
  try {
    current = await fileEntry(known.path);
  } catch {
    throw new Error("The file was moved or deleted. Remove it and add it again.");
  }
  if (current.size !== known.size || current.mtimeMs !== known.mtimeMs) {
    throw new Error("The file changed outside MCUSTOCK. Remove it and add it again.");
  }
  return known.path;
}

async function embedWithExifTool(filePath, extension, metadata) {
  const backupPath = await createBackup(filePath);
  try {
    const keywords = [...new Set(metadata.keywords.map((word) => String(word).trim()).filter(Boolean))];
    const tags = {
      "XMP-dc:Title": metadata.title,
      "XMP-dc:Description": metadata.description,
      "XMP-dc:Subject": keywords,
      "XMP-photoshop:Category": metadata.category || "",
    };
    const writeArgs = ["-overwrite_original_in_place", "-P"];
    if ([".jpg", ".jpeg", ".tif", ".tiff"].includes(extension)) {
      Object.assign(tags, {
        "IPTC:CodedCharacterSet": "UTF8",
        "IPTC:ObjectName": metadata.title,
        "IPTC:Caption-Abstract": metadata.description,
        "IPTC:Keywords": keywords,
        "IPTC:Category": metadata.category || "",
      });
      writeArgs.push("-charset", "iptc=utf8");
    }
    const result = await exiftool.write(filePath, tags, { writeArgs });
    if (result.errors?.length) throw new Error(result.errors.join("; "));
    return backupPath;
  } catch (error) {
    await fs.copyFile(backupPath, filePath).catch(() => undefined);
    throw new Error(`Could not embed metadata; the original was restored from backup. ${error instanceof Error ? error.message : ""}`);
  }
}

async function writeLinkedFile(ref, metadata, options) {
  const embed = options?.embed !== false;
  const rename = options?.rename !== false;
  const filePath = await resolveLinkedFile(ref);
  const extension = path.extname(filePath).toLowerCase();
  if (embed && extension !== ".svg" && !WRITABLE_EXTENSIONS.has(extension)) {
    throw new Error(`Embedding is not enabled for ${extension || "this file type"}. The original file was not changed.`);
  }

  let backupPath = null;
  if (embed) backupPath = extension === ".svg" ? await embedSvg(filePath, metadata) : await embedWithExifTool(filePath, extension, metadata);

  let finalPath = filePath;
  if (rename) {
    try {
      finalPath = await renameWithMetadataTitle(filePath, metadata.title);
    } catch (error) {
      if (backupPath) await fs.copyFile(backupPath, filePath).catch(() => undefined);
      (await loadLinkedFiles()).set(ref, await fileEntry(filePath));
      await saveLinkedFiles();
      throw new Error(`The file could not be renamed, so it was left unchanged. ${error instanceof Error ? error.message : ""}`);
    }
  }

  (await loadLinkedFiles()).set(ref, await fileEntry(finalPath));
  await saveLinkedFiles();
  return { embedded: embed, renamed: finalPath !== filePath, fileName: path.basename(finalPath), backupCreated: Boolean(backupPath) };
}

function assertFileAccess(event) {
  if (!ALLOWED_ORIGINS.has(senderOrigin(event))) throw new Error("Local files are only available to the MCUSTOCK app.");
  if (event.senderFrame !== event.sender.mainFrame) throw new Error("Local files are only available to the main app window.");
}

ipcMain.handle("mcustock:link-file", (event, requestedPath) => {
  assertFileAccess(event);
  return queueFileTask(() => linkFile(requestedPath));
});

ipcMain.handle("mcustock:read-file", (event, ref) => {
  assertFileAccess(event);
  return queueFileTask(async () => fs.readFile(await resolveLinkedFile(ref)));
});

ipcMain.handle("mcustock:write-metadata", (event, ref, metadata, options) => {
  assertFileAccess(event);
  if (!metadata || typeof metadata.title !== "string" || typeof metadata.description !== "string" || !Array.isArray(metadata.keywords)) {
    throw new Error("The generated metadata is incomplete.");
  }
  return queueFileTask(() => writeLinkedFile(ref, metadata, options));
});

function isMainWindowEvent(event) {
  const win = BrowserWindow.fromWebContents(event.sender);
  return process.platform === "win32"
    && event.senderFrame === event.sender.mainFrame
    && win
    && win === mainWindow;
}

ipcMain.handle("mcustock:cleanup:scan", (event) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return cleanupService.scan();
});

ipcMain.handle("mcustock:cleanup:clean", (event, scanId, ids) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return cleanupService.clean(scanId, ids);
});

ipcMain.handle("mcustock:system-care:assistant-status", (event) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareAssistant.status();
});

ipcMain.handle("mcustock:system-care:assistant-key-save", (event, provider, key) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareAssistant.saveKey(provider, key);
});

ipcMain.handle("mcustock:system-care:assistant-key-remove", (event, provider) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareAssistant.removeKey(provider);
});

ipcMain.handle("mcustock:system-care:assistant-ask", (event, provider, question, context) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareAssistant.ask(provider, question, context);
});

ipcMain.handle("mcustock:system-care:storage", (event) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareService.storageOverview();
});

ipcMain.handle("mcustock:system-care:folder-usage", async (event, scope) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  if (scope === "home") return systemCareService.folderUsage([app.getPath("home")]);
  if (typeof scope === "string") {
    const drives = await systemCareService.storageOverview();
    const volume = drives.volumes.find((item) => item.id.toLowerCase() === scope.toLowerCase());
    if (volume) return systemCareService.folderUsage([`${volume.id}\\`]);
  }
  const choice = await dialog.showOpenDialog(mainWindow, { title: "Choose folders to map", defaultPath: app.getPath("home"), properties: ["openDirectory", "multiSelections"] });
  if (choice.canceled || !choice.filePaths.length) return { canceled: true, folders: [], inaccessible: 0 };
  return systemCareService.folderUsage(choice.filePaths);
});

ipcMain.handle("mcustock:system-care:system-status", (event) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareService.systemStatus();
});

ipcMain.handle("mcustock:system-care:history", (event) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareHistory.list();
});

ipcMain.handle("mcustock:system-care:preferences", (event) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareService.getPreferences();
});

ipcMain.handle("mcustock:system-care:preferences-save", (event, patch) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareService.setPreferences(patch);
});

ipcMain.handle("mcustock:system-care:scan-files", async (event, mode) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  const choice = await dialog.showOpenDialog(mainWindow, { title: mode === "duplicates" ? "Choose folders to check for duplicate files" : "Choose folders to find large files", defaultPath: app.getPath("downloads"), properties: ["openDirectory", "multiSelections"] });
  if (choice.canceled || !choice.filePaths.length) return { canceled: true, entries: [] };
  return systemCareService.scanUserFolders(choice.filePaths, mode);
});

ipcMain.handle("mcustock:system-care:trash-files", (event, scanId, ids) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareService.moveReviewedFilesToTrash(scanId, ids);
});

ipcMain.handle("mcustock:system-care:startup-list", (event) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareService.startupItems();
});

ipcMain.handle("mcustock:system-care:startup-toggle", (event, id, enabled) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareService.setStartupItemEnabled(id, enabled);
});

ipcMain.handle("mcustock:system-care:protection", (event) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareService.protectionStatus();
});

ipcMain.handle("mcustock:system-care:flush-dns", (event) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareService.flushDns();
});

ipcMain.handle("mcustock:system-care:empty-recycle-bin", (event) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareService.emptyRecycleBin();
});

ipcMain.handle("mcustock:system-care:open-applications", (event) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareService.openApplicationsSettings();
});

ipcMain.handle("mcustock:system-care:applications", (event) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareService.installedApplications().then(async (result) => ({
    apps: await Promise.all(result.apps.map(async (item) => {
      let icon = "";
      if (item.iconPath) {
        try { icon = (await app.getFileIcon(item.iconPath, { size: "small" })).toDataURL(); } catch { /* Apps without a usable registered icon keep the fallback. */ }
      }
      const { iconPath: _iconPath, ...safeItem } = item;
      return { ...safeItem, icon };
    })),
  }));
});

ipcMain.handle("mcustock:system-care:uninstall-application", (event, id) => {
  if (!isMainWindowEvent(event)) throw new Error("System Care is only available to the main MCUSTOCK window.");
  return systemCareService.uninstallApplication(id);
});

ipcMain.handle("mcustock:get-window-state", (event) => {
  if (!isMainWindowEvent(event)) throw new Error("Window controls are only available to the main MCUSTOCK window.");
  return { maximized: mainWindow.isMaximized() };
});

ipcMain.handle("mcustock:window-control", (event, action) => {
  if (!isMainWindowEvent(event)) throw new Error("Window controls are only available to the main MCUSTOCK window.");
  if (action === "minimize") mainWindow.minimize();
  else if (action === "toggle-maximize") {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  } else if (action === "close") mainWindow.close();
  else throw new Error("Unknown window action.");
  return { maximized: mainWindow.isMaximized() };
});

ipcMain.handle("mcustock:update:get-state", (event) => {
  if (!isMainWindowEvent(event)) throw new Error("Updates are only available to the main MCUSTOCK window.");
  return getUpdateState();
});

ipcMain.handle("mcustock:update:check", async (event) => {
  if (!isMainWindowEvent(event)) throw new Error("Updates are only available to the main MCUSTOCK window.");
  if (!app.isPackaged) return publishUpdateState({ status: "unsupported", prompt: false, error: "In-app updates are available in the installed app." });
  if (["checking", "downloaded", "installing"].includes(updateState.status) || updateDownloadInProgress) return getUpdateState();
  publishUpdateState({ status: "checking", prompt: false, error: "", percent: 0 });
  try {
    await autoUpdater.checkForUpdates();
  } catch (error) {
    logUpdateFailure("check", error);
    publishUpdateState({ status: "error", prompt: false, error: safeUpdateError(error, "check") });
  }
  return getUpdateState();
});

ipcMain.handle("mcustock:update:download", async (event) => {
  if (!isMainWindowEvent(event)) throw new Error("Updates are only available to the main MCUSTOCK window.");
  if (!app.isPackaged) return publishUpdateState({ status: "unsupported", prompt: false, error: "In-app updates are available in the installed app." });
  if (updateDownloadInProgress || updateState.status === "downloaded") return getUpdateState();
  deferredUpdateVersion = "";
  const deferredVersionPath = path.join(app.getPath("userData"), "deferred-update-version.txt");
  await fs.rm(deferredVersionPath, { force: true }).catch(() => undefined);
  updateDownloadInProgress = true;
  publishUpdateState({ status: "downloading", prompt: true, percent: 0, error: "" });
  try {
    await autoUpdater.downloadUpdate();
  } catch (error) {
    updateDownloadInProgress = false;
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setProgressBar(-1);
    logUpdateFailure("download", error);
    publishUpdateState({ status: "error", prompt: false, error: safeUpdateError(error, "download") });
  }
  return getUpdateState();
});

ipcMain.handle("mcustock:update:defer", async (event) => {
  if (!isMainWindowEvent(event)) throw new Error("Updates are only available to the main MCUSTOCK window.");
  if (updateState.version && updateState.status === "available") {
    deferredUpdateVersion = updateState.version;
    const deferredVersionPath = path.join(app.getPath("userData"), "deferred-update-version.txt");
    await fs.writeFile(deferredVersionPath, deferredUpdateVersion, "utf8").catch((error) => console.warn("Could not save deferred update choice:", error));
  }
  return publishUpdateState({ prompt: false });
});

ipcMain.handle("mcustock:update:install", async (event) => {
  if (!isMainWindowEvent(event)) throw new Error("Updates are only available to the main MCUSTOCK window.");
  if (updateState.status !== "downloaded") return getUpdateState();
  publishUpdateState({ status: "installing", prompt: false });
  if (updateCheckTimer) clearInterval(updateCheckTimer);
  // The installer refuses to continue ("MCUSTOCK AI cannot be closed") while any
  // MCUSTOCK process is still alive. Stop the exiftool helper first, then make sure
  // this process really exits even if something delays a normal quit.
  await Promise.race([
    exiftool.end().catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 3000)),
  ]);
  setImmediate(() => autoUpdater.quitAndInstall(false, true));
  const forceExit = setTimeout(() => app.exit(0), 6000);
  forceExit.unref?.();
  return getUpdateState();
});

function createWindow() {
  const window = new BrowserWindow({
    ...(process.platform === "win32" ? { frame: false, thickFrame: true } : {}),
    title: "MCUSTOCK AI",
    width: 1440,
    height: 940,
    minWidth: 980,
    minHeight: 680,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow = window;
  const emitWindowState = () => {
    if (!window.isDestroyed()) window.webContents.send("mcustock:window-maximized", window.isMaximized());
  };
  window.on("maximize", emitWindowState);
  window.on("unmaximize", emitWindowState);

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isGoogleSignInUrl(url)) {
      return { action: "allow", overrideBrowserWindowOptions: googlePopupOptions() };
    }
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("did-create-window", (popup) => {
    popup.setMenu(null);
    const guardPopupNavigation = (event, targetUrl) => {
      let targetOrigin = "";
      try {
        targetOrigin = new URL(targetUrl).origin;
      } catch {
        targetOrigin = "";
      }
      if (!isGoogleSignInUrl(targetUrl) && targetOrigin !== new URL(APP_URL).origin && targetUrl !== "about:blank") {
        event.preventDefault();
      }
    };
    popup.webContents.on("will-navigate", guardPopupNavigation);
    popup.webContents.on("will-redirect", guardPopupNavigation);
    popup.webContents.setWindowOpenHandler(({ url }) => {
      if (isGoogleSignInUrl(url) || isAppUrl(url)) {
        return { action: "allow", overrideBrowserWindowOptions: googlePopupOptions() };
      }
      return { action: "deny" };
    });
    popup.once("closed", () => window.focus());
  });
  window.webContents.on("will-navigate", (event, targetUrl) => {
    try {
      if (!ALLOWED_ORIGINS.has(new URL(targetUrl).origin)) event.preventDefault();
    } catch {
      event.preventDefault();
    }
  });
  void window.loadURL(APP_URL);
}

function handleDesktopAuthUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "mcustock:" || url.hostname !== "auth") return;
    if (url.pathname !== "/callback") return;

    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    if (!code || !state || !externalLoginState || state !== externalLoginState) return;

    const callbackUrl = new URL("/auth/callback", getAppWebOrigin());
    callbackUrl.searchParams.set("desktop", "1");
    callbackUrl.searchParams.set("desktop_code", code);
    callbackUrl.searchParams.set("desktop_state", state);
    if (!mainWindow || mainWindow.isDestroyed()) createWindow();
    mainWindow.show();
    mainWindow.focus();
    void mainWindow.loadURL(callbackUrl.toString());
  } catch (error) {
    console.warn("Could not handle desktop authentication callback:", error);
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    if (process.platform === "win32") {
      const protocolUrl = argv.find((value) => value.startsWith("mcustock://"));
      if (protocolUrl) handleDesktopAuthUrl(protocolUrl);
    }
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

app.setAsDefaultProtocolClient("mcustock");

app.on("open-url", (event, value) => {
  event.preventDefault();
  handleDesktopAuthUrl(value);
});

app.whenReady().then(async () => {
  if (!gotSingleInstanceLock) return;

  const allowedAppPermissions = new Set(["local-fonts", "fullscreen", "clipboard-sanitized-write", "media"]);
  const canGrantAppPermission = (permission, origin, details) => {
    if (!allowedAppPermissions.has(permission) || origin !== getAppWebOrigin()) return false;
    // Allow microphone (audio-only) for Shader Studio's Audio-Reactive mode, not camera.
    if (permission === "media") {
      if (details?.mediaType) return details.mediaType === "audio";
      if (Array.isArray(details?.mediaTypes)) {
        return details.mediaTypes.length > 0 && details.mediaTypes.every((type) => type === "audio");
      }
      return true;
    }
    return true;
  };

  // Keep browser permissions scoped to the app origin and features the UI uses.
  session.defaultSession.setPermissionCheckHandler((_webContents, permission, requestingOrigin, details) =>
    canGrantAppPermission(permission, requestingOrigin, details)
  );
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    try {
      const requestingUrl = details?.requestingUrl || webContents.getURL();
      callback(canGrantAppPermission(permission, new URL(requestingUrl).origin, details));
    } catch {
      callback(false);
    }
  });

  createWindow();
  if (process.platform === "win32") {
    const protocolUrl = process.argv.find((value) => value.startsWith("mcustock://"));
    if (protocolUrl) setTimeout(() => handleDesktopAuthUrl(protocolUrl), 500);
  }
  if (app.isPackaged) {
    const deferredVersionPath = path.join(app.getPath("userData"), "deferred-update-version.txt");
    deferredUpdateVersion = (await fs.readFile(deferredVersionPath, "utf8").catch(() => "")).trim();
    autoUpdater.autoDownload = false;
    autoUpdater.setFeedURL({
      provider: "github",
      owner: "Munnahosain",
      repo: "mcu",
      vPrefixedTagName: true,
      releaseType: "release",
    });
    // Download only after the user accepts. If they choose "Later" after the
    // download completes, install the staged update the next time they quit.
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on("update-available", (info) => {
      publishUpdateState({
        status: "available",
        version: info.version,
        percent: 0,
        error: "",
        prompt: deferredUpdateVersion !== info.version,
      });
    });
    autoUpdater.on("update-not-available", (info) => {
      publishUpdateState({ status: "not-available", currentVersion: app.getVersion(), version: info?.version || "", percent: 0, prompt: false, error: "" });
    });
    autoUpdater.on("download-progress", (progress) => {
      publishUpdateState({ status: "downloading", percent: Math.max(0, Math.min(100, Math.round(progress.percent))), prompt: true });
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setProgressBar(Math.min(1, Math.max(0, progress.percent / 100)));
      }
    });
    autoUpdater.on("update-downloaded", (info) => {
      updateDownloadInProgress = false;
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setProgressBar(-1);
      publishUpdateState({ status: "downloaded", version: info.version, percent: 100, prompt: true, error: "" });
    });
    autoUpdater.on("error", (error) => {
      const wasDownloading = updateDownloadInProgress;
      if (updateDownloadInProgress) {
        updateDownloadInProgress = false;
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setProgressBar(-1);
      }
      logUpdateFailure("check or download", error);
      publishUpdateState({ status: "error", prompt: false, error: safeUpdateError(error, wasDownloading ? "download" : "check") });
    });
    void autoUpdater.checkForUpdates().catch((error) => {
      logUpdateFailure("startup check", error);
    });
    // A release may be published while the desktop app is already open. Check
    // again periodically so users do not have to restart to see the update.
    updateCheckTimer = setInterval(() => {
      if (updateState.prompt || updateDownloadInProgress || updateState.status === "downloaded") return;
      void autoUpdater.checkForUpdates().catch((error) => {
        logUpdateFailure("scheduled check", error);
      });
    }, 15 * 60 * 1000);
    updateCheckTimer.unref?.();
  }
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  if (updateCheckTimer) clearInterval(updateCheckTimer);
  void exiftool.end();
});
