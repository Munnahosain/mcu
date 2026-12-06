// Chooses a colour palette and a visual style for a prompt, so results look designed and differ from run to run.
// Pure functions only: the server uses it to brief the AI, tests can call it directly.

export type Palette = { id: string; name: string; moods: string[]; dark: boolean; bg: string; surface: string; primary: string; accent: string; text: string };
export type Archetype = { id: string; name: string; brief: string };
export type Direction = { archetype: Archetype; palette: Palette | null; brief: string };

const P = (id: string, name: string, moods: string, dark: boolean, bg: string, surface: string, primary: string, accent: string, text: string): Palette =>
  ({ id, name, moods: moods.split(' '), dark, bg, surface, primary, accent, text });

export const PALETTES: Palette[] = [
  P('midnight-tech', 'Midnight tech', 'tech ai data digital cyber software code app future robot', true, '#0b1020', '#151c33', '#4f8cff', '#22e3c4', '#eef2ff'),
  P('electric-violet', 'Electric violet', 'music party night club neon game esports energy', true, '#120a24', '#1d1238', '#8b5cf6', '#f472b6', '#f5f0ff'),
  P('ember', 'Ember', 'fire energy sport power action strong fitness burn', true, '#150b08', '#27140e', '#ff5a1f', '#ffc247', '#fff4ea'),
  P('ocean', 'Ocean', 'ocean sea water travel calm blue wave marine swim', false, '#eaf6fb', '#d3ecf6', '#0e7aa8', '#13c4b5', '#08273a'),
  P('forest', 'Forest', 'nature eco green plant organic garden environment forest sustainable', false, '#eef3e8', '#dbe7d0', '#2f7d4f', '#d9a441', '#122a1c'),
  P('sunrise', 'Sunrise', 'morning happy summer fun kids travel holiday sun warm', false, '#fff5e8', '#ffe6c7', '#ff7a45', '#ffb938', '#3a1d0c'),
  P('rose-studio', 'Rose studio', 'beauty fashion love wedding romantic skincare soft feminine', false, '#fff1f2', '#ffe0e4', '#d6336c', '#f59fb0', '#3b0f1f'),
  P('ink-gold', 'Ink and gold', 'luxury premium elegant jewelry brand exclusive vip gala', true, '#0c0c0e', '#17171b', '#d4a64a', '#f3e2b3', '#faf6ea'),
  P('clean-corporate', 'Clean corporate', 'business corporate finance bank report office professional presentation startup', false, '#f4f7fb', '#e4ebf5', '#1f5eff', '#00b8a9', '#0c1b33'),
  P('ivory-vermilion', 'Ivory and vermilion', 'minimal editorial typography poster title magazine art', false, '#f6f1e7', '#ebe3d2', '#e5391c', '#1b1b1b', '#1b1b1b'),
  P('mint-fresh', 'Fresh mint', 'health medical clean fresh water wellness food spa yoga', false, '#effaf5', '#d6f2e5', '#12a27a', '#4cc9f0', '#0b2a21'),
  P('candy-pop', 'Candy pop', 'kids cartoon playful pop colorful sale birthday fun toy', false, '#fff8e1', '#ffeaa7', '#ff3d81', '#2bb3ff', '#2b1740'),
  P('sunset-gradient', 'Sunset', 'sunset evening dream travel cinematic romantic vacation', true, '#1a0f2e', '#2b1745', '#ff6b6b', '#ffb86b', '#fff1e6'),
  P('arctic', 'Arctic', 'winter ice cold snow christmas frost clean', false, '#f0f7ff', '#dcebfb', '#3a7bd5', '#8ad7ff', '#0d2238'),
  P('earth', 'Earth tones', 'coffee craft handmade vintage retro rustic autumn bakery cafe', false, '#f3e9dc', '#e6d5bd', '#a0522d', '#d08c3b', '#2c1a10'),
  P('mono-signal', 'Mono signal', 'dark serious news documentary technology minimal', true, '#101112', '#1b1d1f', '#e8e8e8', '#ffb000', '#f4f4f4'),
  P('royal', 'Royal', 'islamic ramadan eid festival culture celebration religious heritage', true, '#071f1c', '#0e332e', '#1db08a', '#e2b84d', '#f3fbf7'),
  P('space', 'Deep space', 'space galaxy science universe planet astronomy star', true, '#05060f', '#0d1024', '#7c6cff', '#4de2ff', '#eef0ff'),
];

