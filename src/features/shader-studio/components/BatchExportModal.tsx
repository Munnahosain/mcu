'use client';

import { useEffect, useState } from 'react';
import JSZip from 'jszip';
import { X, RefreshCw, Download, Loader2, Package } from 'lucide-react';
import { MediaAsset, StackModule } from '../types/shader';
import { randomizeStack } from '../engine/randomize';
import { renderSnapshotDataUrl, WebGLShaderEngine } from '../engine/webglEngine';

interface BatchExportModalProps {
  open: boolean;
  onClose: () => void;
  baseStack: StackModule[];
  mediaAssets: MediaAsset[];
  ratio: string;
  onToast: (msg: string) => void;
}

const RES_OPTIONS = [
  { id: '720p', label: 'HD · 1280×720', w: 1280, h: 720 },
  { id: '1080p', label: 'FHD · 1920×1080', w: 1920, h: 1080 },
  { id: '4k', label: '4K · 3840×2160', w: 3840, h: 2160 },
];

export function BatchExportModal({
  open,
  onClose,
  baseStack,
  mediaAssets,
  ratio,
  onToast,
}: BatchExportModalProps) {
  const [count, setCount] = useState<number>(8);
  const [resId, setResId] = useState<string>('1080p');
  const [items, setItems] = useState<{ stack: StackModule[]; thumb: string | null }[]>([]);
  const [generating, setGenerating] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [progress, setProgress] = useState(0);

  const regenerate = () => {
    setGenerating(true);
    window.setTimeout(() => {
      const generated: { stack: StackModule[]; thumb: string | null }[] = [];
      for (let i = 0; i < count; i++) {
        const stack = randomizeStack(baseStack, 0.72 + (i % 4) * 0.08);
        const thumb = renderSnapshotDataUrl(stack, mediaAssets, 320, 180, 1.2 + i * 0.65, 10);
        generated.push({ stack, thumb });
      }
      setItems(generated);
      setGenerating(false);
    }, 30);
  };

  useEffect(() => {
    if (open) {
      regenerate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, count]);

  if (!open) return null;

  const getExportDims = () => {
    const base = RES_OPTIONS.find((r) => r.id === resId) ?? RES_OPTIONS[1];
    if (ratio === '1:1') return { w: base.h, h: base.h };
    if (ratio === '4:5') return { w: Math.round(base.h * 0.8), h: base.h };
    if (ratio === '9:16') return { w: base.h, h: base.w };
    if (ratio === '4:3') return { w: Math.round(base.h * (4 / 3)), h: base.h };
    if (ratio === '21:9') return { w: base.w, h: Math.round(base.w * (9 / 21)) };
    return { w: base.w, h: base.h };
  };

  const handleDownloadZip = async () => {
    if (items.length === 0 || zipping) return;
    setZipping(true);
    setProgress(0);
    const { w, h } = getExportDims();
    const offCanvas = document.createElement('canvas');
    let engine: WebGLShaderEngine | null = null;
    try {
      engine = new WebGLShaderEngine(offCanvas);
      const zip = new JSZip();

      for (let i = 0; i < items.length; i++) {
        engine.render(items[i].stack, mediaAssets, w, h, 1.2 + i * 0.65, 10);
        const blob = await new Promise<Blob | null>((resolve) =>
          offCanvas.toBlob(resolve, 'image/png')
        );
        if (blob) {
          const num = String(i + 1).padStart(2, '0');
          zip.file(`mcustock-bg-variant-${num}-${w}x${h}.png`, blob);
        }
        setProgress(Math.round(((i + 1) / items.length) * 90));
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' }, (meta) => {
        setProgress(90 + Math.round(meta.percent * 0.1));
      });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mcustock-bg-batch-${items.length}x-${w}x${h}.zip`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      onToast(`Exported ${items.length} unique PNGs as ZIP`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Batch ZIP export failed');
    } finally {
      engine?.dispose();
      setZipping(false);
      setProgress(0);
    }
  };

  const dims = getExportDims();

  return (
    <div
      className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] rounded-lg bg-[var(--s-surface-low)] border border-[var(--s-outline-variant)] shadow-2xl flex flex-col overflow-hidden select-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[var(--s-outline-variant)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-[var(--primary)]" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--s-on-surface)]">Batch Generator &amp; ZIP Export</h2>
              <p className="text-[11px] text-[var(--s-on-surface-variant)]">
                Generate unique backgrounds respecting locked layers · {dims.w}×{dims.h}px each
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="studio-select !py-1 !text-[11px]"
              aria-label="Variant count"
            >
              <option value={4}>4 variants</option>
              <option value={8}>8 variants</option>
              <option value={12}>12 variants</option>
              <option value={16}>16 variants</option>
            </select>

            <select
              value={resId}
              onChange={(e) => setResId(e.target.value)}
              className="studio-select !py-1 !text-[11px]"
              aria-label="Export resolution"
            >
              {RES_OPTIONS.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={regenerate}
              disabled={generating || zipping}
              className="studio-hbtn !py-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
              <span>Shuffle</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={zipping || generating || items.length === 0}
              className="studio-btn-primary !py-1.5 !px-3 cursor-pointer disabled:opacity-60"
            >
              {zipping ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span className="font-mono tabular-nums">{progress}%</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>Download ZIP</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded hover:bg-[var(--s-surface-high)] text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {generating ? (
            <div className="h-60 flex items-center justify-center text-xs text-[var(--s-on-surface-variant)] gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Rendering unique batch previews…</span>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-md overflow-hidden border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)]"
                >
                  <div className="aspect-video w-full bg-[var(--s-surface-container)]">
                    {item.thumb && (
                      <img src={item.thumb} alt={`Variant ${idx + 1}`} className="w-full h-full object-cover" />
                    )}
                  </div>
                  <div className="px-2 py-1 text-[10px] font-mono text-[var(--s-on-surface-variant)] flex justify-between">
                    <span>#{String(idx + 1).padStart(2, '0')}</span>
                    <span>PNG</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
