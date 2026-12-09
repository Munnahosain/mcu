import React, { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  Edit3,
  FolderPlus,
  Info,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { FolderRecord, VideoRecord } from '../types/studio';
import type { WorkspacePreset } from './GenerationWorkspace';
import { HistoryDownloadsIcon } from './ui/TwoToneIcons';

interface VideoLibraryViewProps {
  videos: VideoRecord[];
  folders: FolderRecord[];
  onRefreshLibrary: () => Promise<void>;
  onOpenMetadata: (videoId: string) => void;
  onDuplicateToStudio: (preset: WorkspacePreset) => void;
}

export const VideoLibraryView: React.FC<VideoLibraryViewProps> = ({
  videos,
  folders,
  onRefreshLibrary,
  onOpenMetadata,
  onDuplicateToStudio,
}) => {
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('all');
  const [providerFilter, setProviderFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');

  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [inspectVideo, setInspectVideo] = useState<VideoRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const uniqueProviders = useMemo(
    () => Array.from(new Set(videos.map((v) => v.providerSlug))),
    [videos]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    return videos.filter((v) => {
      if (folderFilter !== 'all' && v.folder !== folderFilter) return false;
      if (providerFilter !== 'all' && v.providerSlug !== providerFilter) return false;
      if (dateFilter !== 'all') {
        const ageMs = now - Date.parse(v.createdAt);
        if (dateFilter === 'today' && ageMs > 24 * 60 * 60 * 1000) return false;
        if (dateFilter === '7d' && ageMs > 7 * 24 * 60 * 60 * 1000) return false;
        if (dateFilter === '30d' && ageMs > 30 * 24 * 60 * 60 * 1000) return false;
      }
      if (
        q &&
        !v.title.toLowerCase().includes(q) &&
        !v.prompt.toLowerCase().includes(q) &&
        !v.modelId.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [videos, folderFilter, providerFilter, dateFilter, search]);

  async function handleCreateFolder(e: React.FormEvent) {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setError(null);
    setCreatingFolder(true);
    try {
      await apiRequest('/api/folders', {
        method: 'POST',
        body: JSON.stringify({ name: newFolderName.trim() }),
      });
      setNewFolderName('');
      await onRefreshLibrary();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Folder error.');
    } finally {
      setCreatingFolder(false);
    }
  }

  async function handleRename(id: string) {
    if (!editingTitle.trim()) return;
    setError(null);
    try {
      await apiRequest(`/api/videos/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: editingTitle.trim() }),
      });
      setEditingId(null);
      await onRefreshLibrary();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rename failed.');
    }
  }

  async function handleMoveFolder(id: string, folder: string) {
    setError(null);
    try {
      await apiRequest(`/api/videos/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ folder }),
      });
      await onRefreshLibrary();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Move failed.');
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      await apiRequest(`/api/videos/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (inspectVideo?.id === id) setInspectVideo(null);
      await onRefreshLibrary();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <HistoryDownloadsIcon size={28} />
          <h2 className="font-display text-[18px] font-semibold text-[var(--on-surface)]">
            History & Downloads
          </h2>
        </div>

        <form onSubmit={handleCreateFolder} className="flex items-center gap-2">
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="New folder..."
            className="rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-3 py-1.5 text-xs text-[var(--on-surface)] placeholder:text-[var(--outline)] focus:border-[var(--primary)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={creatingFolder || !newFolderName.trim()}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] hover:bg-[var(--surface-container-high)] px-3 py-1.5 text-xs font-medium text-[var(--on-surface)] disabled:opacity-50"
          >
            <FolderPlus className="w-3.5 h-3.5 text-[var(--icon-orange)]" />
            <span>Add</span>
          </button>
        </form>
      </div>

      {/* Filters */}
      <div className="rounded-[10px] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--outline)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search..."
            className="w-full rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] pl-9 pr-3 py-1.5 text-xs text-[var(--on-surface)] placeholder:text-[var(--outline)] focus:border-[var(--primary)] focus:outline-none"
          />
        </div>

        <select
          value={folderFilter}
          onChange={(e) => setFolderFilter(e.target.value)}
          aria-label="Folder filter"
          className="rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-2.5 py-1.5 text-xs text-[var(--on-surface)] focus:outline-none"
        >
          <option value="all">All Folders</option>
          {folders.map((f) => (
            <option key={f.id} value={f.name}>
              {f.name}
            </option>
          ))}
        </select>

        <select
          value={providerFilter}
          onChange={(e) => setProviderFilter(e.target.value)}
          aria-label="Provider filter"
          className="rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-2.5 py-1.5 text-xs text-[var(--on-surface)] focus:outline-none"
        >
          <option value="all">All Engines</option>
          {uniqueProviders.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value as 'all' | 'today' | '7d' | '30d')}
          aria-label="Date filter"
          className="rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-2.5 py-1.5 text-xs text-[var(--on-surface)] focus:outline-none"
        >
          <option value="all">Any Date</option>
          <option value="today">Today</option>
          <option value="7d">7 Days</option>
          <option value="30d">30 Days</option>
        </select>
      </div>

      {error && (
        <div className="rounded-[8px] border border-[var(--error)]/40 bg-[var(--error-container)]/40 px-3 py-2 text-xs text-[var(--error)]">
          {error}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-[12px] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] py-14 flex flex-col items-center gap-2">
          <HistoryDownloadsIcon size={36} />
          <span className="text-xs font-mono text-[var(--on-surface-variant)]">No Exports</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((video) => (
            <div
              key={video.id}
              className="rounded-[10px] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="bg-black aspect-video border-b border-[var(--outline-variant)]">
                  <video
                    src={video.streamUrl}
                    controls
                    preload="metadata"
                    className="w-full h-full object-contain"
                  />
                </div>

                <div className="p-3 space-y-1.5">
                  {editingId === video.id ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        className="flex-1 rounded-[6px] border border-[var(--primary)] bg-[var(--surface-container-lowest)] px-2 py-1 text-xs text-[var(--on-surface)]"
                      />
                      <button type="button" onClick={() => void handleRename(video.id)} className="text-xs text-[var(--primary)]">
                        Save
                      </button>
                      <button type="button" onClick={() => setEditingId(null)} className="text-xs text-[var(--outline)]">
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-[var(--on-surface)] truncate">{video.title}</h3>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(video.id);
                          setEditingTitle(video.title);
                        }}
                        className="text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] p-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="text-[11px] font-mono text-[var(--on-surface-variant)]">
                    {video.aspectRatio} · {video.resolution} · {video.durationSec}s
                  </div>
                </div>
              </div>

              <div className="px-3 pb-3 pt-2 border-t border-[var(--outline-variant)]/50 flex items-center justify-between gap-2">
                <select
                  value={video.folder}
                  onChange={(e) => void handleMoveFolder(video.id, e.target.value)}
                  aria-label="Folder"
                  className="rounded-[6px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-2 py-1 text-[11px] text-[var(--on-surface-variant)]"
                >
                  {folders.map((f) => (
                    <option key={f.id} value={f.name}>
                      {f.name}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onOpenMetadata(video.id)}
                    className={`p-1.5 rounded-[6px] hover:bg-[var(--surface-container-high)] ${
                      video.stockMetadata?.embeddedInMp4
                        ? 'text-[var(--primary)]'
                        : 'text-[var(--on-surface-variant)] hover:text-[var(--on-surface)]'
                    }`}
                    title="Metadata"
                  >
                    <Tag className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectVideo(video)}
                    className="p-1.5 rounded-[6px] text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] hover:bg-[var(--surface-container-high)]"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onDuplicateToStudio({
                        mode: video.mode,
                        providerSlug: video.providerSlug,
                        modelId: video.modelId,
                        prompt: video.prompt,
                        negativePrompt: video.negativePrompt,
                        settings: video.settings,
                      })
                    }
                    className="p-1.5 rounded-[6px] text-[var(--on-surface-variant)] hover:text-[var(--primary)] hover:bg-[var(--surface-container-high)]"
                    title="Re-run"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onDuplicateToStudio({
                        mode: video.mode,
                        providerSlug: video.providerSlug,
                        modelId: video.modelId,
                        prompt: video.prompt,
                        negativePrompt: video.negativePrompt,
                        settings: video.settings,
                      })
                    }
                    className="p-1.5 rounded-[6px] text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] hover:bg-[var(--surface-container-high)]"
                    title="Duplicate"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <a
                    href={video.downloadUrl}
                    className="p-1.5 rounded-[6px] text-[var(--primary)] hover:bg-[var(--surface-container-high)]"
                    title="Download MP4"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleDelete(video.id)}
                    className="p-1.5 rounded-[6px] text-[var(--on-surface-variant)] hover:text-[var(--error)] hover:bg-[var(--surface-container-high)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {inspectVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-[12px] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[var(--on-surface)]">Metadata</h3>
              <button type="button" onClick={() => setInspectVideo(null)} className="text-[var(--on-surface-variant)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3 text-xs text-[var(--on-surface)]">
              {inspectVideo.prompt}
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div className="rounded-[8px] bg-[var(--surface-container)] p-2.5">
                <span className="text-[10px] text-[var(--outline)] block">Engine</span>
                <span>{inspectVideo.providerSlug}</span>
              </div>
              <div className="rounded-[8px] bg-[var(--surface-container)] p-2.5">
                <span className="text-[10px] text-[var(--outline)] block">Size</span>
                <span>{(inspectVideo.sizeBytes / (1024 * 1024)).toFixed(2)} MB</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
