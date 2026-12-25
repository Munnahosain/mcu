// Bridge exposed by electron/preload.cjs in the desktop app.
export {};

declare global {
  type DesktopUpdateStatus = "idle" | "checking" | "available" | "not-available" | "downloading" | "downloaded" | "installing" | "error" | "unsupported";
  type DesktopUpdateState = {
    status: DesktopUpdateStatus;
    currentVersion: string;
    version?: string;
    percent: number;
    prompt: boolean;
    error?: string;
  };

  interface Window {
    mcustockDesktop?: {
      isDesktop: boolean;
      scanSystemCare?: () => Promise<{ supported: boolean; reason?: string; scanId?: string; capped?: boolean; inaccessible?: number; categories: Array<{ id: string; label: string; count: number; bytes: number; available: boolean }>; entries: Array<{ id: string; categoryId: string; name: string; folder: string; size: number; modifiedAt: number }> }>;
      cleanSystemCareSelection?: (scanId: string, ids: string[]) => Promise<{ removed: number; bytes: number; skipped: number; log: Array<{ name: string; status: "removed" | "skipped"; reason?: string }> }>;
      getSystemCareStorage?: () => Promise<{ volumes: Array<{ id: string; name: string; totalBytes: number; freeBytes: number }> }>;
      mapSystemCareFolders?: (scope?: string) => Promise<{ canceled?: boolean; inaccessible: number; folders: Array<{ name: string; path: string; totalBytes: number; capped?: boolean; children: Array<{ name: string; bytes: number; isDirectory: boolean }> }> }>;
      getSystemCareSystemStatus?: () => Promise<{ cpuPercent: number; memoryTotal: number; memoryFree: number; sampledAt: number }>;
      getSystemCareHistory?: () => Promise<Array<{ id: string; at: number; action: string; summary: string; bytes: number; items: Array<{ name: string; status: string; reason: string }> }>>;
      scanSystemCareFiles?: (mode: "large" | "duplicates" | "old-downloads") => Promise<{ canceled?: boolean; scanId?: string; mode?: "large" | "duplicates" | "old-downloads"; entries: Array<{ id: string; name: string; folder: string; size: number; modifiedAt: number; duplicateKey: string }>; capped?: boolean; scannedFiles?: number }>;
      moveSystemCareFilesToTrash?: (scanId: string, ids: string[]) => Promise<{ moved: number; bytes: number; logs: Array<{ name: string; status: "moved" | "skipped"; reason: string }> }>;
      getSystemCareStartupItems?: () => Promise<Array<{ id: string; name: string; enabled: boolean; source: string }>>;
      setSystemCareStartupItem?: (id: string, enabled: boolean) => Promise<{ enabled: boolean }>;
      getSystemCareProtectionStatus?: () => Promise<{ defender: { available: boolean; realtime?: boolean; signaturesUpdated?: string }; firewall: { available: boolean; profiles?: Array<{ name: string; enabled: boolean }> }; reason?: string }>;
      flushSystemCareDns?: () => Promise<{ message: string }>;
      emptySystemCareRecycleBin?: () => Promise<{ message: string }>;
      openSystemCareApplications?: () => Promise<{ opened: boolean }>;
      getSystemCareApplications?: () => Promise<{ apps: Array<{ id: string; name: string; version: string; publisher: string; sizeBytes: number; canUninstall: boolean; icon: string }> }>;
      uninstallSystemCareApplication?: (id: string) => Promise<{ launched: boolean }>;
      getSystemCareAssistantStatus?: () => Promise<{ encryptedStorageAvailable: boolean; providers: { claude: boolean; openai: boolean } }>;
      saveSystemCareAssistantKey?: (provider: "claude" | "openai", key: string) => Promise<{ encryptedStorageAvailable: boolean; providers: { claude: boolean; openai: boolean } }>;
      removeSystemCareAssistantKey?: (provider: "claude" | "openai") => Promise<{ encryptedStorageAvailable: boolean; providers: { claude: boolean; openai: boolean } }>;
      askSystemCareAssistant?: (provider: "claude" | "openai", question: string, context: string) => Promise<{ answer: string }>;
      getSystemCarePreferences?: () => Promise<{ askBeforeCleaning: boolean; largeFileThreshold: number }>;
      saveSystemCarePreferences?: (patch: { askBeforeCleaning?: boolean; largeFileThreshold?: number }) => Promise<{ askBeforeCleaning: boolean; largeFileThreshold: number }>;
      customTitleBar?: boolean;
      getUpdateState?: () => Promise<DesktopUpdateState>;
      checkForUpdates?: () => Promise<DesktopUpdateState>;
      downloadUpdate?: () => Promise<DesktopUpdateState>;
      installUpdate?: () => Promise<DesktopUpdateState>;
      deferUpdate?: () => Promise<DesktopUpdateState>;
      onUpdateState?: (callback: (state: DesktopUpdateState) => void) => () => void;
      windowControl?: (action: "minimize" | "toggle-maximize" | "close") => Promise<{ maximized: boolean }>;
      getWindowState?: () => Promise<{ maximized: boolean }>;
      onWindowMaximizedChange?: (callback: (maximized: boolean) => void) => () => void;
      openExternalLogin?: (loginUrl: string) => Promise<{ opened: boolean }>;
      openDownloadPage?: () => Promise<{ opened: boolean }>;
      writeMetadata?: (
        file: File,
        metadata: { title: string; description: string; keywords: string[]; category: string }
      ) => Promise<{ embedded: boolean; fileName: string; backupCreated: boolean }>;
      linkFile?: (file: File) => Promise<string>;
      readLinkedFile?: (ref: string) => Promise<Uint8Array<ArrayBuffer>>;
      writeLinkedMetadata?: (
        ref: string,
        metadata: { title: string; description: string; keywords: string[]; category: string },
        options: { embed: boolean; rename: boolean }
      ) => Promise<{ embedded: boolean; renamed: boolean; fileName: string; backupCreated: boolean }>;
    };
  }
}
