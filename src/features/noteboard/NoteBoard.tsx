"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { IconButton } from "@/components/ui/SettingsKit";
import { Copy, Eraser, FileText, Highlighter, ImagePlus, MousePointer2, Pencil, Redo2, RotateCcw, Sticker, StickyNote, Tag, Trash2, Undo2 } from "@/components/ui/kit-icons";
import { getAuthUser } from "@/lib/auth";
import { STICKERS, StickerArt } from "./stickers";
import { loadBoard, saveBoard, shrinkPicture, type Board, type Item, type ItemKind, type Stroke } from "./storage";
import "@fontsource/caveat/500.css";
import "@fontsource/caveat/700.css";
import "@fontsource/galada/400.css";
import "@fontsource/oswald/600.css";
import "./noteboard.css";

type Tool = "move" | "pen" | "marker" | "eraser";

const PAPERS = ["#ffe680", "#ffc4d6", "#bfe3ff", "#c9f2c0", "#fffdf6"];
const INKS = ["#1f2430", "#d6362b", "#2563eb", "#1d9a55", "#f59e0b", "#ffffff"];
const TAGS = ["#c73a32", "#1f6fb2", "#1f7a4d", "#23262f"];
const SIZE: Record<ItemKind, { w: number; h: number }> = { note: { w: 200, h: 200 }, paper: { w: 300, h: 200 }, tag: { w: 320, h: 76 }, photo: { w: 220, h: 260 }, sticker: { w: 110, h: 110 } };

const uid = () => Math.random().toString(36).slice(2, 10);
const tilt = () => Math.round((Math.random() - 0.5) * 8);
const sizeOf = (item: Item) => (item.kind === "photo" ? { w: 220, h: Math.round(196 / (item.ratio || 1)) + 64 } : SIZE[item.kind]);
const make = (kind: ItemKind, x: number, y: number, extra: Partial<Item> = {}): Item => ({ id: uid(), kind, x, y, r: tilt(), s: 1, color: kind === "note" ? PAPERS[0] : kind === "tag" ? TAGS[0] : "#fffdf6", text: "", ...extra });

/** What a board shows the first time, laid out around the middle of the screen. */
const starter = (w: number, h: number): Board => {
  const cx = w / 2;
  const cy = h / 2 - 20;
  return {
    strokes: [],
    items: [
      make("tag", cx - 40, Math.max(70, cy - 210), { text: "MY CREATIVE BOARD", r: -3 }),
      make("note", cx - 310, cy, { text: "Double-click to write ✏️", r: -5 }),
      make("paper", cx, cy + 20, { text: "Ideas, plans, to-dos…\nআমার আইডিয়া এখানে", r: 2 }),
      make("note", cx + 300, cy - 30, { text: "Drop or paste a picture to make a polaroid", color: PAPERS[2], r: 4 }),
      make("sticker", cx + 120, cy - 90, { sticker: "pin", s: 0.8, r: 8 }),
      make("sticker", cx + 300, cy + 150, { sticker: "burst", s: 0.8, r: 160 }),
    ],
  };
};

