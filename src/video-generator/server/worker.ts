import crypto from 'crypto';
import fs from 'fs';
import { validateExternalHttpsUrl } from './crypto.ts';
import { buildFailoverCandidates, classifyApiError } from './failover.ts';
import { getProviderAdapter } from './providers/index.ts';
import { store, type StoredVideo } from './store.ts';
import type { GenerationJob } from '../src/types/studio.ts';

export interface EphemeralJobMedia {
  firstFrameDataUri?: string;
  endFrameDataUri?: string;
  referenceImageDataUris?: string[];
  providerMeta?: Record<string, string>;
  keyId?: string;
  apiKey?: string;
  baseUrl?: string;
}

const jobMediaMap = new Map<string, EphemeralJobMedia>();
const activeJobTimers = new Map<string, number>();
let workerInterval: NodeJS.Timeout | null = null;
let isTickRunning = false;

export function attachJobMedia(jobId: string, media: EphemeralJobMedia): void {
  jobMediaMap.set(jobId, media);
}

export function clearJobMedia(jobId: string): void {
  jobMediaMap.delete(jobId);
}

function getActiveProcessingCount(): number {
  return store.state.jobs.filter(
    (j) => j.status === 'submitting' || j.status === 'processing' || j.status === 'downloading'
  ).length;
}

function getPollIntervalMs(attempts: number): number {
  // Respectful polling backoff: 5s, 6s, 8s, 10s capped at 12s
  return Math.min(12000, 5000 + attempts * 1500);
}

async function downloadVideoToStorage(params: {
  job: GenerationJob;
  videoUrl?: string;
  videoBase64?: string;
  mimeType?: string;
}): Promise<StoredVideo> {
  const { job, videoUrl, videoBase64, mimeType = 'video/mp4' } = params;
  const videoId = `vid_${crypto.randomBytes(8).toString('hex')}`;
  const ext = mimeType.includes('webm') ? 'webm' : 'mp4';
  const fileName = `${videoId}.${ext}`;
  const destPath = store.resolveSafeVideoPath(fileName);

  let buffer: Buffer;
  if (videoBase64) {
    buffer = Buffer.from(videoBase64, 'base64');
  } else if (videoUrl) {
    const safeUrl = validateExternalHttpsUrl(videoUrl);
    const res = await fetch(safeUrl.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(90000),
    });
    if (!res.ok) {
      throw new Error(`Video download failed with HTTP ${res.status}`);
    }
    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentLength > 200 * 1024 * 1024) {
      throw new Error('Video exceeds maximum allowed size of 200 MB.');
    }
    const arr = await res.arrayBuffer();
    buffer = Buffer.from(arr);
  } else {
    throw new Error('No video payload returned by provider.');
  }

  if (buffer.length === 0 || buffer.length > 200 * 1024 * 1024) {
    throw new Error('Downloaded video file size is invalid.');
  }

  fs.writeFileSync(destPath, buffer);

  const cleanTitle = job.prompt.trim().slice(0, 56).replace(/\s+/g, ' ') || 'Untitled Render';
  const videoRecord: StoredVideo = {
    id: videoId,
    userId: job.userId,
    jobId: job.id,
    title: cleanTitle,
    folder: 'General',
    providerSlug: job.providerSlug,
    modelId: job.modelId,
    mode: job.mode,
    prompt: job.prompt,
    negativePrompt: job.negativePrompt,
    settings: job.settings,
    fileName,
    mimeType,
    sizeBytes: buffer.length,
    durationSec: job.settings.durationSec,
    aspectRatio: job.settings.aspectRatio,
    resolution: job.settings.resolution,
    createdAt: new Date().toISOString(),
  };

  store.state.videos.unshift(videoRecord);
  store.save();
  return videoRecord;
}

function failJobAndRefund(job: GenerationJob, reason: string): void {
  job.status = 'failed';
  job.error = reason;
  job.updatedAt = new Date().toISOString();
  job.completedAt = job.updatedAt;

  const provider = store.state.providers.find((p) => p.slug === job.providerSlug);
  if (provider) {
    provider.errorCount += 1;
    provider.lastError = reason;
  }

  if (job.creditsCharged > 0) {
    store.adjustCredits({
      userId: job.userId,
      amount: job.creditsCharged,
      type: 'refund',
      reason: `Automatic credit refund for failed ${job.providerSlug} job`,
      jobId: job.id,
    });
  }

  const user = store.state.users.find((u) => u.id === job.userId);
  store.logActivity({
    userId: job.userId,
    actorEmail: user?.email || 'system',
    action: 'generation.failed',
    target: `${job.providerSlug}/${job.modelId}`,
    details: reason,
    level: 'error',
  });

  clearJobMedia(job.id);
  activeJobTimers.delete(job.id);
  store.save();
}

