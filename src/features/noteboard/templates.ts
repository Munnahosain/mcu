// Ready-made starting points. Positions are on a 1200 × 660 sheet and are fitted to the screen.
import { uid, type Item, type ItemKind, type Light, type Page } from "./storage";

export const BACKGROUNDS: { id: string; name: string; dark?: boolean }[] = [
  { id: "paper", name: "Grey paper" },
  { id: "white", name: "Sketch paper" },
  { id: "kraft", name: "Kraft" },
  { id: "cork", name: "Cork board" },
  { id: "mat", name: "Cutting mat", dark: true },
  { id: "chalk", name: "Chalkboard", dark: true },
  { id: "concrete", name: "Dark concrete", dark: true },
  { id: "blueprint", name: "Blueprint", dark: true },
  { id: "desk", name: "Wooden desk", dark: true },
  { id: "theme", name: "App theme" },
];

export const make = (kind: ItemKind, x: number, y: number, extra: Partial<Item> = {}): Item => ({ id: uid(), kind, x, y, r: 0, s: 1, color: kind === "note" ? "#ffe680" : kind === "tag" ? "#c73a32" : kind === "text" ? "#1f2430" : "#fffdf6", text: "", ...extra });

const sticker = (name: string, x: number, y: number, s = 0.8, r = 0) => make("sticker", x, y, { sticker: name, s, r });
const words = (text: string, x: number, y: number, extra: Partial<Item> = {}) => make("text", x, y, { text, style: "hand", ...extra });