const pathOf = (p: number[]) => {
  if (p.length < 4) return `M${p[0]} ${p[1]}l.1 .1`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length - 2; i += 2) d += `Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
  return `${d}L${p[p.length - 2]} ${p[p.length - 1]}`;
};

export default function NoteBoard() {
  const [board, setBoard] = useState<Board | null>(null);
  const [tool, setTool] = useState<Tool>("move");
  const [ink, setInk] = useState(INKS[0]);
  const [size, setSize] = useState(4);
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [tray, setTray] = useState(false);
  const [notice, setNotice] = useState("");
  const [depth, setDepth] = useState({ back: 0, forward: 0 });
  const surface = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const current = useRef<Board | null>(null);
  const past = useRef<Board[]>([]);
  const future = useRef<Board[]>([]);
  const owner = useRef("local");

  const show = useCallback((next: Board) => { current.current = next; setBoard(next); }, []);
  /** Keeps `before` for Undo and shows `next`. */
  const commit = useCallback((next: Board, before = current.current) => {
    if (before) past.current = [...past.current.slice(-59), before];
    future.current = [];
    setDepth({ back: past.current.length, forward: 0 });
    show(next);
  }, [show]);
  const step = useCallback((direction: "back" | "forward") => {
    const from = direction === "back" ? past : future;
    const to = direction === "back" ? future : past;
    const next = from.current.pop();
    if (!next || !current.current) return;
    to.current.push(current.current);
    setDepth({ back: past.current.length, forward: future.current.length });
    setPicked(null);
    setEditing(null);
    show(next);
  }, [show]);

  useEffect(() => {
    let cancelled = false;
    const user = getAuthUser();
    owner.current = user?.id || user?.email || "local";
    void loadBoard(owner.current).catch(() => null).then((saved) => {
      const box = scroller.current;
      if (!cancelled) show(saved ?? starter(box?.clientWidth || 1200, box?.clientHeight || 640));
    });
    return () => { cancelled = true; };
  }, [show]);

  useEffect(() => {
    if (!board) return;
    const save = () => void saveBoard(owner.current, board).then(() => setNotice("")).catch(() => setNotice("Could not save the board: this computer's storage is full or blocked."));
    const timer = window.setTimeout(save, 350);
    // A closed tab or a change of page must not lose the last few strokes.
    window.addEventListener("pagehide", save);
    return () => { window.clearTimeout(timer); window.removeEventListener("pagehide", save); };
  }, [board]);
  useEffect(() => () => { if (current.current) void saveBoard(owner.current, current.current).catch(() => undefined); }, []);

  const point = (event: { clientX: number; clientY: number }) => {
    const at = surface.current!.getBoundingClientRect();
    return { x: event.clientX - at.left, y: event.clientY - at.top };
  };
  const middle = () => {
    const box = scroller.current!;
    const spread = () => (Math.random() - 0.5) * 120;
    return { x: box.scrollLeft + box.clientWidth / 2 + spread(), y: box.scrollTop + box.clientHeight / 2 - 30 + spread() };
  };

  const add = (kind: ItemKind, extra: Partial<Item> = {}, at = middle()) => {
    if (!current.current) return;
    const item = make(kind, at.x, at.y, extra);
    commit({ ...current.current, items: [...current.current.items, item] });
    setTool("move");
    setTray(false);
    setPicked(item.id);
    setEditing(kind === "note" || kind === "paper" || kind === "tag" ? item.id : null);
  };

  const addPictures = async (files: Iterable<File>, at?: { x: number; y: number }) => {
    let shift = 0;
    for (const file of files) {
      if (!file.type.startsWith("image/")) continue;
      try {
        const picture = await shrinkPicture(file);
        const base = at ?? middle();
        add("photo", picture, { x: base.x + shift, y: base.y + shift });
        shift += 36;
      } catch {
        setNotice(`Could not read ${file.name}.`);
      }
    }
  };

  const change = (id: string, patch: Partial<Item>) => {
    if (current.current) show({ ...current.current, items: current.current.items.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
  };
  const remove = useCallback((id: string) => {
    if (!current.current) return;
    commit({ ...current.current, items: current.current.items.filter((item) => item.id !== id) });
    setPicked(null);
    setEditing(null);
  }, [commit]);
  const duplicate = (item: Item) => {
    if (!current.current) return;
    const copy = { ...item, id: uid(), x: item.x + 28, y: item.y + 28 };
    commit({ ...current.current, items: [...current.current.items, copy] });
    setPicked(copy.id);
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

  const dragItem = (event: ReactPointerEvent, item: Item) => {
    if (tool !== "move" || event.button !== 0) return;
    event.stopPropagation();
    setTray(false);
    if (editing === item.id) return;
    event.preventDefault();
    setEditing(null);
    setPicked(item.id);
    const before = current.current!;
    const from = point(event);
    let moved = false;
    follow((e) => {
      const to = point(e);
      if (!moved && Math.hypot(to.x - from.x, to.y - from.y) < 3) return;
      if (!moved) {
        moved = true;
        // What is picked up goes on top.
        show({ ...before, items: [...before.items.filter((i) => i.id !== item.id), item] });
      }
      change(item.id, { x: Math.max(0, item.x + to.x - from.x), y: Math.max(0, item.y + to.y - from.y) });
    }, () => { if (moved) commit(current.current!, before); });
  };

  const turnItem = (event: ReactPointerEvent, item: Item) => {
    event.stopPropagation();
    event.preventDefault();
    const before = current.current!;
    const from = point(event);
    const startAngle = Math.atan2(from.y - item.y, from.x - item.x);
    const startFar = Math.max(1, Math.hypot(from.x - item.x, from.y - item.y));
    follow((e) => {
      const to = point(e);
      const angle = item.r + ((Math.atan2(to.y - item.y, to.x - item.x) - startAngle) * 180) / Math.PI;
      change(item.id, { r: Math.round(angle), s: Math.min(4, Math.max(0.35, (item.s * Math.hypot(to.x - item.x, to.y - item.y)) / startFar)) });
    }, () => commit(current.current!, before));
  };

  const onSurface = (event: ReactPointerEvent) => {
    if (event.button !== 0) return;
    setTray(false);
    setEditing(null);
    setPicked(null);
    if (tool === "move" || !current.current) return;
    event.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
    const before = current.current;
    const from = point(event);
    if (tool === "eraser") {
      let erased = false;
      const rub = (p: { x: number; y: number }) => {
        const now = current.current!;
        const kept = now.strokes.filter((s) => {
          for (let i = 0; i < s.points.length; i += 2) if (Math.hypot(s.points[i] - p.x, s.points[i + 1] - p.y) < 12 + s.size / 2) return false;
          return true;
        });
        if (kept.length !== now.strokes.length) { erased = true; show({ ...now, strokes: kept }); }
      };
      rub(from);
      follow((e) => rub(point(e)), () => { if (erased) commit(current.current!, before); });
      return;
    }
    const stroke: Stroke = { id: uid(), marker: tool === "marker", color: ink, size: tool === "marker" ? size * 4 : size, points: [from.x, from.y] };
    show({ ...before, strokes: [...before.strokes, stroke] });
    follow((e) => {
      const to = point(e);
      stroke.points = [...stroke.points, Math.round(to.x), Math.round(to.y)];
      show({ ...before, strokes: [...before.strokes, { ...stroke }] });
    }, () => commit(current.current!, before));
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [role=dialog]")) { if (event.key === "Escape") { target.blur(); setEditing(null); } return; }
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && key === "z") { event.preventDefault(); step(event.shiftKey ? "forward" : "back"); }
      else if ((event.ctrlKey || event.metaKey) && key === "y") { event.preventDefault(); step("forward"); }
      else if (event.ctrlKey || event.metaKey || event.altKey) return;
      else if ((event.key === "Delete" || event.key === "Backspace") && picked) { event.preventDefault(); remove(picked); }
      else if (key === "v") setTool("move");
      else if (key === "p") setTool("pen");
      else if (key === "h") setTool("marker");
      else if (key === "e") setTool("eraser");
      else if (event.key === "Escape") { setPicked(null); setTray(false); setTool("move"); }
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

  const selected = board?.items.find((item) => item.id === picked) ?? null;
  const palette = selected ? (selected.kind === "note" || selected.kind === "paper" ? PAPERS : selected.kind === "tag" ? TAGS : null) : null;
  const drawing = tool === "pen" || tool === "marker";
  // The board grows to hold whatever has been put far down or far right.
  const extent = (board?.items ?? []).reduce((m, i) => ({ w: Math.max(m.w, i.x + 180), h: Math.max(m.h, i.y + 200) }), { w: 0, h: 0 });

  return (
    <div className="nb mono-icons" data-tool={tool}>
      <div ref={scroller} className="nb-scroll">
        <div
          ref={surface}
          className="nb-surface"
          style={{ minWidth: extent.w, minHeight: extent.h }}
          onPointerDown={onSurface}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => { event.preventDefault(); void addPictures([...event.dataTransfer.files], point(event)); }}
        >
          {board?.items.map((item) => {
            const { w, h } = sizeOf(item);
            const writing = editing === item.id;
            const text = (placeholder: string) => (
              <textarea
                className="nb-text"
                value={item.text}
                placeholder={placeholder}
                readOnly={!writing}
                tabIndex={writing ? 0 : -1}
                ref={(node) => { if (node && writing && document.activeElement !== node) { node.focus(); node.setSelectionRange(node.value.length, node.value.length); } }}
                onFocus={(event) => { event.currentTarget.dataset.was = JSON.stringify(current.current); }}
                onChange={(event) => change(item.id, { text: event.target.value })}
                onBlur={(event) => {
                  const was = event.currentTarget.dataset.was;
                  const before = was ? (JSON.parse(was) as Board) : null;
                  if (before && before.items.find((i) => i.id === item.id)?.text !== event.currentTarget.value) commit(current.current!, before);
                  setEditing((id) => (id === item.id ? null : id));
                }}
              />
            );
            return (
              <div
                key={item.id}
                className={`nb-item nb-${item.kind}${picked === item.id ? " is-picked" : ""}${writing ? " is-writing" : ""}`}
                style={{ left: item.x - w / 2, top: item.y - h / 2, width: w, height: h, transform: `rotate(${item.r}deg) scale(${item.s})`, "--paper": item.color } as CSSProperties}
                onPointerDown={(event) => dragItem(event, item)}
                onDoubleClick={() => { if (tool === "move" && item.kind !== "sticker") { setPicked(item.id); setEditing(item.id); } }}
              >
                {item.kind === "sticker" ? <StickerArt name={item.sticker!} /> : null}
                {item.kind === "note" ? <><span className="nb-sheet" /><span className="nb-tape" />{text("Write…")}</> : null}
                {item.kind === "paper" ? <><span className="nb-sheet nb-torn" />{text("Write…")}</> : null}
                {item.kind === "tag" ? <><span className="nb-sheet nb-strip" />{text("HEADLINE")}</> : null}
                {item.kind === "photo" ? (
                  <>
                    <span className="nb-sheet" />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.src} alt={item.text || "Pinned picture"} draggable={false} />
                    {text("Caption")}
                  </>
                ) : null}
                {picked === item.id && tool === "move" ? <span className="nb-handle" style={{ transform: `scale(${1 / item.s})` }} title="Turn and resize" onPointerDown={(event) => turnItem(event, item)} /> : null}
              </div>
            );
          })}
          <svg className="nb-ink" aria-hidden="true">
            {board?.strokes.map((stroke) => <path key={stroke.id} d={pathOf(stroke.points)} stroke={stroke.color} strokeWidth={stroke.size} opacity={stroke.marker ? 0.42 : 1} />)}
          </svg>
        </div>
      </div>

      {selected && tool === "move" ? (
        <div className="nb-bar nb-picked" role="toolbar" aria-label="Selected item">
          {palette?.map((color) => <button key={color} type="button" className="nb-dot" style={{ background: color }} aria-label={`Colour ${color}`} aria-pressed={selected.color === color} onClick={() => commit({ ...current.current!, items: current.current!.items.map((i) => (i.id === selected.id ? { ...i, color } : i)) })} />)}
          <IconButton label="Duplicate" onClick={() => duplicate(selected)}><Copy /></IconButton>
          <IconButton label="Delete (Del)" onClick={() => remove(selected.id)}><Trash2 /></IconButton>
        </div>
      ) : null}

      {drawing ? (
        <div className="nb-bar nb-picked" role="toolbar" aria-label="Ink">
          {INKS.map((color) => <button key={color} type="button" className="nb-dot" style={{ background: color }} aria-label={`Ink ${color}`} aria-pressed={ink === color} onClick={() => setInk(color)} />)}
          {[2, 4, 8].map((value) => <button key={value} type="button" className="nb-size" aria-label={`Line width ${value}`} aria-pressed={size === value} onClick={() => setSize(value)}><span style={{ width: value + 3, height: value + 3 }} /></button>)}
        </div>
      ) : null}

      {tray ? (
        <div className="nb-tray" role="menu" aria-label="Stickers">
          {Object.keys(STICKERS).map((name) => <button key={name} type="button" role="menuitem" aria-label={`Add ${name} sticker`} onClick={() => add("sticker", { sticker: name })}><StickerArt name={name} /></button>)}
        </div>
      ) : null}

      <div className="nb-bar nb-tools" role="toolbar" aria-label="Board tools">
        <IconButton label="Move (V)" active={tool === "move"} onClick={() => setTool("move")}><MousePointer2 /></IconButton>
        <IconButton label="Pen (P)" active={tool === "pen"} onClick={() => { setTool("pen"); setPicked(null); }}><Pencil /></IconButton>
        <IconButton label="Highlighter (H)" active={tool === "marker"} onClick={() => { setTool("marker"); setPicked(null); if (ink === INKS[0]) setInk(INKS[4]); }}><Highlighter /></IconButton>
        <IconButton label="Eraser (E)" active={tool === "eraser"} onClick={() => { setTool("eraser"); setPicked(null); }}><Eraser /></IconButton>
        <span className="nb-split" />
        <IconButton label="Sticky note" onClick={() => add("note")}><StickyNote /></IconButton>
        <IconButton label="Torn paper" onClick={() => add("paper")}><FileText /></IconButton>
        <IconButton label="Headline strip" onClick={() => add("tag")}><Tag /></IconButton>
        <IconButton label="Picture" onClick={() => fileInput.current?.click()}><ImagePlus /></IconButton>
        <IconButton label="Stickers" active={tray} onClick={() => setTray((open) => !open)}><Sticker /></IconButton>
        <span className="nb-split" />
        <IconButton label="Undo (Ctrl+Z)" disabled={!depth.back} onClick={() => step("back")}><Undo2 /></IconButton>
        <IconButton label="Redo (Ctrl+Y)" disabled={!depth.forward} onClick={() => step("forward")}><Redo2 /></IconButton>
        <IconButton label="Clear the board (Undo brings it back)" disabled={!board || (!board.items.length && !board.strokes.length)} onClick={() => { commit({ items: [], strokes: [] }); setPicked(null); }}><RotateCcw /></IconButton>
      </div>

      {notice ? <p className="nb-notice" role="alert">{notice}</p> : null}
      <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(event) => { void addPictures([...(event.target.files ?? [])]); event.target.value = ""; }} />
    </div>
  );
}
