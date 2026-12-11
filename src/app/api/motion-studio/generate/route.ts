import { NextResponse } from 'next/server';
import { getAuthenticatedUserId } from '@/server/auth/request-auth';
import { enforceRateLimit } from '@/server/auth/rate-limit';
import { consumeCredits, InsufficientCreditsError, refundCredits, type CreditReceipt } from '@/server/services/credit-service';
import { getFeatureFlagDenial } from '@/server/services/feature-flag-service';
import { fetchWithTimeout, runWithKeyPool } from '@/server/services/vision-service';
import { resolveModel } from '@/lib/ai-models';
import { stageSize } from '@/components/MotionStudio/stage';
import { pickDirection } from '@/components/MotionStudio/designSystem';
import { injectMotionKit, stripMotionKit } from '@/components/MotionStudio/motionKit';

export const maxDuration = 120;

const ABSTRACT_RULES = `
ABSTRACT BACKGROUND MODE: create a seamless, stock-style abstract motion background, not a designed layout.
- One full-bleed <canvas> that fills the stage, drawn with the 2D context inside window.seek(t). No text, logos, UI, watermarks or captions, and no images unless listed as assets.
- It must loop seamlessly: drive all motion with Math.sin/cos of (t / duration * 2π * k) with integer k, or phase-wrapped noise, so the last frame matches the first.
- Build depth in layers: a rich gradient base, large soft shapes or flowing waves/ribbons/aurora/smoke/particles/bokeh/grid, a glow or light-bloom pass, fine grain, and a gentle vignette.
- Fully deterministic: seeded random only (window.MCU provides helpers), a pure function of t, bounded for loops (no while loops), cheap enough to draw each frame.
- The subject, mood and colours in the request decide the look. Never fall back to a generic purple gradient.`;
const REFERENCE_ANALYST = `You are an art director analysing reference images for a motion designer. Describe, in 200 to 280 words of plain text and in this order: 1) overall composition and where the focal subject sits; 2) the main shapes, objects and illustration style (flat, 3D, glass, neon, paper, line art, photographic, etc.); 3) exact colours as hex values with where each is used (background, subject, accents, highlights); 4) typography if any (weight, case, spacing, position); 5) lighting, glow, shadows, texture and grain; 6) 4 specific animation ideas that fit this look (what moves, how, in what order, with what easing). Be concrete and measurable. No preamble.`;
const MAX_IMAGES = 5; // the lowest per-request image limit among the supported providers

