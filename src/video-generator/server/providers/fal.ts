import { buildEnrichedPrompt, type VideoProviderAdapter } from './types.ts';

export const falAdapter: VideoProviderAdapter = {
  slug: 'fal',
  name: 'fal.ai Queue',
  description: 'Unified low-latency queue gateway for Kling, Wan 2.1, Minimax Hailuo, and Hunyuan Video.',
  docsUrl: 'https://docs.fal.ai',
  authScheme: 'Authorization: Key <FAL_KEY>',
  apiStatus: 'verified_rest',
  apiStatusNote: 'Official public queue REST API (queue.fal.run).',
  models: [
    {
      id: 'fal-ai/kling-video/v1.6/pro/text-to-video',
      label: 'Kling 1.6 Pro (via fal.ai)',
      description: 'Cinema-grade motion and lighting stability via fal.ai queue.',
      creditCost: 10,
      supportedModes: ['text_to_video', 'image_to_video', 'first_frame'],
      durationsSec: [5, 10],
      aspectRatios: ['16:9', '9:16', '1:1'],
      resolutions: ['720p', '1080p'],
      fpsOptions: [],
      supportsCameraMovement: true,
      supportsMotionIntensity: false,
      supportsVisualStyle: true,
      supportsPromptStrength: true,
      supportsSeed: false,
      supportsNegativePrompt: true,
      supportsLoop: false,
      maxReferenceImages: 0,
    },
    {
      id: 'fal-ai/minimax/video-01',
      label: 'Minimax Hailuo 01',
      description: 'Fluid organic motion, water, smoke, and abstract transitions.',
      creditCost: 9,
      supportedModes: ['text_to_video', 'image_to_video', 'first_frame'],
      durationsSec: [6],
      aspectRatios: ['16:9'],
      resolutions: ['720p'],
      fpsOptions: [],
      supportsCameraMovement: true,
      supportsMotionIntensity: false,
      supportsVisualStyle: true,
      supportsPromptStrength: false,
      supportsSeed: false,
      supportsNegativePrompt: false,
      supportsLoop: false,
      maxReferenceImages: 0,
    },
    {
      id: 'fal-ai/wan-t2v',
      label: 'Wan 2.1 Video',
      description: 'Open-weights high-coherence video synthesis with seed & negative prompt control.',
      creditCost: 7,
      supportedModes: ['text_to_video', 'image_to_video', 'first_frame'],
      durationsSec: [5],
      aspectRatios: ['16:9', '9:16'],
      resolutions: ['480p', '720p'],
      fpsOptions: [16, 24],
      supportsCameraMovement: true,
      supportsMotionIntensity: true,
      supportsVisualStyle: true,
      supportsPromptStrength: true,
      supportsSeed: true,
      supportsNegativePrompt: true,
      supportsLoop: false,
      maxReferenceImages: 0,
    },
    {
      id: 'fal-ai/hunyuan-video',
      label: 'Hunyuan Video',
      description: 'High-detail textures and atmospheric volumetric scenes.',
      creditCost: 8,
      supportedModes: ['text_to_video'],
      durationsSec: [5],
      aspectRatios: ['16:9', '9:16', '1:1'],
      resolutions: ['720p'],
      fpsOptions: [24],
      supportsCameraMovement: true,
      supportsMotionIntensity: false,
      supportsVisualStyle: true,
      supportsPromptStrength: true,
      supportsSeed: true,
      supportsNegativePrompt: false,
      supportsLoop: false,
      maxReferenceImages: 0,
    },
  ],

  async testConnection(apiKey) {
    // Verify API key against fal.ai authenticated endpoint
    const res = await fetch('https://queue.fal.run/fal-ai/wan-t2v/requests/non-existent-healthcheck-id/status', {
      method: 'GET',
      headers: {
        Authorization: `Key ${apiKey}`,
      },
      signal: AbortSignal.timeout(12000),
    });
    if (res.status === 401 || res.status === 403) {
      return { ok: false, message: `fal.ai rejected the API key (${res.status}).` };
    }
    return { ok: true, message: 'fal.ai key verified against queue.fal.run.' };
  },

  async submitGeneration(payload) {
    const base = payload.baseUrl.replace(/\/$/, '');
    let modelPath = payload.modelId;
    if (
      (payload.mode === 'image_to_video' || payload.mode === 'first_frame') &&
      modelPath === 'fal-ai/kling-video/v1.6/pro/text-to-video'
    ) {
      modelPath = 'fal-ai/kling-video/v1.6/pro/image-to-video';
    } else if (
      (payload.mode === 'image_to_video' || payload.mode === 'first_frame') &&
      modelPath === 'fal-ai/wan-t2v'
    ) {
      modelPath = 'fal-ai/wan-i2v';
    } else if (
      (payload.mode === 'image_to_video' || payload.mode === 'first_frame') &&
      modelPath === 'fal-ai/minimax/video-01'
    ) {
      modelPath = 'fal-ai/minimax/video-01/image-to-video';
    }

    const input: Record<string, unknown> = {
      prompt: buildEnrichedPrompt(payload.prompt, payload.settings),
      aspect_ratio: payload.settings.aspectRatio,
    };

    if (payload.negativePrompt) {
      input.negative_prompt = payload.negativePrompt;
    }
    if (typeof payload.settings.seed === 'number') {
      input.seed = payload.settings.seed;
    }
    if (typeof payload.settings.promptStrength === 'number') {
      input.cfg_scale = payload.settings.promptStrength;
    }
    if (payload.settings.durationSec && modelPath.includes('kling')) {
      input.duration = payload.settings.durationSec >= 10 ? '10' : '5';
    }
    if ((payload.mode === 'image_to_video' || payload.mode === 'first_frame') && payload.firstFrameDataUri) {
      input.image_url = payload.firstFrameDataUri;
    }

    const res = await fetch(`${base}/${modelPath}`, {
      method: 'POST',
      headers: {
        Authorization: `Key ${payload.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(25000),
    });

    const data = (await res.json().catch(() => ({}))) as {
      request_id?: string;
      status_url?: string;
      response_url?: string;
      detail?: string;
    };

    if (!res.ok || !data.request_id) {
      throw new Error(`fal.ai submission failed (${res.status}): ${data.detail || 'Unknown error'}`);
    }

    return {
      providerJobId: data.request_id,
      rawStatus: 'IN_QUEUE',
      progress: null,
      meta: {
        statusUrl: data.status_url || '',
        responseUrl: data.response_url || '',
        modelPath,
      },
    };
  },

  async pollGeneration({ apiKey, baseUrl, providerJobId, modelId, meta }) {
    const modelPath = meta?.modelPath || modelId;
    const statusUrl =
      meta?.statusUrl || `${baseUrl.replace(/\/$/, '')}/${modelPath}/requests/${encodeURIComponent(providerJobId)}/status`;
    const responseUrl =
      meta?.responseUrl || `${baseUrl.replace(/\/$/, '')}/${modelPath}/requests/${encodeURIComponent(providerJobId)}`;

    const statusRes = await fetch(statusUrl, {
      method: 'GET',
      headers: { Authorization: `Key ${apiKey}` },
      signal: AbortSignal.timeout(15000),
    });

    const statusData = (await statusRes.json().catch(() => ({}))) as {
      status?: string;
      queue_position?: number;
      error?: string;
    };

    if (!statusRes.ok) {
      throw new Error(`fal.ai status check failed (${statusRes.status})`);
    }

    const rawStatus = statusData.status || 'IN_QUEUE';
    if (rawStatus === 'COMPLETED') {
      const resultRes = await fetch(responseUrl, {
        method: 'GET',
        headers: { Authorization: `Key ${apiKey}` },
        signal: AbortSignal.timeout(20000),
      });
      const resultData = (await resultRes.json().catch(() => ({}))) as {
        video?: { url?: string; content_type?: string };
        error?: string;
      };
      if (!resultRes.ok || !resultData.video?.url) {
        return {
          status: 'failed',
          rawStatus: 'COMPLETED_NO_OUTPUT',
          progress: null,
          error: resultData.error || 'fal.ai completed without returning a video URL.',
        };
      }
      return {
        status: 'completed',
        rawStatus: 'COMPLETED',
        progress: 1,
        videoUrl: resultData.video.url,
        mimeType: resultData.video.content_type || 'video/mp4',
      };
    }

    if (rawStatus === 'FAILED') {
      return {
        status: 'failed',
        rawStatus,
        progress: null,
        error: statusData.error || 'fal.ai job failed.',
      };
    }

    return {
      status: 'processing',
      rawStatus:
        typeof statusData.queue_position === 'number'
          ? `${rawStatus} (queue #${statusData.queue_position})`
          : rawStatus,
      progress: null,
    };
  },
};
