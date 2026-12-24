'use client';

import React, { useRef, useState } from 'react';
import { X, Download, Copy, Check, Link2, FileJson, Upload, Package } from 'lucide-react';
import { BrandPaletteKit, ShaderPreset, StackModule } from '../types/shader';
import { encodeStackToHash, generateCssSnippet, generateGlslBundle } from '../engine/codeExport';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  stack: StackModule[];
  customPresets: ShaderPreset[];
  brandKits: BrandPaletteKit[];
  onExportPng: (opts?: { scale4k?: boolean; transparent?: boolean }) => void;
  onOpenBatch: () => void;
  onImportJson: (payload: {
    stack?: Omit<StackModule, 'id'>[];
    customPresets?: ShaderPreset[];
    brandKits?: BrandPaletteKit[];
  }) => void;
  onToast: (msg: string) => void;
}

export function ExportModal({
  open,
  onClose,
  stack,
  customPresets,
  brandKits,
  onExportPng,
  onOpenBatch,
  onImportJson,
  onToast,
}: ExportModalProps) {
  const [tab, setTab] = useState<'export' | 'code' | 'project'>('export');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const cssCode = generateCssSnippet(stack);
  const glslCode = generateGlslBundle(stack);

  const handleCopy = (key: string, text: string, label: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      onToast(`Copied ${label}`);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }).catch(() => {
      onToast('Clipboard unavailable');
    });
  };

  const handleCopyShareLink = () => {
    const hash = encodeStackToHash(stack);
    if (!hash) {
      onToast('Could not encode share link');
      return;
    }
    const url = `${window.location.origin}${window.location.pathname}#s=${hash}`;
    handleCopy('link', url, 'shareable link');
  };

  const downloadJson = (data: unknown, filename: string) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleExportStackJson = () => {
    downloadJson(
      { version: 1, stack: stack.map(({ type, enabled, locked, params }) => ({ type, enabled, locked, params })) },
      `mcustock-bg-stack-${Date.now().toString(36)}.json`
    );
    onToast('Exported shader stack JSON');
  };

  const handleExportBackup = () => {
    downloadJson(
      { version: 1, customPresets, brandKits },
      `mcustock-bg-library-backup-${new Date().toISOString().slice(0, 10)}.json`
    );
    onToast('Downloaded full library backup');
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed.stack) || Array.isArray(parsed.customPresets) || Array.isArray(parsed.brandKits)) {
        onImportJson(parsed);
        onClose();
      } else {
        onToast('Invalid Background Generator JSON file');
      }
    } catch {
      onToast('Could not parse JSON file');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-lg bg-[var(--s-surface-low)] border border-[var(--s-outline-variant)] shadow-2xl flex flex-col overflow-hidden select-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[var(--s-outline-variant)] flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--s-on-surface)]">Export &amp; Project</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[var(--s-surface-high)] text-[var(--s-on-surface-variant)] hover:text-[var(--s-on-surface)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 border-b border-[var(--s-outline-variant)] flex items-center gap-5">
          {([
            ['export', 'Images & Batch'],
            ['code', 'CSS / GLSL Code'],
            ['project', 'JSON & Share'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`py-2.5 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
                tab === id
                  ? 'text-[var(--s-on-surface)] border-[var(--primary)]'
                  : 'text-[var(--s-on-surface-variant)] border-transparent hover:text-[var(--s-on-surface)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-5 flex flex-col gap-3">
          {tab === 'export' && (
            <>
              <button
                type="button"
                onClick={() => { onExportPng({ scale4k: true }); onClose(); }}
                className="w-full flex items-center justify-between p-3.5 rounded-md bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] border border-[var(--s-outline-variant)] cursor-pointer text-left"
              >
                <div>
                  <div className="text-xs font-semibold text-[var(--s-on-surface)]">4K Ultra-HD PNG</div>
                  <div className="text-[11px] text-[var(--s-on-surface-variant)]">Print-ready high resolution snapshot of current frame</div>
                </div>
                <Download className="w-4 h-4 text-[var(--s-on-surface-variant)]" />
              </button>

              <button
                type="button"
                onClick={() => { onExportPng({ transparent: true }); onClose(); }}
                className="w-full flex items-center justify-between p-3.5 rounded-md bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] border border-[var(--s-outline-variant)] cursor-pointer text-left"
              >
                <div>
                  <div className="text-xs font-semibold text-[var(--s-on-surface)]">Transparent Alpha PNG</div>
                  <div className="text-[11px] text-[var(--s-on-surface-variant)]">Clear canvas background (ideal with Mask &amp; Text layers)</div>
                </div>
                <Download className="w-4 h-4 text-[var(--s-on-surface-variant)]" />
              </button>

              <button
                type="button"
                onClick={() => { onClose(); onOpenBatch(); }}
                className="w-full flex items-center justify-between p-3.5 rounded-md bg-[var(--primary)] hover:opacity-90 text-[var(--s-on-accent)] cursor-pointer text-left"
              >
                <div>
                  <div className="text-xs font-semibold">Batch Generator (ZIP)</div>
                  <div className="text-[11px] opacity-80">Create 4–16 unique variations and download as one ZIP</div>
                </div>
                <Package className="w-4 h-4" />
              </button>
            </>
          )}

          {tab === 'code' && (
            <>
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[var(--s-on-surface-variant)]">CSS Gradient Approximation</span>
                  <button
                    type="button"
                    onClick={() => handleCopy('css', cssCode, 'CSS snippet')}
                    className="flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] border border-[var(--s-outline-variant)] text-[10px] text-[var(--s-on-surface)] cursor-pointer"
                  >
                    {copiedKey === 'css' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'css' ? 'Copied' : 'Copy CSS'}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-md bg-[var(--s-surface-lowest)] border border-[var(--s-outline-variant)] text-[11px] font-mono text-[var(--s-on-surface)] overflow-x-auto whitespace-pre-wrap">
                  {cssCode}
                </pre>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[var(--s-on-surface-variant)]">GLSL WebGL2 Shader Stack ({stack.filter((m) => m.enabled).length} passes)</span>
                  <button
                    type="button"
                    onClick={() => handleCopy('glsl', glslCode, 'GLSL bundle')}
                    className="flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] border border-[var(--s-outline-variant)] text-[10px] text-[var(--s-on-surface)] cursor-pointer"
                  >
                    {copiedKey === 'glsl' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'glsl' ? 'Copied' : 'Copy GLSL'}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-md bg-[var(--s-surface-lowest)] border border-[var(--s-outline-variant)] text-[10px] font-mono text-[var(--s-on-surface-variant)] max-h-40 overflow-y-auto whitespace-pre-wrap">
                  {glslCode.slice(0, 1200)}
                  {glslCode.length > 1200 ? '\n… (full shader stack copied on click)' : ''}
                </pre>
              </div>
            </>
          )}

          {tab === 'project' && (
            <>
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="w-full flex items-center justify-between p-3.5 rounded-md bg-[var(--primary)] hover:opacity-90 text-[var(--s-on-accent)] cursor-pointer text-left"
              >
                <div>
                  <div className="text-xs font-semibold">Copy Shareable Link</div>
                  <div className="text-[11px] opacity-80">Anyone opening the URL loads this exact shader stack</div>
                </div>
                {copiedKey === 'link' ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleExportStackJson}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-md bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] border border-[var(--s-outline-variant)] text-xs font-medium text-[var(--s-on-surface)] cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  <span>Export Stack JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-md bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] border border-[var(--s-outline-variant)] text-xs font-medium text-[var(--s-on-surface)] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import JSON</span>
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={handleFileImport}
                />
              </div>

              <button
                type="button"
                onClick={handleExportBackup}
                className="w-full flex items-center justify-between p-3 rounded-md bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] border border-[var(--s-outline-variant)] cursor-pointer text-left"
              >
                <div>
                  <div className="text-xs font-medium text-[var(--s-on-surface)]">Backup Library &amp; Brand Kits</div>
                  <div className="text-[11px] text-[var(--s-on-surface-variant)]">
                    {customPresets.length} saved presets · {brandKits.length} brand color kits
                  </div>
                </div>
                <Download className="w-3.5 h-3.5 text-[var(--s-on-surface-variant)]" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
