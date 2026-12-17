// Brand guideline pages (1280x720 SVG). Every page has several layout variants;
// a seed picks one per page, so each shuffle gives a different guide.

import { boardSwatches, luminance, readableOn, type BrandLogo, type BrandTheme } from "@/components/dashboard/bentoLogo";

export const PAGE_W = 1280;
export const PAGE_H = 720;
export const PAGE_COUNT = 10;
const FONT = '"Sora", "Inter", Helvetica, Arial, sans-serif';

export interface GuideContext {
  logo: BrandLogo;
  theme: BrandTheme;
  brandName: string;
  dark: boolean;
  constructionSrc: string | null;
  sketchSrc: string | null;
}

export function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const f = (n: number) => Math.round(n * 100) / 100;

const rect = (x: number, y: number, w: number, h: number, fill: string, rx = 0, extra = "") =>
  `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${rx}" fill="${fill}" ${extra}/>`;
const text = (x: number, y: number, s: string, size: number, fill: string, weight = 400, extra = "") =>
  `<text x="${f(x)}" y="${f(y)}" font-family='${FONT}' font-size="${f(size)}" font-weight="${weight}" fill="${fill}" ${extra}>${esc(s)}</text>`;
const img = (src: string, x: number, y: number, w: number, h: number, filter = "", extra = "") =>
  `<image href="${esc(src)}" x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" preserveAspectRatio="xMidYMid meet"${filter ? ` filter="url(#${filter})"` : ""} ${extra}/>`;

const DEFS = `<defs>
<filter id="wht" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0"/></filter>
<filter id="blk" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"/></filter>
</defs>`;

interface Pal { bg: string; panel: string; ink: string; mute: string; line: string; accent: string }

function palette(c: GuideContext): Pal {
  const { theme, dark } = c;
  const deep = luminance(theme.dark) < 0.1 ? theme.dark : "#0F1115";
  return dark
    ? { bg: deep, panel: "#171A21", ink: "#FFFFFF", mute: "#8A90A0", line: "#2A2F3A", accent: theme.primary }
    : { bg: "#F5F4F0", panel: "#FFFFFF", ink: deep, mute: "#6B7080", line: "#DADCE2", accent: theme.primary };
}

const chrome = (c: GuideContext, p: Pal, n: number, title: string) =>
  rect(0, 0, PAGE_W, PAGE_H, p.bg) +
  text(64, 56, c.brandName.toUpperCase(), 12, p.mute, 600, 'letter-spacing="2"') +
  text(PAGE_W - 64, 56, `${String(n).padStart(2, "0")} / ${PAGE_COUNT}`, 12, p.mute, 500, 'text-anchor="end"') +
  rect(64, 72, PAGE_W - 128, 1, p.line) +
  text(64, 128, title, 34, p.ink, 700, 'letter-spacing="-0.8"');

const logoOn = (c: GuideContext, bg: string) => (luminance(bg) < 0.45 ? "wht" : "");

type Page = (c: GuideContext, p: Pal, v: number) => string;

const cover: Page = (c, p, v) => {
  const L = c.logo.full ?? c.logo.src;
  if (v === 0)
    return rect(0, 0, PAGE_W, PAGE_H, p.bg) + img(L, 560, 190, 160, 160, logoOn(c, p.bg)) +
      text(640, 430, c.brandName, 64, p.ink, 700, 'text-anchor="middle" letter-spacing="-2"') +
      text(640, 480, "Brand Guidelines", 20, p.mute, 500, 'text-anchor="middle"');
  if (v === 1)
    return rect(0, 0, PAGE_W, PAGE_H, p.bg) + rect(PAGE_W - 120, 0, 120, PAGE_H, p.accent) +
      img(L, 72, 72, 72, 72, logoOn(c, p.bg)) +
      text(72, 520, "Brand", 96, p.ink, 700, 'letter-spacing="-3"') + text(72, 616, "Guidelines", 96, p.ink, 300, 'letter-spacing="-3"') +
      text(72, 664, `${c.brandName} · ${new Date().getFullYear()}`, 16, p.mute, 500);
  return rect(0, 0, PAGE_W / 2, PAGE_H, c.theme.primary) + rect(PAGE_W / 2, 0, PAGE_W / 2, PAGE_H, p.bg) +
    img(L, 200, 200, 280, 280, logoOn(c, c.theme.primary)) +
    text(720, 340, c.brandName, 56, p.ink, 700, 'letter-spacing="-1.5"') + text(720, 390, "Brand Guidelines", 20, p.mute, 500) + rect(720, 420, 64, 4, p.accent);
};

