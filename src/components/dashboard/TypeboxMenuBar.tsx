"use client";

import React, { useEffect, useRef, useState } from "react";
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

/** Illustrator style menu bar: File, Edit, Object, Effect, View, Window. */
export default function TypeboxMenuBar({ menus }: { menus: Menu[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (open === null) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("pointerdown", away); window.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div ref={ref} className="flex items-center gap-0.5 px-2 py-0.5" role="menubar" aria-label="Menu bar">
      {menus.map((menu, i) => (
        <div key={menu.label} className="relative">
          <button
            type="button" role="menuitem" aria-haspopup="menu" aria-expanded={open === i}
            onClick={() => setOpen(open === i ? null : i)} onMouseEnter={() => open !== null && setOpen(i)}
            className={`rounded-[5px] px-2.5 py-1 text-[12px] ${open === i ? "bg-[var(--s-surface-high)] text-[var(--s-on-surface)]" : "text-[var(--s-on-surface-variant)] hover:bg-[var(--s-surface-high)]"}`}
          >
            {menu.label}
          </button>
          {open === i ? (
            <div role="menu" className="tb-pop absolute left-0 top-full z-[110] mt-1 max-h-[75vh] w-56 overflow-y-auto p-1">
              <Items items={menu.items} close={() => setOpen(null)} />
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
