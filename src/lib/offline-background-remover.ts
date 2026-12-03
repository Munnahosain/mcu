"use client";

export const OFFLINE_BG_MODEL_ID = "onnx-community/BiRefNet_lite-ONNX";
export const OFFLINE_BG_MODEL_REVISION = "de15b22ba131738a16dff04aab8bdf8dc32e3ac1";
const HF_CACHE_NAME = "transformers-cache";

type ModelProgress = { status?: string; file?: string; progress?: number; loaded?: number; total?: number };
type Segmentation = { mask: { data: Uint8Array | Uint8ClampedArray; width: number; height: number; channels: number } };
type Segmenter = ((image: string) => Promise<Segmentation[]>) & { dispose?: () => Promise<void> | void };

let segmenterPromise: Promise<Segmenter> | null = null;

export function supportsOfflineBgModel() {
  return typeof window !== "undefined" && typeof caches !== "undefined" && "createImageBitmap" in window;
}

function modelCacheUrl(url: string) {
  return url.includes(OFFLINE_BG_MODEL_ID) || url.includes(OFFLINE_BG_MODEL_ID.replaceAll("/", "%2F"));
}

export async function inspectOfflineBgModel() {
  if (!supportsOfflineBgModel()) return { ready: false, bytes: 0 };
  try {
    const cache = await caches.open(HF_CACHE_NAME);
    const requests = (await cache.keys()).filter((request) => modelCacheUrl(request.url));
    const hasWebGpu = webGpuAvailable();
    const expectedFile = hasWebGpu ? "/onnx/model_fp16.onnx" : "/onnx/model.onnx";
    const modelFile = requests.some((request) => request.url.includes(expectedFile));
    let bytes = 0;
    for (const request of requests) {
      const response = await cache.match(request);
      bytes += Number(response?.headers.get("content-length") || 0);
    }
    return { ready: modelFile, bytes };
  } catch {
    return { ready: false, bytes: 0 };
  }
}

const FORCE_WASM_KEY = "mcustock_bg_force_wasm";
function webGpuAvailable() {
  if (!(navigator as Navigator & { gpu?: unknown }).gpu) return false;
  try { return localStorage.getItem(FORCE_WASM_KEY) !== "1"; } catch { return true; }
}
function isGpuRuntimeError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /OrtRun|webgpu|storage buffers|maxStorageBuffers|shader|GPU/i.test(message);
}

export async function loadOfflineBgModel(onProgress?: (progress: ModelProgress) => void) {
  if (!supportsOfflineBgModel()) throw new Error("This browser does not support local model storage and image processing.");
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const { env, pipeline } = await import("@huggingface/transformers");
      env.useBrowserCache = true;
      env.useFSCache = false;
      env.allowLocalModels = false;
      const hasWebGpu = webGpuAvailable();
      // Transformers.js adds the _fp16 suffix when dtype is fp16; do not pass a pre-suffixed model_file_name.
      const options = hasWebGpu
        ? { revision: OFFLINE_BG_MODEL_REVISION, device: "webgpu" as const, dtype: "fp16" as const, progress_callback: onProgress }
        : { revision: OFFLINE_BG_MODEL_REVISION, device: "wasm" as const, progress_callback: onProgress };
      return await pipeline("image-segmentation", OFFLINE_BG_MODEL_ID, options) as unknown as Segmenter;
    })().catch((error) => {
      segmenterPromise = null;
      throw error;
    });
  }
  return segmenterPromise;
}

export async function removeBgOffline(file: File, onProgress?: (progress: ModelProgress) => void): Promise<Blob> {
  let segmenter = await loadOfflineBgModel(onProgress);
  const sourceUrl = URL.createObjectURL(file);
  let bitmap: ImageBitmap | undefined;
  try {
    let segments;
    try {
      segments = await segmenter(sourceUrl);
    } catch (error) {
      // Some GPUs/drivers cap shader storage buffers below what the model needs.
      // Remember that and fall back to the CPU (WASM) build instead of failing every image.
      if (!webGpuAvailable() || !isGpuRuntimeError(error)) throw error;
      try { localStorage.setItem(FORCE_WASM_KEY, "1"); } catch { /* ignore */ }
      segmenterPromise = null;
      segmenter = await loadOfflineBgModel(onProgress);
      segments = await segmenter(sourceUrl);
    }
    const mask = segments[0]?.mask;
    if (!mask?.data || !mask.width || !mask.height) throw new Error("The local model could not create a foreground mask for this image.");
    bitmap = await createImageBitmap(file);
    const maxPixels = 20_000_000;
    const scale = Math.min(1, Math.sqrt(maxPixels / (bitmap.width * bitmap.height)));
    if (scale < 1) throw new Error("This image is larger than the safe local processing limit (20 megapixels). Resize it or use online removal.");
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const maskCanvas = document.createElement("canvas");
    maskCanvas.width = mask.width;
    maskCanvas.height = mask.height;
    const maskContext = maskCanvas.getContext("2d", { willReadFrequently: false });
    if (!maskContext) throw new Error("Could not prepare the local transparency mask.");
    const maskRgba = new Uint8ClampedArray(mask.width * mask.height * 4);
    for (let pixel = 0; pixel < mask.width * mask.height; pixel++) {
      const source = pixel * mask.channels;
      const gray = mask.channels >= 3
        ? Math.round(0.299 * mask.data[source] + 0.587 * mask.data[source + 1] + 0.114 * mask.data[source + 2])
        : mask.data[source];
      const target = pixel * 4;
      maskRgba[target] = maskRgba[target + 1] = maskRgba[target + 2] = 255;
      maskRgba[target + 3] = gray;
    }
    maskContext.putImageData(new ImageData(maskRgba, mask.width, mask.height), 0, 0);

    const outputCanvas = document.createElement("canvas");
    outputCanvas.width = width;
    outputCanvas.height = height;
    const context = outputCanvas.getContext("2d");
    if (!context) throw new Error("Could not prepare the transparent image.");
    context.drawImage(bitmap, 0, 0, width, height);
    context.globalCompositeOperation = "destination-in";
    context.drawImage(maskCanvas, 0, 0, width, height);
    const result = await new Promise<Blob>((resolve, reject) => outputCanvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not export the transparent PNG.")), "image/png"));
    return result;
  } finally {
    bitmap?.close();
    URL.revokeObjectURL(sourceUrl);
  }
}

export async function deleteOfflineBgModel() {
  if (!supportsOfflineBgModel()) return;
  try {
    const cache = await caches.open(HF_CACHE_NAME);
    const requests = (await cache.keys()).filter((request) => modelCacheUrl(request.url));
    await Promise.all(requests.map((request) => cache.delete(request)));
  } finally {
    segmenterPromise = null;
  }
}

export function formatModelBytes(bytes: number) {
  if (!bytes) return "—";
  return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
}
