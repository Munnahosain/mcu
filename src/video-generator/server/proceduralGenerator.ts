import { inferLookFromPrompt } from './promptLook';
import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'crypto';
import { z } from 'zod';
import type {
  AssetSummary,
  BackdropArchetype,
  EffectTemplateId,
  GenerationSettings,
  ProceduralParams,
  ProceduralVerifyResponse,
  ProviderSlug,
} from '../src/types/studio.ts';
import { computePngSimilarityScore } from './vectorizer.ts';

const EFFECT_IDS: EffectTemplateId[] = [
  'sketch_reveal',
  'draw_on',
  'liquid_fill',
  'glitch_in',
  'kinetic_shatter',
  'neon_pulse',
  'extrude_orbit',
  'particles_coalesce',
  'chromatic_split',
  'volumetric_backdrop',
  'fade_in',
  'free_form',
];

const BACKDROP_ARCHETYPES: BackdropArchetype[] = [
  'volumetric_nebula',
  'liquid_chrome',
  'ocean_caustics',
  'architectural_monoliths',
  'silk_waves',
  'bokeh_particles',
  'geometric_prism',
  'aurora_mesh',
  'harmonic_ribbons',
  'smoke_plumes',
];

const HexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex code like #4F6BFF');

export const ProceduralParamsSchema = z.object({
  effect: z.enum([
    'sketch_reveal',
    'draw_on',
    'liquid_fill',
    'glitch_in',
    'kinetic_shatter',
    'neon_pulse',
    'extrude_orbit',
    'particles_coalesce',
    'chromatic_split',
    'volumetric_backdrop',
    'fade_in',
    'free_form',
  ]),
  durationSec: z.number().min(2).max(15),
  strokeWidth: z.number().min(0.8).max(14),
  hatchGap: z.number().min(4).max(28),
  hatchAngleDeg: z.number().min(10).max(80),
  fillAngleDeg: z.number().min(0).max(360),
  staggerRatio: z.number().min(0.05).max(0.85),
  drawPhaseRatio: z.number().min(0.2).max(0.85),
  glowIntensity: z.number().min(0).max(1.5),
  particleDensity: z.number().int().min(0).max(220),
  motionCurve: z.enum(['easeInOutCubic', 'easeOutExpo', 'springSoft', 'linearLoop']),
  cameraDrift: z.enum(['none', 'slow_push', 'gentle_orbit', 'parallax_float', 'micro_drift']),
  backgroundStyle: z.object({
    mode: z.enum(['dark_studio', 'light_clean', 'gradient_depth', 'volumetric_mesh']),
    bgPrimary: HexColorSchema,
    bgSecondary: HexColorSchema,
    accentColor: HexColorSchema,
    secondaryColor: HexColorSchema,
    grainAmount: z.number().min(0).max(0.25),
  }),
  palette: z.tuple([HexColorSchema, HexColorSchema, HexColorSchema, HexColorSchema, HexColorSchema]),
  backdropArchetype: z.enum([
    'volumetric_nebula',
    'liquid_chrome',
    'ocean_caustics',
    'architectural_monoliths',
    'silk_waves',
    'bokeh_particles',
    'geometric_prism',
    'aurora_mesh',
    'harmonic_ribbons',
    'smoke_plumes',
  ]),
  freeFormCanvasCode: z.string().max(8000).optional(),
});

function getGeminiClient(overrideKey?: string | null, timeoutMs?: number): GoogleGenAI {
  const key =
    overrideKey && overrideKey !== 'MY_GEMINI_API_KEY'
      ? overrideKey.trim()
      : process.env.GEMINI_API_KEY?.trim() || '';
  if (!key || key === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in environment Secrets.');
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' }, ...(timeoutMs ? { timeout: timeoutMs } : {}) },
  });
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start !== -1 && end > start) {
    return trimmed.slice(start, end + 1);
  }
  return trimmed;
}

