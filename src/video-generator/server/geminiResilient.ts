import type { GoogleGenAI } from '@google/genai';

type GenerateParams = Parameters<GoogleGenAI['models']['generateContent']>[0];
type GenerateResult = Awaited<ReturnType<GoogleGenAI['models']['generateContent']>>;

/**
 * Primary model + fallbacks. Override from environment / Secrets:
 *   GEMINI_MODEL=gemini-4-hydrogen
 *   GEMINI_FALLBACK_MODELS=gemini-3.7-flash,gemini-3.5-flash-lite
 * A fallback that does not exist for your key (404) is simply skipped.
 */
export function getGeminiModelChain(): string[] {
  const primary = process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';
  const fallbacks = (process.env.GEMINI_FALLBACK_MODELS?.trim() || 'gemini-3.7-flash,gemini-3.5-flash-lite')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  return Array.from(new Set([primary, ...fallbacks]));
}

function errorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

function errorStatus(err: unknown): number | null {
  const direct = (err as { status?: unknown; code?: unknown } | null) || {};
  if (typeof direct.status === 'number') return direct.status;
  if (typeof direct.code === 'number') return direct.code;
  const m = errorText(err).match(/"code"\s*:\s*(\d{3})/) || errorText(err).match(/\b(4\d\d|5\d\d)\b/);
  return m ? Number(m[1]) : null;
}

/** 503 / 500 / 504 / overloaded / network blips: worth retrying on the same model. */
export function isTransientGeminiError(err: unknown): boolean {
  const status = errorStatus(err);
  const lower = errorText(err).toLowerCase();
  return (
    status === 503 ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('deadline') ||
    lower.includes('fetch failed') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('socket hang up')
  );
}

function isModelMissingError(err: unknown): boolean {
  const status = errorStatus(err);
  const lower = errorText(err).toLowerCase();
  return status === 404 || lower.includes('not_found') || lower.includes('is not found');
}

function isQuotaError(err: unknown): boolean {
  const status = errorStatus(err);
  const lower = errorText(err).toLowerCase();
  return status === 429 || lower.includes('resource_exhausted') || lower.includes('quota');
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Drop-in replacement for ai.models.generateContent that survives Google's
 * "503 UNAVAILABLE - model is experiencing high demand" spikes:
 *   1. retries the same model with exponential backoff + jitter
 *   2. then falls through to the next model in the chain
 * Auth errors (401/403) and bad requests (400) are thrown immediately.
 */
export async function generateContentResilient(
  ai: GoogleGenAI,
  request: Omit<GenerateParams, 'model'> & { model?: string },
  opts: { attemptsPerModel?: number; deadlineMs?: number } = {}
): Promise<GenerateResult> {
  const attemptsPerModel = opts.attemptsPerModel ?? 3;
  const deadline = Date.now() + (opts.deadlineMs ?? 60000);
  const chain = request.model
    ? Array.from(new Set([request.model, ...getGeminiModelChain()]))
    : getGeminiModelChain();

  let lastErr: unknown = null;

  for (const model of chain) {
    for (let attempt = 0; attempt < attemptsPerModel; attempt++) {
      if (Date.now() > deadline) {
        throw lastErr ?? new Error('Gemini request deadline exceeded.');
      }
      try {
        return await ai.models.generateContent({ ...request, model } as GenerateParams);
      } catch (err) {
        lastErr = err;
        if (isModelMissingError(err) || isQuotaError(err)) break; // try next model
        if (!isTransientGeminiError(err)) throw err; // auth / bad request: no point retrying
        if (attempt < attemptsPerModel - 1) {
          const backoff = 1200 * 2 ** attempt + Math.floor(Math.random() * 600);
          console.warn(
            `[gemini] ${model} unavailable (attempt ${attempt + 1}/${attemptsPerModel}), retrying in ${backoff}ms`
          );
          await sleep(backoff);
        } else {
          console.warn(`[gemini] ${model} still unavailable, trying next fallback model if any.`);
        }
      }
    }
  }

  throw lastErr ?? new Error('All Gemini models failed.');
}
