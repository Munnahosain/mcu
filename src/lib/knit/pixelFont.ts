/**
 * Compact 5x7 crisp pixel bitmap font for knitting charts (uppercase, digits, symbols).
 */
const FONT_5X7: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "11110", "10001", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  " ": ["000", "000", "000", "000", "000", "000", "000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  ".": ["00000", "00000", "00000", "00000", "00000", "00000", "00100"],
  "*": ["00000", "01010", "11111", "11111", "01110", "00100", "00000"],
};

export interface TextStampResult {
  cols: number;
  rows: number;
  cells: string[];
}

/**
 * Stamps pixel text centered into a knit stitch grid.
 * Expands grid width/height automatically (up to maxCols/maxRows) when `autoFit` is true.
 */
export function stampTextToKnitGrid(
  rawText: string,
  currentCols: number,
  currentRows: number,
  bgColor: string,
  fgColor: string,
  options: { autoFit?: boolean; maxCols?: number; maxRows?: number } = {}
): TextStampResult {
  const cleaned = rawText.trim().toUpperCase();
  if (!cleaned) {
    return {
      cols: currentCols,
      rows: currentRows,
      cells: new Array(currentCols * currentRows).fill(bgColor),
    };
  }

  const glyphs = [...cleaned].map((ch) => FONT_5X7[ch] ?? FONT_5X7[" "]);
  const textHeight = 7;
  const letterGap = 1;
  const textWidth = glyphs.reduce((sum, g, i) => {
    const gw = g[0]?.length ?? 5;
    return sum + gw + (i > 0 ? letterGap : 0);
  }, 0);

  const maxC = options.maxCols ?? 48;
  const maxR = options.maxRows ?? 48;
  const nextCols = options.autoFit
    ? Math.min(maxC, Math.max(currentCols, textWidth + 2))
    : currentCols;
  const nextRows = options.autoFit
    ? Math.min(maxR, Math.max(currentRows, textHeight + 2))
    : currentRows;

  const cells = new Array<string>(nextCols * nextRows).fill(bgColor);
  const startX = Math.floor((nextCols - textWidth) / 2);
  const startY = Math.floor((nextRows - textHeight) / 2);

  let cursorX = startX;
  for (const glyph of glyphs) {
    const gw = glyph[0]?.length ?? 5;
    for (let gy = 0; gy < textHeight; gy++) {
      const targetR = startY + gy;
      if (targetR < 0 || targetR >= nextRows) continue;
      const rowBits = glyph[gy] ?? "";
      for (let gx = 0; gx < gw; gx++) {
        if (rowBits[gx] !== "1") continue;
        const targetC = cursorX + gx;
        if (targetC < 0 || targetC >= nextCols) continue;
        cells[targetR * nextCols + targetC] = fgColor;
      }
    }
    cursorX += gw + letterGap;
  }

  return { cols: nextCols, rows: nextRows, cells };
}
