import { GoogleGenAI, Type } from '@google/genai';
import { generateContentResilient } from './geminiResilient.ts';
import type { StockMetadata, VideoRecord } from '../src/types/studio.ts';

export const ADOBE_STOCK_CATEGORIES = [
  'Abstract',
  'Animals',
  'Buildings and Architecture',
  'Business',
  'Culture and Religion',
  'Drinks',
  'The Environment',
  'Food',
  'Graphic Resources',
  'Hobbies and Leisure',
  'Industry',
  'Landscapes',
  'Lifestyle',
  'People',
  'Plants and Flowers',
  'Science',
  'Social Issues',
  'Sports',
  'States of Mind',
  'Technology',
  'Transport',
  'Travel',
] as const;

function getGeminiClient(overrideKey?: string | null): GoogleGenAI | null {
  const apiKey =
    overrideKey && overrideKey !== 'MY_GEMINI_API_KEY'
      ? overrideKey.trim()
      : process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeKeywords(raw: string[]): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of raw) {
    const kw = item
      .toLowerCase()
      .replace(/[^\w\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!kw || kw.length < 2 || kw.length > 40) continue;
    if (seen.has(kw)) continue;
    seen.add(kw);
    cleaned.push(kw);
    if (cleaned.length >= 49) break;
  }
  return cleaned;
}

export async function generateAdobeStockMetadata(
  video: VideoRecord,
  options?: {
    geminiApiKey?: string | null;
    fallbackProvider?: { slug: 'openrouter_free' | 'openai_code'; apiKey: string; baseUrl: string; modelId: string } | null;
  }
): Promise<StockMetadata> {
  const ai = getGeminiClient(options?.geminiApiKey);

  const contextLines = [
    `Video Prompt: "${video.prompt}"`,
    video.settings.visualStyle ? `Visual Style: ${video.settings.visualStyle}` : '',
    video.settings.cameraMovement ? `Camera Movement: ${video.settings.cameraMovement}` : '',
    `Aspect Ratio: ${video.aspectRatio}`,
    `Resolution: ${video.resolution}`,
    `Duration: ${video.durationSec}s`,
    video.settings.loop ? 'Seamless Loop: Yes' : '',
  ]
    .filter(Boolean)
    .join('\n');

  const promptBody = `Generate commercial Adobe Stock video metadata for this generated clip.\n\nRules:\n- title: Clear, descriptive, commercial English title (5-12 words, max 180 chars, no quotes, no "4K/HD/loop" spam unless natural, no brand/trademark names).\n- description: 1 concise sentence describing visual subject, lighting, motion, and commercial use.\n- category: Pick the closest single category from: ${ADOBE_STOCK_CATEGORIES.join(', ')}.\n- keywords: 30 to 45 high-value, relevant Adobe Stock search keywords ordered by importance (most important first). Include subject, motion, mood, lighting, color palette, background/backdrop, seamless loop (if applicable), and commercial concepts. No duplicates, no brand names.\n\n${contextLines}`;

  let rawText = '';
  if (ai) {
    const response = await generateContentResilient(ai, {
      contents: promptBody,
      config: {
        systemInstruction:
          'You are an Adobe Stock metadata specialist maximizing search ranking and contributor approval compliance.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            category: { type: Type.STRING },
            keywords: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['title', 'description', 'category', 'keywords'],
        },
      },
    });
    rawText = (response.text ?? '{}').trim();
  } else if (options?.fallbackProvider) {
    const fb = options.fallbackProvider;
    const res = await fetch(`${fb.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fb.apiKey}`,
      },
      body: JSON.stringify({
        model: fb.modelId,
        ...(fb.slug === 'openai_code' ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          {
            role: 'system',
            content:
              'You are an Adobe Stock metadata specialist. Return ONLY strict JSON with keys: title (string), description (string), category (string), keywords (string array).',
          },
          { role: 'user', content: promptBody },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`Metadata API HTTP ${res.status}`);
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = data.choices?.[0]?.message?.content?.trim() || '{}';
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    rawText = start !== -1 && end > start ? text.slice(start, end + 1) : text;
  } else {
    throw new Error('Add a Gemini or OpenRouter/OpenAI API key in API Vault to generate metadata.');
  }

  const parsed = JSON.parse(rawText) as {
    title?: string;
    description?: string;
    category?: string;
    keywords?: string[];
  };

  const title = (parsed.title || video.title || 'Abstract Motion Background')
    .replace(/[\r\n"]+/g, ' ')
    .trim()
    .slice(0, 200);
  const description = (parsed.description || video.prompt)
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 500);
  const category = ADOBE_STOCK_CATEGORIES.includes(
    parsed.category as (typeof ADOBE_STOCK_CATEGORIES)[number]
  )
    ? (parsed.category as string)
    : 'Graphic Resources';
  const keywords = normalizeKeywords(Array.isArray(parsed.keywords) ? parsed.keywords : []);

  if (!title || keywords.length < 5) {
    throw new Error('Metadata generator returned insufficient fields. Please retry.');
  }

  return {
    title,
    description,
    category,
    keywords,
    generatedAt: new Date().toISOString(),
    embeddedInMp4: false,
  };
}
