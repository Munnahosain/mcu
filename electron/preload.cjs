const { contextBridge, ipcRenderer, webUtils } = require("electron");

// A path is only read from a File the user actually picked or dropped.
async function linkFile(file) {
  const filePath = webUtils.getPathForFile(file);
  if (!filePath) throw new Error("This file is not linked to a local Windows file. Please add it again from its folder.");
  return ipcRenderer.invoke("mcustock:link-file", filePath);
}

contextBridge.exposeInMainWorld("mcustockDesktop", {
  isDesktop: true,
  openDownloadPage: () => ipcRenderer.invoke("mcustock:open-download-page"),
  getUpdateState: () => ipcRenderer.invoke("mcustock:update:get-state"),
  checkForUpdates: () => ipcRenderer.invoke("mcustock:update:check"),
  downloadUpdate: () => ipcRenderer.invoke("mcustock:update:download"),
  installUpdate: () => ipcRenderer.invoke("mcustock:update:install"),
  deferUpdate: () => ipcRenderer.invoke("mcustock:update:defer"),
  onUpdateState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on("mcustock:update-state", listener);
    return () => ipcRenderer.removeListener("mcustock:update-state", listener);
  },
  customTitleBar: process.platform === "win32",
  windowControl: (action) => ipcRenderer.invoke("mcustock:window-control", action),
  getWindowState: () => ipcRenderer.invoke("mcustock:get-window-state"),
  onWindowMaximizedChange: (callback) => {
    const listener = (_event, maximized) => callback(Boolean(maximized));
    ipcRenderer.on("mcustock:window-maximized", listener);
    return () => ipcRenderer.removeListener("mcustock:window-maximized", listener);
  },
  openExternalLogin: (loginUrl) => ipcRenderer.invoke("mcustock:open-external-login", loginUrl),
  linkFile,
  readLinkedFile: (ref) => ipcRenderer.invoke("mcustock:read-file", ref),
  writeLinkedMetadata: (ref, metadata, options) => ipcRenderer.invoke("mcustock:write-metadata", ref, metadata, options),
  // Used by web builds that predate linked files.
  writeMetadata: async (file, metadata) => ipcRenderer.invoke("mcustock:write-metadata", await linkFile(file), metadata),
  cleaner: {
    cancel: () => ipcRenderer.invoke("mcustock:cleaner:cancel"),
    files: (id) => ipcRenderer.invoke("mcustock:cleaner:files", id),
    keepFile: (id) => ipcRenderer.invoke("mcustock:cleaner:keep-file", id),
    excludeFolder: () => ipcRenderer.invoke("mcustock:cleaner:exclude-folder"),
    removeExclusion: (target) => ipcRenderer.invoke("mcustock:cleaner:exclude-remove", target),
    snapshot: () => ipcRenderer.invoke("mcustock:cleaner:snapshot"),
    startScan: () => ipcRenderer.invoke("mcustock:cleaner:start-scan"),
    settings: (...args) => ipcRenderer.invoke("mcustock:cleaner:settings", ...args),
    saveSettings: (...args) => ipcRenderer.invoke("mcustock:cleaner:settings-save", ...args),
    history: (...args) => ipcRenderer.invoke("mcustock:cleaner:history", ...args),
    clearHistory: (...args) => ipcRenderer.invoke("mcustock:cleaner:history-clear", ...args),
    assistantStatus: (...args) => ipcRenderer.invoke("mcustock:cleaner:assistant-status", ...args),
    saveKey: (...args) => ipcRenderer.invoke("mcustock:cleaner:assistant-key-save", ...args),
    removeKey: (...args) => ipcRenderer.invoke("mcustock:cleaner:assistant-key-remove", ...args),
    ask: (...args) => ipcRenderer.invoke("mcustock:cleaner:assistant-ask", ...args),
    disk: (...args) => ipcRenderer.invoke("mcustock:cleaner:disk", ...args),
    progress: (...args) => ipcRenderer.invoke("mcustock:cleaner:progress", ...args),
    scanCleanup: (...args) => ipcRenderer.invoke("mcustock:cleaner:scan-cleanup", ...args),
    scanLarge: (...args) => ipcRenderer.invoke("mcustock:cleaner:scan-large", ...args),
    scanDuplicates: (...args) => ipcRenderer.invoke("mcustock:cleaner:scan-duplicates", ...args),
    scanSpace: (...args) => ipcRenderer.invoke("mcustock:cleaner:scan-space", ...args),
    startupList: (...args) => ipcRenderer.invoke("mcustock:cleaner:startup-list", ...args),
    startupSet: (...args) => ipcRenderer.invoke("mcustock:cleaner:startup-set", ...args),
    apps: (...args) => ipcRenderer.invoke("mcustock:cleaner:apps", ...args),
    protection: (...args) => ipcRenderer.invoke("mcustock:cleaner:protection", ...args),
    open: (...args) => ipcRenderer.invoke("mcustock:cleaner:open", ...args),
    clean: (...args) => ipcRenderer.invoke("mcustock:cleaner:clean", ...args),
    uninstall: (...args) => ipcRenderer.invoke("mcustock:cleaner:uninstall", ...args),
  },
});
