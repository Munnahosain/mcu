import { NextResponse } from 'next/server';
import { getAuthenticatedUserId } from '@/server/auth/request-auth';
import { enforceRateLimit } from '@/server/auth/rate-limit';
import { getVectorFormat, prepareVectorPreview, VectorPreviewError } from '@/server/services/vector-preview';
import { validateImageUpload } from '@/server/services/route-helpers';
import sharp from 'sharp';

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const userId = await getAuthenticatedUserId(req);
    if (!userId) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }

    const rateLimitError = await enforceRateLimit(req, userId, {
      limit: 30,
      windowMs: 60 * 1000,
      keyPrefix: 'vector-preview',
    });
    if (rateLimitError) return rateLimitError;

    const formData = await req.formData();
    const image = formData.get('image') as File | null;
    const uploadError = validateImageUpload(image, { allowVector: true, allowVideo: false });
    if (uploadError) return uploadError;
    if (!image || !getVectorFormat(image.name)) {
      return NextResponse.json({ success: false, error: 'Upload an AI, EPS, SVG, or PDF vector file.' }, { status: 422 });
    }

    const { buffer, format } = await prepareVectorPreview(Buffer.from(await image.arrayBuffer()), image.name);
    const thumbnail = await sharp(buffer)
      .resize({ width: 900, height: 900, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer();
    return NextResponse.json({
      success: true,
      format,
      previewDataUrl: `data:image/jpeg;base64,${thumbnail.toString('base64')}`,
    });
  } catch (error) {
    if (error instanceof VectorPreviewError) {
      return NextResponse.json({ success: false, error: error.message, code: error.code }, { status: 422 });
    }
    console.error('[vector-preview] Preview request failed:', error);
    return NextResponse.json({ success: false, error: 'Could not create a vector preview.' }, { status: 500 });
  }
}
