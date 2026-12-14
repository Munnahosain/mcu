// Logo grid systems for the Grid Maker view. Every system draws into a square
// 0..S viewBox and returns plain SVG line/shape markup (stroke only).

export type GridId =
  | "square" | "square45" | "diamond" | "facet"
  | "isometric" | "triangle" | "chevron" | "hexagon"
  | "circlesq" | "keyline" | "octagon" | "squircle"
  | "overlap" | "circles" | "italic" | "wordmark";

export const GRID_SYSTEMS: { id: GridId; label: string }[] = [
  { id: "square", label: "Square" },
  { id: "square45", label: "Square + 45" },
  { id: "diamond", label: "Diamond 45" },
  { id: "facet", label: "Gem Facet" },
  { id: "isometric", label: "Isometric" },
  { id: "triangle", label: "Triangle 60" },
  { id: "chevron", label: "Chevron" },
  { id: "hexagon", label: "Hexagon" },
  { id: "circlesq", label: "Circle + Sq" },
  { id: "keyline", label: "Keyline" },
  { id: "octagon", label: "Octagon" },
  { id: "squircle", label: "Squircle" },
  { id: "overlap", label: "Overlap Cir" },
  { id: "circles", label: "Circle Grid" },
  { id: "italic", label: "Slant Italic" },
  { id: "wordmark", label: "Wordmark" },
];

export interface GridOptions {
  size: number;      // artboard side in px
  lines: number;     // density
  sub: 0 | 2 | 3 | 4; // sub-divisions between lines (0 = off)
  angle: number;     // slant / rotation in degrees
  stroke: number;
  opacity: number;   // 0..1
  color: string;
}

export const DEFAULT_GRID: GridOptions = { size: 640, lines: 12, sub: 0, angle: 0, stroke: 0.6, opacity: 0.75, color: "#2F6BFF" };

const f = (n: number) => Math.round(n * 100) / 100;
const line = (x1: number, y1: number, x2: number, y2: number) => `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}"/>`;
const circ = (cx: number, cy: number, r: number) => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}"/>`;
const rect = (x: number, y: number, w: number, h: number, rx = 0) => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(rx)}"/>`;
const poly = (pts: [number, number][]) => `<polygon points="${pts.map(([x, y]) => `${f(x)},${f(y)}`).join(" ")}"/>`;

function squareLines(S: number, n: number, fine = false) {
  const out: string[] = [];
  for (let i = 0; i <= n; i++) {
    const p = (S * i) / n;
    out.push(line(p, 0, p, S), line(0, p, S, p));
  }
  return fine ? out : out;
}

function hexPath(cx: number, cy: number, r: number) {
  const pts: [number, number][] = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
  return poly(pts);
}

function subdivide(S: number, n: number, sub: number): string[] {
  if (!sub) return [];
  const m = n * sub;
  const out: string[] = [];
  for (let i = 0; i <= m; i++) {
    if (i % sub === 0) continue;
    const p = (S * i) / m;
    out.push(line(p, 0, p, S), line(0, p, S, p));
  }
  return out;
}

