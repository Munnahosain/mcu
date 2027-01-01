"use client";

// The queue on the left, one asset being worked on in the middle: its picture, then its metadata.
import { useState } from "react";
import Image from "next/image";
import { Check, ChevronLeft, ChevronRight, Code, Copy, Download, FileText, ImagePlus, Loader2, Plus, RefreshCw, Search, X, ZoomIn, ZoomOut } from "@/components/ui/kit-icons";
import { isVectorFile } from "@/lib/client-image";
import type { GeneratorImageFile as Asset } from "@/app/dashboard/GeneratorStateContext";
import "./metadata-workspace.css";

type Metadata = NonNullable<Asset["metadata"]>;
type Filter = "all" | "pending" | "done" | "error";

/** The most keywords Adobe Stock accepts. */
const KEYWORD_LIMIT = 49;
const STATUS: Record<Asset["status"], string> = { pending: "Pending", generating: "Working", done: "Ready", error: "Failed" };
const nameOf = (asset: Asset) => asset.metadataEmbedFileName || asset.file.name;

type Props = {
  images: Asset[];
  mode: "Metadata" | "Prompt";
  titleTarget: number;
  busy: boolean;
  savingId: string | null;
  autoCsv: boolean;
  onAutoCsv: (value: boolean) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onGenerate: (asset: Asset) => void;
  onChange: (id: string, update: Partial<Metadata>) => void;
  onEmbed: (asset: Asset) => void;
  onDownloadJson: (asset: Asset) => void;
};

function Preview({ asset, size }: { asset: Asset; size: "thumb" | "full" }) {
  if (asset.isVideo && !asset.fileOnDisk && asset.preview) {
    return <video src={asset.preview} controls={size === "full"} muted playsInline preload="metadata" className="h-full w-full object-contain" />;
  }
  if (asset.preview) {
    return <Image src={asset.preview} alt={`Preview of ${asset.file.name}`} fill unoptimized sizes={size === "full" ? "600px" : "56px"} className="object-contain" />;
  }
  return (
    <span className="flex h-full flex-col items-center justify-center gap-2 p-2 text-center text-[var(--text-muted)]">
      <FileText size={size === "full" ? 32 : 18} />
      {size === "full" && isVectorFile(asset.file) ? (
        <span className="text-[12px]">{asset.previewStatus === "unavailable" ? "Preview unavailable. Save as PDF-compatible AI or SVG." : asset.previewStatus ? "Preparing vector preview…" : "Preview on generate"}</span>
      ) : null}
    </span>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="mw-icon"
      aria-label={done ? "Copied" : label}
      title={label}
      disabled={!text}
      onClick={() => void navigator.clipboard.writeText(text).then(() => { setDone(true); window.setTimeout(() => setDone(false), 1200); })}
    >
      {done ? <Check size={15} /> : <Copy size={15} />}
    </button>
  );
}

