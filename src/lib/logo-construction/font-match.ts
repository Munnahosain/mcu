// Suggests a typeface pairing from the shape of the logo's lettering instead of
// always showing the same font. Everything is measured from the vector outlines.

import type { LogoShape, ParsedLogo, Pt } from "./engine";
import { shapeBox } from "./parts";

export interface FontSpec {
  heading: string;
  headingWeight: number;
  headingName: string; // e.g. "Bold"
  body: string;
  bodyWeight: number;
  bodyName: string;
  reason: string;
}

const WEIGHT_NAMES: Record<number, string> = { 300: "Light", 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold", 900: "Black" };

function flatten(s: LogoShape): Pt[][] {
  return s.contours.map((c) => {
    const pts: Pt[] = [];
    for (const g of c.segs) {
      if (g.line) pts.push(g.p0);
      else for (let i = 0; i < 6; i++) {
        const t = i / 6, m = 1 - t;
        pts.push({
          x: m * m * m * g.p0.x + 3 * m * m * t * g.c1.x + 3 * m * t * t * g.c2.x + t * t * t * g.p3.x,
          y: m * m * m * g.p0.y + 3 * m * m * t * g.c1.y + 3 * m * t * t * g.c2.y + t * t * t * g.p3.y,
        });
      }
    }
    return pts;
  });
}

const polyArea = (pts: Pt[]) => {
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p.x * q.y - q.x * p.y; }
  return a / 2;
};

function hash(str: string) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** `text` = the lettering shapes if the logo was split, else the whole logo. */
export function suggestFonts(text: ParsedLogo | null, seed: string): FontSpec {
  const mk = (heading: string, hw: number, body: string, bw: number, reason: string): FontSpec =>
    ({ heading, headingWeight: hw, headingName: WEIGHT_NAMES[hw] ?? "Bold", body, bodyWeight: bw, bodyName: WEIGHT_NAMES[bw] ?? "Regular", reason });
  if (!text || !text.shapes.length) {
    const pool = [["Manrope", "Inter"], ["DM Sans", "Inter"], ["Space Grotesk", "DM Sans"], ["Poppins", "Inter"]];
    const [h, b] = pool[hash(seed) % pool.length];
    return mk(h, 700, b, 400, "Neutral pairing");
  }

  let ink = 0, curves = 0, lines = 0, shortLines = 0, contours = 0;
  const whole = text.bbox;
  for (const s of text.shapes) {
    const polys = flatten(s);
    ink += Math.abs(polys.reduce((a, p) => a + polyArea(p), 0));
    for (const c of s.contours) {
      contours++;
      for (const g of c.segs) {
        if (g.line) {
          lines++;
          if (Math.hypot(g.p3.x - g.p0.x, g.p3.y - g.p0.y) < Math.min(whole.w, whole.h) * 0.06) shortLines++;
        } else curves++;
      }
    }
  }
  // ink density inside the lettering's own bounding boxes (heavier type = denser)
  const boxArea = text.shapes.map(shapeBox).reduce((a, b) => a + b.w * b.h, 0) || 1;
  const density = Math.min(1, ink / boxArea);
  const curvy = curves / Math.max(1, curves + lines);
  const segsPer = (curves + lines) / Math.max(1, contours);
  const serifLike = shortLines / Math.max(1, lines) > 0.45 && segsPer > 12 && curvy < 0.6;

  const weight = density > 0.5 ? 800 : density > 0.38 ? 700 : density > 0.26 ? 600 : density > 0.18 ? 500 : 400;
  const h = hash(seed);

  if (serifLike) return mk("Playfair Display", Math.max(500, Math.min(800, weight)), "Inter", 400, "Serif details in the lettering");
  if (curvy > 0.55) {
    const pool = weight >= 700 ? [["Poppins", "Inter"], ["Montserrat", "DM Sans"]] : [["DM Sans", "Inter"], ["Manrope", "DM Sans"]];
    const [hd, bd] = pool[h % pool.length];
    return mk(hd, weight, bd, 400, "Round, geometric lettering");
  }
  const pool = weight >= 700 ? [["Montserrat", "Inter"], ["Space Grotesk", "DM Sans"]] : [["Inter", "Manrope"], ["Space Grotesk", "Inter"], ["Sora", "Inter"]];
  const [hd, bd] = pool[h % pool.length];
  return mk(hd, weight, bd, 400, "Straight, geometric lettering");
}