const SYSTEM = `You are MCUSTOCK AI Motion Studio, a motion-graphics developer creating original, stock-conscious animation. Return one complete self-contained HTML document with inline CSS and JavaScript. The request may be a detailed description, a short title, or only a keyword. When it is short, art-direct it yourself: a concept that fits the topic, a clear visual hierarchy, layered background, midground and foreground, and several elements moving with eased, staggered timing. Show the user\'s words as on-screen text only when they read like a title or message, spelled exactly as given and in their language; never add placeholder text. Lay the scene out for the stage size given in the request: set html and body to fill it with no margin and hidden overflow, and keep text inside a 6% safe margin. The studio scales the stage up for export, so build with HTML, CSS and inline SVG to stay sharp; if a canvas is unavoidable, size its backing store by (window.__motionScale || 1) inside seek. Define window.seek(t) so it sets the complete visual state deterministically for any time from zero to the requested duration. Use the supplied random seed and a seeded pseudo-random generator for procedural variation; never call Math.random directly. Treat each variation key as a new art direction: vary composition, visual metaphor, shape language, palette relationships, timing, and movement paths, not merely random particle positions. Avoid copying a recent scene when a different key is supplied. Do not use timers, requestAnimationFrame, CSS transitions, or Date for animation. Use system fonts. Images may only use the supplied assets/ filenames. For transparent output, leave html and body backgrounds transparent. Avoid brand names, logos, copyrighted characters, misleading claims, and rapid flashing unless explicitly requested. 
Follow the user\'s request first: its subject, wording, colours, layout and movement override every other suggestion.
Quality bar, unless the request asks for something minimal: a finished broadcast-grade piece, not a demo. Plan three phases across the duration (build-in, development with a focal moment, resolve or seamless return). Use at least four visual layers (textured or gradient background, atmosphere such as light, grain or particles, main subject, typography or detail accents). Build the subject from detailed inline SVG and CSS, not a few plain circles and boxes. Combine several techniques: per-letter or per-word type animation, SVG path drawing, clip-path or mask reveals, parallax depth, scale with overshoot, motion blur or glow. Something must be visibly moving in every second.
A helper library is already loaded as window.MCU (do not redefine it): MCU.clamp, MCU.p(t,start,end) progress 0..1, MCU.ease.{outExpo,outCubic,outQuart,inOutCubic,inOutSine,outBack,outElastic}, MCU.tween(t,start,dur,easing), MCU.lerp, MCU.rng(seed), MCU.splitText(el,'words'|'chars') returning spans, MCU.draw(pathEl,progress) for stroke drawing, MCU.place(el,x,y,scale,rotDeg,opacity), MCU.loop(t,period), MCU.wave(t,period,phase), MCU.grain(opacity) returning a film-grain div. Compute motion inside seek(t) with these helpers, and give elements different start times. When the request gives a colour system, declare it as CSS variables on :root and use only them (plus tints and shades). Create elements once, outside seek; seek only updates them.
Every image listed as an asset must appear in the scene as <img src="assets/NAME"> with the exact name, sized by its stated aspect ratio, never redrawn, stretched or cropped, and animated as a hero element.
Tunable controls: put exactly one <script type="application/json" id="mcu-params">[{"key":"count","label":"Elements","min":10,"max":120,"step":1,"value":60}, ...]</script> in <head> listing 4 to 6 settings that change the look, such as element count, size, motion speed, glow or bloom strength, spread, depth or intensity (keys are letters or digits only). Inside seek(t) read each one with MCU.param('key', defaultValue) and use it for real: build the maximum number of elements once and show only the first N, scale sizes by it, multiply glow or blur radius by it. The listed value must be the setting your design uses by default, so with no changes the scene looks exactly as designed.
If needed, GSAP 3.12.5 may be loaded from cdnjs.cloudflare.com and must use a paused timeline controlled by seek(t). Output HTML only, without markdown fences or commentary.`;
type MotionImage = { label: string; mimeType: 'image/jpeg' | 'image/png'; base64: string; dataUrl: string };

const CUT_OFF = 'The AI model ran out of output length before finishing the scene. Choose a larger model (for example Gemini 3.5 Flash) or simplify the request.';

function normalizeMotionHtml(output: string) {
  const cleaned = output.trim().replace(/^\s*```(?:html)?\s*/i, '').replace(/```\s*$/, '').trim();
  const start = cleaned.search(/<!doctype\s+html|<html\b/i);
  const end = cleaned.toLowerCase().lastIndexOf('</html>');
  const html = start >= 0 && end >= start ? cleaned.slice(start, end + 7).trim() : cleaned;
  if (!/<html\b/i.test(html) || !/<body\b/i.test(html) || !/<\/html>/i.test(html)) {
    throw new Error('The AI response did not contain a usable motion scene. Please retry.');
  }
  return html;
}