function build(id: GridId, S: number, n: number, angle: number): string[] {
  const c = S / 2;
  const out: string[] = [];
  switch (id) {
    case "square":
      return squareLines(S, n);
    case "square45": {
      out.push(...squareLines(S, n));
      out.push(line(0, 0, S, S), line(S, 0, 0, S), line(c, 0, S, c), line(S, c, c, S), line(c, S, 0, c), line(0, c, c, 0));
      return out;
    }
    case "diamond": {
      const step = S / n;
      for (let i = -n; i <= n * 2; i++) {
        out.push(line(i * step, 0, i * step + S, S), line(i * step, S, i * step + S, 0));
      }
      return out;
    }
    case "facet": {
      out.push(...squareLines(S, Math.max(2, Math.round(n / 3))));
      for (let i = 1; i <= 4; i++) {
        const t = (S / 2) * (i / 4);
        out.push(poly([[c, c - t], [c + t, c], [c, c + t], [c - t, c]]));
      }
      out.push(line(0, 0, S, S), line(S, 0, 0, S));
      return out;
    }
    case "isometric": {
      const step = S / n;
      const d = S * Math.tan(Math.PI / 6);
      for (let x = 0; x <= S; x += step) out.push(line(x, 0, x, S));
      for (let y = -S; y <= S * 2; y += step) out.push(line(0, y, S, y + d), line(0, y + d, S, y));
      return out;
    }
    case "triangle": {
      const step = S / n;
      const h = step * Math.sqrt(3) / 2;
      for (let y = 0; y <= S + h; y += h) out.push(line(0, y, S, y));
      for (let x = -S; x <= S * 2; x += step) {
        out.push(line(x, 0, x + S / Math.sqrt(3), S), line(x, S, x + S / Math.sqrt(3), 0));
      }
      return out;
    }
    case "chevron": {
      const step = S / n;
      for (let y = -S; y <= S * 1.5; y += step) {
        out.push(line(0, y + S / 2, c, y), line(c, y, S, y + S / 2));
      }
      out.push(line(c, 0, c, S));
      return out;
    }
    case "hexagon": {
      const r = S / n;
      const w = Math.sqrt(3) * r;
      for (let row = -1; row <= S / (r * 1.5) + 1; row++) {
        for (let col = -1; col <= S / w + 1; col++) {
          out.push(hexPath(col * w + (row % 2 ? w / 2 : 0), row * r * 1.5, r));
        }
      }
      return out;
    }
    case "circlesq": {
      out.push(rect(0, 0, S, S), circ(c, c, c), circ(c, c, c * 0.7071), rect(c - c * 0.7071, c - c * 0.7071, c * 1.4142, c * 1.4142));
      out.push(line(c, 0, c, S), line(0, c, S, c), line(0, 0, S, S), line(S, 0, 0, S));
      for (let i = 1; i < 4; i++) out.push(circ(c, c, (c * i) / 4));
      return out;
    }
    case "keyline": {
      const u = S / 24;
      out.push(rect(2 * u, 2 * u, 20 * u, 20 * u, 2 * u), circ(c, c, 10 * u), rect(3 * u, 5 * u, 18 * u, 14 * u, u), rect(5 * u, 3 * u, 14 * u, 18 * u, u));
      out.push(line(c, 0, c, S), line(0, c, S, c), line(0, 0, S, S), line(S, 0, 0, S));
      for (let i = 0; i <= 24; i += 2) out.push(line(i * u, 0, i * u, S), line(0, i * u, S, i * u));
      return out;
    }
    case "octagon": {
      const k = S * 0.2929;
      out.push(poly([[k, 0], [S - k, 0], [S, k], [S, S - k], [S - k, S], [k, S], [0, S - k], [0, k]]));
      out.push(...squareLines(S, Math.max(2, Math.round(n / 2))), line(0, 0, S, S), line(S, 0, 0, S));
      return out;
    }
    case "squircle": {
      const m = Math.max(4, Math.round(n / 2));
      for (let i = 1; i <= 4; i++) {
        const sz = (S * i) / 4;
        const o = (S - sz) / 2;
        out.push(rect(o, o, sz, sz, sz * 0.32));
      }
      for (let i = 0; i <= m; i++) out.push(line((S * i) / m, 0, (S * i) / m, S), line(0, (S * i) / m, S, (S * i) / m));
      return out;
    }
    case "overlap": {
      const r = S / 4;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) out.push(circ(r / 2 + i * r, r / 2 + j * r, r));
      out.push(circ(c, c, c));
      return out;
    }
    case "circles": {
      const m = Math.max(2, Math.round(n / 2));
      const r = S / m / 2;
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) out.push(circ(r + i * 2 * r, r + j * 2 * r, r));
      for (let i = 1; i <= 4; i++) out.push(circ(c, c, (c * i) / 4));
      return out;
    }
    case "italic": {
      const t = Math.tan(((angle || 12) * Math.PI) / 180);
      const step = S / n;
      for (let i = -n; i <= n * 2; i++) out.push(line(i * step - S * t, S, i * step + S * t * 0, 0));
      for (let i = 0; i <= n; i++) out.push(line(0, i * step, S, i * step));
      return out;
    }
    case "wordmark": {
      const step = S / n;
      const top = S * 0.25;
      const base = S * 0.75;
      const names: [number, number][] = [[top, 0.9], [S * 0.4, 0.5], [S * 0.5, 0.9], [base, 0.9], [S * 0.9, 0.5]];
      names.forEach(([y, o]) => out.push(`<line x1="0" y1="${f(y)}" x2="${S}" y2="${f(y)}" opacity="${o}"/>`));
      for (let x = 0; x <= S + 1; x += step * 2) out.push(line(x, top, x, base));
      return out;
    }
  }
  return out;
}

/** Inner markup (no <svg> wrapper) for a grid, rotated about the centre if angle != 0. */
export function gridMarkup(id: GridId, o: GridOptions): string {
  const S = o.size;
  const parts = build(id, S, o.lines, o.angle);
  if (id !== "italic" && id !== "wordmark" && o.sub) parts.push(...subdivide(S, o.lines, o.sub));
  const rot = id === "italic" ? 0 : o.angle;
  // unique per size/id: thumbnails and the main canvas share one document, and duplicate ids clip to the wrong box
  const cid = `gm-clip-${id}-${Math.round(S)}`;
  return `<clipPath id="${cid}"><rect width="${S}" height="${S}"/></clipPath>` +
    `<g clip-path="url(#${cid})"><g fill="none" stroke="${o.color}" stroke-width="${o.stroke}" stroke-opacity="${o.opacity}" transform="rotate(${rot} ${S / 2} ${S / 2})">${parts.join("")}</g></g>`;
}

export function gridThumb(id: GridId): string {
  const o: GridOptions = { ...DEFAULT_GRID, size: 100, lines: 6, stroke: 1.4, opacity: 1, color: "currentColor", angle: 0, sub: 0 };
  return `<svg viewBox="0 0 100 100" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">${gridMarkup(id, o)}</svg>`;
}
