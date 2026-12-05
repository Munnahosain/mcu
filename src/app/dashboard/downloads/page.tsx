"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, File as FileIcon, Search, Calendar, Clock3, Trash2 } from "@/components/ui/icon-compat";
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

type WorkRecord = { _id: string; filename: string; title: string; description: string; keywords: string[]; category: string; createdAt: string };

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

  const clearWorkHistory = async () => {
    if (!window.confirm("Delete all recent work history?")) return;
    const token = await ensureAccessToken();
    const response = await fetch("/api/history/delete", { method: "DELETE", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, credentials: "include", body: JSON.stringify({ clear: true }) });
    if (!response.ok) { setHistoryError("Could not clear history."); return; }
    requestId.current += 1;
    setWork([]);
    setNextCursor(null);
    setLoadingWork(false);
    setLoadingMore(false);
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
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">History & Downloads</h2>
        </div>
      </div>

      <div className="glass-card overflow-hidden mt-4">
         <div className="p-4 border-b border-white/10 flex flex-wrap justify-between items-center bg-white/[0.02] gap-4">
            <div className="flex gap-2">
              <button aria-label="Recent work" title="Recent work" onClick={() => setActiveTab("work")} className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${activeTab === "work" ? "bg-primary text-black" : "text-gray-400 border border-white/10"}`}><Clock3 className="w-4 h-4" fill="currentColor" fillOpacity={0.9} strokeWidth={1.6}/></button>
              <button aria-label="Downloads" title="Downloads" onClick={() => setActiveTab("downloads")} className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${activeTab === "downloads" ? "bg-primary text-black" : "text-gray-400 border border-white/10"}`}><Download className="w-4 h-4" fill="currentColor" fillOpacity={0.85} strokeWidth={1.6}/></button>
            </div>
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search files..."
                className="w-full bg-black/40 border border-white/10 rounded-lg pl-9 pr-4 py-2 text-sm focus:outline-none focus:border-primary"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-400 px-3 py-2 border border-white/10 rounded-lg"><Calendar className="w-4 h-4" /><input aria-label="Filter by date" type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)} className="bg-transparent text-sm" /></label>
            {activeTab === "work" && work.length > 0 && <button onClick={clearWorkHistory} className="flex items-center gap-2 text-sm text-red-300 hover:text-red-200 px-3 py-2 border border-red-300/20 rounded-lg"><Trash2 className="w-4 h-4"/>Clear history</button>}
         </div>
         {activeTab === "work" ? (
         <div className="divide-y divide-white/5">
           {loadingWork ? <div role="status" aria-label="Loading recent work">{[0, 1, 2, 3].map(row => <div key={row} className="animate-pulse space-y-2 px-6 py-4"><div className="h-4 w-1/3 rounded bg-white/10" /><div className="h-3 w-1/5 rounded bg-white/5" /><div className="h-3 w-2/3 rounded bg-white/5" /></div>)}</div> : historyError && work.length === 0 ? <p className="px-6 py-12 text-center text-amber-300">{historyError}</p> : work.length === 0 ? <p className="px-6 py-16 text-center text-gray-500">No recent generated work found.</p> : work.map(item => <article key={item._id} className="px-6 py-4"><div className="flex justify-between gap-4"><div><h3 className="font-semibold">{item.title || item.filename}</h3><p className="text-xs text-gray-400 mt-1">{item.filename}{item.category ? ` · ${item.category}` : ""}</p><p className="text-sm text-gray-300 mt-2">{item.description}</p><p className="text-xs text-gray-500 mt-2">{item.keywords.slice(0, 12).join(", ")}</p></div><time className="text-xs text-gray-500 whitespace-nowrap">{new Date(item.createdAt).toLocaleString()}</time></div></article>)}
           {!loadingWork && nextCursor && <div className="px-6 py-4 text-center">{historyError && <p className="mb-2 text-sm text-amber-300">{historyError}</p>}<button onClick={() => void loadWork(nextCursor)} disabled={loadingMore} className="rounded-lg border border-white/10 px-4 py-2 text-sm text-gray-300 hover:text-white disabled:opacity-50">{loadingMore ? "Loading…" : "Load more"}</button></div>}
         </div>) : (
         <div className="w-full">
           <table className="w-full text-sm text-left">
             <thead className="text-xs text-gray-400 bg-black/40 uppercase">
               <tr>
                 <th className="px-6 py-4 font-medium">File Name</th>
                 <th className="px-6 py-4 font-medium">Type</th>
                 <th className="px-6 py-4 font-medium">Date</th>
                 <th className="px-6 py-4 font-medium">Size</th>
                 <th className="px-6 py-4 font-medium text-right">Action</th>
               </tr>
             </thead>
             <tbody>
                {filteredDownloads.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-24 text-center text-gray-500">
                      <FileIcon className="w-8 h-8 mx-auto mb-3 opacity-20" />
                      No download history found.
                    </td>
                  </tr>
                ) : (
                  filteredDownloads.map((item) => (
                    <tr key={item.id} className="border-t border-white/5 hover:bg-white/[0.03] transition-colors">
                      <td className="px-6 py-4">
                        <div className="font-medium text-white">{item.fileName}</div>
                        <div className="text-xs text-gray-500">{item.itemCount} images</div>
                      </td>
                      <td className="px-6 py-4 text-gray-400">{item.type}</td>
                      <td className="px-6 py-4 text-gray-400">{new Date(item.date).toLocaleString()}</td>
                      <td className="px-6 py-4 text-gray-400">{formatBytes(item.size)}</td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() => handleDownload(item)}
                          className="inline-flex items-center gap-2 text-sm text-primary hover:text-primary-hover"
                        >
                          <Download className="w-4 h-4" /> Download
                        </button>
                      </td>
                    </tr>
                  ))
                )}
             </tbody>
           </table>
         </div>)}
      </div>
    </div>
  );
}
