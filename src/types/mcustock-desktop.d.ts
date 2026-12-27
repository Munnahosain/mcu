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

  type CleanerItem = {
    id: string; name: string; path: string; sizeBytes: number; description?: string; fileCount?: number;
    lastModified?: number; category?: string; safety?: "safe" | "review" | "permanent"; duplicateGroupId?: string; keep?: boolean;
  };
  type CleanerNode = { id: string; name: string; path: string; sizeBytes: number; folder: boolean };
  type CleanerStartup = { id: string; name: string; command: string; location: string; needsAdmin: boolean; enabled: boolean };
  type CleanerApp = { id: string; name: string; publisher: string; version: string; sizeBytes: number; builtIn: boolean };
  type CleanerCheck = { id: string; title: string; subtitle: string; ok: boolean; statusLabel: string; icon: string };
  type CleanerSettings = { askBeforeCleaning: boolean; scanOnStart: boolean; largeMb: number; background: "mist" | "grid" | "dots" | "grain"; excluded?: string[] };
  type CleanerHistory = { at: number; action: string; bytes: number; count: number; names: string[] };
  type CleanerProvider = "claude" | "openai";
  type CleanerKeys = { encryptedStorageAvailable: boolean; providers: Record<CleanerProvider, boolean> };
  type CleanerDrive = { label: string; totalBytes: number; usedBytes: number };
  type CleanerSnapshot = {
    scanning: boolean; stage: string; current: string; version: number; percent?: number | null;
    stamps: Partial<Record<"disk" | "space" | "protection" | "startup" | "apps" | "junk", number>>;
    disk: (CleanerDrive & { drives: CleanerDrive[] }) | null;
    space: CleanerNode[] | null; protection: CleanerCheck[] | null; startup: CleanerStartup[] | null; apps: CleanerApp[] | null; junk: CleanerItem[] | null;
  };
  type CleanerBridge = {
    snapshot: () => Promise<CleanerSnapshot>;
    startScan: () => Promise<void>;
    settings: () => Promise<CleanerSettings>;
    saveSettings: (patch: Partial<CleanerSettings>) => Promise<CleanerSettings>;
    history: () => Promise<CleanerHistory[]>;
    clearHistory: () => Promise<void>;
    assistantStatus: () => Promise<CleanerKeys>;
    saveKey: (provider: CleanerProvider, key: string) => Promise<CleanerKeys>;
    removeKey: (provider: CleanerProvider) => Promise<CleanerKeys>;
    ask: (provider: CleanerProvider, question: string, context: string) => Promise<{ answer: string }>;
    disk: () => Promise<CleanerDrive & { drives: CleanerDrive[] }>;
    progress: () => Promise<string | { current: string; percent: number | null }>;
    cancel?: () => Promise<void>; // desktop 0.1.29 and newer
    files?: (id: string) => Promise<{ total: number; files: CleanerItem[] }>;
    keepFile?: (id: string) => Promise<CleanerSettings>;
    excludeFolder?: () => Promise<CleanerSettings>;
    removeExclusion?: (path: string) => Promise<CleanerSettings>;
    scanCleanup: () => Promise<CleanerItem[]>;
    scanLarge: (minMb: number) => Promise<CleanerItem[]>;
    scanDuplicates: () => Promise<CleanerItem[]>;
    scanSpace: (nodeId: string, fresh?: boolean) => Promise<{ path: string; nodes: CleanerNode[] }>;
    startupList: () => Promise<CleanerStartup[]>;
    startupSet: (id: string, enabled: boolean) => Promise<{ enabled: boolean }>;
    apps: () => Promise<CleanerApp[]>;
    protection: () => Promise<CleanerCheck[]>;
    open: (id: string) => Promise<void>;
    clean: (ids: string[]) => Promise<{ cancelled: boolean; done?: string[]; bytes?: number; skipped?: number }>;
    uninstall: (id: string) => Promise<{ cancelled: boolean }>;
  };

  interface Window {
    mcustockDesktop?: {
      isDesktop: boolean;
      cleaner?: CleanerBridge;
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