function isCodeEngineJob(job: GenerationJob): boolean {
  try {
    return Boolean(getProviderAdapter(job.providerSlug).isCodeEngine);
  } catch {
    return false;
  }
}

async function processSingleJob(job: GenerationJob): Promise<void> {
  // Code-to-Video jobs are rendered in the browser through /api/procedural/*; the background
  // provider-polling worker must never poll/fail them (it used to flip them to FAILED after ~1s).
  if (isCodeEngineJob(job)) return;
  const nowMs = Date.now();
  const createdMs = Date.parse(job.createdAt);
  if (nowMs - createdMs > store.state.systemConfig.jobTimeoutMs) {
    failJobAndRefund(job, 'Generation timed out waiting for provider completion.');
    return;
  }

  const nextAllowedAt = activeJobTimers.get(job.id) ?? 0;
  if (nowMs < nextAllowedAt) {
    return;
  }

  try {
    if (job.status === 'queued') {
      const candidates = buildFailoverCandidates({
        preferredSlug: job.providerSlug,
        preferredModelId: job.modelId,
        group: 'video_api',
      });
      if (candidates.length === 0) {
        const adapter = getProviderAdapter(job.providerSlug);
        failJobAndRefund(job, `No active API key configured for "${adapter.name}". Add one in API Vault.`);
        return;
      }

      job.status = 'submitting';
      job.attempts += 1;
      job.updatedAt = new Date().toISOString();
      store.save();

      const media = jobMediaMap.get(job.id);
      const appUrl = process.env.APP_URL?.trim();
      let lastSubmitError: Error | null = null;

      for (let idx = 0; idx < candidates.length; idx++) {
        const cand = candidates[idx];
        const candAdapter = getProviderAdapter(cand.providerSlug);
        const webhookSecret = crypto
          .createHash('sha256')
          .update(`${job.id}:${cand.providerSlug}`)
          .digest('hex')
          .slice(0, 24);
        const webhookUrl =
          appUrl && appUrl.startsWith('https://')
            ? `${appUrl.replace(/\/$/, '')}/api/webhooks/${cand.providerSlug}?jobId=${encodeURIComponent(job.id)}&sig=${webhookSecret}`
            : undefined;

        try {
          const submitResult = await candAdapter.submitGeneration({
            apiKey: cand.apiKey,
            baseUrl: cand.baseUrl,
            modelId: cand.modelId,
            mode: job.mode,
            prompt: job.prompt,
            negativePrompt: job.negativePrompt,
            settings: job.settings,
            firstFrameDataUri: media?.firstFrameDataUri,
            endFrameDataUri: media?.endFrameDataUri,
            referenceImageDataUris: media?.referenceImageDataUris,
            webhookUrl,
          });

          store.markKeySuccess(cand.providerSlug, cand.keyId);
          job.providerSlug = cand.providerSlug;
          job.modelId = cand.modelId;
          job.providerJobId = submitResult.providerJobId;
          job.providerStatusRaw =
            idx > 0 ? `failover:${cand.keyLabel}:${submitResult.rawStatus}` : submitResult.rawStatus;
          job.providerProgress = submitResult.progress;
          job.status = 'processing';
          job.error = null;
          job.updatedAt = new Date().toISOString();

          const usedStored = store.state.providers.find((p) => p.slug === cand.providerSlug);
          if (usedStored) usedStored.usageCount += 1;

          jobMediaMap.set(job.id, {
            providerMeta: submitResult.meta,
            keyId: cand.keyId,
            apiKey: cand.apiKey,
            baseUrl: cand.baseUrl,
          });
          activeJobTimers.set(job.id, Date.now() + 5000);
          store.save();
          return;
        } catch (err) {
          const { cooldownMs, reason } = classifyApiError(err);
          store.markKeyCooldown(cand.providerSlug, cand.keyId, cooldownMs, reason);
          lastSubmitError = err instanceof Error ? err : new Error(reason);
        }
      }

      throw lastSubmitError || new Error('All active API keys failed to submit generation.');
    }

    if (job.status === 'processing' && job.providerJobId) {
      const adapter = getProviderAdapter(job.providerSlug);
      const storedProvider = store.state.providers.find((p) => p.slug === job.providerSlug);
      const media = jobMediaMap.get(job.id);
      const fallbackKey = store.getProviderApiKey(job.providerSlug).key;
      const pollKey = media?.apiKey || fallbackKey;
      const pollBaseUrl = media?.baseUrl || storedProvider?.baseUrl || '';
      if (!pollKey) {
        failJobAndRefund(job, `No API key available to poll "${adapter.name}".`);
        return;
      }

      const poll = await adapter.pollGeneration({
        apiKey: pollKey,
        baseUrl: pollBaseUrl,
        providerJobId: job.providerJobId,
        modelId: job.modelId,
        mode: job.mode,
        meta: media?.providerMeta,
      });

      job.providerStatusRaw = poll.rawStatus;
      job.providerProgress = poll.progress;
      job.updatedAt = new Date().toISOString();

      if (poll.status === 'completed') {
        job.status = 'downloading';
        store.save();

        const video = await downloadVideoToStorage({
          job,
          videoUrl: poll.videoUrl,
          videoBase64: poll.videoBase64,
          mimeType: poll.mimeType,
        });

        job.status = 'completed';
        job.videoId = video.id;
        job.providerProgress = 1;
        job.completedAt = new Date().toISOString();
        job.updatedAt = job.completedAt;
        clearJobMedia(job.id);
        activeJobTimers.delete(job.id);
        store.save();

        const user = store.state.users.find((u) => u.id === job.userId);
        store.logActivity({
          userId: job.userId,
          actorEmail: user?.email || 'system',
          action: 'generation.completed',
          target: `${job.providerSlug}/${job.modelId}`,
          details: `Saved ${video.title} (${Math.round(video.sizeBytes / 1024)} KB)`,
          level: 'info',
        });
        return;
      }

      if (poll.status === 'failed') {
        failJobAndRefund(job, poll.error || 'Provider reported generation failure.');
        return;
      }

      activeJobTimers.set(job.id, Date.now() + getPollIntervalMs(job.attempts));
      store.save();
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected worker error';
    if (job.status === 'submitting' && job.attempts < job.maxAttempts) {
      job.status = 'queued';
      job.error = `Attempt ${job.attempts} failed: ${message}. Retrying...`;
      job.updatedAt = new Date().toISOString();
      activeJobTimers.set(job.id, Date.now() + Math.pow(2, job.attempts) * 3000);
      store.save();
    } else if (job.status === 'processing' && job.attempts < job.maxAttempts) {
      job.attempts += 1;
      job.updatedAt = new Date().toISOString();
      activeJobTimers.set(job.id, Date.now() + 8000);
      store.save();
    } else {
      failJobAndRefund(job, message);
    }
  }
}

async function workerTick(): Promise<void> {
  if (isTickRunning) return;
  isTickRunning = true;
  try {
    const maxConcurrent = store.state.systemConfig.maxConcurrentJobs || 3;
    const processingJobs = store.state.jobs.filter((j) => j.status === 'processing' && !isCodeEngineJob(j));
    for (const job of processingJobs) {
      await processSingleJob(job);
    }

    const availableSlots = Math.max(0, maxConcurrent - getActiveProcessingCount());
    if (availableSlots > 0) {
      const queued = store.state.jobs
        .filter((j) => j.status === 'queued' && !isCodeEngineJob(j))
        .slice(-availableSlots)
        .reverse();
      for (const job of queued) {
        await processSingleJob(job);
      }
    }
  } finally {
    isTickRunning = false;
  }
}

export function startGenerationWorker(): void {
  if (workerInterval) return;
  workerInterval = setInterval(() => {
    void workerTick();
  }, 2000);
}

export function triggerImmediateWorkerTick(): void {
  void workerTick();
}

export async function handleProviderWebhook(params: {
  providerSlug: string;
  jobId: string;
  sig: string;
  body: Record<string, unknown>;
}): Promise<{ handled: boolean; status: string }> {
  const expectedSig = crypto
    .createHash('sha256')
    .update(`${params.jobId}:${params.providerSlug}`)
    .digest('hex')
    .slice(0, 24);
  const a = Buffer.from(params.sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error('Invalid webhook signature.');
  }
  const job = store.state.jobs.find((j) => j.id === params.jobId && j.providerSlug === params.providerSlug);
  if (!job) {
    return { handled: false, status: 'job_not_found' };
  }
  if (job.status === 'completed' || job.status === 'failed') {
    return { handled: true, status: job.status };
  }
  // Trigger an immediate verified poll from the provider API instead of trusting raw payload URLs blindly
  activeJobTimers.delete(job.id);
  await processSingleJob(job);
  return { handled: true, status: job.status };
}
