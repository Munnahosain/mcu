"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LayoutGrid, List } from "lucide-react";
import { Box, Check, Copy, Download, FileImage, Heart, Play, Search, Video, X, Activity, Brush, type IconGlyph } from "@/components/ui/kit-icons";
import { ensureAccessToken } from "@/lib/auth";
import { creditLine, type AssetKind, type FreeAsset, type SourceState } from "@/lib/free-assets";
import "./assets.css";

const KINDS: { id: AssetKind; label: string; icon: IconGlyph }[] = [
  { id: "photo", label: "Photos", icon: FileImage },
  { id: "video", label: "Videos", icon: Video },
  { id: "vector", label: "Illustrations", icon: Brush },
  { id: "audio", label: "Audio", icon: Activity },
  { id: "model", label: "3D & textures", icon: Box },
];
const IDEAS = ["nature", "business", "city night", "food", "abstract background", "new year"];
/** Libraries without an open search for apps: these open their own results page. */
const ELSEWHERE: { name: string; url: (q: string) => string }[] = [
  { name: "Unsplash", url: (q) => `https://unsplash.com/s/photos/${q}` },
  { name: "Mixkit", url: (q) => `https://mixkit.co/free-stock-video/${q}/` },
  { name: "Freepik", url: (q) => `https://www.freepik.com/search?query=${q}&selection=1` },
  { name: "Freesound", url: (q) => `https://freesound.org/search/?q=${q}` },
];
const SAVED_KEY = "mcustock_saved_assets";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;

