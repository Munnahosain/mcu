"use client";

export const OFFLINE_BG_MODEL_ID = "onnx-community/BiRefNet_lite-ONNX";
export const OFFLINE_BG_MODEL_REVISION = "de15b22ba131738a16dff04aab8bdf8dc32e3ac1";
const HF_CACHE_NAME = "transformers-cache";

type ModelProgress = { status?: string; file?: string; progress?: number; loaded?: number; total?: number };
type Segmentation = { mask: { data: Uint8Array | Uint8ClampedArray; width: number; height: number; channels: number } };
type Segmenter = ((image: string) => Promise<Segmentation[]>) & { dispose?: () => Promise<void> | void };

let segmenterPromise: Promise<Segmenter> | null = null;
let loadedDevice: "webgpu" | "wasm" | null = null;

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
    const expectedFile = (await canUseWebGpu()) ? "/onnx/model_fp16.onnx" : "/onnx/model.onnx";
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
type GpuNavigator = Navigator & { gpu?: { requestAdapter: () => Promise<{ features: Set<string>; limits?: { maxStorageBuffersPerShaderStage?: number } } | null> } };

/** `navigator.gpu` alone is not enough: the GPU build of this model also needs an adapter with fp16 shaders. */
async function canUseWebGpu() {
  const { gpu } = navigator as GpuNavigator;
  if (!gpu) return false;
  try {
    if (localStorage.getItem(FORCE_WASM_KEY) === "1") return false;
  } catch { /* storage blocked: still try the GPU */ }
  try {
    const adapter = await gpu.requestAdapter();
    // The model's shaders bind 17 storage buffers; many GPUs and browsers cap this at 16.
    const buffers = adapter?.limits?.maxStorageBuffersPerShaderStage ?? 0;
    return Boolean(adapter?.features.has("shader-f16")) && buffers >= 17;
  } catch {
    return false;
  }
}
function rememberCpuOnly() {
  try { localStorage.setItem(FORCE_WASM_KEY, "1"); } catch { /* ignore */ }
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
      // Name the precision for both devices: left out, the CPU build asks for model_quantized.onnx,
      // which this repository does not ship. Transformers.js adds the file suffix itself.
      const load = async (device: "webgpu" | "wasm") => await pipeline("image-segmentation", OFFLINE_BG_MODEL_ID, {
        revision: OFFLINE_BG_MODEL_REVISION,
        device,
        dtype: device === "webgpu" ? "fp16" : "fp32",
        // The CPU build runs in a 32-bit WASM heap: skip the memory arena and heavy graph
        // rewrites, which are what push it into std::bad_alloc on large models.
        ...(device === "wasm" ? { session_options: { enableCpuMemArena: false, enableMemPattern: false, graphOptimizationLevel: "basic" } } : {}),
        progress_callback: onProgress,
      }) as unknown as Segmenter;

      if (await canUseWebGpu()) {
        try {
          const segmenter = await load("webgpu");
          loadedDevice = "webgpu";
          return segmenter;
        } catch (error) {
          if (!isGpuRuntimeError(error)) throw error;
        }
        const segmenter = await load("wasm");
        rememberCpuOnly();
        loadedDevice = "wasm";
        return segmenter;
      }
      const segmenter = await load("wasm");
      loadedDevice = "wasm";
      return segmenter;
    })().catch((error) => {
      segmenterPromise = null;
      throw error;
    });
  }
  return segmenterPromise;
}



const CPU_SIZES = [1024, 768, 512, 384];
let cpuSizeIndex = 0;
type SegmenterWithProcessor = Segmenter & { processor?: { image_processor?: { size?: unknown } } };

/**
 * On the CPU (WASM) build the 1024px model can run out of memory (`std::bad_alloc`), so step the
 * input size down until it fits. The size that worked is remembered for the next images.
 */
async function runSegmenter(segmenter: Segmenter, url: string) {
  if (loadedDevice !== "wasm") return segmenter(url);
  const imageProcessor = (segmenter as SegmenterWithProcessor).processor?.image_processor;
  if (!imageProcessor) return segmenter(url);
  let firstError: unknown;
  for (let index = cpuSizeIndex; index < CPU_SIZES.length; index++) {
    imageProcessor.size = { width: CPU_SIZES[index], height: CPU_SIZES[index] };
    try {
      const result = await segmenter(url);
      cpuSizeIndex = index;
      return result;
    } catch (error) {
      firstError ??= error;
    }
  }
  const text = firstError instanceof Error ? firstError.message : String(firstError);
  throw new Error(`${text} (the CPU model ran out of memory even at ${CPU_SIZES[CPU_SIZES.length - 1]}px; close other tabs or use online removal)`);
}

/** Runs the model once on a tiny image so GPU runtime errors show up now, while online. */
async function warmUp(segmenter: Segmenter) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d");
  if (context) { context.fillStyle = "#c33"; context.fillRect(16, 16, 32, 32); }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  try { await runSegmenter(segmenter, url); } finally { URL.revokeObjectURL(url); }
}

/**
 * Downloads the model and proves it runs on this device. If the GPU build loads but cannot run,
 * the CPU build is downloaded right away, so removal never needs the network later.
 */
export async function prepareOfflineBgModel(onProgress?: (progress: ModelProgress) => void) {
  let segmenter = await loadOfflineBgModel(onProgress);
  try {
    await warmUp(segmenter);
  } catch (error) {
    if (loadedDevice !== "webgpu" || !isGpuRuntimeError(error)) throw error;
    rememberCpuOnly();
    segmenterPromise = null;
    segmenter = await loadOfflineBgModel(onProgress);
    await warmUp(segmenter);
  }
}

export async function removeBgOffline(file: File, onProgress?: (progress: ModelProgress) => void): Promise<Blob> {
  let segmenter = await loadOfflineBgModel(onProgress);
  const sourceUrl = URL.createObjectURL(file);
  let bitmap: ImageBitmap | undefined;
  try {
    let segments;
    try {
      segments = await runSegmenter(segmenter, sourceUrl);
    } catch (error) {
      // Some GPUs/drivers cap shader storage buffers below what the model needs.
      // Remember that and fall back to the CPU (WASM) build instead of failing every image.
      if (loadedDevice !== "webgpu" || !isGpuRuntimeError(error)) throw error;
      rememberCpuOnly();
      segmenterPromise = null;
      try {
        segmenter = await loadOfflineBgModel(onProgress);
        segments = await runSegmenter(segmenter, sourceUrl);
      } catch (fallbackError) {
        if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("This device's GPU cannot run the downloaded model, and the CPU version is not downloaded yet. Connect to the internet, press Delete, then Download Model again.");
        throw fallbackError;
      }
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
    // Removing the model is also how a user retries the GPU after a fallback.
    try { localStorage.removeItem(FORCE_WASM_KEY); } catch { /* ignore */ }
  }
}

export function formatModelBytes(bytes: number) {
  if (!bytes) return "—";
  return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
}
