/// <reference lib="webworker" />
import { configureEngine, prepareOfflineBgModel, removeBgOffline } from "./offline-bg-engine";
import type { BgReply, BgRequest } from "./offline-bg-shared";

const reply = (message: BgReply) => self.postMessage(message);

self.onmessage = async ({ data }: MessageEvent<BgRequest>) => {
  const { id } = data;
  configureEngine(data.cpuOnly, () => reply({ id, type: "cpu-only" }));
  const onProgress = (progress: Extract<BgReply, { type: "progress" }>["progress"]) => reply({ id, type: "progress", progress });
  try {
    if (data.file) reply({ id, type: "done", blob: await removeBgOffline(data.file, onProgress) });
    else { await prepareOfflineBgModel(onProgress); reply({ id, type: "done" }); }
  } catch (error) {
    reply({ id, type: "error", message: error instanceof Error ? error.message : String(error) });
  }
};
