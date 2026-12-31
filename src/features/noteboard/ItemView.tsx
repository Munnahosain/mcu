"use client";

import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { StickerArt } from "./stickers";
import { THINGS } from "./things";
import type { Item } from "./storage";

const PHOTO_W = 260;

const SIZES: Partial<Record<Item["kind"], { w: number; h: number }>> = { note: { w: 200, h: 200 }, paper: { w: 300, h: 200 }, tag: { w: 320, h: 76 }, sticker: { w: 110, h: 110 } };
const CHIPS = [["#17181c", "#fff"], ["#f4f1e8", "#17181c"], ["#f0b323", "#17181c"], ["#17181c", "#f4f1e8"], ["#d8d3c6", "#17181c"], ["#c73a32", "#fff"]];
const DARK = ["#1f2430", "#17181c", "#3b2f8f", "#6b4226", "#c73a32", "#d6362b", "#2563eb", "#1f6fb2", "#1f7a4d", "#1d9a55", "#23262f"];

const sizeOf = (item: Item) => {
  if (item.kind !== "photo") return SIZES[item.kind];
  const pad = item.frame === "polaroid" ? { x: 24, y: 64 } : { x: 0, y: 0 };
  return { w: PHOTO_W, h: Math.round((PHOTO_W - pad.x) / (item.ratio || 1)) + pad.y };
};
/** Where a thread meets a thing: at its pin, or its middle when it has no fixed shape. */
export const anchorOf = (item: Item) => {
  const h = sizeOf(item)?.h;
  if (!h || item.kind === "sticker") return { x: item.x, y: item.y };
  const up = (h / 2 + 4) * item.s;
  const turn = (item.r * Math.PI) / 180;
  return { x: item.x + Math.sin(turn) * up, y: item.y - Math.cos(turn) * up };
};

/** Black or white, whichever reads better on a label of this colour. */
const onColour = (colour: string) => (DARK.includes(colour) ? "#fff" : colour === "#fdfcf6" ? "#6b4226" : "#3d2a14");

type Props = {
  item: Item; picked: boolean; writing: boolean; handle: boolean;
  /** Set while the thing is being carried: how far it swings. */
  swing?: number;
  onDown: (event: ReactPointerEvent) => void; onWrite: () => void; onTurn: (event: ReactPointerEvent) => void;
  onText: (value: string) => void; onTextStart: () => void; onTextEnd: (value: string) => void;
};

export function ItemView({ item, picked, writing, handle, swing, onDown, onWrite, onTurn, onText, onTextStart, onTextEnd }: Props) {
  const frame = item.kind === "photo" ? item.frame ?? "none" : null;
  const size = sizeOf(item);
  const lifted = swing !== undefined;
  const font = item.font ? ({ fontFamily: item.font } as CSSProperties) : undefined;
  const text = (placeholder: string) => (
    <textarea
      className="nb-text"
      style={font}
      value={item.text}
      placeholder={placeholder}
      readOnly={!writing}
      tabIndex={writing ? 0 : -1}
      ref={(node) => { if (node && writing && document.activeElement !== node) { node.focus(); node.setSelectionRange(node.value.length, node.value.length); } }}
      onFocus={onTextStart}
      onChange={(event) => onText(event.target.value)}
      onBlur={(event) => onTextEnd(event.currentTarget.value)}
    />
  );

  return (
    <div
      className={`nb-item nb-${item.kind}${frame ? ` nb-frame-${frame}` : ""}${picked ? " is-picked" : ""}${writing ? " is-writing" : ""}${item.locked ? " is-locked" : ""}${lifted ? " is-lifted" : ""}${item.kind === "sticker" && THINGS[item.sticker!] ? " nb-thing" : ""}`}
      style={{ left: item.x, top: item.y, width: size?.w, height: size?.h, transform: `translate(-50%, -50%) rotate(${item.r + (swing ?? 0)}deg) scale(${item.s * (lifted ? 1.05 : 1)})`, "--paper": item.color } as CSSProperties}
      onPointerDown={onDown}
      onDoubleClick={onWrite}
    >
      {item.kind === "sticker" ? <span className="nb-art" style={item.flip ? { transform: "scaleX(-1)" } : undefined}><StickerArt name={item.sticker!} /></span> : null}
      {item.kind === "note" ? <><span className="nb-sheet" />{item.attach ? null : <span className="nb-tape" />}{text("Write…")}</> : null}
      {item.kind === "paper" ? <><span className="nb-sheet nb-torn" />{text("Write…")}</> : null}
      {item.kind === "tag" ? <><span className="nb-sheet nb-strip" />{text("HEADLINE")}</> : null}
      {item.kind === "photo" ? (
        <>
          {frame === "polaroid" ? <span className="nb-sheet" /> : null}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.src} alt={item.text || "Picture on the board"} draggable={false} style={item.flip ? { transform: "scaleX(-1)" } : undefined} />
          {frame === "polaroid" ? text("Caption") : null}
          {frame === "taped" ? <><span className="nb-tape nb-tape-l" /><span className="nb-tape nb-tape-r" /></> : null}
        </>
      ) : null}
      {item.kind === "text" ? (
        <span className={`nb-words nb-words-${item.style ?? "hand"}`} style={{ ...font, color: item.style === "label" ? onColour(item.color) : item.color }}>
          {/* The words size the box; while writing, the text area lies over them. */}
          <span className="nb-mirror" aria-hidden="true">
            {item.style === "cutout"
              ? [...(item.text || "Type")].map((letter, i) => letter === "\n" ? <br key={i} /> : letter === " " ? <span key={i}> </span> : <b key={i} style={{ background: CHIPS[(i * 5 + letter.charCodeAt(0)) % CHIPS.length][0], color: CHIPS[(i * 5 + letter.charCodeAt(0)) % CHIPS.length][1], rotate: `${((i * 37) % 11) - 5}deg` }}>{letter}</b>)
              : `${item.text || "Type here"}${item.text.endsWith("\n") ? " " : ""}`}
          </span>
          {writing ? text("Type here") : null}
        </span>
      ) : null}
      {item.attach ? <span className={item.attach === "pin" ? "nb-attach nb-attach-pin" : "nb-tape"}>{item.attach === "pin" ? <StickerArt name="pinRed" /> : null}</span> : null}
      {handle ? <span className="nb-handle" style={{ scale: `${1 / item.s}` }} title="Turn and resize" onPointerDown={onTurn} /> : null}
    </div>
  );
}
