import type {
  ApiAvailabilityStatus,
  GenerationMode,
  GenerationSettings,
  ModelCapabilities,
  ProviderSlug,
} from '../../src/types/studio.ts';

export interface ProviderSubmitPayload {
  apiKey: string;
  baseUrl: string;
  modelId: string;
  mode: GenerationMode;
  prompt: string;
  negativePrompt: string;
  settings: GenerationSettings;
  firstFrameDataUri?: string;
  endFrameDataUri?: string;
  referenceImageDataUris?: string[];
  webhookUrl?: string;
}

export interface ProviderSubmitResult {
  providerJobId: string;
  rawStatus: string;
  progress: number | null;
  meta?: Record<string, string>;
}

export interface ProviderPollResult {
  status: 'processing' | 'completed' | 'failed';
  rawStatus: string;
  progress: number | null;
  videoUrl?: string;
  videoBase64?: string;
  mimeType?: string;
  error?: string;
}

export interface ProviderTestResult {
  ok: boolean;
  message: string;
}

export interface VideoProviderAdapter {
  slug: ProviderSlug;
  name: string;
  description: string;
  docsUrl: string;
  authScheme: string;
  apiStatus: ApiAvailabilityStatus;
  apiStatusNote: string;
  isCodeEngine?: boolean;
  usesBuiltInEnvKey?: boolean;
  models: ModelCapabilities[];
  testConnection(apiKey: string, baseUrl: string): Promise<ProviderTestResult>;
  submitGeneration(payload: ProviderSubmitPayload): Promise<ProviderSubmitResult>;
  pollGeneration(params: {
    apiKey: string;
    baseUrl: string;
    providerJobId: string;
    modelId: string;
    mode: GenerationMode;
    meta?: Record<string, string>;
  }): Promise<ProviderPollResult>;
}

export function buildEnrichedPrompt(prompt: string, settings: GenerationSettings): string {
  const parts = [prompt.trim()];
  if (settings.cameraMovement && settings.cameraMovement !== 'Auto') {
    parts.push(`Camera movement: ${settings.cameraMovement}`);
  }
  if (settings.visualStyle && settings.visualStyle !== 'Natural') {
    parts.push(`Visual style: ${settings.visualStyle}`);
  }
  if (settings.motionIntensity) {
    parts.push(`Motion intensity: ${settings.motionIntensity}`);
  }
  return parts.join('. ');
}
