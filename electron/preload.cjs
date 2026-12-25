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
  scanSystemCare: () => ipcRenderer.invoke("mcustock:cleanup:scan"),
  cleanSystemCareSelection: (scanId, ids) => ipcRenderer.invoke("mcustock:cleanup:clean", scanId, ids),
  getSystemCareStorage: () => ipcRenderer.invoke("mcustock:system-care:storage"),
  mapSystemCareFolders: (scope) => ipcRenderer.invoke("mcustock:system-care:folder-usage", scope),
  getSystemCareSystemStatus: () => ipcRenderer.invoke("mcustock:system-care:system-status"),
  getSystemCareHistory: () => ipcRenderer.invoke("mcustock:system-care:history"),
  scanSystemCareFiles: (mode) => ipcRenderer.invoke("mcustock:system-care:scan-files", mode),
  moveSystemCareFilesToTrash: (scanId, ids) => ipcRenderer.invoke("mcustock:system-care:trash-files", scanId, ids),
  getSystemCareStartupItems: () => ipcRenderer.invoke("mcustock:system-care:startup-list"),
  setSystemCareStartupItem: (id, enabled) => ipcRenderer.invoke("mcustock:system-care:startup-toggle", id, enabled),
  getSystemCareProtectionStatus: () => ipcRenderer.invoke("mcustock:system-care:protection"),
  flushSystemCareDns: () => ipcRenderer.invoke("mcustock:system-care:flush-dns"),
  emptySystemCareRecycleBin: () => ipcRenderer.invoke("mcustock:system-care:empty-recycle-bin"),
  openSystemCareApplications: () => ipcRenderer.invoke("mcustock:system-care:open-applications"),
  getSystemCareApplications: () => ipcRenderer.invoke("mcustock:system-care:applications"),
  uninstallSystemCareApplication: (id) => ipcRenderer.invoke("mcustock:system-care:uninstall-application", id),
  getSystemCareAssistantStatus: () => ipcRenderer.invoke("mcustock:system-care:assistant-status"),
  saveSystemCareAssistantKey: (provider, key) => ipcRenderer.invoke("mcustock:system-care:assistant-key-save", provider, key),
  removeSystemCareAssistantKey: (provider) => ipcRenderer.invoke("mcustock:system-care:assistant-key-remove", provider),
  askSystemCareAssistant: (provider, question, context) => ipcRenderer.invoke("mcustock:system-care:assistant-ask", provider, question, context),
  getSystemCarePreferences: () => ipcRenderer.invoke("mcustock:system-care:preferences"),
  saveSystemCarePreferences: (patch) => ipcRenderer.invoke("mcustock:system-care:preferences-save", patch),
});