const primaryLogo: Page = (c, p, v) => {
  const L = c.logo.full ?? c.logo.src;
  const head = chrome(c, p, 2, "Primary logo");
  if (v === 0)
    return head + rect(64, 160, PAGE_W - 128, 500, p.panel, 20, `stroke="${p.line}"`) +
      img(L, 490, 230, 300, 300, logoOn(c, p.panel)) + text(640, 610, "The primary mark. Use it wherever space allows.", 15, p.mute, 400, 'text-anchor="middle"');
  if (v === 1)
    return head + rect(64, 160, 700, 500, p.panel, 20, `stroke="${p.line}"`) + img(L, 214, 260, 400, 300, logoOn(c, p.panel)) +
      text(820, 220, "Logo", 22, p.ink, 600) + text(820, 256, "Our mark is the clearest expression", 15, p.mute) + text(820, 280, "of who we are. Keep it intact,", 15, p.mute) + text(820, 304, "uncluttered and legible.", 15, p.mute);
  return head + rect(64, 160, PAGE_W - 128, 500, c.theme.primary, 20) + img(L, 520, 250, 240, 240, logoOn(c, c.theme.primary)) +
    text(96, 630, "Primary mark on brand colour", 14, readableOn(c.theme.primary), 500, 'opacity="0.8"');
};

const construction: Page = (c, p, v) => {
  const head = chrome(c, p, 3, "Construction");
  const src = c.constructionSrc ?? c.logo.src;
  const note = (x: number) => text(x, 250, "Built on a precise grid of", 15, p.mute) + text(x, 274, "circles, angles and anchors so it", 15, p.mute) + text(x, 298, "scales cleanly at any size.", 15, p.mute);
  if (v === 0) return head + rect(64, 160, 760, 500, "#FFFFFF", 20) + img(src, 94, 180, 700, 460) + note(870);
  if (v === 1) return head + note(64) + rect(520, 160, 696, 500, "#FFFFFF", 20) + img(src, 540, 180, 656, 460);
  return head + rect(64, 160, PAGE_W - 128, 500, "#FFFFFF", 20) + img(src, 94, 180, 1092, 460);
};

const variations: Page = (c, p, v) => {
  const L = c.logo.full ?? c.logo.src;
  const head = chrome(c, p, 4, "Logo variations");
  const tiles: [string, string, string, string][] = [
    ["Full colour", "#FFFFFF", "", ""],
    ["Reversed", c.theme.dark, "wht", ""],
    ["On brand", c.theme.primary, c.theme.primary && luminance(c.theme.primary) < 0.45 ? "wht" : "", ""],
    ["Mono", "#E6E7EB", "blk", ""],
  ];
  const cell = (i: number, x: number, y: number, w: number, h: number) => {
    const [label, bg, filt] = tiles[i];
    const s = Math.min(w, h) * 0.5;
    return rect(x, y, w, h, bg, 16, `stroke="${p.line}"`) + img(L, x + (w - s) / 2, y + (h - s) / 2 - 8, s, s, filt) +
      text(x + 16, y + h - 16, label, 12, readableOn(bg), 500, 'opacity="0.7"');
  };
  if (v === 0) return head + cell(0, 64, 160, 570, 240) + cell(1, 646, 160, 570, 240) + cell(2, 64, 412, 570, 248) + cell(3, 646, 412, 570, 248);
  if (v === 1) return head + [0, 1, 2, 3].map((i) => cell(i, 64 + i * 297, 160, 285, 500)).join("");
  return head + cell(0, 64, 160, 760, 500) + cell(1, 836, 160, 380, 160) + cell(2, 836, 332, 380, 160) + cell(3, 836, 504, 380, 156);
};