export const ARCHETYPES: Archetype[] = [
  { id: 'kinetic-type', name: 'Kinetic typography', brief: 'Large expressive type is the hero: words and letters slide, scale and mask in on a strong grid, with simple geometric accents punctuating the beats.' },
  { id: 'orbit-system', name: 'Orbit system', brief: 'A central focal object with rings and satellites orbiting on offset centres, fine guide lines, soft glow, and parallax between layers.' },
  { id: 'isometric-blocks', name: 'Isometric blocks', brief: 'Isometric solids assembling, stacking and rotating in clean steps, with long soft shadows and a flat, confident palette.' },
  { id: 'flow-ribbons', name: 'Flowing ribbons', brief: 'Layered silk-like SVG ribbons and contours drifting across the frame with gradient strokes, depth blur, and a gentle hero element riding on top.' },
  { id: 'glass-ui', name: 'Glass interface', brief: 'Translucent frosted cards and interface planes floating at different depths, subtle highlights and sweeping light, content revealing in sequence.' },
  { id: 'line-draw', name: 'Line drawing', brief: 'Subject drawn on with confident SVG strokes (path drawing), then filled with colour blocks, finishing on a clean held composition.' },
  { id: 'particle-field', name: 'Particle constellation', brief: 'Hundreds of small points that gather into the subject shape, connect with fine lines, pulse with light, and release again.' },
  { id: 'split-reveal', name: 'Split-screen reveal', brief: 'Bold two-zone layout with panels wiping and sliding apart, contrasting colour fields, and the subject emerging at the seam.' },
  { id: 'geometric-pattern', name: 'Geometric pattern', brief: 'A modular grid of shapes that transform in a rhythmic wave: scale, rotate and recolour with staggered timing, one intentional break in the pattern.' },
  { id: 'spotlight-stage', name: 'Spotlight stage', brief: 'Dark stage, volumetric light beams and a spotlight sweeping onto the hero subject, with floor reflection, dust in the light and a slow camera push.' },
  { id: 'infographic-build', name: 'Infographic build', brief: 'Data-style composition: counters rolling up, bars and rings filling, icons popping in, thin rules and labels aligning to a grid.' },
  { id: 'paper-collage', name: 'Paper collage', brief: 'Cut-paper shapes with subtle shadows and grain, stepping in stop-motion style at slightly uneven rhythm, layered into a tactile scene.' },
  { id: 'morph-blobs', name: 'Morphing organic forms', brief: 'Soft organic blobs morphing between shapes with gradient fills, grain, and slow breathing motion, with minimal crisp typography on top.' },
  { id: 'cinematic-parallax', name: 'Cinematic parallax', brief: 'A layered illustrated landscape or scene with strong depth: foreground, midground and background move at different speeds under a slow camera push and atmospheric haze.' },
];

