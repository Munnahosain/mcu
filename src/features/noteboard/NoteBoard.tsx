"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent as ReactDragEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toPng } from "html-to-image";
import { IconButton } from "@/components/ui/SettingsKit";
import { ChevronsDown, ChevronsUp, Copy, Download, Eraser, FileText, FlipHorizontal, GripVertical, Highlighter, ImagePlus, LayoutGrid, Lock, Minus, MousePointer2, Palette, Pencil, Plus, Redo2, RotateCcw, Sticker, StickyNote, Tag, Trash2, Type, Undo2, Unlock, Upload, X, Layers } from "@/components/ui/kit-icons";
import { getAuthUser } from "@/lib/auth";
import { robotReact, watchRobotFiles } from "@/lib/robot";
import { ItemView, anchorOf } from "./ItemView";
import { STICKERS, StickerArt } from "./stickers";
import { THINGS } from "./things";
import { loadBook, saveBook, shrinkPicture, uid, type Book, type Fade, type Fit, type Light, type Frame, type Item, type ItemKind, type Page, type Picture, type Stroke } from "./storage";
import { BACKGROUNDS, TEMPLATES, make, pageFrom } from "./templates";
import "@fontsource/anton/400.css";
import "@fontsource/caveat/500.css";
import "@fontsource/caveat/700.css";
import "@fontsource/galada/400.css";
import "@fontsource/oswald/600.css";
import "@fontsource/space-mono/700.css";
import "./noteboard.css";

type Tool = "move" | "pen" | "marker" | "eraser";
type Surface = "surfaces" | "pictures" | "colour";
type Panel = "draw" | "add" | "stickers" | "background" | "templates" | "pages" | null;

const PAPERS = ["#ffe680", "#ffc4d6", "#bfe3ff", "#c9f2c0", "#fffdf6", "#ffd2a1"];
const INKS = ["#1f2430", "#ffffff", "#d6362b", "#2563eb", "#1d9a55", "#f59e0b", "#7c5cff"];
const LABELS = ["#c73a32", "#f5d312", "#fdfcf6", "#6b4226", "#3b2f8f", "#1f6fb2", "#1f7a4d", "#23262f"];
const FONTS = [
  { name: "Handwriting", value: '"Caveat", "Galada", cursive' },
  { name: "Brush", value: '"Galada", cursive' },
  { name: "Poster", value: '"Anton", "Galada", sans-serif' },
  { name: "Headline", value: '"Oswald", "Galada", sans-serif' },
  { name: "Typewriter", value: '"Space Mono", "Galada", monospace' },
];
const FRAMES: { id: Frame; name: string }[] = [{ id: "none", name: "Picture only" }, { id: "cutout", name: "White cut-out" }, { id: "polaroid", name: "Polaroid" }, { id: "taped", name: "Taped" }];
const COLOURS = ["#f4f1e9", "#c9c8c4", "#f6d9d5", "#d9e8d2", "#cfe0f5", "#2f6b3a", "#1d4f91", "#3b2f8f", "#17181c"];
const FITS: { id: Fit; name: string }[] = [{ id: "cover", name: "Fill" }, { id: "contain", name: "Whole picture" }, { id: "tile", name: "Repeat" }];
const FADES: { id: Fade; name: string }[] = [{ id: "none", name: "Off" }, { id: "soft", name: "Soft" }, { id: "wide", name: "Wide" }];
const LIGHTS: { id: Light; name: string }[] = [{ id: "none", name: "Plain" }, { id: "window", name: "Window" }, { id: "lamp", name: "Desk lamp" }, { id: "night", name: "Night" }];
/** A thread sags under its own weight. */
const thread = (a: { x: number; y: number }, b: { x: number; y: number }) => `M${a.x} ${a.y}Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 + Math.min(110, Math.hypot(b.x - a.x, b.y - a.y) * 0.16)} ${b.x} ${b.y}`;
const isDark = (hex: string) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 128; };
const WRITABLE: ItemKind[] = ["note", "paper", "tag", "text"];
const DRAG = "application/x-nb";