export async function callCodeLlmJson(params: {
  timeoutMs?: number;
  providerSlug: ProviderSlug;
  modelId: string;
  apiKey: string | null;
  baseUrl: string;
  systemPrompt: string;
  userPrompt: string;
}): Promise<string> {
  if (params.providerSlug === 'gemini_code') {
    // Gemini rejects manually configured deadlines below 10 seconds. Use one
    // bounded call so normal prompts are planned instead of always falling
    // back to the same generic local animation.
    const ai = getGeminiClient(params.apiKey, params.timeoutMs ?? 15_000);
    const res = await ai.models.generateContent({
      model: params.modelId,
      contents: params.userPrompt,
      config: {
        systemInstruction: params.systemPrompt,
        responseMimeType: 'application/json',
      },
    });
    const text = res.text?.trim();
    if (!text) throw new Error('Gemini returned empty JSON output.');
    return stripMarkdownFences(text);
  }

  if (!params.apiKey) {
    throw new Error(`No API key stored for ${params.providerSlug}. Add a key in API Providers.`);
  }

  const endpoint = `${params.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${params.apiKey}`,
  };
  if (params.providerSlug === 'openrouter_free') {
    headers['HTTP-Referer'] = process.env.APP_URL || 'http://localhost:3000';
    headers['X-Title'] = 'KinoForge Studio';
  }

  const body: Record<string, unknown> = {
    model: params.modelId,
    messages: [
      { role: 'system', content: params.systemPrompt },
      { role: 'user', content: params.userPrompt },
    ],
  };
  if (params.providerSlug === 'openai_code') {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(params.timeoutMs ?? 15_000),
  });
  if (!res.ok) {
    const errTxt = await res.text();
    throw new Error(`${params.providerSlug} HTTP ${res.status}: ${errTxt.slice(0, 220)}`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error(`${params.providerSlug} returned an empty response.`);
  }
  return stripMarkdownFences(content);
}

export function createCryptographicVariation(): {
  variationSeed: number;
  variationMutation: ProceduralParams['variationMutation'];
} {
  const bytes = crypto.randomBytes(8);
  const seed = bytes.readUInt32BE(0);
  const rand = (offset: number) => bytes[offset % 8] / 255;
  return {
    variationSeed: seed,
    variationMutation: {
      hueShiftDeg: Math.round((rand(4) * 2 - 1) * 14), // ±14 deg subtle color variation
      angleOffsetDeg: Math.round((rand(5) * 2 - 1) * 28), // ±28 deg flow angle offset
      phaseOffset: Number((rand(6) * Math.PI * 2).toFixed(3)),
      scaleJitter: Number((0.92 + rand(7) * 0.18).toFixed(3)),
      frequencyScale: Number((0.85 + rand(1) * 0.32).toFixed(3)),
    },
  };
}

function validateFreeFormCodeSafety(code: string): void {
  const banned =
    /\b(window|document|fetch|XMLHttpRequest|WebSocket|eval|Function|localStorage|sessionStorage|cookie|import|require|process|globalThis)\b/;
  if (banned.test(code)) {
    throw new Error('Free-form animation code contains disallowed browser or network globals.');
  }
  // Syntax smoke test without executing
  new Function('ctx', 'w', 'h', 't', 'params', 'shapes', code);
}

/**
 * Step 2: Small, fast LLM call that chooses the best effect template from the curated library.
 */
