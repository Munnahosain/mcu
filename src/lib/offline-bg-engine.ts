// Runs inside offline-bg.worker.ts: model loading and inference block the thread they run on.
import { canUseWebGpu, CPU_BG_MODEL_FILE, CPU_BG_MODEL_ID, CPU_BG_MODEL_REVISION, OFFLINE_BG_MODEL_ID, OFFLINE_BG_MODEL_REVISION, type ModelProgress } from "./offline-bg-shared";

type Segmentation = { mask: { data: Uint8Array | Uint8ClampedArray; width: number; height: number; channels: number } };
type Segmenter = ((image: string) => Promise<Segmentation[]>) & { dispose?: () => Promise<void> | void };

let segmenterPromise: Promise<Segmenter> | null = null;
let loadedDevice: "webgpu" | "wasm" | null = null;
let forceCpu = false;
let onCpuOnly = () => {};

/** The page owns the saved "this GPU cannot run it" flag: workers have no localStorage. */
export function configureEngine(cpuOnly: boolean, report: () => void) {
  forceCpu = forceCpu || cpuOnly;
  onCpuOnly = report;
}
function rememberCpuOnly() {
  forceCpu = true;
  onCpuOnly();
}

function isGpuRuntimeError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /OrtRun|webgpu|storage buffers|maxStorageBuffers|shader|GPU/i.test(message);
}

async function loadOfflineBgModel(onProgress?: (progress: ModelProgress) => void) {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const { env, pipeline } = await import("@huggingface/transformers");
      env.useBrowserCache = true;
      env.useFSCache = false;
      env.allowLocalModels = false;
      const loadGpu = async () => await pipeline("image-segmentation", OFFLINE_BG_MODEL_ID, {
        revision: OFFLINE_BG_MODEL_REVISION,
        device: "webgpu",
        dtype: "fp16",
        progress_callback: onProgress,
      }) as unknown as Segmenter;

      if (await canUseWebGpu(forceCpu)) {
        try {
          const segmenter = await loadGpu();
          loadedDevice = "webgpu";
          return segmenter;
        } catch (error) {
          if (!isGpuRuntimeError(error)) throw error;
        }
        rememberCpuOnly();
      }
      const segmenter = await loadCpuModel(onProgress);
      loadedDevice = "wasm";
      return segmenter;
    })().catch((error) => {
      segmenterPromise = null;
      throw error;
    });
  }
  return segmenterPromise;
}



const CPU_SIZE = 1024;

/** Wraps the IS-Net ONNX file as the same `(imageUrl) => masks` call the GPU pipeline exposes. */
async function loadCpuModel(onProgress?: (progress: ModelProgress) => void): Promise<Segmenter> {
  const { AutoModel, Tensor } = await import("@huggingface/transformers");
  const model = await AutoModel.from_pretrained(CPU_BG_MODEL_ID, {
    config: { model_type: "custom" },
    revision: CPU_BG_MODEL_REVISION,
    subfolder: "",
    model_file_name: CPU_BG_MODEL_FILE,
    dtype: "fp32",
    device: "wasm",
    // Keep the 32-bit WASM heap small: no memory arena, light graph optimisation.
    session_options: { enableCpuMemArena: false, enableMemPattern: false, graphOptimizationLevel: "basic" },
    progress_callback: onProgress,
  } as never) as unknown as { (inputs: Record<string, unknown>): Promise<Record<string, { data: Float32Array }>>; dispose?: () => Promise<void> | void };

  const run = async (url: string): Promise<Segmentation[]> => {
    const bitmap = await createImageBitmap(await (await fetch(url)).blob());
    const canvas = new OffscreenCanvas(CPU_SIZE, CPU_SIZE);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) { bitmap.close(); throw new Error("Could not prepare the image for the local model."); }
    context.drawImage(bitmap, 0, 0, CPU_SIZE, CPU_SIZE);
    bitmap.close();
    const rgba = context.getImageData(0, 0, CPU_SIZE, CPU_SIZE).data;
    const plane = CPU_SIZE * CPU_SIZE;
    const input = new Float32Array(plane * 3);
    for (let i = 0; i < plane; i++) {
      // IS-Net expects (pixel - 128) / 256 per channel, planar RGB.
      input[i] = (rgba[i * 4] - 128) / 256;
      input[plane + i] = (rgba[i * 4 + 1] - 128) / 256;
      input[plane * 2 + i] = (rgba[i * 4 + 2] - 128) / 256;
    }
    const outputs = await model({ input: new Tensor("float32", input, [1, 3, CPU_SIZE, CPU_SIZE]) });
    const output = outputs.output ?? Object.values(outputs)[0];
    if (!output?.data || output.data.length < plane) throw new Error("The local model returned no mask.");
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < plane; i++) { const v = output.data[i]; if (v < min) min = v; if (v > max) max = v; }
    const range = max - min || 1;
    const mask = new Uint8Array(plane);
    for (let i = 0; i < plane; i++) {
      // Smoothstep: pushes light, half-transparent areas (pale lettering) towards solid and keeps soft edges.
      const x = Math.min(1, Math.max(0, ((output.data[i] - min) / range - 0.08) / 0.4));
      mask[i] = Math.round(x * x * (3 - 2 * x) * 255);
    }
    return [{ mask: { data: mask, width: CPU_SIZE, height: CPU_SIZE, channels: 1 } }];
  };
  return Object.assign(run, { dispose: () => model.dispose?.() }) as Segmenter;
}

/** Runs the model once on a tiny image so GPU runtime errors show up now, while online. */
async function warmUp(segmenter: Segmenter) {
  const canvas = new OffscreenCanvas(64, 64);
  const context = canvas.getContext("2d");
  if (context) { context.fillStyle = "#c33"; context.fillRect(16, 16, 32, 32); }
  const blob = await canvas.convertToBlob({ type: "image/png" });
  const url = URL.createObjectURL(blob);
  try { await segmenter(url); } finally { URL.revokeObjectURL(url); }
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
      segments = await segmenter(sourceUrl);
    } catch (error) {
      // Some GPUs/drivers cap shader storage buffers below what the model needs.
      // Remember that and fall back to the CPU (WASM) build instead of failing every image.
      if (loadedDevice !== "webgpu" || !isGpuRuntimeError(error)) throw error;
      rememberCpuOnly();
      segmenterPromise = null;
      try {
        segmenter = await loadOfflineBgModel(onProgress);
        segments = await segmenter(sourceUrl);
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

    const maskCanvas = new OffscreenCanvas(mask.width, mask.height);
    const maskContext = maskCanvas.getContext("2d");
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

    const outputCanvas = new OffscreenCanvas(width, height);
    const context = outputCanvas.getContext("2d");
    if (!context) throw new Error("Could not prepare the transparent image.");
    context.drawImage(bitmap, 0, 0, width, height);
    context.globalCompositeOperation = "destination-in";
    context.drawImage(maskCanvas, 0, 0, width, height);
    return await outputCanvas.convertToBlob({ type: "image/png" });
  } finally {
    bitmap?.close();
    URL.revokeObjectURL(sourceUrl);
  }
}
