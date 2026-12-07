import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Copy, Download, FileCheck2, Loader2, Sparkles, Tag } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { VideoRecord } from '../types/studio';
import { MetadataTemplatesIcon } from './ui/TwoToneIcons';

const ADOBE_STOCK_CATEGORIES = [
  'Abstract',
  'Animals',
  'Buildings and Architecture',
  'Business',
  'Culture and Religion',
  'Drinks',
  'The Environment',
  'Food',
  'Graphic Resources',
  'Hobbies and Leisure',
  'Industry',
  'Landscapes',
  'Lifestyle',
  'People',
  'Plants and Flowers',
  'Science',
  'Social Issues',
  'Sports',
  'States of Mind',
  'Technology',
  'Transport',
  'Travel',
];

interface MetadataViewProps {
  videos: VideoRecord[];
  selectedVideoId: string | null;
  onSelectVideo: (id: string) => void;
  onVideoUpdated: (video: VideoRecord) => void;
}

export const MetadataView: React.FC<MetadataViewProps> = ({
  videos,
  selectedVideoId,
  onSelectVideo,
  onVideoUpdated,
}) => {
  const activeVideo = useMemo(
    () => videos.find((v) => v.id === selectedVideoId) || videos[0] || null,
    [videos, selectedVideoId]
  );

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Graphic Resources');
  const [keywordsText, setKeywordsText] = useState('');
  const [generating, setGenerating] = useState(false);
  const [embedding, setEmbedding] = useState(false);
  const [copied, setCopied] = useState<'tags' | 'csv' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeVideo) return;
    const m = activeVideo.stockMetadata;
    setTitle(m?.title || activeVideo.title || '');
    setDescription(m?.description || activeVideo.prompt || '');
    setCategory(m?.category || 'Graphic Resources');
    setKeywordsText(m?.keywords.join(', ') || '');
    setError(null);
  }, [activeVideo]);

  const parsedKeywords = useMemo(
    () =>
      keywordsText
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean)
        .slice(0, 49),
    [keywordsText]
  );

  async function handleGenerate() {
    if (!activeVideo) return;
    setError(null);
    setGenerating(true);
    try {
      const res = await apiRequest<{ video: VideoRecord }>(
        `/api/videos/${encodeURIComponent(activeVideo.id)}/metadata/generate`,
        { method: 'POST' }
      );
      onVideoUpdated(res.video);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Metadata generation failed.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleEmbed() {
    if (!activeVideo) return;
    setError(null);
    setEmbedding(true);
    try {
      const res = await apiRequest<{ video: VideoRecord }>(
        `/api/videos/${encodeURIComponent(activeVideo.id)}/metadata/embed`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim() || activeVideo.title,
            description: description.trim(),
            category,
            keywords: parsedKeywords,
          }),
        }
      );
      onVideoUpdated(res.video);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'MP4 metadata embedding failed.');
    } finally {
      setEmbedding(false);
    }
  }

  async function copyTags() {
    await navigator.clipboard.writeText(parsedKeywords.join(', '));
    setCopied('tags');
    setTimeout(() => setCopied(null), 1500);
  }

  async function copyCsv() {
    if (!activeVideo) return;
    const safeTitle = title.replace(/"/g, '""');
    const safeKeys = parsedKeywords.join(', ').replace(/"/g, '""');
    const csv = `Filename,Title,Keywords,Category\n"${activeVideo.id}.mp4","${safeTitle}","${safeKeys}","${category}"`;
    await navigator.clipboard.writeText(csv);
    setCopied('csv');
    setTimeout(() => setCopied(null), 1500);
  }

  if (videos.length === 0) {
    return (
      <div className="rounded-[12px] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] py-16 flex flex-col items-center gap-3">
        <MetadataTemplatesIcon size={40} />
        <span className="font-display text-sm font-semibold text-[var(--on-surface-variant)]">
          Generate a video first to create & embed Adobe Stock metadata
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <MetadataTemplatesIcon size={30} />
          <h2 className="font-display text-[18px] font-semibold text-[var(--on-surface)]">
            Adobe Stock Metadata
          </h2>
        </div>

        {activeVideo && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={generating || embedding}
              onClick={() => void handleGenerate()}
              className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--primary)]/50 bg-[var(--primary-container)]/15 hover:bg-[var(--primary-container)]/25 px-3.5 py-1.5 text-xs font-semibold text-[var(--primary)] disabled:opacity-50"
            >
              {generating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{generating ? 'Generating...' : 'Generate Metadata'}</span>
            </button>

            <button
              type="button"
              disabled={embedding || generating || !title.trim()}
              onClick={() => void handleEmbed()}
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-[var(--primary-container)] hover:bg-[var(--brand-emerald-bright)] px-3.5 py-1.5 text-xs font-semibold text-[var(--on-primary-container)] disabled:opacity-50"
            >
              {embedding ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileCheck2 className="w-3.5 h-3.5" />
              )}
              <span>{embedding ? 'Embedding...' : 'Embed into MP4'}</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4 items-start">
        {/* Video Selector List */}
        <div className="rounded-[10px] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] divide-y divide-[var(--outline-variant)]/50 max-h-[75vh] overflow-y-auto">
          {videos.map((v) => {
            const active = activeVideo?.id === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => onSelectVideo(v.id)}
                className={`w-full text-left p-3 transition-colors flex items-center justify-between gap-2 ${
                  active ? 'bg-[var(--surface-container-high)]' : 'hover:bg-[var(--surface-container)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--on-surface)] truncate">
                    {v.stockMetadata?.title || v.title}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--on-surface-variant)]">
                    {v.aspectRatio} · {v.resolution} · {v.durationSec}s
                  </div>
                </div>
                {v.stockMetadata?.embeddedInMp4 ? (
                  <CheckCircle2 className="w-4 h-4 text-[var(--primary)] shrink-0" />
                ) : v.stockMetadata ? (
                  <Tag className="w-3.5 h-3.5 text-[var(--icon-purple)] shrink-0" />
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Metadata Editor & Preview */}
        {activeVideo && (
          <div className="rounded-[10px] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-4 items-start">
              <div className="space-y-2">
                <div className="rounded-[8px] overflow-hidden border border-[var(--outline-variant)] bg-black aspect-video">
                  <video
                    key={activeVideo.id}
                    src={activeVideo.streamUrl}
                    controls
                    loop
                    playsInline
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-[var(--on-surface-variant)]">
                    {activeVideo.stockMetadata?.embeddedInMp4 ? (
                      <span className="text-[var(--primary)] font-semibold">Embedded in MP4</span>
                    ) : (
                      'Not embedded yet'
                    )}
                  </span>
                  <a
                    href={activeVideo.downloadUrl}
                    className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--outline-variant)] bg-[var(--surface-container)] hover:bg-[var(--surface-container-high)] px-2.5 py-1 text-xs font-medium text-[var(--on-surface)]"
                  >
                    <Download className="w-3.5 h-3.5 text-[var(--primary)]" />
                    <span>MP4</span>
                  </a>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--on-surface-variant)] mb-1">
                    Title
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Commercial Adobe Stock title"
                    className="w-full rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-2 text-xs text-[var(--on-surface)] focus:border-[var(--primary)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--on-surface-variant)] mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-2 text-xs text-[var(--on-surface)] focus:border-[var(--primary)] focus:outline-none"
                  >
                    {ADOBE_STOCK_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--on-surface-variant)] mb-1">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-2 text-xs text-[var(--on-surface)] focus:border-[var(--primary)] focus:outline-none resize-none"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t border-[var(--outline-variant)]/60 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--on-surface)]">
                  Keywords ({parsedKeywords.length}/49)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={parsedKeywords.length === 0}
                    onClick={() => void copyTags()}
                    className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--outline-variant)] bg-[var(--surface-container)] hover:bg-[var(--surface-container-high)] px-2.5 py-1 text-[11px] font-medium text-[var(--on-surface)] disabled:opacity-40"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copied === 'tags' ? 'Copied' : 'Copy Tags'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={parsedKeywords.length === 0}
                    onClick={() => void copyCsv()}
                    className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--outline-variant)] bg-[var(--surface-container)] hover:bg-[var(--surface-container-high)] px-2.5 py-1 text-[11px] font-medium text-[var(--on-surface)] disabled:opacity-40"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copied === 'csv' ? 'Copied' : 'Copy CSV'}</span>
                  </button>
                </div>
              </div>

              <textarea
                rows={3}
                value={keywordsText}
                onChange={(e) => setKeywordsText(e.target.value)}
                placeholder="Comma-separated Adobe Stock keywords..."
                className="w-full rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-2 text-xs font-mono text-[var(--on-surface)] focus:border-[var(--primary)] focus:outline-none"
              />
            </div>

            {error && (
              <div className="rounded-[8px] border border-[var(--error)]/40 bg-[var(--error-container)]/40 px-3 py-2 text-xs text-[var(--error)]">
                {error}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
