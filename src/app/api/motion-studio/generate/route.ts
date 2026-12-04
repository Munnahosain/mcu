import { NextResponse } from 'next/server';
import { getAuthenticatedUserId } from '@/server/auth/request-auth';
import { enforceRateLimit } from '@/server/auth/rate-limit';
import { consumeCredits, InsufficientCreditsError, refundCredits, type CreditReceipt } from '@/server/services/credit-service';
import { getFeatureFlagDenial } from '@/server/services/feature-flag-service';
import { fetchWithTimeout, runWithKeyPool } from '@/server/services/vision-service';

export const maxDuration = 60;

const SYSTEM = `You are MCUSTOCK AI Motion Studio, a motion-graphics developer. Return one complete self-contained HTML document with inline CSS and JavaScript. The stage is 1280x720. Define window.seek(t) so it sets the complete visual state deterministically for any time from zero to the requested duration. Do not use timers, requestAnimationFrame, or Date for animation. Use system fonts. Images may only use the supplied assets/ filenames. For transparent output, leave html and body backgrounds transparent. If needed, GSAP 3.12.5 may be loaded from cdnjs.cloudflare.com and must use a paused timeline controlled by seek(t). Output HTML only, without markdown fences or commentary.`;

function providerRequest(provider: string, model: string, apiKey: string, user: string, timeoutMs: number) {
  if (provider === 'Google Gemini') {
    const modelName = encodeURIComponent(model || 'gemini-2.5-flash-lite');
    return fetchWithTimeout(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({ contents: [{ parts: [{ text: `${SYSTEM}\n\n${user}` }] }], generationConfig: { temperature: 0.7 } }),
    }, timeoutMs).then(async (response) => {
      const data = await response.json().catch(() => ({})) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } };
      if (!response.ok) throw Object.assign(new Error(data.error?.message || `Gemini error ${response.status}`), { status: response.status });
      return data.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
    });
  }

  const urls: Record<string, string> = {
    Groq: 'https://api.groq.com/openai/v1/chat/completions',
    OpenAI: 'https://api.openai.com/v1/chat/completions',
    OpenRouter: 'https://openrouter.ai/api/v1/chat/completions',
    'Mistral AI': 'https://api.mistral.ai/v1/chat/completions',
  };
  const url = urls[provider];
  if (!url) throw new Error(`Unsupported AI provider: ${provider}`);
  return fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
      ...(provider === 'OpenRouter' ? { 'HTTP-Referer': 'https://mcustock.ai', 'X-Title': 'MCUSTOCK AI Motion Studio' } : {}),
    },
    body: JSON.stringify({ model, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }], temperature: 0.7 }),
  }, timeoutMs).then(async (response) => {
    const data = await response.json().catch(() => ({})) as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } };
    if (!response.ok) throw Object.assign(new Error(data.error?.message || `${provider} error ${response.status}`), { status: response.status });
    return data.choices?.[0]?.message?.content || '';
  });
}

export async function POST(req: Request) {
  let userId: string | null = null;
  let receipt: CreditReceipt | null = null;
  let creditReserved = false;
  try {
    userId = await getAuthenticatedUserId(req);
    if (!userId) return NextResponse.json({ success: false, error: 'Sign in to generate motion.' }, { status: 401 });
    const denied = await getFeatureFlagDenial(userId, 'ai_tools', 'AI generation')
      || await getFeatureFlagDenial(userId, 'svg_motion', 'Motion Studio AI');
    if (denied) return NextResponse.json({ success: false, error: denied }, { status: 403 });
    const rateLimitError = await enforceRateLimit(req, userId, { limit: 12, windowMs: 60_000, keyPrefix: 'motion-studio-generate' });
    if (rateLimitError) return rateLimitError;

    const body = await req.json() as {
      prompt?: string; duration?: number; provider?: string; model?: string;
      assets?: Array<{ name?: string }>; current?: string; brand?: string;
    };
    const prompt = body.prompt?.trim() || '';
    const duration = Number(body.duration ?? 5);
    const provider = body.provider || 'Groq';
    const model = body.model || '';
    if (!prompt) return NextResponse.json({ success: false, error: 'Describe the motion you want first.' }, { status: 400 });
    if (prompt.length > 4000 || (body.current?.length ?? 0) > 100_000) return NextResponse.json({ success: false, error: 'Prompt or current scene is too large.' }, { status: 413 });
    if (!Number.isFinite(duration) || duration < 1 || duration > 60) return NextResponse.json({ success: false, error: 'Duration must be between 1 and 60 seconds.' }, { status: 400 });
    if (!['Groq', 'Google Gemini', 'OpenAI', 'OpenRouter', 'Mistral AI'].includes(provider)) return NextResponse.json({ success: false, error: 'Choose a supported AI provider.' }, { status: 400 });

    const user = `Duration: ${duration} seconds. Available image assets: ${(body.assets || []).map((asset) => `assets/${asset.name || ''}`).join(', ') || 'none'}.\n${body.brand || ''}\n${body.current ? `Current HTML:\n${body.current}\n\nChange request: ${prompt}` : `Request: ${prompt}`}`;
    receipt = (await consumeCredits(userId, 1, 'Motion Studio generation', 'svg_motion', { usesOwnApiKey: true })).receipt;
    creditReserved = true;
    const result = await runWithKeyPool(
      { userId, preferredProvider: provider, preferredModel: model, deadlineAt: Date.now() + 52_000 },
      ({ provider: keyProvider, apiKey: key, model: keyModel }, timeoutMs) => providerRequest(keyProvider, keyModel || model, key, user, timeoutMs),
    );
    const html = result.text.trim().replace(/^\s*```(?:html)?\s*/i, '').replace(/```\s*$/, '').trim();
    if (!/<html[\s>]/i.test(html) || !/<\/html>/i.test(html)) throw new Error('The AI did not return a complete HTML scene. Try a more specific prompt.');
    return NextResponse.json({ success: true, html, provider: result.provider, model: result.model });
  } catch (error) {
    if (creditReserved && userId) {
      await refundCredits(userId, receipt ?? 1, 'Failed Motion Studio generation refund', 'svg_motion').catch(() => undefined);
    }
    if (error instanceof InsufficientCreditsError) return NextResponse.json({ success: false, error: error.message }, { status: 402 });
    const status = Number((error as { status?: number })?.status) || 502;
    const message = error instanceof Error ? error.message : 'Motion generation failed.';
    return NextResponse.json({ success: false, error: message }, { status: status >= 400 && status < 600 ? status : 502 });
  }
}