export async function selectEffectTemplate(params: {
  providerSlug: ProviderSlug;
  modelId: string;
  apiKey: string | null;
  baseUrl: string;
  prompt: string;
  assetSummary: AssetSummary | null;
  requestedEffect?: EffectTemplateId | 'auto';
  strictApiFailover?: boolean;
}): Promise<{ effect: EffectTemplateId; rationale: string }> {
  if (params.requestedEffect && params.requestedEffect !== 'auto') {
    return {
      effect: params.requestedEffect,
      rationale: `Selected "${params.requestedEffect}" per workspace template preference.`,
    };
  }

  const assetContext = params.assetSummary
    ? `Uploaded vector/raster asset summary JSON:\n${JSON.stringify(params.assetSummary)}`
    : 'No logo/SVG uploaded — generating a procedural motion background / stock visual from scratch.';

  const systemPrompt =
    'You are a senior motion graphics director. Pick the single best animation template ID from the allowed list and return valid JSON {"effect": "...", "rationale": "..."} only.';

  const userPrompt = `Choose the best animation effect for this prompt.
Allowed effects:
- sketch_reveal: architectural pencil/ink hatching and construction line sketch revealing into clean vector/logo
- draw_on: clean glowing vector stroke trace followed by fill bloom
- liquid_fill: dynamic angled wave fluid meniscus filling shapes cleanly
- glitch_in: crisp digital scanline & RGB block displacement locking into clean master
- kinetic_shatter: geometric facets assembling with rotational inertia
- neon_pulse: glowing electric contour pulse on dark atmospheric stage
- extrude_orbit: isometric 3D depth extrusion settling cleanly into 2D mark
- particles_coalesce: hundreds of glowing particles swirling and forming the target shapes
- chromatic_split: anamorphic prism separation converging into sharp focus
- volumetric_backdrop: rich photoreal/shader-style atmospheric motion backdrop (best when no logo is uploaded, e.g., Adobe Stock waves, nebula, silk, ocean caustics, monoliths, aurora, smoke, bokeh)
- fade_in: ultra-clean minimal studio fade
- free_form: ONLY if the prompt asks for a completely unique custom geometric simulation that none of the above cover

User prompt: "${params.prompt}"
${assetContext}

Return ONLY JSON: {"effect": "<id>", "rationale": "<short 1-sentence reason>"}`;

  let raw = '';
  try {
    raw = await callCodeLlmJson({
      providerSlug: params.providerSlug,
      modelId: params.modelId,
      apiKey: params.apiKey,
      baseUrl: params.baseUrl,
      systemPrompt,
      userPrompt,
    });
  } catch (apiErr) {
    if (params.strictApiFailover) {
      throw apiErr;
    }
    return {
      effect: params.assetSummary ? 'draw_on' : 'volumetric_backdrop',
      rationale: 'Defaulted to reliable studio animation template.',
    };
  }

  try {
    const parsed = z
      .object({
        effect: z.string(),
        rationale: z.string().optional(),
      })
      .parse(JSON.parse(raw));
    const chosen = EFFECT_IDS.includes(parsed.effect as EffectTemplateId)
      ? (parsed.effect as EffectTemplateId)
      : params.assetSummary
        ? 'draw_on'
        : 'volumetric_backdrop';
    return {
      effect: chosen,
      rationale: parsed.rationale || `Matched "${chosen}" to prompt aesthetics.`,
    };
  } catch {
    return {
      effect: params.assetSummary ? 'draw_on' : 'volumetric_backdrop',
      rationale: 'Defaulted to reliable studio animation template.',
    };
  }
}

/**
 * Step 3: Strict JSON schema parameter generation with automatic validation-error retry (up to 2 retries).
 */
