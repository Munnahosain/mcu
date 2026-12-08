import { ensureAccessToken } from '@/lib/auth';
import type { FolderRecord, GenerationJob, VideoRecord } from '../types/studio';

let sessionToken: string | null = null;
const DB_NAME = 'mcustock-video-generator';
const DB_VERSION = 1;
const objectUrls = new Map<string, { key: string; url: string }>();

type StoredVideo = VideoRecord & { videoBlob: Blob };

export function setAuthToken(token: string | null): void { sessionToken = token; }
export function getAuthToken(): string | null { return sessionToken; }

function openWorkspaceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('videos')) db.createObjectStore('videos', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('folders')) db.createObjectStore('folders', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open the local video library.'));
  });
}

async function withStore<T>(store: 'videos' | 'folders', mode: IDBTransactionMode, action: (objectStore: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openWorkspaceDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = action(transaction.objectStore(store));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('The local video library could not be updated.'));
    transaction.oncomplete = () => db.close();
    transaction.onerror = () => { db.close(); reject(transaction.error || new Error('The local video library could not be updated.')); };
  });
}

function revokeUrl(id: string) {
  const old = objectUrls.get(id);
  if (old) URL.revokeObjectURL(old.url);
  objectUrls.delete(id);
}

// One object URL per stored video. Re-listing the library must not revoke a URL that a
// <video> or a download link is still using, so it is only replaced when the file changes.
function publicVideo(video: StoredVideo): VideoRecord {
  const key = `${video.videoBlob.size}:${video.videoBlob.type}`;
  const existing = objectUrls.get(video.id);
  if (existing && existing.key === key) return { ...video, streamUrl: existing.url, downloadUrl: existing.url };
  if (existing) {
    const stale = existing.url;
    window.setTimeout(() => URL.revokeObjectURL(stale), 10_000);
  }
  const url = URL.createObjectURL(video.videoBlob);
  objectUrls.set(video.id, { key, url });
  return { ...video, streamUrl: url, downloadUrl: url };
}

/** Saves a stored video to disk using a fresh object URL, so it works even after a page reload. */
export async function downloadLocalVideo(id: string, fallbackName = 'video'): Promise<void> {
  const stored = await getLocalVideo(id);
  if (!stored) throw new Error('This video is no longer in the browser library.');
  const ext = stored.mimeType.includes('mp4') ? 'mp4' : 'webm';
  const safe = (stored.title || fallbackName).replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().slice(0, 60) || fallbackName;
  const url = URL.createObjectURL(stored.videoBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safe}.${ext}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function listLocalVideos() {
  const [savedVideos, folders] = await Promise.all([
    withStore<StoredVideo[]>('videos', 'readonly', (store) => store.getAll()),
    withStore<FolderRecord[]>('folders', 'readonly', (store) => store.getAll()),
  ]);
  return { videos: savedVideos.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(publicVideo), folders };
}

async function saveLocalVideo(video: VideoRecord, videoBlob: Blob) {
  const { streamUrl: _stream, downloadUrl: _download, ...record } = video;
  const saved: StoredVideo = { ...record, videoBlob };
  await withStore('videos', 'readwrite', (store) => store.put(saved));
  return publicVideo(saved);
}

async function getLocalVideo(id: string) {
  return withStore<StoredVideo | undefined>('videos', 'readonly', (store) => store.get(id));
}

async function localRequest<T>(path: string, init: RequestInit): Promise<T | undefined> {
  const method = (init.method || 'GET').toUpperCase();
  if (path === '/api/jobs' && method === 'GET') {
    // Jobs are not stored on the server in this build; rebuild finished ones from the saved videos so
    // a refresh (or coming back to this page) never empties the stage.
    const saved = await withStore<StoredVideo[]>('videos', 'readonly', (store) => store.getAll());
    const jobs = saved.map((video) => ({
      id: video.jobId, batchId: null, userId: video.userId, mode: video.mode, providerSlug: video.providerSlug,
      modelId: video.modelId, prompt: video.prompt, negativePrompt: video.negativePrompt, settings: video.settings,
      status: 'completed', providerJobId: null, providerStatusRaw: null, providerProgress: 100, attempts: 1, maxAttempts: 1,
      error: null, creditsCharged: 0, videoId: video.id, createdAt: video.createdAt, updatedAt: video.createdAt,
      completedAt: video.createdAt,
    }));
    return { jobs: jobs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)) } as T;
  }
  if (path === '/api/videos' && method === 'GET') return await listLocalVideos() as T;

  if (path === '/api/folders' && method === 'POST') {
    const body = JSON.parse(String(init.body || '{}')) as { name?: string };
    const name = body.name?.trim();
    if (!name) throw new Error('Enter a folder name first.');
    const existing = await withStore<FolderRecord[]>('folders', 'readonly', (store) => store.getAll());
    if (existing.some((folder) => folder.name.toLowerCase() === name.toLowerCase())) throw new Error('That folder already exists.');
    const folder = { id: `fld_${crypto.randomUUID()}`, name, userId: 'local', createdAt: new Date().toISOString() };
    await withStore('folders', 'readwrite', (store) => store.put(folder));
    return { folder } as T;
  }

  const videoMatch = path.match(/^\/api\/videos\/([^/]+)(?:\/(metadata\/(?:generate|embed)))?$/);
  if (!videoMatch) return undefined;
  const id = decodeURIComponent(videoMatch[1]);
  const action = videoMatch[2] || '';
  const video = await getLocalVideo(id);
  if (!video) throw new Error('Video is no longer in this browser library.');

  if (method === 'DELETE') {
    revokeUrl(id);
    await withStore('videos', 'readwrite', (store) => store.delete(id));
    return { ok: true } as T;
  }
  if (method === 'PATCH') {
    const body = JSON.parse(String(init.body || '{}')) as { title?: string; folder?: string };
    const updated = { ...video, ...(body.title ? { title: body.title } : {}), ...(body.folder ? { folder: body.folder } : {}) };
    await withStore('videos', 'readwrite', (store) => store.put(updated));
    return { video: publicVideo(updated) } as T;
  }
  if (method === 'POST' && action === 'metadata/generate') {
    const result = await serverRequest<{ video: VideoRecord }>(path, { ...init, body: JSON.stringify({ video: { ...video, videoBlob: undefined } }) });
    const updated = { ...video, ...result.video, videoBlob: video.videoBlob };
    await withStore('videos', 'readwrite', (store) => store.put(updated));
    return { video: publicVideo(updated) } as T;
  }
  if (method === 'POST' && action === 'metadata/embed') {
    if (!video.stockMetadata) throw new Error('Generate stock metadata before embedding it.');
    const { FFmpeg } = await import('@ffmpeg/ffmpeg');
    const { fetchFile, toBlobURL } = await import('@ffmpeg/util');
    const ffmpeg = new FFmpeg();
    const base = 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm';
    await ffmpeg.load({ coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, 'text/javascript'), wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, 'application/wasm') });
    const input = 'video-input.mp4'; const output = 'video-tagged.mp4';
    await ffmpeg.writeFile(input, await fetchFile(video.videoBlob));
    await ffmpeg.exec(['-i', input, '-map', '0', '-c', 'copy', '-metadata', `title=${video.stockMetadata.title}`, '-metadata', `description=${video.stockMetadata.description}`, '-metadata', `keywords=${video.stockMetadata.keywords.join(', ')}`, '-movflags', '+faststart', output]);
    const bytes = await ffmpeg.readFile(output);
    if (typeof bytes === 'string') throw new Error('Could not create the metadata-tagged MP4.');
    const tagged = new Uint8Array(bytes);
    const buffer = new ArrayBuffer(tagged.byteLength); new Uint8Array(buffer).set(tagged);
    const blob = new Blob([buffer], { type: 'video/mp4' });
    const updated = { ...video, videoBlob: blob, mimeType: 'video/mp4', sizeBytes: blob.size, stockMetadata: { ...video.stockMetadata, embeddedInMp4: true, embeddedAt: new Date().toISOString() } };
    await withStore('videos', 'readwrite', (store) => store.put(updated));
    return { video: publicVideo(updated) } as T;
  }
  return undefined;
}

