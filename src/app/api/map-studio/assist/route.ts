import { NextResponse } from 'next/server';
import { getAuthenticatedUserId } from '@/server/auth/request-auth';
import { enforceRateLimit } from '@/server/auth/rate-limit';
import { AllKeysExhaustedError, generateWithFailover, NoApiKeyError } from '@/server/services/vision-service';
import { consumeCredits, InsufficientCreditsError, refundCredits, type CreditReceipt } from '@/server/services/credit-service';
import { getFirstFeatureFlagDenial } from '@/server/services/feature-flag-service';
import { providerErrorResponse } from '@/server/services/route-helpers';

export const maxDuration = 60;

const MAX_PROMPT = 600;
const MAX_GROUPS = 12;
const MAX_COUNTRIES = 90;
const HEX = /^#[0-9a-fA-F]{6}$/;

type Json = Record<string, unknown>;

function extractJson(text: string): Json {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(cleaned) as Json;
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('The AI returned an unreadable answer. Please try again.');
    return JSON.parse(match[0]) as Json;
  }
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

function configurePrompt(request: string) {
  return `You turn a request into a configuration for a world-map poster tool. Return ONLY a JSON object, no markdown.

Schema:
{
  "title": "poster title, at most 40 characters, or empty",
  "subtitle": "short subtitle, at most 60 characters, or empty",
  "groups": [
    { "label": "legend label", "color": "#RRGGBB", "countries": ["English country name or ISO 3166 alpha-3 code", "..."] }
  ],
  "view": "fit" or "world"
}

Rules:
- Each group is a set of countries that share one color. Expand regions and blocs (for example SAARC, EU, ASEAN, G7, Africa, South America) into their member countries.
- Use real, current countries only. A country must appear in at most one group. At most ${MAX_GROUPS} groups and ${MAX_COUNTRIES} countries in total.
- Choose distinct, legible colors as #RRGGBB. Honor any color the request names. If the request names none, use a calm, harmonious palette.
- Use "world" for the view only when the request is clearly about the whole world; otherwise use "fit".
- Do NOT invent statistics, rankings or numbers. If the request asks for data values, group countries by what the request states and leave numbers out.
- If the request is not about countries on a map, return {"title":"","subtitle":"","groups":[],"view":"fit"}.

Request: ${JSON.stringify(request)}`;
}

function metadataPrompt(ctx: Json) {
  return `You write stock-marketplace metadata (Adobe Stock, Shutterstock, Freepik) for a finished vector or raster MAP poster. Return ONLY a JSON object, no markdown.

Schema:
{
  "title": "descriptive title, 60 to 100 characters, no brand names",
  "description": "one or two sentences, 120 to 200 characters",
  "keywords": ["between 30 and 45 unique lowercase keywords or short phrases, most relevant first"],
  "category": "single stock category, for example Maps, Travel, Business, Education"
}

Rules: describe only what the map facts below support. Do not claim real statistics. Include style terms (such as minimal, poster, flat, 3d, satellite, blueprint) only if the facts say so.

Map facts: ${JSON.stringify(ctx).slice(0, 2500)}`;
}

function sanitizeConfigure(raw: Json) {
  const groupsIn = Array.isArray(raw.groups) ? raw.groups : [];
  const used = new Set<string>();
  let total = 0;
  const groups: { label: string; color: string; countries: string[] }[] = [];
  for (const g of groupsIn.slice(0, MAX_GROUPS)) {
    if (!g || typeof g !== 'object') continue;
    const item = g as Json;
    const color = typeof item.color === 'string' && HEX.test(item.color.trim()) ? item.color.trim().toUpperCase() : null;
    if (!color || !Array.isArray(item.countries)) continue;
    const countries: string[] = [];
    for (const c of item.countries) {
      const name = str(c, 60);
      const key = name.toLowerCase();
      if (!name || used.has(key) || total >= MAX_COUNTRIES) continue;
      used.add(key);
      countries.push(name);
      total++;
    }
    if (countries.length > 0) groups.push({ label: str(item.label, 40) || 'Group', color, countries });
  }
  return {
    title: str(raw.title, 40),
    subtitle: str(raw.subtitle, 60),
    groups,
    view: raw.view === 'world' ? 'world' : 'fit',
  };
}

