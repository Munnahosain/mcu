export type PaletteDef = { id: string; name: string; bg: [string, string]; colors: string[] };

/** Curated, restrained palettes: a dark or light base plus five related tones. */
export const PALETTES: PaletteDef[] = [
  { id: "obsidian", name: "Obsidian", bg: ["#07080c", "#141722"], colors: ["#3a4a6b", "#6d7fa8", "#c7d2ee", "#8a6fb8", "#e8ecf7"] },
  { id: "midnight", name: "Midnight", bg: ["#050a18", "#0c1a3a"], colors: ["#1f4fd8", "#3b82f6", "#7cc4ff", "#5b3fd6", "#b8e1ff"] },
  { id: "ember", name: "Ember", bg: ["#0c0605", "#1f0d08"], colors: ["#ff5a1f", "#ff8a3d", "#ffc27a", "#b3261e", "#ffe3b8"] },
  { id: "dusk", name: "Dusk", bg: ["#120a1c", "#2a1230"], colors: ["#7b3fa0", "#d1568f", "#ff9a8b", "#4b3b9e", "#ffd1c2"] },
  { id: "champagne", name: "Champagne", bg: ["#14110d", "#261d13"], colors: ["#c8a46a", "#e6cf9f", "#8a6a3b", "#f3e6c8", "#b08a50"] },
  { id: "aurora", name: "Aurora", bg: ["#040d12", "#08222a"], colors: ["#12c2a0", "#2ee6b8", "#7af5d9", "#2a7fd4", "#c8fff0"] },
  { id: "violet", name: "Violet", bg: ["#0a0618", "#1a0f3a"], colors: ["#6d3df5", "#9b6dff", "#c9b0ff", "#3b2bb5", "#e8dcff"] },
  { id: "forest", name: "Forest", bg: ["#060d0a", "#0f2118"], colors: ["#1f6f4a", "#3fa36f", "#8fd6a8", "#14513a", "#d2f2dd"] },
  { id: "graphite", name: "Graphite", bg: ["#0e0f11", "#1d1f24"], colors: ["#4a4f58", "#6b727d", "#9aa1ad", "#c9ced6", "#2c3036"] },
  { id: "ivory", name: "Ivory", bg: ["#f6f3ee", "#e9e4da"], colors: ["#d9c9b0", "#b9a58a", "#efe2cc", "#c9b79c", "#a8957a"] },
  { id: "sand", name: "Sand", bg: ["#f3ece1", "#e6d8c3"], colors: ["#d4a373", "#e9c9a0", "#c08457", "#f5e1c4", "#a8683f"] },
  { id: "sage", name: "Sage", bg: ["#eef1ea", "#dfe6d9"], colors: ["#9bb59a", "#7a9a7e", "#c8d8c2", "#b6c9a5", "#5f7f66"] },
  { id: "glacier", name: "Glacier", bg: ["#eef4f8", "#d9e6ef"], colors: ["#9fc3dd", "#6fa3c7", "#cfe4f2", "#b5cfe0", "#4f86ad"] },
  { id: "rose", name: "Rose", bg: ["#fbefee", "#f3dcdc"], colors: ["#e8a7a7", "#d98080", "#f6cfc9", "#c96b78", "#ffe2dc"] },
  { id: "solar", name: "Solar", bg: ["#fff7e6", "#ffe9bf"], colors: ["#ffb347", "#ff8c42", "#ffd98e", "#ff6b6b", "#fff0c9"] },
  { id: "mono", name: "Mono", bg: ["#f4f4f4", "#e4e4e6"], colors: ["#d2d2d6", "#b6b6bc", "#ececf0", "#9a9aa2", "#fafafa"] },
];
export const PALETTE_MAP: Record<string, PaletteDef> = Object.fromEntries(PALETTES.map((p) => [p.id, p]));
