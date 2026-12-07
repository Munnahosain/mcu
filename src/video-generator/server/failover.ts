import { isTransientGeminiError } from './geminiResilient.ts';
import { getProviderAdapter } from './providers/index.ts';
import { store } from './store.ts';
import type { ProviderSlug } from '../src/types/studio.ts';

export type FailoverGroup = 'code_engine' | 'video_api' | 'text_llm';

export interface FailoverCandidate {
  providerSlug: ProviderSlug;
  providerName: string;
  modelId: string;
  keyId: string;
  keyLabel: string;
  apiKey: string;
  baseUrl: string;
  isFallbackProvider: boolean;
}

const CODE_ENGINE_SLUGS: ProviderSlug[] = ['gemini_code', 'openrouter_free', 'openai_code'];
const VIDEO_API_SLUGS: ProviderSlug[] = ['fal', 'runway'];
const TEXT_LLM_SLUGS: ProviderSlug[] = ['gemini_code', 'openrouter_free', 'openai_code'];

function slugsForGroup(group: FailoverGroup): ProviderSlug[] {
  if (group === 'code_engine') return CODE_ENGINE_SLUGS;
  if (group === 'video_api') return VIDEO_API_SLUGS;
  return TEXT_LLM_SLUGS;
}

export function classifyApiError(err: unknown): {
  cooldownMs: number;
  reason: string;
  isQuotaOrLimit: boolean;
} {
  const msg = err instanceof Error ? err.message : String(err || 'Unknown API error');
  const lower = msg.toLowerCase();

  if (
    /\b429\b/.test(lower) ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('quota') ||
    lower.includes('limit exceeded') ||
    lower.includes('credit') ||
    /\b402\b/.test(lower)
  ) {
    return { cooldownMs: 5 * 60 * 1000, reason: msg, isQuotaOrLimit: true };
  }

  if (
    /\b401\b/.test(lower) ||
    /\b403\b/.test(lower) ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('unauthorized')
  ) {
    return { cooldownMs: 10 * 60 * 1000, reason: msg, isQuotaOrLimit: false };
  }

  // Temporary provider overload (e.g. Gemini 503 "high demand"): short cooldown, key is NOT bad.
  if (isTransientGeminiError(err)) {
    return { cooldownMs: 10 * 1000, reason: msg, isQuotaOrLimit: false };
  }

  return { cooldownMs: 60 * 1000, reason: msg, isQuotaOrLimit: false };
}

export function buildFailoverCandidates(params: {
  preferredSlug: ProviderSlug;
  preferredModelId?: string;
  group: FailoverGroup;
}): FailoverCandidate[] {
  const allowedSlugs = slugsForGroup(params.group);
  const autoFailover = store.state.systemConfig.autoFailover !== false;

  const orderedSlugs: ProviderSlug[] = [params.preferredSlug];
  if (autoFailover) {
    for (const slug of allowedSlugs) {
      if (slug !== params.preferredSlug) orderedSlugs.push(slug);
    }
  }

  const healthyList: FailoverCandidate[] = [];
  const cooldownFallbackList: FailoverCandidate[] = [];

  for (const slug of orderedSlugs) {
    const stored = store.state.providers.find((p) => p.slug === slug);
    const adapter = getProviderAdapter(slug);
    const isPrimary = slug === params.preferredSlug;

    // For secondary providers, only rotate into enabled providers
    if (!stored || (!isPrimary && !stored.enabled)) continue;
    if (isPrimary && !stored.enabled && !autoFailover) continue;

    const keys = store.getCandidateKeysForProvider(slug, { includeCooldown: true });
    if (keys.length === 0) continue;

    // If primary provider was disabled manually, skip it only if secondary providers have keys
    const modelId =
      isPrimary && params.preferredModelId ? params.preferredModelId : stored.defaultModel;

    for (const k of keys) {
      const candidate: FailoverCandidate = {
        providerSlug: slug,
        providerName: adapter.name,
        modelId,
        keyId: k.keyId,
        keyLabel: k.label,
        apiKey: k.key,
        baseUrl: stored.baseUrl,
        isFallbackProvider: !isPrimary,
      };
      if (k.cooldownUntil === null && stored.enabled) {
        healthyList.push(candidate);
      } else {
        cooldownFallbackList.push(candidate);
      }
    }
  }

  // Prefer all healthy keys across enabled providers first, then cooled-down keys as last resort
  return healthyList.length > 0 ? [...healthyList, ...cooldownFallbackList] : cooldownFallbackList;
}

export async function executeWithFailover<T>(params: {
  preferredSlug: ProviderSlug;
  preferredModelId?: string;
  group: FailoverGroup;
  actorEmail?: string;
  task: (candidate: FailoverCandidate) => Promise<T>;
}): Promise<{
  result: T;
  used: FailoverCandidate;
  failoverNote?: string;
}> {
  const candidates = buildFailoverCandidates({
    preferredSlug: params.preferredSlug,
    preferredModelId: params.preferredModelId,
    group: params.group,
  });

  if (candidates.length === 0) {
    const adapter = getProviderAdapter(params.preferredSlug);
    throw new Error(`No active API keys available for ${adapter.name}. Add a key in API Vault.`);
  }

  let lastError: Error | null = null;
  let attempts = 0;

  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i];
    attempts += 1;
    try {
      const result = await params.task(cand);
      store.markKeySuccess(cand.providerSlug, cand.keyId);

      let failoverNote: string | undefined;
      if (i > 0) {
        failoverNote = cand.isFallbackProvider
          ? `Auto-switched to ${cand.providerName} (${cand.keyLabel})`
          : `Rotated to ${cand.providerName} (${cand.keyLabel})`;
        store.logActivity({
          userId: null,
          actorEmail: params.actorEmail || 'studio-failover',
          action: 'provider.failover',
          target: `${cand.providerSlug}/${cand.keyLabel}`,
          details: failoverNote,
          level: 'warn',
        });
      }
      return { result, used: cand, failoverNote };
    } catch (err) {
      const { cooldownMs, reason } = classifyApiError(err);
      store.markKeyCooldown(cand.providerSlug, cand.keyId, cooldownMs, reason);
      lastError = err instanceof Error ? err : new Error(reason);
    }
  }

  throw lastError || new Error(`All ${attempts} API keys failed.`);
}