const COLOR_WORDS = /\b(red|blue|green|yellow|orange|purple|violet|pink|black|white|gold|golden|silver|teal|cyan|magenta|brown|grey|gray|navy|maroon|turquoise|crimson|beige|#[0-9a-f]{3,6})\b|লাল|নীল|সবুজ|হলুদ|কমলা|বেগুনি|গোলাপি|কালো|সাদা|সোনালি|রুপালি/i;

const BANGLA_MOODS: Array<[RegExp, string]> = [
  [/রমজান|ঈদ|ইসলাম|মসজিদ|মাহে/, 'islamic ramadan eid'],
  [/প্রকৃতি|গাছ|সবুজ|বন|পরিবেশ/, 'nature forest eco'],
  [/সমুদ্র|নদী|পানি|সাগর/, 'ocean water'],
  [/প্রযুক্তি|কম্পিউটার|সফটওয়্যার|এআই/, 'tech ai software'],
  [/ব্যবসা|কোম্পানি|অফিস|ব্যাংক/, 'business corporate'],
  [/বিয়ে|প্রেম|ভালোবাসা|ফ্যাশন/, 'wedding love fashion'],
  [/শিশু|বাচ্চা|খেলনা|জন্মদিন/, 'kids birthday toy'],
  [/খাবার|কফি|চা|রেস্টুরেন্ট|কেক/, 'food coffee cafe'],
  [/খেলা|ফুটবল|ক্রিকেট|ফিটনেস/, 'sport fitness power'],
  [/মহাকাশ|গ্রহ|তারা/, 'space galaxy'],
  [/গান|সংগীত|পার্টি/, 'music party'],
];

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function toRgb(hex: string): [number, number, number] { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function toHex(r: number, g: number, b: number) { return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`; }
function rgbToHsl([r, g, b]: [number, number, number]): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360 / 360;
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t: number) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}
export function shiftHue(hex: string, degrees: number) { const [h, s, l] = rgbToHsl(toRgb(hex)); return toHex(...hslToRgb(h + degrees, s, l)); }
function luminance(hex: string) { const [r, g, b] = toRgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
export function contrast(a: string, b: string) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

export function detectMoods(prompt: string) {
  const extra = BANGLA_MOODS.filter(([pattern]) => pattern.test(prompt)).map(([, words]) => words).join(' ');
  return `${prompt} ${extra}`.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}

/** Palette that fits the topic; rotated slightly by seed so repeats do not share exact colours. */
const NICHE = new Set(['royal', 'arctic', 'candy-pop', 'earth', 'rose-studio', 'ember', 'space']);

export function pickPalette(prompt: string, seed: number, recent: string[] = []): Palette {
  const words = new Set(detectMoods(prompt));
  const random = rng(seed ^ 0x9e3779b9);
  const scored = PALETTES.map((palette) => ({ palette, score: palette.moods.filter((mood) => words.has(mood)).length * 3 + random() * 1.5 - (recent.includes(palette.id) ? 2 : 0) }));
  scored.sort((a, b) => b.score - a.score);
  // Topic-specific palettes (religious, kids, winter...) are only used when the prompt actually points to them.
  const matched = scored[0].score >= 3;
  const chosen = (matched ? scored[0] : scored.find((item) => !NICHE.has(item.palette.id)) || scored[0]).palette;
  // Small hue drift on the two colour roles, keeping text readable on the background.
  const drift = Math.round((random() - 0.5) * 36);
  const primary = shiftHue(chosen.primary, drift);
  const accent = shiftHue(chosen.accent, -drift / 2);
  const text = contrast(chosen.text, chosen.bg) >= 7 ? chosen.text : chosen.dark ? '#ffffff' : '#0b0b0b';
  return { ...chosen, primary, accent, text };
}

export function pickArchetype(seed: number, recent: string[] = []): Archetype {
  const pool = ARCHETYPES.filter((item) => !recent.slice(0, 6).includes(item.id));
  const list = pool.length ? pool : ARCHETYPES;
  return list[(seed >>> 3) % list.length];
}

export function pickDirection(prompt: string, seed: number, recent: { styles?: string[]; palettes?: string[] } = {}): Direction {
  const archetype = pickArchetype(seed, recent.styles);
  const namesColours = COLOR_WORDS.test(prompt);
  const palette = namesColours ? null : pickPalette(prompt, seed, recent.palettes);
  const paletteBrief = palette
    ? ` Colour system (${palette.name}; use these exact values as CSS variables on :root and nothing outside them except tints and shades of them): --bg ${palette.bg}; --surface ${palette.surface}; --primary ${palette.primary}; --accent ${palette.accent}; --text ${palette.text}. Background mostly --bg with --surface for panels, --primary for the hero, --accent for sparing highlights (about 10% of the area), --text for type. Gradients must stay within these hues.`
    : ' The request names its own colours: build a harmonious palette around them (one dominant, one supporting, one accent) with readable contrast.';
  return { archetype, palette, brief: `Visual style: ${archetype.name}. ${archetype.brief}${paletteBrief}` };
}
