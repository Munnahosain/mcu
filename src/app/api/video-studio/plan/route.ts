import { GoogleGenAI } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedUserId } from '@/server/auth/request-auth';
import { enforceRateLimit } from '@/server/auth/rate-limit';
import { resolveUserApiKey } from '@/server/services/vision-service';
import { consumeCredits, InsufficientCreditsError, refundCredits, type CreditReceipt } from '@/server/services/credit-service';
import { getFeatureFlagDenial } from '@/server/services/feature-flag-service';

const PlanSchema = z.object({
  palette: z.array(z.string().regex(/^#[\da-f]{6}$/i)).length(5),
  background: z.string().regex(/^#[\da-f]{6}$/i),
  secondaryBackground: z.string().regex(/^#[\da-f]{6}$/i),
  effect: z.enum(['volumetric_backdrop', 'neon_pulse', 'particles_coalesce', 'liquid_fill', 'chromatic_split', 'fade_in']),
  archetype: z.enum(['volumetric_nebula', 'liquid_chrome', 'ocean_caustics', 'architectural_monoliths', 'silk_waves', 'bokeh_particles', 'geometric_prism', 'aurora_mesh', 'harmonic_ribbons', 'smoke_plumes']),
  camera: z.enum(['none', 'slow_push', 'gentle_orbit', 'parallax_float', 'micro_drift']),
});

const DEFAULT_MODEL: Record<string, string> = {
  Groq: 'llama-3.3-70b-versatile',
  'Google Gemini': 'gemini-2.5-flash-lite',
  OpenAI: 'gpt-4.1-mini',
  'Mistral AI': 'mistral-small-latest',
  OpenRouter: 'google/gemini-2.5-flash-lite',
};

const SYSTEM_PROMPT = 'You are a professional motion designer. Return only a JSON object with palette (exactly 5 vivid #RRGGBB colors), background, secondaryBackground, effect, archetype, and camera. Effect must be one of volumetric_backdrop, neon_pulse, particles_coalesce, liquid_fill, chromatic_split, fade_in. Archetype must be one of volumetric_nebula, liquid_chrome, ocean_caustics, architectural_monoliths, silk_waves, bokeh_particles, geometric_prism, aurora_mesh, harmonic_ribbons, smoke_plumes. Camera must be one of none, slow_push, gentle_orbit, parallax_float, micro_drift. Use premium stock-video color contrast. Do not include text or extra fields.';

export async function POST(req: NextRequest) {
  let receipt: CreditReceipt | null = null;
  let userId: string | null = null;
  let ownsCredit = false;
  let ownKey = false;
  try {
    userId = await getAuthenticatedUserId(req);
    if (!userId) return NextResponse.json({ error: 'Sign in to use Video Studio.' }, { status: 401 });
    const denial = await getFeatureFlagDenial(userId, 'ai_tools', 'AI Video Studio');
    if (denial) return NextResponse.json({ error: denial }, { status: 403 });
    const limited = await enforceRateLimit(req, userId, { limit: 8, windowMs: 60_000, keyPrefix: 'video-studio-plan' });
    if (limited) return limited;

    const body = await req.json();
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1200) : '';
    const provider = typeof body.provider === 'string' ? body.provider : 'Google Gemini';
    const model = typeof body.model === 'string' ? body.model.slice(0, 120) : '';
    if (!prompt) return NextResponse.json({ error: 'Describe the video you want to create.' }, { status: 400 });
    const supported = Object.keys(DEFAULT_MODEL);
    if (!supported.includes(provider)) return NextResponse.json({ error: 'Choose a provider already supported by MCUSTOCK Settings.' }, { status: 400 });

    const stored = await resolveUserApiKey(userId, provider);
    const apiKey = stored?.apiKey || (provider === 'Google Gemini' ? process.env.GEMINI_API_KEY?.trim() : '');
    if (!apiKey) return NextResponse.json({ error: `Add a ${provider} API key in Settings first.` }, { status: 503 });
    ownKey = Boolean(stored?.apiKey);
    receipt = (await consumeCredits(userId, 1, 'Video Studio motion plan', 'motion_generation', { usesOwnApiKey: ownKey })).receipt;
    ownsCredit = true;

    const userPrompt = `Create a color and motion plan for this short stock video prompt.\nPrompt: ${prompt}\nStyle: ${String(body.style || 'Cinematic').slice(0, 80)}\nReturn JSON only.`;
    let raw: string;
    const selectedModel = model || stored?.model || DEFAULT_MODEL[provider];
    if (provider === 'Google Gemini') {
      const ai = new GoogleGenAI({ apiKey });
      const result = await ai.models.generateContent({
        model: selectedModel.includes('gemini') ? selectedModel : DEFAULT_MODEL[provider],
        contents: userPrompt,
        config: { systemInstruction: SYSTEM_PROMPT, responseMimeType: 'application/json' },
      });
      raw = result.text || '';
    } else {
      const endpoint: Record<string, string> = {
        Groq: 'https://api.groq.com/openai/v1/chat/completions',
        OpenAI: 'https://api.openai.com/v1/chat/completions',
        'Mistral AI': 'https://api.mistral.ai/v1/chat/completions',
        OpenRouter: 'https://openrouter.ai/api/v1/chat/completions',
      };
      const response = await fetch(endpoint[provider], {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`, ...(provider === 'OpenRouter' ? { 'HTTP-Referer': 'https://mcustock.ai', 'X-Title': 'MCUSTOCK AI' } : {}) },
        body: JSON.stringify({ model: selectedModel || DEFAULT_MODEL[provider], response_format: { type: 'json_object' }, messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: userPrompt }], temperature: 0.7 }),
        signal: AbortSignal.timeout(45_000),
      });
      if (!response.ok) throw new Error(`${provider} returned an error (${response.status}). Check the API key and model in Settings.`);
      const data = await response.json();
      raw = data.choices?.[0]?.message?.content || '';
    }
    const plan = PlanSchema.parse(JSON.parse(raw));
    return NextResponse.json({ plan, provider, model: selectedModel });
  } catch (error) {
    if (ownsCredit && userId) await refundCredits(userId, receipt ?? 1, 'Failed Video Studio plan refund', 'motion_generation', { usesOwnApiKey: ownKey }).catch(() => undefined);
    if (error instanceof InsufficientCreditsError) return NextResponse.json({ error: error.message }, { status: 402 });
    console.error('[video-studio/plan]', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not create the video plan.' }, { status: 500 });
  }
}
