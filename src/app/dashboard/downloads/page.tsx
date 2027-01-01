"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Search, Trash2 } from "@/components/ui/kit-icons";
import HistoryLibrary, { type WorkRecord } from "./HistoryLibrary";
import "./history.css";
import { ensureAccessToken, getAuthUser, getDownloadsKey } from "@/lib/auth";

type DownloadRecord = {
  id: string;
  fileName: string;
  type: "CSV";
  date: string;
  size: number;
  itemCount: number;
  content?: string;
};

const formatBytes = (size: number) => {
  if (!size) return "0 KB";
  const units = ["B", "KB", "MB", "GB"];
  let index = 0;
  let value = size;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
};

export default function DownloadsPage() {
  const [downloads, setDownloads] = useState<DownloadRecord[]>([]);
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [activeTab, setActiveTab] = useState<"work" | "downloads">("work");
  const [work, setWork] = useState<WorkRecord[]>([]);
  const [historyError, setHistoryError] = useState("");
  const [loadingWork, setLoadingWork] = useState(true);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [query, setQuery] = useState("");
  const requestId = useRef(0);

  useEffect(() => {
    const user = getAuthUser();
    const historyKey = getDownloadsKey(user?.email);
    const existingRaw = localStorage.getItem(historyKey);
    if (!existingRaw) {
      setDownloads([]);
      return;
    }
    try {
      const existing = JSON.parse(existingRaw) as DownloadRecord[];
      setDownloads(existing);
    } catch {
      setDownloads([]);
    }
  }, []);

  // Search and date run on the server so they cover pages that are not loaded yet.
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadWork = useCallback(async (before: string | null) => {
    const id = ++requestId.current;
    if (before) setLoadingMore(true); else setLoadingWork(true);
    try {
      const params = new URLSearchParams({ limit: "50" });
      if (before) params.set("before", before);
      if (query) params.set("q", query);
      if (dateFilter) {
        const from = new Date(`${dateFilter}T00:00:00`);
        const to = new Date(from);
        to.setDate(to.getDate() + 1);
        if (!Number.isNaN(from.getTime())) {
          params.set("from", from.toISOString());
          params.set("to", to.toISOString());
        }
      }
      const token = await ensureAccessToken();
      const response = await fetch(`/api/history/list?${params}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: "include" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load recent work.");
      if (id !== requestId.current) return;
      const page: WorkRecord[] = Array.isArray(data.history) ? data.history : [];
      setWork((current) => (before ? [...current, ...page] : page));
      setNextCursor(data.nextCursor || null);
      setTotal(typeof data.total === "number" ? data.total : null);
      setHistoryError("");
    } catch (error) {
      if (id === requestId.current) setHistoryError(error instanceof Error ? error.message : "Could not load recent work.");
    } finally {
      if (id === requestId.current) { setLoadingWork(false); setLoadingMore(false); }
    }
  }, [query, dateFilter]);

  useEffect(() => {
    void loadWork(null);
  }, [loadWork]);

  const filteredDownloads = useMemo(() => {
    const term = search.trim().toLowerCase();
    return downloads.filter((item) => (!term || item.fileName.toLowerCase().includes(term)) && (!dateFilter || item.date.slice(0, 10) === dateFilter));
  }, [downloads, search, dateFilter]);

  const deleteRequest = async (body: { id: string } | { clear: true }) => {
    const token = await ensureAccessToken();
    const response = await fetch("/api/history/delete", { method: "DELETE", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, credentials: "include", body: JSON.stringify(body) });
    if (!response.ok) throw new Error("Could not delete history.");
  };

  // The first click arms the button, the second one deletes.
  const clearWorkHistory = async () => {
    if (!confirmClear) { setConfirmClear(true); window.setTimeout(() => setConfirmClear(false), 4000); return; }
    setConfirmClear(false);
    try { await deleteRequest({ clear: true }); } catch { setHistoryError("Could not clear history."); return; }
    requestId.current += 1;
    setWork([]);
    setNextCursor(null);
    setTotal(0);
    setLoadingWork(false);
    setLoadingMore(false);
  };

  const deleteWork = async (ids: string[]) => {
    const gone = new Set<string>();
    try {
      for (const id of ids) { await deleteRequest({ id }); gone.add(id); }
      setHistoryError("");
    } catch {
      setHistoryError("Some items could not be deleted.");
    }
    setWork((current) => current.filter((item) => !gone.has(item._id)));
    setTotal((current) => (current === null ? null : Math.max(0, current - gone.size)));
  };

  const handleDownload = (item: DownloadRecord) => {
    if (!item.content) {
      alert("This file is not available for re-download.");
      return;
    }
    const blob = new Blob([item.content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = item.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="hl mono-icons">
      <div className="hl-bar">
        <div role="group" aria-label="View" className="flex gap-1">
          <button type="button" className="hl-tab" aria-pressed={activeTab === "work"} onClick={() => setActiveTab("work")}>Recent work{total !== null && <small> {total}</small>}</button>
          <button type="button" className="hl-tab" aria-pressed={activeTab === "downloads"} onClick={() => setActiveTab("downloads")}>Downloads <small>{downloads.length}</small></button>
        </div>
        <label className="hl-search">
          <Search size={14} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search files" aria-label="Search files" />
        </label>
        <input aria-label="Filter by date" type="date" className="hl-date" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)} />
        {activeTab === "work" && work.length > 0 && (
          <button type="button" className="hl-btn ml-auto" data-danger="true" onClick={() => void clearWorkHistory()}><Trash2 size={15} /> {confirmClear ? "Click again to clear all" : "Clear history"}</button>
        )}
      </div>

      {historyError && work.length > 0 && <p role="alert" className="px-4 py-2 text-[12px] text-amber-600">{historyError}</p>}

      {activeTab === "work" ? (
        loadingWork ? <p role="status" className="hl-empty">Loading recent work…</p>
          : historyError && work.length === 0 ? <p role="alert" className="hl-empty text-amber-600">{historyError}</p>
          : work.length === 0 ? <p className="hl-empty">{query || dateFilter ? "Nothing matches this search." : "Metadata you generate will appear here."}</p>
          : <HistoryLibrary items={work} onDelete={deleteWork} hasMore={Boolean(nextCursor)} loadingMore={loadingMore} onMore={() => void loadWork(nextCursor)} />
      ) : filteredDownloads.length === 0 ? (
        <p className="hl-empty">No download history found.</p>
      ) : (
        <ul className="hl-files">
          {filteredDownloads.map((item) => (
            <li key={item.id}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-foreground">{item.fileName}</span>
                <span className="text-[11.5px] text-[var(--text-muted)]">{item.itemCount} images · {formatBytes(item.size)} · {new Date(item.date).toLocaleString()}</span>
              </span>
              <button type="button" className="hl-btn" onClick={() => handleDownload(item)}><Download size={15} /> Download</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