async function serverRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) headers.set('Content-Type', 'application/json');
  const token = sessionToken || await ensureAccessToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const endpoint = `/api/video-studio${path.replace(/^\/api/, '')}`;
  const response = await fetch(endpoint, { ...init, headers, credentials: 'include' });
  const text = await response.text();
  let data: Record<string, unknown> = {};
  try { data = text ? JSON.parse(text) as Record<string, unknown> : {}; }
  catch { data = { error: text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || `HTTP ${response.status}` }; }
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : `Request failed (${response.status})`);
  return data as T;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (typeof window !== 'undefined') {
    const local = await localRequest<T>(path, init);
    if (local !== undefined) return local;
  }

  const result = await serverRequest<T>(path, init);
  return result;
}

export async function finalizeProceduralVideo(
  job: GenerationJob,
  videoBlob: Blob,
  options: { fps: number; frameCount: number; onStage?: (text: string) => void } = { fps: 30, frameCount: 0 }
): Promise<{ video: VideoRecord; job: GenerationJob; note?: string }> {
  // The rendered file only ever lives in this browser, and the planning job lives in server memory that
  // can disappear between requests, so the record is built here instead of asking the server again.
  let finalBlob = videoBlob;
  let note: string | undefined;
  try {
    options.onStage?.('Encoding MP4...');
    const { convertVideoToMp4 } = await import('@/components/SvgMotionStudio/exportEngine');
    finalBlob = await convertVideoToMp4(
      videoBlob,
      options.fps,
      (percent) => options.onStage?.(`Encoding MP4 ${percent}%`),
      options.frameCount || undefined
    );
  } catch (error) {
    note = `MP4 encoding was not possible (${error instanceof Error ? error.message : 'unknown error'}). Saved as WebM instead.`;
  }
  const now = new Date().toISOString();
  const video: VideoRecord = {
    id: crypto.randomUUID(),
    userId: job.userId,
    jobId: job.id,
    title: job.prompt.slice(0, 70) || 'Generated video',
    folder: '',
    providerSlug: job.providerSlug,
    modelId: job.modelId,
    mode: job.mode,
    prompt: job.prompt,
    negativePrompt: job.negativePrompt,
    settings: job.settings,
    mimeType: finalBlob.type || 'video/webm',
    sizeBytes: finalBlob.size,
    durationSec: job.settings.durationSec,
    aspectRatio: job.settings.aspectRatio,
    resolution: job.settings.resolution,
    createdAt: now,
  };
  const saved = await saveLocalVideo(video, finalBlob);
  const completed: GenerationJob = { ...job, status: 'completed', videoId: saved.id, updatedAt: now, completedAt: now };
  return { video: saved, job: completed, note };
}
