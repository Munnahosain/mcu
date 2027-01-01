"use client";

import { startTransition, useState, useRef, useEffect, useCallback } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  UploadCloud,
  Wrench,
  Pause,
  Play,
  X,
  Copy,
  RefreshCw,
  ImagePlus,
  Layers,
  Type,
  Pencil,
  Plus,
  Check,
  FileJson,
  Trash2,
} from "@/components/ui/icon-compat";
import { ensureAccessToken, getAuthUser, AuthUser } from "@/lib/auth";
import { AI_DEFAULT_MODELS, AI_PROVIDERS } from "@/lib/ai-models";
import PremiumSlider from "@/components/PremiumSlider";
import Switch from "@/components/ui/Switch";
import ThemedSelect from "@/components/ui/ThemedSelect";
import { StoredProviderKey, getActiveProvider, getProviderKeys, getProviderModels, syncProviderKeys } from "@/lib/ai-settings";
import { watchRobotFiles } from "@/lib/robot";
import { useGeneratorState, GeneratorImageFile } from "../GeneratorStateContext";
import { createVectorPreview, createVideoContactSheet, isVectorFile, isVideoFile, prepareImageForUpload } from "@/lib/client-image";
import { downloadText, downloadJson } from "@/lib/downloadHelper";
import { monotonicNow } from "@/lib/timing";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import StudioWorkspace from "@/components/studio/StudioWorkspace";
import ReferenceTemplateGenerator from "@/components/dashboard/ReferenceTemplateGenerator";

type ImageFile = GeneratorImageFile;
type ExportExtension = 'Default' | 'jpg' | 'jpeg' | 'png' | 'svg' | 'eps' | 'ai' | 'mp4';
const SETTINGS_KEY = 'mcustock_generator_settings';

type GeneratorSettings = {
  activeTab: 'Metadata' | 'Prompt';
  promptMode?: 'Normal' | 'Advanced';
  platform: string;
  titleLength: number;
  descriptionLength: number;
  keywordsCount: number;
  additionalKeywords: string;
  negativeTitleWords: string;
  negativeKeywords: string;
  autoCsvDownload: boolean;
  whiteBg: boolean;
  cameraParams: boolean;
  promptLength: number;
  usePrefix: boolean;
  prefixText: string;
  useSuffix: boolean;
  suffixText: string;
  useNegativePrompt: boolean;
  negativePromptText: string;
  batchMode: boolean;
  exportExtension: ExportExtension;
  renameFiles: boolean;
};

