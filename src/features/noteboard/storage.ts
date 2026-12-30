/** The board lives on this computer: IndexedDB holds it, photos included. */
export type ItemKind = "note" | "paper" | "tag" | "photo" | "sticker";
export type Item = { id: string; kind: ItemKind; x: number; y: number; r: number; s: number; color: string; text: string; src?: string; sticker?: string; ratio?: number };
export type Stroke = { id: string; marker: boolean; color: string; size: number; points: number[] };
export type Board = { items: Item[]; strokes: Stroke[] };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("mcu-noteboard", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("boards");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadBoard(owner: string): Promise<Board | null> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = db.transaction("boards").objectStore("boards").get(owner);
    request.onsuccess = () => { db.close(); resolve((request.result as Board) ?? null); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

export async function saveBoard(owner: string, board: Board): Promise<void> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("boards", "readwrite");
    tx.objectStore("boards").put(board, owner);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
  });
}

/** Shrinks a picture before it is stored, keeping transparency. */
export async function shrinkPicture(file: Blob): Promise<{ src: string; ratio: number }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return { src: canvas.toDataURL("image/webp", 0.86), ratio: canvas.width / canvas.height };
}
