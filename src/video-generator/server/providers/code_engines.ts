import { GoogleGenAI } from '@google/genai';
import { generateContentResilient } from '../geminiResilient.ts';
import type { ModelCapabilities } from '../../src/types/studio.ts';
import type { VideoProviderAdapter } from './types.ts';

const CODE_ENGINE_CAPABILITIES_BASE: Omit<ModelCapabilities, 'id' | 'label' | 'description' | 'creditCost'> = {
  supportedModes: ['text_to_video', 'image_to_video', 'first_frame'],
  durationsSec: [4, 5, 6, 8, 10, 12],
  aspectRatios: ['16:9', '9:16', '1:1', '4:3'],
  resolutions: ['720p', '1080p', '4k'],
  fpsOptions: [24, 30, 60],
  supportsCameraMovement: true,
  supportsMotionIntensity: true,
  supportsVisualStyle: true,
  supportsPromptStrength: true,
  supportsSeed: true,
  supportsNegativePrompt: true,
  supportsLoop: true,
  maxReferenceImages: 1,
};

export const geminiCodeAdapter: VideoProviderAdapter = {
  slug: 'gemini_code',
  name: 'Google Gemini Free (Code-to-Video)',
  description:
    'Built-in free-tier Code-to-Video engine using Gemini to orchestrate deterministic setT(t) SVG/Canvas animations, Adobe Stock backgrounds, and Vision QA.',
  docsUrl: 'https://ai.google.dev/gemini-api/docs',
  authScheme: 'Google AI Studio Key or Server GEMINI_API_KEY',
  apiStatus: 'free_built_in',
  apiStatusNote: 'Add your free Google AI Studio Gemini API key here (or set GEMINI_API_KEY in server secrets).',
  isCodeEngine: true,
  usesBuiltInEnvKey: true,
  models: [
    {
      ...CODE_ENGINE_CAPABILITIES_BASE,
      id: 'gemini-4-hydrogen',
      label: 'Gemini Free (Effect + Vision QA)',
      description:
        'Selects animation template, builds Zod-validated parameters, runs 6-frame Vision QA, and outputs H.264 MP4.',
      creditCost: 1,
    },
  ],
  async testConnection(apiKey: string) {
    const activeKey =
      apiKey && apiKey !== 'MY_GEMINI_API_KEY'
        ? apiKey
        : process.env.GEMINI_API_KEY?.trim() || '';
    if (!activeKey || activeKey === 'MY_GEMINI_API_KEY') {
      return {
        ok: false,
        message: 'Server GEMINI_API_KEY is missing. Configure GEMINI_API_KEY in AI Studio Secrets.',
      };
    }
    const ai = new GoogleGenAI({
      apiKey: activeKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const res = await generateContentResilient(ai, {
      contents: 'Reply with OK.',
    });
    const ok = Boolean(res.text?.trim());
    return {
      ok,
      message: ok
        ? 'Connected to Google Gemini Free Code-to-Video engine (gemini-4-hydrogen).'
        : 'Gemini returned an empty probe response.',
    };
  },
  async submitGeneration() {
    throw new Error('Code-to-Video engine runs through /api/procedural/* synchronous pipeline.');
  },
  async pollGeneration() {
    throw new Error('Code-to-Video engine runs through /api/procedural/* synchronous pipeline.');
  },
};

export const openRouterFreeAdapter: VideoProviderAdapter = {
  slug: 'openrouter_free',
  name: 'OpenRouter Free (Code-to-Video)',
  description:
    'Connect free OpenRouter :free LLM models (Llama 3.3, Gemma 3, Qwen 2.5, DeepSeek) to orchestrate procedural Code-to-Video animations.',
  docsUrl: 'https://openrouter.ai/models?max_price=0',
  authScheme: 'Authorization: Bearer <OPENROUTER_API_KEY>',
  apiStatus: 'free_tier_api',
  apiStatusNote: 'Supports OpenRouter :free models with zero cost per token. Uses server Vision QA if GEMINI_API_KEY is present.',
  isCodeEngine: true,
  usesBuiltInEnvKey: false,
  models: [
    {
      ...CODE_ENGINE_CAPABILITIES_BASE,
      id: 'meta-llama/llama-3.3-70b-instruct:free',
      label: 'Llama 3.3 70B (:free)',
      description: 'Strong free instruction model for structured parameter generation and free-form scenes.',
      creditCost: 1,
    },
    {
      ...CODE_ENGINE_CAPABILITIES_BASE,
      id: 'google/gemma-3-27b-it:free',
      label: 'Gemma 3 27B (:free)',
      description: 'Fast Google open weights model on OpenRouter free tier for parameter synthesis.',
      creditCost: 1,
    },
    {
      ...CODE_ENGINE_CAPABILITIES_BASE,
      id: 'qwen/qwen-2.5-72b-instruct:free',
      label: 'Qwen 2.5 72B (:free)',
      description: 'High-precision JSON schema and creative geometry parameterization on OpenRouter.',
      creditCost: 1,
    },
    {
      ...CODE_ENGINE_CAPABILITIES_BASE,
      id: 'deepseek/deepseek-chat-v3-0324:free',
      label: 'DeepSeek V3 (:free)',
      description: 'Strong coding & shader/Canvas2D free-form orchestration model on OpenRouter.',
      creditCost: 1,
    },
  ],
  async testConnection(apiKey: string, baseUrl: string) {
    const root = baseUrl.replace(/\/+$/, '');
    const res = await fetch(`${root}/auth/key`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) {
      const txt = await res.text();
      return { ok: false, message: `OpenRouter key check failed (${res.status}): ${txt.slice(0, 140)}` };
    }
    return { ok: true, message: 'OpenRouter API key verified and ready for free-tier Code-to-Video.' };
  },
  async submitGeneration() {
    throw new Error('Code-to-Video engine runs through /api/procedural/* pipeline.');
  },
  async pollGeneration() {
    throw new Error('Code-to-Video engine runs through /api/procedural/* pipeline.');
  },
};

export const openaiCodeAdapter: VideoProviderAdapter = {
  slug: 'openai_code',
  name: 'OpenAI (Code-to-Video)',
  description:
    'Connect an OpenAI API key (gpt-4o-mini / gpt-4.1-mini) to select effects, synthesize parameters, and write custom setT(t) scenes.',
  docsUrl: 'https://platform.openai.com/docs/api-reference/chat',
  authScheme: 'Authorization: Bearer <OPENAI_API_KEY>',
  apiStatus: 'free_tier_api',
  apiStatusNote: 'Uses OpenAI Chat Completions JSON mode to drive the deterministic setT(t) render engine.',
  isCodeEngine: true,
  usesBuiltInEnvKey: false,
  models: [
    {
      ...CODE_ENGINE_CAPABILITIES_BASE,
      id: 'gpt-4o-mini',
      label: 'GPT-4o mini (Fast Code-to-Video)',
      description: 'Low-latency JSON schema parameter synthesis and visual style orchestration.',
      creditCost: 1,
    },
    {
      ...CODE_ENGINE_CAPABILITIES_BASE,
      id: 'gpt-4.1-mini',
      label: 'GPT-4.1 mini (Precision Code)',
      description: 'High-accuracy template parameterization and custom free-form Canvas2D setT(t) coding.',
      creditCost: 1,
    },
  ],
  async testConnection(apiKey: string, baseUrl: string) {
    const root = baseUrl.replace(/\/+$/, '');
    const res = await fetch(`${root}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) {
      const txt = await res.text();
      return { ok: false, message: `OpenAI auth check failed (${res.status}): ${txt.slice(0, 140)}` };
    }
    return { ok: true, message: 'OpenAI API key verified for Code-to-Video orchestration.' };
  },
  async submitGeneration() {
    throw new Error('Code-to-Video engine runs through /api/procedural/* pipeline.');
  },
  async pollGeneration() {
    throw new Error('Code-to-Video engine runs through /api/procedural/* pipeline.');
  },
};
