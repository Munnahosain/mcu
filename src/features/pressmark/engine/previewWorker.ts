import { runStickerPipeline } from './pipeline';
import { MaskSettings, Preset, StickerParams } from './types';

export interface PreviewWorkerRequest {
  type: 'generate-previews';
  jobId: number;
  srcPixels: Uint8ClampedArray;
  width: number;
  height: number;
  maskSettings: MaskSettings;
  manualMask: Uint8Array | null;
  presets: Array<{ id: string; params: StickerParams }>;
}

export interface PreviewWorkerResponse {
  type: 'preview-item';
  jobId: number;
  presetId: string;
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
}

self.onmessage = (event: MessageEvent<PreviewWorkerRequest>) => {
  const req = event.data;
  if (!req || req.type !== 'generate-previews') return;

  const baseDim = Math.max(req.width, req.height) || 120;
  const radiusScale = Math.max(0.18, baseDim / 640);

  for (const preset of req.presets) {
    try {
      const result = runStickerPipeline(
        {
          srcPixels: req.srcPixels,
          width: req.width,
          height: req.height,
          manualMask: req.manualMask,
          maskSettings: req.maskSettings,
          params: preset.params,
          radiusScale,
        },
        `thumb_${preset.id}`,
        false
      );

      const response: PreviewWorkerResponse = {
        type: 'preview-item',
        jobId: req.jobId,
        presetId: preset.id,
        pixels: result.pixels,
        width: result.width,
        height: result.height,
      };
      (self as unknown as Worker).postMessage(response, [result.pixels.buffer]);
    } catch {
      // Skip failing individual preset preview gracefully
    }
  }
};
