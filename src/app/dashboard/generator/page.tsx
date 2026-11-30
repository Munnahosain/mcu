"use client";

import { startTransition, useState, useRef, useEffect, useCallback } from "react";
import Image from "next/image";
import {
  UploadCloud,
  Zap,
  Download,
  Play,
  Pause,
  Lock,
  Wrench,
  X,
  Copy,
  RefreshCw,
  ImagePlus,
  Trash2,
  Layers,
  Type,
  Pencil,
  Plus,
  Check,
  FileJson,
  ChevronDown
} from "@/components/ui/icon-compat";
import { motion, AnimatePresence } from "framer-motion";
import { ensureAccessToken, getAuthUser, AuthUser } from "@/lib/auth";
import { AI_DEFAULT_MODELS, AI_PROVIDERS, AI_PROVIDER_NAMES } from "@/lib/ai-models";
import PremiumSlider from "@/components/PremiumSlider";
import { StoredProviderKey, getActiveProvider, getProviderKeys, getProviderModels, syncProviderKeys, saveActiveProvider, saveProviderKeys, saveProviderModel, deleteRemoteProviderKey } from "@/lib/ai-settings";
import { useGeneratorState, GeneratorImageFile } from "../GeneratorStateContext";
import { createVideoContactSheet, isVectorFile, isVideoFile, prepareImageForUpload } from "@/lib/client-image";
import { downloadText, downloadJson } from "@/lib/downloadHelper";
import { monotonicNow } from "@/lib/timing";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import ThemedSelect from "@/components/ui/ThemedSelect";
import ReferenceTemplateGenerator from "@/components/dashboard/ReferenceTemplateGenerator";

type ImageFile = GeneratorImageFile;
type ExportExtension = 'Default' | 'jpg' | 'jpeg' | 'png' | 'svg' | 'eps' | 'ai' | 'mp4';
const SETTINGS_KEY = 'mcustock_generator_settings';
const PROFILES_KEY = 'mcustock_generator_profiles';

declare global {
  interface Window {
    mcustockDesktop?: {
      isDesktop: boolean;
      openExternalLogin?: (loginUrl: string) => Promise<{ opened: boolean }>;
      writeMetadata?: (
        file: File,
        metadata: { title: string; description: string; keywords: string[]; category: string }
      ) => Promise<{ embedded: boolean; fileName: string; backupCreated: boolean }>;
    };
  }
}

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
};

const PROVIDER_KEY_URLS: Record<string, string> = {
  Groq: 'https://console.groq.com/keys',
  'Google Gemini': 'https://aistudio.google.com/app/apikey',
  OpenAI: 'https://platform.openai.com/api-keys',
  'Mistral AI': 'https://console.mistral.ai/api-keys/',
  OpenRouter: 'https://openrouter.ai/settings/keys',
};

