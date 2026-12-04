// Bridge exposed by electron/preload.cjs in the desktop app.
export {};

declare global {
  interface Window {
    mcustockDesktop?: {
      isDesktop: boolean;
      customTitleBar?: boolean;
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
