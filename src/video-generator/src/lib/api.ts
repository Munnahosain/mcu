import { ensureAccessToken } from '@/lib/auth';
import type { FolderRecord, GenerationJob, VideoRecord } from '../types/studio';

let sessionToken: string | null = null;
const DB_NAME = 'mcustock-video-generator';
const DB_VERSION = 1;
const objectUrls = new Map<string, string>();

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
  if (old) URL.revokeObjectURL(old);
  objectUrls.delete(id);
}

function publicVideo(video: StoredVideo): VideoRecord {
  revokeUrl(video.id);
  const url = URL.createObjectURL(video.videoBlob);
  objectUrls.set(video.id, url);
  return { ...video, streamUrl: url, downloadUrl: url };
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
  if (path === '/api/jobs' && method === 'GET') return { jobs: [] } as T;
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
  jobId: string,
  effect: string,
  videoBlob: Blob
): Promise<{ video: VideoRecord; job: GenerationJob }> {
  // Keep rendered media in the browser. Sending a base64 copy through a
  // serverless JSON request can exceed the platform's request-body limit.
  const result = await serverRequest<{ video: VideoRecord; job: GenerationJob }>(
    '/api/procedural/finalize',
    {
      method: 'POST',
      body: JSON.stringify({
        jobId,
        effect,
        videoSizeBytes: videoBlob.size,
        mimeType: videoBlob.type || 'video/webm',
      }),
    }
  );
  result.video = await saveLocalVideo(result.video, videoBlob);
  return result;
}