function sanitizeMetadata(raw: Json) {
  const keywordsIn = Array.isArray(raw.keywords) ? raw.keywords : [];
  const seen = new Set<string>();
  const keywords: string[] = [];
  for (const k of keywordsIn) {
    const kw = str(k, 40).toLowerCase();
    if (kw && !seen.has(kw)) {
      seen.add(kw);
      keywords.push(kw);
    }
    if (keywords.length >= 50) break;
  }
  return {
    title: str(raw.title, 120),
    description: str(raw.description, 300),
    keywords,
    category: str(raw.category, 40),
  };
}

export async function POST(req: Request) {
  let receipt: CreditReceipt | null = null;
  let userId: string | null = null;
  let reserved = false;
  try {
    userId = await getAuthenticatedUserId(req);
    if (!userId) {
      return NextResponse.json({ success: false, error: 'Sign in to use the Map Studio AI assistant.' }, { status: 401 });
    }
    const denial = await getFirstFeatureFlagDenial(userId, [
      { key: 'ai_tools', label: 'AI generation' },
      { key: 'general_ai', label: 'Map Studio AI' },
    ]);
    if (denial) return NextResponse.json({ success: false, error: denial.error }, { status: 403 });
    const limited = await enforceRateLimit(req, userId, { limit: 20, windowMs: 60 * 1000, keyPrefix: 'map-studio-ai' });
    if (limited) return limited;

    let body: Json;
    try {
      body = (await req.json()) as Json;
    } catch {
      return NextResponse.json({ success: false, error: 'Request body must be valid JSON.' }, { status: 400 });
    }

    const task = body.task === 'metadata' ? 'metadata' : body.task === 'configure' ? 'configure' : null;
    if (!task) return NextResponse.json({ success: false, error: 'Unknown task.' }, { status: 400 });

    let prompt: string;
    if (task === 'configure') {
      const request = str(body.prompt, MAX_PROMPT);
      if (!request) return NextResponse.json({ success: false, error: 'Describe the map you want first.' }, { status: 400 });
      prompt = configurePrompt(request);
    } else {
      const ctx = body.context && typeof body.context === 'object' ? (body.context as Json) : {};
      prompt = metadataPrompt(ctx);
    }

    receipt = (await consumeCredits(userId, 1, task === 'metadata' ? 'Map Studio metadata' : 'Map Studio AI map', 'general_ai', { usesOwnApiKey: true })).receipt;
    reserved = true;

    const result = await generateWithFailover({
      userId,
      preferredProvider: 'Google Gemini',
      deadlineAt: Date.now() + 50_000,
      prompt,
      base64: '',
      dataUrl: '',
      jsonMode: true,
      maxTokens: task === 'metadata' ? 1200 : 1800,
      temperature: task === 'metadata' ? 0.6 : 0.3,
    });

    const parsed = extractJson(result.text);
    return NextResponse.json({
      success: true,
      task,
      result: task === 'metadata' ? sanitizeMetadata(parsed) : sanitizeConfigure(parsed),
      provider: result.provider,
    });
  } catch (error) {
    if (reserved && userId) {
      await refundCredits(userId, receipt ?? 1, 'Failed Map Studio AI refund', 'general_ai', { usesOwnApiKey: true }).catch((e) =>
        console.error('[map-studio-ai] refund error:', e)
      );
    }
    if (error instanceof InsufficientCreditsError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 402 });
    }
    if (error instanceof AllKeysExhaustedError) {
      return NextResponse.json({ success: false, error: error.message, code: error.code, retryAt: error.retryAt }, { status: 429 });
    }
    if (error instanceof NoApiKeyError) {
      return NextResponse.json({ success: false, error: error.message, code: error.code }, { status: 400 });
    }
    console.error('[map-studio-ai] error:', error instanceof Error ? error.message : error);
    return providerErrorResponse(error);
  }
}
