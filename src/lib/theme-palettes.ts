export const THEME_PALETTES = [
  { id: "obsidian", name: "Obsidian", description: "Warm charcoal and champagne", swatch: "#d6c7b2" },
  { id: "emerald", name: "Emerald", description: "Classic MCUSTOCK green", swatch: "#16c784" },
  { id: "ocean", name: "Ocean", description: "Cool blue accents", swatch: "#0ea5e9" },
  { id: "violet", name: "Violet", description: "Soft purple accents", swatch: "#8b5cf6" },
  { id: "sunset", name: "Sunset", description: "Warm amber accents", swatch: "#d97706" },
  { id: "rose", name: "Rose", description: "Bright pink accents", swatch: "#db2777" },
  { id: "cobalt", name: "Cobalt", description: "Deep blue accents", swatch: "#4f7cff" },
  { id: "amber", name: "Amber", description: "Golden accents", swatch: "#f5a000" },
  { id: "nordic", name: "Nordic", description: "Frost blue-grey accents", swatch: "#88c0d0" },
  { id: "teal", name: "Teal", description: "Blue-green accents", swatch: "#14b8a6" },
  { id: "mono", name: "Mono", description: "Neutral grey accents", swatch: "#9ca3af" },
] as const;

export type ThemePaletteId = (typeof THEME_PALETTES)[number]["id"];

export function isThemePaletteId(value: string | null | undefined): value is ThemePaletteId {
  return THEME_PALETTES.some((palette) => palette.id === value);
}

export function applyThemePaletteToDocument(palette: ThemePaletteId, theme?: "dark" | "light") {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.themePalette = palette;
  if (theme) root.dataset[`themePalette${theme === "dark" ? "Dark" : "Light"}`] = palette;
}
