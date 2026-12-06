const STAGE_SHORT_SIDE = 720;

/**
 * The size a scene is laid out at, in CSS pixels. Preview and export both use it and only scale the
 * result, so text and shapes sit in the same place at every output resolution.
 */
export function stageSize(outputWidth: number, outputHeight: number) {
  const ratio = STAGE_SHORT_SIDE / Math.max(1, Math.min(outputWidth, outputHeight));
  const width = Math.max(1, Math.round(outputWidth * ratio));
  const height = Math.max(1, Math.round(outputHeight * ratio));
  return { width, height, scale: outputWidth / width };
}
