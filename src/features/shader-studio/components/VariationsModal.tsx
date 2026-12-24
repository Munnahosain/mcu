'use client';

import { useEffect, useState } from 'react';
import { X, RefreshCw, Download, Check } from 'lucide-react';
import { MediaAsset, StackModule } from '../types/shader';
import { generateVariations } from '../engine/randomize';
import { renderSnapshotDataUrl } from '../engine/webglEngine';

interface VariationsModalProps {
  open: boolean;
  onClose: () => void;
  baseStack: StackModule[];
  mediaAssets: MediaAsset[];
  exportWidth: number;
  exportHeight: number;
  onApplyVariation: (stack: StackModule[]) => void;
}

interface VariationItem {
  id: string;
  stack: StackModule[];
  previewUrl: string | null;
}

export function VariationsModal({
  open,
  onClose,
  baseStack,
  mediaAssets,
  exportWidth,
  exportHeight,
  onApplyVariation,
}: VariationsModalProps) {
  const [items, setItems] = useState<VariationItem[]>([]);
  const [generating, setGenerating] = useState(false);

  const buildBatch = () => {
    setGenerating(true);
    const stacks = generateVariations(baseStack, 6);
    const next: VariationItem[] = stacks.map((stack, i) => ({
      id: `var_${Date.now()}_${i}`,
      stack,
      previewUrl: renderSnapshotDataUrl(stack, mediaAssets, 480, 270, 1.4 + i * 0.8, 10),
    }));
    setItems(next);
    setGenerating(false);
  };

  useEffect(() => {
    if (open) {
      const t = window.setTimeout(buildBatch, 20);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const handleDownload = (item: VariationItem, idx: number) => {
    const hiRes = renderSnapshotDataUrl(
      item.stack,
      mediaAssets,
      Math.min(exportWidth, 1920),
      Math.min(exportHeight, 1080),
      1.4 + idx * 0.8,
      10
    );
    if (!hiRes) return;
    const a = document.createElement('a');
    a.href = hiRes;
    a.download = `mcustock-bg-variation-${idx + 1}-${Date.now()}.jpg`;
    a.click();
  };

  return (
    <div
      className="fixed inset-0 z-[110] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] rounded-lg bg-[var(--s-surface-low)] border border-[var(--s-outline-variant)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[var(--s-outline-variant)] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--s-on-surface)]">
              Variations
            </h2>
            <p className="text-xs text-[var(--s-on-surface-variant)] mt-0.5">
              6 unique randomized editions of your current stack.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={buildBatch}
              disabled={generating}
              className="studio-btn-primary !py-1.5 !px-3 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${generating ? 'animate-spin' : ''}`} />
              <span>Regenerate</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md hover:bg-[var(--s-surface-high)] text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className="group flex flex-col gap-2"
            >
              <div
                className="relative aspect-[16/9] rounded-md overflow-hidden bg-black ring-1 ring-[var(--s-outline-variant)] group-hover:ring-[var(--primary)] transition-all cursor-pointer"
                onClick={() => {
                  onApplyVariation(item.stack);
                  onClose();
                }}
              >
                {item.previewUrl && (
                  <img
                    src={item.previewUrl}
                    alt={`Variation ${idx + 1}`}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                )}
              </div>
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="text-xs text-[var(--s-on-surface-variant)] tabular-nums">
                  #{idx + 1}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleDownload(item, idx)}
                    title="Download"
                    className="p-1 rounded hover:bg-[var(--s-surface-high)] text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onApplyVariation(item.stack);
                      onClose();
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--primary)] hover:opacity-90 text-[var(--s-on-accent)] text-[11px] font-medium cursor-pointer"
                  >
                    <Check className="w-3 h-3" />
                    <span>Apply</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
