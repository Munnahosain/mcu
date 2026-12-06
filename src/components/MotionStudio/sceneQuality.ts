// Cheap pixel checks on captured frames: catches blank scenes and scenes where nothing moves.
export type FrameQuality = { blank: boolean; static: boolean };

function sample(bitmap: ImageBitmap): Float32Array | null {
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(bitmap, 0, 0, size, size);
  const data = context.getImageData(0, 0, size, size).data;
  const luma = new Float32Array(size * size);
  for (let index = 0; index < luma.length; index += 1) luma[index] = 0.2126 * data[index * 4] + 0.7152 * data[index * 4 + 1] + 0.0722 * data[index * 4 + 2];
  return luma;
}

export function analyseFrames(frames: ImageBitmap[]): FrameQuality | null {
  const samples = frames.map(sample).filter((value) => value !== null) as Float32Array[];
  if (samples.length < 2) return null;
  const spread = samples.map((luma) => {
    const mean = luma.reduce((sum, value) => sum + value, 0) / luma.length;
    return Math.sqrt(luma.reduce((sum, value) => sum + (value - mean) ** 2, 0) / luma.length);
  });
  const blank = Math.max(...spread) < 3;
  let change = 0;
  for (let index = 1; index < samples.length; index += 1) {
    let diff = 0;
    for (let pixel = 0; pixel < samples[0].length; pixel += 1) diff += Math.abs(samples[index][pixel] - samples[0][pixel]);
    change = Math.max(change, diff / samples[0].length);
  }
  return { blank, static: !blank && change < 0.8 };
}