/** Saves the file itself; a host that forbids that opens it in a new tab instead. */
async function saveFile(asset: FreeAsset) {
  const url = asset.download!;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(String(response.status));
    const blob = await response.blob();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    const ext = (blob.type.split("/")[1] ?? "").replace("jpeg", "jpg").replace("svg+xml", "svg").replace("mpeg", "mp3");
    link.download = `${asset.title.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60) || asset.id}${ext ? `.${ext}` : ""}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  } catch {
    window.open(url, "_blank", "noopener");
  }
}

export default function FreeAssetsPage() {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<AssetKind>("photo");
  const [credit, setCredit] = useState(false);
  const [results, setResults] = useState<FreeAsset[]>([]);
  const [sources, setSources] = useState<SourceState[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<FreeAsset[]>([]);
  const [showSaved, setShowSaved] = useState(false);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [sort, setSort] = useState<"relevance" | "title" | "source">("relevance");
  const [open, setOpen] = useState<FreeAsset | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState("");
  const run = useRef(0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage is only there after mounting
    try { setSaved(JSON.parse(localStorage.getItem(SAVED_KEY) ?? "[]")); } catch { /* start with none */ }
  }, []);

  const load = async (q: string, nextKind: AssetKind, nextCredit: boolean, nextPage: number) => {
    const mine = ++run.current;
    setLoading(true);
    setError("");
    if (nextPage === 1) { setResults([]); setSources([]); setHasMore(false); }
    try {
      const token = await ensureAccessToken();
      const params = new URLSearchParams({ q, kind: nextKind, page: String(nextPage), ...(nextCredit ? { credit: "1" } : {}) });
      const response = await fetch(`/api/assets/search?${params}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: "include" });
      const body = await response.json();
      if (mine !== run.current) return; // a newer search has taken over
      if (!response.ok || !body.success) throw new Error(body.error || "Search failed.");
      setResults((old) => {
        const seen = new Set(nextPage === 1 ? [] : old.map((a) => a.id));
        const fresh = (body.data.results as FreeAsset[]).filter((a) => !seen.has(a.id));
        return nextPage === 1 ? fresh : [...old, ...fresh];
      });
      setSources(body.data.sources);
      setHasMore(body.data.hasMore);
      setPage(nextPage);
    } catch (err) {
      if (mine === run.current) setError(err instanceof Error ? err.message : "Search failed.");
    } finally {
      if (mine === run.current) setLoading(false);
    }
  };

  const search = (q: string, nextKind = kind, nextCredit = credit) => {
    const trimmed = q.trim();
    setText(q);
    setKind(nextKind);
    setCredit(nextCredit);
    setShowSaved(false);
    if (!trimmed) return;
    setQuery(trimmed);
    void load(trimmed, nextKind, nextCredit, 1);
  };

  const toggleSaved = (asset: FreeAsset) => {
    setSaved((old) => {
      const next = old.some((a) => a.id === asset.id) ? old.filter((a) => a.id !== asset.id) : [asset, ...old].slice(0, 200);
      try { localStorage.setItem(SAVED_KEY, JSON.stringify(next)); } catch { /* kept until reload */ }
      return next;
    });
  };

  const download = async (asset: FreeAsset) => {
    if (!asset.download) return void window.open(asset.page, "_blank", "noopener");
    setBusy(asset.id);
    await saveFile(asset);
    setBusy("");
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const items = showSaved ? saved : results;
  const shown = sort === "relevance" ? items : [...items].sort((a, b) =>
    (sort === "title" ? a.title.localeCompare(b.title) : a.sourceName.localeCompare(b.sourceName)) || a.title.localeCompare(b.title));
  const missing = sources.filter((s) => s.status === "nokey").map((s) => s.name);
  const failed = sources.filter((s) => s.status === "error").map((s) => s.name);
  const slug = encodeURIComponent(query);

  return (
    <div className="fa mono-icons dashboard-liquid-page">
      <div className="fa-head">
        <form className="fa-search" onSubmit={(event) => { event.preventDefault(); search(text); }}>
          <Search size={20} />
          <input value={text} onChange={(event) => setText(event.target.value)} placeholder="Search free photos, videos, audio and 3D" aria-label="Search free assets" />
          <button type="submit" disabled={!text.trim()}>Search</button>
        </form>
        <div className="fa-bar">
          <div className="fa-kinds" role="group" aria-label="Kind of asset">
            {KINDS.map(({ id, label, icon: Glyph }) => (
              <button key={id} type="button" aria-pressed={!showSaved && kind === id} onClick={() => search(text || query, id)}>
                <Glyph size={15} /><span>{label}</span>
              </button>
            ))}
          </div>
          <label className="fa-credit" title="Also show CC BY work, which may be used commercially if you name its creator">
            <input type="checkbox" checked={credit} onChange={(event) => search(text || query, kind, event.target.checked)} />
            Include &ldquo;credit required&rdquo;
          </label>
          <button type="button" className="fa-saved" aria-pressed={showSaved} onClick={() => setShowSaved((v) => !v)}><Heart size={15} />Saved{saved.length ? ` ${saved.length}` : ""}</button>
        </div>
      </div>

      {!query && !showSaved ? (
        <div className="fa-start">
          <h1>Free assets, one search</h1>
          <p>Results from Openverse, Pixabay, Pexels, Wikimedia Commons and Poly Haven, filtered to licences that allow commercial use.</p>
          <div>{IDEAS.map((idea) => <button key={idea} type="button" onClick={() => search(idea)}>{idea}</button>)}</div>
        </div>
      ) : (
        <>
          {showSaved ? null : (
            <div className="fa-status" aria-live="polite">
              {sources.filter((s) => s.status === "ok").map((s) => <span key={s.id}>{s.name} <b>{s.count}</b></span>)}
              {missing.length ? <em>{missing.join(" and ")}: not set up yet (server key missing)</em> : null}
              {failed.length ? <em>{failed.join(" and ")} did not answer</em> : null}
            </div>
          )}
          {error && !showSaved ? <p className="fa-note" role="alert">{error}</p> : null}
          <div className="fa-view-options">
            <span>{shown.length} {shown.length === 1 ? "asset" : "assets"} loaded</span>
            <label>Sort <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}>
              <option value="relevance">Relevance</option><option value="title">Title</option><option value="source">Source</option>
            </select></label>
            <div role="group" aria-label="Asset view">
              <button type="button" aria-label="Grid view" aria-pressed={view === "grid"} onClick={() => setView("grid")}><LayoutGrid size={16} /></button>
              <button type="button" aria-label="List view" aria-pressed={view === "list"} onClick={() => setView("list")}><List size={16} /></button>
            </div>
          </div>
          <div className="fa-grid" data-view={view}>
            {shown.map((asset) => (
              <article key={asset.id} className="fa-card" data-kind={asset.kind}>
                <button type="button" className="fa-view" onClick={() => { setCopied(false); setOpen(asset); }} aria-label={`Preview ${asset.title}`}>
                  {asset.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element -- hosts vary with the source
                    <img src={asset.thumb} alt="" loading="lazy" />
                  ) : <Activity size={30} />}
                  {asset.kind === "video" ? <i><Play size={16} /></i> : null}
                  {asset.duration ? <small>{clock(asset.duration)}</small> : null}
                </button>
                <div className="fa-meta">
                  <div><b title={asset.title}>{asset.title}</b><span>{asset.sourceName} · {asset.license}</span></div>
                  <button type="button" onClick={() => toggleSaved(asset)} aria-pressed={saved.some((a) => a.id === asset.id)} title="Save" aria-label={`Save ${asset.title}`} className="fa-icon fa-heart"><Heart size={15} /></button>
                  <button type="button" onClick={() => void download(asset)} disabled={busy === asset.id} title={asset.download ? "Download" : "Open on the source site"} aria-label={`Download ${asset.title}`} className="fa-icon"><Download size={15} /></button>
                </div>
              </article>
            ))}
            {loading && !showSaved ? Array.from({ length: 8 }, (_, i) => <div key={i} className="fa-wait" />) : null}
          </div>
          {!shown.length && !loading && !error ? <p className="fa-note">{showSaved ? "Nothing saved yet" : "Nothing found. Try an English word, or another kind."}</p> : null}
          {hasMore && !loading && !showSaved ? <button type="button" className="fa-more" onClick={() => void load(query, kind, credit, page + 1)}>Load more</button> : null}
          {query && !showSaved ? (
            <div className="fa-else">
              <span>Also look on</span>
              {ELSEWHERE.map((site) => <a key={site.name} href={site.url(slug)} target="_blank" rel="noopener noreferrer">{site.name}</a>)}
            </div>
          ) : null}
        </>
      )}

      <p className="fa-law">Free does not mean without conditions: do not resell or upload these files to stock sites as they are, and recognisable people, brands or artwork may need separate permission. 3D assets powered by Poly Haven.</p>

      {open ? createPortal(
        <div className="fa-veil mono-icons" role="dialog" aria-modal="true" aria-label={open.title} onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(null); }}>
          <div className="fa-sheet">
            <div className="fa-stage">
              {open.kind === "video" ? <video src={open.preview} poster={open.thumb} controls autoPlay muted playsInline />
                : open.kind === "audio" ? <audio src={open.preview} controls autoPlay />
                // eslint-disable-next-line @next/next/no-img-element -- hosts vary with the source
                : <img src={open.preview} alt={open.title} />}
            </div>
            <div className="fa-info">
              <button type="button" className="fa-icon fa-close" onClick={() => setOpen(null)} aria-label="Close" autoFocus><X size={18} /></button>
              <h2>{open.title}</h2>
              <dl>
                {open.creator ? <><dt>By</dt><dd>{open.creatorUrl ? <a href={open.creatorUrl} target="_blank" rel="noopener noreferrer">{open.creator}</a> : open.creator}</dd></> : null}
                <dt>From</dt><dd><a href={open.page} target="_blank" rel="noopener noreferrer">{open.sourceName}</a></dd>
                <dt>Licence</dt><dd>{open.licenseUrl ? <a href={open.licenseUrl} target="_blank" rel="noopener noreferrer">{open.license}</a> : open.license}</dd>
                {open.width && open.height ? <><dt>Size</dt><dd>{open.width} × {open.height}</dd></> : null}
              </dl>
              {open.needsCredit ? <p className="fa-must">You must credit the creator when you use this.</p> : null}
              <button type="button" className="fa-main" onClick={() => void download(open)} disabled={busy === open.id}><Download size={16} />{!open.download ? "Get the files" : busy === open.id ? "Downloading…" : "Download"}</button>
              <button type="button" className="fa-second" onClick={() => void navigator.clipboard.writeText(creditLine(open)).then(() => setCopied(true))}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Copied" : "Copy credit"}</button>
              <button type="button" className="fa-second" onClick={() => toggleSaved(open)}><Heart size={15} />{saved.some((a) => a.id === open.id) ? "Saved" : "Save"}</button>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}