function providerRequest(provider: string, model: string, apiKey: string, user: string, timeoutMs: number, images: MotionImage[], systemPrompt = SYSTEM) {
  if (provider === 'Google Gemini') {
    const modelName = encodeURIComponent(resolveModel(provider, model));
    const parts = [
      ...images.flatMap((image) => [{ text: image.label }, { inline_data: { mime_type: image.mimeType, data: image.base64 } }]),
      { text: user },
    ];
    return fetchWithTimeout(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: systemPrompt }] }, contents: [{ role: 'user', parts }], generationConfig: { temperature: 0.7, maxOutputTokens: 32_768 } }),
    }, timeoutMs).then(async (response) => {
      const data = await response.json().catch(() => ({})) as { candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } };
      if (!response.ok) throw Object.assign(new Error(data.error?.message || `Gemini error ${response.status}`), { status: response.status });
      if (data.candidates?.[0]?.finishReason === 'MAX_TOKENS') throw new Error(CUT_OFF);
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
    body: JSON.stringify({
      model: resolveModel(provider, model),
      // Qwen thinks by default, which spends the time and token budget before any HTML is written.
      ...(provider === 'Groq' && resolveModel(provider, model).startsWith('qwen/') ? { reasoning_effort: 'none' } : {}),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: images.length ? [
          ...images.flatMap((image) => [{ type: 'text', text: image.label }, { type: 'image_url', image_url: { url: image.dataUrl } }]),
          { type: 'text', text: user },
        ] : user },
      ],
      temperature: 0.7,
    }),
  }, timeoutMs).then(async (response) => {
    const data = await response.json().catch(() => ({})) as { choices?: Array<{ finish_reason?: string; message?: { content?: string } }>; error?: { message?: string } };
    if (!response.ok) throw Object.assign(new Error(data.error?.message || `${provider} error ${response.status}`), { status: response.status });
    if (data.choices?.[0]?.finish_reason === 'length') throw new Error(CUT_OFF);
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
      prompt?: string; duration?: number; provider?: string; model?: string; variationKey?: string;
      assets?: Array<{ name?: string; width?: number; height?: number; preview?: string }>; palette?: string[]; recent?: { styles?: unknown; palettes?: unknown }; current?: string; brand?: string; references?: string[]; fps?: number; seed?: number; resolution?: string; operation?: string; aspectRatio?: string; canvas?: { width?: number; height?: number };
    };
    const prompt = body.prompt?.trim() || '';
    const rawReferences = Array.isArray(body.references) ? body.references : [];
    if (rawReferences.length > 4) return NextResponse.json({ success: false, error: 'Add up to 4 reference frames.' }, { status: 400 });
    const references: MotionImage[] = [];
    let referenceBytes = 0;
    for (const value of rawReferences) {
      const match = typeof value === 'string' ? value.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/) : null;
      if (!match || match[1].length > 1_100_000) {
        return NextResponse.json({ success: false, error: 'Reference frames must be compressed JPEG images smaller than 850 KB each.' }, { status: 413 });
      }
      referenceBytes += match[1].length;
      references.push({ label: `Reference image ${references.length + 1} (style to follow; do not embed it):`, mimeType: 'image/jpeg', base64: match[1], dataUrl: value });
    }
    if (referenceBytes > 3_200_000) return NextResponse.json({ success: false, error: 'Reference images are too large. Add fewer or smaller images.' }, { status: 413 });
    const duration = Number(body.duration ?? 5);
    const fps = Number(body.fps ?? 30);
    const seed = Number(body.seed ?? 0);
    const variationKey = String(body.variationKey || seed).replace(/[^\w-]/g, '').slice(0, 64);
        const recent = body.recent && typeof body.recent === 'object' ? body.recent : {};
    const cleanList = (value: unknown) => (Array.isArray(value) ? value : []).filter((item): item is string => typeof item === 'string').map((item) => item.replace(/[^\w-]/g, '').slice(0, 40)).slice(0, 12);
    const designDirection = pickDirection(prompt, seed, { styles: cleanList(recent.styles), palettes: cleanList(recent.palettes) });
    const resolution = typeof body.resolution === 'string' ? body.resolution.slice(0, 16) : '1080p';
    const operation = body.operation === 'explain' ? 'explain' : 'generate';
    const abstractKind = (body as { kind?: string }).kind === 'abstract';
    const canvasWidth = Number(body.canvas?.width ?? 1920);
    const canvasHeight = Number(body.canvas?.height ?? 1080);
    const aspectRatio = typeof body.aspectRatio === 'string' ? body.aspectRatio.slice(0, 32) : '16:9';
    const provider = body.provider || 'Groq';
    const model = body.model || '';
    if (!prompt && !references.length) return NextResponse.json({ success: false, error: 'Describe the motion or add a reference frame first.' }, { status: 400 });
    if (prompt.length > 4000 || (body.current?.length ?? 0) > 100_000) return NextResponse.json({ success: false, error: 'Prompt or current scene is too large.' }, { status: 413 });
    if (!Number.isFinite(duration) || duration < 1 || duration > 60) return NextResponse.json({ success: false, error: 'Duration must be between 1 and 60 seconds.' }, { status: 400 });
    if (![24, 25, 30, 50, 60].includes(fps)) return NextResponse.json({ success: false, error: 'Choose a supported frame rate.' }, { status: 400 });
    if (!Number.isSafeInteger(seed) || seed < 0 || seed > 4_294_967_295) return NextResponse.json({ success: false, error: 'Seed must be an unsigned 32-bit integer.' }, { status: 400 });
    if (!['720p', '1080p', '1440p', '2k', '4k'].includes(resolution)) return NextResponse.json({ success: false, error: 'Choose a supported output size.' }, { status: 400 });
    if (!Number.isInteger(canvasWidth) || !Number.isInteger(canvasHeight) || canvasWidth < 64 || canvasHeight < 64 || canvasWidth > 7680 || canvasHeight > 7680 || canvasWidth * canvasHeight > 33_177_600) return NextResponse.json({ success: false, error: 'Canvas dimensions exceed the supported render limit.' }, { status: 400 });
    if (!['16:9', '9:16', '1:1', '4:5', 'Custom'].includes(aspectRatio)) return NextResponse.json({ success: false, error: 'Choose a supported aspect ratio.' }, { status: 400 });
    if (!['Groq', 'Google Gemini', 'OpenAI', 'OpenRouter', 'Mistral AI'].includes(provider)) return NextResponse.json({ success: false, error: 'Choose a supported AI provider.' }, { status: 400 });

    const stage = stageSize(canvasWidth, canvasHeight);
    const assets = (Array.isArray(body.assets) ? body.assets : []).slice(0, 10)
      .map((asset) => ({ ...asset, name: String(asset?.name || '').replace(/[^\w.-]/g, '') }))
      .filter((asset) => asset.name);
    const assetImages: MotionImage[] = [];
    for (const asset of assets) {
      const match = typeof asset.preview === 'string' && asset.preview.length <= 300_000 ? asset.preview.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/) : null;
      if (match) assetImages.push({ label: `Asset assets/${asset.name} looks like this:`, mimeType: 'image/png', base64: match[1], dataUrl: asset.preview as string });
    }
    const images = operation === 'explain' ? [] : [...references, ...assetImages].slice(0, MAX_IMAGES);
    const assetList = assets.map((asset) => {
      const size = Number(asset.width) > 0 && Number(asset.height) > 0 ? ` (${Math.round(Number(asset.width))}x${Math.round(Number(asset.height))}px)` : '';
      return `assets/${asset.name}${size}`;
    }).join(', ') || 'none';
    const palette = (Array.isArray(body.palette) ? body.palette : []).filter((color) => /^#[0-9a-f]{6}$/i.test(color)).slice(0, 6);
    const referenceBrief = references.length
      ? `\nThe reference images are the art direction. Before writing code, study their layout, shapes, illustration style, typography, lighting and mood, and reproduce that look closely as an original animated scene.${palette.length ? ` Use these colours sampled from them, most dominant first: ${palette.join(', ')}.` : ''}`
      : '';
    // The random direction only adds variety when nothing else defines the look.
    const direction = body.current || references.length ? '' : ` Art direction, to follow wherever the request leaves it open: ${designDirection.brief}`;
    const settingsBase = `Stage size: ${stage.width}x${stage.height} CSS pixels. Duration: ${duration} seconds. Frame rate: ${fps} FPS. Output target: ${resolution}, ${canvasWidth}×${canvasHeight} (${aspectRatio}). Random seed: ${seed}. Variation key: ${variationKey}. Available image assets: ${assetList}.\n${body.brand || ''}${referenceBrief}`;
    let settings = settingsBase;
    const withAnalysis = (analysis: string) => analysis ? `${settingsBase}\nWritten analysis of the reference images (follow it closely):\n${analysis}` : settingsBase;
    const buildUser = () => operation === 'explain'
      ? `Explain this animation source in concise, practical terms for its editor. Describe composition, timing, color/motion systems, and limitations. Do not output replacement HTML.\nPrompt: ${prompt || 'Explain this source.'}\nCanvas: ${canvasWidth}×${canvasHeight} (${aspectRatio}). Duration: ${duration}s at ${fps} FPS. Seed: ${seed}.\nCurrent HTML:\n${stripMotionKit(body.current || '')}`
      : body.current
        ? `${settings}\nCurrent HTML:\n${stripMotionKit(body.current)}\n\nChange request (apply exactly this, keep everything else, and return the whole document): ${prompt || 'Refine the current scene using the attached images.'}`
        : abstractKind
          ? `${settings}${palette.length ? ` Use this palette: ${palette.join(', ')}.` : ''}\n\nRequest: ${prompt || 'An abstract motion background.'}`
          : `${settings}${direction}\n\nRequest: ${prompt || 'Create an original animation inspired by the attached reference images.'}`;
    let referenceAnalysis = '';
    receipt = (await consumeCredits(userId, 1, 'Motion Studio generation', 'svg_motion', { usesOwnApiKey: true })).receipt;
    creditReserved = true;
    const analysisStarted = Date.now();
    if (references.length && !body.current && operation !== 'explain') {
      // First look at the references on their own, so the scene is built from a precise written brief as well as the pictures.
      try {
        const analysis = await runWithKeyPool(
          { userId, preferredProvider: provider, preferredModel: model, deadlineAt: Date.now() + 45_000, callTimeoutMs: 40_000 },
          ({ provider: keyProvider, apiKey: key, model: keyModel }, timeoutMs) => providerRequest(keyProvider, keyModel || model, key, `Analyse these reference images.${prompt ? ` The motion designer's request: ${prompt}` : ''}`, timeoutMs, references, REFERENCE_ANALYST),
        );
        referenceAnalysis = analysis.text.trim().slice(0, 2400);
        settings = withAnalysis(referenceAnalysis);
      } catch { /* the scene is still built from the images themselves */ }
    }
    const user = buildUser();
    const result = await runWithKeyPool(
      { userId, preferredProvider: provider, preferredModel: model, deadlineAt: Date.now() + Math.max(60_000, 112_000 - (Date.now() - analysisStarted)), callTimeoutMs: 90_000 },
      ({ provider: keyProvider, apiKey: key, model: keyModel }, timeoutMs) => providerRequest(keyProvider, keyModel || model, key, user, timeoutMs, images, operation === 'explain' ? 'Explain source code clearly. Return concise plain text or Markdown only; do not generate replacement code.' : SYSTEM + (abstractKind && !body.current ? ABSTRACT_RULES : '')),
    );
    if (operation === 'explain') return NextResponse.json({ success: true, explanation: result.text, provider: result.provider, model: result.model });
    const html = injectMotionKit(normalizeMotionHtml(result.text));
    const dependencies = Array.from(html.matchAll(/(?:src|href)=["'](https?:\/\/[^"']+)["']/gi), (match) => match[1]).filter((value, index, all) => all.indexOf(value) === index);
    const requiredAssets = assets.map((asset) => `assets/${asset.name}`);
    const manifest = {
      version: 1,
      source: { html },
      duration,
      fps,
      canvas: { width: canvasWidth, height: canvasHeight },
      assets: requiredAssets,
      dependencies,
      loop: { enabled: abstractKind || /\b(loop|seamless|repeat)\b/i.test(prompt), durationSeconds: duration },
      motionParameters: { seed },
      rendering: { frameSeek: 'window.seek(seconds)', preview: 'sandboxed iframe', outputResolution: resolution, deterministic: /window\.seek\s*=|function\s+seek\s*\(/i.test(html) },
      aspectRatio,
    };
    return NextResponse.json({ success: true, html, manifest, provider: result.provider, model: result.model, direction: body.current ? undefined : { style: designDirection.archetype.id, palette: designDirection.palette?.id } });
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
