"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronRight } from "lucide-react";

export type MenuItem =
  | "sep"
  | { label: string; shortcut?: string; onClick?: () => void; disabled?: boolean; checked?: boolean; submenu?: MenuItem[] };
export interface Menu { label: string; items: MenuItem[] }

function Items({ items, close }: { items: MenuItem[]; close: () => void }) {
  const [sub, setSub] = useState<number | null>(null);
  return (
    <>
      {items.map((item, i) => item === "sep" ? (
        <div key={i} className="my-1 h-px bg-[var(--s-outline-variant)]" />
      ) : (
        <div key={i} className="relative" onMouseEnter={() => setSub(item.submenu ? i : null)}>
          <button
            type="button" role="menuitem" disabled={item.disabled} className="tb-menu-item"
            onClick={() => { if (item.submenu) { setSub(i); return; } close(); item.onClick?.(); }}
          >
            <span className="flex items-center gap-2">
              <span className="inline-flex w-3.5 justify-center">{item.checked ? <Check width={12} height={12} /> : null}</span>
              {item.label}
            </span>
            {item.submenu ? <ChevronRight width={12} height={12} /> : item.shortcut ? <span className="text-[11px] text-[var(--s-on-surface-variant)]">{item.shortcut}</span> : null}
          </button>
          {item.submenu && sub === i ? (
            <div className="tb-pop absolute left-full top-0 z-[120] ml-0.5 max-h-[70vh] w-48 overflow-y-auto p-1" role="menu">
              <Items items={item.submenu} close={close} />
            </div>
          ) : null}
        </div>
      ))}
    </>
  );
}

/** Illustrator style menu bar: File, Edit, Object, Effect, View, Window. The dropdown is drawn on the page body so nothing can cover it. */
export default function TypeboxMenuBar({ menus }: { menus: Menu[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);
  const dropRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  const openAt = (i: number | null, el?: HTMLElement) => {
    if (el) { const r = el.getBoundingClientRect(); setPos({ left: r.left, top: r.bottom + 4 }); }
    setOpen(i);
  };
  useEffect(() => {
    if (open === null) return;
    const away = (e: PointerEvent) => { const t = e.target as Node; if (!ref.current?.contains(t) && !dropRef.current?.contains(t)) setOpen(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("pointerdown", away); window.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div ref={ref} className="flex items-center gap-0.5 px-2 py-0.5" role="menubar" aria-label="Menu bar">
      {menus.map((menu, i) => (
        <button
          key={menu.label} type="button" role="menuitem" aria-haspopup="menu" aria-expanded={open === i}
          onClick={(e) => openAt(open === i ? null : i, e.currentTarget)} onMouseEnter={(e) => { if (open !== null) openAt(i, e.currentTarget); }}
          className={`rounded-[5px] px-2.5 py-1 text-[12px] ${open === i ? "bg-[var(--s-surface-high)] text-[var(--s-on-surface)]" : "text-[var(--s-on-surface-variant)] hover:bg-[var(--s-surface-high)]"}`}
        >
          {menu.label}
        </button>
      ))}
      {open !== null && menus[open] && typeof document !== "undefined" ? createPortal(
        <div ref={dropRef} role="menu" className="tb-pop fixed z-[400] max-h-[75vh] w-56 overflow-y-auto p-1" style={{ left: pos.left, top: pos.top }}>
          <Items items={menus[open].items} close={() => setOpen(null)} />
        </div>, document.body) : null}
    </div>
  );
}
