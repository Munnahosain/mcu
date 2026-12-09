import type { AssetSummary, GenerationSettings, ProviderSlug } from '../src/types/studio';
import { callCodeLlmJson } from './proceduralGenerator';

/** Rejects code that could touch the page, the network, or hang the tab. */
export function validateSceneCode(code: string): void {
  if (code.length < 40) throw new Error('Scene code is too short.');
  if (code.length > 24_000) throw new Error('Scene code is too long.');
  const banned =
    /\b(window|document|fetch|XMLHttpRequest|WebSocket|eval|Function|localStorage|sessionStorage|indexedDB|cookie|import|require|process|globalThis|Worker|setTimeout|setInterval|requestAnimationFrame|constructor|prototype|__proto__|while|do)\b/;
  const bare = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const hit = bare.match(banned);
  if (hit) throw new Error(`Scene code uses a disallowed keyword: ${hit[0]}.`);
  if (/for\s*\(\s*;/.test(bare)) throw new Error('Scene code has an unbounded for loop.');
  new Function('ctx', 'w', 'h', 't', 'd', 'p', 'rand', 'noise', 'palette', 'shapes', code);
}

function extractCode(raw: string): string {
  let text = raw.trim();
  try {
    const parsed = JSON.parse(text) as { code?: unknown };
    if (typeof parsed.code === 'string') text = parsed.code;
  } catch {
    /* not JSON: treat as raw code */
  }
  return text.replace(/^```(?:js|javascript)?\s*/i, '').replace(/```\s*$/i, '').trim();
}

const API_DOC = `You write the animation as ONE JavaScript function BODY (no function wrapper, no markdown) that paints a single frame on a 2D canvas. It is called for every frame of the video.
Arguments available to you:
- ctx: CanvasRenderingContext2D (the full 2D API, gradients, paths, transforms, globalCompositeOperation, shadowBlur, filter-free)
- w, h: canvas size in pixels (design for any aspect ratio; use w and h, never fixed pixel numbers)
- t: time in seconds, d: total duration in seconds, p: progress = t / d (0..1)
- rand(): seeded random in [0,1). It restarts every frame, so call it in the SAME order each frame to get stable positions (e.g. create N particle seeds in a for loop at the top, then animate them with t).
- noise(x, y, z): smooth value noise in [-1,1]
- palette: array of 5 hex colors you should use
- shapes: array of {d, fill, stroke} SVG paths from an uploaded logo (usually empty)
Rules:
- Paint the ENTIRE frame every call: start by filling the background (do not rely on previous frames).
- Everything must be a pure function of t. No state between frames, no Math.random, no Date.
- Only for loops with fixed small bounds (max 600 iterations per loop). Do NOT use while or do-while.
- Only use Math, ctx, rand, noise, palette, shapes, w, h, t, d, p. No window/document/fetch/eval/timers.
- No text, logos or watermarks unless the prompt asks for them.
- Make it rich and cinematic: layered depth, gradients, motion on several scales, soft glow, subtle vignette. Loop-friendly motion (use Math.sin(t * 2 * Math.PI / d * k)) when possible. Keep the whole frame under about 4 ms of work.
Return JSON only: {"code": "<the function body as a JSON string>"}`;

export async function generateSceneCode(params: {
  providerSlug: ProviderSlug;
  modelId: string;
  apiKey: string | null;
  baseUrl: string;
  prompt: string;
  negativePrompt?: string;
  settings: GenerationSettings;
  assetSummary: AssetSummary | null;
  palette?: string[];
  previousCode?: string;
  error?: string;
}): Promise<string> {
  const repair = params.previousCode
    ? `\nYour previous code failed:\nERROR: ${params.error || 'unknown'}\nPREVIOUS CODE:\n${params.previousCode}\nFix the problem and return the full corrected function body.`
    : '';
  const userPrompt = `Create the animation for this request: "${params.prompt}"
Avoid: ${params.negativePrompt || 'text, watermark, flicker, muddy colors'}
Duration: ${params.settings.durationSec}s, aspect ratio ${params.settings.aspectRatio}, camera feel: ${params.settings.cameraMovement}, motion intensity ${params.settings.motionIntensity}, style: ${params.settings.visualStyle}.
Suggested palette: ${(params.palette || []).join(', ') || 'choose a harmonious one'}.
${params.assetSummary ? `A logo was uploaded (available as shapes): ${JSON.stringify(params.assetSummary).slice(0, 600)}` : 'No logo uploaded: make a complete stock-style motion visual from scratch.'}
The result must visibly reflect the request (subject, mood, colors, motion), not a generic background.${repair}`;

  const raw = await callCodeLlmJson({
    providerSlug: params.providerSlug,
    modelId: params.modelId,
    apiKey: params.apiKey,
    baseUrl: params.baseUrl,
    systemPrompt: API_DOC,
    userPrompt,
    timeoutMs: 60_000,
  });
  const code = extractCode(raw);
  validateSceneCode(code);
  return code;
}
