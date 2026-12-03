export type StudioShortcutId = "commandSearch" | "toggleChrome" | "export";
export type StudioShortcut = { ctrl: boolean; alt: boolean; shift: boolean; key: string };

const STORAGE_KEY = "mcustock_keyboard_shortcuts_v1";
export const DEFAULT_STUDIO_SHORTCUTS: Record<StudioShortcutId, StudioShortcut> = {
  commandSearch: { ctrl: true, alt: false, shift: false, key: "k" },
  toggleChrome: { ctrl: true, alt: false, shift: false, key: "\\" },
  export: { ctrl: true, alt: false, shift: false, key: "e" },
};

export const STUDIO_SHORTCUTS: { id: StudioShortcutId; label: string }[] = [
  { id: "commandSearch", label: "Command Search" },
  { id: "toggleChrome", label: "Toggle Topbar & Sidebar" },
  { id: "export", label: "Export" },
];

function readAll(): Record<StudioShortcutId, StudioShortcut> {
  if (typeof window === "undefined") return DEFAULT_STUDIO_SHORTCUTS;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as Partial<Record<StudioShortcutId, StudioShortcut>>;
    return Object.fromEntries(STUDIO_SHORTCUTS.map(({ id }) => {
      const item = saved[id];
      return [id, item && typeof item.key === "string" ? { ...DEFAULT_STUDIO_SHORTCUTS[id], ...item } : DEFAULT_STUDIO_SHORTCUTS[id]];
    })) as Record<StudioShortcutId, StudioShortcut>;
  } catch {
    return DEFAULT_STUDIO_SHORTCUTS;
  }
}

export function getStudioShortcut(id: StudioShortcutId): StudioShortcut {
  return readAll()[id];
}

export function setStudioShortcut(id: StudioShortcutId, shortcut: StudioShortcut): void {
  const all = readAll();
  all[id] = shortcut;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    window.dispatchEvent(new Event("mcustock-shortcuts-changed"));
  } catch { /* Keep the in-memory shortcut usable. */ }
}

export function resetStudioShortcuts(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new Event("mcustock-shortcuts-changed"));
  } catch { /* Defaults remain available. */ }
}

export function matchesStudioShortcut(event: KeyboardEvent, id: StudioShortcutId): boolean {
  const shortcut = getStudioShortcut(id);
  const key = event.key === "\\" ? "\\" : event.key.toLowerCase();
  return key === shortcut.key && (event.ctrlKey || event.metaKey) === shortcut.ctrl && event.altKey === shortcut.alt && event.shiftKey === shortcut.shift;
}

export function formatStudioShortcut(shortcut: StudioShortcut): string {
  return [shortcut.ctrl ? "Ctrl" : null, shortcut.alt ? "Alt" : null, shortcut.shift ? "Shift" : null, shortcut.key === "\\" ? "\\" : shortcut.key.toUpperCase()].filter(Boolean).join("+");
}

export function shortcutFromKeyboardEvent(event: KeyboardEvent): StudioShortcut | null {
  if (["Control", "Meta", "Alt", "Shift", "CapsLock", "NumLock"].includes(event.key)) return null;
  if (!(event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)) return null;
  const key = event.key === "\\" ? "\\" : event.key.length === 1 ? event.key.toLowerCase() : "";
  if (!key) return null;
  return { ctrl: event.ctrlKey || event.metaKey, alt: event.altKey, shift: event.shiftKey, key };
}