const colors: Page = (c, p, v) => {
  const head = chrome(c, p, 5, "Colour palette");
  const sw = boardSwatches(c.logo, c.theme);
  const extra = c.logo.colors.filter((x) => !sw.some((s) => s.hex === x)).slice(0, 2).map((hex, i) => ({ hex, name: `Support ${i + 1}` }));
  const all = [...sw, ...extra];
  const label = (s: { hex: string; name: string }, x: number, y: number) =>
    text(x, y, s.name, 15, readableOn(s.hex), 600) + text(x, y + 22, s.hex, 13, readableOn(s.hex), 500, 'opacity="0.75"');
  if (v === 0) {
    const w = (PAGE_W - 128 - (all.length - 1) * 12) / all.length;
    return head + all.map((s, i) => rect(64 + i * (w + 12), 160, w, 500, s.hex, 16, `stroke="${p.line}"`) + label(s, 64 + i * (w + 12) + 24, 610)).join("");
  }
  if (v === 1) {
    const [a, ...rest] = all;
    const rh = (500 - (rest.length - 1) * 12) / Math.max(rest.length, 1);
    return head + rect(64, 160, 700, 500, a.hex, 20, `stroke="${p.line}"`) + label(a, 96, 610) +
      rest.map((s, i) => rect(776, 160 + i * (rh + 12), 440, rh, s.hex, 16, `stroke="${p.line}"`) + label(s, 800, 160 + i * (rh + 12) + rh - 44)).join("");
  }
  const r = 110;
  return head + all.map((s, i) => {
    const cx = 64 + r + i * ((PAGE_W - 128 - r * 2) / Math.max(all.length - 1, 1));
    return `<circle cx="${f(cx)}" cy="360" r="${r}" fill="${s.hex}" stroke="${p.line}"/>` + text(cx, 530, s.name, 15, p.ink, 600, 'text-anchor="middle"') + text(cx, 554, s.hex, 13, p.mute, 500, 'text-anchor="middle"');
  }).join("");
};

const typography: Page = (c, p, v) => {
  const head = chrome(c, p, 6, "Typography");
  const specimen = (x: number, y: number) =>
    text(x, y, "ABCDEFGHIJKLMNOPQRSTUVWXYZ", 20, p.ink, 600) + text(x, y + 34, "abcdefghijklmnopqrstuvwxyz", 20, p.ink, 400, 'opacity="0.8"') + text(x, y + 68, "0123456789 !?&@#%", 20, p.ink, 400, 'opacity="0.8"');
  if (v === 0) return head + rect(64, 160, 520, 500, p.panel, 20, `stroke="${p.line}"`) + text(110, 470, "Aa", 280, p.ink, 700, 'letter-spacing="-8"') + text(110, 590, "Sora", 22, p.ink, 600) + specimen(640, 250) + text(640, 400, "Display  700 / 56 / -2%", 15, p.mute) + text(640, 430, "Heading  600 / 28 / -1%", 15, p.mute) + text(640, 460, "Body  400 / 16 / 0%", 15, p.mute);
  if (v === 1) return head + text(64, 430, "Aa", 300, p.ink, 700, 'letter-spacing="-10"') + text(64, 560, "Sora · Bold, Medium, Regular", 20, p.mute, 500) + specimen(640, 300);
  return head + rect(64, 160, PAGE_W - 128, 500, p.panel, 20, `stroke="${p.line}"`) + text(100, 340, c.brandName, 120, p.ink, 700, 'letter-spacing="-4"') + text(100, 400, "Sora Bold 700", 18, p.mute, 500) + specimen(100, 500);
};

