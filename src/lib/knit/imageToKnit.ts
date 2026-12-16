import { normalizeHexColor } from "./engine";

export interface ImageToKnitOptions {
  cols: number;
  rows: number;
  maxColors: number;
  bgThreshold: number;
  bgColor: string;
}

export interface ImageToKnitResult {
  cells: string[];
  palette: string[];
  bgColor: string;
}

type Rgb = [number, number, number];

function rgbToHex([r, g, b]: Rgb): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`.toUpperCase();
}

function colorDistSq(a: Rgb, b: Rgb): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

/**
 * Quantizes downscaled image pixels into `k` representative yarn colors via deterministic k-means.
 */
function quantizeRgb(pixels: Rgb[], k: number): Rgb[] {
  if (pixels.length === 0) return [];
  const targetK = Math.max(1, Math.min(k, pixels.length));

  // Farthest-point seeding for stable, vivid yarn palettes
  const centroids: Rgb[] = [pixels[0]];
  while (centroids.length < targetK) {
    let bestIdx = 0;
    let bestDist = -1;
    for (let i = 0; i < pixels.length; i++) {
      let minDist = Infinity;
      for (const c of centroids) {
        const d = colorDistSq(pixels[i], c);
        if (d < minDist) minDist = d;
      }
      if (minDist > bestDist) {
        bestDist = minDist;
        bestIdx = i;
      }
    }
    if (bestDist <= 0) break;
    centroids.push(pixels[bestIdx]);
  }

  for (let iter = 0; iter < 8; iter++) {
    const sums: Array<[number, number, number, number]> = centroids.map(() => [0, 0, 0, 0]);
    for (const px of pixels) {
      let best = 0;
      let bestD = Infinity;
      for (let ci = 0; ci < centroids.length; ci++) {
        const d = colorDistSq(px, centroids[ci]);
        if (d < bestD) {
          bestD = d;
          best = ci;
        }
      }
      sums[best][0] += px[0];
      sums[best][1] += px[1];
      sums[best][2] += px[2];
      sums[best][3] += 1;
    }

    let moved = false;
    for (let ci = 0; ci < centroids.length; ci++) {
      const count = sums[ci][3];
      if (count === 0) continue;
      const next: Rgb = [sums[ci][0] / count, sums[ci][1] / count, sums[ci][2] / count];
      if (colorDistSq(next, centroids[ci]) > 1) moved = true;
      centroids[ci] = next;
    }
    if (!moved) break;
  }

  return centroids;
}

/**
 * Loads an image file and converts it into a quantized knit stitch chart matching (cols x rows).
 */
export async function convertImageFileToKnit(
  file: File,
  options: ImageToKnitOptions
): Promise<ImageToKnitResult> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode the selected image."));
      el.src = objectUrl;
    });

    const { cols, rows, maxColors, bgThreshold } = options;
    const bgColor = normalizeHexColor(options.bgColor);

    const canvas = document.createElement("canvas");
    canvas.width = cols;
    canvas.height = rows;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");

    // Paint white backdrop first so transparent areas convert cleanly
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, cols, rows);

    // Fit image inside grid preserving aspect ratio
    const scale = Math.min(cols / img.width, rows / img.height);
    const drawW = Math.max(1, Math.round(img.width * scale));
    const drawH = Math.max(1, Math.round(img.height * scale));
    const dx = Math.floor((cols - drawW) / 2);
    const dy = Math.floor((rows - drawH) / 2);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, dx, dy, drawW, drawH);

    const { data } = ctx.getImageData(0, 0, cols, rows);
    const foregroundPixels: Rgb[] = [];
    const isBgMask = new Uint8Array(cols * rows);

    const bgRgb: Rgb = [
      parseInt(bgColor.slice(1, 3), 16),
      parseInt(bgColor.slice(3, 5), 16),
      parseInt(bgColor.slice(5, 7), 16),
    ];
    const thresholdSq = bgThreshold * bgThreshold * 3;

    for (let i = 0; i < cols * rows; i++) {
      const off = i * 4;
      const rgb: Rgb = [data[off], data[off + 1], data[off + 2]];
      if (data[off + 3] < 80 || colorDistSq(rgb, bgRgb) <= thresholdSq) {
        isBgMask[i] = 1;
      } else {
        foregroundPixels.push(rgb);
      }
    }

    const centroids = quantizeRgb(foregroundPixels, Math.max(1, maxColors - 1));
    const paletteSet = new Set<string>([bgColor]);
    const cells = new Array<string>(cols * rows);

    for (let i = 0; i < cols * rows; i++) {
      if (isBgMask[i] || centroids.length === 0) {
        cells[i] = bgColor;
        continue;
      }
      const off = i * 4;
      const px: Rgb = [data[off], data[off + 1], data[off + 2]];
      let best = centroids[0];
      let bestD = Infinity;
      for (const c of centroids) {
        const d = colorDistSq(px, c);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      const hex = rgbToHex(best);
      paletteSet.add(hex);
      cells[i] = hex;
    }

    return {
      cells,
      palette: Array.from(paletteSet),
      bgColor,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
