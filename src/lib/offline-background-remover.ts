"use client";

import { canUseWebGpu, CPU_BG_MODEL_FILE, CPU_BG_MODEL_ID, OFFLINE_BG_MODEL_ID, type BgReply, type BgRequest, type ModelProgress } from "./offline-bg-shared";

export { CPU_BG_MODEL_ID, OFFLINE_BG_MODEL_ID, OFFLINE_BG_MODEL_REVISION } from "./offline-bg-shared";

const HF_CACHE_NAME = "transformers-cache";
const FORCE_WASM_KEY = "mcustock_bg_force_wasm";
const cpuOnly = () => { try { return localStorage.getItem(FORCE_WASM_KEY) === "1"; } catch { return false; } };

type Job = { resolve: (blob?: Blob) => void; reject: (error: Error) => void; onProgress?: (progress: ModelProgress) => void };
const jobs = new Map<number, Job>();
let worker: Worker | null = null;
let nextId = 0;

/** Drops the worker (and the model it holds in memory); anything still waiting fails. */
function stopWorker(reason: string) {
  worker?.terminate();
  worker = null;
  jobs.forEach((job) => job.reject(new Error(reason)));
  jobs.clear();
}

function startWorker() {
  const next = new Worker(new URL("./offline-bg.worker.ts", import.meta.url), { type: "module" });
  next.onmessage = ({ data }: MessageEvent<BgReply>) => {
    const job = jobs.get(data.id);
    if (data.type === "cpu-only") {
      try { localStorage.setItem(FORCE_WASM_KEY, "1"); } catch { /* ignore */ }
    } else if (data.type === "progress") {
      job?.onProgress?.(data.progress);
    } else {
      jobs.delete(data.id);
      if (data.type === "done") job?.resolve(data.blob);
      else job?.reject(new Error(data.message));
    }
  };
  next.onerror = () => stopWorker("The local model stopped unexpectedly. Try again, or use a smaller image.");
  return next;
}

function run(file: File | undefined, onProgress?: (progress: ModelProgress) => void) {
  if (!supportsOfflineBgModel()) return Promise.reject(new Error("This browser does not support local model storage and image processing."));
  worker ??= startWorker();
  const id = ++nextId;
  return new Promise<Blob | undefined>((resolve, reject) => {
    jobs.set(id, { resolve, reject, onProgress });
    worker!.postMessage({ id, file, cpuOnly: cpuOnly() } satisfies BgRequest);
  });
}

/** Downloads the model and proves it runs on this device. */
export async function prepareOfflineBgModel(onProgress?: (progress: ModelProgress) => void) {
  await run(undefined, onProgress);
}

export async function removeBgOffline(file: File, onProgress?: (progress: ModelProgress) => void): Promise<Blob> {
  return (await run(file, onProgress))!;
}

export function supportsOfflineBgModel() {
  return typeof window !== "undefined" && typeof caches !== "undefined" && "createImageBitmap" in window && "Worker" in window && "OffscreenCanvas" in window;
}

function modelCacheUrl(url: string) {
  return [OFFLINE_BG_MODEL_ID, CPU_BG_MODEL_ID].some((id) => url.includes(id) || url.includes(id.replaceAll("/", "%2F")));
}

export async function inspectOfflineBgModel() {
  if (!supportsOfflineBgModel()) return { ready: false, bytes: 0 };
  try {
    const cache = await caches.open(HF_CACHE_NAME);
    const requests = (await cache.keys()).filter((request) => modelCacheUrl(request.url));
    const expectedFile = (await canUseWebGpu(cpuOnly())) ? "/onnx/model_fp16.onnx" : `/${CPU_BG_MODEL_FILE}.onnx`;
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

export async function deleteOfflineBgModel() {
  if (!supportsOfflineBgModel()) return;
  try {
    const cache = await caches.open(HF_CACHE_NAME);
    const requests = (await cache.keys()).filter((request) => modelCacheUrl(request.url));
    await Promise.all(requests.map((request) => cache.delete(request)));
  } finally {
    stopWorker("The model was deleted.");
    // Removing the model is also how a user retries the GPU after a fallback.
    try { localStorage.removeItem(FORCE_WASM_KEY); } catch { /* ignore */ }
  }
}

export function formatModelBytes(bytes: number) {
  if (!bytes) return "—";
  return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
}