const icons: Page = (c, p, v) => {
  const L = c.logo.icon ?? c.logo.src;
  const head = chrome(c, p, 7, "App icon");
  const tile = (x: number, y: number, s: number, bg: string, wht: boolean, r = 0.224) =>
    rect(x, y, s, s, bg, s * r) + img(L, x + s * 0.2, y + s * 0.2, s * 0.6, s * 0.6, wht ? "wht" : "");
  const brandWht = luminance(c.theme.primary) < 0.6;
  if (v === 0) return head + rect(64, 160, PAGE_W - 128, 500, p.panel, 20, `stroke="${p.line}"`) + tile(180, 270, 260, c.theme.primary, brandWht) + tile(500, 270, 260, c.theme.dark, true) + tile(820, 270, 260, "#FFFFFF", false) +
    text(180, 600, "Brand", 14, p.mute, 500) + text(500, 600, "Dark", 14, p.mute, 500) + text(820, 600, "Light", 14, p.mute, 500);
  if (v === 1) return head + tile(64, 170, 440, c.theme.primary, brandWht) + [128, 96, 64, 48, 32].map((s, i) => tile(560 + [0, 160, 290, 380, 450][i], 170, s, i % 2 ? c.theme.dark : c.theme.primary, true)).join("") + text(560, 420, "Scales from 128 px down to 32 px", 15, p.mute);
  return head + rect(64, 160, PAGE_W - 128, 500, c.theme.primary, 20) + [0, 1, 2, 3].map((i) => `<circle cx="${220 + i * 280}" cy="410" r="${[120, 90, 60, 40][i]}" fill="${i % 2 ? "#FFFFFF" : c.theme.dark}"/>` + img(L, 220 + i * 280 - [120, 90, 60, 40][i] * 0.6, 410 - [120, 90, 60, 40][i] * 0.6, [120, 90, 60, 40][i] * 1.2, [120, 90, 60, 40][i] * 1.2, i % 2 ? "" : "wht")).join("");
};

const patternPage: Page = (c, p, v) => {
  const L = c.logo.icon ?? c.logo.src;
  const head = chrome(c, p, 8, "Brand pattern");
  const wht = luminance(c.theme.primary) < 0.6 ? "wht" : "";
  const tile = (id: string, s: number, half: boolean) =>
    `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${s * 2}" height="${s}">${img(L, s * 0.25, s * 0.25, s * 0.5, s * 0.5, wht)}${half ? img(L, s * 1.25, -s * 0.25, s * 0.5, s * 0.5, wht) + img(L, s * 1.25, s * 0.75, s * 0.5, s * 0.5, wht) : img(L, s * 1.25, s * 0.25, s * 0.5, s * 0.5, wht)}</pattern>`;
  if (v === 0) return head + `<defs>${tile("pt", 110, true)}</defs>` + rect(64, 160, PAGE_W - 128, 500, c.theme.primary, 20) + rect(64, 160, PAGE_W - 128, 500, "url(#pt)", 20);
  if (v === 1) return head + `<defs>${tile("pt", 90, false)}</defs>` + rect(64, 160, 760, 500, c.theme.primary, 20) + rect(64, 160, 760, 500, "url(#pt)", 20) + rect(850, 160, 366, 500, c.theme.dark, 20) + img(L, 933, 320, 200, 200, "wht");
  return head + `<defs>${tile("pt", 140, true)}</defs>` + rect(64, 160, PAGE_W - 128, 500, c.theme.dark, 20) + rect(64, 160, PAGE_W - 128, 500, "url(#pt)", 20, 'opacity="0.35"') + rect(480, 300, 320, 220, c.theme.primary, 16) + img(L, 560, 330, 160, 160, wht);
};

