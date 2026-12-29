import { runStickerPipeline } from './pipeline';
import { WorkerRequest, WorkerResponse } from './types';

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  if (!req || req.type !== 'process') return;

  try {
    const result = runStickerPipeline(req.payload, req.itemId, true);
    const response: WorkerResponse = {
      type: 'result',
      jobId: req.jobId,
      itemId: req.itemId,
      result,
    };
    (self as unknown as Worker).postMessage(response, [result.pixels.buffer]);
  } catch (err) {
    const response: WorkerResponse = {
      type: 'error',
      jobId: req.jobId,
      itemId: req.itemId,
      error: err instanceof Error ? err.message : 'Deterministic processing failed.',
    };
    (self as unknown as Worker).postMessage(response);
  }
};
