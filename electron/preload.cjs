const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("mcustockDesktop", {
  isDesktop: true,
  customTitleBar: process.platform === "win32",
  setTitleBar: (options) => ipcRenderer.invoke("mcustock:set-titlebar", options),
  openExternalLogin: (loginUrl) => ipcRenderer.invoke("mcustock:open-external-login", loginUrl),
  writeMetadata: (file, metadata) => {
    const filePath = webUtils.getPathForFile(file);
    if (!filePath) return Promise.reject(new Error("This file is not linked to a local Windows file. Please add it again from its folder."));
    return ipcRenderer.invoke("mcustock:write-metadata", filePath, metadata);
  },
});
