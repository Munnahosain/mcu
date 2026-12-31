/** The boards live on this computer: IndexedDB holds them, pictures included. */
export type ItemKind = "note" | "paper" | "tag" | "photo" | "sticker" | "text";
export type Frame = "none" | "cutout" | "polaroid" | "taped";
export type TextStyle = "hand" | "brush" | "label" | "cutout" | "plain";
export type Item = {
  id: string; kind: ItemKind; x: number; y: number; r: number; s: number; color: string; text: string;
  src?: string; sticker?: string; ratio?: number; frame?: Frame; style?: TextStyle; font?: string;
  attach?: "pin" | "tape"; flip?: boolean; locked?: boolean;
};
export type Stroke = { id: string; marker: boolean; color: string; size: number; points: number[] };
export type Fit = "cover" | "contain" | "tile";
/** How far the surface melts into the top bar. */
export type Fade = "none" | "soft" | "wide";
export type Light = "none" | "window" | "lamp" | "night";
/** A thread tied between two things. */
export type Link = { id: string; a: string; b: string; color: string };
export type Page = { id: string; name: string; bg: string; bgImage?: string; bgFit?: Fit; bgColor?: string; fade?: Fade; light?: Light; links?: Link[]; items: Item[]; strokes: Stroke[] };
export type Picture = { id: string; src: string; ratio: number };
/** Where the toolbar sits, as a share of the free space (0 to 1), and whether it is folded away. */
export type Dock = { x: number; y: number; mini: boolean };
export type Book = { v: 2; active: string; pages: Page[]; mine: Picture[]; backgrounds?: Picture[]; dock: Dock };

export const uid = () => Math.random().toString(36).slice(2, 10);

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("mcu-noteboard", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("boards");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** The first version kept one board; it becomes the first page, with its pictures still in polaroids. */
function upgrade(saved: unknown): Book | null {
  if (!saved || typeof saved !== "object") return null;
  if ((saved as Book).v === 2) return saved as Book;
  const old = saved as { items?: Item[]; strokes?: Stroke[] };
  if (!Array.isArray(old.items)) return null;
  const page: Page = { id: uid(), name: "My board", bg: "paper", items: old.items.map((i) => (i.kind === "photo" ? { ...i, frame: "polaroid" } : i)), strokes: old.strokes ?? [] };
  return { v: 2, active: page.id, pages: [page], mine: [], dock: { x: 0.5, y: 1, mini: false } };
}

export async function loadBook(owner: string): Promise<Book | null> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = db.transaction("boards").objectStore("boards").get(owner);
    request.onsuccess = () => { db.close(); resolve(upgrade(request.result)); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

export async function saveBook(owner: string, book: Book): Promise<void> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("boards", "readwrite");
    tx.objectStore("boards").put(book, owner);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
  });
}

/** Shrinks a picture (PNG, JPG, WebP, SVG…) before it is stored, keeping transparency. */
export async function shrinkPicture(file: Blob, limit = 1200): Promise<{ src: string; ratio: number }> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const w = image.naturalWidth || 900;
    const h = image.naturalHeight || 900;
    // An SVG has no real pixel size, so it may be drawn larger than it says.
    const scale = file.type === "image/svg+xml" ? limit / Math.max(w, h) : Math.min(1, limit / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { src: canvas.toDataURL("image/webp", 0.9), ratio: canvas.width / canvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}
