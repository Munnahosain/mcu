export type StudioShortcutId = "commandSearch" | "toggleChrome" | "export";
export type StudioShortcut = { ctrl: boolean; alt: boolean; shift: boolean; key: string };
export type CustomStudioShortcut = { id: string; name: string; href: string; shortcut: StudioShortcut };

const STORAGE_KEY = "mcustock_keyboard_shortcuts_v1";
const CUSTOM_STORAGE_KEY = "mcustock_custom_shortcuts_v1";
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

export const CUSTOM_STUDIO_SHORTCUT_TARGETS = [
  { href: "/dashboard", label: "Overview" },
  { href: "/dashboard/generator", label: "Metadata Studio" },
  { href: "/dashboard/3d-icon-studio", label: "3D Icon Studio" },
  { href: "/dashboard/svg-motion", label: "Motion Studio" },
  { href: "/dashboard/vector-editor", label: "Mata Pattern Studio" },
  { href: "/dashboard/photo-studio", label: "Photo Studio" },
  { href: "/dashboard/bg-remover", label: "Background Remover" },
  { href: "/dashboard/bento", label: "Bento" },
  { href: "/dashboard/grid-generator", label: "Grid Studio" },
  { href: "/dashboard/trading", label: "Data Studio · Trading" },
  { href: "/dashboard/map-studio", label: "Data Studio · Map" },
  { href: "/dashboard/palette", label: "Palette Studio" },
  { href: "/dashboard/typebox", label: "Typebox" },
  { href: "/dashboard/ascii", label: "Raster Lab" },
  { href: "/dashboard/events", label: "Events" },
  { href: "/dashboard/analytics", label: "Analytics" },
  { href: "/dashboard/downloads", label: "History & Downloads" },
  { href: "/dashboard/settings", label: "Settings" },
  { href: "/dashboard/billing", label: "Billing & Usage" },
] as const;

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

export function getCustomStudioShortcuts(): CustomStudioShortcut[] {
  if (typeof window === "undefined") return [];
  try {
    const saved = JSON.parse(localStorage.getItem(CUSTOM_STORAGE_KEY) || "[]");
    if (!Array.isArray(saved)) return [];
    const allowedHrefs = new Set<string>(CUSTOM_STUDIO_SHORTCUT_TARGETS.map((item) => item.href));
    return saved.filter((item): item is CustomStudioShortcut =>
      item && typeof item.id === "string" && typeof item.name === "string" &&
      typeof item.href === "string" && allowedHrefs.has(item.href) &&
      item.shortcut && typeof item.shortcut.key === "string" &&
      typeof item.shortcut.ctrl === "boolean" && typeof item.shortcut.alt === "boolean" &&
      typeof item.shortcut.shift === "boolean"
    );
  } catch {
    return [];
  }
}

export function saveCustomStudioShortcuts(shortcuts: CustomStudioShortcut[]): void {
  const allowedHrefs = new Set<string>(CUSTOM_STUDIO_SHORTCUT_TARGETS.map((item) => item.href));
  const safeShortcuts = shortcuts.filter((item) => allowedHrefs.has(item.href) && item.name.trim() && item.shortcut.key);
  try {
    localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(safeShortcuts));
    window.dispatchEvent(new Event("mcustock-shortcuts-changed"));
  } catch { /* Keep the current in-memory shortcut usable. */ }
}

export function matchCustomStudioShortcut(event: KeyboardEvent): CustomStudioShortcut | undefined {
  const key = event.key === "\\" ? "\\" : event.key.toLowerCase();
  return getCustomStudioShortcuts().find(({ shortcut }) =>
    key === shortcut.key && (event.ctrlKey || event.metaKey) === shortcut.ctrl &&
    event.altKey === shortcut.alt && event.shiftKey === shortcut.shift
  );
}

export function resetStudioShortcuts(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(CUSTOM_STORAGE_KEY);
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