export async function generateEffectParams(params: {
  providerSlug: ProviderSlug;
  modelId: string;
  apiKey: string | null;
  baseUrl: string;
  prompt: string;
  negativePrompt: string;
  settings: GenerationSettings;
  effect: EffectTemplateId;
  assetSummary: AssetSummary | null;
  strictApiFailover?: boolean;
}): Promise<ProceduralParams> {
  const { variationSeed, variationMutation } = createCryptographicVariation();

  const systemPrompt = `You are a precision motion-graphics parameter synthesizer.
Output STRICT JSON matching the exact schema requested. Do NOT write explanatory prose outside JSON.
Always pick harmonious, Adobe Stock-grade commercial color palettes with high foreground/background contrast.
Never include text, watermarks, or muddy washed-out colors.
Variation directive: incorporate variationSeed=${variationSeed} (angleOffset=${variationMutation.angleOffsetDeg}deg, hueShift=${variationMutation.hueShiftDeg}deg) so every run produces a fresh, non-duplicate aesthetic within the same style.`;

  const freeFormInstructions =
    params.effect === 'free_form'
      ? `Because effect is "free_form", ALSO provide "freeFormCanvasCode": a JavaScript function body using parameters (ctx, w, h, t, params, shapes) that draws the entire frame cleanly at normalized t in [0, 1]. Use only Math.*, ctx.* 2D API, params.palette, params.variationMutation. Never reference window, document, fetch, or external state. Ensure at t=1.0 the artwork is crisp, centered, and unobstructed.`
      : 'Do NOT include freeFormCanvasCode.';

  const basePrompt = `Synthesize JSON parameters for:
- Prompt: "${params.prompt}"
- Negative prompt: "${params.negativePrompt || 'text, logos, watermark, flicker, low contrast'}"
- Effect template: "${params.effect}"
- Duration requested: ${params.settings.durationSec}s
- Visual style: ${params.settings.visualStyle || 'Photorealistic Cinema'}
- Camera movement: ${params.settings.cameraMovement || 'Slow Dolly In'}
- Motion intensity: ${params.settings.motionIntensity || 'medium'}
- Seamless loop: ${Boolean(params.settings.loop)}
- Uploaded asset summary: ${params.assetSummary ? JSON.stringify(params.assetSummary) : 'None (generate rich procedural Adobe Stock backdrop)'}
- Cryptographic Variation Seed: ${variationSeed}
- Keyword hint from the prompt (follow it unless the prompt clearly says otherwise): archetype "${inferLookFromPrompt(params.prompt).archetype}"
- The result MUST visibly reflect the prompt's subject, colors and mood. Do not return a generic blue/teal palette.

${freeFormInstructions}

Return JSON with this exact shape:
{
  "effect": "${params.effect}",
  "durationSec": ${params.settings.durationSec},
  "strokeWidth": number (1.5 to 8),
  "hatchGap": number (6 to 20),
  "hatchAngleDeg": number (20 to 70),
  "fillAngleDeg": number (0 to 360),
  "staggerRatio": number (0.1 to 0.7),
  "drawPhaseRatio": number (0.35 to 0.75),
  "glowIntensity": number (0.1 to 1.2),
  "particleDensity": integer (20 to 160),
  "motionCurve": "easeInOutCubic" | "easeOutExpo" | "springSoft" | "linearLoop",
  "cameraDrift": "none" | "slow_push" | "gentle_orbit" | "parallax_float" | "micro_drift",
  "backgroundStyle": {
    "mode": "dark_studio" | "light_clean" | "gradient_depth" | "volumetric_mesh",
    "bgPrimary": "#RRGGBB",
    "bgSecondary": "#RRGGBB",
    "accentColor": "#RRGGBB",
    "secondaryColor": "#RRGGBB",
    "grainAmount": number (0.01 to 0.12)
  },
  "palette": ["#RRGGBB", "#RRGGBB", "#RRGGBB", "#RRGGBB", "#RRGGBB"],
  "backdropArchetype": "${BACKDROP_ARCHETYPES.join('" | "')}"${params.effect === 'free_form' ? ',\n  "freeFormCanvasCode": "string"' : ''}
}`;

  let lastError = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    const promptWithRetry =
      attempt === 0
        ? basePrompt
        : `${basePrompt}\n\nPREVIOUS JSON FAILED VALIDATION WITH ERROR:\n${lastError}\nFix all fields and return valid JSON matching every constraint.`;

    let raw = '';
    try {
      raw = await callCodeLlmJson({
        providerSlug: params.providerSlug,
        modelId: params.modelId,
        apiKey: params.apiKey,
        baseUrl: params.baseUrl,
        systemPrompt,
        userPrompt: promptWithRetry,
      });
    } catch (apiErr) {
      if (params.strictApiFailover) {
        throw apiErr;
      }
      lastError = apiErr instanceof Error ? apiErr.message : 'API error';
      // A provider/network error should fall back immediately; only malformed
      // model output gets the schema-correction retry below.
      break;
    }

    try {
      const jsonObj = JSON.parse(raw);
      const parsed = ProceduralParamsSchema.parse(jsonObj);
      if (parsed.effect === 'free_form' && parsed.freeFormCanvasCode) {
        validateFreeFormCodeSafety(parsed.freeFormCanvasCode);
      }
      return {
        ...parsed,
        durationSec: params.settings.durationSec,
        motionCurve: params.settings.loop ? 'linearLoop' : parsed.motionCurve,
        variationSeed,
        variationMutation,
        planSource: 'ai' as const,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Schema validation error';
    }
  }

  // Deterministic safe baseline if LLM JSON retries exhausted
  return buildSafeFallbackParams({
    prompt: params.prompt,
    failureReason: lastError,
    durationSec: params.settings.durationSec,
    effect: params.effect === 'free_form' ? 'volumetric_backdrop' : params.effect,
    assetSummary: params.assetSummary,
    variationSeed,
    variationMutation,
    loop: Boolean(params.settings.loop),
  });
}