const tilt = () => Math.round((Math.random() - 0.5) * 8);
const pathOf = (p: number[]) => {
  if (p.length < 4) return `M${p[0]} ${p[1]}l.1 .1`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length - 2; i += 2) d += `Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
  return `${d}L${p[p.length - 2]} ${p[p.length - 1]}`;
};
/** Follows the pointer until it is let go. */
const follow = (move: (event: PointerEvent) => void, done: () => void) => {
  const end = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
    done();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
};
const Tile = ({ label, icon, onClick }: { label: string; icon: ReactNode; onClick: () => void }) => <button type="button" className="nb-tile" onClick={onClick}>{icon}<span>{label}</span></button>;
const activeOf = (book: Book) => book.pages.find((p) => p.id === book.active) ?? book.pages[0];

// The scroller is padded to reach up behind the top bar; the board itself starts below that.
const tall = (box: HTMLElement) => box.clientHeight - parseFloat(getComputedStyle(box).paddingTop);

export default function NoteBoard() {
  const [book, setBook] = useState<Book | null>(null);
  const [tool, setTool] = useState<Tool>("move");
  const [ink, setInk] = useState(INKS[0]);
  const [size, setSize] = useState(4);
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [notice, setNotice] = useState("");
  const [doomed, setDoomed] = useState<string | null>(null);
  const [surfaceTab, setSurfaceTab] = useState<Surface>("surfaces");
  /** A drag inside the colour picker is one step for Undo, not hundreds. */
  const colouring = useRef(false);
  const [lift, setLift] = useState<{ id: string; swing: number } | null>(null);
  /** The thing a thread is waiting to be tied from. */
  const [tying, setTying] = useState<string | null>(null);
  const [depth, setDepth] = useState({ back: 0, forward: 0 });
  const root = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const mineInput = useRef<HTMLInputElement>(null);
  const bgInput = useRef<HTMLInputElement>(null);
  const current = useRef<Book | null>(null);
  const past = useRef<Page[]>([]);
  const future = useRef<Page[]>([]);
  const textBefore = useRef<Page | null>(null);
  const owner = useRef("local");
  const userName = useRef("");

  const show = useCallback((next: Book) => { current.current = next; setBook(next); }, []);
  const page = () => activeOf(current.current!);
  /** Shows `next` in place of the open page. */
  const showPage = useCallback((next: Page) => {
    const now = current.current;
    if (now) show({ ...now, pages: now.pages.map((p) => (p.id === next.id ? next : p)) });
  }, [show]);
  /** Keeps `before` for Undo and shows `next`. */
  const commit = useCallback((next: Page, before = current.current && activeOf(current.current)) => {
    if (before) past.current = [...past.current.slice(-59), before];
    future.current = [];
    setDepth({ back: past.current.length, forward: 0 });
    showPage(next);
  }, [showPage]);
  const step = useCallback((direction: "back" | "forward") => {
    const from = direction === "back" ? past : future;
    const to = direction === "back" ? future : past;
    const next = from.current.pop();
    if (!next || !current.current) return;
    to.current.push(activeOf(current.current));
    setDepth({ back: past.current.length, forward: future.current.length });
    setPicked(null);
    setEditing(null);
    showPage(next);
  }, [showPage]);
  const forget = () => { past.current = []; future.current = []; setDepth({ back: 0, forward: 0 }); setPicked(null); setEditing(null); };

  const screen = () => ({ w: scroller.current?.clientWidth || 1200, h: (scroller.current && tall(scroller.current)) || 640 });

  useEffect(() => {
    let cancelled = false;
    const user = getAuthUser();
    owner.current = user?.id || user?.email || "local";
    userName.current = user?.name || "";
    void loadBook(owner.current).catch(() => null).then((saved) => {
      if (cancelled) return;
      if (saved) return show(saved);
      const first = pageFrom("portfolio", userName.current, screen().w, screen().h - 60);
      show({ v: 2, active: first.id, pages: [first], mine: [], dock: { x: 0.5, y: 1, mini: false } });
    });
    return () => { cancelled = true; };
  }, [show]);

  useEffect(() => {
    if (!book) return;
    const save = () => void saveBook(owner.current, book).then(() => setNotice("")).catch(() => setNotice("Could not save the board: this computer's storage is full or blocked."));
    const timer = window.setTimeout(save, 350);
    // A closed tab or a change of page must not lose the last few strokes.
    window.addEventListener("pagehide", save);
    return () => { window.clearTimeout(timer); window.removeEventListener("pagehide", save); };
  }, [book]);
  useEffect(() => () => { if (current.current) void saveBook(owner.current, current.current).catch(() => undefined); }, []);

  const point = (event: { clientX: number; clientY: number }) => {
    const at = surface.current!.getBoundingClientRect();
    return { x: event.clientX - at.left, y: event.clientY - at.top };
  };
  const middle = () => {
    const box = scroller.current!;
    const spread = () => (Math.random() - 0.5) * 120;
    return { x: box.scrollLeft + box.clientWidth / 2 + spread(), y: box.scrollTop + tall(box) / 2 - 30 + spread() };
  };

  const add = (kind: ItemKind, extra: Partial<Item> = {}, at = middle(), write = WRITABLE.includes(kind)) => {
    if (!current.current) return;
    const dark = page().bgImage ? false : page().bg === "colour" ? isDark(page().bgColor || COLOURS[0]) : BACKGROUNDS.find((b) => b.id === page().bg)?.dark;
    const item = make(kind, at.x, at.y, { r: tilt(), ...(kind === "text" && dark && extra.style !== "label" ? { color: "#ffffff" } : null), ...extra });
    commit({ ...page(), items: [...page().items, item] });
    if (kind === "sticker" || kind === "photo") robotReact("like");
    setTool("move");
    setPanel(null);
    setPicked(item.id);
    setEditing(write ? item.id : null);
  };

  const readPictures = async (files: Iterable<File>) => {
    const pictures: (Picture & { name: string })[] = [];
    for (const file of files) {
      if (!file.type.startsWith("image/")) continue;
      try {
        pictures.push({ id: uid(), name: file.name, ...(await shrinkPicture(file)) });
      } catch {
        setNotice(`Could not read ${file.name}.`);
      }
    }
    return pictures;
  };
  const addPictures = async (files: Iterable<File>, at?: { x: number; y: number }) => {
    const pictures = await readPictures(files);
    pictures.forEach((p, i) => {
      const base = at ?? middle();
      add("photo", { src: p.src, ratio: p.ratio, r: 0 }, { x: base.x + i * 36, y: base.y + i * 36 });
    });
  };
  const addMine = async (files: Iterable<File>) => {
    const pictures = await readPictures(files);
    const now = current.current;
    if (now && pictures.length) show({ ...now, mine: [...pictures.map(({ id, src, ratio }) => ({ id, src, ratio })), ...now.mine] });
  };
  const addOwn = (picture: Picture, at?: { x: number; y: number }) => add("photo", { src: picture.src, ratio: picture.ratio, r: 0, s: 0.6 }, at);

  const addBackgrounds = async (files: Iterable<File>) => {
    const added: Picture[] = [];
    for (const file of files) {
      try {
        const { src, ratio } = await shrinkPicture(file, 2560);
        added.push({ id: uid(), src, ratio });
      } catch {
        setNotice(`Could not read ${file.name}.`);
      }
    }
    const now = current.current;
    if (!now || !added.length) return;
    show({ ...now, backgrounds: [...added, ...(now.backgrounds ?? [])] });
    commit({ ...page(), bgImage: added[0].src });
  };
  /** Takes a picture off the board and lays it underneath everything. */
  const makeBackground = (item: Item) => {
    const now = current.current;
    if (!now || !item.src) return;
    if (!now.backgrounds?.some((b) => b.src === item.src)) show({ ...now, backgrounds: [{ id: uid(), src: item.src, ratio: item.ratio || 1 }, ...(now.backgrounds ?? [])] });
    commit({ ...page(), bgImage: item.src, items: page().items.filter((i) => i.id !== item.id) });
    setPicked(null);
  };
  const paint = (bgColor: string) => {
    const next = { ...page(), bg: "colour", bgColor, bgImage: undefined };
    if (colouring.current) return showPage(next);
    colouring.current = true;
    commit(next);
  };

  const takeFiles = useRef(addPictures);
  useEffect(() => { takeFiles.current = addPictures; });
  const loaded = Boolean(book);
  useEffect(() => (loaded ? watchRobotFiles("board", (files) => void takeFiles.current(files)) : undefined), [loaded]);

  const change = (id: string, patch: Partial<Item>) => {
    if (current.current) showPage({ ...page(), items: page().items.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
  };
  const edit = (id: string, patch: Partial<Item>) => commit({ ...page(), items: page().items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
  const remove = useCallback((id: string) => {
    if (!current.current) return;
    const now = activeOf(current.current);
    commit({ ...now, items: now.items.filter((item) => item.id !== id), links: now.links?.filter((l) => l.a !== id && l.b !== id) });
    setPicked(null);
    setEditing(null);
  }, [commit]);
  const duplicate = (item: Item) => {
    const copy = { ...item, id: uid(), x: item.x + 28, y: item.y + 28, locked: false };
    commit({ ...page(), items: [...page().items, copy] });
    setPicked(copy.id);
  };
  const restack = (item: Item, front: boolean) => {
    const rest = page().items.filter((i) => i.id !== item.id);
    commit({ ...page(), items: front ? [...rest, item] : [item, ...rest] });
  };

  const tie = (from: string, to: string) => {
    const now = page();
    if (from === to || now.links?.some((l) => (l.a === from && l.b === to) || (l.a === to && l.b === from))) return;
    // Tying pins both ends down, where there is something flat to pin.
    const items = now.items.map((i) => ((i.id === from || i.id === to) && !i.attach && i.kind !== "sticker" && i.kind !== "text" ? { ...i, attach: "pin" as const } : i));
    commit({ ...now, items, links: [...(now.links ?? []), { id: uid(), a: from, b: to, color: "#c73a32" }] });
  };

  const dragItem = (event: ReactPointerEvent, item: Item) => {
    if (tool !== "move" || event.button !== 0) return;
    event.stopPropagation();
    setPanel(null);
    if (tying) {
      event.preventDefault();
      tie(tying, item.id);
      setTying(null);
      return;
    }
    if (editing === item.id) return;
    event.preventDefault();
    setEditing(null);
    setPicked(item.id);
    if (item.locked) return;
    const before = page();
    const from = point(event);
    let moved = false;
    let last = from.x;
    let swing = 0;
    let rest = 0;
    follow((e) => {
      const to = point(e);
      if (!moved && Math.hypot(to.x - from.x, to.y - from.y) < 3) return;
      moved = true;
      // It trails behind the hand, then hangs straight again when the hand stops.
      swing = Math.max(-11, Math.min(11, swing * 0.7 + (to.x - last) * 0.28));
      last = to.x;
      setLift({ id: item.id, swing });
      window.clearTimeout(rest);
      rest = window.setTimeout(() => { swing = 0; setLift({ id: item.id, swing }); }, 90);
      change(item.id, { x: Math.max(0, item.x + to.x - from.x), y: Math.max(0, item.y + to.y - from.y) });
    }, () => { window.clearTimeout(rest); setLift(null); if (moved) commit(page(), before); });
  };

  const turnItem = (event: ReactPointerEvent, item: Item) => {
    event.stopPropagation();
    event.preventDefault();
    const before = page();
    const from = point(event);
    const startAngle = Math.atan2(from.y - item.y, from.x - item.x);
    const startFar = Math.max(1, Math.hypot(from.x - item.x, from.y - item.y));
    follow((e) => {
      const to = point(e);
      const angle = item.r + ((Math.atan2(to.y - item.y, to.x - item.x) - startAngle) * 180) / Math.PI;
      change(item.id, { r: Math.round(angle), s: Math.min(8, Math.max(0.2, (item.s * Math.hypot(to.x - item.x, to.y - item.y)) / startFar)) });
    }, () => commit(page(), before));
  };

  const onSurface = (event: ReactPointerEvent) => {
    if (event.button !== 0) return;
    setPanel(null);
    setEditing(null);
    setPicked(null);
    setTying(null);
    (document.activeElement as HTMLElement | null)?.blur();
    if (tool === "move" || !current.current) return;
    event.preventDefault();
    const before = page();
    const from = point(event);
    if (tool === "eraser") {
      let erased = false;
      const rub = (p: { x: number; y: number }) => {
        const now = page();
        const kept = now.strokes.filter((s) => {
          for (let i = 0; i < s.points.length; i += 2) if (Math.hypot(s.points[i] - p.x, s.points[i + 1] - p.y) < 12 + s.size / 2) return false;
          return true;
        });
        if (kept.length !== now.strokes.length) { erased = true; showPage({ ...now, strokes: kept }); }
      };
      rub(from);
      follow((e) => rub(point(e)), () => { if (erased) commit(page(), before); });
      return;
    }
    const stroke: Stroke = { id: uid(), marker: tool === "marker", color: ink, size: tool === "marker" ? size * 4 : size, points: [from.x, from.y] };
    showPage({ ...before, strokes: [...before.strokes, stroke] });
    follow((e) => {
      const to = point(e);
      stroke.points = [...stroke.points, Math.round(to.x), Math.round(to.y)];
      showPage({ ...before, strokes: [...before.strokes, { ...stroke }] });
    }, () => commit(page(), before));
  };

  const onDrop = (event: ReactDragEvent) => {
    event.preventDefault();
    const at = point(event);
    const dragged = event.dataTransfer.getData(DRAG);
    if (dragged.startsWith("s:")) add("sticker", { sticker: dragged.slice(2), ...(THINGS[dragged.slice(2)] ? { s: dragged === "s:keyboard" ? 3 : 1.6 } : null) }, at);
    else if (dragged.startsWith("m:")) { const picture = current.current?.mine.find((m) => m.id === dragged.slice(2)); if (picture) addOwn(picture, at); }
    else void addPictures([...event.dataTransfer.files], at);
  };

  const moveDock = (event: ReactPointerEvent) => {
    if (event.button !== 0 || !current.current) return;
    event.preventDefault();
    const frame = dock.current!.parentElement!.getBoundingClientRect();
    const box = dock.current!.getBoundingClientRect();
    const grab = { x: event.clientX - box.left, y: event.clientY - box.top };
    const start = { x: event.clientX, y: event.clientY };
    let moved = false;
    setPanel(null);
    follow((e) => {
      if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4) return;
      moved = true;
      const size = dock.current!.getBoundingClientRect();
      const share = (value: number, free: number) => Math.min(1, Math.max(0, value / Math.max(1, free)));
      show({ ...current.current!, dock: { ...current.current!.dock, x: share(e.clientX - frame.left - grab.x, frame.width - size.width), y: share(e.clientY - frame.top - grab.y, frame.height - size.height) } });
    }, () => {
      // A press that never moved is a click: the folded button opens.
      if (!moved && current.current!.dock.mini) show({ ...current.current!, dock: { ...current.current!.dock, mini: false } });
    });
  };

  const openPage = (id: string) => { if (current.current) { show({ ...current.current, active: id }); forget(); setDoomed(null); } };
  const addPage = (next: Page) => { if (current.current) { show({ ...current.current, active: next.id, pages: [...current.current.pages, next] }); forget(); setPanel(null); } };
  const deletePage = (id: string) => {
    const now = current.current;
    if (!now || now.pages.length < 2) return;
    if (doomed !== id) return setDoomed(id);
    const pages = now.pages.filter((p) => p.id !== id);
    show({ ...now, pages, active: now.active === id ? pages[0].id : now.active });
    forget();
    setDoomed(null);
  };

  const download = async () => {
    setPicked(null);
    setEditing(null);
    setPanel(null);
    setNotice("");
    const node = surface.current!;
    // The picture keeps its whole surface: the fade into the top bar is only for the screen.
    node.dataset.export = "1";
    await new Promise((done) => window.setTimeout(done, 120));
    try {
      // The board itself, not whatever a turned thing hangs over its edge.
      const url = await toPng(node, { pixelRatio: 2, width: node.offsetWidth, height: node.offsetHeight });
      const link = document.createElement("a");
      link.href = url;
      link.download = `${page().name.replace(/[^\p{L}\p{M}\p{N} _-]+/gu, "") || "board"}.png`;
      link.click();
    } catch {
      setNotice("Could not make the picture of this board.");
    } finally {
      delete node.dataset.export;
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [role=dialog]")) { if (event.key === "Escape") { target.blur(); setEditing(null); } return; }
      const key = event.key.toLowerCase();
      const item = current.current && picked ? page().items.find((i) => i.id === picked) : null;
      if ((event.ctrlKey || event.metaKey) && key === "z") { event.preventDefault(); step(event.shiftKey ? "forward" : "back"); }
      else if ((event.ctrlKey || event.metaKey) && key === "y") { event.preventDefault(); step("forward"); }
      else if ((event.ctrlKey || event.metaKey) && key === "d" && item) { event.preventDefault(); duplicate(item); }
      else if (event.ctrlKey || event.metaKey || event.altKey) return;
      else if ((event.key === "Delete" || event.key === "Backspace") && item && !item.locked) { event.preventDefault(); remove(item.id); }
      else if (key === "v") setTool("move");
      else if (key === "p") setTool("pen");
      else if (key === "h") setTool("marker");
      else if (key === "e") setTool("eraser");
      else if (key === "t") add("text", { style: "hand" });
      else if (event.key === "Escape") { setPicked(null); setPanel(null); setTool("move"); setTying(null); }
    };
    const onPaste = (event: ClipboardEvent) => {
      if ((event.target as HTMLElement).closest?.("input, textarea")) return;
      const files = [...(event.clipboardData?.files ?? [])];
      if (files.length) { event.preventDefault(); void addPictures(files); }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("paste", onPaste); };
  });

  const open = book ? activeOf(book) : null;
  const selected = open?.items.find((item) => item.id === picked) ?? null;
  const palette = !selected ? null : selected.kind === "note" || selected.kind === "paper" ? PAPERS : selected.kind === "tag" || (selected.kind === "text" && selected.style === "label") ? LABELS : selected.kind === "text" && selected.style !== "cutout" ? INKS : null;
  const drawing = tool !== "move";
  // The board grows to hold whatever has been put far down or far right.
  const extent = (open?.items ?? []).reduce((m, i) => ({ w: Math.max(m.w, i.x + 120), h: Math.max(m.h, i.y + 120) }), { w: 0, h: 0 });
  const at = book?.dock ?? { x: 0.5, y: 1, mini: false };
  const overlayHost = typeof document !== "undefined" ? root.current?.closest(".studio-app") ?? document.body : null;
  const upright = !at.mini && (at.x <= 0.03 || at.x >= 0.97) && at.y > 0.03 && at.y < 0.97;
  const toggle = (name: Panel) => { colouring.current = false; setPanel((now) => (now === name ? null : name)); setDoomed(null); };
  const panelButton = (name: Exclude<Panel, null>, label: string, icon: ReactNode, active = false) => <IconButton label={label} active={panel === name || active} onClick={() => toggle(name)}>{icon}</IconButton>;
  return (
    <div ref={root} className="nb mono-icons" data-tool={tool}>
      <div ref={scroller} className="nb-scroll">
        <div
          ref={surface}
          className="nb-surface"
          data-fade={open?.fade ?? "soft"}
          data-tying={tying || undefined}
          style={{ minWidth: extent.w, minHeight: extent.h }}
          // The desk lamp follows the hand.
          onPointerMove={open?.light === "lamp" ? (event) => { const p = point(event); surface.current!.style.setProperty("--lx", `${p.x}px`); surface.current!.style.setProperty("--ly", `${p.y}px`); } : undefined}
          onPointerDown={onSurface}
          onDragOver={(event) => event.preventDefault()}
          onDrop={onDrop}
        >
          <div
            className={`nb-backdrop ${open?.bgImage ? "" : `nb-bg-${open?.bg ?? "paper"}`}`}
            style={open?.bgImage
              ? { backgroundImage: `url(${open.bgImage})`, backgroundSize: open.bgFit === "tile" ? "480px auto" : open.bgFit ?? "cover", backgroundRepeat: open.bgFit === "tile" ? "repeat" : "no-repeat", backgroundPosition: "center" }
              : open?.bg === "colour" ? { backgroundColor: open.bgColor } : undefined}
          />
          {open?.items.map((item) => (
            <ItemView
              key={item.id}
              item={item}
              picked={picked === item.id}
              writing={editing === item.id}
              handle={picked === item.id && tool === "move" && !item.locked}
              swing={lift?.id === item.id ? lift.swing : undefined}
              onDown={(event) => dragItem(event, item)}
              onWrite={() => { if (tool === "move" && !item.locked && (WRITABLE.includes(item.kind) || (item.kind === "photo" && item.frame === "polaroid"))) { setPicked(item.id); setEditing(item.id); } }}
              onTurn={(event) => turnItem(event, item)}
              onText={(value) => change(item.id, { text: value })}
              onTextStart={() => { textBefore.current = page(); }}
              onTextEnd={(value) => {
                const before = textBefore.current;
                if (before && before.id === page().id && before.items.find((i) => i.id === item.id)?.text !== value) commit(page(), before);
                setEditing((id) => (id === item.id ? null : id));
              }}
            />
          ))}
          <svg className="nb-threads" aria-hidden="true">
            {open?.links?.map((link) => {
              const a = open.items.find((i) => i.id === link.a);
              const b = open.items.find((i) => i.id === link.b);
              if (!a || !b) return null;
              const d = thread(anchorOf(a), anchorOf(b));
              return <g key={link.id}><path d={d} className="nb-thread-shadow" /><path d={d} stroke={link.color} strokeWidth="2.6" /><path d={d} stroke="#fff" strokeOpacity="0.35" strokeWidth="0.8" strokeDasharray="2 3" /></g>;
            })}
          </svg>
          <svg className="nb-ink" aria-hidden="true">
            {open?.strokes.map((stroke) => <path key={stroke.id} d={pathOf(stroke.points)} stroke={stroke.color} strokeWidth={stroke.size} opacity={stroke.marker ? 0.42 : 1} />)}
          </svg>
          {open?.light && open.light !== "none" ? <div className={`nb-light nb-light-${open.light}`} aria-hidden="true" /> : null}
        </div>
      </div>

      {selected && tool === "move" && overlayHost ? createPortal(
        <div className="nb nb-overlay mono-icons">
        <div className="nb-bar nb-picked" role="toolbar" aria-label="Selected item">
          {selected.locked ? null : (
            <>
              {palette?.map((color) => <button key={color} type="button" className="nb-dot" style={{ background: color }} aria-label={`Colour ${color}`} aria-pressed={selected.color === color} onClick={() => edit(selected.id, { color })} />)}
              {WRITABLE.includes(selected.kind) && selected.style !== "cutout" ? (
                <select className="nb-select" aria-label="Font" value={selected.font ?? ""} onChange={(event) => edit(selected.id, { font: event.target.value || undefined })}>
                  <option value="">Font</option>
                  {FONTS.map((f) => <option key={f.name} value={f.value}>{f.name}</option>)}
                </select>
              ) : null}
              {selected.kind === "photo" ? FRAMES.map((f) => <button key={f.id} type="button" className="nb-chip" aria-pressed={(selected.frame ?? "none") === f.id} onClick={() => edit(selected.id, { frame: f.id })}>{f.name}</button>) : null}
              <button type="button" className="nb-chip" aria-pressed={selected.attach === "pin"} onClick={() => edit(selected.id, { attach: selected.attach === "pin" ? undefined : "pin" })}>Pin</button>
              <button type="button" className="nb-chip" aria-pressed={selected.attach === "tape"} onClick={() => edit(selected.id, { attach: selected.attach === "tape" ? undefined : "tape" })}>Tape</button>
              <button type="button" className="nb-chip" aria-pressed={tying === selected.id} onClick={() => setTying(tying === selected.id ? null : selected.id)}>String</button>
              {open?.links?.some((l) => l.a === selected.id || l.b === selected.id) ? <button type="button" className="nb-chip" onClick={() => commit({ ...page(), links: page().links?.filter((l) => l.a !== selected.id && l.b !== selected.id) })}>Cut string</button> : null}
              <span className="nb-split" />
              {selected.kind === "photo" || selected.kind === "sticker" ? <IconButton label="Flip" onClick={() => edit(selected.id, { flip: !selected.flip })}><FlipHorizontal /></IconButton> : null}
              {selected.kind === "photo" ? <button type="button" className="nb-chip" onClick={() => makeBackground(selected)}>Set as background</button> : null}
              {selected.kind === "photo" ? <IconButton label="Keep in My stickers" onClick={() => { const now = current.current!; if (!now.mine.some((m) => m.src === selected.src)) show({ ...now, mine: [{ id: uid(), src: selected.src!, ratio: selected.ratio || 1 }, ...now.mine] }); setPanel("stickers"); }}><Sticker /></IconButton> : null}
              <IconButton label="Bring to front" onClick={() => restack(selected, true)}><ChevronsUp /></IconButton>
              <IconButton label="Send to back" onClick={() => restack(selected, false)}><ChevronsDown /></IconButton>
              <IconButton label="Duplicate (Ctrl+D)" onClick={() => duplicate(selected)}><Copy /></IconButton>
            </>
          )}
          <IconButton label={selected.locked ? "Unlock" : "Lock in place"} active={selected.locked} onClick={() => edit(selected.id, { locked: !selected.locked })}>{selected.locked ? <Lock /> : <Unlock />}</IconButton>
          {selected.locked ? null : <IconButton label="Delete (Del)" onClick={() => remove(selected.id)}><Trash2 /></IconButton>}
        </div>
        </div>,
        overlayHost
      ) : null}

      {book && overlayHost ? createPortal(
        <div className="nb nb-overlay mono-icons">
        <div ref={dock} className="nb-dock" data-upright={upright || undefined} data-mini={at.mini || undefined} data-up={at.y > 0.5 || undefined} data-side={at.x < 0.34 ? "left" : at.x > 0.66 ? "right" : "middle"} style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%`, translate: `${-at.x * 100}% ${-at.y * 100}%` }}>
          {at.mini ? (
            <button type="button" className="nb-fab" aria-label="Open the board tools (drag to move)" title="Board tools (drag to move)" onPointerDown={moveDock} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") show({ ...book, dock: { ...at, mini: false } }); }}><Pencil /></button>
          ) : (
            <div className="nb-tools" role="toolbar" aria-label="Board tools">
              <span className="nb-grip" title="Drag the toolbar anywhere" onPointerDown={moveDock}><GripVertical /></span>
              <IconButton label="Move (V)" active={tool === "move" && !panel} onClick={() => { setTool("move"); setPanel(null); }}><MousePointer2 /></IconButton>
              {panelButton("draw", "Draw", tool === "marker" ? <Highlighter /> : tool === "eraser" ? <Eraser /> : <Pencil />, drawing)}
              {panelButton("add", "Add notes, words and pictures", <Plus />)}
              {panelButton("stickers", "Stickers", <Sticker />)}
              {panelButton("background", "Board surface", <Palette />)}
              {panelButton("templates", "Designs", <LayoutGrid />)}
              {panelButton("pages", "My boards", <Layers />)}
              <span className="nb-split" />
              <IconButton label="Undo (Ctrl+Z)" disabled={!depth.back} onClick={() => step("back")}><Undo2 /></IconButton>
              <IconButton label="Redo (Ctrl+Y)" disabled={!depth.forward} onClick={() => step("forward")}><Redo2 /></IconButton>
              <IconButton label="Save as picture" onClick={() => void download()}><Download /></IconButton>
              <IconButton label="Fold the toolbar away" onClick={() => { setPanel(null); show({ ...book, dock: { ...at, mini: true } }); }}><Minus /></IconButton>
            </div>
          )}

          {panel && !at.mini ? (
            <div className="nb-panel" data-panel={panel}>
              {panel === "draw" ? (
                <>
                  <div className="nb-row">
                    <IconButton label="Pen (P)" active={tool === "pen"} onClick={() => { setTool("pen"); setPicked(null); }}><Pencil /></IconButton>
                    <IconButton label="Highlighter (H)" active={tool === "marker"} onClick={() => { setTool("marker"); setPicked(null); if (ink === INKS[0]) setInk(INKS[5]); }}><Highlighter /></IconButton>
                    <IconButton label="Eraser (E)" active={tool === "eraser"} onClick={() => { setTool("eraser"); setPicked(null); }}><Eraser /></IconButton>
                    <span className="nb-split" />
                    {[2, 4, 8, 14].map((value) => <button key={value} type="button" className="nb-size" aria-label={`Line width ${value}`} aria-pressed={size === value} onClick={() => setSize(value)}><span style={{ width: value + 3, height: value + 3 }} /></button>)}
                  </div>
                  <div className="nb-row">
                    {INKS.map((color) => <button key={color} type="button" className="nb-dot" style={{ background: color }} aria-label={`Ink ${color}`} aria-pressed={ink === color} onClick={() => { setInk(color); if (tool === "move" || tool === "eraser") setTool("pen"); }} />)}
                    <input type="color" className="nb-colour" aria-label="Any ink colour" value={ink} onChange={(event) => { setInk(event.target.value); if (tool === "move" || tool === "eraser") setTool("pen"); }} />
                  </div>
                </>
              ) : null}

              {panel === "add" ? (
                <div className="nb-grid">
                  <Tile label="Sticky note" icon={<StickyNote />} onClick={() => add("note")} />
                  <Tile label="Torn paper" icon={<FileText />} onClick={() => add("paper")} />
                  <Tile label="Headline" icon={<Tag />} onClick={() => add("tag")} />
                  <Tile label="Picture" icon={<ImagePlus />} onClick={() => photoInput.current?.click()} />
                  <Tile label="Handwriting" icon={<em className="nb-words-hand">Aa</em>} onClick={() => add("text", { style: "hand" })} />
                  <Tile label="Brush" icon={<em className="nb-words-brush">Aa</em>} onClick={() => add("text", { style: "brush" })} />
                  <Tile label="Label" icon={<em className="nb-words-label">Aa</em>} onClick={() => add("text", { style: "label", color: LABELS[0] })} />
                  <Tile label="Cut letters" icon={<em className="nb-words-cutout">Aa</em>} onClick={() => add("text", { style: "cutout" })} />
                  <Tile label="Plain text" icon={<em className="nb-words-plain">Aa</em>} onClick={() => add("text", { style: "plain" })} />
                  <Tile label="Words" icon={<Type />} onClick={() => add("text", { style: "plain", text: "Heading", s: 1.8 })} />
                </div>
              ) : null}

              {panel === "stickers" ? (
                <>
                  <div className="nb-head"><b>My stickers</b><button type="button" className="nb-chip" onClick={() => mineInput.current?.click()}><Upload /> Upload</button></div>
                  {book.mine.length ? (
                    <div className="nb-tray">
                      {book.mine.map((m) => (
                        <span key={m.id} className="nb-own">
                          <button type="button" draggable aria-label="Add my sticker" onDragStart={(event) => event.dataTransfer.setData(DRAG, `m:${m.id}`)} onClick={() => addOwn(m)}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={m.src} alt="" draggable={false} />
                          </button>
                          <button type="button" className="nb-x" aria-label="Remove from My stickers" onClick={() => show({ ...book, mine: book.mine.filter((x) => x.id !== m.id) })}><X /></button>
                        </span>
                      ))}
                    </div>
                  ) : <p className="nb-hint">Upload your own PNG or SVG stickers.</p>}
                  <div className="nb-head"><b>Desk things</b><small>Click or drag onto the board</small></div>
                  <div className="nb-tray">
                    {Object.keys(THINGS).map((name) => <button key={name} type="button" draggable aria-label={`Add ${name}`} onDragStart={(event) => event.dataTransfer.setData(DRAG, `s:${name}`)} onClick={() => add("sticker", { sticker: name, s: name === "keyboard" ? 3 : 1.6 })}><StickerArt name={name} /></button>)}
                  </div>
                  <div className="nb-head"><b>Stickers</b></div>
                  <div className="nb-tray">
                    {Object.keys(STICKERS).map((name) => <button key={name} type="button" draggable aria-label={`Add ${name} sticker`} onDragStart={(event) => event.dataTransfer.setData(DRAG, `s:${name}`)} onClick={() => add("sticker", { sticker: name })}><StickerArt name={name} /></button>)}
                  </div>
                </>
              ) : null}

              {panel === "background" && open ? (
                <>
                  <div className="nb-row" role="group" aria-label="Background">
                    {([["surfaces", "Surfaces"], ["pictures", "My pictures"], ["colour", "Colour"]] as const).map(([id, name]) => <button key={id} type="button" className="nb-chip" aria-pressed={surfaceTab === id} onClick={() => setSurfaceTab(id)}>{name}</button>)}
                  </div>
                  {surfaceTab === "surfaces" ? (
                    <div className="nb-grid">
                      {BACKGROUNDS.map((b) => <button key={b.id} type="button" className="nb-tile" aria-pressed={!open.bgImage && open.bg === b.id} onClick={() => commit({ ...page(), bg: b.id, bgImage: undefined })}><i className={`nb-swatch nb-bg-${b.id}`} /><span>{b.name}</span></button>)}
                    </div>
                  ) : null}
                  {surfaceTab === "pictures" ? (
                    <>
                      <div className="nb-grid nb-grid-wide">
                        <Tile label="Upload a background" icon={<Upload />} onClick={() => bgInput.current?.click()} />
                        {book.backgrounds?.map((picture) => (
                          <span key={picture.id} className="nb-own">
                            <button type="button" className="nb-thumb" aria-label="Use this background" aria-pressed={open.bgImage === picture.src} style={{ backgroundImage: `url(${picture.src})` }} onClick={() => commit({ ...page(), bgImage: picture.src })} />
                            <button type="button" className="nb-x" aria-label="Remove from my backgrounds" onClick={() => show({ ...book, backgrounds: book.backgrounds?.filter((x) => x.id !== picture.id) })}><X /></button>
                          </span>
                        ))}
                      </div>
                      {open.bgImage ? (
                        <div className="nb-row">
                          {FITS.map((f) => <button key={f.id} type="button" className="nb-chip" aria-pressed={(open.bgFit ?? "cover") === f.id} onClick={() => commit({ ...page(), bgFit: f.id })}>{f.name}</button>)}
                        </div>
                      ) : null}
                    </>
                  ) : null}
                  {surfaceTab === "colour" ? (
                    <div className="nb-row">
                      {COLOURS.map((color) => <button key={color} type="button" className="nb-dot" style={{ background: color }} aria-label={`Background colour ${color}`} aria-pressed={!open.bgImage && open.bg === "colour" && open.bgColor === color} onClick={() => commit({ ...page(), bg: "colour", bgColor: color, bgImage: undefined })} />)}
                      <input type="color" className="nb-colour" aria-label="Any background colour" value={open.bgColor ?? COLOURS[0]} onChange={(event) => paint(event.target.value)} onBlur={() => { colouring.current = false; }} />
                    </div>
                  ) : null}
                  <div className="nb-head">
                    <b>Light</b>
                    <span className="nb-row">{LIGHTS.map((l) => <button key={l.id} type="button" className="nb-chip" aria-pressed={(open.light ?? "none") === l.id} onClick={() => commit({ ...page(), light: l.id })}>{l.name}</button>)}</span>
                  </div>
                  <div className="nb-head">
                    <b>Blend with top bar</b>
                    <span className="nb-row">{FADES.map((f) => <button key={f.id} type="button" className="nb-chip" aria-pressed={(open.fade ?? "soft") === f.id} onClick={() => commit({ ...page(), fade: f.id })}>{f.name}</button>)}</span>
                  </div>
                </>
              ) : null}

              {panel === "templates" ? (
                <>
                  <p className="nb-hint">Opens as a new board; the current one stays.</p>
                  <div className="nb-grid nb-grid-wide">
                    {TEMPLATES.map((t) => <button key={t.id} type="button" className="nb-tile" onClick={() => addPage(pageFrom(t.id, userName.current, screen().w, screen().h - 40))}><i className={`nb-swatch nb-bg-${t.bg}`} /><span>{t.name}</span></button>)}
                  </div>
                </>
              ) : null}

              {panel === "pages" && open ? (
                <>
                  <input className="nb-name" aria-label="Board name" value={open.name} onChange={(event) => showPage({ ...page(), name: event.target.value })} />
                  <ul className="nb-pages">
                    {book.pages.map((p) => (
                      <li key={p.id}>
                        <button type="button" className="nb-page" aria-pressed={p.id === open.id} onClick={() => openPage(p.id)}><i className={`nb-swatch ${p.bgImage ? "" : `nb-bg-${p.bg}`}`} style={p.bgImage ? { backgroundImage: `url(${p.bgImage})`, backgroundSize: "cover" } : p.bg === "colour" ? { backgroundColor: p.bgColor } : undefined} />{p.name || "Untitled"}</button>
                        {book.pages.length > 1 ? <button type="button" className="nb-chip" data-danger={doomed === p.id || undefined} aria-label={`Delete board ${p.name}`} onClick={() => deletePage(p.id)}>{doomed === p.id ? "Delete?" : <Trash2 />}</button> : null}
                      </li>
                    ))}
                  </ul>
                  <div className="nb-row">
                    <IconButton label="New empty board" onClick={() => addPage({ id: uid(), name: `Board ${book.pages.length + 1}`, bg: open.bg, items: [], strokes: [] })}><Plus /></IconButton>
                    <IconButton label="Copy this board" onClick={() => addPage({ ...page(), id: uid(), name: `${page().name} copy` })}><Copy /></IconButton>
                    <IconButton label="Clear this board (Undo brings it back)" disabled={!open.items.length && !open.strokes.length} onClick={() => { commit({ ...page(), items: [], strokes: [], links: [] }); setPicked(null); }}><RotateCcw /></IconButton>
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
        </div>,
        overlayHost
      ) : null}

      {tying ? <p className="nb-hint-tie" role="status">Click another thing to tie the string to it (Esc to cancel)</p> : null}
      {notice ? <p className="nb-notice" role="alert">{notice}</p> : null}
      <input ref={photoInput} type="file" accept="image/*" multiple hidden onChange={(event) => { void addPictures([...(event.target.files ?? [])]); setPanel(null); event.target.value = ""; }} />
      <input ref={mineInput} type="file" accept="image/*" multiple hidden onChange={(event) => { void addMine([...(event.target.files ?? [])]); event.target.value = ""; }} />
      <input ref={bgInput} type="file" accept="image/*" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void addBackgrounds([file]); event.target.value = ""; }} />
    </div>
  );
}