export default function MetadataWorkspace({ images, mode, titleTarget, busy, savingId, autoCsv, onAutoCsv, onAdd, onRemove, onGenerate, onChange, onEmbed, onDownloadJson }: Props) {
  const [selectedId, setSelectedId] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [zoomedId, setZoomedId] = useState("");
  const [size, setSize] = useState({ id: "", width: 0, height: 0 });
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());

  const shown = images.filter((a) => (filter === "all" || a.status === filter || (filter === "pending" && a.status === "generating")) && nameOf(a).toLowerCase().includes(query.trim().toLowerCase()));
  const asset = shown.find((a) => a.id === selectedId) ?? shown[0];
  const index = asset ? shown.indexOf(asset) : -1;
  const pick = (next?: Asset) => { if (next) { setSelectedId(next.id); setDraft(""); } };
  const count = (status: Filter) => images.filter((a) => status === "all" || a.status === status || (status === "pending" && a.status === "generating")).length;

  const meta = mode === "Metadata" && asset?.status === "done" ? asset.metadata : undefined;
  const prompt = mode === "Prompt" && asset?.status === "done" ? asset.prompt : undefined;

  // Pixel size and 1:1 view only make sense when the preview is the original picture itself.
  const original = asset && !asset.isVideo && !asset.fileOnDisk && !isVectorFile(asset.file) && asset.preview ? asset : undefined;
  const zoomed = original && zoomedId === original.id;
  const dims = original && size.id === original.id ? size : undefined;
  const selected = shown.filter((a) => picked.has(a.id));
  const toggle = (id: string) => setPicked((current) => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  /** Takes one word or a comma-separated paste, and skips what is already there. */
  const addKeywords = () => {
    if (!asset || !meta) return;
    const fresh = [...new Set(draft.split(",").map((k) => k.trim().toLowerCase()).filter(Boolean))].filter((k) => !meta.keywords.includes(k));
    if (fresh.length) onChange(asset.id, { keywords: [...meta.keywords, ...fresh] });
    setDraft("");
  };

  return (
    <div className="mw mono-icons">
      <div className="mw-bar">
        <div role="group" aria-label="Filter assets" className="flex gap-1">
          {(["all", "pending", "done", "error"] as const).map((id) => (
            <button key={id} type="button" className="mw-tab" aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {id === "all" ? "All" : id === "done" ? "Ready" : id === "error" ? "Failed" : "Pending"} <small>{count(id)}</small>
            </button>
          ))}
        </div>
        <label className="mw-search">
          <Search size={14} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search files" aria-label="Search files" />
        </label>
        <label className="ml-auto flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-[var(--text-secondary)]">
          Auto CSV download
          <input type="checkbox" checked={autoCsv} onChange={(e) => onAutoCsv(e.target.checked)} className="h-4 w-4 accent-primary" />
        </label>
        <button type="button" className="mw-btn" onClick={onAdd}><ImagePlus size={15} /> Add files</button>
      </div>

      <div className="mw-body">
        <ul className="mw-queue" aria-label="Assets">
          {selected.length > 0 && (
            <li className="mw-selection">
              <span className="mr-auto">{selected.length} selected</span>
              <button type="button" className="mw-btn" onClick={() => { selected.forEach((a) => onRemove(a.id)); setPicked(new Set()); }}><X size={13} /> Remove</button>
            </li>
          )}
          {shown.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                className="mw-row"
                aria-current={a.id === asset?.id ? "true" : undefined}
                data-picked={picked.has(a.id) || undefined}
                onClick={(e) => { if (e.ctrlKey || e.metaKey) toggle(a.id); else { setPicked(new Set()); pick(a); } }}
                onKeyDown={(e) => {
                  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
                  e.preventDefault();
                  const item = e.currentTarget.parentElement;
                  const next = (e.key === "ArrowDown" ? item?.nextElementSibling : item?.previousElementSibling)?.querySelector("button");
                  next?.focus();
                  next?.click();
                }}
              >
                <span className="mw-thumb"><Preview asset={a} size="thumb" /></span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-[12.5px] font-semibold text-foreground">{nameOf(a)}</span>
                  <span className="mw-status" data-status={a.status}>{STATUS[a.status]}</span>
                </span>
              </button>
            </li>
          ))}
          {!shown.length && <li className="px-3 py-6 text-center text-[12px] text-[var(--text-muted)]">No matching files</li>}
        </ul>

        {asset ? (
          <div className="mw-editor">
            <figure className="mw-figure">
              <div className="mw-stage" data-zoomed={zoomed || undefined}>
                {zoomed ? (
                  // eslint-disable-next-line @next/next/no-img-element -- shown at its own pixel size, from a local blob
                  <img src={asset.preview} alt={`Full size preview of ${asset.file.name}`} />
                ) : <Preview asset={asset} size="full" />}
                {original && (
                  <>
                    {/* A second, unseen load of the same blob, only to read its pixel size. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img key={original.id} src={original.preview} alt="" className="hidden" onLoad={(e) => setSize({ id: original.id, width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })} />
                  </>
                )}
              </div>
              <figcaption className="space-y-2">
                <div className="flex items-center gap-1">
                  <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-foreground" title={nameOf(asset)}>{nameOf(asset)}</p>
                  {original && (
                    <button type="button" className="mw-icon" aria-pressed={Boolean(zoomed)} aria-label={zoomed ? "Fit to frame" : "View at full size"} title={zoomed ? "Fit to frame" : "View at full size"} onClick={() => setZoomedId(zoomed ? "" : original.id)}>
                      {zoomed ? <ZoomOut size={15} /> : <ZoomIn size={15} />}
                    </button>
                  )}
                  <button type="button" className="mw-icon" aria-label="Previous file" title="Previous file" disabled={index <= 0} onClick={() => pick(shown[index - 1])}><ChevronLeft size={15} /></button>
                  <span className="text-[11px] tabular-nums text-[var(--text-muted)]">{index + 1}/{shown.length}</span>
                  <button type="button" className="mw-icon" aria-label="Next file" title="Next file" disabled={index >= shown.length - 1} onClick={() => pick(shown[index + 1])}><ChevronRight size={15} /></button>
                  <button type="button" className="mw-icon" aria-label={`Remove ${asset.file.name}`} title="Remove from queue" onClick={() => onRemove(asset.id)}><X size={15} /></button>
                </div>
                <p className="text-[11.5px] text-[var(--text-muted)]" title={Object.entries(asset.generationServerTiming || {}).map(([stage, ms]) => `${stage}: ${ms} ms`).join(" · ")}>
                  {asset.isVideo ? "Video" : isVectorFile(asset.file) ? "Vector" : "Image"}
                  {dims ? ` · ${dims.width} × ${dims.height}` : ""}
                  {asset.file.size ? ` · ${(asset.file.size / 1024 / 1024).toFixed(asset.file.size < 1024 * 1024 ? 2 : 1)} MB` : ""}
                  {typeof asset.generationDurationMs === "number" ? ` · generated in ${(asset.generationDurationMs / 1000).toFixed(1)}s` : ""}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="mw-btn" data-primary={asset.status !== "done"} disabled={asset.status === "generating"} onClick={() => onGenerate(asset)}>
                    {asset.status === "generating" ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                    {asset.status === "done" ? "Regenerate" : asset.status === "error" ? "Retry" : asset.status === "generating" ? "Working" : "Generate"}
                  </button>
                  {meta && (
                    <>
                      <button type="button" className="mw-btn" disabled={busy || savingId !== null} onClick={() => onEmbed(asset)}>
                        <FileText size={15} /> {savingId === asset.id ? "Embedding…" : asset.metadataEmbedStatus === "embedded" ? "Embed again" : "Embed"}
                      </button>
                      <button type="button" className="mw-btn" onClick={() => onDownloadJson(asset)}><Download size={15} /> JSON</button>
                      <button type="button" className="mw-btn" onClick={() => void navigator.clipboard.writeText(`${meta.title}\n\n${meta.description}\n\n${meta.keywords.join(", ")}`)}><Copy size={15} /> Copy all</button>
                    </>
                  )}
                </div>
                {meta && asset.metadataEmbedStatus === "embedded" && <p className="text-[12px] font-medium text-emerald-600">{asset.metadataEmbedMessage || `Saved to ${asset.file.name}.`}</p>}
                {meta && asset.metadataEmbedStatus === "failed" && <p role="alert" className="text-[12px] text-red-500">Original file was not updated: {asset.metadataEmbedError}</p>}
                {meta && asset.metadataEmbedStatus === "unavailable" && <p className="text-[12px] text-amber-600">{asset.metadataEmbedError || "To embed into the original file, use the MCUSTOCK Windows app."}</p>}
              </figcaption>
            </figure>

            <div className="mw-fields">
              {meta ? (
                <>
                  <section className="mw-field">
                    <header>
                      <label htmlFor="mw-title">Title</label>
                      <span className="mw-count" data-over={meta.title.length > titleTarget}>{meta.title.length}/{titleTarget}</span>
                      <CopyButton text={meta.title} label="Copy title" />
                    </header>
                    <textarea id="mw-title" rows={2} className="text-[16px] font-semibold" value={meta.title} onChange={(e) => onChange(asset.id, { title: e.target.value.replace(/\n/g, " ") })} />
                  </section>
                  <section className="mw-field">
                    <header>
                      <label htmlFor="mw-description">Description</label>
                      <span className="mw-count">{meta.description.length}</span>
                      <CopyButton text={meta.description} label="Copy description" />
                    </header>
                    <textarea id="mw-description" rows={3} value={meta.description} onChange={(e) => onChange(asset.id, { description: e.target.value })} />
                  </section>
                  <section className="mw-field">
                    <header>
                      <label htmlFor="mw-category">Category</label>
                    </header>
                    <input id="mw-category" value={meta.category} placeholder="General" onChange={(e) => onChange(asset.id, { category: e.target.value })} />
                  </section>
                  <section className="mw-field">
                    <header>
                      <label htmlFor="mw-keyword">Keywords</label>
                      <span className="mw-count" data-over={meta.keywords.length > KEYWORD_LIMIT}>{meta.keywords.length}/{KEYWORD_LIMIT}</span>
                      <CopyButton text={meta.keywords.join(", ")} label="Copy keywords" />
                    </header>
                    <ul className="flex flex-wrap gap-1.5">
                      {meta.keywords.map((keyword, i) => (
                        <li key={`${keyword}-${i}`}>
                          <button type="button" className="mw-chip" title="Remove keyword" aria-label={`Remove ${keyword}`} onClick={() => onChange(asset.id, { keywords: meta.keywords.filter((_, at) => at !== i) })}>
                            {keyword} <X size={11} />
                          </button>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-2 flex gap-2">
                      <input id="mw-keyword" value={draft} placeholder="Add keywords, separated by commas" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addKeywords(); }} />
                      <button type="button" className="mw-icon" aria-label="Add keyword" title="Add keyword" onClick={addKeywords}><Plus size={16} /></button>
                    </div>
                  </section>
                </>
              ) : prompt ? (
                <section className="mw-field">
                  <header>
                    <span>Prompt</span>
                    <span className="mw-count">{prompt.length}</span>
                    <CopyButton text={prompt} label="Copy prompt" />
                  </header>
                  <p className="whitespace-pre-wrap font-mono text-[13px] leading-relaxed text-foreground">{prompt}</p>
                </section>
              ) : asset.status === "error" ? (
                <p role="alert" className="mw-empty text-red-500">{asset.error || "Generation failed. Check the API key and provider settings."}</p>
              ) : asset.status === "generating" ? (
                <p role="status" className="mw-empty"><Loader2 size={20} className="animate-spin" /> {asset.generationProgress || "Analyzing the picture…"}</p>
              ) : (
                <p className="mw-empty"><Code size={20} /> {mode === "Metadata" ? "Generate to get a title, description and keywords." : "Generate to get a prompt."}</p>
              )}
            </div>
          </div>
        ) : <div className="mw-empty">No matching files</div>}
      </div>
    </div>
  );
}
