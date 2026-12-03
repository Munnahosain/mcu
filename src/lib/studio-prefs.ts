// Workspace preferences edited in Settings. Stored per browser in localStorage.

export type IconSet = "two-tone" | "mono" | "solid" | "sharp";
export type ThemeMode = "dark" | "light" | "system";

export const ICON_SETS: Array<{ id: IconSet; label: string }> = [
  { id: "two-tone", label: "Two-Tone" },
  { id: "mono", label: "Mono" },
  { id: "solid", label: "Solid" },
  { id: "sharp", label: "Sharp" },
];

export const STARTUP_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "/dashboard", label: "Overview" },
  { value: "/dashboard/generator", label: "Metadata" },
  { value: "/dashboard/3d-icon-studio", label: "3D Icon Studio" },
  { value: "/dashboard/svg-motion-studio", label: "Motion Studio" },
  { value: "/dashboard/photo-studio", label: "Photo Studio" },
  { value: "/dashboard/bg-remover", label: "Background Remover" },
  { value: "/dashboard/bento", label: "Bento" },
  { value: "/dashboard/grid-generator", label: "Grid" },
  { value: "/dashboard/trading", label: "Trading" },
  { value: "/dashboard/palette", label: "Palette" },
  { value: "/dashboard/typebox", label: "Typebox" },
  { value: "/dashboard/ascii", label: "Raster Lab" },
];

const K = {
  iconSet: "mcustock_icon_set",
  startup: "mcustock_startup_workspace",
  autosave: "mcustock_autosave_presets",
  grid: "mcustock_canvas_grid",
  themeMode: "mcustock_theme_mode",
  themeModeTheme: "mcustock_theme_mode_theme",
};

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
}

export function getIconSet(): IconSet {
  const v = read(K.iconSet);
  return v === "mono" || v === "solid" || v === "sharp" ? v : "two-tone";
}
export function setIconSet(value: IconSet) {
  write(K.iconSet, value);
  applyIconSet(value);
}
export function applyIconSet(value: IconSet) {
  if (typeof document !== "undefined") document.documentElement.dataset.iconSet = value;
}

export function getCanvasGrid(): boolean { return read(K.grid) !== "off"; }
export function setCanvasGrid(on: boolean) {
  write(K.grid, on ? "on" : "off");
  applyCanvasGrid(on);
}
export function applyCanvasGrid(on: boolean) {
  if (typeof document !== "undefined") document.documentElement.dataset.canvasGrid = on ? "on" : "off";
}

export function isAutosaveEnabled(): boolean { return read(K.autosave) !== "off"; }
export function setAutosaveEnabled(on: boolean) { write(K.autosave, on ? "on" : "off"); }

export function getStartupWorkspace(): string {
  const v = read(K.startup);
  return STARTUP_OPTIONS.some((o) => o.value === v) ? (v as string) : "/dashboard";
}
export function setStartupWorkspace(value: string) { write(K.startup, value); }

export function getThemeMode(): ThemeMode {
  const mode = read(K.themeMode);
  if (mode === "system") {
    // A manual toggle elsewhere changes mcustock_theme, which ends system mode.
    return read(K.themeModeTheme) === read("mcustock_theme") ? "system" : (read("mcustock_theme") === "light" ? "light" : "dark");
  }
  return read("mcustock_theme") === "light" ? "light" : "dark";
}
export function systemTheme(): "dark" | "light" {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}
export function markSystemTheme(theme: "dark" | "light" | null) {
  if (theme) {
    write(K.themeMode, "system");
    write(K.themeModeTheme, theme);
  } else {
    write(K.themeMode, "manual");
  }
}
export function syncSystemThemeValue(theme: "dark" | "light") { write(K.themeModeTheme, theme); }
