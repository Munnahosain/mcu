"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { robotJob } from "@/lib/robot";
import { idbClearCollection, idbGetCollection, idbSyncCollection } from "@/lib/safeStorage";

const GENERATOR_IMAGES_KEY = "mcustock_generator_images";

export interface GeneratorImageFile {
  id: string;
  file: File;
  /** Name when the file was added; the desktop app may rename it later. */
  originalName?: string;
  preview: string;
  isVideo?: boolean;
  previewDataUrl?: string;
  previewStatus?: "loading" | "ready" | "server" | "unavailable";
  status: "pending" | "generating" | "done" | "error";
  error?: string;
  metadata?: {
    title: string;
    description: string;
    keywords: string[];
    category: string;
  };
  metadataEmbedStatus?: "embedding" | "embedded" | "unavailable" | "failed";
  metadataEmbedError?: string;
  metadataEmbedFileName?: string;
  metadataEmbedMessage?: string;
  /** Desktop app: opaque reference to the file on disk. */
  desktopFileRef?: string;
  /** Desktop app: the file on disk was changed, so `file` only carries its current name and type. */
  fileOnDisk?: boolean;
  thumbnail?: Blob;
  prompt?: string;
  generationDurationMs?: number;
  generationServerTiming?: Record<string, number>;
  generationProgress?: string;
}

type GeneratorState = {
  images: GeneratorImageFile[];
  setImages: React.Dispatch<React.SetStateAction<GeneratorImageFile[]>>;
  isGenerating: boolean;
  setIsGenerating: React.Dispatch<React.SetStateAction<boolean>>;
};

const GeneratorStateContext = createContext<GeneratorState | null>(null);

export function GeneratorStateProvider({ children }: { children: React.ReactNode }) {
  const [images, setImages] = useState<GeneratorImageFile[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const restoredImages = useRef(false);
  const previousImages = useRef<GeneratorImageFile[]>([]);
  const job = useRef<((ok: boolean) => void) | null>(null);

  // The robot works while metadata is being written, whichever page is open.
  useEffect(() => {
    if (isGenerating) job.current ??= robotJob();
    else if (job.current) {
      job.current(!previousImages.current.some((image) => image.status === "error"));
      job.current = null;
    }
  }, [isGenerating]);

  useEffect(() => {
    void idbGetCollection<GeneratorImageFile>(GENERATOR_IMAGES_KEY).then((savedImages) => {
      if (savedImages.length) {
        const restored = savedImages.map((image) => ({
          ...image,
          preview: image.previewDataUrl
            || (image.fileOnDisk
              ? image.thumbnail ? URL.createObjectURL(image.thumbnail) : ""
              : URL.createObjectURL(image.file)),
          previewStatus: image.previewStatus === "loading"
            ? image.file.size <= 4 * 1024 * 1024 ? "server" : "unavailable"
            : image.previewStatus,
          status: image.status === "generating" ? "pending" : image.status,
        }));
        previousImages.current = restored;
        setImages(restored);
      }
      restoredImages.current = true;
    });
  }, []);

  useEffect(() => {
    if (!restoredImages.current) return;
    if (!images.length) {
      previousImages.current = [];
      void idbClearCollection(GENERATOR_IMAGES_KEY);
      return;
    }

    const previous = previousImages.current;
    previousImages.current = images;
    void idbSyncCollection(GENERATOR_IMAGES_KEY, images, previous);
  }, [images]);

  return (
    <GeneratorStateContext.Provider value={{ images, setImages, isGenerating, setIsGenerating }}>
      {children}
    </GeneratorStateContext.Provider>
  );
}

export function useGeneratorState() {
  const state = useContext(GeneratorStateContext);
  if (!state) {
    throw new Error("useGeneratorState must be used inside GeneratorStateProvider");
  }
  return state;
}
