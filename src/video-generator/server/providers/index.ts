import type { ProviderSlug } from '../../src/types/studio.ts';
import {
  geminiCodeAdapter,
  openaiCodeAdapter,
  openRouterFreeAdapter,
} from './code_engines.ts';
import { falAdapter } from './fal.ts';
import { runwayAdapter } from './runway.ts';
import type { VideoProviderAdapter } from './types.ts';

export const PROVIDER_ADAPTERS: Record<ProviderSlug, VideoProviderAdapter> = {
  gemini_code: geminiCodeAdapter,
  openrouter_free: openRouterFreeAdapter,
  openai_code: openaiCodeAdapter,
  fal: falAdapter,
  runway: runwayAdapter,
};

export function getProviderAdapter(slug: ProviderSlug): VideoProviderAdapter {
  const adapter = PROVIDER_ADAPTERS[slug];
  if (!adapter) {
    throw new Error(`Unsupported provider: ${slug}`);
  }
  return adapter;
}
