export const OFFLINE_BG_MODEL_ID = "onnx-community/BiRefNet_lite-ONNX";
export const OFFLINE_BG_MODEL_REVISION = "de15b22ba131738a16dff04aab8bdf8dc32e3ac1";
// CPU engine for devices where the GPU build cannot run. IS-Net (Apache-2.0) is far lighter than
// BiRefNet in a 32-bit WASM heap, which ran out of memory (std::bad_alloc) on many laptops.
export const CPU_BG_MODEL_ID = "SacredNoir/isnet-general-use-onnx";
export const CPU_BG_MODEL_FILE = "isnet-general-use-q8";
export const CPU_BG_MODEL_REVISION = "main";

export type ModelProgress = { status?: string; file?: string; progress?: number; loaded?: number; total?: number };

type GpuNavigator = Navigator & { gpu?: { requestAdapter: () => Promise<{ features: Set<string>; limits?: { maxStorageBuffersPerShaderStage?: number } } | null> } };

/** `navigator.gpu` alone is not enough: the GPU build of this model also needs an adapter with fp16 shaders. */
export async function canUseWebGpu(forceCpu = false) {
  const { gpu } = navigator as GpuNavigator;
  if (!gpu) return false;
  if (forceCpu) return false;
  try {
    const adapter = await gpu.requestAdapter();
    // The model's shaders bind 17 storage buffers; many GPUs and browsers cap this at 16.
    const buffers = adapter?.limits?.maxStorageBuffersPerShaderStage ?? 0;
    return Boolean(adapter?.features.has("shader-f16")) && buffers >= 17;
  } catch {
    return false;
  }
}

/** Page -> worker. Without a file the model is only downloaded and test-run. */
export type BgRequest = { id: number; cpuOnly: boolean; file?: File };
export type BgReply = { id: number } & (
  | { type: "progress"; progress: ModelProgress }
  | { type: "cpu-only" }
  | { type: "done"; blob?: Blob }
  | { type: "error"; message: string }
);
