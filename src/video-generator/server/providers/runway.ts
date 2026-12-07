import { buildEnrichedPrompt, type VideoProviderAdapter } from './types.ts';

function mapRunwayRatio(aspectRatio: string): string {
  switch (aspectRatio) {
    case '9:16':
      return '720:1280';
    case '1:1':
      return '960:960';
    case '4:3':
      return '1104:832';
    case '16:9':
    default:
      return '1280:720';
  }
}

export const runwayAdapter: VideoProviderAdapter = {
  slug: 'runway',
  name: 'Runway ML',
  description: 'Official Runway Gen-4.5 and Gen-4 Turbo cinematic text-to-video and image-to-video API.',
  docsUrl: 'https://docs.dev.runwayml.com',
  authScheme: 'Bearer token + X-Runway-Version: 2024-11-06',
  apiStatus: 'verified_rest',
  apiStatusNote: 'Official public Developer REST API (api.dev.runwayml.com/v1).',
  models: [
    {
      id: 'gen4.5',
      label: 'Gen-4.5',
      description: 'Flagship cinematic fidelity for text-to-video and image-to-video.',
      creditCost: 12,
      supportedModes: ['text_to_video', 'image_to_video', 'first_frame'],
      durationsSec: [5, 10],
      aspectRatios: ['16:9', '9:16', '1:1', '4:3'],
      resolutions: ['720p', '1080p'],
      fpsOptions: [],
      supportsCameraMovement: true,
      supportsMotionIntensity: true,
      supportsVisualStyle: true,
      supportsPromptStrength: false,
      supportsSeed: true,
      supportsNegativePrompt: false,
      supportsLoop: false,
      maxReferenceImages: 0,
    },
    {
      id: 'gen4_turbo',
      label: 'Gen-4 Turbo',
      description: 'Fast image-to-video motion synthesis from a starting keyframe.',
      creditCost: 8,
      supportedModes: ['image_to_video', 'first_frame'],
      durationsSec: [5, 10],
      aspectRatios: ['16:9', '9:16', '1:1', '4:3'],
      resolutions: ['720p'],
      fpsOptions: [],
      supportsCameraMovement: true,
      supportsMotionIntensity: true,
      supportsVisualStyle: true,
      supportsPromptStrength: false,
      supportsSeed: true,
      supportsNegativePrompt: false,
      supportsLoop: false,
      maxReferenceImages: 0,
    },
    {
      id: 'gen3a_turbo',
      label: 'Gen-3 Alpha Turbo',
      description: 'Rapid image-to-video generation with low turnaround.',
      creditCost: 6,
      supportedModes: ['image_to_video', 'first_frame'],
      durationsSec: [5, 10],
      aspectRatios: ['16:9', '9:16'],
      resolutions: ['720p'],
      fpsOptions: [],
      supportsCameraMovement: true,
      supportsMotionIntensity: false,
      supportsVisualStyle: true,
      supportsPromptStrength: false,
      supportsSeed: true,
      supportsNegativePrompt: false,
      supportsLoop: false,
      maxReferenceImages: 0,
    },
  ],

  async testConnection(apiKey, baseUrl) {
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/organization`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'X-Runway-Version': '2024-11-06',
      },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) {
      const text = await res.text();
      return { ok: false, message: `Runway API ${res.status}: ${text.slice(0, 180)}` };
    }
    const data = (await res.json()) as { creditBalance?: number; tier?: { maxMonthlyCreditSpend?: number } };
    return {
      ok: true,
      message: `Connected to Runway ML${typeof data.creditBalance === 'number' ? ` (Org credits: ${data.creditBalance})` : ''}.`,
    };
  },

  async submitGeneration(payload) {
    const base = payload.baseUrl.replace(/\/$/, '');
    const isImageMode = payload.mode === 'image_to_video' || payload.mode === 'first_frame';
    if (isImageMode && !payload.firstFrameDataUri) {
      throw new Error('Runway image-to-video requires a starting frame image.');
    }
    const endpoint = isImageMode ? `${base}/image_to_video` : `${base}/text_to_video`;
    const body: Record<string, unknown> = {
      model: payload.modelId,
      promptText: buildEnrichedPrompt(payload.prompt, payload.settings).slice(0, 1000),
      ratio: mapRunwayRatio(payload.settings.aspectRatio),
      duration: payload.settings.durationSec >= 10 ? 10 : 5,
    };
    if (isImageMode && payload.firstFrameDataUri) {
      body.promptImage = payload.firstFrameDataUri;
    }
    if (typeof payload.settings.seed === 'number') {
      body.seed = payload.settings.seed;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${payload.apiKey}`,
        'X-Runway-Version': '2024-11-06',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25000),
    });

    const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string; message?: string };
    if (!res.ok || !data.id) {
      throw new Error(`Runway submission failed (${res.status}): ${data.error || data.message || 'Unknown error'}`);
    }

    return {
      providerJobId: data.id,
      rawStatus: 'PENDING',
      progress: 0,
    };
  },

  async pollGeneration({ apiKey, baseUrl, providerJobId }) {
    const base = baseUrl.replace(/\/$/, '');
    const res = await fetch(`${base}/tasks/${encodeURIComponent(providerJobId)}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'X-Runway-Version': '2024-11-06',
      },
      signal: AbortSignal.timeout(15000),
    });

    const data = (await res.json().catch(() => ({}))) as {
      status?: string;
      progress?: number;
      output?: string[];
      failure?: string;
      failureCode?: string;
    };

    if (!res.ok) {
      throw new Error(`Runway status check failed (${res.status})`);
    }

    const status = data.status || 'PENDING';
    if (status === 'SUCCEEDED') {
      const videoUrl = data.output?.[0];
      if (!videoUrl) {
        return { status: 'failed', rawStatus: status, progress: null, error: 'Runway completed without an output video URL.' };
      }
      return { status: 'completed', rawStatus: status, progress: 1, videoUrl, mimeType: 'video/mp4' };
    }
    if (status === 'FAILED' || status === 'CANCELLED') {
      return {
        status: 'failed',
        rawStatus: status,
        progress: null,
        error: data.failure || data.failureCode || `Runway task ${status.toLowerCase()}.`,
      };
    }
    return {
      status: 'processing',
      rawStatus: status,
      progress: typeof data.progress === 'number' ? data.progress : null,
    };
  },
};