export default function GeneratorPage() {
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
  const [isCsvReadyModalOpen, setIsCsvReadyModalOpen] = useState(false);
  const [exportExtension, setExportExtension] = useState<ExportExtension>('Default');
  const [profileName, setProfileName] = useState('');
  const [profiles, setProfiles] = useState<{ name: string; settings: GeneratorSettings }[]>([]);
  const [selectedProfile, setSelectedProfile] = useState('');
  const [isExtensionMenuOpen, setIsExtensionMenuOpen] = useState(false);
  const [settingsHydrated, setSettingsHydrated] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const pauseRef = useRef(false);
  const autoExportRef = useRef(false);
  const csvPromptRef = useRef(false);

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
  const [isApiKeyModalOpen, setApiKeyModalOpen] = useState(false);
  const [activeProvider, setActiveProvider] = useState("Groq");
  const [apiKeys, setApiKeys] = useState<StoredProviderKey[]>([]);
  const [batchMode, setBatchMode] = useState(false);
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
    startTransition(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(PROFILES_KEY) || '[]');
        if (Array.isArray(saved)) setProfiles(saved.filter((item) => item && typeof item.name === 'string' && item.settings));
      } catch { localStorage.removeItem(PROFILES_KEY); }
    });
  }, []);

  const currentGeneratorSettings = (): GeneratorSettings => ({
    activeTab, promptMode, platform, titleLength, descriptionLength, keywordsCount,
    additionalKeywords, negativeTitleWords, negativeKeywords, autoCsvDownload,
    whiteBg, cameraParams, promptLength, usePrefix, prefixText, useSuffix,
    suffixText, useNegativePrompt, negativePromptText, batchMode, exportExtension,
  });

  const saveExportProfile = () => {
    const name = profileName.trim();
    if (!name) return;
    const next = [...profiles.filter(item => item.name.toLowerCase() !== name.toLowerCase()), { name, settings: currentGeneratorSettings() }];
    setProfiles(next);
    localStorage.setItem(PROFILES_KEY, JSON.stringify(next));
    setSelectedProfile(name);
  };

  const applyExportProfile = (name: string) => {
    setSelectedProfile(name);
    const settings = profiles.find(item => item.name === name)?.settings;
    if (!settings) return;
    setActiveTab(settings.activeTab); if (settings.promptMode) setPromptMode(settings.promptMode);
    setPlatform(settings.platform); setTitleLength(settings.titleLength); setDescriptionLength(settings.descriptionLength);
    setKeywordsCount(settings.keywordsCount); setAdditionalKeywords(settings.additionalKeywords); setNegativeTitleWords(settings.negativeTitleWords);
    setNegativeKeywords(settings.negativeKeywords); setAutoCsvDownload(settings.autoCsvDownload); setWhiteBg(settings.whiteBg);
    setCameraParams(settings.cameraParams); setPromptLength(settings.promptLength); setUsePrefix(settings.usePrefix); setPrefixText(settings.prefixText);
    setUseSuffix(settings.useSuffix); setSuffixText(settings.suffixText); setUseNegativePrompt(settings.useNegativePrompt);
    setNegativePromptText(settings.negativePromptText); setBatchMode(settings.batchMode); setExportExtension(settings.exportExtension);
  };

  useEffect(() => {
    if (!settingsHydrated) return;
    const settings: GeneratorSettings = {
      activeTab, promptMode, platform, titleLength, descriptionLength, keywordsCount,
      additionalKeywords, negativeTitleWords, negativeKeywords, autoCsvDownload,
      whiteBg, cameraParams, promptLength, usePrefix, prefixText, useSuffix,
      suffixText, useNegativePrompt, negativePromptText, batchMode,
      exportExtension,
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settingsHydrated, activeTab, promptMode, platform, titleLength, descriptionLength, keywordsCount, additionalKeywords, negativeTitleWords, negativeKeywords, autoCsvDownload, whiteBg, cameraParams, promptLength, usePrefix, prefixText, useSuffix, suffixText, useNegativePrompt, negativePromptText, batchMode, exportExtension]);

  const removeKey = (id: string) => {
    const target = apiKeys.find(k => k.id === id);
    const newKeys = apiKeys.filter(k => k.id !== id);
    setApiKeys(newKeys);
    saveProviderKeys(newKeys);
    if (target?.id) {
      void deleteRemoteProviderKey(target.id);
    }
  };

  const activeProviderKeyObj = apiKeys.find(k => k.provider === activeProvider);
  // Any saved key works: the server falls back to another provider when the selected one has none.
  const hasAnyKey = apiKeys.length > 0;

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


  const handleFiles = useCallback((files: FileList | null) => {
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
        preview: canRenderAsPreview ? URL.createObjectURL(file) : isVectorFile(file) ? '' : URL.createObjectURL(file),
        isVideo: isVideoFile(file),
        status: 'pending' as const,
      };
    });
    setImages(prev => [...prev, ...newImages]);

    // Asynchronously try to extract embedded XMP thumbnail for vector files so the user sees a preview immediately
    newImages.forEach(img => {
      if (isVectorFile(img.file) && !img.preview) {
        img.file.slice(0, Math.min(img.file.size, 2 * 1024 * 1024)).text().then(text => {
          const match = text.match(/<xmpGImg:image>([A-Za-z0-9+/=\s]+)<\/xmpGImg:image>/i);
          if (match) {
            const b64 = match[1].replace(/\s+/g, '');
            const dataUrl = `data:image/jpeg;base64,${b64}`;
            setImages(current => current.map(item => item.id === img.id && !item.preview ? { ...item, preview: dataUrl } : item));
          }
        }).catch(() => undefined);
      }
    });

    if (newImages.length < supportedFiles.length) alert('The queue is full. Only 500 assets can be queued at once.');
  }, [images.length, setImages]);

  // Files dropped anywhere on the page are queued instead of the browser opening them.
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
      const uploadImage = img.isVideo
        ? await createVideoContactSheet(img.file)
        : await prepareImageForUpload(img.file);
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
        let metadataEmbedStatus: ImageFile['metadataEmbedStatus'] = 'unavailable';
        let metadataEmbedError: string | undefined;
        if (window.mcustockDesktop?.isDesktop) {
          try {
            if (!window.mcustockDesktop.writeMetadata) throw new Error("Desktop metadata writing is unavailable.");
            await window.mcustockDesktop.writeMetadata(img.file, data.metadata);
            metadataEmbedStatus = 'embedded';
          } catch (error) {
            metadataEmbedStatus = 'failed';
            metadataEmbedError = error instanceof Error ? error.message : 'Could not embed metadata in the original file.';
          }
        }
        setImages(prev => prev.map(i => i.id === img.id ? {
          ...i,
          status: 'done',
          metadata: data.metadata,
          metadataEmbedStatus,
          metadataEmbedError,
          generationDurationMs,
          generationServerTiming,
          generationProgress: undefined,
          preview: data.previewDataUrl || i.preview,
          previewDataUrl: data.previewDataUrl,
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
                filename: img.file.name,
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

  const generateAll = async () => {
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
      setApiKeyModalOpen(true);
      return;
    }

    pauseRef.current = false;
    setIsPaused(false);
    setIsGenerating(true);
    const targets = images.filter(i => i.status !== 'done').slice(0, 500);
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
    csvPromptRef.current = completedMetadataRun && !autoCsvDownload;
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

  useEffect(() => {
    if (!isGenerating && csvPromptRef.current) {
      csvPromptRef.current = false;
      if (images.some(image => image.status === 'done' && image.metadata)) {
        startTransition(() => setIsCsvReadyModalOpen(true));
      }
    }
  }, [images, isGenerating]);

  return (
    <div className="grid grid-cols-1 gap-5 pb-20 xl:grid-cols-[300px_minmax(0,1fr)]">
      <section className="col-span-full grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Generation overview">
        <div className="flex items-center justify-between rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-[0_18px_45px_rgba(0,0,0,.08)]">
          <div>
            <p className="text-sm text-[var(--text-secondary)]">Total Assets</p>
            <p className="text-2xl font-bold text-foreground">{images.length}</p>
          </div>
          <Layers className="h-5 w-5 text-primary" />
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-[0_18px_45px_rgba(0,0,0,.08)]">
          <div>
            <p className="text-sm text-[var(--text-secondary)]">Pending</p>
            <p className="text-2xl font-bold text-foreground">{images.filter(image => image.status === 'pending').length}</p>
          </div>
          <RefreshCw className="h-5 w-5 text-amber-500" />
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-[0_18px_45px_rgba(0,0,0,.08)]">
          <div>
            <p className="text-sm text-[var(--text-secondary)]">Generated</p>
            <p className="text-2xl font-bold text-foreground">{images.filter(image => image.status === 'done').length}</p>
          </div>
          <Check className="h-5 w-5 text-emerald-500" />
        </div>
        <div className="flex flex-col justify-center gap-2 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 shadow-[0_18px_45px_rgba(0,0,0,.08)]">
          <button
            onClick={generateAll}
            disabled={isGenerating || images.length === 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2.5 text-sm font-bold text-background transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Zap className="h-4 w-4" /> {isGenerating ? 'Processing...' : batchMode ? 'Generate batch' : 'Generate Pending'}
          </button>
          <button
            onClick={exportCSV}
            disabled={images.filter(image => image.status === 'done').length === 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] px-3 py-2 text-sm font-bold text-foreground transition-colors hover:border-primary/40 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Download className="h-4 w-4" /> Export CSV
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={clearAllImages}
              disabled={!images.length || isGenerating}
              className="flex min-w-0 items-center justify-center gap-1.5 rounded-xl border border-red-500/25 bg-red-500/5 px-2 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40 dark:text-red-300"
            >
              <Trash2 className="h-4 w-4 shrink-0" /> <span className="truncate">Clear Queue</span>
            </button>
            <button
              type="button"
              onClick={togglePause}
              disabled={!isGenerating}
              className="flex min-w-0 items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/5 px-2 py-2 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-500/10 disabled:cursor-not-allowed disabled:opacity-40 dark:text-amber-300"
            >
              {isPaused ? <Play className="h-4 w-4 shrink-0" /> : <Pause className="h-4 w-4 shrink-0" />}
              <span className="truncate">{isPaused ? 'Resume' : 'Pause'}</span>
            </button>
          </div>
          {limitNotice && (
            <p className="text-xs text-amber-700 dark:text-amber-300">{limitNotice}</p>
          )}
          {providerNotice && (
            <p className="text-xs text-primary/70">{providerNotice}</p>
          )}
        </div>
      </section>

      {/* Settings Side Pane */}
      <div className="flex w-full flex-col gap-4">
        <section className="border border-[var(--card-border)] bg-[var(--card-bg)] rounded-2xl p-4 space-y-3">
          <div><h3 className="font-bold text-[11px] text-foreground uppercase tracking-[0.18em]">Export profiles</h3><p className="text-[10px] text-[var(--text-secondary)] mt-1">Save reusable generator and export settings.</p></div>
          <div className="flex gap-2"><ThemedSelect value={selectedProfile} onChange={applyExportProfile} ariaLabel="Choose export profile" options={[{ value: '', label: 'Choose a profile' }, ...profiles.map(item => ({ value: item.name, label: item.name }))]} /><button type="button" disabled={!selectedProfile} onClick={() => { const next = profiles.filter(item => item.name !== selectedProfile); setProfiles(next); localStorage.setItem(PROFILES_KEY, JSON.stringify(next)); setSelectedProfile(''); }} className="px-3 rounded-lg border border-red-400/30 text-xs text-red-300 disabled:opacity-40">Delete</button></div>
          <div className="flex gap-2"><input value={profileName} onChange={e => setProfileName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') saveExportProfile(); }} maxLength={40} placeholder="Profile name" className="min-w-0 flex-1 rounded-lg border border-[var(--card-border)] bg-transparent px-3 py-2 text-xs"/><button type="button" onClick={saveExportProfile} disabled={!profileName.trim()} className="rounded-lg bg-primary px-3 py-2 text-xs font-bold text-background disabled:opacity-40">Save</button></div>
        </section>
        
        {/* API Info Card */}
        <div className="border border-[var(--card-border)] bg-[var(--card-bg)] rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-primary" />
              <h3 className="font-bold text-[11px] text-foreground uppercase tracking-[0.18em]">Parameters</h3>
            </div>
            <button
              onClick={() => setApiKeyModalOpen(true)}
              className="px-3 py-1 border border-primary/30 rounded-xl text-[10px] font-bold text-primary hover:bg-primary/10 transition-colors"
            >
              API keys
            </button>
          </div>

          <SegmentedToggle<"Metadata" | "Prompt">
            options={[
              { id: "Metadata", label: "Metadata", icon: <Layers className="h-3.5 w-3.5" /> },
              { id: "Prompt", label: "Prompt", icon: <Type className="h-3.5 w-3.5" /> },
            ]}
            value={activeTab}
            onChange={(val) => setActiveTab(val)}
            size="md"
            className="w-full"
            ariaLabel="Generator mode toggle"
          />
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
        <div className="border border-[var(--card-border)] rounded-2xl p-4 space-y-5 bg-[var(--card-bg)]">
          <div className="space-y-3">
            <div>
              <label className="block text-[10px] font-bold text-foreground/70 uppercase tracking-wider mb-1">AI Provider</label>
              <ThemedSelect
                value={activeProvider}
                onChange={(value) => {
                  setActiveProvider(value);
                  saveActiveProvider(value);
                }}
                ariaLabel="AI provider"
                options={AI_PROVIDER_NAMES.map((provider) => ({ value: provider, label: provider }))}
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-foreground/70 uppercase tracking-wider mb-1">Model</label>
              <ThemedSelect
                value={activeModel}
                onChange={(value) => {
                  setSelectedModels(prev => ({ ...prev, [activeProvider]: value }));
                  saveProviderModel(activeProvider, value);
                }}
                ariaLabel="AI model"
                options={(AI_PROVIDERS[activeProvider] || []).map((model) => ({ value: model.id, label: `${model.label}${model.badge ? ` - ${model.badge}` : ''}` }))}
              />
            </div>
            {hasAnyKey ? (
                <p className="text-[10px] font-bold text-primary flex items-center gap-1.5 pt-1">
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse"></span>
                API Key Connected
              </p>
            ) : (
                <p className="text-[10px] font-bold text-amber-500 flex items-center gap-1.5 pt-1">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> API key required
              </p>
            )}
          </div>

          {activeTab === "Metadata" ? (
            <div className="space-y-6 pt-4 border-t border-[var(--card-border)]">
              <div>
                <label className="block text-[10px] font-bold text-foreground/60 uppercase tracking-wider mb-3">Export Platform</label>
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
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-foreground/60">Export extension</label>
                  <div className="relative">
                    <button
                      type="button"
                      aria-label="Change file extension for CSV"
                      aria-expanded={isExtensionMenuOpen}
                      onClick={() => setIsExtensionMenuOpen(open => !open)}
                      className="generator-extension-select inline-flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-xs font-semibold outline-none"
                    >
                      {exportExtension}<ChevronDown className={`h-3.5 w-3.5 transition-transform ${isExtensionMenuOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {isExtensionMenuOpen && (
                      <div className="generator-extension-menu absolute left-0 right-0 top-full z-30 mt-2 max-h-56 overflow-y-auto rounded-xl border p-1 shadow-[0_16px_35px_rgba(7,27,23,0.18)]">
                        {(['Default', 'jpg', 'jpeg', 'png', 'svg', 'eps', 'ai', 'mp4'] as ExportExtension[]).map(extension => (
                          <button
                            key={extension}
                            type="button"
                            onClick={() => {
                              setExportExtension(extension);
                              setIsExtensionMenuOpen(false);
                            }}
                            className={`generator-extension-option block w-full rounded-lg px-3 py-2 text-left text-xs font-semibold ${exportExtension === extension ? 'is-selected' : ''}`}
                          >
                            {extension}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-[var(--card-border)] pt-3 text-xs font-semibold text-foreground">
                  <span>Batch mode <span className="text-[10px] font-normal text-[var(--text-secondary)]">(up to 500)</span></span>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Batch mode"
                    aria-checked={batchMode}
                    onClick={() => setBatchMode(enabled => !enabled)}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${batchMode ? 'bg-primary' : 'bg-foreground/20'}`}
                  >
                    <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${batchMode ? 'translate-x-5' : 'translate-x-0'}`} />
                  </button>
                </div>
              </div>

              <PremiumSlider label="TITLE LENGTH" value={titleLength} min={10} max={200} suffix=" CHARS" onChange={setTitleLength} />
              <PremiumSlider label="DESCRIPTION LENGTH" value={descriptionLength} min={50} max={300} suffix=" CHARS" onChange={setDescriptionLength} />
              <PremiumSlider label="KEYWORDS COUNT" value={keywordsCount} min={5} max={50} suffix=" KEYS" onChange={setKeywordsCount} />
              <div className="space-y-2 border-t border-[var(--card-border)] pt-4">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-foreground/60">Additional keywords</label>
                <input value={additionalKeywords} onChange={e => setAdditionalKeywords(e.target.value)} placeholder="e.g. sustainable, editorial, premium" className="w-full rounded-xl border border-[var(--card-border)] bg-background px-3 py-2 text-xs text-foreground placeholder:text-foreground/35 outline-none focus:border-primary" />
                <label className="block text-[10px] font-bold uppercase tracking-wider text-foreground/60">Negative title words</label>
                <input value={negativeTitleWords} onChange={e => setNegativeTitleWords(e.target.value)} placeholder="e.g. best, beautiful, amazing" className="w-full rounded-xl border border-[var(--card-border)] bg-background px-3 py-2 text-xs text-foreground placeholder:text-foreground/35 outline-none focus:border-primary" />
                <label className="block text-[10px] font-bold uppercase tracking-wider text-foreground/60">Negative keywords</label>
                <input value={negativeKeywords} onChange={e => setNegativeKeywords(e.target.value)} placeholder="e.g. logo, watermark, blurry" className="w-full rounded-xl border border-[var(--card-border)] bg-background px-3 py-2 text-xs text-foreground placeholder:text-foreground/35 outline-none focus:border-primary" />
              </div>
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
                    <span className="text-[10px] font-bold text-foreground/60 uppercase">Prefix</span>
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
                    <span className="text-[10px] font-bold text-foreground/60 uppercase">Suffix</span>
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
                    <span className="text-[10px] font-bold text-foreground/60 uppercase">Negative Exclude</span>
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
          ) : (
            <div className="rounded-xl border border-primary/10 bg-primary/5 p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
              Advanced mode analyzes a reference image and builds editable, reusable prompt templates. Your normal prompt generator remains unchanged.
            </div>
          )}
        </div>

      </div>

      {/* Main Uploader workspace */}
      {activeTab === 'Prompt' && promptMode === 'Advanced' ? (
        <ReferenceTemplateGenerator
          provider={activeProvider}
          model={activeModel}
          hasStoredKey={hasAnyKey}
          storageScope={user?.id || user?.email || 'guest'}
        />
      ) : (
      <div className="flex min-w-0 flex-col gap-5">

        {/* Upload Box */}
        <div className="border border-[var(--card-border)] rounded-2xl p-5 bg-[var(--card-bg)] flex flex-col gap-4 shadow-[0_18px_45px_rgba(0,0,0,.08)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ImagePlus className="w-5 h-5 text-primary" />
              <h3 className="font-bold text-[11px] uppercase tracking-[0.18em] text-foreground">Upload Assets</h3>
            </div>
            <div className="flex items-center gap-4">
              <label className="flex cursor-pointer items-center gap-2 text-[10px] font-semibold text-foreground/70">
                Auto CSV download
                <input type="checkbox" checked={autoCsvDownload} onChange={event => setAutoCsvDownload(event.target.checked)} className="h-4 w-4 accent-primary" />
              </label>
              <span className="text-[10px] font-bold text-primary/70">{images.length} items selected</span>
            </div>
          </div>

           <div
             className={`min-h-48 border border-dashed rounded-xl px-4 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${isDragging ? 'border-primary bg-primary/10' : 'border-[var(--input-border)] bg-[var(--input-bg)] hover:border-primary/50 hover:bg-primary/5'}`}
             onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
             onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragging(false); }}
             onDrop={(e) => { e.preventDefault(); setIsDragging(false); handleFiles(e.dataTransfer.files); }}
             onClick={() => fileInputRef.current?.click()}
          >
            <input ref={fileInputRef} type="file" className="hidden" multiple accept="image/*,video/*,.ai,.eps,.epsf,.svg,.pdf" onChange={(e) => { handleFiles(e.target.files); e.target.value = ''; }} />
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-primary/25 text-primary"><UploadCloud className="h-5 w-5" /></div>
            <p className="text-sm font-bold text-foreground mb-1">Drop your assets here</p>
            <p className="text-xs text-[var(--text-secondary)]">or browse · PNG · JPG · SVG · EPS · AI · PDF · MP4 · MOV · WebM</p>
          </div>
        </div>

        {/* Queue Outputs Display */}
        {images.length > 0 && (
          <section className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 shadow-[0_18px_45px_rgba(0,0,0,.08)] sm:p-5">
            <div className="mb-4 flex items-center justify-between border-b border-primary/10 pb-4">
              <div>
                <h3 className="text-sm font-bold text-foreground">Generated Results</h3>
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-primary/60">{images.length} asset{images.length === 1 ? '' : 's'} in this batch</p>
              </div>
              <span className="rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-[10px] font-bold text-primary">
                {images.filter(image => image.status === 'done').length}/{images.length} ready
              </span>
            </div>
            <div className="max-h-[calc(100vh-190px)] space-y-4 overflow-y-auto pr-1 sm:max-h-[calc(100vh-210px)]">
              {images.map(img => (
                <article key={img.id} className="group grid min-w-0 gap-4 overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--input-bg)] p-3 transition-colors hover:border-primary/25 sm:gap-5 sm:p-4 md:grid-cols-[200px_minmax(0,1fr)] lg:grid-cols-[220px_minmax(0,1fr)]">
              <div className="flex min-w-0 flex-col gap-2.5">
                <div className="relative aspect-video overflow-hidden rounded-xl border border-[var(--card-border)] bg-black">
                  {img.isVideo ? (
                    <video src={img.preview} controls muted playsInline preload="metadata" className="h-full w-full object-contain" />
                  ) : img.preview ? (
                    <Image src={img.preview} alt={`Preview of ${img.file.name}`} fill unoptimized sizes="(max-width: 768px) 100vw, 220px" className="object-contain p-2" />
                  ) : isVectorFile(img.file) ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 text-primary/70">
                      <FileJson className="h-8 w-8" />
                      <span className="text-[10px] font-bold uppercase tracking-wider">Preview on generate</span>
                    </div>
                  ) : null}
                  <span className={`absolute left-2 top-2 rounded-full border px-2 py-1 text-[9px] font-bold uppercase tracking-wide backdrop-blur ${img.status === 'error' ? 'border-red-400/30 bg-red-950/80 text-red-200' : img.status === 'done' ? 'border-emerald-300/30 bg-emerald-950/75 text-emerald-200' : 'border-white/15 bg-black/65 text-white/85'}`}>
                    {img.status}
                  </span>
                  <button onClick={() => removeImage(img.id)} aria-label={`Remove ${img.file.name}`} className="absolute right-2 top-2 rounded-full border border-white/15 bg-black/65 p-1.5 text-white/85 shadow-md backdrop-blur transition-colors hover:bg-red-600 hover:text-white">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <span className="truncate text-xs font-semibold text-foreground" title={img.file.name}>{img.file.name}</span>
                <span className="text-[10px] text-[var(--text-secondary)]">{img.isVideo ? 'Video asset' : isVectorFile(img.file) ? 'Vector asset' : 'Image asset'}</span>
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
                      <p className="text-[10px] text-[var(--text-secondary)]" title={Object.entries(img.generationServerTiming || {}).map(([stage, ms]) => `${stage}: ${ms} ms`).join(' · ')}>
                        Generated in {(img.generationDurationMs / 1000).toFixed(1)}s{img.generationServerTiming?.provider ? ` · AI ${((img.generationServerTiming.provider || 0) / 1000).toFixed(1)}s` : ''}
                      </p>
                    )}
                    <div className="rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 sm:p-4">
                      <div className="mb-2 flex items-center justify-between gap-3 text-[10px] font-bold uppercase text-[var(--text-secondary)]">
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
                        <span className="text-[10px] font-bold uppercase text-[var(--text-secondary)]">Category</span>
                        <span className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary">{img.metadata.category || 'General'}</span>
                      </div>
                      <button onClick={() => generateSingle(img)} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--card-border)] px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary">
                        <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                      </button>
                    </div>

                    <div className="rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 sm:p-4">
                      <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase text-[var(--text-secondary)]">
                        <span>Description</span>
                        <button onClick={() => navigator.clipboard.writeText(img.metadata!.description)} className="inline-flex items-center gap-1 text-primary hover:underline"><Copy className="w-3 h-3" /> Copy</button>
                      </div>
                      <p className="leading-relaxed text-foreground/85">{img.metadata.description}</p>
                    </div>

                    <div>
                      <div className="mb-2 flex items-center justify-between gap-3 text-[10px] font-bold uppercase text-[var(--text-secondary)]">
                        <span>Keywords ({img.metadata.keywords.length})</span>
                        <button onClick={() => navigator.clipboard.writeText(img.metadata!.keywords.join(", "))} className="inline-flex shrink-0 items-center gap-1 text-primary hover:underline"><Copy className="w-3 h-3" /> Copy CSV</button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {img.metadata.keywords.slice(0, expandedKeywordCards[img.id] ? undefined : 14).map((k, idx) => (
                          <button key={`${k}-${idx}`} onClick={() => updateMetadata(img.id, { keywords: img.metadata!.keywords.filter((_, keywordIndex) => keywordIndex !== idx) })} className="group rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] px-2.5 py-1.5 text-[11px] font-medium text-foreground transition-colors hover:border-red-300/50 hover:text-red-500" title="Remove keyword">
                            {k} <span className="ml-1 text-primary/40 group-hover:text-red-400">x</span>
                          </button>
                        ))}
                      </div>
                      {img.metadata.keywords.length > 14 && (
                        <button
                          type="button"
                          onClick={() => setExpandedKeywordCards(prev => ({ ...prev, [img.id]: !prev[img.id] }))}
                          className="mt-2 text-[11px] font-semibold text-primary hover:underline"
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
                      <button onClick={() => navigator.clipboard.writeText(`${img.metadata!.title}\n\n${img.metadata!.description}\n\n${img.metadata!.keywords.join(', ')}`)} className="inline-flex items-center gap-1.5 rounded-xl border border-primary/20 px-3 py-2 text-[10px] font-bold text-primary hover:bg-primary/5"><Copy className="h-3 w-3" /> Copy all</button>
                      <button onClick={() => downloadMetadataJson(img)} className="inline-flex items-center gap-1.5 rounded-xl border border-primary/20 px-3 py-2 text-[10px] font-bold text-primary hover:bg-primary/5"><FileJson className="h-3 w-3" /> JSON</button>
                    </div>
                    {img.metadataEmbedStatus === 'embedded' && (
                      <p className="text-[11px] font-medium text-emerald-600">Metadata embedded into the original file. A backup is kept in app data.</p>
                    )}
                    {img.metadataEmbedStatus === 'failed' && (
                      <p role="alert" className="text-[11px] text-red-500">Original file was not updated: {img.metadataEmbedError}</p>
                    )}
                    {img.metadataEmbedStatus === 'unavailable' && (
                      <p className="text-[11px] text-amber-600">To embed into the original file automatically, use the MCUSTOCK Windows app.</p>
                    )}
                  </div>
                )}

                {img.status === 'done' && img.prompt && activeTab === 'Prompt' && (
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between text-[10px] font-bold text-primary/60 uppercase mb-1">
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
      )}

      {/* API Key Configure Modal */}
      <AnimatePresence>
        {isApiKeyModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center px-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setApiKeyModalOpen(false)} className="absolute inset-0 bg-background/80 backdrop-blur-md" />
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="border border-primary/20 relative w-full max-w-[420px] overflow-hidden p-6 rounded-3xl bg-background shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-primary/10 pb-3">
                <h3 className="font-bold text-sm text-primary flex items-center gap-1.5"><Lock className="w-4 h-4" /> Setup API Keys</h3>
                <button onClick={() => setApiKeyModalOpen(false)} className="p-1 text-primary/65 hover:text-primary"><X className="w-4 h-4" /></button>
              </div>

              <div className="space-y-3 text-xs text-primary">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {AI_PROVIDER_NAMES.map(provider => {
                    const connected = apiKeys.some(key => key.provider === provider);
                    return (
                      <button
                        key={provider}
                        type="button"
                        onClick={() => {
                          setActiveProvider(provider);
                          saveActiveProvider(provider);
                        }}
                        className={`rounded-xl border p-2 text-left transition-colors ${activeProvider === provider ? 'border-primary bg-primary/15' : 'border-primary/10 bg-primary/5 hover:border-primary/30'}`}
                      >
                        <span className="block truncate text-[10px] font-bold">{provider}</span>
                        <span className={`mt-1 block text-[9px] font-semibold ${connected ? 'text-primary' : 'text-amber-500'}`}>
                          {connected ? 'Connected' : 'Add key'}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-primary/60 uppercase tracking-wider mb-1">Select Provider</label>
                  <ThemedSelect
                    value={activeProvider}
                    onChange={(value) => {
                      setActiveProvider(value);
                      saveActiveProvider(value);
                    }}
                    ariaLabel="Select provider"
                    options={AI_PROVIDER_NAMES.map((provider) => ({ value: provider, label: provider }))}
                  />
                </div>
                <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/10 bg-primary/5 p-3">
                  <span className="text-[11px] text-primary/80">API keys are added and removed in Settings.</span>
                  <div className="flex shrink-0 items-center gap-3">
                    <a href={PROVIDER_KEY_URLS[activeProvider]} target="_blank" rel="noreferrer" className="text-[10px] font-bold text-primary hover:underline">
                      Get key
                    </a>
                    <a href="/dashboard/settings" className="text-[10px] font-bold text-primary hover:underline">
                      Open Settings
                    </a>
                  </div>
                </div>
                <div className="rounded-xl border border-primary/10 bg-primary/5 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-primary/60">Active model</span>
                    <span className="text-[10px] font-bold text-primary">{activeProviderKeyObj ? 'Ready' : hasAnyKey ? 'Uses another provider' : 'Needs API key'}</span>
                  </div>
                  <ThemedSelect
                    value={activeModel}
                    onChange={(value) => {
                      setSelectedModels(prev => ({ ...prev, [activeProvider]: value }));
                      saveProviderModel(activeProvider, value);
                    }}
                    ariaLabel="Active model"
                    className="mt-2"
                    options={(AI_PROVIDERS[activeProvider] || []).map((model) => ({ value: model.id, label: model.label }))}
                  />
                </div>

                {apiKeys.length > 0 && (
                  <div className="pt-3 border-t border-primary/10 space-y-1.5">
                    <p className="text-[10px] font-bold text-primary/60 uppercase">Configured Keys:</p>
                    {apiKeys.filter(key => key.provider === activeProvider).map((k, index) => (
                      <div key={k.id} className="flex items-center justify-between text-xs border border-primary/10 rounded-xl p-2 bg-primary/5">
                        <span className="font-bold text-primary">
                          {k.provider} key {index + 1}
                          {k.disabled && <span className="ml-1.5 font-normal text-red-600 dark:text-red-300">invalid, replace it</span>}
                          {!k.disabled && k.cooldownUntil && (
                            <span className="ml-1.5 font-normal text-amber-700 dark:text-amber-300">limit reached</span>
                          )}
                        </span>
                        <button onClick={() => removeKey(k.id)} className="text-[10px] font-bold text-primary hover:underline">Remove</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isCsvReadyModalOpen && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center px-4 py-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsCsvReadyModalOpen(false)}
              className="absolute inset-0 bg-background/75 backdrop-blur-sm"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="csv-ready-title"
              initial={{ y: 12, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 8, opacity: 0, scale: 0.98 }}
              className="relative w-full max-w-sm space-y-5 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 shadow-2xl sm:p-6"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Check className="h-5 w-5" />
                </span>
                <div>
                  <h2 id="csv-ready-title" className="text-base font-bold text-foreground">Metadata is ready</h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {images.filter(image => image.status === 'done' && image.metadata).length} assets are ready to export as CSV.
                  </p>
                </div>
              </div>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setIsCsvReadyModalOpen(false)}
                  className="rounded-xl border border-[var(--card-border)] px-4 py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-primary/5"
                >
                  Not now
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportCSV();
                    setIsCsvReadyModalOpen(false);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-background transition-colors hover:bg-primary-hover"
                >
                  <Download className="h-4 w-4" /> Download CSV
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
