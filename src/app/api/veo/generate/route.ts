import { GoogleGenAI } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUserId } from '@/server/auth/request-auth';
import { enforceRateLimit } from '@/server/auth/rate-limit';
import { resolveUserApiKey } from '@/server/services/vision-service';
import { getFeatureFlagDenial } from '@/server/services/feature-flag-service';
import { recordVeoOperation } from '@/server/services/veo-operations';

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  let userId: string | null = null;

  try {
    userId = await getAuthenticatedUserId(req);
    if (!userId) {
      return NextResponse.json(
        { error: 'Authentication required to generate videos.' },
        { status: 401 }
      );
    }

    const featureDenial = await getFeatureFlagDenial(userId, 'ai_tools', 'AI generation');
    if (featureDenial) return NextResponse.json({ error: featureDenial }, { status: 403 });

    const rateLimitError = await enforceRateLimit(req, userId, {
      limit: 6,
      windowMs: 60 * 1000,
      keyPrefix: 'veo-generate',
    });
    if (rateLimitError) return rateLimitError;

    const storedGeminiKey = await resolveUserApiKey(userId, 'Google Gemini');
    const apiKey = storedGeminiKey?.apiKey;

    if (!apiKey) {
      return NextResponse.json(
        { error: 'Google Gemini API key is not configured. Add your key in Settings or contact the administrator.' },
        { status: 503 }
      );
    }

    const body = await req.json();
    const { prompt, image, aspectRatio = '16:9', resolution = '720p' } = body;

    if (!prompt && !image) {
      return NextResponse.json(
        { error: 'Please provide either a prompt or an image to animate.' },
        { status: 400 }
      );
    }

    const validAspectRatios = ['16:9', '9:16'];
    const selectedAspectRatio = validAspectRatios.includes(aspectRatio) ? aspectRatio : '16:9';


    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    let imagePayload: { imageBytes: string; mimeType: string } | undefined = undefined;
    if (image && typeof image === 'string') {
      let base64Data = image;
      let mimeType = 'image/png';
      const match = image.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        mimeType = match[1];
        base64Data = match[2];
      }
      imagePayload = {
        imageBytes: base64Data,
        mimeType,
      };
    }

    const videoConfig = {
      numberOfVideos: 1,
      resolution: resolution === '1080p' ? '1080p' : '720p',
      aspectRatio: selectedAspectRatio as '16:9' | '9:16',
    };

    // Use veo-3.1-fast-generate-preview per requirement
    const operation = await ai.models.generateVideos({
      model: 'veo-3.1-fast-generate-preview',
      prompt: prompt || (imagePayload ? 'Animate this visual with smooth natural motion' : 'Cinematic motion graphic'),
      ...(imagePayload ? { image: imagePayload } : {}),
      config: videoConfig,
    });

    if (!operation.name) throw new Error('Video generation did not return an operation id.');
    await recordVeoOperation({
      operationName: operation.name,
      userId,
    });

    return NextResponse.json({
      operationName: operation.name,
      model: 'veo-3.1-fast-generate-preview',
      aspectRatio: selectedAspectRatio,
    });
  } catch (err: unknown) {
    console.error('Veo video generation error:', err);
    return NextResponse.json({ error: 'Failed to start video generation. Please try again.' }, { status: 500 });
  }
}
