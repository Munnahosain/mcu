"use client";

import NextImage from "next/image";
import { useState, useRef, useEffect } from "react";
import { RefreshCw, UploadCloud } from "@/components/ui/icon-compat";
import { motion, AnimatePresence } from "framer-motion";
import StudioWorkspace from "@/components/studio/StudioWorkspace";

import { itemId, payForDownload } from "@/lib/feature-credits";
import { usePersistentState } from "@/lib/usePersistentState";
import { robotJob, watchRobotFiles } from "@/lib/robot";
import { deleteOfflineBgModel, formatModelBytes, inspectOfflineBgModel, prepareOfflineBgModel, removeBgOffline, supportsOfflineBgModel } from "@/lib/offline-background-remover";

const BG_REMOVER_IMAGES_KEY = "mcustock_bg_remover_images";

interface BgImage {
  id: string;
  file: File;
  preview: string;
  resultBlob?: Blob;
  resultPreview?: string;
  status: "pending" | "processing" | "done" | "error";
  error?: string;
  ms?: number;
  resultWidth?: number;
  resultHeight?: number;
  startedAt?: number;
}

type CutoutFormat = "png" | "webp" | "jpg";
const FORMAT_MIME: Record<CutoutFormat, string> = { png: "image/png", webp: "image/webp", jpg: "image/jpeg" };
function formatSize(bytes: number) {
  return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

async function convertCutout(blob: Blob, format: CutoutFormat): Promise<Blob> {
  if (format === "png") return blob;
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not convert the cutout.");
    if (format === "jpg") { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.drawImage(bitmap, 0, 0);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((out) => out ? resolve(out) : reject(new Error("Could not convert the cutout.")), FORMAT_MIME[format], 0.92));
  } finally { bitmap.close(); }
}