const usage: Page = (c, p, v) => {
  const L = c.logo.full ?? c.logo.src;
  const head = chrome(c, p, 9, v === 1 ? "Misuse" : "Clearspace & minimum size");
  if (v === 0 || v === 2) {
    return head + rect(64, 160, 640, 500, p.panel, 20, `stroke="${p.line}"`) + rect(204, 250, 360, 360, "none", 0, `stroke="${c.theme.primary}" stroke-dasharray="6 6"`) + img(L, 264, 310, 240, 240, logoOn(c, p.panel)) + text(214, 242, "x", 14, c.theme.primary, 600) +
      text(740, 220, "Clearspace", 22, p.ink, 600) + text(740, 256, "Keep a margin of x (¼ of the logo", 15, p.mute) + text(740, 280, "height) free on every side.", 15, p.mute) +
      text(740, 360, "Minimum size", 22, p.ink, 600) + img(L, 740, 390, 48, 48, logoOn(c, p.bg)) + img(L, 810, 400, 32, 32, logoOn(c, p.bg)) + text(740, 470, "Digital 32 px · Print 10 mm", 15, p.mute);
  }
  const bad = ["Don't stretch", "Don't rotate", "Don't recolour", "Don't add effects"];
  return head + bad.map((label, i) => {
    const bx = 64 + i * 297;
    const flt = logoOn(c, p.panel);
    const inner = i === 0
      ? `<image href="${esc(L)}" x="${bx + 30}" y="300" width="225" height="110" preserveAspectRatio="none"${flt ? ` filter="url(#${flt})"` : ""}/>`
      : img(L, bx + 42, 270, 200, 200, flt, i === 1 ? `transform="rotate(25 ${bx + 142} 370)"` : i === 2 ? 'opacity="0.35"' : 'style="filter:drop-shadow(8px 8px 6px rgba(0,0,0,.5))"');
    return rect(bx, 160, 285, 400, p.panel, 16, `stroke="${p.line}"`) + inner + text(bx + 16, 600, label, 14, p.ink, 600) + rect(bx + 245, 176, 24, 24, "#E5484D", 12) + text(bx + 257, 193, "×", 16, "#FFFFFF", 700, 'text-anchor="middle"');
  }).join("");
};

const closing: Page = (c, p, v) => {
  const L = c.logo.full ?? c.logo.src;
  if (v === 0) return rect(0, 0, PAGE_W, PAGE_H, c.theme.primary) + img(L, 560, 220, 160, 160, logoOn(c, c.theme.primary)) + text(640, 450, "Thank you", 56, readableOn(c.theme.primary), 700, 'text-anchor="middle" letter-spacing="-1.5"') + text(640, 490, c.brandName, 18, readableOn(c.theme.primary), 500, 'text-anchor="middle" opacity="0.8"');
  if (v === 1) return rect(0, 0, PAGE_W, PAGE_H, p.bg) + text(80, 380, "Thank", 140, p.ink, 700, 'letter-spacing="-5"') + text(80, 520, "you.", 140, c.theme.primary, 700, 'letter-spacing="-5"') + img(L, 1040, 80, 120, 120, logoOn(c, p.bg));
  return rect(0, 0, PAGE_W, PAGE_H, p.bg) + rect(0, PAGE_H - 12, PAGE_W, 12, p.accent) + img(L, 600, 250, 80, 80, logoOn(c, p.bg)) + text(640, 400, c.brandName, 30, p.ink, 700, 'text-anchor="middle"') + text(640, 436, "Brand Guidelines", 15, p.mute, 500, 'text-anchor="middle"');
};

const PAGES: { page: Page; variants: number }[] = [
  { page: cover, variants: 3 },
  { page: primaryLogo, variants: 3 },
  { page: construction, variants: 3 },
  { page: variations, variants: 3 },
  { page: colors, variants: 3 },
  { page: typography, variants: 3 },
  { page: icons, variants: 3 },
  { page: patternPage, variants: 3 },
  { page: usage, variants: 2 },
  { page: closing, variants: 3 },
];

/** Returns one full SVG string per page; seed decides the layout variant of each. */
export function buildGuidePages(ctx: GuideContext, seed: number): string[] {
  const rnd = makeRng(seed);
  const pal = palette(ctx);
  return PAGES.map(({ page, variants }) => {
    const v = Math.floor(rnd() * variants);
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${PAGE_W} ${PAGE_H}" width="${PAGE_W}" height="${PAGE_H}">${DEFS}${page(ctx, pal, v)}</svg>`;
  });
}
