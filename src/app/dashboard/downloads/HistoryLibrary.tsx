"use client";

// Saved metadata as a library: rows to pick from, and the picked one in full beside them.
import { useState } from "react";
import { Check, Copy, Download, Trash2, X } from "@/components/ui/kit-icons";

export type WorkRecord = { _id: string; filename: string; title: string; description: string; keywords: string[]; category: string; createdAt: string };

type Props = {
  items: WorkRecord[];
  hasMore: boolean;
  loadingMore: boolean;
  onMore: () => void;
  onDelete: (ids: string[]) => Promise<void>;
};

const asText = (item: WorkRecord) => `${item.title}\n\n${item.description}\n\n${item.keywords.join(", ")}`;

function downloadCsv(items: WorkRecord[]) {
  const esc = (value: string) => `"${(value || "").replace(/"/g, '""')}"`;
  const lines = ["Filename,Title,Keywords,Category,Description", ...items.map((i) => [i.filename, i.title, i.keywords.join(", "), i.category, i.description].map(esc).join(","))];
  const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `mcustock_history_${Date.now()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function CopyButton({ text, label, children }: { text: string; label: string; children?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={children ? "hl-btn" : "hl-icon"}
      aria-label={done ? "Copied" : label}
      title={label}
      disabled={!text}
      onClick={() => void navigator.clipboard.writeText(text).then(() => { setDone(true); window.setTimeout(() => setDone(false), 1200); })}
    >
      {done ? <Check size={15} /> : <Copy size={15} />}{children}
    </button>
  );
}

export default function HistoryLibrary({ items, hasMore, loadingMore, onMore, onDelete }: Props) {
  const [openId, setOpenId] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [sort, setSort] = useState<"newest" | "name">("newest");
  const [confirm, setConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);

  const shown = sort === "name" ? [...items].sort((a, b) => a.filename.localeCompare(b.filename)) : items;
  const open = items.find((item) => item._id === openId) ?? shown[0];
  // A search can hide picked rows, so only what is on screen is ever acted on.
  const selected = shown.filter((item) => picked.has(item._id));

  const toggle = (id: string) => {
    setConfirm("");
    setPicked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const remove = async (key: string, ids: string[]) => {
    if (confirm !== key) { setConfirm(key); return; }
    setConfirm("");
    setDeleting(true);
    await onDelete(ids);
    setPicked((current) => new Set([...current].filter((id) => !ids.includes(id))));
    setDeleting(false);
  };

  return (
    <>
      <div className="hl-bar">
        <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-[var(--text-secondary)]">
          <input
            type="checkbox"
            className="h-4 w-4 accent-primary"
            checked={selected.length === shown.length}
            onChange={(e) => { setConfirm(""); setPicked(e.target.checked ? new Set(shown.map((i) => i._id)) : new Set()); }}
          />
          {selected.length ? `${selected.length} selected` : "Select all"}
        </label>
        {selected.length > 0 && (
          <>
            <CopyButton text={selected.map(asText).join("\n\n---\n\n")} label="Copy selected">Copy</CopyButton>
            <button type="button" className="hl-btn" onClick={() => downloadCsv(selected)}><Download size={15} /> CSV</button>
            <button type="button" className="hl-btn" data-danger="true" disabled={deleting} onClick={() => void remove("bulk", selected.map((i) => i._id))}>
              <Trash2 size={15} /> {deleting ? "Deleting…" : confirm === "bulk" ? `Click again to delete ${selected.length}` : "Delete"}
            </button>
            <button type="button" className="hl-icon" aria-label="Clear selection" title="Clear selection" onClick={() => setPicked(new Set())}><X size={15} /></button>
          </>
        )}
        <select aria-label="Sort" className="hl-date ml-auto" value={sort} onChange={(e) => setSort(e.target.value as "newest" | "name")}>
          <option value="newest">Newest first</option>
          <option value="name">File name</option>
        </select>
      </div>

      <div className="hl-body">
        <div className="hl-list">
          <ul>
            {shown.map((item) => (
              <li key={item._id} className="hl-row" data-open={item._id === open?._id}>
                <input type="checkbox" className="h-4 w-4 shrink-0 accent-primary" aria-label={`Select ${item.filename}`} checked={picked.has(item._id)} onChange={() => toggle(item._id)} />
                <button type="button" aria-current={item._id === open?._id ? "true" : undefined} onClick={() => { setOpenId(item._id); setConfirm(""); }}>
                  <span className="block truncate text-[13px] font-semibold text-foreground">{item.title || item.filename}</span>
                  <span className="block truncate text-[11.5px] text-[var(--text-muted)]">{item.filename} · {new Date(item.createdAt).toLocaleDateString()} · {item.keywords.length} keywords</span>
                </button>
              </li>
            ))}
          </ul>
          {hasMore && <div className="p-3 text-center"><button type="button" className="hl-btn" onClick={onMore} disabled={loadingMore}>{loadingMore ? "Loading…" : "Load more"}</button></div>}
        </div>

        {open && (
          <article className="hl-detail" aria-label="Details">
            <div className="flex flex-wrap items-center gap-2">
              <CopyButton text={asText(open)} label="Copy all">Copy all</CopyButton>
              <button type="button" className="hl-btn" onClick={() => downloadCsv([open])}><Download size={15} /> CSV</button>
              <button type="button" className="hl-btn ml-auto" data-danger="true" disabled={deleting} onClick={() => void remove(open._id, [open._id])}>
                <Trash2 size={15} /> {confirm === open._id ? "Click again to delete" : "Delete"}
              </button>
            </div>
            <p className="text-[11.5px] text-[var(--text-muted)]">{open.filename} · {new Date(open.createdAt).toLocaleString()}{open.category ? ` · ${open.category}` : ""}</p>
            <section>
              <header><span>Title</span><em>{open.title.length}</em><CopyButton text={open.title} label="Copy title" /></header>
              <p className="text-[16px] font-semibold text-foreground">{open.title || "—"}</p>
            </section>
            <section>
              <header><span>Description</span><em>{open.description.length}</em><CopyButton text={open.description} label="Copy description" /></header>
              <p className="text-[13.5px] leading-relaxed text-foreground">{open.description || "—"}</p>
            </section>
            <section>
              <header><span>Keywords</span><em>{open.keywords.length}</em><CopyButton text={open.keywords.join(", ")} label="Copy keywords" /></header>
              <ul className="flex flex-wrap gap-1.5">{open.keywords.map((keyword, i) => <li key={`${keyword}-${i}`} className="hl-chip">{keyword}</li>)}</ul>
            </section>
          </article>
        )}
      </div>
    </>
  );
}
