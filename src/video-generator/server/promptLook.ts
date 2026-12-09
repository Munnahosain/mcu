import type { BackdropArchetype, ProceduralParams } from '../src/types/studio';

/**
 * Prompt-driven look used when the AI planner is unavailable. It keeps the result tied to what the
 * user typed (subject, colors, mood) so two different prompts never fall back to the same video.
 */
export interface PromptLook {
  archetype: BackdropArchetype;
  palette: [string, string, string, string, string];
  bgPrimary: string;
  bgSecondary: string;
  camera: ProceduralParams['cameraDrift'];
  glow: number;
  density: number;
  frequency: number;
  grain: number;
  matched: string[];
}

const ARCHETYPE_RULES: Array<{ archetype: BackdropArchetype; words: RegExp; camera: ProceduralParams['cameraDrift']; frequency: number }> = [
  { archetype: 'ocean_caustics', words: /\b(ocean|sea|water|wave|waves|underwater|caustic|lagoon|aqua|river|rain|pool|surf)\b/i, camera: 'parallax_float', frequency: 1.1 },
  { archetype: 'aurora_mesh', words: /\b(aurora|northern lights|borealis|polar|sky ribbons?|arctic)\b/i, camera: 'slow_push', frequency: 0.9 },
  { archetype: 'smoke_plumes', words: /\b(smoke|fog|mist|cloud|clouds|steam|haze|vapor|incense|dust)\b/i, camera: 'micro_drift', frequency: 0.8 },
  { archetype: 'silk_waves', words: /\b(silk|satin|fabric|cloth|gold|golden|luxury|elegant|velvet|curtain|drape)\b/i, camera: 'gentle_orbit', frequency: 1.0 },
  { archetype: 'harmonic_ribbons', words: /\b(ribbon|ribbons|audio|sound|music|equalizer|flow|stream|neon lines?|data)\b/i, camera: 'gentle_orbit', frequency: 1.4 },
  { archetype: 'geometric_prism', words: /\b(prism|crystal|glass|diamond|geometry|geometric|facet|refraction|ice)\b/i, camera: 'slow_push', frequency: 1.2 },
  { archetype: 'architectural_monoliths', words: /\b(architect|architecture|building|monolith|tower|skyscraper|city|futuristic|brutalist|concrete)\b/i, camera: 'slow_push', frequency: 0.9 },
  { archetype: 'bokeh_particles', words: /\b(bokeh|lights?|sparkle|glitter|particles?|fireflies|stars?|confetti|celebration|festive)\b/i, camera: 'parallax_float', frequency: 1.0 },
  { archetype: 'liquid_chrome', words: /\b(chrome|metal|metallic|mercury|liquid|silver|steel|molten)\b/i, camera: 'micro_drift', frequency: 1.0 },
  { archetype: 'volumetric_nebula', words: /\b(nebula|space|galaxy|cosmic|universe|cosmos|stardust|planet)\b/i, camera: 'slow_push', frequency: 1.0 },
];

