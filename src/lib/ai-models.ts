export type AIModel = {
  id: string;
  label: string;
  badge?: string;
};

export const AI_PROVIDERS: Record<string, AIModel[]> = {
  Groq: [
    { id: "qwen/qwen3.8-27b", label: "Qwen 3.8 27B Vision", badge: "Preview" },
  ],
  "Google Gemini": [
    { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite", badge: "Fast" },
    { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash Lite", badge: "Fast" },
    { id: "gemini-3.5-flash", label: "Gemini 3.5 Flash" },
    { id: "gemini-flash-latest", label: "Gemini Flash (Latest)", badge: "Latest" },
  ],
  OpenAI: [
    { id: "gpt-4.1-mini", label: "GPT-4.1 Mini Vision", badge: "Fast" },
    { id: "gpt-4.1", label: "GPT-4.1 Vision", badge: "Pro" },
    { id: "gpt-4o", label: "GPT-4o Vision" },
  ],
  "Mistral AI": [
    { id: "pixtral-large-latest", label: "Pixtral Large", badge: "Pro" },
    { id: "pixtral-12b-2409", label: "Pixtral 12B" },
  ],
  OpenRouter: [
    { id: "google/gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite", badge: "Fast" },
    { id: "google/gemini-3.5-flash", label: "Gemini 3.5 Flash" },
    { id: "meta-llama/llama-4-maverick", label: "Llama 4 Maverick" },
    { id: "anthropic/claude-3.7-sonnet", label: "Claude 3.7 Sonnet" },
  ],
};

export const AI_PROVIDER_NAMES = Object.keys(AI_PROVIDERS);

export const AI_DEFAULT_MODELS: Record<string, string> = Object.fromEntries(
  Object.entries(AI_PROVIDERS).map(([provider, models]) => [provider, models[0].id])
);

/** Models that providers have shut down or closed to new accounts. Saved settings may still name them. */
const RETIRED_MODELS: Record<string, RegExp> = {
  Groq: /llama-4|llava|qwen3\.6/,
  OpenRouter: /^google\/gemini-2\./,
  "Google Gemini": /^gemini-(1\.|2\.)|^gemini-3\.1-flash(-lite)?-preview$/,
};

export function resolveModel(provider: string, model?: string): string {
  if (!model || RETIRED_MODELS[provider]?.test(model)) return AI_DEFAULT_MODELS[provider] ?? "";
  return model;
}
