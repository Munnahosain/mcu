const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("mcustockDesktop", {
  isDesktop: true,
  openDownloadPage: () => ipcRenderer.invoke("mcustock:open-download-page"),
  customTitleBar: process.platform === "win32",
  windowControl: (action) => ipcRenderer.invoke("mcustock:window-control", action),
  getWindowState: () => ipcRenderer.invoke("mcustock:get-window-state"),
  onWindowMaximizedChange: (callback) => {
    const listener = (_event, maximized) => callback(Boolean(maximized));
    ipcRenderer.on("mcustock:window-maximized", listener);
    return () => ipcRenderer.removeListener("mcustock:window-maximized", listener);
  },
  openExternalLogin: (loginUrl) => ipcRenderer.invoke("mcustock:open-external-login", loginUrl),
  writeMetadata: (file, metadata) => {
    const filePath = webUtils.getPathForFile(file);
    if (!filePath) return Promise.reject(new Error("This file is not linked to a local Windows file. Please add it again from its folder."));
    return ipcRenderer.invoke("mcustock:write-metadata", filePath, metadata);
  },
});