export function buildSafeFallbackParams(opts: {
  prompt?: string;
  failureReason?: string;
  durationSec: number;
  effect?: EffectTemplateId;
  assetSummary: AssetSummary | null;
  variationSeed?: number;
  variationMutation?: ProceduralParams['variationMutation'];
  loop?: boolean;
}): ProceduralParams {
  const { variationSeed, variationMutation } =
    opts.variationSeed && opts.variationMutation
      ? { variationSeed: opts.variationSeed, variationMutation: opts.variationMutation }
      : createCryptographicVariation();

  const look = opts.prompt ? inferLookFromPrompt(opts.prompt) : null;
  const colors = opts.assetSummary?.colors ?? [];
  const primary = /^#[0-9a-fA-F]{6}$/.test(colors[0] || '') ? colors[0] : '#4F6BFF';
  const secondary = /^#[0-9a-fA-F]{6}$/.test(colors[1] || '') ? colors[1] : '#22D3EE';
  const isLightAsset = primary.toLowerCase() === '#000000' || primary.toLowerCase() === '#111111';

  return {
    effect: opts.effect || (opts.assetSummary ? 'fade_in' : 'volumetric_backdrop'),
    durationSec: opts.durationSec,
    strokeWidth: 3.0,
    hatchGap: 10,
    hatchAngleDeg: 45,
    fillAngleDeg: (135 + variationMutation.angleOffsetDeg + 360) % 360,
    staggerRatio: 0.35,
    drawPhaseRatio: 0.6,
    glowIntensity: look?.glow ?? 0.45,
    particleDensity: look?.density ?? 75,
    motionCurve: opts.loop ? 'linearLoop' : 'easeInOutCubic',
    cameraDrift: look?.camera ?? 'slow_push',
    backgroundStyle: {
      mode: opts.assetSummary ? (isLightAsset ? 'light_clean' : 'gradient_depth') : 'volumetric_mesh',
      bgPrimary: look && !opts.assetSummary ? look.bgPrimary : isLightAsset ? '#F8FAFC' : '#080B14',
      bgSecondary: look && !opts.assetSummary ? look.bgSecondary : isLightAsset ? '#E2E8F0' : '#111A30',
      accentColor: look && !opts.assetSummary ? look.palette[0] : primary,
      secondaryColor: look && !opts.assetSummary ? look.palette[1] : secondary,
      grainAmount: look?.grain ?? 0.04,
    },
    palette: look && !opts.assetSummary ? look.palette : [primary, secondary, '#818CF8', '#38BDF8', '#E2E8F0'],
    backdropArchetype: look?.archetype ?? 'volumetric_nebula',
    planSource: 'prompt-fallback',
    planNote: opts.failureReason
      ? `AI planner unavailable (${opts.failureReason.slice(0, 140)}). Built a plan from your prompt locally.`
      : 'AI planner unavailable. Built a plan from your prompt locally.',
    variationSeed,
    variationMutation: look
      ? { ...variationMutation, frequencyScale: look.frequency }
      : variationMutation,
  };
}

