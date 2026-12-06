/**
 * Safe client-side storage with in-memory cache and IndexedDB persistence.
 * Solves sessionStorage 5MB quota errors for large vector / SVG / 3D files
 * and ensures full persistence across navigation between Splitter and 3D Studio.
 */

const memoryCache = new Map<string, unknown>();

const DB_NAME = "mcustock_client_db";
const DB_VERSION = 1;
const STORE_NAME = "workspace_store";

function getIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      return reject(new Error("IndexedDB not supported"));
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function idbGet<T>(key: string): Promise<T | null> {
  if (memoryCache.has(key)) {
    return memoryCache.get(key) as T;
  }
  try {
    const db = await getIDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const val = (req.result as T) ?? null;
        if (val !== null) memoryCache.set(key, val);
        resolve(val);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export function idbGetSync<T>(key: string): T | null {
  return memoryCache.has(key) ? (memoryCache.get(key) as T) : null;
}

export async function idbSet<T>(key: string, value: T): Promise<boolean> {
  memoryCache.set(key, value);
  try {
    const db = await getIDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(value, key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

type CollectionManifest = { __collectionVersion: 1; ids: string[] };
const collectionItemKey = (key: string, id: string) => `__collection:${key}:${id}`;

function yieldToMainThread() {
  return new Promise<void>((resolve) => {
    // A frame can paint before we continue; the timer covers hidden tabs where animation frames are paused.
    const fallback = window.setTimeout(resolve, 50);
    window.requestAnimationFrame(() => window.setTimeout(() => { window.clearTimeout(fallback); resolve(); }, 0));
  });
}

/** Load an IndexedDB collection stored as individual records, with legacy-array migration support. */
export async function idbGetCollection<T extends { id: string }>(key: string): Promise<T[]> {
  const cached = memoryCache.get(key);
  if (Array.isArray(cached)) return cached as T[];
  try {
    const db = await getIDB();
    const manifest = await new Promise<CollectionManifest | T[] | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as CollectionManifest | T[] | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
    if (Array.isArray(manifest)) {
      memoryCache.set(key, manifest);
      return manifest;
    }
    if (!manifest || !('__collectionVersion' in manifest) || manifest.__collectionVersion !== 1) return [];
    // Read one record at a time and hand the main thread back between large ones: decoding big stored
    // projects and render jobs is synchronous, and reading them all at once froze the page.
    const items: unknown[] = [];
    let sliceStart = performance.now();
    for (const id of manifest.ids) {
      items.push(await new Promise<unknown>((resolve) => {
        const req = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(collectionItemKey(key, id));
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      }));
      if (performance.now() - sliceStart > 12) { await yieldToMainThread(); sliceStart = performance.now(); }
    }
    const result = items.filter((item) => item !== null) as T[];
    memoryCache.set(key, result);
    return result;
  } catch { return []; }
}

/** Persist only changed collection rows so large queued files are not cloned on every status update. */
export async function idbSyncCollection<T extends { id: string }>(key: string, items: T[], previous: T[]): Promise<boolean> {
  memoryCache.set(key, items);
  try {
    const db = await getIDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const getManifest = store.get(key);
      getManifest.onsuccess = () => {
        const stored = getManifest.result as CollectionManifest | T[] | undefined;
        const isLegacy = Array.isArray(stored);
        const oldIds = isLegacy ? stored.map(item => item.id) : (!isLegacy && stored?.__collectionVersion === 1 ? stored.ids : previous.map(item => item.id));
        const oldById = new Map(previous.map(item => [item.id, item]));
        for (const item of items) {
          if (isLegacy || !oldById.has(item.id) || oldById.get(item.id) !== item) store.put(item, collectionItemKey(key, item.id));
        }
        const nextIds = new Set(items.map(item => item.id));
        for (const id of oldIds) if (!nextIds.has(id)) store.delete(collectionItemKey(key, id));
        store.put({ __collectionVersion: 1, ids: items.map(item => item.id) } satisfies CollectionManifest, key);
      };
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    });
  } catch { return false; }
}

export async function idbClearCollection(key: string): Promise<void> {
  memoryCache.delete(key);
  try {
    const db = await getIDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.delete(key);
      const keys = store.getAllKeys();
      keys.onsuccess = () => {
        const prefix = `__collection:${key}:`;
        for (const itemKey of keys.result) if (typeof itemKey === "string" && itemKey.startsWith(prefix)) store.delete(itemKey);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch { /* Ignore unavailable storage */ }
}

export async function idbRemove(key: string): Promise<void> {
  memoryCache.delete(key);
  try {
    const db = await getIDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

// SessionStorage wrappers with in-memory fallback if quota exceeds
export function readSessionValue<T>(key: string): T | null {
  if (memoryCache.has(key)) {
    return memoryCache.get(key) as T;
  }
  try {
    const value = typeof window !== "undefined" ? window.sessionStorage.getItem(key) : null;
    if (value) {
      const parsed = JSON.parse(value) as T;
      memoryCache.set(key, parsed);
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeSessionValue<T>(key: string, value: T): boolean {
  memoryCache.set(key, value);
  try {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(key, JSON.stringify(value));
    }
    return true;
  } catch {
    // SessionStorage quota exceeded, but value is safely preserved in memoryCache!
    return true;
  }
}

export function removeSessionValue(key: string): void {
  memoryCache.delete(key);
  try {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
}

export async function clearAllWorkspaceStorage(): Promise<void> {
  memoryCache.clear();
  try {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem("mcustock_studio_assets");
      window.sessionStorage.removeItem("mcustock_studio_import");
      window.sessionStorage.removeItem("mcustock_splitter_workspace");
      window.sessionStorage.removeItem("mcustock_3d_studio_controls");
    }
    const db = await getIDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