export default function GeneratorPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeTab, setActiveTab] = useState<"Metadata" | "Prompt">("Metadata");
  const [promptMode, setPromptMode] = useState<'Normal' | 'Advanced'>('Normal');
  const [platform, setPlatform] = useState("General");
  const [titleLength, setTitleLength] = useState(200);
  const [descriptionLength, setDescriptionLength] = useState(150);
  const [keywordsCount, setKeywordsCount] = useState(30);
  const [additionalKeywords, setAdditionalKeywords] = useState('');
  const [negativeTitleWords, setNegativeTitleWords] = useState('');
  const [negativeKeywords, setNegativeKeywords] = useState('');
  const [autoCsvDownload, setAutoCsvDownload] = useState(false);
  const [exportExtension, setExportExtension] = useState<ExportExtension>('Default');
  const [settingsHydrated, setSettingsHydrated] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const pauseRef = useRef(false);
  const autoExportRef = useRef(false);

  // Prompt States
  const [whiteBg, setWhiteBg] = useState(false);
  const [cameraParams, setCameraParams] = useState(false);
  const [promptLength, setPromptLength] = useState(600);
  const [usePrefix, setUsePrefix] = useState(false);
  const [prefixText, setPrefixText] = useState("");
  const [useSuffix, setUseSuffix] = useState(false);
  const [suffixText, setSuffixText] = useState("");
  const [useNegativePrompt, setUseNegativePrompt] = useState(false);
  const [negativePromptText, setNegativePromptText] = useState("");

  // API Keys
  const [activeProvider, setActiveProvider] = useState("Groq");
  const [apiKeys, setApiKeys] = useState<StoredProviderKey[]>([]);
  const [batchMode, setBatchMode] = useState(false);
  const [renameFiles, setRenameFiles] = useState(true);
  const [canManageFiles, setCanManageFiles] = useState(false);
  const [savingFileId, setSavingFileId] = useState<string | null>(null);
  const [isBulkEmbedding, setIsBulkEmbedding] = useState(false);
  const [bulkEmbedProgress, setBulkEmbedProgress] = useState(0);
  const fileLinksRef = useRef(new Map<string, Promise<string>>());
  const keysSyncRef = useRef<Promise<StoredProviderKey[]> | null>(null);
  const [keysLoaded, setKeysLoaded] = useState(false);
  const [limitNotice, setLimitNotice] = useState<string | null>(null);
  const [providerNotice, setProviderNotice] = useState<string | null>(null);
  const resumeTimerRef = useRef<number | null>(null);

  const platforms = ["General", "Adobe Stock", "Shutterstock", "FreePik", "Vecteezy", "Pond5"];
  const [selectedModels, setSelectedModels] = useState<Record<string, string>>(AI_DEFAULT_MODELS);
  const activeModel = selectedModels[activeProvider] ?? AI_DEFAULT_MODELS[activeProvider] ?? '';

  // Image Queue
  const { images, setImages, isGenerating, setIsGenerating } = useGeneratorState();
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState("");
  const [editingDescriptionId, setEditingDescriptionId] = useState<string | null>(null);
  const [descriptionDraft, setDescriptionDraft] = useState("");
  const [keywordDrafts, setKeywordDrafts] = useState<Record<string, string>>({});
  const [expandedKeywordCards, setExpandedKeywordCards] = useState<Record<string, boolean>>({});

  useEffect(() => {
    startTransition(() => {
      setUser(getAuthUser());
      setApiKeys(getProviderKeys());
      setSelectedModels(getProviderModels());
      setActiveProvider(getActiveProvider());
    });
    keysSyncRef.current = syncProviderKeys()
      .then((syncedKeys) => {
        startTransition(() => setApiKeys(syncedKeys));
        return syncedKeys;
      })
      .finally(() => startTransition(() => setKeysLoaded(true)));
  }, [setImages]);

  useEffect(() => {
    const syncAiSettings = () => startTransition(() => {
      setApiKeys(getProviderKeys());
      setActiveProvider(getActiveProvider());
      setSelectedModels(getProviderModels());
    });
    window.addEventListener("mcustock-ai-settings-changed", syncAiSettings);
    window.addEventListener("storage", syncAiSettings);
    return () => {
      window.removeEventListener("mcustock-ai-settings-changed", syncAiSettings);
      window.removeEventListener("storage", syncAiSettings);
    };
  }, []);

  useEffect(() => {
    startTransition(() => {
      try {
        const saved = localStorage.getItem(SETTINGS_KEY);
        if (saved) {
          const settings = JSON.parse(saved) as Partial<GeneratorSettings>;
        if (settings.activeTab === 'Metadata' || settings.activeTab === 'Prompt') setActiveTab(settings.activeTab);
        if (settings.promptMode === 'Normal' || settings.promptMode === 'Advanced') setPromptMode(settings.promptMode);
        if (typeof settings.platform === 'string') setPlatform(settings.platform);
        if (typeof settings.titleLength === 'number') setTitleLength(settings.titleLength);
        if (typeof settings.descriptionLength === 'number') setDescriptionLength(settings.descriptionLength);
        if (typeof settings.keywordsCount === 'number') setKeywordsCount(settings.keywordsCount);
        if (typeof settings.additionalKeywords === 'string') setAdditionalKeywords(settings.additionalKeywords);
        if (typeof settings.negativeTitleWords === 'string') setNegativeTitleWords(settings.negativeTitleWords);
        if (typeof settings.negativeKeywords === 'string') setNegativeKeywords(settings.negativeKeywords);
        if (typeof settings.autoCsvDownload === 'boolean') setAutoCsvDownload(settings.autoCsvDownload);
        if (typeof settings.whiteBg === 'boolean') setWhiteBg(settings.whiteBg);
        if (typeof settings.cameraParams === 'boolean') setCameraParams(settings.cameraParams);
        if (typeof settings.promptLength === 'number') setPromptLength(settings.promptLength);
        if (typeof settings.usePrefix === 'boolean') setUsePrefix(settings.usePrefix);
        if (typeof settings.prefixText === 'string') setPrefixText(settings.prefixText);
        if (typeof settings.useSuffix === 'boolean') setUseSuffix(settings.useSuffix);
        if (typeof settings.suffixText === 'string') setSuffixText(settings.suffixText);
        if (typeof settings.useNegativePrompt === 'boolean') setUseNegativePrompt(settings.useNegativePrompt);
        if (typeof settings.negativePromptText === 'string') setNegativePromptText(settings.negativePromptText);
        if (typeof settings.batchMode === 'boolean') setBatchMode(settings.batchMode);
        if (typeof settings.renameFiles === 'boolean') setRenameFiles(settings.renameFiles);
        if (['Default', 'jpg', 'jpeg', 'png', 'svg', 'eps', 'ai', 'mp4'].includes(settings.exportExtension || '')) {
          setExportExtension(settings.exportExtension as ExportExtension);
        }
        }
      } catch {
        localStorage.removeItem(SETTINGS_KEY);
      } finally {
        setSettingsHydrated(true);
      }
    });
  }, []);

  useEffect(() => {
    if (!settingsHydrated) return;
    const settings: GeneratorSettings = {
      activeTab, promptMode, platform, titleLength, descriptionLength, keywordsCount,
      additionalKeywords, negativeTitleWords, negativeKeywords, autoCsvDownload,
      whiteBg, cameraParams, promptLength, usePrefix, prefixText, useSuffix,
      suffixText, useNegativePrompt, negativePromptText, batchMode,
      exportExtension, renameFiles,
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settingsHydrated, activeTab, promptMode, platform, titleLength, descriptionLength, keywordsCount, additionalKeywords, negativeTitleWords, negativeKeywords, autoCsvDownload, whiteBg, cameraParams, promptLength, usePrefix, prefixText, useSuffix, suffixText, useNegativePrompt, negativePromptText, batchMode, exportExtension, renameFiles]);

  useEffect(() => {
    startTransition(() => setCanManageFiles(Boolean(window.mcustockDesktop?.linkFile)));
  }, []);

  const linkLocalFile = useCallback((id: string, file: File) => {
    const link = window.mcustockDesktop?.linkFile;
    if (!link) return Promise.reject(new Error('Desktop file access is unavailable.'));
    let pending = fileLinksRef.current.get(id);
    if (!pending) {
      pending = link(file).then((ref) => {
        setImages(prev => prev.map(item => item.id === id ? { ...item, desktopFileRef: ref } : item));
        return ref;
      });
      pending.catch(() => fileLinksRef.current.delete(id));
      fileLinksRef.current.set(id, pending);
    }
    return pending;
  }, [setImages]);

  // Once the desktop app has changed the file, its bytes have to be read again from disk.
  const readSourceFile = async (img: ImageFile) => {
    if (!img.fileOnDisk) return img.file;
    const read = window.mcustockDesktop?.readLinkedFile;
    if (!read || !img.desktopFileRef) throw new Error('Remove this file and add it again to regenerate it.');
    return new File([await read(img.desktopFileRef)], img.file.name, { type: img.file.type });
  };

  const findCompanionImage = (img: ImageFile) => {
    const nameOf = (item: ImageFile) => (item.originalName ?? item.file.name).toLowerCase();
    if (!/\.(eps|epsf|ai)$/.test(nameOf(img))) return undefined;
    const stem = (name: string) => name.replace(/\.[^.]+$/, '');
    return images.find(item => /\.(jpe?g|png|webp)$/.test(nameOf(item)) && stem(nameOf(item)) === stem(nameOf(img)));
  };

  /** Embeds and/or renames the original file in the desktop app, and returns what changed in the queue item. */
  const saveToLocalFile = async (img: ImageFile, metadata: NonNullable<ImageFile['metadata']>, thumbnail?: Blob) => {
    const desktop = window.mcustockDesktop;
    if (!desktop?.isDesktop) return { metadataEmbedStatus: 'unavailable' as const };
    try {
      let ref = img.desktopFileRef;
      let result: { embedded: boolean; renamed?: boolean; fileName: string };
      if (desktop.writeLinkedMetadata) {
        ref = ref || await linkLocalFile(img.id, img.file);
        result = await desktop.writeLinkedMetadata(ref, metadata, { embed: true, rename: renameFiles });
      } else {
        if (!desktop.writeMetadata) throw new Error('Desktop metadata writing is unavailable.');
        if (img.fileOnDisk) throw new Error('Update the MCUSTOCK app, or add this file again.');
        result = await desktop.writeMetadata(img.file, metadata);
      }
      const done = [result.embedded ? 'Metadata embedded' : '', result.renamed !== false ? `renamed to ${result.fileName}` : ''].filter(Boolean).join(', ');
      return {
        metadataEmbedStatus: 'embedded' as const,
        metadataEmbedError: undefined,
        metadataEmbedFileName: result.fileName,
        metadataEmbedMessage: `${done || 'File name already matches'}.${result.embedded ? ' Backup saved in app data.' : ''}`,
        desktopFileRef: ref,
        fileOnDisk: true,
        // An empty stand-in with the new name: used by the CSV, and safe to keep in browser storage.
        file: new File([], result.fileName, { type: img.file.type }),
        ...(thumbnail ? { thumbnail, preview: URL.createObjectURL(thumbnail) } : {}),
      };
    } catch (error) {
      return {
        metadataEmbedStatus: 'failed' as const,
        metadataEmbedError: error instanceof Error ? error.message : 'Could not update the original file.',
      };
    }
  };

  const saveEditedMetadata = async (img: ImageFile) => {
    if (!img.metadata) return;
    setSavingFileId(img.id);
    setImages(prev => prev.map(item => item.id === img.id ? {
      ...item, metadataEmbedStatus: 'embedding', metadataEmbedError: undefined,
    } : item));
    const changes = await saveToLocalFile(img, img.metadata);
    setImages(prev => prev.map(i => i.id === img.id ? { ...i, ...changes } : i));
    setSavingFileId(null);
  };

  const embedAllMetadata = async () => {
    const ready = images.filter(image => image.status === 'done' && image.metadata);
    if (!canManageFiles || !ready.length || isGenerating || isBulkEmbedding || savingFileId) return;
    setIsBulkEmbedding(true);
    setBulkEmbedProgress(0);
    try {
      for (let index = 0; index < ready.length; index += 1) {
        const image = ready[index];
        if (!image.metadata) continue;
        setSavingFileId(image.id);
        setImages(prev => prev.map(item => item.id === image.id
          ? { ...item, metadataEmbedStatus: 'embedding', metadataEmbedError: undefined }
          : item));
        const changes = await saveToLocalFile(image, image.metadata);
        setImages(prev => prev.map(item => item.id === image.id ? { ...item, ...changes } : item));
        setBulkEmbedProgress(index + 1);
      }
    } finally {
      setSavingFileId(null);
      setIsBulkEmbedding(false);
    }
  };

  // Any saved key works: the server falls back to another provider when the selected one has none.
  const hasAnyKey = apiKeys.length > 0;

  const [metaTab, setMetaTab] = useState<'platform' | 'limits' | 'keywords' | 'output'>('platform');
  const updateMetadata = (id: string, update: Partial<NonNullable<ImageFile['metadata']>>) => {
    setImages(prev => prev.map(image => image.id === id && image.metadata
      ? { ...image, metadata: { ...image.metadata, ...update } }
      : image));
  };

  const addKeyword = (image: ImageFile) => {
    const value = (keywordDrafts[image.id] || '').trim().toLowerCase();
    if (!value || !image.metadata || image.metadata.keywords.includes(value)) return;
    updateMetadata(image.id, { keywords: [...image.metadata.keywords, value] });
    setKeywordDrafts(prev => ({ ...prev, [image.id]: '' }));
  };

  const downloadMetadataJson = (image: ImageFile) => {
    if (!image.metadata) return;
    const filename = `${image.file.name.replace(/\.[^.]+$/, "")}-metadata.json`;
    downloadJson({ filename: image.file.name, ...image.metadata }, filename);
  };

  const requestServerVectorPreview = useCallback(async (image: ImageFile) => {
    if (image.file.size > 25 * 1024 * 1024) throw new Error('Vector preview is limited to 25 MB.');
    const formData = new FormData();
    formData.append('image', image.file);
    const token = await ensureAccessToken();
    const response = await fetch('/api/vector-preview', {
      method: 'POST',
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: formData,
    });
    const result = await response.json() as { success?: boolean; previewDataUrl?: string; error?: string };
    if (!response.ok || !result.previewDataUrl) throw new Error(result.error || 'Could not prepare the vector preview.');
    const thumbnail = await fetch(result.previewDataUrl).then((res) => res.blob());
    setImages(current => current.map(item => item.id === image.id ? {
      ...item,
      preview: result.previewDataUrl!,
      previewDataUrl: result.previewDataUrl,
      thumbnail,
      previewStatus: 'ready',
    } : item));
  }, [setImages]);

  const handleFiles = useCallback((files: FileList | File[] | null) => {
    if (!files) return;
    const remainingSlots = Math.max(500 - images.length, 0);
    const selectedFiles = Array.from(files);
    const supportedFiles = selectedFiles.filter(file => file.type.startsWith('image/') || isVectorFile(file) || isVideoFile(file));
    if (supportedFiles.length < selectedFiles.length) {
      alert(`${selectedFiles.length - supportedFiles.length} file(s) were skipped. Use an image or a browser-compatible MP4, MOV, WebM, or M4V video.`);
    }
    const newImages = supportedFiles.slice(0, remainingSlots).map(file => {
      const canRenderAsPreview = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
      return {
        id: crypto.randomUUID(),
        file,
        originalName: file.name,
        preview: canRenderAsPreview ? URL.createObjectURL(file) : isVectorFile(file) ? '' : URL.createObjectURL(file),
        previewStatus: isVectorFile(file) && !canRenderAsPreview ? 'loading' as const : undefined,
        isVideo: isVideoFile(file),
        status: 'pending' as const,
      };
    });
    setImages(prev => [...prev, ...newImages]);
    // Link while the path is still known, so the files stay editable after a restart.
    if (window.mcustockDesktop?.linkFile) newImages.forEach(img => void linkLocalFile(img.id, img.file).catch(() => undefined));

    // Start vector previews as soon as files enter the queue; AI generation is independent.
    newImages.forEach(img => {
      if (!isVectorFile(img.file) || img.preview) return;
      if (/\.(ai|eps|epsf)$/i.test(img.file.name)) {
        setImages(current => current.map(item => item.id === img.id ? { ...item, previewStatus: 'server' } : item));
        void requestServerVectorPreview(img).catch(() => {
          setImages(current => current.map(item => item.id === img.id ? { ...item, previewStatus: 'unavailable' } : item));
        });
        return;
      }
      void createVectorPreview(img.file).then(async previewFile => {
        if (!previewFile) {
          if (img.file.size <= 25 * 1024 * 1024) {
            setImages(current => current.map(item => item.id === img.id ? { ...item, previewStatus: 'server' } : item));
            await requestServerVectorPreview(img);
          } else {
            setImages(current => current.map(item => item.id === img.id ? { ...item, previewStatus: 'unavailable' } : item));
          }
          return;
        }
        const thumbnail = new Blob([await previewFile.arrayBuffer()], { type: previewFile.type || 'image/jpeg' });
        const reader = new FileReader();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read vector thumbnail.'));
          reader.onerror = () => reject(new Error('Could not read vector thumbnail.'));
          reader.readAsDataURL(thumbnail);
        });
        setImages(current => current.map(item => item.id === img.id ? {
          ...item, preview: dataUrl, previewDataUrl: dataUrl, thumbnail, previewStatus: 'ready',
        } : item));
      }).catch(() => {
        setImages(current => current.map(item => item.id === img.id ? {
          ...item,
          previewStatus: 'unavailable',
        } : item));
      });
    });

    if (newImages.length < supportedFiles.length) alert('The queue is full. Only 500 assets can be queued at once.');
  }, [images.length, linkLocalFile, requestServerVectorPreview, setImages]);

  // Files dropped anywhere on the page are queued instead of the browser opening them.
  useEffect(() => watchRobotFiles("metadata", handleFiles), [handleFiles]);

  useEffect(() => {
    const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files');
    const onDragOver = (event: DragEvent) => { if (hasFiles(event)) event.preventDefault(); };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event) || event.defaultPrevented) return;
      event.preventDefault();
      setIsDragging(false);
      handleFiles(event.dataTransfer?.files ?? null);
    };
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleFiles]);

  const removeImage = (id: string) => {
    setImages(prev => {
      const img = prev.find(i => i.id === id);
      if (img?.preview) URL.revokeObjectURL(img.preview);
      return prev.filter(i => i.id !== id);
    });
  };

  const clearAllImages = () => {
    setImages(prev => {
      prev.forEach(img => { if (img.preview) URL.revokeObjectURL(img.preview); });
      return [];
    });
  };

  type GenerateOutcome = { status: 'done' | 'error' } | { status: 'exhausted'; retryAt: number | null };

  const generateSingle = async (img: ImageFile, ownRateLimitRetried = false): Promise<GenerateOutcome> => {
    // Keys never leave the server: it picks the saved keys itself and switches to the next one
    // (or another provider) when a key is rate limited or invalid.
    const generationStartedAt = monotonicNow();
    setImages(prev => prev.map(i => i.id === img.id ? { ...i, status: 'generating', generationProgress: 'Preparing image…', error: undefined } : i));

    try {
      const fd = new FormData();
      // EPS and AI files often cannot be rendered; a same-named JPG/PNG in the queue shows the same artwork.
      const companion = findCompanionImage(img);
      const sourceFile = await readSourceFile(companion ?? img);
      const uploadTarget = companion ?? img;
      const uploadImage = img.isVideo
        ? await createVideoContactSheet(sourceFile)
        : uploadTarget === img && isVectorFile(sourceFile) && !sourceFile.size && img.thumbnail
          ? new File([img.thumbnail], img.file.name.replace(/\.[^.]+$/, '.jpg'), { type: img.thumbnail.type || 'image/jpeg', lastModified: img.file.lastModified })
          : await prepareImageForUpload(sourceFile);
      // Copied into memory before the original is touched, so the preview survives the change.
      const thumbnail = window.mcustockDesktop?.isDesktop && uploadImage.type.startsWith('image/') && uploadImage.size <= 4 * 1024 * 1024
        ? new Blob([await uploadImage.arrayBuffer()], { type: uploadImage.type })
        : undefined;
      setImages(prev => prev.map(i => i.id === img.id ? { ...i, generationProgress: 'Sending image securely…' } : i));
      fd.append('image', uploadImage);
      if (img.isVideo) fd.append('contentType', 'video');
      fd.append('provider', activeProvider);
      fd.append('model', activeModel);

      let endpoint = '/api/generate';
      if (activeTab === 'Metadata') {
        fd.append('titleLength', titleLength.toString());
        fd.append('descriptionLength', descriptionLength.toString());
        fd.append('keywordsCount', keywordsCount.toString());
        fd.append('platform', platform);
        fd.append('additionalKeywords', additionalKeywords);
        fd.append('negativeTitleWords', negativeTitleWords);
        fd.append('negativeKeywords', negativeKeywords);
      } else {
        endpoint = '/api/generate-prompt';
        fd.append('promptLength', promptLength.toString());
        fd.append('usePrefix', usePrefix.toString());
        fd.append('prefixText', prefixText);
        fd.append('useSuffix', useSuffix.toString());
        fd.append('suffixText', suffixText);
        fd.append('useNegativePrompt', useNegativePrompt.toString());
        fd.append('negativePromptText', negativePromptText);
        const instr = [
          whiteBg ? 'white background' : '',
          cameraParams ? 'camera parameters' : '',
        ].filter(Boolean).join(' ');
        fd.append('instructions', instr);
      }

      const token = await ensureAccessToken();
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const controller = new AbortController();
      const requestTimeout = window.setTimeout(
        () => controller.abort(new DOMException('Generation timed out. Try again or switch providers.', 'TimeoutError')),
        62000
      );
      setImages(prev => prev.map(i => i.id === img.id ? { ...i, generationProgress: 'AI is generating metadata…' } : i));
      const res = await fetch(endpoint, { method: 'POST', headers, body: fd, signal: controller.signal }).finally(() => {
        window.clearTimeout(requestTimeout);
      });
      const generationDurationMs = Math.round(monotonicNow() - generationStartedAt);
      const generationServerTiming = Object.fromEntries(
        (res.headers.get('Server-Timing') || '').split(',').map((entry) => {
          const match = entry.trim().match(/^([\w-]+);dur=([\d.]+)/);
          return match ? [match[1], Number(match[2])] : null;
        }).filter((entry): entry is [string, number] => entry !== null)
      );
      const data = await res.json().catch(() => ({
        success: false,
        error: res.status === 413
          ? 'Upload payload is too large (HTTP 413). Please export this asset as SVG/JPG or save with "Create PDF Compatible File" in Illustrator.'
          : res.status === 504
            ? 'The server took too long to answer. Please retry this file.'
            : `Generation service returned HTTP ${res.status}`,
      }));

      // Every saved key is rate limited or invalid: put the file back in the queue instead of failing it.
      if (res.status === 429 && data.code === 'ALL_KEYS_EXHAUSTED') {
        setImages(prev => prev.map(i => i.id === img.id ? { ...i, status: 'pending', error: undefined } : i));
        return { status: 'exhausted', retryAt: typeof data.retryAt === 'number' ? data.retryAt : null };
      }

      // Our own server's request limit (not the AI provider): wait and retry once.
      if (res.status === 429 && !ownRateLimitRetried) {
        const retryAfterSec = Number(res.headers.get('Retry-After')) || 5;
        await new Promise(resolve => window.setTimeout(resolve, Math.min(retryAfterSec, 30) * 1000));
        return generateSingle(img, true);
      }

      if (!res.ok || !data.success) {
        let errorMsg = data.error || 'Generation failed';
        if (res.status === 413) {
          errorMsg = 'Upload payload is too large (HTTP 413). Please export this asset as SVG/JPG or save with "Create PDF Compatible File" in Illustrator.';
        }
        throw new Error(errorMsg);
      }

      if (data.usedFallbackProvider && data.provider) {
        setProviderNotice(`No usable ${activeProvider} key, so ${data.provider} was used.`);
      }

      if (activeTab === 'Metadata' && data.metadata) {
        const savedName = img.file.name;
        setImages(prev => prev.map(i => i.id === img.id ? {
          ...i,
          status: 'done',
          metadata: data.metadata,
          metadataEmbedStatus: undefined,
          metadataEmbedError: undefined,
          metadataEmbedFileName: undefined,
          generationDurationMs,
          generationServerTiming,
          generationProgress: undefined,
          preview: data.previewDataUrl || i.preview,
          previewDataUrl: data.previewDataUrl,
          previewStatus: data.previewDataUrl ? 'ready' : i.previewStatus,
        } : i));

        // Save to MongoDB history in background without blocking UI or batch queue
        if (user) {
          void ensureAccessToken().then((accessToken) => {
            fetch('/api/history/save', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
              },
              body: JSON.stringify({
                filename: savedName,
                title: data.metadata.title,
                description: data.metadata.description,
                keywords: data.metadata.keywords,
                category: data.metadata.category,
              }),
            }).catch((e) => console.error("Failed to save generation to history database:", e));
          }).catch((e) => console.error("Failed to ensure token for history save:", e));
        }
      } else if (activeTab === 'Prompt' && data.prompt) {
        setImages(prev => prev.map(i => i.id === img.id ? {
          ...i,
          status: 'done',
          prompt: data.prompt,
          generationDurationMs,
          generationServerTiming,
          generationProgress: undefined,
          preview: data.previewDataUrl || i.preview,
          previewDataUrl: data.previewDataUrl,
          previewStatus: data.previewDataUrl ? 'ready' : i.previewStatus,
        } : i));
      } else {
        throw new Error('The AI returned an empty result. Please retry this file.');
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mcustock:credits-updated'));
      }
      return { status: 'done' };
    } catch (err: unknown) {
      console.error(err);
      const message = err instanceof DOMException && (err.name === 'AbortError' || err.name === 'TimeoutError')
        ? 'Generation timed out. Please retry this file.'
        : err instanceof Error ? err.message : 'Generation failed';
      setImages(prev => prev.map(i => i.id === img.id ? { ...i, status: 'error', generationProgress: undefined, error: message } : i));
      return { status: 'error' };
    }
  };

  const generateAll = async (retryErrorsOnly = false) => {
    if (resumeTimerRef.current) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    setLimitNotice(null);
    setProviderNotice(null);

    // Wait for keys saved on the server before deciding there are none.
    let knownKeys = apiKeys;
    if (!keysLoaded && keysSyncRef.current) {
      setIsGenerating(true);
      knownKeys = await keysSyncRef.current.catch(() => apiKeys);
      setIsGenerating(false);
    }
    if (knownKeys.length === 0) {
      router.push("/dashboard/settings");
      return;
    }

    pauseRef.current = false;
    setIsPaused(false);
    setIsGenerating(true);
    const targets = images.filter(i => retryErrorsOnly ? i.status === 'error' : i.status === 'pending').slice(0, 500);
    const providerKeyCount = knownKeys.filter(key => key.provider === activeProvider).length;
    const concurrency = activeProvider === 'Google Gemini'
      ? (batchMode ? 3 : 2)
      : Math.min(Math.max(providerKeyCount, 1) * (batchMode ? 3 : 1), batchMode ? 8 : 3);

    // Worker pool: a slow file no longer holds back the rest of the queue.
    let nextIndex = 0;
    let exhaustedAt: number | null | undefined;
    const worker = async () => {
      while (!pauseRef.current && exhaustedAt === undefined) {
        const img = targets[nextIndex++];
        if (!img) return;
        const outcome = await generateSingle(img);
        if (outcome.status === 'exhausted' && exhaustedAt === undefined) {
          exhaustedAt = outcome.retryAt;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, worker));
    setIsGenerating(false);

    if (exhaustedAt !== undefined) {
      if (exhaustedAt && exhaustedAt - Date.now() <= 30 * 60 * 1000) {
        const waitMs = Math.max(exhaustedAt - Date.now(), 1000) + 1500;
        const resumeAt = new Date(Date.now() + waitMs);
        setLimitNotice(`All API keys hit their limit. Resuming automatically at ${resumeAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`);
        resumeTimerRef.current = window.setTimeout(() => {
          resumeTimerRef.current = null;
          generateAllRef.current?.();
        }, waitMs);
      } else {
        setLimitNotice(exhaustedAt
          ? `All API keys hit their limit. They become available again at ${new Date(exhaustedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Add another key to continue now.`
          : 'All API keys are invalid or out of quota. Add or replace a key to continue.');
      }
      return;
    }

    const completedMetadataRun = !pauseRef.current && activeTab === 'Metadata' && targets.length > 0;
    autoExportRef.current = completedMetadataRun && autoCsvDownload;
  };

  // Always call the latest generateAll (with fresh state) from the auto-resume timer.
  const generateAllRef = useRef<(() => Promise<void>) | null>(null);
  useEffect(() => {
    generateAllRef.current = generateAll;
  });

  useEffect(() => () => {
    if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
  }, []);

  const togglePause = () => {
    pauseRef.current = !pauseRef.current;
    setIsPaused(pauseRef.current);
  };

  const retryFailed = () => generateAll(true);

  const exportCSV = useCallback(() => {
    const done = images.filter(i => i.status === 'done' && (activeTab === 'Metadata' ? i.metadata : i.prompt));
    if (!done.length) return;

    const esc = (value: string) => `"${(value || '').replace(/"/g, '""')}"`;
    const exportFilename = (filename: string) => {
      if (exportExtension === 'Default') return filename;
      return `${filename.replace(/\.[^.]+$/, '')}.${exportExtension}`;
    };
    let lines = [];

    if (activeTab === 'Metadata') {
      lines = [
        "Filename,Title,Keywords,Category,Description",
        ...done.map((img) => {
          const { title, keywords, category, description } = img.metadata!;
          const kws = Array.isArray(keywords) ? keywords.join(", ") : String(keywords ?? "");
          return [esc(exportFilename(img.file.name)), esc(title), esc(kws), esc(category), esc(description)].join(",");
        })
      ];
    } else {
      lines = [
        "Filename,Generated Prompt",
        ...done.map((img) => [esc(exportFilename(img.file.name)), esc(img.prompt!)].join(","))
      ];
    }

    const csvContent = lines.join("\r\n");
    const filename = `mcustock_${activeTab.toLowerCase()}_${Date.now()}.csv`;
    downloadText(csvContent, filename, "text/csv;charset=utf-8");
  }, [activeTab, exportExtension, images]);

  useEffect(() => {
    if (!isGenerating && autoExportRef.current && images.some((image) => image.status === 'done' && image.metadata)) {
      autoExportRef.current = false;
      exportCSV();
    }
  }, [exportCSV, images, isGenerating]);

  const isAdvancedPrompt = activeTab === 'Prompt' && promptMode === 'Advanced';
  const generatedCount = images.filter(image => image.status === 'done').length;
  const pendingCount = images.filter(image => image.status === 'pending').length;
  const failedCount = images.filter(image => image.status === 'error').length;

  return (
    <>
    <StudioWorkspace
      badge={<span className="studio-chip">{images.length} {images.length === 1 ? "asset" : "assets"}</span>}
      centerActions={null}
      exportOptions={activeTab === 'Metadata' ? [{ label: 'Export CSV', onClick: exportCSV }] : undefined}
      exportDisabled={!images.some(image => image.status === 'done' && image.metadata)}
      hudLeft={
        <>
          <span className="hidden text-[12px] font-semibold text-[var(--s-on-surface-variant)] sm:inline">Asset Queue</span>
          <span className="studio-chip studio-mono">{images.length} Assets · {generatedCount} Generated · {pendingCount} Pending · {failedCount} Failed</span>
          <span className="studio-mono max-w-[38vw] truncate text-[12px] text-[var(--primary)] sm:text-[13px] md:max-w-none md:text-[12px]">{activeProvider} · {(AI_PROVIDERS[activeProvider] || []).find((model) => model.id === activeModel)?.label ?? activeModel}</span>
        </>
      }
      hudRight={
        <div className="flex items-center gap-1">
          {(["Metadata", "Prompt"] as const).map((tab) => (
            <button key={tab} type="button" className="studio-hbtn" data-active={activeTab === tab} onClick={() => setActiveTab(tab)}>
              {tab === "Metadata" ? <Layers className="h-3.5 w-3.5" /> : <Type className="h-3.5 w-3.5" />}{tab}
            </button>
          ))}
        </div>
      }
      inspectorChip={activeTab}
      inspector={
        <>
        <section className="space-y-2 p-4" aria-label="Generator queue actions">
                    <button type="button" className="studio-btn-primary w-full" onClick={() => void generateAll()} disabled={isGenerating || pendingCount === 0}>
            {isGenerating ? 'Processing…' : batchMode ? 'Generate batch' : 'Generate pending'}
          </button>
          <button type="button" className="studio-row-btn w-full" data-active={failedCount > 0} onClick={() => void retryFailed()} disabled={isGenerating || failedCount === 0}>
            <RefreshCw className="h-4 w-4" />Retry failed <span className="studio-mono ml-auto">{failedCount}</span>
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="studio-row-btn justify-center" onClick={togglePause} disabled={!isGenerating} aria-label={isPaused ? 'Resume' : 'Pause'} title={isPaused ? 'Resume' : 'Pause'}>
              {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
            <button type="button" className="studio-row-btn justify-center" onClick={clearAllImages} disabled={!images.length || isGenerating} aria-label="Clear all" title="Clear all">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </section>
        {activeTab === 'Metadata' && metaTab === 'output' && (
          <section className="space-y-2 p-4" aria-label="Bulk metadata embedding">
            <button type="button" className="studio-btn-primary w-full" onClick={() => void embedAllMetadata()} disabled={!canManageFiles || !images.some(image => image.status === 'done' && image.metadata) || isGenerating || isBulkEmbedding || savingFileId !== null}>
              {isBulkEmbedding ? `Embedding ${bulkEmbedProgress}/${images.filter(image => image.status === 'done' && image.metadata).length}…` : 'Embed metadata for all'}
              {!isBulkEmbedding && <span className="studio-mono ml-auto">{images.filter(image => image.status === 'done' && image.metadata).length}</span>}
            </button>
            {!canManageFiles && <p className="text-[12px] text-[var(--text-secondary)]">Open this feature in the MCUSTOCK desktop app to embed metadata into source files.</p>}
          </section>
        )}
        {isAdvancedPrompt ? (
          <ReferenceTemplateGenerator
            provider={activeProvider}
            model={activeModel}
            hasStoredKey={hasAnyKey}
            storageScope={user?.id || user?.email || 'guest'}
            compact
          />
        ) : (
        <div className="studio-legacy flex w-full flex-col gap-4">
        {/* API Info Card */}
        <div className="border border-[var(--card-border)] bg-[var(--card-bg)] rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-primary" />
              <h3 className="font-bold text-[13px] text-foreground uppercase tracking-[0.18em]">{activeTab === 'Prompt' ? 'Prompt settings' : 'Metadata settings'}</h3>
            </div>
          </div>

          {activeTab === 'Prompt' && (
            <SegmentedToggle<'Normal' | 'Advanced'>
              options={[
                { id: 'Normal', label: 'Normal Prompt' },
                { id: 'Advanced', label: 'Advanced Template' },
              ]}
              value={promptMode}
              onChange={setPromptMode}
              size="md"
              className="w-full"
              ariaLabel="Prompt workflow"
            />
          )}
        </div>

        {/* Option Panel Controls */}
        {(activeTab === "Metadata" || promptMode === "Normal") && (
        <div className="border border-[var(--card-border)] rounded-2xl p-4 space-y-5 bg-[var(--card-bg)]">
          {activeTab === "Metadata" ? (
            <div className="space-y-6">
              <SegmentedToggle<'platform' | 'limits' | 'keywords' | 'output'>
                options={[{ id: 'platform', label: 'Platform' }, { id: 'limits', label: 'Limits' }, { id: 'keywords', label: 'Keywords' }, { id: 'output', label: 'Output' }]}
                value={metaTab}
                onChange={setMetaTab}
                size="md"
                columns={4}
                className="w-full"
                ariaLabel="Metadata settings group"
              />
              {metaTab === 'platform' && (<>
              <div>
                <label className="block text-[12px] font-bold text-foreground/60 uppercase tracking-wider mb-3">Export Platform</label>
                <SegmentedToggle<string>
                  options={platforms}
                  value={platform}
                  onChange={(val) => setPlatform(val)}
                  columns={2}
                  size="md"
                  className="w-full"
                  ariaLabel="Export platform"
                />
              </div>

              <div className="space-y-4 border-t border-[var(--card-border)] pt-4">
                <div className="space-y-1.5">
                  <label className="block text-[12px] font-bold uppercase tracking-wider text-foreground/60">Export extension</label>
                  <ThemedSelect
                    ariaLabel="Change file extension for CSV"
                    value={exportExtension}
                    options={(['Default', 'jpg', 'jpeg', 'png', 'svg', 'eps', 'ai', 'mp4'] as ExportExtension[]).map(extension => ({ value: extension, label: extension }))}
                    onChange={value => setExportExtension(value as ExportExtension)}
                  />
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-[var(--card-border)] pt-3 text-xs font-semibold text-foreground">
                  <span>Batch mode <span className="text-[12px] font-normal text-[var(--text-secondary)]">(up to 500)</span></span>
                  <Switch label="Batch mode" checked={batchMode} onChange={setBatchMode} />
                </div>
                {canManageFiles && (
                  <div className="space-y-1.5 text-xs font-semibold text-foreground">
                    <div className="flex items-center justify-between gap-3">
                      <span>Rename file after embedding</span>
                      <Switch label="Rename file after embedding" checked={renameFiles} onChange={setRenameFiles} disabled={isBulkEmbedding || savingFileId !== null} />
                    </div>
                  </div>
                )}
              </div>

              </>)}
              {metaTab === 'limits' && (<>
              <PremiumSlider label="TITLE LENGTH" value={titleLength} min={10} max={200} suffix=" CHARS" onChange={setTitleLength} />
              <PremiumSlider label="DESCRIPTION LENGTH" value={descriptionLength} min={50} max={300} suffix=" CHARS" onChange={setDescriptionLength} />
              <PremiumSlider label="KEYWORDS COUNT" value={keywordsCount} min={5} max={50} suffix=" KEYS" onChange={setKeywordsCount} />
              </>)}
              {metaTab === 'keywords' && (
              <div className="space-y-2">
                <label className="block text-[12px] font-bold uppercase tracking-wider text-foreground/60">Additional keywords</label>
                <input value={additionalKeywords} onChange={e => setAdditionalKeywords(e.target.value)} placeholder="e.g. sustainable, editorial, premium" className="w-full rounded-xl border border-[var(--card-border)] bg-background px-3 py-2 text-xs text-foreground placeholder:text-foreground/35 outline-none focus:border-primary" />
                <label className="block text-[12px] font-bold uppercase tracking-wider text-foreground/60">Negative title words</label>
                <input value={negativeTitleWords} onChange={e => setNegativeTitleWords(e.target.value)} placeholder="e.g. best, beautiful, amazing" className="w-full rounded-xl border border-[var(--card-border)] bg-background px-3 py-2 text-xs text-foreground placeholder:text-foreground/35 outline-none focus:border-primary" />
                <label className="block text-[12px] font-bold uppercase tracking-wider text-foreground/60">Negative keywords</label>
                <input value={negativeKeywords} onChange={e => setNegativeKeywords(e.target.value)} placeholder="e.g. logo, watermark, blurry" className="w-full rounded-xl border border-[var(--card-border)] bg-background px-3 py-2 text-xs text-foreground placeholder:text-foreground/35 outline-none focus:border-primary" />
              </div>
              )}
            </div>
          ) : promptMode === 'Normal' ? (
            <div className="space-y-5 pt-4 border-t border-[var(--card-border)] text-xs text-foreground font-semibold">
              <div className="flex items-center justify-between">
                <span>White Background</span>
                <input type="checkbox" checked={whiteBg} onChange={e => setWhiteBg(e.target.checked)} className="w-4 h-4 accent-primary" />
              </div>

              <div className="flex items-center justify-between">
                <span>Camera Params</span>
                <input type="checkbox" checked={cameraParams} onChange={e => setCameraParams(e.target.checked)} className="w-4 h-4 accent-primary" />
              </div>

              <PremiumSlider label="PROMPT LENGTH" value={promptLength} min={100} max={600} step={10} suffix=" CHARS" onChange={setPromptLength} />

              <div className="space-y-3 pt-2">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-bold text-foreground/60 uppercase">Prefix</span>
                    <input type="checkbox" checked={usePrefix} onChange={e => setUsePrefix(e.target.checked)} className="accent-primary" />
                  </div>
                  {usePrefix && (
                    <input
                      type="text"
                      value={prefixText}
                      onChange={e => setPrefixText(e.target.value)}
                      placeholder="Start prompt with..."
                      className="w-full bg-background border border-[var(--card-border)] rounded-xl px-3 py-1.5 text-xs text-foreground placeholder:text-foreground/35 outline-none focus:border-primary"
                    />
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-bold text-foreground/60 uppercase">Suffix</span>
                    <input type="checkbox" checked={useSuffix} onChange={e => setUseSuffix(e.target.checked)} className="accent-primary" />
                  </div>
                  {useSuffix && (
                    <input
                      type="text"
                      value={suffixText}
                      onChange={e => setSuffixText(e.target.value)}
                      placeholder="End prompt with..."
                      className="w-full bg-background border border-[var(--card-border)] rounded-xl px-3 py-1.5 text-xs text-foreground placeholder:text-foreground/35 outline-none focus:border-primary"
                    />
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-bold text-foreground/60 uppercase">Negative Exclude</span>
                    <input type="checkbox" checked={useNegativePrompt} onChange={e => setUseNegativePrompt(e.target.checked)} className="accent-primary" />
                  </div>
                  {useNegativePrompt && (
                    <input
                      type="text"
                      value={negativePromptText}
                      onChange={e => setNegativePromptText(e.target.value)}
                      placeholder="Exclude terms..."
                      className="w-full bg-background border border-[var(--card-border)] rounded-xl px-3 py-1.5 text-xs text-foreground placeholder:text-foreground/35 outline-none focus:border-primary"
                    />
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>
        )}

        </div>
        )}
        </>
      }
      canvasClassName={isAdvancedPrompt ? "studio-advanced-prompt-canvas" : images.length === 0 ? "studio-empty-canvas" : ""}
      canvas={isAdvancedPrompt ? (
        <div className="min-h-[calc(100dvh-190px)] w-full" aria-label="Advanced prompt preview workspace" />
      ) : (
        <div className={`flex w-full min-w-0 flex-col gap-4 ${images.length === 0 ? "min-h-[min(62vh,560px)]" : "max-w-[1100px]"}`}>
          {limitNotice && <p className="text-xs text-amber-700 dark:text-amber-300">{limitNotice}</p>}
          {providerNotice && <p className="text-xs text-[var(--primary)]">{providerNotice}</p>}
      {/* Main Uploader workspace */}
      <div className="flex min-w-0 flex-col gap-5">

        {/* Upload Box */}
        <div className={`flex flex-col gap-4 ${images.length === 0 ? 'min-h-[min(62vh,560px)]' : 'rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 shadow-[0_18px_45px_rgba(0,0,0,.08)]'}`}>
          {images.length > 0 && <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ImagePlus className="w-5 h-5 text-primary" />
              <h3 className="font-bold text-[13px] uppercase tracking-[0.18em] text-foreground">Upload Assets</h3>
            </div>
            <div className="flex items-center gap-4">
              <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-foreground/70">
                Auto CSV download
                <input type="checkbox" checked={autoCsvDownload} onChange={event => setAutoCsvDownload(event.target.checked)} className="h-4 w-4 accent-primary" />
              </label>
              <span className="text-[12px] font-bold text-primary/70">{images.length} items selected</span>
            </div>
          </div>}

           <div
             className={`px-4 flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${images.length === 0 ? 'studio-empty-preview min-h-0 flex-1' : 'min-h-48 rounded-xl border border-dashed'} ${isDragging ? 'border-primary bg-primary/10' : images.length === 0 ? '' : 'border-[var(--input-border)] bg-[var(--input-bg)] hover:border-primary/50 hover:bg-primary/5'}`}
             data-dragging={isDragging}
             role="button"
             tabIndex={0}
             aria-label="Upload assets"
             onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); fileInputRef.current?.click(); } }}
             onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
             onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragging(false); }}
             onDrop={(e) => { e.preventDefault(); setIsDragging(false); handleFiles(e.dataTransfer.files); }}
             onClick={() => fileInputRef.current?.click()}
          >
            <input ref={fileInputRef} type="file" className="hidden" multiple accept="image/*,video/*,.ai,.eps,.epsf,.svg,.pdf" onChange={(e) => { handleFiles(e.target.files); e.target.value = ''; }} />
            <div className={images.length === 0 ? 'mb-3 text-primary' : 'mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-primary/25 text-primary'}><UploadCloud className="h-8 w-8" /></div>
            <p className="text-sm font-bold text-[var(--s-on-surface)] mb-1">Upload or drop assets</p>
            <p className="text-xs text-[var(--s-on-surface-variant)]">PNG · JPG · SVG · EPS · AI · PDF · MP4 · MOV · WebM</p>
          </div>
        </div>

        {/* Queue Outputs Display */}
        {images.length > 0 && (
          <section className="metadata-results">
            <div className="mb-4 flex items-center justify-between border-b border-primary/10 pb-4">
              <div>
                <h3 className="text-sm font-bold text-foreground">Generated Results</h3>
                <p className="mt-1 text-[12px] font-semibold uppercase tracking-wider text-primary/60">{images.length} asset{images.length === 1 ? '' : 's'} in this batch</p>
              </div>
              <span className="rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-[12px] font-bold text-primary">
                {images.filter(image => image.status === 'done').length}/{images.length} ready
              </span>
            </div>
            <div className="max-h-[calc(100vh-190px)] space-y-4 overflow-y-auto pr-1 sm:max-h-[calc(100vh-210px)]">
              {images.map(img => (
                <article key={img.id} className="metadata-result [content-visibility:auto] [contain-intrinsic-size:auto_300px] group grid min-w-0 gap-4 sm:gap-5 md:grid-cols-[200px_minmax(0,1fr)] lg:grid-cols-[220px_minmax(0,1fr)]">
              <div className="flex min-w-0 flex-col gap-2.5">
                <div className="relative aspect-video overflow-hidden rounded-xl border border-[var(--card-border)] bg-black">
                  {img.isVideo && !img.fileOnDisk ? (
                    <video src={img.preview} controls muted playsInline preload="metadata" className="h-full w-full object-contain" />
                  ) : img.preview ? (
                    <Image src={img.preview} alt={`Preview of ${img.file.name}`} fill unoptimized sizes="(max-width: 768px) 100vw, 220px" className="object-contain p-2" />
                  ) : isVectorFile(img.file) ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 text-primary/70">
                      <FileJson className="h-8 w-8" />
                      <span className="px-2 text-center text-[12px] font-bold uppercase tracking-wider">{img.previewStatus === 'loading' || img.previewStatus === 'server' ? 'Preparing vector preview…' : img.previewStatus === 'unavailable' ? 'Preview unavailable · save as PDF-compatible AI or SVG' : 'Preview on generate'}</span>
                    </div>
                  ) : null}
                  <span className={`absolute left-2 top-2 rounded-full border px-2 py-1 text-[12px] font-bold uppercase tracking-wide backdrop-blur ${img.status === 'error' ? 'border-red-400/30 bg-red-950/80 text-red-200' : img.status === 'done' ? 'border-emerald-300/30 bg-emerald-950/75 text-emerald-200' : 'border-white/15 bg-black/65 text-white/85'}`}>
                    {img.status}
                  </span>
                  <button onClick={() => removeImage(img.id)} aria-label={`Remove ${img.file.name}`} className="absolute right-2 top-2 rounded-full border border-white/15 bg-black/65 p-1.5 text-white/85 shadow-md backdrop-blur transition-colors hover:bg-red-600 hover:text-white">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <span className="truncate text-xs font-semibold text-foreground" title={img.metadataEmbedFileName || img.file.name}>{img.metadataEmbedFileName || img.file.name}</span>
                <span className="text-[12px] text-[var(--text-secondary)]">{img.isVideo ? 'Video asset' : isVectorFile(img.file) ? 'Vector asset' : 'Image asset'}</span>
              </div>

              <div className="flex min-w-0 flex-col justify-center">
                {(img.status === 'pending' || img.status === 'error') && (
                  <button onClick={() => generateSingle(img)} className="self-start px-4 py-2 border border-primary/25 rounded-xl text-xs font-bold text-primary hover:bg-primary/5 transition-colors">
                    <RefreshCw className="mr-1.5 inline h-3.5 w-3.5" /> {img.status === 'error' ? 'Retry generation' : 'Process individually'}
                  </button>
                )}

                {img.status === 'generating' && (
                  <div className="flex items-center gap-2 text-xs font-bold text-primary">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    {img.generationProgress || 'Analyzing visual features…'}
                  </div>
                )}

                {img.status === 'error' && (
                  <p className="mt-3 text-xs font-bold text-red-400 border border-dashed border-red-400/30 p-3 rounded-xl">
                    {img.error || 'Generation failed. Verify API key and provider settings.'}
                  </p>
                )}

                {img.status === 'done' && img.metadata && activeTab === 'Metadata' && (
                  <div className="space-y-4 text-xs sm:space-y-5">
                    {typeof img.generationDurationMs === 'number' && (
                      <p className="text-[12px] text-[var(--text-secondary)]" title={Object.entries(img.generationServerTiming || {}).map(([stage, ms]) => `${stage}: ${ms} ms`).join(' · ')}>
                        Generated in {(img.generationDurationMs / 1000).toFixed(1)}s{img.generationServerTiming?.provider ? ` · AI ${((img.generationServerTiming.provider || 0) / 1000).toFixed(1)}s` : ''}
                      </p>
                    )}
                    <div className="metadata-field">
                      <div className="mb-2 flex items-center justify-between gap-3 text-[12px] font-bold uppercase text-[var(--text-secondary)]">
                        <span>Title</span>
                        <div className="flex shrink-0 items-center gap-3 text-primary">
                          <button onClick={() => { setEditingTitleId(img.id); setTitleDraft(img.metadata!.title); }} className="hover:underline flex items-center gap-1"><Pencil className="h-3 w-3" /> Edit</button>
                          <button onClick={() => navigator.clipboard.writeText(img.metadata!.title)} className="hover:underline flex items-center gap-1"><Copy className="w-3 h-3" /> Copy</button>
                        </div>
                      </div>
                      {editingTitleId === img.id ? (
                        <div className="flex gap-2">
                          <input value={titleDraft} onChange={e => setTitleDraft(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-primary/25 bg-background p-3 text-foreground outline-none focus:border-primary" />
                          <button onClick={() => { updateMetadata(img.id, { title: titleDraft.trim() || img.metadata!.title }); setEditingTitleId(null); }} className="rounded-xl bg-primary px-3 text-background" title="Save title"><Check className="h-4 w-4" /></button>
                        </div>
                      ) : <p className="text-sm font-semibold leading-relaxed text-foreground">{img.metadata.title}</p>}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[12px] font-bold uppercase text-[var(--text-secondary)]">Category</span>
                        <span className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary">{img.metadata.category || 'General'}</span>
                      </div>
                      <button onClick={() => generateSingle(img)} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--card-border)] px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary">
                        <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                      </button>
                    </div>

                    <div className="metadata-field">
                      <div className="mb-2 flex items-center justify-between text-[12px] font-bold uppercase text-[var(--text-secondary)]">
                        <span>Description</span>
                        <div className="flex items-center gap-3 text-primary">
                          <button type="button" onClick={() => { setEditingDescriptionId(img.id); setDescriptionDraft(img.metadata!.description); }} className="inline-flex items-center gap-1 hover:underline"><Pencil className="w-3 h-3" /> Edit</button>
                          <button onClick={() => navigator.clipboard.writeText(img.metadata!.description)} className="inline-flex items-center gap-1 hover:underline"><Copy className="w-3 h-3" /> Copy</button>
                        </div>
                      </div>
                      {editingDescriptionId === img.id ? <div className="space-y-2">
                        <textarea aria-label="Edit description" value={descriptionDraft} onChange={(event) => setDescriptionDraft(event.target.value)} rows={4} className="w-full rounded-lg border border-[var(--card-border)] bg-background p-3 text-sm text-foreground focus:border-primary" />
                        <div className="flex gap-2"><button type="button" className="studio-btn-primary" onClick={() => { updateMetadata(img.id, { description: descriptionDraft }); setEditingDescriptionId(null); }}>Save</button><button type="button" className="studio-hbtn" onClick={() => setEditingDescriptionId(null)}>Cancel</button></div>
                      </div> : <p className="leading-relaxed text-foreground/85">{img.metadata.description}</p>}
                    </div>

                    <div>
                      <div className="mb-2 flex items-center justify-between gap-3 text-[12px] font-bold uppercase text-[var(--text-secondary)]">
                        <span>Keywords ({img.metadata.keywords.length})</span>
                        <button onClick={() => navigator.clipboard.writeText(img.metadata!.keywords.join(", "))} className="inline-flex shrink-0 items-center gap-1 text-primary hover:underline"><Copy className="w-3 h-3" /> Copy CSV</button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {img.metadata.keywords.slice(0, expandedKeywordCards[img.id] ? undefined : 14).map((k, idx) => (
                          <button key={`${k}-${idx}`} onClick={() => updateMetadata(img.id, { keywords: img.metadata!.keywords.filter((_, keywordIndex) => keywordIndex !== idx) })} className="group rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] px-2.5 py-1.5 text-[13px] font-medium text-foreground transition-colors hover:border-red-300/50 hover:text-red-500" title="Remove keyword">
                            {k} <span className="ml-1 text-primary/40 group-hover:text-red-400">x</span>
                          </button>
                        ))}
                      </div>
                      {img.metadata.keywords.length > 14 && (
                        <button
                          type="button"
                          onClick={() => setExpandedKeywordCards(prev => ({ ...prev, [img.id]: !prev[img.id] }))}
                          className="mt-2 text-[13px] font-semibold text-primary hover:underline"
                        >
                          {expandedKeywordCards[img.id] ? 'Show less' : `Show all ${img.metadata.keywords.length} keywords`}
                        </button>
                      )}
                      <div className="mt-2 flex gap-2">
                        <input value={keywordDrafts[img.id] || ''} onChange={e => setKeywordDrafts(prev => ({ ...prev, [img.id]: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter') addKeyword(img); }} placeholder="Add keyword..." className="min-w-0 flex-1 rounded-lg border border-[var(--card-border)] bg-background px-3 py-2.5 text-xs text-foreground outline-none focus:border-primary" />
                        <button onClick={() => addKeyword(img)} className="rounded-xl border border-primary/25 px-3 text-primary" title="Add keyword"><Plus className="h-4 w-4" /></button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 border-t border-[var(--card-border)] pt-3">
                      <button onClick={() => navigator.clipboard.writeText(`${img.metadata!.title}\n\n${img.metadata!.description}\n\n${img.metadata!.keywords.join(', ')}`)} className="inline-flex items-center gap-1.5 rounded-xl border border-primary/20 px-3 py-2 text-[12px] font-bold text-primary hover:bg-primary/5"><Copy className="h-3 w-3" /> Copy all</button>
                      <button onClick={() => downloadMetadataJson(img)} className="inline-flex items-center gap-1.5 rounded-xl border border-primary/20 px-3 py-2 text-[12px] font-bold text-primary hover:bg-primary/5"><FileJson className="h-3 w-3" /> JSON</button>
                      <button type="button" onClick={() => void saveEditedMetadata(img)} disabled={isGenerating || savingFileId !== null || isBulkEmbedding} className="inline-flex items-center gap-1.5 rounded-xl border border-primary/20 px-3 py-2 text-[12px] font-bold text-primary hover:bg-primary/5 disabled:opacity-50">
                        <FileJson className="h-3 w-3" />{savingFileId === img.id ? 'Embedding…' : img.metadataEmbedStatus === 'embedded' ? 'Embed again' : 'Embed metadata'}
                      </button>
                    </div>
                    {img.metadataEmbedStatus === 'embedding' && <p className="text-[13px] text-[var(--text-secondary)]">Embedding metadata into the original file…</p>}
                    {img.metadataEmbedStatus === 'embedded' && (
                      <p className="text-[13px] font-medium text-emerald-600">{img.metadataEmbedMessage || `Saved to ${img.file.name}.`}</p>
                    )}
                    {img.metadataEmbedStatus === 'failed' && (
                      <p role="alert" className="text-[13px] text-red-500">Original file was not updated: {img.metadataEmbedError}</p>
                    )}
                    {img.metadataEmbedStatus === 'unavailable' && (
                      <p className="text-[13px] text-amber-600">{img.metadataEmbedError || 'To embed into the original file, use the MCUSTOCK Windows app.'}</p>
                    )}
                  </div>
                )}

                {img.status === 'done' && img.prompt && activeTab === 'Prompt' && (
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between text-[12px] font-bold text-primary/60 uppercase mb-1">
                      <span>Prompt</span>
                      <button onClick={() => navigator.clipboard.writeText(img.prompt!)} className="hover:underline flex items-center gap-1"><Copy className="w-3 h-3" /> Copy</button>
                    </div>
                    <div className="bg-primary/5 border border-primary/10 rounded-xl p-3 text-primary font-medium font-mono leading-relaxed whitespace-pre-wrap">{img.prompt}</div>
                  </div>
                )}
              </div>
                </article>
              ))}
            </div>
          </section>
        )}

      </div>
        </div>
      )}
    />
    </>
  );
}