const COLOR_RULES: Array<{ words: RegExp; palette: [string, string, string, string, string]; bg: [string, string] }> = [
  { words: /\b(teal|turquoise|cyan|aqua)\b/i, palette: ['#14B8A6', '#22D3EE', '#5EEAD4', '#0EA5E9', '#ECFEFF'], bg: ['#031B1F', '#0B3A40'] },
  { words: /\b(gold|golden|amber|yellow)\b/i, palette: ['#F59E0B', '#FCD34D', '#FDE68A', '#B45309', '#FFFBEB'], bg: ['#1A1204', '#3B2A0B'] },
  { words: /\b(red|crimson|ruby|scarlet|fire|lava)\b/i, palette: ['#EF4444', '#F97316', '#FCA5A5', '#B91C1C', '#FFF1F2'], bg: ['#1A0505', '#3F0D0D'] },
  { words: /\b(pink|magenta|rose|fuchsia|sunset)\b/i, palette: ['#EC4899', '#F472B6', '#FDA4AF', '#BE185D', '#FFF1F2'], bg: ['#1F0615', '#4A1030'] },
  { words: /\b(purple|violet|lavender|indigo|nebula)\b/i, palette: ['#8B5CF6', '#A78BFA', '#C4B5FD', '#6D28D9', '#F5F3FF'], bg: ['#0F0820', '#2A1458'] },
  { words: /\b(blue|navy|azure|sapphire|ocean|sea)\b/i, palette: ['#3B82F6', '#60A5FA', '#93C5FD', '#1D4ED8', '#EFF6FF'], bg: ['#050E24', '#0F2A5C'] },
  { words: /\b(green|emerald|forest|jade|mint|nature|aurora)\b/i, palette: ['#10B981', '#34D399', '#A7F3D0', '#047857', '#ECFDF5'], bg: ['#03150F', '#0B3A2A'] },
  { words: /\b(orange|copper|bronze|sunrise|warm)\b/i, palette: ['#F97316', '#FB923C', '#FDBA74', '#C2410C', '#FFF7ED'], bg: ['#1C0B03', '#472011'] },
  { words: /\b(silver|white|minimal|clean|ice|snow|pearl)\b/i, palette: ['#CBD5E1', '#E2E8F0', '#94A3B8', '#64748B', '#FFFFFF'], bg: ['#0B1220', '#1E293B'] },
  { words: /\b(black|dark|obsidian|night|noir)\b/i, palette: ['#64748B', '#94A3B8', '#38BDF8', '#A78BFA', '#E2E8F0'], bg: ['#020308', '#0B0F1E'] },
];

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shiftHue(hex: string, degrees: number): string {
  const n = parseInt(hex.slice(1), 16);
  let r = ((n >> 16) & 255) / 255;
  let g = ((n >> 8) & 255) / 255;
  let b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  h = (h + degrees / 360 + 1) % 1;
  const hue = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  if (s === 0) r = g = b = l;
  else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue(p, q, h + 1 / 3);
    g = hue(p, q, h);
    b = hue(p, q, h - 1 / 3);
  }
  const to = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`.toUpperCase();
}

export function inferLookFromPrompt(prompt: string): PromptLook {
  const text = prompt.toLowerCase();
  const hash = hashString(text.trim() || 'default');
  const matched: string[] = [];

  const archetypeRule = ARCHETYPE_RULES.find((rule) => rule.words.test(text));
  const archetypes = ARCHETYPE_RULES.map((r) => r.archetype);
  const archetype = archetypeRule?.archetype ?? archetypes[hash % archetypes.length];
  if (archetypeRule) matched.push(archetype.replace(/_/g, ' '));

  const colorRule = COLOR_RULES.find((rule) => rule.words.test(text));
  const hueSeed = (hash >>> 8) % 360;
  let palette: PromptLook['palette'];
  let bg: [string, string];
  if (colorRule) {
    palette = colorRule.palette;
    bg = colorRule.bg;
    matched.push('color words');
  } else {
    // No color word in the prompt: pick a hue from the prompt text itself.
    const base = ['#2DD4BF', '#6366F1', '#F59E0B', '#EC4899', '#22C55E'];
    palette = base.map((c) => shiftHue(c, hueSeed)) as PromptLook['palette'];
    bg = [shiftHue('#050A14', hueSeed), shiftHue('#13203A', hueSeed)];
  }

  const calm = /\b(calm|soft|slow|gentle|serene|peaceful|minimal|quiet)\b/i.test(text);
  const energetic = /\b(fast|energetic|dynamic|intense|vibrant|explosive|storm|powerful)\b/i.test(text);
  return {
    archetype,
    palette,
    bgPrimary: bg[0],
    bgSecondary: bg[1],
    camera: archetypeRule?.camera ?? 'slow_push',
    glow: calm ? 0.4 : energetic ? 0.95 : 0.65,
    density: calm ? 45 : energetic ? 140 : 85,
    frequency: (archetypeRule?.frequency ?? 1) * (energetic ? 1.35 : calm ? 0.8 : 1),
    grain: 0.03 + ((hash >>> 4) % 5) * 0.006,
    matched,
  };
}
