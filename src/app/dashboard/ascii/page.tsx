"use client";

import NextImage from "next/image";
import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Upload,
  Copy,
  RefreshCw,
  Code as Terminal,
  X,
  FileImage,
  Layers,
  ChevronDown,
  ChevronUp,
  Palette,
  FileText,
  FileImage as ImageIcon,
  Sparkles,
  SlidersHorizontal as Sliders,
  Grid as Grid3X3,
  Circle as CircleDot,
  Zap as Cpu,
  Download,
  Check,
} from "@/components/ui/kit-icons";
import { ColorField, SliderRow, ToggleRow } from "@/components/ui/SettingsKit";
import { DEFAULT_RASTER_FX, applyRasterEffects, rasterFxActive, type RasterFx } from "@/lib/rasterEffects";
import SegmentedToggle from "@/components/ui/SegmentedToggle";

type RasterTab = "image" | "adjust" | "style" | "color" | "effects" | "output";
import { motion, AnimatePresence } from "framer-motion";
import { itemId, payForDownload } from "@/lib/feature-credits";
import { usePersistentState } from "@/lib/usePersistentState";
import ThemedSelect from "@/components/ui/ThemedSelect";
import StudioWorkspace from "@/components/studio/StudioWorkspace";
import {
  HalftoneOptions,
  DEFAULT_HALFTONE_OPTIONS,
  processHalftoneCanvas,
  generateHalftoneSVG,
} from "@/components/retro-studio/halftoneEngine";
import {
  DitherOptions,
  DEFAULT_DITHER_OPTIONS,
  processDitherCanvas,
  generateDitherSVG,
  PRESET_PALETTES,
} from "@/components/retro-studio/ditherEngine";

type StudioMode = "halftone" | "dither" | "ascii";

type CharSet = "standard" | "blocks" | "light" | "dense" | "custom";
const RASTER_SETTINGS_KEY = "mcustock_raster_lab_settings";

interface ASCIIOptions {
  gridWidth: number;
  fontSize: number;
  lineHeight: number;
  charSet: CharSet;
  customChars: string;
  invert: boolean;
  colored: boolean;
  textColor: string;
  backgroundColor: string;
}

const CHAR_SETS: Record<Exclude<CharSet, "custom">, string> = {
  dense: "@#W$9876543210?!abc;:+=-,._ ",
  light: ".:-=+*#%@ ",
  blocks: "█▓▒░ ",
  standard: "@%#*+=-:. ",
};

const getSliderProgress = (value: number, min: number, max: number) =>
  `${((value - min) / (max - min)) * 100}%`;

function getAsciiRenderColors(options: Pick<ASCIIOptions, "backgroundColor" | "textColor">, isLight: boolean) {
  return {
    background:
      options.backgroundColor === "transparent"
        ? (isLight ? "#f8fafc" : "#020617")
        : options.backgroundColor,
    text: options.textColor === "inherit"
      ? (isLight ? "#0f172a" : "#38bdf8")
      : options.textColor,
  };
}