export default function BackgroundRemoverPage() {
  const [images, setImages, restored] = usePersistentState<BgImage[]>(BG_REMOVER_IMAGES_KEY, [], {
    serialize: (current) => current.map((image) => ({ ...image, preview: "", resultPreview: undefined })),
    deserialize: (saved) => Array.isArray(saved)
      ? (saved as Omit<BgImage, "preview" | "resultPreview">[]).map((image) => ({
          ...image,
          preview: URL.createObjectURL(image.file),
          resultPreview: image.resultBlob ? URL.createObjectURL(image.resultBlob) : undefined,
          status: image.status === "processing" ? "pending" : image.status,
        }))
      : [],
  });
  const [isDragging, setIsDragging] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "compare">("grid");
  const [cutoutFormat, setCutoutFormat] = useState<CutoutFormat>("png");
  const [isProcessing, setIsProcessing] = useState(false);
  const [offlineModelReady, setOfflineModelReady] = useState(false);
  const [offlineModelBytes, setOfflineModelBytes] = useState(0);
  const [modelDownloadProgress, setModelDownloadProgress] = useState(0);
  const [modelProgressLabel, setModelProgressLabel] = useState("");
  const [modelError, setModelError] = useState("");
  const [isDownloadingModel, setIsDownloadingModel] = useState(false);
  const [modelChecked, setModelChecked] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isProcessing) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [isProcessing]);

  useEffect(() => {
    let cancelled = false;
    void inspectOfflineBgModel().then((status) => {
      if (!cancelled) { setOfflineModelReady(status.ready); setOfflineModelBytes(status.bytes); setModelChecked(true); }
    });
    return () => { cancelled = true; };
  }, []);

  const downloadOfflineModel = async () => {
    setIsDownloadingModel(true); setModelError(""); setModelDownloadProgress(0);
    try {
      await prepareOfflineBgModel((progress) => {
        if (typeof progress.progress === "number") setModelDownloadProgress(Math.max(0, Math.min(100, progress.progress)));
        else if (progress.loaded && progress.total) setModelDownloadProgress(Math.round(progress.loaded / progress.total * 100));
        if (progress.file) setModelProgressLabel(progress.file);
      });
      const status = await inspectOfflineBgModel();
      setOfflineModelReady(status.ready); setOfflineModelBytes(status.bytes); setModelDownloadProgress(100);
    } catch (error) {
      setModelError(error instanceof Error ? error.message : "Could not download the offline model.");
      const status = await inspectOfflineBgModel();
      setOfflineModelReady(status.ready); setOfflineModelBytes(status.bytes);
    } finally { setIsDownloadingModel(false); }
  };

  const removeDownloadedModel = async () => {
    await deleteOfflineBgModel();
    setOfflineModelReady(false); setOfflineModelBytes(0);
  };

  const handleFiles = (files: FileList | File[] | null) => {
    if (!files) return;
    const newImages = Array.from(files)
      .filter((f) => f.type.startsWith("image/"))
      .map((file) => ({
        id: crypto.randomUUID(),
        file,
        preview: URL.createObjectURL(file),
        status: "pending" as const,
      }));
    setImages((prev) => [...prev, ...newImages]);
  };

  // Pictures dropped on the robot, once the saved list is back so it does not replace them.
  const takeFiles = useRef(handleFiles);
  useEffect(() => { takeFiles.current = handleFiles; });
  useEffect(() => (restored ? watchRobotFiles("background", (files) => takeFiles.current(files)) : undefined), [restored]);

  const processImages = async (onlyId?: string) => {
    const pendingImages = images.filter((img) => (img.status === "pending" || img.status === "error") && (!onlyId || img.id === onlyId));
    if (!pendingImages.length) return;

    setIsProcessing(true);
    const done = robotJob();
    let failed = false;

    for (const img of pendingImages) {
      setImages((prev) =>
        prev.map((i) => (i.id === img.id ? { ...i, status: "processing", startedAt: Date.now() } : i))
      );

      const startedAt = performance.now();
      try {
        setImages((prev) => prev.map((i) => i.id === img.id ? { ...i, generationProgress: "Running local model on this device…" } : i));
        const blob = await removeBgOffline(img.file, (progress) => {
          if (typeof progress.progress === "number") setModelDownloadProgress(Math.max(0, Math.min(100, progress.progress)));
        });
        const objectUrl = URL.createObjectURL(blob);
        const dims = await createImageBitmap(blob).then((b) => { const d = { w: b.width, h: b.height }; b.close(); return d; }).catch(() => undefined);
        setImages((prev) => prev.map((i) => i.id === img.id ? { ...i, status: "done", resultBlob: blob, resultPreview: objectUrl, ms: performance.now() - startedAt, resultWidth: dims?.w, resultHeight: dims?.h } : i));
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : "Failed to remove background";
        failed = true;
        console.error("Remove BG error for", img.file.name, err);
        setImages((prev) =>
          prev.map((i) =>
            i.id === img.id ? { ...i, status: "error", error: errMsg } : i
          )
        );
      }
    }

    setIsProcessing(false);
    done(!failed);
  };

  const downloadId = (img: BgImage) => itemId(img.file.name, img.file.size, img.file.lastModified);

  /** Writes one cutout to disk. Credits are taken by the callers before this runs. */
  const saveImage = async (img: BgImage) => {
    if (!img.resultBlob && !img.resultPreview) return;
    let href = img.resultPreview || "";
    let temporary = "";
    try {
      if (cutoutFormat !== "png" && img.resultBlob) {
        temporary = URL.createObjectURL(await convertCutout(img.resultBlob, cutoutFormat));
        href = temporary;
      }
    } catch { /* fall back to the PNG cutout */ }
    const link = document.createElement("a");
    link.href = href;
    link.download = `no-bg-${img.file.name.replace(/\.[^/.]+$/, "")}.${temporary ? cutoutFormat : "png"}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (temporary) window.setTimeout(() => URL.revokeObjectURL(temporary), 4000);
  };

  const downloadImage = async (img: BgImage) => {
    if (await payForDownload("background_removal", [downloadId(img)])) await saveImage(img);
  };

  const downloadAll = async () => {
    const doneImages = images.filter((i) => i.status === "done" && i.resultPreview);
    if (!doneImages.length || !(await payForDownload("background_removal", doneImages.map(downloadId)))) return;
    for (const img of doneImages) await saveImage(img);
  };

  const doneCount = images.filter((i) => i.status === "done").length;
  const pendingCount = images.filter((i) => i.status === "pending" || i.status === "error").length;
  const canProcess = !isProcessing && offlineModelReady && pendingCount > 0;

  const modelCard = modelChecked && !offlineModelReady ? (
    <div className="studio-well mx-auto w-full max-w-[520px] space-y-3 p-5" role="region" aria-label="Download the background model">
      <div>
        <p className="text-[15px] font-semibold text-[var(--s-on-surface)]">Download the model to start</p>
        <p className="mt-1 text-[13px] text-[var(--s-on-surface-variant)]">One-time download (about 45–115 MB). After this, images are processed on your device with no limit.</p>
      </div>
      {isDownloadingModel ? (
        <div>
          <div className="mb-1 flex justify-between text-[12px] text-[var(--s-on-surface-variant)]"><span className="truncate pr-2">{modelProgressLabel || "Downloading model and preparing the local engine…"}</span><span className="studio-mono">{modelDownloadProgress}%</span></div>
          <div className="studio-meter"><span style={{ width: `${modelDownloadProgress}%` }} /></div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="studio-btn-primary" onClick={downloadOfflineModel} disabled={!supportsOfflineBgModel()}>Download model</button>
          {offlineModelBytes > 0 && <button type="button" className="studio-hbtn" onClick={removeDownloadedModel}>Delete partial ({formatModelBytes(offlineModelBytes)})</button>}
        </div>
      )}
      {modelError && <p role="alert" className="text-xs text-red-500">{modelError}</p>}
      <details className="text-[12px] text-[var(--s-on-surface-variant)]">
        <summary className="cursor-pointer select-none">Model details</summary>
        <p className="mt-2">Models: BiRefNet (MIT) on GPU, IS-Net (Apache-2.0) on CPU. Images never leave this device. Each cutout you save uses 1 credit. <a href="/THIRD_PARTY_NOTICES.md" target="_blank" rel="noreferrer" className="underline">Licensing details</a>.</p>
      </details>
    </div>
  ) : null;

  return (
    <StudioWorkspace
      canvasClassName={images.length === 0 ? "studio-empty-canvas" : ""}
      badge={<span className="studio-chip">{images.length} {images.length === 1 ? "image" : "images"}</span>}
      centerActions={
        <>
          <button type="button" className="studio-btn-primary !h-8 !px-3 !py-1" onClick={() => void processImages()} disabled={!canProcess}>
            {isProcessing ? "Processing..." : "Remove BG"}
          </button>
          <button type="button" className="studio-hbtn" onClick={() => setImages([])} disabled={isProcessing || images.length === 0}>
            Clear All
          </button>
          <button type="button" className="studio-hbtn" data-active={viewMode === "compare"} aria-pressed={viewMode === "compare"} onClick={() => setViewMode((m) => m === "grid" ? "compare" : "grid")} title="Show original next to the cutout">
            {viewMode === "compare" ? "Compare" : "Grid"}
          </button>
        </>
      }
      exportOptions={[{ label: "Download All", onClick: downloadAll }]}
      exportDisabled={doneCount === 0}
      hudLeft={
        <>
          <span className="studio-chip studio-mono">{images.length} Images · {doneCount} Done · {pendingCount} Pending</span>
        </>
      }
      inspectorChip="BG Remover"
      inspector={
        <div className="studio-legacy space-y-6 p-4">
          <section className="space-y-2">
            <span className="studio-section-title block">Output</span>
            <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Cutout format">
              {(["png", "webp", "jpg"] as const).map((fmt) => (
                <button key={fmt} type="button" role="radio" aria-checked={cutoutFormat === fmt} className="studio-row-btn uppercase" data-active={cutoutFormat === fmt} onClick={() => setCutoutFormat(fmt)}>{fmt}</button>
              ))}
            </div>
            {cutoutFormat === "jpg" && <p className="text-[13px] text-[var(--s-on-surface-variant)]">JPG saves on white.</p>}
            <div className="studio-well space-y-1.5 p-3 text-[12px]">
              <div className="flex justify-between"><span className="text-[var(--s-on-surface-variant)]">Cutouts Ready</span><span className="studio-mono text-[var(--primary)]">{doneCount} Files</span></div>
            </div>
          </section>
        </div>
      }
      canvas={
        <div className={`min-h-[calc(100dvh-170px)] w-full ${images.length === 0 ? "" : "max-w-[1100px] space-y-4"} max-lg:min-h-0`}>
          {modelCard}
          {images.length === 0 ? (
            <div
              className="studio-empty-preview flex min-h-[min(62vh,560px)] w-full cursor-pointer flex-col items-center justify-center p-8 text-center"
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => { e.preventDefault(); setIsDragging(false); handleFiles(e.dataTransfer.files); }}
              onClick={() => fileInputRef.current?.click()}
              data-dragging={isDragging}
            >
              <input ref={fileInputRef} type="file" className="hidden" multiple accept="image/*" onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} />
              <UploadCloud className="mb-3 h-9 w-9 text-primary" />
              <p className="text-sm font-semibold text-[var(--s-on-surface)]">Upload or drop images</p>
              <p className="mt-1 text-xs text-[var(--s-on-surface-variant)]">PNG · WebP · JPG</p>
            </div>
          ) : <>
          <div
            className={`flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-[10px] border border-dashed px-4 py-3 transition-colors ${isDragging ? "border-[var(--primary)] bg-[var(--s-surface-high)]" : "border-[var(--s-outline-variant)] bg-[var(--s-surface-low)]"}`}
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => { e.preventDefault(); setIsDragging(false); handleFiles(e.dataTransfer.files); }}
            onClick={() => fileInputRef.current?.click()}
          >
            <input ref={fileInputRef} type="file" className="hidden" multiple accept="image/*" onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} />
            <div>
              <p className="text-[13px] font-medium text-[var(--s-on-surface)]">Drop images or upload</p>
              <p className="studio-mono text-[13px] text-[var(--s-on-surface-variant)]">PNG · WEBP · JPG</p>
            </div>
            <button type="button" className="studio-hbtn" onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}>Upload Images</button>
          </div>

          {
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <AnimatePresence>
                {images.map((img) => (
                  <motion.div
                    layout
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    key={img.id}
                    className="overflow-hidden rounded-[10px] border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)]"
                  >
                    <div className="relative aspect-square w-full bg-[repeating-conic-gradient(var(--s-surface-high)_0%_25%,transparent_0%_50%)] [background-size:20px_20px]">
                      <span className="studio-chip studio-mono absolute left-2 top-2 z-10 !text-[12px] uppercase">{img.status === "done" ? "Done" : img.status === "processing" ? "Processing" : img.status === "error" ? "Error" : "Pending"}</span>
                      {viewMode === "compare" && img.resultPreview ? (
                        <div className="absolute inset-0 grid grid-cols-2">
                          <div className="relative border-r border-[var(--s-outline-variant)] bg-[var(--s-surface-low)]">
                            <span className="studio-chip studio-mono absolute bottom-2 left-2 z-10 !text-[12px]">Original</span>
                            <NextImage src={img.preview} alt={`${img.file.name} original`} fill unoptimized className="object-contain p-2" />
                          </div>
                          <div className="relative">
                            <span className="studio-chip studio-mono absolute bottom-2 right-2 z-10 !text-[12px]">Cutout</span>
                            <NextImage src={img.resultPreview} alt={`${img.file.name} cutout`} fill unoptimized className="object-contain p-2" />
                          </div>
                        </div>
                      ) : (
                        <NextImage
                          src={img.resultPreview || img.preview}
                          alt={img.file.name}
                          fill
                          unoptimized
                          className={`object-contain p-3 ${img.status === "processing" ? "opacity-50" : ""}`}
                        />
                      )}
                      {img.status === "processing" && (
                        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 overflow-hidden" role="status" aria-live="polite">
                          <motion.div aria-hidden className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-[var(--primary)]/25 to-transparent" initial={{ x: "-100%" }} animate={{ x: "300%" }} transition={{ duration: 1.6, repeat: Infinity, ease: "linear" }} />
                          <RefreshCw className="relative h-6 w-6 animate-spin text-[var(--primary)]" />
                          <span className="studio-chip studio-mono relative !text-[12px]">Removing background · {img.startedAt ? Math.max(0, (now - img.startedAt) / 1000).toFixed(1) : "0.0"}s</span>
                        </div>
                      )}
                      {img.status === "error" && (
                        <div className="absolute inset-x-0 bottom-0 z-10 bg-[var(--s-surface-low)]/90 p-2 text-center text-[13px] text-[var(--s-on-surface)]">{img.error || "Failed"}</div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 p-3">
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-medium text-[var(--s-on-surface)]">{img.file.name}</p>
                        <p className="studio-mono truncate text-[12px] text-[var(--s-on-surface-variant)]">
                          {img.status === "done"
                            ? [img.resultWidth && img.resultHeight ? `${img.resultWidth}×${img.resultHeight}` : null, img.resultBlob ? formatSize(img.resultBlob.size) : null, img.ms ? `${(img.ms / 1000).toFixed(1)}s` : null].filter(Boolean).join(" · ")
                            : formatSize(img.file.size)}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button type="button" className="studio-hbtn" onClick={() => setImages((prev) => prev.filter((i) => i.id !== img.id))}>Remove</button>
                        {(img.status === "pending" || img.status === "error") && !isProcessing && offlineModelReady && (
                          <button type="button" className="studio-btn-primary !px-3 !py-1" onClick={() => void processImages(img.id)}>Process</button>
                        )}
                        {img.status === "done" && img.resultPreview && (
                          <button type="button" className="studio-btn-primary !px-3 !py-1" onClick={() => void downloadImage(img)}>Save {cutoutFormat.toUpperCase()}</button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          }
          </>}
        </div>
      }
    />
  );
}