export const TEMPLATES: { id: string; name: string; bg: string; items: (name: string) => Item[]; links?: [number, number][]; light?: Light }[] = [
  { id: "portfolio", name: "Portfolio collage", bg: "paper", items: (name) => [
    words("PORT", 600, 250, { style: "cutout", s: 2.3, r: -3 }),
    words("FOLIO", 615, 365, { style: "cutout", s: 2.3, r: 2 }),
    words(name, 610, 150, { style: "label", color: "#1f2430", r: -2 }),
    make("note", 205, 290, { text: "Creative ideas,\nreal impact", s: 0.8, r: -7, attach: "pin" }),
    make("note", 1005, 385, { text: "Turning concepts into visuals", s: 0.8, r: 6, attach: "pin" }),
    make("paper", 990, 170, { text: "Communication design\nposter · banner\nsocial · brochure", s: 0.8, r: 4, attach: "tape" }),
    words("Print design\nmagazines · books · packaging", 215, 90, { r: -2 }),
    words("UI / UX design\napp · website · wireframe", 250, 555, { r: -3 }),
    words("About me\ndouble-click to write", 950, 560, { r: 2 }),
    sticker("curl", 355, 165, 0.8, 190), sticker("dashArrow", 835, 505, 0.9, 40), sticker("plane", 420, 90, 0.9, -8),
    sticker("crown", 790, 175, 0.7, 10), sticker("splat", 320, 440, 0.9), sticker("bulb", 800, 450, 0.8, -8),
  ] },
  { id: "creative", name: "Creative block", bg: "mat", items: (name) => [
    words("Creative", 495, 235, { style: "label", color: "#6b4226", s: 2.1, r: -9 }),
    words("block", 735, 310, { style: "label", color: "#f5d312", s: 2.1, r: -2 }),
    words("watchlist", 560, 405, { style: "label", color: "#fdfcf6", s: 2.1, r: 3 }),
    words("the videos I keep coming back to", 500, 490, { color: "#ffffff", r: 1 }),
    words(`@${name.toLowerCase().replace(/\s+/g, "")}`, 385, 130, { style: "label", color: "#f5d312", s: 0.75, r: -2 }),
    sticker("play", 700, 130, 1.1, -6), sticker("windows", 885, 155, 0.9, -4), sticker("cursor", 885, 400, 0.6, -20),
    sticker("chat", 790, 450, 0.6, 6), sticker("paperStar", 190, 500, 0.9, 12), sticker("binder", 110, 590, 1, -30),
    sticker("pencilArt", 1045, 265, 1.2, 8), sticker("star", 640, 155, 0.3, 10), sticker("star", 270, 340, 0.25, -8),
    make("note", 1020, 530, { text: "What to make next?", color: "#fffdf6", s: 0.85, r: 5, attach: "tape" }),
  ] },
  { id: "profile", name: "Profile sheet", bg: "white", items: (name) => [
    words("PORTFOLIO", 600, 85, { style: "cutout", s: 1.8, r: -1 }),
    words(name, 600, 175, { style: "label", color: "#3b2f8f", r: -1 }),
    make("paper", 290, 335, { text: "About me\nHello! Write who you are and what you love to make.", s: 1.05, r: -1, attach: "tape" }),
    make("note", 600, 340, { text: "Software\n• \n• \n• ", color: "#c9f2c0", r: 2, attach: "pin" }),
    make("note", 850, 330, { text: "Contact\nemail\nphone\nwebsite", color: "#bfe3ff", r: -2, attach: "pin" }),
    words("Selected work — drop your pictures here", 600, 500, { style: "label", color: "#3b2f8f" }),
    words("1", 250, 575, { style: "brush", color: "#3b2f8f", s: 1.8 }), words("2", 425, 575, { style: "brush", color: "#d6362b", s: 1.8 }),
    words("3", 600, 575, { style: "brush", color: "#1d9a55", s: 1.8 }), words("4", 775, 575, { style: "brush", color: "#f59e0b", s: 1.8 }),
    words("5", 950, 575, { style: "brush", color: "#2563eb", s: 1.8 }),
    sticker("plane", 930, 90, 1), sticker("sparkle", 270, 100, 0.7), sticker("smile", 1040, 250, 0.5, 8), sticker("underline", 600, 215, 1.2),
  ] },
  { id: "desk", name: "My desk", bg: "desk", light: "window", items: (name) => [
    make("paper", 600, 300, { text: "Today I will make…\n\n• \n• \n• ", s: 1.25, r: -2, attach: "tape" }),
    words(`${name}'s desk`, 600, 80, { style: "label", color: "#fdfcf6", r: -2 }),
    sticker("mug", 260, 190, 1.7, 15), sticker("keyboard", 590, 525, 3.6, -2), sticker("mouse", 880, 530, 1.5, 8),
    sticker("headphones", 960, 200, 2, 18), sticker("succulent", 140, 500, 1.6), sticker("pencil", 345, 360, 1.8, -20),
    sticker("glasses", 300, 525, 1.4, -10), sticker("phone", 1080, 420, 1.8, 12),
    make("note", 880, 340, { text: "Stay curious", s: 0.75, r: 7, attach: "tape" }),
  ] },
  { id: "ideas", name: "Idea wall", bg: "cork", links: [[1, 2], [2, 3], [3, 4]], items: () => [
    make("tag", 600, 85, { text: "THIS WEEK", r: -2, attach: "pin" }),
    make("note", 260, 270, { text: "To do", r: -4, attach: "pin" }), make("note", 485, 290, { text: "Doing", color: "#bfe3ff", r: 3, attach: "pin" }),
    make("note", 710, 270, { text: "Done ✓", color: "#c9f2c0", r: -2, attach: "pin" }), make("note", 935, 290, { text: "Someday", color: "#ffc4d6", r: 4, attach: "pin" }),
    make("paper", 420, 500, { text: "Ideas…\nআমার আইডিয়া এখানে", r: -2, attach: "tape" }),
    sticker("idea", 760, 500, 1.3, -5), sticker("coffee", 950, 520, 1.4), sticker("arrow", 590, 180, 0.8, -10),
  ] },
  { id: "blank", name: "Empty board", bg: "paper", items: () => [] },
];

/** A new page from a template, shrunk or grown to sit in the middle of a w × h screen. */
export function pageFrom(id: string, userName: string, w: number, h: number): Page {
  const template = TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
  const k = Math.min(1.25, Math.max(0.35, Math.min(w / 1200, h / 660)));
  const items = template.items(userName || "My name").map((i) => ({ ...i, x: Math.round(w / 2 + (i.x - 600) * k), y: Math.round(h / 2 + (i.y - 330) * k), s: Math.round(i.s * k * 100) / 100 }));
  const links = template.links?.map(([a, b]) => ({ id: uid(), a: items[a].id, b: items[b].id, color: "#c73a32" }));
  return { id: uid(), name: template.name, bg: template.bg, light: template.light, links, items, strokes: [] };
}