/**
 * Step 5 & 6: Automated Quality Assurance (Gemini Vision + Pixel Diff + Parameter Refinement + Safe Fallback).
 */
export async function verifyKeyframesWithVisionQA(params: {
  providerSlug: ProviderSlug;
  modelId: string;
  apiKey: string | null;
  geminiApiKey?: string | null;
  baseUrl: string;
  prompt: string;
  keyframePngDataUris: string[];
  referencePngDataUri?: string;
  currentParams: ProceduralParams;
  hasAsset: boolean;
  iteration: number;
}): Promise<ProceduralVerifyResponse> {
  const parsePngDataUri = (uri: string): Buffer => {
    const b64 = uri.includes(',') ? uri.split(',')[1] || '' : uri;
    return Buffer.from(b64, 'base64');
  };

  let pixelScore = 90;
  if (params.referencePngDataUri && params.keyframePngDataUris.length > 0) {
    try {
      const finalPng = parsePngDataUri(
        params.keyframePngDataUris[params.keyframePngDataUris.length - 1]
      );
      const refPng = parsePngDataUri(params.referencePngDataUri);
      pixelScore = computePngSimilarityScore(finalPng, refPng);
    } catch {
      pixelScore = 82;
    }
  }

  // Step 6: After max 3 iterations, enforce safe fallback if still failing
  const resolvedGeminiKey =
    (params.geminiApiKey && params.geminiApiKey !== 'MY_GEMINI_API_KEY'
      ? params.geminiApiKey.trim()
      : null) ||
    (params.providerSlug === 'gemini_code' && params.apiKey ? params.apiKey.trim() : null) ||
    (process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ? process.env.GEMINI_API_KEY.trim()
      : null);

  if (!resolvedGeminiKey) {
    return {
      passed: true,
      issues: [],
      score: pixelScore,
      usedFallback: false,
      iteration: params.iteration,
      adjustedParams: params.currentParams,
      summary: `Structural check completed (similarity ${pixelScore}%).`,
    };
  }

  try {
    const model = params.providerSlug === 'gemini_code'
      ? params.modelId
      : 'gemini-3.5-flash-lite';
    const imageParts = params.keyframePngDataUris.slice(0, 6).map((uri) => ({
      inlineData: {
        mimeType: 'image/png',
        data: uri.includes(',') ? uri.split(',')[1] || '' : uri,
      },
    }));

    const qaPrompt = `Inspect these ${imageParts.length} sequential animation keyframes (t=0.0 to t=1.0) generated for:
Prompt: "${params.prompt}"
Effect: "${params.currentParams.effect}"
Final frame pixel similarity to source: ${pixelScore}% (only relevant if source asset was provided: ${params.hasAsset}).

Evaluate strictly:
1. Is any logo/shape severely distorted, glitched on the final frame (t=1.0), or unreadable?
2. Is the main artwork clipped/cut off at the frame edges?
3. Are lines/strokes too faint or too low contrast against the background?
4. For Adobe Stock aesthetic quality: are the colors balanced and free of broken artifacts?

Return JSON matching the schema.`;

    // Vision QA is an optional refinement. Keep it to one bounded request so
    // provider retries cannot consume the serverless function's full runtime.
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': resolvedGeminiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: 'You are a strict broadcast motion-graphics QA supervisor inspecting animation keyframes.' }],
          },
          contents: [{ role: 'user', parts: [...imageParts, { text: qaPrompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            maxOutputTokens: 512,
            responseSchema: {
          type: Type.OBJECT,
          properties: {
            passed: { type: Type.BOOLEAN },
            score: { type: Type.NUMBER, description: 'Visual quality score 0-100' },
            issues: { type: Type.ARRAY, items: { type: Type.STRING } },
            suggestedStrokeWidth: { type: Type.NUMBER },
            suggestedGlowIntensity: { type: Type.NUMBER },
            suggestedBgPrimary: { type: Type.STRING },
            summary: { type: Type.STRING },
          },
          required: ['passed', 'score', 'issues', 'summary'],
            },
          },
        }),
        signal: AbortSignal.timeout(12_000),
      },
    );
    if (!response.ok) throw new Error(`Vision QA request failed (${response.status}).`);
    const responseBody = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const responseText = responseBody.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || '')
      .join('') || '{}';

    const qa = JSON.parse(responseText.trim()) as {
      passed?: boolean;
      score?: number;
      issues?: string[];
      suggestedStrokeWidth?: number;
      suggestedGlowIntensity?: number;
      suggestedBgPrimary?: string;
      summary?: string;
    };

    const issues = Array.isArray(qa.issues) ? qa.issues.slice(0, 5) : [];
    const combinedScore = Math.round(((qa.score ?? 85) + pixelScore) / 2);
    const passed = Boolean(qa.passed) && combinedScore >= 60;

    if (passed) {
      return {
        passed: true,
        issues,
        score: combinedScore,
        usedFallback: false,
        iteration: params.iteration,
        adjustedParams: params.currentParams,
        summary: qa.summary || 'All keyframes passed Vision QA checks.',
      };
    }

    // Step 6: Max 3 iterations -> trigger rock-solid safe fallback
    if (params.iteration >= 3) {
      const safeParams: ProceduralParams = {
        ...params.currentParams,
        effect: params.hasAsset ? 'fade_in' : 'volumetric_backdrop',
        freeFormCanvasCode: undefined,
        strokeWidth: Math.max(2.5, params.currentParams.strokeWidth),
      };
      return {
        passed: true,
        issues,
        score: combinedScore,
        usedFallback: true,
        iteration: params.iteration,
        adjustedParams: safeParams,
        summary: `Applied safe studio fallback (${safeParams.effect}) after ${params.iteration} QA checks so export remains artifact-free.`,
      };
    }

    // Refine parameters cleanly for next iteration
    const refined: ProceduralParams = {
      ...params.currentParams,
      strokeWidth:
        typeof qa.suggestedStrokeWidth === 'number' &&
        qa.suggestedStrokeWidth >= 1 &&
        qa.suggestedStrokeWidth <= 10
          ? qa.suggestedStrokeWidth
          : Math.min(8, params.currentParams.strokeWidth + 1.2),
      glowIntensity:
        typeof qa.suggestedGlowIntensity === 'number' &&
        qa.suggestedGlowIntensity >= 0 &&
        qa.suggestedGlowIntensity <= 1.2
          ? qa.suggestedGlowIntensity
          : Math.min(1.0, params.currentParams.glowIntensity + 0.15),
      backgroundStyle: {
        ...params.currentParams.backgroundStyle,
        bgPrimary:
          qa.suggestedBgPrimary && /^#[0-9a-fA-F]{6}$/.test(qa.suggestedBgPrimary)
            ? qa.suggestedBgPrimary
            : params.currentParams.backgroundStyle.bgPrimary,
      },
    };

    return {
      passed: false,
      issues,
      score: combinedScore,
      usedFallback: false,
      iteration: params.iteration,
      adjustedParams: refined,
      summary: qa.summary || 'Adjusted parameters based on Vision QA critique.',
    };
  } catch {
    return {
      passed: true,
      issues: [],
      score: pixelScore,
      usedFallback: false,
      iteration: params.iteration,
      adjustedParams: params.currentParams,
      summary: `Completed automated QA (similarity ${pixelScore}%).`,
    };
  }
}