export default function RetroRasterStudioPage() {
  // Mode selection: Halftone, Dither, or ASCII
  const [activeStudioMode, setActiveStudioMode] = useState<StudioMode>("halftone");

  // Shared image state
  const [sourceImage, setSourceImage] = usePersistentState<{ dataUrl: string; name: string } | null>(
    "mcustock_ascii_source_image",
    null
  );
  const image = sourceImage?.dataUrl ?? null;
  const imageName = sourceImage?.name ?? "untitled";
  const [imageSize, setImageSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(84);
  const [compareSource, setCompareSource] = useState(false);
  const [exportScale, setExportScale] = useState<number>(1);
  const [imgFormat, setImgFormat] = useState<"png" | "jpg" | "webp">("png");
  const encodeCanvas = (source: HTMLCanvasElement) => {
    if (imgFormat === "png") return { url: source.toDataURL("image/png"), ext: "png" };
    const flat = document.createElement("canvas");
    flat.width = source.width;
    flat.height = source.height;
    const fctx = flat.getContext("2d");
    if (fctx && imgFormat === "jpg") { fctx.fillStyle = "#ffffff"; fctx.fillRect(0, 0, flat.width, flat.height); }
    fctx?.drawImage(source, 0, 0);
    return imgFormat === "jpg" ? { url: flat.toDataURL("image/jpeg", 0.92), ext: "jpg" } : { url: flat.toDataURL("image/webp", 0.92), ext: "webp" };
  };
  const [isProcessing, setIsProcessing] = useState(false);
  const [isImageDragOver, setIsImageDragOver] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  // Accordion state for sidebar sections
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    import: true,
    adjustments: true,
    algorithm: true,
    grid: true,
    sampling: true,
    dots: true,
    effects: true,
    palette: true,
    export: true,
  });

  const [rasterTab, setRasterTab] = useState<RasterTab>("image");
  const toggleSection = (id: string) => {
    setOpenSections(prev => ({ ...prev, [id]: !prev[id] }));
  };

  // --- Halftone State ---
  const [halftoneOptions, setHalftoneOptions] = useState<HalftoneOptions>({ ...DEFAULT_HALFTONE_OPTIONS });

  // --- Dither State ---
  const [ditherOptions, setDitherOptions] = useState<DitherOptions>({ ...DEFAULT_DITHER_OPTIONS });

  // --- ASCII State ---
  const [asciiOptions, setAsciiOptions] = useState<ASCIIOptions>({
    gridWidth: 150,
    fontSize: 10,
    lineHeight: 0.6,
    charSet: "standard",
    customChars: "",
    invert: false,
    colored: false,
    textColor: "inherit",
    backgroundColor: "transparent",
  });
  const [settingsHydrated, setSettingsHydrated] = useState(false);
  const [isLightTheme, setIsLightTheme] = useState(false);
  const [asciiArt, setAsciiArt] = useState<string>("");
  const [coloredIRows, setColoredIRows] = useState<{ char: string; color: string }[][]>([]);
  const [isGeneratingAscii, setIsGeneratingAscii] = useState(false);
  const [generatedAsciiKey, setGeneratedAsciiKey] = useState("");

  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null);
  const halftoneCanvasRef = useRef<HTMLCanvasElement>(null);
  const ditherCanvasRef = useRef<HTMLCanvasElement>(null);
  const sourceImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const updateTheme = () => setIsLightTheme(document.documentElement.classList.contains("light"));
    updateTheme();
    const observer = new MutationObserver(updateTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(RASTER_SETTINGS_KEY);
      if (saved) {
        const settings = JSON.parse(saved) as {
          activeStudioMode?: StudioMode;
          exportScale?: number;
          halftoneOptions?: Partial<HalftoneOptions>;
          ditherOptions?: Partial<DitherOptions>;
          asciiOptions?: Partial<ASCIIOptions>;
        };
        if (["halftone", "dither", "ascii"].includes(settings.activeStudioMode || "")) {
          setActiveStudioMode(settings.activeStudioMode!);
        }
        if (typeof settings.exportScale === "number") setExportScale(settings.exportScale);
        if (settings.halftoneOptions) setHalftoneOptions((current) => ({ ...current, ...settings.halftoneOptions }));
        if (settings.ditherOptions) setDitherOptions((current) => ({ ...current, ...settings.ditherOptions }));
        if (settings.asciiOptions) setAsciiOptions((current) => ({ ...current, ...settings.asciiOptions }));
      }
    } catch {
    } finally {
      setSettingsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!settingsHydrated) return;
    try {
      localStorage.setItem(RASTER_SETTINGS_KEY, JSON.stringify({
        activeStudioMode,
        exportScale,
        halftoneOptions,
        ditherOptions,
        asciiOptions,
      }));
    } catch {
    }
  }, [activeStudioMode, exportScale, halftoneOptions, ditherOptions, asciiOptions, settingsHydrated]);

  const showToast = useCallback((message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 2400);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  const loadImage = useCallback((file: File) => {
    setIsProcessing(true);
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result;
      if (typeof result !== "string") {
        setIsProcessing(false);
        showToast("Could not read this image", "error");
        return;
      }
      setSourceImage({ dataUrl: result, name: file.name });

      const img = new Image();
      img.onload = () => {
        setImageSize({ width: img.width, height: img.height });
        sourceImgRef.current = img;
        setIsProcessing(false);
        showToast("Image loaded successfully!");
      };
      img.onerror = () => {
        setIsProcessing(false);
        showToast("Could not load this image", "error");
      };
      img.src = result;
    };
    reader.onerror = () => {
      setIsProcessing(false);
      showToast("Could not read this image", "error");
    };
    reader.readAsDataURL(file);
  }, [setSourceImage, showToast]);

  // Clipboard paste listener
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const item = e.clipboardData?.items[0];
      if (item?.type.includes("image")) {
        const file = item.getAsFile();
        if (file) loadImage(file);
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [loadImage]);

  // Effects stack: applied to the uploaded image before any mode (halftone / dither / ascii) runs.
  const [fx, setFx] = useState<RasterFx>(DEFAULT_RASTER_FX);
  const [fxImage, setFxImage] = useState<string | null>(null);
  type RasterPreset = { id: string; name: string; mode: string; fx: RasterFx; options: unknown };
  const [presets, setPresets] = usePersistentState<RasterPreset[]>("mcustock_raster_presets", []);
  const [presetName, setPresetName] = useState("");
  const [sourceTick, setSourceTick] = useState(0);
  const sourceUrl = fxImage || image;
  useEffect(() => {
    if (!image || !rasterFxActive(fx)) {
      setFxImage(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (cancelled) return;
        try {
          setFxImage(applyRasterEffects(img, fx));
        } catch {
          setFxImage(null);
        }
      };
      img.src = image;
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [image, fx]);

  // Update sourceImgRef whenever image URL changes
  useEffect(() => {
    if (!sourceUrl) {
      sourceImgRef.current = null;
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      setImageSize({ width: img.width, height: img.height });
      sourceImgRef.current = img;
      setSourceTick((tick) => tick + 1);
    };
    img.onerror = () => showToast("Could not load this image", "error");
    img.src = sourceUrl;
  }, [sourceUrl, showToast]);

  // --- Render Halftone to Canvas ---
  const renderHalftone = useCallback(() => {
    if (!sourceImgRef.current || !halftoneCanvasRef.current) return;
    const canvas = halftoneCanvasRef.current;
    const processed = processHalftoneCanvas(sourceImgRef.current, halftoneOptions, 1);
    canvas.width = processed.width;
    canvas.height = processed.height;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(processed, 0, 0);
    }
  }, [halftoneOptions]);

  // --- Render Dither to Canvas ---
  const renderDither = useCallback(() => {
    if (!sourceImgRef.current || !ditherCanvasRef.current) return;
    const canvas = ditherCanvasRef.current;
    const processed = processDitherCanvas(sourceImgRef.current, ditherOptions, 1);
    canvas.width = processed.width;
    canvas.height = processed.height;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(processed, 0, 0);
    }
  }, [ditherOptions]);

  // Re-run halftone when options or mode change
  useEffect(() => {
    if (activeStudioMode === "halftone") {
      renderHalftone();
    }
  }, [activeStudioMode, halftoneOptions, imageSize, sourceTick, renderHalftone]);

  // Re-run dither when options or mode change
  useEffect(() => {
    if (activeStudioMode === "dither") {
      renderDither();
    }
  }, [activeStudioMode, ditherOptions, imageSize, sourceTick, renderDither]);

  // --- ASCII Generation ---
  useEffect(() => {
    if (!image || activeStudioMode !== "ascii") {
      setIsGeneratingAscii(false);
      return;
    }

    let cancelled = false;
    const generationKey = JSON.stringify([sourceUrl, asciiOptions]);
    setIsGeneratingAscii(true);
    setGeneratedAsciiKey("");
    setAsciiArt("");
    setColoredIRows([]);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx || cancelled) {
          if (!cancelled) setIsGeneratingAscii(false);
          return;
        }

        const aspect = img.height / img.width;
        const width = asciiOptions.gridWidth;
        const height = Math.max(1, Math.floor(width * aspect * 0.55));
        canvas.width = width;
        canvas.height = height;

        ctx.drawImage(img, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);
        const pixels = imageData.data;

        const charset =
          asciiOptions.charSet === "custom"
            ? asciiOptions.customChars || " "
            : CHAR_SETS[asciiOptions.charSet];
        const rows: string[] = [];
        const processedRows: { char: string; color: string }[][] = [];

        for (let y = 0; y < height; y++) {
          let row = "";
          const coloredRow: { char: string; color: string }[] = [];
          for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            const r = pixels[i];
            const g = pixels[i + 1];
            const b = pixels[i + 2];

            let gray = 0.299 * r + 0.587 * g + 0.114 * b;
            if (asciiOptions.invert) gray = 255 - gray;

            const charIndex = Math.floor((gray / 255) * (charset.length - 1));
            const char = charset[charIndex] || " ";

            row += char;
            coloredRow.push({ char, color: `rgb(${r},${g},${b})` });
          }
          rows.push(row);
          processedRows.push(coloredRow);
        }

        if (!cancelled) {
          setAsciiArt(rows.join("\n"));
          setColoredIRows(processedRows);
          setGeneratedAsciiKey(generationKey);
          setIsGeneratingAscii(false);
        }
      } catch {
        if (!cancelled) {
          setIsGeneratingAscii(false);
          showToast("Could not generate ASCII preview", "error");
        }
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        setIsGeneratingAscii(false);
        showToast("Could not load image for ASCII preview", "error");
      }
    };
    img.src = sourceUrl as string;

    return () => {
      cancelled = true;
    };
  }, [image, sourceUrl, asciiOptions, activeStudioMode, showToast]);

  // --- Handlers: Halftone ---
  const handleResetHalftone = () => {
    setHalftoneOptions({ ...DEFAULT_HALFTONE_OPTIONS });
    showToast("Halftone settings reset");
  };

  const handleRandomizeHalftonePalette = () => {
    const randomHex = () =>
      "#" +
      Math.floor(Math.random() * 16777215)
        .toString(16)
        .padStart(6, "0");
    setHalftoneOptions(prev => ({
      ...prev,
      fgColor: randomHex(),
      bgColor: randomHex(),
    }));
    showToast("Halftone palette randomized");
  };

  const handleDownloadHalftonePNG = async () => {
    if (!sourceImgRef.current) return;
    if (!(await payForDownload("ascii_generation", [itemId("halftone", imageName, halftoneOptions)]))) return;
    const scaledCanvas = processHalftoneCanvas(sourceImgRef.current, halftoneOptions, exportScale);
    const link = document.createElement("a");
    const encoded = encodeCanvas(scaledCanvas);
    link.href = encoded.url;
    link.download = `${imageName.split(".")[0]}_halftone_${exportScale}x.${encoded.ext}`;
    link.click();
    showToast(`Downloaded Halftone PNG (${exportScale}x)!`);
  };

  const handleDownloadHalftoneSVG = async () => {
    if (!sourceImgRef.current) return;
    if (!(await payForDownload("ascii_generation", [itemId("halftone", imageName, halftoneOptions)]))) return;
    const svgString = generateHalftoneSVG(sourceImgRef.current, halftoneOptions);
    const blob = new Blob([svgString], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${imageName.split(".")[0]}_halftone.svg`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("Downloaded Halftone Vector SVG!");
  };

  const handleCopyHalftoneToClipboard = async () => {
    if (!sourceImgRef.current) return;
    if (!(await payForDownload("ascii_generation", [itemId("halftone", imageName, halftoneOptions)]))) return;
    const canvas = processHalftoneCanvas(sourceImgRef.current, halftoneOptions, 1);
    canvas.toBlob(async (blob) => {
      if (blob) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
          showToast("Halftone copied to clipboard!");
        } catch {
          showToast("Clipboard copy failed", "error");
        }
      }
    });
  };

  // --- Handlers: Dither ---
  const handleResetDither = () => {
    setDitherOptions({ ...DEFAULT_DITHER_OPTIONS });
    showToast("Dither settings reset");
  };

  const handleRandomizeDitherPalette = () => {
    const randomHex = () =>
      "#" +
      Math.floor(Math.random() * 16777215)
        .toString(16)
        .padStart(6, "0");
    setDitherOptions(prev => ({
      ...prev,
      colors: [randomHex(), randomHex()],
    }));
    showToast("Dither palette randomized");
  };

  const handleDownloadDitherPNG = async () => {
    if (!sourceImgRef.current) return;
    if (!(await payForDownload("ascii_generation", [itemId("dither", imageName, ditherOptions)]))) return;
    const scaledCanvas = processDitherCanvas(sourceImgRef.current, ditherOptions, exportScale);
    const link = document.createElement("a");
    const encoded = encodeCanvas(scaledCanvas);
    link.href = encoded.url;
    link.download = `${imageName.split(".")[0]}_dither_${exportScale}x.${encoded.ext}`;
    link.click();
    showToast(`Downloaded Dither PNG (${exportScale}x)!`);
  };

  const handleDownloadDitherSVG = async () => {
    if (!sourceImgRef.current) return;
    if (!(await payForDownload("ascii_generation", [itemId("dither", imageName, ditherOptions)]))) return;
    const svgString = generateDitherSVG(sourceImgRef.current, ditherOptions);
    const blob = new Blob([svgString], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${imageName.split(".")[0]}_dither.svg`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("Downloaded Dither Vector SVG!");
  };

  const handleCopyDitherToClipboard = async () => {
    if (!sourceImgRef.current) return;
    if (!(await payForDownload("ascii_generation", [itemId("dither", imageName, ditherOptions)]))) return;
    const canvas = processDitherCanvas(sourceImgRef.current, ditherOptions, 1);
    canvas.toBlob(async (blob) => {
      if (blob) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
          showToast("Dither copied to clipboard!");
        } catch {
          showToast("Clipboard copy failed", "error");
        }
      }
    });
  };

  // --- Handlers: ASCII ---
  const handleCopyAsciiText = async () => {
    if (!(await payForDownload("ascii_generation", [itemId("ascii", asciiArt)]))) return;
    navigator.clipboard.writeText(asciiArt);
    showToast("ASCII text copied to clipboard!");
  };

  const handleDownloadAsciiTxt = async () => {
    if (!(await payForDownload("ascii_generation", [itemId("ascii", asciiArt)]))) return;
    const blob = new Blob([asciiArt], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${imageName.split(".")[0]}_ascii.txt`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("ASCII TXT saved!");
  };

  const getAsciiCanvas = async () => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const colors = getAsciiRenderColors(asciiOptions, isLightTheme);
    const scale = exportScale;
    const charWidth = asciiOptions.fontSize * 0.6 * scale;
    const charHeight = asciiOptions.fontSize * asciiOptions.lineHeight * scale;
    const width = asciiOptions.gridWidth * charWidth;
    const height = coloredIRows.length * charHeight;

    canvas.width = Math.ceil(width + 40 * scale);
    canvas.height = Math.ceil(height + 40 * scale);

    ctx.fillStyle = colors.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.font = `${asciiOptions.fontSize * scale}px monospace`;
    ctx.textBaseline = "top";

    coloredIRows.forEach((row, y) => {
      row.forEach((cell, x) => {
        ctx.fillStyle = asciiOptions.colored ? cell.color : colors.text;
        ctx.fillText(cell.char, 20 * scale + x * charWidth, 20 * scale + y * charHeight);
      });
    });

    return canvas;
  };

  const handleDownloadAsciiPNG = async () => {
    if (!asciiReady) return;
    if (!(await payForDownload("ascii_generation", [itemId("ascii", asciiArt)]))) return;
    const canvas = await getAsciiCanvas();
    if (!canvas) return;
    const link = document.createElement("a");
    const encoded = encodeCanvas(canvas);
    link.href = encoded.url;
    link.download = `${imageName.split(".")[0]}_ascii.${encoded.ext}`;
    link.click();
    showToast("ASCII PNG saved!");
  };

  const handleCopyAsciiPNG = async () => {
    if (!(await payForDownload("ascii_generation", [itemId("ascii", asciiArt)]))) return;
    const canvas = await getAsciiCanvas();
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (blob) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
          showToast("ASCII PNG copied to clipboard!");
        } catch {
          showToast("Copy failed", "error");
        }
      }
    });
  };

  const handleClearAll = () => {
    setSourceImage(null);
    setImageSize({ width: 0, height: 0 });
    sourceImgRef.current = null;
    showToast("Image cleared");
  };

  const handleImageDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsImageDragOver(false);
    const file = Array.from(event.dataTransfer.files).find((item) => item.type.startsWith("image/"));
    if (file) loadImage(file);
    else showToast("Drop an image file to import it", "error");
  };

  const imageReady = Boolean(image) && !isProcessing && imageSize.width > 0;
  const asciiGenerationKey = JSON.stringify([sourceUrl, asciiOptions]);
  const asciiReady = Boolean(image) && !isGeneratingAscii && coloredIRows.length > 0 && generatedAsciiKey === asciiGenerationKey;
  const asciiColors = getAsciiRenderColors(asciiOptions, isLightTheme);
  const modeLabel = activeStudioMode === "halftone" ? "Halftone" : activeStudioMode === "dither" ? "Dither" : "ASCII";
  const downloadCurrent = () => {
    if (activeStudioMode === "halftone") return handleDownloadHalftonePNG();
    if (activeStudioMode === "dither") return handleDownloadDitherPNG();
    return handleDownloadAsciiPNG();
  };

  return (
    <>
      <div className="retro-raster-studio !bg-transparent">
      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 50, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: 20, x: "-50%" }}
            className={`fixed bottom-8 left-1/2 z-50 px-5 py-2.5 rounded-2xl shadow-2xl border text-xs font-semibold flex items-center gap-2.5 backdrop-blur-xl ${
              toast.type === "success"
                ? "bg-[color-mix(in_srgb,var(--s-surface-low)_95%,transparent)] border-primary/40 text-primary"
                : "bg-red-500/20 border-red-500/30 text-red-400"
            }`}
          >
            {toast.type === "success" ? <Check size={14} className="text-primary" /> : <X size={14} />}
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
      <StudioWorkspace
        canvasClassName={!image ? "studio-empty-canvas" : ""}
        badge={<span className="studio-chip">{sourceImage?.name ?? "No image"}</span>}
        centerActions={
          <div className="studio-hud-toggle flex items-center gap-1">
            {(["halftone", "dither", "ascii"] as StudioMode[]).map((mode) => (
              <button key={mode} type="button" className="studio-hbtn" data-active={activeStudioMode === mode} onClick={() => setActiveStudioMode(mode)}>
                {mode === "halftone" ? "Halftone" : mode === "dither" ? "Dither" : "ASCII"}
              </button>
            ))}
          </div>
        }
        exportOptions={[{ label: "Download image", onClick: downloadCurrent }]}
        exportDisabled={!imageReady || (activeStudioMode === "ascii" && !asciiReady)}
        hudLeft={
          <>
            <span className="text-[12px] font-semibold text-[var(--s-on-surface-variant)]">Raster Output</span>
            <span className="studio-chip studio-mono">{modeLabel}</span>
            <span className="studio-mono hidden text-[12px] text-[var(--primary)] sm:inline">{imageSize.width > 0 ? `${imageSize.width} × ${imageSize.height} px` : "No image"}</span>
          </>
        }
        hudRight={
          <>
            <div className="flex items-center gap-1">
              <button type="button" className="studio-hbtn" onClick={() => setZoom((prev) => Math.max(10, prev - 10))} title="Zoom Out">-</button>
              <span className="studio-mono w-10 text-center text-[12px]">{zoom}%</span>
              <button type="button" className="studio-hbtn" onClick={() => setZoom((prev) => Math.min(400, prev + 10))} title="Zoom In">+</button>
              <button type="button" className="studio-hbtn" onClick={() => setZoom(84)} title="Reset Zoom">Fit</button>
            </div>
            <button type="button" className="studio-hbtn" data-active={compareSource} aria-pressed={compareSource} onClick={() => setCompareSource((v) => !v)} disabled={!image} title="Show the source image next to the output">Compare</button>
            <button type="button" className="studio-hbtn !hidden sm:!inline-flex" onClick={() => fileInputRef.current?.click()}>Upload Image</button>
          </>
        }
        inspectorChip={modeLabel}
        inspector={
          <div className="retro-raster-studio space-y-3 p-4">
            <SegmentedToggle<RasterTab>
              ariaLabel="Settings section"
              columns={activeStudioMode === "ascii" ? 4 : 6}
              value={activeStudioMode === "ascii" && (rasterTab === "style" || rasterTab === "color") ? "adjust" : rasterTab}
              onChange={setRasterTab}
              options={[
                { id: "image", label: "Image" },
                { id: "adjust", label: "Adjust" },
                ...(activeStudioMode === "ascii" ? [] : [{ id: "style" as const, label: "Style" }, { id: "color" as const, label: "Color" }]),
                { id: "effects" as const, label: "Effects" },
                { id: "output", label: "Output" },
              ]}
            />
            <div className="grid grid-cols-3 gap-2 md:hidden">
              {(["halftone", "dither", "ascii"] as StudioMode[]).map((mode) => (
                <button key={mode} type="button" className="studio-row-btn text-center" data-active={activeStudioMode === mode} onClick={() => setActiveStudioMode(mode)}>
                  {mode === "halftone" ? "Halftone" : mode === "dither" ? "Dither" : "ASCII"}
                </button>
              ))}
            </div>
            {/* Section: Import Image */}
            {rasterTab === "image" && (
<div className="border border-[var(--s-outline-variant)] rounded-xl bg-[var(--s-surface-low)] overflow-hidden">
              <button
                
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--s-on-surface)] cursor-default"
              >
                <div className="flex items-center gap-2">
                  <Upload size={14} className="text-primary" />
                  <span>Import Image</span>
                </div>
                
              </button>

              {true && (
                <div className="p-3 border-t border-[var(--s-outline-variant)] space-y-3">
                  {/* Image preview box */}
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(event) => {
                      event.preventDefault();
                      setIsImageDragOver(true);
                    }}
                    onDragLeave={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                        setIsImageDragOver(false);
                      }
                    }}
                    onDrop={handleImageDrop}
                    className={`relative aspect-square max-h-[160px] w-full rounded-xl border border-dashed bg-[var(--s-surface-lowest)] flex flex-col items-center justify-center p-3 cursor-pointer group transition overflow-hidden ${
                      isImageDragOver
                        ? "border-primary bg-primary/10"
                        : "border-[var(--s-outline-variant)] hover:border-primary/60"
                    }`}
                  >
                    {image ? (
                      <div className="relative w-full h-full">
                        <NextImage
                          src={image}
                          alt="Imported"
                          fill
                          unoptimized
                          className="object-contain"
                        />
                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity rounded-lg">
                          <span className="text-[13px] font-semibold text-white bg-black/80 px-2 py-1 rounded">
                            Change Image
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-center">
                        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                          <Upload size={18} />
                        </div>
                        <span className="text-xs font-medium text-[var(--s-on-surface)]">Drop an image or click to browse</span>
                        <span className="text-[12px] text-[var(--s-on-surface-variant)]">Supports PNG, JPG, WebP</span>
                      </div>
                    )}
                    {isProcessing && (
                      <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center gap-2 bg-[color-mix(in_srgb,var(--s-surface-lowest)_85%,transparent)] text-xs font-medium text-primary">
                        <RefreshCw size={14} className="animate-spin" />
                        Processing image
                      </div>
                    )}
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) loadImage(file);
                      }}
                      accept="image/*"
                      className="hidden"
                    />
                  </div>

                  {/* Buttons */}
                  <div className="flex gap-2">
                    <button
                      onClick={handleClearAll}
                      className="flex-1 py-2 px-3 bg-primary hover:bg-[var(--primary-hover)] text-[var(--brand-ink,#071b17)] font-black text-xs rounded-xl shadow-md transition"
                    >
                      CLEAR ALL
                    </button>
                    <button
                      onClick={() => {
                        if (activeStudioMode === "halftone") handleResetHalftone();
                        else if (activeStudioMode === "dither") handleResetDither();
                        else setAsciiOptions({
                          gridWidth: 150,
                          fontSize: 10,
                          lineHeight: 0.6,
                          charSet: "standard",
                          customChars: "",
                          invert: false,
                          colored: false,
                          textColor: "inherit",
                          backgroundColor: "transparent",
                        });
                      }}
                      className="flex-1 py-2 px-3 bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] text-[var(--s-on-surface)] border border-[var(--s-outline-variant)] text-xs font-semibold rounded-xl transition"
                    >
                      RESET SETTINGS
                    </button>
                  </div>
                </div>
              )}
            </div>
)}

            {/* --- HALFTONE SPECIFIC CONTROLS --- */}
            {activeStudioMode === "halftone" && (
              <>
                {/* Canvas & Adjustments */}
                {rasterTab === "adjust" && (
<div className="border border-[var(--s-outline-variant)] rounded-xl bg-[var(--s-surface-low)] overflow-hidden">
                  <button
                    
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--s-on-surface)] cursor-default"
                  >
                    <div className="flex items-center gap-2">
                      <Sliders size={14} className="text-primary" />
                      <span>Canvas & Adjustments</span>
                    </div>
                    
                  </button>

                  {true && (
                    <div className="p-3 border-t border-[var(--s-outline-variant)] space-y-3 text-xs">
                      {/* Algorithm */}
                      <div className="space-y-1">
                        <label className="text-[13px] text-[var(--s-on-surface-variant)]">Algorithm</label>
                        <ThemedSelect
                          value={halftoneOptions.algorithm}
                          onChange={(value) => setHalftoneOptions((current) => ({ ...current, algorithm: value as any }))}
                          ariaLabel="Algorithm"
                          portalMenu
                          className="w-full"
                          options={[
                            { value: "am", label: "Amplitude Modulation" },
                            { value: "fm", label: "Frequency Modulation" },
                            { value: "dotGain", label: "Dot Gain / Concentric" },
                          ]}
                        />
                      </div>

                      {/* Fit Mode */}
                      <div className="space-y-1">
                        <label className="text-[13px] text-[var(--s-on-surface-variant)]">Fit Mode</label>
                        <ThemedSelect
                          value={halftoneOptions.fitMode}
                          onChange={(value) => setHalftoneOptions((current) => ({ ...current, fitMode: value as any }))}
                          ariaLabel="Fit mode"
                          portalMenu
                          className="w-full"
                          options={[
                            { value: "fit", label: "Fit" },
                            { value: "fill", label: "Fill" },
                            { value: "original", label: "Original" },
                          ]}
                        />
                      </div>

                      <SliderRow label="Blur" value={halftoneOptions.blur} min={0} max={20} step={1} onChange={(blur) => setHalftoneOptions(p => ({ ...p, blur }))} />
                      <SliderRow label="Gamma" value={halftoneOptions.gamma} min={0.1} max={3.0} step={0.1} onChange={(gamma) => setHalftoneOptions(p => ({ ...p, gamma }))} />
                      <SliderRow label="Contrast" value={halftoneOptions.contrast} min={-100} max={100} step={1} onChange={(contrast) => setHalftoneOptions(p => ({ ...p, contrast }))} />
                    </div>
                  )}
                </div>
)}

                {/* Grid Settings */}
                {rasterTab === "style" && (
<div className="border border-[var(--s-outline-variant)] rounded-xl bg-[var(--s-surface-low)] overflow-hidden">
                  <button
                    
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--s-on-surface)] cursor-default"
                  >
                    <div className="flex items-center gap-2">
                      <Grid3X3 size={14} className="text-primary" />
                      <span>Grid Settings</span>
                    </div>
                    
                  </button>

                  {true && (
                    <div className="p-3 border-t border-[var(--s-outline-variant)] space-y-3 text-xs">
                      {/* Grid Type */}
                      <div className="space-y-1">
                        <label className="text-[13px] text-[var(--s-on-surface-variant)]">Grid Type</label>
                        <ThemedSelect
                          value={halftoneOptions.gridType}
                          onChange={(value) => setHalftoneOptions((current) => ({ ...current, gridType: value as any }))}
                          ariaLabel="Grid type"
                          portalMenu
                          className="w-full"
                          options={[
                            { value: "square", label: "Square" },
                            { value: "hexagonal", label: "Hexagonal" },
                            { value: "radial", label: "Radial" },
                          ]}
                        />
                      </div>

                      <SliderRow label="Spacing" value={halftoneOptions.spacing} min={4} max={40} step={1} onChange={(spacing) => setHalftoneOptions(p => ({ ...p, spacing }))} />
                      <SliderRow label="Rotation" value={halftoneOptions.rotation} min={0} max={360} step={1} unit="°" onChange={(rotation) => setHalftoneOptions(p => ({ ...p, rotation }))} />
                    </div>
                  )}
                </div>
)}

                {/* Sampling & Channels */}
                {rasterTab === "style" && (
<div className="border border-[var(--s-outline-variant)] rounded-xl bg-[var(--s-surface-low)] overflow-hidden">
                  <button
                    
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--s-on-surface)] cursor-default"
                  >
                    <div className="flex items-center gap-2">
                      <Layers size={14} className="text-primary" />
                      <span>Sampling & Channels</span>
                    </div>
                    
                  </button>

                  {true && (
                    <div className="p-3 border-t border-[var(--s-outline-variant)] space-y-3 text-xs">
                      <div className="space-y-1">
                        <label className="text-[13px] text-[var(--s-on-surface-variant)]">Channel</label>
                        <ThemedSelect
                          value={halftoneOptions.channel}
                          onChange={(value) => setHalftoneOptions((current) => ({ ...current, channel: value as any }))}
                          ariaLabel="Color channel"
                          portalMenu
                          className="w-full"
                          options={[
                            { value: "invLum", label: "Inverse Luminance" },
                            { value: "lum", label: "Luminance" },
                            { value: "red", label: "Red" },
                            { value: "green", label: "Green" },
                            { value: "blue", label: "Blue" },
                          ]}
                        />
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[13px] text-[var(--s-on-surface)]">Invert Channel</span>
                        <input
                          type="checkbox"
                          checked={halftoneOptions.invertChannel}
                          onChange={(e) => setHalftoneOptions(p => ({ ...p, invertChannel: e.target.checked }))}
                          className="w-4 h-4 accent-primary cursor-pointer"
                        />
                      </div>
                    </div>
                  )}
                </div>
)}

                {/* Dots & Patterns */}
                {rasterTab === "style" && (
<div className="border border-[var(--s-outline-variant)] rounded-xl bg-[var(--s-surface-low)] overflow-hidden">
                  <button
                    
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--s-on-surface)] cursor-default"
                  >
                    <div className="flex items-center gap-2">
                      <CircleDot size={14} className="text-primary" />
                      <span>Dots & Patterns</span>
                    </div>
                    
                  </button>

                  {true && (
                    <div className="p-3 border-t border-[var(--s-outline-variant)] space-y-3 text-xs">
                      <div className="space-y-1">
                        <label className="text-[13px] text-[var(--s-on-surface-variant)]">Style</label>
                        <ThemedSelect
                          value={halftoneOptions.dotStyle}
                          onChange={(value) => setHalftoneOptions((current) => ({ ...current, dotStyle: value as any }))}
                          ariaLabel="Dot style"
                          portalMenu
                          className="w-full"
                          options={[
                            { value: "circle", label: "Circle" },
                            { value: "square", label: "Square" },
                            { value: "diamond", label: "Diamond" },
                            { value: "cross", label: "Cross" },
                            { value: "ring", label: "Ring" },
                            { value: "line", label: "Line / Stripe" },
                          ]}
                        />
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-[13px] text-[var(--s-on-surface)]">Outline Mode</span>
                        <input
                          type="checkbox"
                          checked={halftoneOptions.outlineMode}
                          onChange={(e) => setHalftoneOptions(p => ({ ...p, outlineMode: e.target.checked }))}
                          className="w-4 h-4 accent-primary cursor-pointer"
                        />
                      </div>

                      <SliderRow label="Min Size" value={halftoneOptions.minSize} min={0} max={1.0} step={0.05} onChange={(minSize) => setHalftoneOptions(p => ({ ...p, minSize }))} />
                      <SliderRow label="Max Size" value={halftoneOptions.maxSize} min={0.1} max={2.5} step={0.05} onChange={(maxSize) => setHalftoneOptions(p => ({ ...p, maxSize }))} />
                      <SliderRow label="Global Size" value={halftoneOptions.globalSize} min={0.1} max={3.0} step={0.1} onChange={(globalSize) => setHalftoneOptions(p => ({ ...p, globalSize }))} />
                    </div>
                  )}
                </div>
)}

                {/* Colors & Palette */}
                {rasterTab === "color" && (
<div className="border border-[var(--s-outline-variant)] rounded-xl bg-[var(--s-surface-low)] overflow-hidden">
                  <button
                    
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--s-on-surface)] cursor-default"
                  >
                    <div className="flex items-center gap-2">
                      <Palette size={14} className="text-primary" />
                      <span>Colors & Palette</span>
                    </div>
                    
                  </button>

                  {true && (
                    <div className="p-3 border-t border-[var(--s-outline-variant)] space-y-3 text-xs">
                      <div className="flex items-center gap-3">
                        <div className="flex flex-col gap-1 items-center">
                          <span className="text-[12px] text-[var(--s-on-surface-variant)]">Dots</span>
                          <input
                            type="color"
                            value={halftoneOptions.fgColor}
                            onChange={(e) => setHalftoneOptions(p => ({ ...p, fgColor: e.target.value }))}
                            className="w-10 h-10 rounded-lg cursor-pointer border border-[var(--s-outline-variant)] p-0.5 bg-transparent"
                          />
                        </div>
                        <div className="flex flex-col gap-1 items-center">
                          <span className="text-[12px] text-[var(--s-on-surface-variant)]">Background</span>
                          <input
                            type="color"
                            value={halftoneOptions.bgColor}
                            onChange={(e) => setHalftoneOptions(p => ({ ...p, bgColor: e.target.value }))}
                            className="w-10 h-10 rounded-lg cursor-pointer border border-[var(--s-outline-variant)] p-0.5 bg-transparent"
                          />
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <button
                          onClick={handleRandomizeHalftonePalette}
                          className="flex-1 py-1.5 bg-primary hover:bg-[var(--primary-hover)] text-[var(--brand-ink,#071b17)] font-bold text-xs rounded-lg transition"
                        >
                          Randomize
                        </button>
                        <button
                          onClick={() => setHalftoneOptions(p => ({ ...p, fgColor: "#ffffff", bgColor: "#000000" }))}
                          className="flex-1 py-1.5 bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] text-[var(--s-on-surface)] border border-[var(--s-outline-variant)] text-xs rounded-lg transition"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                  )}
                </div>
)}

                {/* Export */}
                {rasterTab === "effects" && (
              <div className="space-y-3 rounded-xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] p-4">
                <div className="flex gap-1.5">
                  <input value={presetName} onChange={(e) => setPresetName(e.target.value)} placeholder="Preset name" aria-label="Preset name" maxLength={30} className="!h-9 min-w-0 flex-1 !rounded-lg !border !border-[var(--s-outline-variant)] !bg-[var(--s-surface-container)] !px-3 !py-0 !text-[13px] !text-[var(--s-on-surface)]" />
                  <button type="button" disabled={!presetName.trim()} onClick={() => {
                    const options = activeStudioMode === "halftone" ? halftoneOptions : activeStudioMode === "dither" ? ditherOptions : asciiOptions;
                    setPresets((prev) => [...prev.filter((x) => x.name !== presetName.trim()), { id: String(Date.now()), name: presetName.trim(), mode: activeStudioMode, fx, options }].slice(-12));
                    setPresetName("");
                  }} className="h-9 rounded-lg border border-[var(--s-outline-variant)] px-3 text-[13px] font-medium text-[var(--s-on-surface)] hover:bg-[var(--s-surface-high)] disabled:opacity-40">Save</button>
                </div>
                {presets.filter((x) => x.mode === activeStudioMode).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {presets.filter((x) => x.mode === activeStudioMode).map((x) => (
                      <span key={x.id} className="inline-flex h-8 items-center overflow-hidden rounded-lg border border-[var(--s-outline-variant)] text-[13px]">
                        <button type="button" className="h-full px-2.5 text-[var(--s-on-surface)] hover:bg-[var(--s-surface-high)]" onClick={() => {
                          setFx({ ...DEFAULT_RASTER_FX, ...x.fx });
                          if (x.mode === "halftone") setHalftoneOptions({ ...DEFAULT_HALFTONE_OPTIONS, ...(x.options as object) } as HalftoneOptions);
                          else if (x.mode === "dither") setDitherOptions({ ...DEFAULT_DITHER_OPTIONS, ...(x.options as object) } as DitherOptions);
                          else setAsciiOptions((prev) => ({ ...prev, ...(x.options as object) }) as ASCIIOptions);
                        }}>{x.name}</button>
                        <button type="button" aria-label={`Delete preset ${x.name}`} className="h-full border-l border-[var(--s-outline-variant)] px-2 text-[var(--s-on-surface-variant)] hover:bg-red-500/15 hover:text-red-400" onClick={() => setPresets((prev) => prev.filter((p) => p.id !== x.id))}>×</button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="border-t border-[var(--s-outline-variant)]" />
                <div className="space-y-5">
                <div className="space-y-3">
                  <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Rotate">
                    {([0, 90, 180, 270] as const).map((deg) => (
                      <button key={deg} type="button" aria-pressed={fx.rotate === deg} onClick={() => setFx((p) => ({ ...p, rotate: deg }))} className={`h-9 rounded-lg border text-[13px] font-medium ${fx.rotate === deg ? "border-[var(--s-on-surface-variant)] bg-[var(--s-surface-high)] text-[var(--s-on-surface)]" : "border-[var(--s-outline-variant)] text-[var(--s-on-surface-variant)] hover:bg-[var(--s-surface-high)]"}`}>{deg}°</button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button type="button" aria-pressed={fx.flipH} onClick={() => setFx((p) => ({ ...p, flipH: !p.flipH }))} className={`h-9 rounded-lg border text-[13px] font-medium ${fx.flipH ? "border-[var(--s-on-surface-variant)] bg-[var(--s-surface-high)] text-[var(--s-on-surface)]" : "border-[var(--s-outline-variant)] text-[var(--s-on-surface-variant)] hover:bg-[var(--s-surface-high)]"}`}>Flip horizontal</button>
                    <button type="button" aria-pressed={fx.flipV} onClick={() => setFx((p) => ({ ...p, flipV: !p.flipV }))} className={`h-9 rounded-lg border text-[13px] font-medium ${fx.flipV ? "border-[var(--s-on-surface-variant)] bg-[var(--s-surface-high)] text-[var(--s-on-surface)]" : "border-[var(--s-outline-variant)] text-[var(--s-on-surface-variant)] hover:bg-[var(--s-surface-high)]"}`}>Flip vertical</button>
                  </div>
                  <ToggleRow label="Invert" checked={fx.invert} onChange={(invert) => setFx((p) => ({ ...p, invert }))} />
                  <SliderRow label="Threshold" value={fx.threshold} min={0} max={255} step={1} onChange={(threshold) => setFx((p) => ({ ...p, threshold }))} />
                </div>
                <div className="border-t border-[var(--s-outline-variant)]" />
                <SliderRow label="Pixelate" value={fx.pixelate} min={0} max={64} step={1} unit="px" onChange={(pixelate) => setFx((p) => ({ ...p, pixelate }))} />
                <SliderRow label="Edge outline" value={fx.edge} min={0} max={100} step={1} unit="%" onChange={(edge) => setFx((p) => ({ ...p, edge }))} />
                <SliderRow label="Glitch" value={fx.glitch} min={0} max={100} step={1} unit="%" onChange={(glitch) => setFx((p) => ({ ...p, glitch }))} />
                <SliderRow label="Scanlines" value={fx.scanlines} min={0} max={100} step={1} unit="%" onChange={(scanlines) => setFx((p) => ({ ...p, scanlines }))} />
                {fx.scanlines > 0 && <SliderRow label="Line gap" value={fx.scanlineGap} min={2} max={16} step={1} unit="px" onChange={(scanlineGap) => setFx((p) => ({ ...p, scanlineGap }))} />}
                <SliderRow label="Grain" value={fx.grain} min={0} max={100} step={1} unit="%" onChange={(grain) => setFx((p) => ({ ...p, grain }))} />
                <ToggleRow label="Duotone" checked={fx.duotone} onChange={(duotone) => setFx((p) => ({ ...p, duotone }))} />
                {fx.duotone && (
                  <>
                    <ColorField label="Shadows" value={fx.duotoneDark} onChange={(duotoneDark) => setFx((p) => ({ ...p, duotoneDark }))} />
                    <ColorField label="Highlights" value={fx.duotoneLight} onChange={(duotoneLight) => setFx((p) => ({ ...p, duotoneLight }))} />
                  </>
                )}
                <button type="button" className="h-9 w-full rounded-lg border border-[var(--s-outline-variant)] text-[13px] font-medium text-[var(--s-on-surface)] hover:bg-[var(--s-surface-high)] disabled:opacity-40" disabled={!rasterFxActive(fx)} onClick={() => setFx(DEFAULT_RASTER_FX)}>Reset effects</button>
                </div>
              </div>
            )}
            {rasterTab === "output" && (
<div className="border border-[var(--s-outline-variant)] rounded-xl bg-[var(--s-surface-low)] overflow-hidden">
                  <button
                    
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--s-on-surface)] cursor-default"
                  >
                    <div className="flex items-center gap-2">
                      <Download size={14} className="text-primary" />
                      <span>Export</span>
                    </div>
                    
                  </button>

                  {true && (
                    <div className="p-3 border-t border-[var(--s-outline-variant)] space-y-2.5 text-xs">
                      <div className="space-y-1">
                        <label className="text-[13px] text-[var(--s-on-surface-variant)]">Image format</label>
                        <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Image format">
                          {(["png", "jpg", "webp"] as const).map((f) => (
                            <button key={f} type="button" role="radio" aria-checked={imgFormat === f} onClick={() => setImgFormat(f)} className={`h-9 rounded-lg border text-[13px] font-medium uppercase ${imgFormat === f ? "border-[var(--s-on-surface-variant)] bg-[var(--s-surface-high)] text-[var(--s-on-surface)]" : "border-[var(--s-outline-variant)] text-[var(--s-on-surface-variant)] hover:bg-[var(--s-surface-high)]"}`}>{f}</button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[13px] text-[var(--s-on-surface-variant)]">Scale</label>
                        <ThemedSelect
                          value={String(exportScale)}
                          onChange={(value) => setExportScale(Number(value))}
                          ariaLabel="Halftone PNG scale"
                          portalMenu
                          className="w-full"
                          options={[
                            { value: "1", label: "1x Scale" },
                            { value: "2", label: "2x Scale" },
                            { value: "3", label: "3x Scale" },
                            { value: "4", label: "4x Scale" },
                          ]}
                        />
                      </div>

                      <button
                        onClick={handleDownloadHalftonePNG}
                        disabled={!imageReady}
                        className="w-full py-2.5 bg-primary hover:bg-[var(--primary-hover)] disabled:opacity-40 text-[var(--brand-ink,#071b17)] font-black text-xs rounded-xl shadow-md transition"
                      >
                        Download image
                      </button>
                      <button
                        onClick={handleDownloadHalftoneSVG}
                        disabled={!imageReady}
                        className="w-full py-2 bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] disabled:opacity-40 text-[var(--s-on-surface)] border border-[var(--s-outline-variant)] text-xs font-semibold rounded-xl transition"
                      >
                        Download SVG (Vector)
                      </button>
                      <button
                        onClick={handleCopyHalftoneToClipboard}
                        disabled={!imageReady}
                        className="w-full py-2 bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] disabled:opacity-40 text-[var(--s-on-surface)] border border-[var(--s-outline-variant)] text-xs font-semibold rounded-xl transition"
                      >
                        Copy to Clipboard
                      </button>
                    </div>
                  )}
                </div>
)}
              </>
            )}

            {/* --- DITHER SPECIFIC CONTROLS --- */}
            {activeStudioMode === "dither" && (
              <>
                {/* Image Adjustments */}
                {rasterTab === "adjust" && (
<div className="border border-[var(--s-outline-variant)] rounded-xl bg-[var(--s-surface-low)] overflow-hidden">
                  <button
                    
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--s-on-surface)] cursor-default"
                  >
                    <div className="flex items-center gap-2">
                      <Sliders size={14} className="text-primary" />
                      <span>Image Adjustments</span>
                    </div>
                    
                  </button>

                  {true && (
                    <div className="p-3 border-t border-[var(--s-outline-variant)] space-y-2.5 text-xs">
                      <SliderRow label="Highlights" value={ditherOptions.highlights} min={-100} max={100} step={1} onChange={(highlights) => setDitherOptions(p => ({ ...p, highlights }))} />
                      <SliderRow label="Midtones" value={ditherOptions.midtones} min={-100} max={100} step={1} onChange={(midtones) => setDitherOptions(p => ({ ...p, midtones }))} />
                      <SliderRow label="Shadows" value={ditherOptions.shadows} min={-100} max={100} step={1} onChange={(shadows) => setDitherOptions(p => ({ ...p, shadows }))} />
                      <SliderRow label="Brightness" value={ditherOptions.brightness} min={-100} max={100} step={1} onChange={(brightness) => setDitherOptions(p => ({ ...p, brightness }))} />
                      <SliderRow label="Contrast" value={ditherOptions.contrast} min={-100} max={100} step={1} onChange={(contrast) => setDitherOptions(p => ({ ...p, contrast }))} />

                      {/* Invert Source */}
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[13px] text-[var(--s-on-surface)]">Invert Source</span>
                        <input
                          type="checkbox"
                          checked={ditherOptions.invertSource}
                          onChange={(e) => setDitherOptions(p => ({ ...p, invertSource: e.target.checked }))}
                          className="w-4 h-4 accent-primary cursor-pointer"
                        />
                      </div>
                    </div>
                  )}
                </div>
)}

                {/* Algorithm */}
                {rasterTab === "style" && (
<div className="border border-[var(--s-outline-variant)] rounded-xl bg-[var(--s-surface-low)] overflow-hidden">
                  <button
                    
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--s-on-surface)] cursor-default"
                  >
                    <div className="flex items-center gap-2">
                      <Cpu size={14} className="text-primary" />
                      <span>Algorithm</span>
                    </div>
                    
                  </button>

                  {true && (
                    <div className="p-3 border-t border-[var(--s-outline-variant)] space-y-2.5 text-xs">
                      {/* Method */}
                      <div className="space-y-1">
                        <label className="text-[13px] text-[var(--s-on-surface-variant)]">Method</label>
                        <ThemedSelect
                          value={ditherOptions.method}
                          onChange={(value) => setDitherOptions((current) => ({ ...current, method: value as any }))}
                          ariaLabel="Dither method"
                          portalMenu
                          className="w-full"
                          options={[
                            { value: "bayer8", label: "Bayer 8×8 (Classic)" },
                            { value: "bayer4", label: "Bayer 4×4" },
                            { value: "bayer2", label: "Bayer 2×2" },
                            { value: "floydSteinberg", label: "Floyd-Steinberg" },
                            { value: "atkinson", label: "Atkinson (Mac Classic)" },
                            { value: "sierraLite", label: "Sierra Lite" },
                            { value: "burkes", label: "Burkes" },
                            { value: "stucki", label: "Stucki" },
                            { value: "noise", label: "Random Noise" },
                          ]}
                        />
                      </div>

                      <SliderRow label="Pixel Size" value={ditherOptions.pixelSize} min={1} max={16} step={1} onChange={(pixelSize) => setDitherOptions(p => ({ ...p, pixelSize }))} />
                      <SliderRow label="Filter Threshold" value={ditherOptions.filterThreshold} min={0} max={255} step={1} onChange={(filterThreshold) => setDitherOptions(p => ({ ...p, filterThreshold }))} />
                    </div>
                  )}
                </div>
)}

                {/* Image Effects */}
                {rasterTab === "style" && (
<div className="border border-[var(--s-outline-variant)] rounded-xl bg-[var(--s-surface-low)] overflow-hidden">
                  <button
                    
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--s-on-surface)] cursor-default"
                  >
                    <div className="flex items-center gap-2">
                      <Sparkles size={14} className="text-primary" />
                      <span>Image Effects</span>
                    </div>
                    
                  </button>

                  {true && (
                    <div className="p-3 border-t border-[var(--s-outline-variant)] space-y-2.5 text-xs">
                      <SliderRow label="Blur" value={ditherOptions.blur} min={0} max={20} step={1} onChange={(blur) => setDitherOptions(p => ({ ...p, blur }))} />
                      <SliderRow label="Grain" value={ditherOptions.grain} min={0} max={100} step={1} onChange={(grain) => setDitherOptions(p => ({ ...p, grain }))} />
                      <SliderRow label="Posterize" value={ditherOptions.posterize} min={0} max={16} step={1} onChange={(posterize) => setDitherOptions(p => ({ ...p, posterize }))} />
                      <SliderRow label="Pixelate" value={ditherOptions.pixelate} min={0} max={20} step={1} onChange={(pixelate) => setDitherOptions(p => ({ ...p, pixelate }))} />
                    </div>
                  )}
                </div>
)}

                {/* Colors & Palette */}
                {rasterTab === "color" && (
<div className="border border-[var(--s-outline-variant)] rounded-xl bg-[var(--s-surface-low)] overflow-hidden">
                  <button
                    
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--s-on-surface)] cursor-default"
                  >
                    <div className="flex items-center gap-2">
                      <Palette size={14} className="text-primary" />
                      <span>Colors & Palette</span>
                    </div>
                    
                  </button>

                  {true && (
                    <div className="p-3 border-t border-[var(--s-outline-variant)] space-y-3 text-xs">
                      <div className="space-y-1">
                        <label className="text-[13px] text-[var(--s-on-surface-variant)]">Color Palette</label>
                        <ThemedSelect
                          value={String(ditherOptions.colorCount)}
                          onChange={(value) => {
                            const val = value as any;
                            setDitherOptions(p => ({
                              ...p,
                              colorCount: val,
                              colors: PRESET_PALETTES[val] || PRESET_PALETTES['2'],
                            }));
                          }}
                          ariaLabel="Color palette"
                          portalMenu
                          className="w-full"
                          options={[
                            { value: "2", label: "2 Colors (Custom / 1-Bit)" },
                            { value: "4", label: "Game Boy (4 Colors)" },
                            { value: "cyberpunk", label: "Cyberpunk Neon" },
                            { value: "amber", label: "Amber CRT Monochrome" },
                            { value: "sepia", label: "Vintage Sepia Newspaper" },
                          ]}
                        />
                      </div>

                      {/* Swatches */}
                      <div className="flex flex-wrap gap-2 items-center">
                        {ditherOptions.colors.map((c, idx) => (
                          <div key={idx} className="relative">
                            <input
                              type="color"
                              value={c}
                              onChange={(e) => {
                                const newC = [...ditherOptions.colors];
                                newC[idx] = e.target.value;
                                setDitherOptions(p => ({ ...p, colors: newC }));
                              }}
                              className="w-8 h-8 rounded-lg cursor-pointer border border-[var(--s-outline-variant)] p-0.5 bg-transparent"
                            />
                          </div>
                        ))}
                      </div>

                      <button
                        onClick={handleRandomizeDitherPalette}
                        className="w-full py-1.5 bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] text-[var(--s-on-surface)] border border-[var(--s-outline-variant)] text-xs font-semibold rounded-lg transition"
                      >
                        Randomize Palette
                      </button>
                    </div>
                  )}
                </div>
)}

                {/* Export */}
                {rasterTab === "output" && (
<div className="border border-[var(--s-outline-variant)] rounded-xl bg-[var(--s-surface-low)] overflow-hidden">
                  <button
                    
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--s-on-surface)] cursor-default"
                  >
                    <div className="flex items-center gap-2">
                      <Download size={14} className="text-primary" />
                      <span>Export</span>
                    </div>
                    
                  </button>

                  {true && (
                    <div className="p-3 border-t border-[var(--s-outline-variant)] space-y-2.5 text-xs">
                      <div className="space-y-1">
                        <label className="text-[13px] text-[var(--s-on-surface-variant)]">Image format</label>
                        <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Image format">
                          {(["png", "jpg", "webp"] as const).map((f) => (
                            <button key={f} type="button" role="radio" aria-checked={imgFormat === f} onClick={() => setImgFormat(f)} className={`h-9 rounded-lg border text-[13px] font-medium uppercase ${imgFormat === f ? "border-[var(--s-on-surface-variant)] bg-[var(--s-surface-high)] text-[var(--s-on-surface)]" : "border-[var(--s-outline-variant)] text-[var(--s-on-surface-variant)] hover:bg-[var(--s-surface-high)]"}`}>{f}</button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[13px] text-[var(--s-on-surface-variant)]">Scale</label>
                        <ThemedSelect
                          value={String(exportScale)}
                          onChange={(value) => setExportScale(Number(value))}
                          ariaLabel="Dither PNG scale"
                          portalMenu
                          className="w-full"
                          options={[
                            { value: "1", label: "1x Scale" },
                            { value: "2", label: "2x Scale" },
                            { value: "3", label: "3x Scale" },
                            { value: "4", label: "4x Scale" },
                          ]}
                        />
                      </div>

                      <button
                        onClick={handleDownloadDitherPNG}
                        disabled={!imageReady}
                        className="w-full py-2.5 bg-primary hover:bg-[var(--primary-hover)] disabled:opacity-40 text-[var(--brand-ink,#071b17)] font-black text-xs rounded-xl shadow-md transition"
                      >
                        Download image
                      </button>
                      <button
                        onClick={handleDownloadDitherSVG}
                        disabled={!imageReady}
                        className="w-full py-2 bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] disabled:opacity-40 text-[var(--s-on-surface)] border border-[var(--s-outline-variant)] text-xs font-semibold rounded-xl transition"
                      >
                        Download SVG (Vector)
                      </button>
                      <button
                        onClick={handleCopyDitherToClipboard}
                        disabled={!imageReady}
                        className="w-full py-2 bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] disabled:opacity-40 text-[var(--s-on-surface)] border border-[var(--s-outline-variant)] text-xs font-semibold rounded-xl transition"
                      >
                        Copy to Clipboard
                      </button>
                    </div>
                  )}
                </div>
)}
              </>
            )}

            {/* --- ASCII SPECIFIC CONTROLS --- */}
            {activeStudioMode === "ascii" && (
              <>
                {/* Settings Section */}
                {rasterTab === "adjust" && (
<div className="border border-[var(--s-outline-variant)] rounded-xl bg-[var(--s-surface-low)] overflow-hidden">
                  <button
                    
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--s-on-surface)] cursor-default"
                  >
                    <div className="flex items-center gap-2">
                      <Terminal size={14} className="text-primary" />
                      <span>Grid & Characters</span>
                    </div>
                    
                  </button>

                  {true && (
                    <div className="p-3 border-t border-[var(--s-outline-variant)] space-y-3 text-xs">
                      <SliderRow label="Grid width" value={asciiOptions.gridWidth} min={10} max={400} step={1} onChange={(gridWidth) => setAsciiOptions(p => ({ ...p, gridWidth }))} />
                      <SliderRow label="Font size" value={asciiOptions.fontSize} min={5} max={20} step={1} unit="px" onChange={(fontSize) => setAsciiOptions(p => ({ ...p, fontSize }))} />
                      <SliderRow label="Line height" value={asciiOptions.lineHeight} min={0.1} max={2.0} step={0.1} onChange={(lineHeight) => setAsciiOptions(p => ({ ...p, lineHeight }))} />

                      {/* Character Set */}
                      <div className="space-y-1">
                        <label className="text-[13px] text-[var(--s-on-surface-variant)]">Character set</label>
                        <ThemedSelect
                          value={asciiOptions.charSet}
                          onChange={(value) => setAsciiOptions(p => ({ ...p, charSet: value as CharSet }))}
                          ariaLabel="Character set"
                          portalMenu
                          className="w-full"
                          options={[
                            { value: "standard", label: "Standard" },
                            { value: "dense", label: "Dense" },
                            { value: "light", label: "Light" },
                            { value: "blocks", label: "Blocks" },
                            { value: "custom", label: "Custom" },
                          ]}
                        />
                      </div>

                      {asciiOptions.charSet === "custom" && (
                        <div className="space-y-1 pt-1">
                          <label className="text-[13px] text-[var(--s-on-surface-variant)]">Custom characters</label>
                          <input
                            type="text"
                            value={asciiOptions.customChars}
                            onChange={(e) => setAsciiOptions(p => ({ ...p, customChars: e.target.value }))}
                            placeholder="e.g. .:-=+*#%@"
                            className="w-full bg-[var(--s-surface-container)] border border-[var(--s-outline-variant)] text-[var(--s-on-surface)] rounded-lg px-2.5 py-1.5 text-xs outline-none"
                          />
                        </div>
                      )}

                      {/* Invert & Colored Toggles */}
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[13px] text-[var(--s-on-surface)]">Invert Luminance</span>
                        <input
                          type="checkbox"
                          checked={asciiOptions.invert}
                          onChange={(e) => setAsciiOptions(p => ({ ...p, invert: e.target.checked }))}
                          className="w-4 h-4 accent-primary cursor-pointer"
                        />
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-[13px] text-[var(--s-on-surface)]">Colored Text</span>
                        <input
                          type="checkbox"
                          checked={asciiOptions.colored}
                          onChange={(e) => setAsciiOptions(p => ({ ...p, colored: e.target.checked }))}
                          className="w-4 h-4 accent-primary cursor-pointer"
                        />
                      </div>
                    </div>
                  )}
                </div>
)}

                {/* ASCII Export */}
                {rasterTab === "output" && (
<div className="border border-[var(--s-outline-variant)] rounded-xl bg-[var(--s-surface-low)] overflow-hidden">
                  <button
                    
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--s-on-surface)] cursor-default"
                  >
                    <div className="flex items-center gap-2">
                      <Download size={14} className="text-primary" />
                      <span>Export</span>
                    </div>
                    
                  </button>

                  {true && (
                    <div className="p-3 border-t border-[var(--s-outline-variant)] space-y-2 text-xs">
                      <div className="space-y-1">
                        <label className="text-[13px] text-[var(--s-on-surface-variant)]">Image format</label>
                        <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Image format">
                          {(["png", "jpg", "webp"] as const).map((f) => (
                            <button key={f} type="button" role="radio" aria-checked={imgFormat === f} onClick={() => setImgFormat(f)} className={`h-9 rounded-lg border text-[13px] font-medium uppercase ${imgFormat === f ? "border-[var(--s-on-surface-variant)] bg-[var(--s-surface-high)] text-[var(--s-on-surface)]" : "border-[var(--s-outline-variant)] text-[var(--s-on-surface-variant)] hover:bg-[var(--s-surface-high)]"}`}>{f}</button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[13px] text-[var(--s-on-surface-variant)]">Scale</label>
                        <ThemedSelect
                          value={String(exportScale)}
                          onChange={(value) => setExportScale(Number(value))}
                          ariaLabel="ASCII PNG scale"
                          portalMenu
                          className="w-full"
                          options={[
                            { value: "1", label: "1x Scale" },
                            { value: "2", label: "2x Scale" },
                            { value: "3", label: "3x Scale" },
                            { value: "4", label: "4x Scale" },
                          ]}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={handleCopyAsciiText}
                          disabled={!asciiReady}
                          className="py-2 px-2.5 rounded-lg bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] text-[var(--s-on-surface)] border border-[var(--s-outline-variant)] font-medium flex items-center justify-center gap-1.5 transition"
                        >
                          <Copy size={13} />
                          <span>Copy Text</span>
                        </button>
                        <button
                          onClick={handleDownloadAsciiTxt}
                          disabled={!asciiReady}
                          className="py-2 px-2.5 rounded-lg bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] text-[var(--s-on-surface)] border border-[var(--s-outline-variant)] font-medium flex items-center justify-center gap-1.5 transition"
                        >
                          <FileText size={13} />
                          <span>Save TXT</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={handleDownloadAsciiPNG}
                          disabled={!asciiReady}
                          className="py-2 px-2.5 rounded-lg bg-primary hover:bg-[var(--primary-hover)] text-[var(--brand-ink,#071b17)] font-bold flex items-center justify-center gap-1.5 transition"
                        >
                          <FileImage size={13} />
                          <span>Save PNG</span>
                        </button>
                        <button
                          onClick={handleCopyAsciiPNG}
                          disabled={!asciiReady}
                          className="py-2 px-2.5 rounded-lg bg-[var(--s-surface-container)] hover:bg-[var(--s-surface-high)] text-[var(--s-on-surface)] border border-[var(--s-outline-variant)] font-medium flex items-center justify-center gap-1.5 transition"
                        >
                          <Layers size={13} />
                          <span>Copy PNG</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
)}
              </>
            )}
          </div>
        }
        canvas={
          <div className={`flex min-h-[calc(100dvh-170px)] w-full items-center justify-center max-lg:min-h-[320px] ${!image ? "studio-empty-preview cursor-pointer" : ""}`} onClick={!image ? () => fileInputRef.current?.click() : undefined} onDragOver={!image ? (event) => event.preventDefault() : undefined} onDrop={!image ? handleImageDrop : undefined}>
            {!image ? (
              <div className="flex flex-col items-center gap-2 text-center">
                <ImageIcon className="mb-1 h-9 w-9 text-primary" />
                <h3 className="text-[var(--s-on-surface)] font-semibold text-sm">Upload or drop an image</h3>
                <p className="text-xs text-[var(--s-on-surface-variant)]">PNG · JPG · WebP</p>
              </div>
            ) : (
              <div
                style={{
                  transform: `scale(${zoom / 100})`,
                  transformOrigin: "center center",
                  transition: "transform 0.15s ease-out",
                }}
                className="flex items-center justify-center gap-4"
              >
                {compareSource && image ? (
                  <div className="flex shrink-0 flex-col items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={image} alt="Source" className="max-h-[70dvh] max-w-[40vw] rounded-lg border border-white/10 object-contain shadow-2xl" />
                    <span className="studio-chip studio-mono !text-[12px]">Source</span>
                  </div>
                ) : null}
                {/* 1. Halftone Studio Canvas */}
                <div className={activeStudioMode === "halftone" ? "block" : "hidden"}>
                  <canvas
                    ref={halftoneCanvasRef}
                    className="rounded-lg shadow-2xl border border-white/10 max-w-full"
                  />
                </div>

                {/* 2. Dither Studio Canvas */}
                <div className={activeStudioMode === "dither" ? "block" : "hidden"}>
                  <canvas
                    ref={ditherCanvasRef}
                    className="rounded-lg shadow-2xl border border-white/10 max-w-full"
                  />
                </div>

                {/* 3. ASCII Studio: Framer Motion Morphing Container */}
                {activeStudioMode === "ascii" && (
                  <motion.div
                    layout
                    transition={{
                      type: "spring",
                      stiffness: 280,
                      damping: 24,
                      mass: 0.8,
                    }}
                    className="p-6 rounded-2xl border border-white/10 shadow-2xl overflow-hidden"
                    style={{ backgroundColor: asciiColors.background }}
                  >
                    <motion.pre
                      layout
                      animate={{
                        fontSize: `${asciiOptions.fontSize}px`,
                        lineHeight: asciiOptions.lineHeight,
                      }}
                      transition={{
                        type: "spring",
                        stiffness: 280,
                        damping: 24,
                        mass: 0.8,
                      }}
                      style={{
                        fontFamily: "monospace",
                        whiteSpace: "pre",
                        color:
                          asciiOptions.textColor === "inherit"
                            ? asciiColors.text
                            : asciiOptions.textColor,
                      }}
                    >
                      {asciiOptions.colored ? (
                        coloredIRows.map((row, i) => (
                          <div
                            key={i}
                            style={{
                              height: `${asciiOptions.fontSize * asciiOptions.lineHeight}px`,
                            }}
                          >
                            {row.map((cell, j) => (
                              <span key={j} style={{ color: cell.color }}>
                                {cell.char}
                              </span>
                            ))}
                          </div>
                        ))
                      ) : (
                        asciiArt
                      )}
                    </motion.pre>
                  </motion.div>
                )}
              </div>
            )}
          </div>
        }
      />
    </>
  );
}
