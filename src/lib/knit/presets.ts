import { KnitPreset } from "./types";

export interface YarnPalettePreset {
  id: string;
  name: string;
  colors: [string, string, string, string];
}

export const KNIT_PRESETS: KnitPreset[] = [
  {
    id: "blank-grid",
    name: "Blank Grid",
    category: "Template",
    cols: 12,
    rows: 16,
    bgColor: "#FFFFFF",
    palette: ["#FFFFFF", "#111111", "#EF4444"],
    legend: {
      ".": "#FFFFFF",
    },
    pattern: Array.from({ length: 16 }, () => "............"),
  },
  {
    id: "fair-isle-sweater",
    name: "Fair Isle Sweater",
    category: "Template",
    cols: 12,
    rows: 16,
    bgColor: "#9E1B24",
    palette: ["#9E1B24", "#FAF4EC", "#245440", "#D9A336"],
    legend: {
      ".": "#9E1B24",
      "C": "#FAF4EC",
      "G": "#245440",
      "Y": "#D9A336",
    },
    pattern: [
      "GGGGGGGGGGGG",
      "..C......C..",
      ".CCC....CCC.",
      "..C..YY..C..",
      "....YYYY....",
      ".C..Y..Y..C.",
      "CCC......CCC",
      ".C...CC...C.",
      "....CCCC....",
      "...CCCCCC...",
      "..CC.GG.CC..",
      "...CCCCCC...",
      "....CCCC....",
      ".....CC.....",
      ".Y..Y..Y..Y.",
      "GGGGGGGGGGGG",
    ],
  },
  {
    id: "nordic-diamond",
    name: "Nordic Diamond",
    category: "Template",
    cols: 12,
    rows: 12,
    bgColor: "#1E293B",
    palette: ["#1E293B", "#FAF4EC", "#38BDF8", "#F59E0B"],
    legend: {
      ".": "#1E293B",
      "W": "#FAF4EC",
      "B": "#38BDF8",
      "Y": "#F59E0B",
    },
    pattern: [
      ".....WW.....",
      "....WWWW....",
      "...WWBBWW...",
      "..WWBBBBWW..",
      ".WWBBYYBBWW.",
      "WWBBYYYYBBWW",
      "WWBBYYYYBBWW",
      ".WWBBYYBBWW.",
      "..WWBBBBWW..",
      "...WWBBWW...",
      "....WWWW....",
      ".....WW.....",
    ],
  },
  {
    id: "cozy-heart",
    name: "Cozy Heart",
    category: "Template",
    cols: 12,
    rows: 14,
    bgColor: "#FAF4EC",
    palette: ["#FAF4EC", "#9E1B24", "#245440", "#D9A336"],
    legend: {
      ".": "#FAF4EC",
      "R": "#9E1B24",
      "G": "#245440",
      "Y": "#D9A336",
    },
    pattern: [
      "GGGGGGGGGGGG",
      "..Y......Y..",
      "..RRR..RRR..",
      ".RRRRRRRRRR.",
      ".RRRRRRRRRR.",
      ".RRRRRRRRRR.",
      "..RRRRRRRR..",
      "...RRRRRR...",
      "....RRRR....",
      ".....RR.....",
      "..Y......Y..",
      "GGGGGGGGGGGG",
      "..GG....GG..",
      "............",
    ],
  },
];

export const YARN_PALETTES: YarnPalettePreset[] = [
  {
    id: "nordic-fair-isle",
    name: "Nordic Fair Isle",
    colors: ["#5B1647", "#F7B5B8", "#EED68A", "#E87A38"],
  },
  {
    id: "christmas-cozy",
    name: "Christmas Cozy",
    colors: ["#9E1B24", "#FAF4EC", "#245440", "#D9A336"],
  },
  {
    id: "autumn-harvest",
    name: "Autumn Harvest",
    colors: ["#2B3646", "#EAB938", "#A53F21", "#E9773C"],
  },
  {
    id: "ocean-mohair",
    name: "Ocean Mohair",
    colors: ["#2155D9", "#5BC2F2", "#95E635", "#F06792"],
  },
  {
    id: "monochrome-knit",
    name: "Monochrome Knit",
    colors: ["#18181B", "#FFFFFF", "#71717A", "#D4D4D8"],
  },
];

export function instantiatePreset(preset: KnitPreset): {
  cols: number;
  rows: number;
  cells: string[];
  bgColor: string;
  palette: string[];
  activeColor: string;
} {
  const cells: string[] = [];
  for (let r = 0; r < preset.rows; r++) {
    const rowStr = preset.pattern[r] ?? "";
    for (let c = 0; c < preset.cols; c++) {
      const ch = rowStr[c] ?? ".";
      cells.push(preset.legend[ch] ?? preset.bgColor);
    }
  }
  const activeColor = preset.palette.find((c) => c !== preset.bgColor) ?? preset.palette[0];
  return {
    cols: preset.cols,
    rows: preset.rows,
    cells,
    bgColor: preset.bgColor,
    palette: [...preset.palette],
    activeColor,
  };
}
