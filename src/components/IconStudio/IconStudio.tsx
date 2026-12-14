"use client";

import {
  ChangeEvent,
  DragEvent,
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  Check,
  FileArchive,
  Loader2,
  Palette,
  Play,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
  Video,
  Move,
  Gauge,
  Crosshair,
  Undo2,
  Redo2,
  MousePointer2,
  RotateCw,
  Scaling,
  AlignHorizontalJustifyStart,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignHorizontalDistributeCenter,
  AlignVerticalDistributeCenter,
  type IconGlyph,
} from "@/components/ui/icon-compat";
import * as THREE from "three";
import { useRouter } from "next/navigation";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { OBJExporter } from "three/examples/jsm/exporters/OBJExporter.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";
import { downloadBlob, downloadText, copyBlobToClipboard } from "@/lib/downloadHelper";
import { chargeDownload, itemId, payForDownload } from "@/lib/feature-credits";
import { idbGet, idbGetSync, idbSet, idbRemove, readSessionValue, removeSessionValue, writeSessionValue } from "@/lib/safeStorage";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import StudioWorkspace from "@/components/studio/StudioWorkspace";

export type MaterialKind = "glass" | "plastic" | "glossy" | "frosted" | "metallic" | "iridescent";
export type TextureKind = "none" | "grain" | "brushed" | "carbon" | "linen" | "image";
export type Resolution = "1K" | "2K" | "4K" | "8K";
export type VideoResolution = "4K" | "1080p" | "1:1" | "9:16" | "720p";
export type VideoFPS = 24 | 30 | 60;
export type ArtboardMode = "fit" | "custom";
export type ExportFormat = "png" | "webp" | "svg" | "obj" | "gltf" | "mp4";
export type ColorMode = "svg" | "custom";
export type LightingPreset = "studio" | "softbox" | "rim" | "warm" | "cyber";
export type CameraFrameRatio = "1:1" | "4:3" | "16:9" | "9:16";
export type AnimationKind = "none" | "turntable" | "floating" | "wobble" | "pulse" | "swing" | "orbit" | "tilt" | "bob";
export type ExportQuality = "smooth" | "balanced";
export type ShapeKind = "square" | "circle" | "rounded-square" | "ring";

type CustomStudioLight = {
  id: string;
  color: string;
  power: number;
  azimuth: number;
  elevation: number;
  position?: [number, number, number] | null;
  softness: number;
  enabled: boolean;
};

type LayerAlignment =
  | "left"
  | "centerX"
  | "right"
  | "top"
  | "centerY"
  | "bottom"
  | "distributeX"
  | "distributeY";

export type IconAsset = {
  id: string;
  name: string;
  text: string;
  preview: string;
  preparedFor3D?: boolean;
  role?: "template" | "foreground";
  objectControls?: Partial<StudioControls>;
};

export type StudioControls = {
  color: string;
  colorMode: ColorMode;
  material: MaterialKind;
  texture: TextureKind;
  textureDataUrl: string;
  textureScale: number;
  depth: number;
  bevel: number;
  bevelSmoothing: number;
  roughness: number;
  brightness: number;
  artboardMode: ArtboardMode;
  customSize: number;
  resolution: Resolution;
  frameRatio: CameraFrameRatio;
  lighting: LightingPreset;
  lightingEnabled: boolean;
  keyLightPower: number;
  fillLightPower: number;
  rimLightPower: number;
  keyLightEnabled: boolean;
  fillLightEnabled: boolean;
  rimLightEnabled: boolean;
  keyLightSoftness: number;
  keyLightAzimuth: number;
  keyLightElevation: number;
  keyLightPosition: [number, number, number] | null;
  customLights: CustomStudioLight[];
  // Position & Transform
  posX: number;
  posY: number;
  posZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  // Background
  alpha: boolean;
  bgColor: string;
  showShadow: boolean;
  exportShadow: boolean;
  // Performance
  fastPreview: boolean;
  exportQuality: ExportQuality;
  // Animations & Video
  animation: AnimationKind;
  animSpeed: number;
  /** Base and icon layers move together as one object. Off keeps the Base still while the other layers animate. */
  moveBase: boolean;
  videoDuration: number; // 5 to 60 seconds
  videoResolution: VideoResolution;
  videoFps: VideoFPS;
};

// Look only. Position, rotation and scale belong to each layer and must not travel with a style copy.
const layerStyleKeys: (keyof StudioControls)[] = [
  "color", "colorMode", "material", "texture", "textureDataUrl", "textureScale",
  "depth", "bevel", "bevelSmoothing", "roughness", "brightness",
];

type BatchStatus = {
  running: boolean;
  current: string;
  completed: number;
  failed: number;
  total?: number;
};

export type ViewportTool = "select" | "translate" | "rotate" | "scale" | "light";
export type CameraView = "perspective" | "front" | "top" | "side" | "iso";

export type CameraState = {
  view: CameraView;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  zoom: number;
};

type PreviewHandle = {
  exportBlob: (asset: IconAsset, format: "png" | "webp", resolution: Resolution, sceneAssets?: IconAsset[]) => Promise<Blob>;
  export3DModel: (asset: IconAsset, format: "obj" | "gltf", sceneAssets?: IconAsset[]) => Promise<Blob | string>;
  record360Video: (
    asset: IconAsset,
    durationSeconds: number,
    onProgress: (pct: number) => void,
    sceneAssets?: IconAsset[]
  ) => Promise<{ blob: Blob; format: string; width: number; height: number; fps: number }>;
  resetView: () => void;
  centerObject: () => void;
  frameObject: () => void;
  setCameraView: (view: CameraView) => void;
  setViewportTool: (tool: ViewportTool, customLightId?: string) => void;
  setGuidesVisible: (visible: boolean) => void;
  getCameraState: () => CameraState;
  setManualPose: (rotX: number, rotY: number, rotZ?: number) => void;
};

const MAX_FILES = 500;
const MAX_FILE_SIZE = 4 * 1024 * 1024;
const STUDIO_CONTROLS_KEY = "mcustock_3d_studio_controls";
const VIDEO_EXPORT_VISIBILITY_ERROR = "Keep the 3D Icon Studio tab visible during video export, then try again.";

function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

const sampleSvgCursor = `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
  <path fill="#16c784" d="M24 16 L24 96 L46 76 L68 116 L84 106 L62 66 L94 66 Z"/>
  <path fill="#27e39a" d="M30 26 L30 84 L48 68 L66 102 L76 96 L58 60 L82 60 Z"/>
</svg>`;

const sampleSvgCheck = `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
  <circle fill="#16c784" cx="64" cy="64" r="56"/>
  <path fill="#ffffff" d="M34 64 L54 84 L96 42 L88 34 L54 68 L42 56 Z"/>
</svg>`;

const sampleSvgCoins = `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
  <circle fill="#16c784" cx="64" cy="64" r="52"/>
  <circle fill="#27e39a" cx="64" cy="64" r="42"/>
  <path fill="#ffffff" d="M60 36 h8 v6 c8 1 14 6 15 13 h-8 c-1-4-4-6-8-6 -5 0-8 3-8 6 0 4 3 6 10 8 9 3 14 6 14 14 0 7-6 12-13 13 v6 h-8 v-6 c-8-1-15-7-16-15 h9 c1 4 4 8 9 8 5 0 8-3 8-7 0-4-3-6-10-8 -9-3-14-6-14-14 0-7 6-12 13-13 v-6 Z"/>
</svg>`;

const sampleSvgChat = `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
  <path fill="#16c784" d="M52 24 C28 24 12 38 12 56 C12 66 18 75 28 81 L24 98 L44 87 C46 88 49 88 52 88 C76 88 92 74 92 56 C92 38 76 24 52 24 Z"/>
  <path fill="#091a16" d="M78 50 C60 50 46 62 46 76 C46 84 51 91 58 96 L55 110 L71 101 C73 102 75 102 78 102 C96 102 110 90 110 76 C110 62 96 50 78 50 Z"/>
  <path fill="#ffffff" d="M76 62 c4 0 7 3 7 7 0 3-2 5-5 6 v3 h-4 v-4 c0-3 2-4 4-5 1-1 2-2 2-3 0-2-1-3-4-3 -2 0-3 1-4 3 l-3-2 c2-3 4-4 7-4 Z M74 82 h4 v4 h-4 Z"/>
</svg>`;

function createShapeSvg(kind: ShapeKind, color: string): string {
  if (kind === "circle") {
    return `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg"><circle cx="64" cy="64" r="48" fill="${color}"/></svg>`;
  }
  if (kind === "rounded-square") {
    return `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg"><rect x="16" y="16" width="96" height="96" rx="22" fill="${color}"/></svg>`;
  }
  if (kind === "ring") {
    return `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg"><path fill="${color}" fill-rule="evenodd" d="M64 8a56 56 0 1 1 0 112A56 56 0 0 1 64 8Zm0 24a32 32 0 1 0 0 64 32 32 0 0 0 0-64Z"/></svg>`;
  }
  return `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg"><rect x="16" y="16" width="96" height="96" fill="${color}"/></svg>`;
}

const presetColors = [
  ["Emerald", "#16c784"],
  ["Mint", "#27e39a"],
  ["Dark Teal", "#0f5132"],
  ["Ink Slate", "#1e293b"],
  ["Gold", "#f5c451"],
  ["Amber", "#f59e0b"],
  ["Coral", "#f97316"],
  ["Ruby", "#ef4444"],
  ["Purple", "#8b5cf6"],
  ["Cyan", "#06b6d4"],
  ["Pure White", "#ffffff"],
  ["Dark Charcoal", "#101116"],
];

const presetBgColors = [
  ["Deep Dark", "#101116"],
  ["Pitch Black", "#000000"],
  ["Pure White", "#ffffff"],
  ["Soft Cloud", "#f4f7f6"],
  ["Dark Forest", "#071b17"],
  ["Midnight Blue", "#0f172a"],
  ["Warm Cream", "#faf8f5"],
];

const materialLabels: Record<MaterialKind, string> = {
  glass: "Liquid Glass",
  plastic: "3D Plastic",
  glossy: "Glossy Lacquer",
  frosted: "Frosted Glass",
  metallic: "Polished Metal",
  iridescent: "Iridescent Sheen",
};

const materialDescriptions: Record<MaterialKind, string> = {
  glass: "Transparent, tinted edges",
  plastic: "Soft sheen, molded finish",
  glossy: "Sharp lacquer reflections",
  frosted: "Diffuse translucent surface",
  metallic: "Reflective metal response",
  iridescent: "Color-shifting highlights",
};

const materialSwatches: Record<MaterialKind, string> = {
  glass: "linear-gradient(135deg, #dffaff 0%, #62b9d1 42%, #174e67 100%)",
  plastic: "linear-gradient(145deg, #f8b3db 0%, #d73e96 54%, #7a174d 100%)",
  glossy: "linear-gradient(145deg, #fff5b8 0%, #ecaa28 48%, #8e3f0b 100%)",
  frosted: "linear-gradient(145deg, #f4fdff 0%, #a9c5d2 55%, #627c91 100%)",
  metallic: "linear-gradient(145deg, #f8fafc 0%, #7e8b99 35%, #f5f7fa 52%, #354250 100%)",
  iridescent: "linear-gradient(135deg, #38d6cf 0%, #ae72f5 45%, #ffd16b 100%)",
};

const textureLabels: Record<TextureKind, string> = {
  none: "Smooth",
  grain: "Fine grain",
  brushed: "Brushed",
  carbon: "Carbon",
  linen: "Linen",
  image: "Image",
};

const resolutionSize: Record<Resolution, number> = {
  "1K": 1024,
  "2K": 2048,
  "4K": 4096,
  "8K": 8192,
};

const cameraFrameAspect: Record<CameraFrameRatio, number> = {
  "1:1": 1,
  "4:3": 4 / 3,
  "16:9": 16 / 9,
  "9:16": 9 / 16,
};

export const VIDEO_RESOLUTION_PROFILES: Record<
  VideoResolution,
  { label: string; width: number; height: number; defaultBitrate: number }
> = {
  "4K": {
    label: "4K UHD (16:9)",
    width: 3840,
    height: 2160,
    defaultBitrate: 55_000_000,
  },
  "1080p": {
    label: "1080p Full HD",
    width: 1920,
    height: 1080,
    defaultBitrate: 28_000_000,
  },
  "1:1": {
    label: "Square (1:1)",
    width: 1080,
    height: 1080,
    defaultBitrate: 22_000_000,
  },
  "9:16": {
    label: "Vertical (9:16)",
    width: 1080,
    height: 1920,
    defaultBitrate: 28_000_000,
  },
  "720p": {
    label: "720p HD Draft",
    width: 1280,
    height: 720,
    defaultBitrate: 12_000_000,
  },
};

const defaultControls: StudioControls = {
  color: "#16c784",
  colorMode: "svg",
  material: "glossy",
  texture: "none",
  textureDataUrl: "",
  textureScale: 2,
  depth: 8,
  bevel: 5.5,
  bevelSmoothing: 12,
  roughness: 18,
  brightness: 104,
  artboardMode: "fit",
  customSize: 1024,
  resolution: "2K",
  frameRatio: "1:1",
  lighting: "studio",
  lightingEnabled: true,
  keyLightPower: 100,
  fillLightPower: 100,
  rimLightPower: 100,
  keyLightEnabled: true,
  fillLightEnabled: true,
  rimLightEnabled: true,
  keyLightSoftness: 4,
  keyLightAzimuth: 0,
  keyLightElevation: 0,
  keyLightPosition: null,
  customLights: [],
  posX: 0,
  posY: 0,
  posZ: 0,
  rotX: -16,
  rotY: 22,
  rotZ: 0,
  scale: 100,
  alpha: true,
  bgColor: "#101116",
  showShadow: true,
  exportShadow: true,
  fastPreview: true,
  exportQuality: "smooth",
  animation: "none",
  animSpeed: 1,
  moveBase: true,
  videoDuration: 10,
  videoResolution: "1080p",
  videoFps: 30,
};

function CameraFrameOverlay({ ratio }: { ratio: CameraFrameRatio }) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const resizeObserver = new ResizeObserver(() => {
      const bounds = overlay.getBoundingClientRect();
      setViewportSize({ width: bounds.width, height: bounds.height });
    });
    resizeObserver.observe(overlay);
    return () => resizeObserver.disconnect();
  }, []);

  const aspect = cameraFrameAspect[ratio];
  if (!viewportSize.width || !viewportSize.height) {
    return <div ref={overlayRef} className="pointer-events-none absolute inset-0 z-10" aria-hidden="true" />;
  }
  const viewportAspect = viewportSize.width / viewportSize.height;
  const frameWidth = aspect > viewportAspect ? viewportSize.width : viewportSize.height * aspect;
  const frameHeight = frameWidth / aspect;
  const frameX = (viewportSize.width - frameWidth) / 2;
  const frameY = (viewportSize.height - frameHeight) / 2;

  return (
    <div ref={overlayRef} className="pointer-events-none absolute inset-0 z-10" aria-hidden="true">
      <svg className="h-full w-full" viewBox={`0 0 ${viewportSize.width} ${viewportSize.height}`} preserveAspectRatio="none">
        <defs>
          <mask id="camera-frame-cutout">
            <rect width={viewportSize.width} height={viewportSize.height} fill="white" />
            <rect x={frameX} y={frameY} width={frameWidth} height={frameHeight} fill="black" />
          </mask>
        </defs>
        <rect
          width={viewportSize.width}
          height={viewportSize.height}
          fill="black"
          fillOpacity="0.22"
          mask="url(#camera-frame-cutout)"
        />
        <rect
          x={frameX}
          y={frameY}
          width={frameWidth}
          height={frameHeight}
          fill="none"
          stroke="white"
          strokeOpacity="0.52"
          strokeDasharray="5 5"
        />
        <text
          x={frameX + 8}
          y={frameY + 18}
          fill="white"
          fillOpacity="0.72"
          fontSize="11"
          fontFamily="sans-serif"
        >
          CAMERA FRAME · {ratio}
        </text>
      </svg>
    </div>
  );
}

function sanitizeHex(value: string) {
  const hex = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
  if (/^[0-9a-fA-F]{6}$/.test(hex)) return `#${hex}`;
  return null;
}

/**
 * Advanced SVG Gradient & Color Extractor
 * Parses <linearGradient>, <radialGradient>, stop colors, and class styles
 */
function extractSvgGradientAndColorMap(svgText: string): Map<string, string> {
  const colorMap = new Map<string, string>();
  if (typeof DOMParser === "undefined") return colorMap;

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, "image/svg+xml");

    // Extract gradients & stop colors
    const gradients = doc.querySelectorAll("linearGradient, radialGradient");
    gradients.forEach((grad) => {
      const id = grad.getAttribute("id");
      if (!id) return;
      const stops = grad.querySelectorAll("stop");
      if (stops.length > 0) {
        for (let i = 0; i < stops.length; i++) {
          const stop = stops[i];
          const stopColor = stop.getAttribute("stop-color") || stop.style.stopColor;
          if (stopColor && stopColor !== "none") {
            try {
              const c = new THREE.Color(stopColor);
              colorMap.set(id, `#${c.getHexString()}`);
              break;
            } catch {}
          }
        }

      }
    });

    // Extract styles from <style> blocks
    const styles = doc.querySelectorAll("style");
    styles.forEach((st) => {
      const text = st.textContent || "";
      const matches = text.matchAll(/\.([a-zA-Z0-9_-]+)\s*\{([^}]+)\}/g);
      for (const m of matches) {
        const clsName = m[1];
        const ruleBody = m[2];
        const fillMatch = ruleBody.match(/fill:\s*([^;]+)/i);
        if (fillMatch) {
          const val = fillMatch[1].trim();
          try {
            const c = new THREE.Color(val);
            colorMap.set(`class:${clsName}`, `#${c.getHexString()}`);
          } catch {}
        }
      }
    });
  } catch (err) {
    console.warn("SVG DOM parse warning:", err);
  }
  return colorMap;
}

interface SVGPathLike {
  userData?: {
    style?: {
      fill?: string;
      stroke?: string;
    };
    node?: Element;
  };
  color?: THREE.Color | { getHexString?: () => string };
}

function parseColorFromPath(path: SVGPathLike, gradientMap: Map<string, string>, fallbackHex: string): string {
  const node = path.userData?.node;
  if (node) {
    const nodeFill = node.getAttribute("fill") || (node as SVGElement).style?.fill;
    if (nodeFill && nodeFill !== "none" && nodeFill !== "transparent") {
      if (nodeFill.startsWith("url(#") || nodeFill.startsWith("url('#") || nodeFill.startsWith('url("#')) {
        const gradId = nodeFill.replace(/^url\(["']?#|["']?\)$/g, "");
        if (gradientMap.has(gradId)) return gradientMap.get(gradId)!;
      }
      try {
        const c = new THREE.Color(nodeFill);
        return `#${c.getHexString()}`;
      } catch {}
    }

    const cls = node.getAttribute("class");
    if (cls) {
      for (const singleCls of cls.split(/\s+/)) {
        if (gradientMap.has(`class:${singleCls}`)) {
          return gradientMap.get(`class:${singleCls}`)!;
        }
      }
    }

    // Check parent group fills
    let parent = node.parentElement;
    while (parent && parent.nodeName.toLowerCase() !== "svg") {
      const pFill = parent.getAttribute("fill") || parent.style?.fill;
      if (pFill && pFill !== "none" && pFill !== "transparent") {
        if (pFill.startsWith("url(#") || pFill.startsWith("url('#") || pFill.startsWith('url("#')) {
          const gradId = pFill.replace(/^url\(["']?#|["']?\)$/g, "");
          if (gradientMap.has(gradId)) return gradientMap.get(gradId)!;
        }
        try {
          const c = new THREE.Color(pFill);
          return `#${c.getHexString()}`;
        } catch {}
      }
      parent = parent.parentElement;
    }
  }

  const fill = path.userData?.style?.fill;
  if (fill && fill !== "none" && fill !== "currentColor" && fill !== "transparent") {
    // 1. URL Gradient reference url(#gradientId)
    if (fill.startsWith("url(#") || fill.startsWith("url('#") || fill.startsWith('url("#')) {
      const gradId = fill.replace(/^url\(["']?#|["']?\)$/g, "");
      if (gradientMap.has(gradId)) {
        return gradientMap.get(gradId)!;
      }
    }
    // 2. Direct Hex / RGB
    if (fill.startsWith("#")) return fill;
    if (fill.startsWith("rgb")) {
      try {
        const c = new THREE.Color(fill);
        return `#${c.getHexString()}`;
      } catch {}
    }
    // 3. Named color
    try {
      const c = new THREE.Color(fill);
      return `#${c.getHexString()}`;
    } catch {}
  }

  // Check stroke if fill is none
  const stroke = path.userData?.style?.stroke || node?.getAttribute("stroke");
  if (stroke && stroke !== "none" && stroke !== "currentColor") {
    if (stroke.startsWith("#")) return stroke;
    try {
      const c = new THREE.Color(stroke);
      return `#${c.getHexString()}`;
    } catch {}
  }

  // Check path.color from SVGLoader
  if (path.color && typeof (path.color as THREE.Color).getHexString === "function") {
    const hex = `#${(path.color as THREE.Color).getHexString()}`;
    if (hex !== "#000000" && hex !== "#ffffff") {
      return hex;
    }
  }

  return fallbackHex;
}

/**
 * Ultra-Realistic Physically-Based Materials with Rich Color Saturation
 */
function addRim(mat: THREE.MeshPhysicalMaterial, color: THREE.Color, power = 2.2, strength = 1.6) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.rimColor = { value: color };
    shader.uniforms.rimPower = { value: power };
    shader.uniforms.rimStrength = { value: strength };
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>",
        "#include <common>\nuniform vec3 rimColor;\nuniform float rimPower;\nuniform float rimStrength;")
      .replace("#include <opaque_fragment>",
        `float rim = pow(1.0 - saturate(abs(dot(normalize(vNormal), normalize(vViewPosition)))), rimPower);
         outgoingLight += rimColor * rim * rimStrength;
         #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => "glassRim";
}

function getSvgTextureDimensions(svgText: string) {
  const viewBox = svgText.match(/\bviewBox\s*=\s*["']([^"']+)["']/i)?.[1];
  if (viewBox) {
    const values = viewBox.trim().split(/[\s,]+/).map(Number);
    if (values.length === 4 && values[2] > 0 && values[3] > 0) {
      return { width: values[2], height: values[3] };
    }
  }
  return { width: 128, height: 128 };
}

async function createMaterialTexture(
  controls: StudioControls,
  dimensions: { width: number; height: number } = { width: 128, height: 128 }
): Promise<THREE.Texture | null> {
  if (controls.texture === "none") return null;
  if (controls.texture === "image") {
    if (!controls.textureDataUrl) return null;
    const texture = await new THREE.TextureLoader().loadAsync(controls.textureDataUrl);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(controls.textureScale / dimensions.width, controls.textureScale / dimensions.height);
    return texture;
  }

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to create a texture canvas.");

  context.fillStyle = controls.texture === "carbon" ? "#34383c" : "#b9bdc1";
  context.fillRect(0, 0, canvas.width, canvas.height);

  if (controls.texture === "grain") {
    const image = context.createImageData(canvas.width, canvas.height);
    let seed = 42;
    for (let index = 0; index < image.data.length; index += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const shade = 150 + (seed % 90);
      image.data[index] = shade;
      image.data[index + 1] = shade;
      image.data[index + 2] = shade;
      image.data[index + 3] = 255;
    }
    context.putImageData(image, 0, 0);
  } else if (controls.texture === "brushed") {
    for (let y = 0; y < canvas.height; y += 2) {
      const shade = y % 8 === 0 ? 245 : y % 4 === 0 ? 185 : 215;
      context.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.34)`;
      context.fillRect(0, y, canvas.width, 1);
    }
  } else if (controls.texture === "carbon") {
    for (let y = 0; y < canvas.height; y += 24) {
      for (let x = 0; x < canvas.width; x += 32) {
        const offset = (y / 24) % 2 ? 16 : 0;
        const left = x + offset;
        context.fillStyle = "#555b60";
        context.fillRect(left, y, 15, 11);
        context.fillStyle = "#1c2024";
        context.fillRect(left + 15, y + 11, 15, 11);
        context.fillStyle = "#747a7f";
        context.fillRect(left + 15, y, 15, 2);
      }
    }
  } else if (controls.texture === "linen") {
    context.fillStyle = "#d9d4c8";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = "rgba(54, 51, 45, 0.26)";
    context.lineWidth = 2;
    for (let offset = 0; offset < canvas.width; offset += 8) {
      context.beginPath();
      context.moveTo(offset, 0);
      context.lineTo(offset, canvas.height);
      context.stroke();
      context.beginPath();
      context.moveTo(0, offset);
      context.lineTo(canvas.width, offset);
      context.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(controls.textureScale / dimensions.width, controls.textureScale / dimensions.height);
  return texture;
}

function disposeMaterial(material: THREE.Material, disposedTextures = new Set<THREE.Texture>()) {
  for (const value of Object.values(material)) {
    if (value && typeof value === "object" && (value as THREE.Texture).isTexture) {
      const texture = value as THREE.Texture;
      if (!disposedTextures.has(texture)) {
        disposedTextures.add(texture);
        texture.dispose();
      }
    }
  }
  material.dispose();
}

/** The color a path should actually render with: its own SVG color, or the custom layer color. */
function resolveLayerHex(controls: StudioControls, pathHexColor?: string) {
  return controls.colorMode === "svg" && pathHexColor ? pathHexColor : controls.color;
}

function makeMaterial(controls: StudioControls, pathHexColor?: string, textureMap: THREE.Texture | null = null) {
  const hex = resolveLayerHex(controls, pathHexColor);
  const baseColor = new THREE.Color(hex).multiplyScalar(controls.brightness / 100);
  const roughness = controls.roughness / 100;
  const map = textureMap;

  if (controls.material === "glass") {
    const body = baseColor.clone().lerp(new THREE.Color(0xffffff), 0.55);
    const mat = new THREE.MeshPhysicalMaterial({
      color: body,
      transmission: 0.9,
      roughness: 0.15 + roughness * 0.3,
      thickness: Math.max(2, controls.depth * 0.4),
      ior: 1.5,
      attenuationColor: baseColor,
      attenuationDistance: 2.5,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      specularIntensity: 1,
      envMapIntensity: 1.4,
      metalness: 0,
      map,
      side: THREE.DoubleSide,
    });
    addRim(mat, baseColor.clone().lerp(new THREE.Color(0x27e39a), 0.4), 2.2, 1.6);
    mat.needsUpdate = true;
    return mat;
  }

  if (controls.material === "plastic") {
    return new THREE.MeshPhysicalMaterial({
      color: baseColor,
      roughness: Math.max(0.16, roughness * 0.72),
      metalness: 0.0,
      clearcoat: 0.82,
      clearcoatRoughness: 0.12,
      specularIntensity: 0.72,
      reflectivity: 0.5,
      sheen: 0.18,
      sheenColor: new THREE.Color(0xffffff),
      sheenRoughness: 0.32,
      envMapIntensity: 1.15,
      map,
      side: THREE.DoubleSide,
    });
  }

  if (controls.material === "glossy") {
    return new THREE.MeshPhysicalMaterial({
      color: baseColor,
      roughness: Math.max(0.03, roughness * 0.12),
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      specularIntensity: 0.82,
      specularColor: new THREE.Color(0xffffff),
      reflectivity: 0.95,
      sheen: 0.28,
      sheenColor: new THREE.Color(0xffffff),
      sheenRoughness: 0.12,
      envMapIntensity: 1.0,
      map,
      side: THREE.DoubleSide,
    });
  }

  if (controls.material === "frosted") {
    return new THREE.MeshPhysicalMaterial({
      color: baseColor,
      transmission: 0.65,
      transparent: true,
      opacity: 0.92,
      roughness: Math.max(0.3, roughness * 0.7),
      ior: 1.45,
      thickness: 2.2,
      clearcoat: 0.3,
      clearcoatRoughness: 0.35,
      attenuationColor: baseColor,
      attenuationDistance: 2.2,
      map,
      side: THREE.DoubleSide,
    });
  }

  if (controls.material === "metallic") {
    return new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: Math.max(0.04, roughness * 0.18),
      metalness: 0.97,
      map,
      side: THREE.DoubleSide,
    });
  }

  if (controls.material === "iridescent") {
    const mat = new THREE.MeshPhysicalMaterial({
      color: baseColor,
      roughness: Math.max(0.05, roughness * 0.2),
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      map,
      side: THREE.DoubleSide,
    });
    Object.assign(mat, {
      iridescence: 1.0,
      iridescenceIOR: 1.7,
      iridescenceThicknessRange: [120, 600],
    });
    return mat;
  }

  return new THREE.MeshStandardMaterial({ color: baseColor, roughness, metalness: 0.1, map, side: THREE.DoubleSide });
}

function disposeObject(object: THREE.Object3D) {
  const disposedTextures = new Set<THREE.Texture>();
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = mesh.material;
    if (Array.isArray(material)) material.forEach((item) => disposeMaterial(item, disposedTextures));
    else if (material) disposeMaterial(material, disposedTextures);
  });
}

/**
 * 3D Icon Extrusion with Zero-Jitter Geometry & Gradient Support
 */
async function createIconGroup(asset: IconAsset, controls: StudioControls, isExport = false) {
  const gradientMap = extractSvgGradientAndColorMap(asset.text);
  const loader = new SVGLoader();
  const data = loader.parse(asset.text);
  const group = new THREE.Group();
  const textureMap = await createMaterialTexture(controls, getSvgTextureDimensions(asset.text));
  let shapeCount = 0;

  // Keep interactive geometry lighter; high-detail geometry is reserved for exports.
  const curveSegments = isExport ? 180 : controls.fastPreview ? 40 : 72;
  const bevelSegments = isExport
    ? Math.max(24, Math.round(controls.bevel * 5))
    : controls.fastPreview
    ? Math.max(8, Math.min(16, Math.round(controls.bevel * 2.5)))
    : Math.max(12, Math.round(controls.bevel * 3));

  data.paths.forEach((path, pathIndex) => {
    const pathColor = parseColorFromPath(path, gradientMap, controls.color);
    const faceMaterial = makeMaterial(controls, pathColor, textureMap);
    // Side walls and the raised inset must follow the custom color too, not the SVG's original fill.
    const layerHex = resolveLayerHex(controls, pathColor);
    const material = asset.preparedFor3D && controls.material !== "glass"
      ? [
          faceMaterial,
          new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(layerHex).multiplyScalar((controls.brightness / 100) * 0.42),
            roughness: 0.22,
            metalness: 0.16,
            clearcoat: 0.9,
            clearcoatRoughness: 0.08,
            map: textureMap,
            side: THREE.DoubleSide,
          }),
        ]
      : faceMaterial;
    const shapes = SVGLoader.createShapes(path);

    // Subtle Z elevation per SVG layer so overlapping paths don't Z-fight or occlude
    const zElevation = pathIndex * 0.04;

    shapes.forEach((shape) => {
      const shapeBounds = new THREE.Box2().setFromPoints(shape.getPoints(48)).getSize(new THREE.Vector2());
      const extrusionDepth = controls.depth;
      const maxBevel = asset.preparedFor3D
        ? Math.min(extrusionDepth * 0.45, Math.max(0.35, Math.min(shapeBounds.x, shapeBounds.y) * 0.08))
        : controls.depth * 0.7;
      const safeBevel = Math.min(controls.bevel, maxBevel);
      const rawGeo = new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(0.8, extrusionDepth),
        bevelEnabled: safeBevel > 0,
        bevelSize: safeBevel * 0.58,
        bevelThickness: safeBevel * 0.52,
        bevelSegments: bevelSegments,
        curveSegments: curveSegments,
        steps: isExport ? 2 : 1,
      });

      // Flip geometry vertically on the geometry level to avoid negative scale normal-inversion jitter!
      rawGeo.scale(1, -1, 1);
      rawGeo.computeVertexNormals();

      const mesh = new THREE.Mesh(rawGeo, material);
      mesh.position.z = zElevation;
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      mesh.userData = { pathColor };
      group.add(mesh);
      shapeCount += 1;

      if (asset.preparedFor3D && controls.material !== "glass") {
        const insetDepth = Math.max(1, extrusionDepth * 0.48);
        const insetGeometry = new THREE.ExtrudeGeometry(shape, {
          depth: insetDepth,
          bevelEnabled: safeBevel > 0,
          bevelSize: safeBevel * 0.18,
          bevelThickness: safeBevel * 0.16,
          bevelSegments,
          curveSegments,
          steps: 1,
        });
        insetGeometry.scale(1, -1, 1);
        insetGeometry.computeBoundingBox();
        const insetBounds = insetGeometry.boundingBox;
        if (insetBounds) {
          const insetCenter = insetBounds.getCenter(new THREE.Vector3());
          insetGeometry.translate(-insetCenter.x, -insetCenter.y, 0);
          insetGeometry.scale(0.88, 0.88, 1);
          insetGeometry.translate(
            insetCenter.x + shapeBounds.x * 0.025,
            insetCenter.y + shapeBounds.y * 0.025,
            extrusionDepth - insetDepth + safeBevel * 0.52 + 0.08
          );
          insetGeometry.computeVertexNormals();

          const insetColor = new THREE.Color(layerHex);
          const insetLightness = insetColor.getHSL({ h: 0, s: 0, l: 0 }).l;
          if (insetLightness > 0.85) insetColor.multiplyScalar(0.86);
          else insetColor.lerp(new THREE.Color(0xffffff), 0.28);

          const insetSideColor = insetColor.clone().multiplyScalar(0.58);
          const insetMesh = new THREE.Mesh(insetGeometry, [
            new THREE.MeshPhysicalMaterial({
              color: insetColor,
              roughness: 0.12,
              metalness: 0.04,
              clearcoat: 1,
              clearcoatRoughness: 0.04,
              map: textureMap,
              side: THREE.DoubleSide,
            }),
            new THREE.MeshPhysicalMaterial({
              color: insetSideColor,
              roughness: 0.2,
              metalness: 0.12,
              clearcoat: 0.9,
              clearcoatRoughness: 0.08,
              map: textureMap,
              side: THREE.DoubleSide,
            }),
          ]);
          insetMesh.castShadow = true;
          insetMesh.receiveShadow = false;
          insetMesh.userData = { pathColor, isPreparedInset: true };
          group.add(insetMesh);
        } else {
          insetGeometry.dispose();
        }
      }
    });
  });

  if (!shapeCount) {
    textureMap?.dispose();
    throw new Error("No supported SVG shapes found in file.");
  }

  // Center bounding box accurately
  const box = new THREE.Box3().setFromObject(group);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  group.children.forEach((child) => {
    const mesh = child as THREE.Mesh;
    mesh.geometry.translate(-center.x, -center.y, -center.z);
  });

  const largest = Math.max(size.x, size.y, size.z, 1);
  const baseScale = controls.artboardMode === "fit" ? 2.7 / largest : Math.min(2.7 / largest, controls.customSize / 1024);
  const userScale = (controls.scale / 100) * baseScale;

  // Keep all scales POSITIVE to prevent backface normal culling flicker!
  group.scale.set(userScale, userScale, userScale);
  group.userData = { baseScale };
  group.rotation.x = THREE.MathUtils.degToRad(controls.rotX);
  group.rotation.y = THREE.MathUtils.degToRad(controls.rotY);
  group.rotation.z = THREE.MathUtils.degToRad(controls.rotZ);
  group.position.set(controls.posX / 30, -controls.posY / 30, controls.posZ / 30);
  return group;
}

async function createSceneGroup(
  sceneAssets: IconAsset[],
  controls: StudioControls,
  isExport = false
) {
  const parent = new THREE.Group();
  const neutralControls: StudioControls = {
    ...controls,
    color: defaultControls.color,
    colorMode: defaultControls.colorMode,
    material: defaultControls.material,
    texture: defaultControls.texture,
    textureDataUrl: defaultControls.textureDataUrl,
    textureScale: defaultControls.textureScale,
    depth: defaultControls.depth,
    bevel: defaultControls.bevel,
    bevelSmoothing: defaultControls.bevelSmoothing,
    roughness: defaultControls.roughness,
    brightness: defaultControls.brightness,
    posX: 0,
    posY: 0,
    posZ: 0,
    rotX: 0,
    rotY: 0,
    rotZ: 0,
    scale: 100,
  };

  for (let index = 0; index < sceneAssets.length; index += 1) {
    const sceneAsset = sceneAssets[index];
    const resolvedControls: StudioControls = {
      ...neutralControls,
      ...sceneAsset.objectControls,
    };
    const child = await createIconGroup(sceneAsset, resolvedControls, isExport);
    if (sceneAsset.objectControls?.posX === undefined) child.position.x = 0;
    if (sceneAsset.objectControls?.posY === undefined) child.position.y = 0;
    if (sceneAsset.objectControls?.posZ === undefined) {
      child.position.z = sceneAsset.role === "template" ? -1.2 : 0.6;
    }
    child.userData.assetId = sceneAsset.id;
    child.userData.assetRole = sceneAsset.role ?? "foreground";
    child.userData.animationBase = {
      position: child.position.clone(),
      rotation: child.rotation.clone(),
      scale: child.scale.clone(),
    };
    parent.add(child);
  }
  if (parent.children.length) {
    const templateAssets = parent.children.filter((child) => child.userData.assetRole === "template");
    const receivers = new Set(
      templateAssets.length
        ? templateAssets
        : [parent.children.reduce((backmost, child) => child.position.z < backmost.position.z ? child : backmost)]
    );
    parent.children.forEach((assetGroup) => {
      const receivesShadows = receivers.has(assetGroup);
      assetGroup.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = !receivesShadows;
        mesh.receiveShadow = receivesShadows;
      });
    });
  }
  const foregroundTargets = parent.children.filter((child) => child.userData.assetRole !== "template");
  parent.userData = {
    baseScale: 1,
    animationTargets: foregroundTargets.length ? foregroundTargets : [...parent.children],
  };
  return parent;
}

function applyAnimationPose(
  target: THREE.Object3D,
  animation: AnimationKind,
  elapsed: number,
  speed: number,
  turntableAngle?: number
) {
  const base = target.userData.animationBase as
    | { position: THREE.Vector3; rotation: THREE.Euler; scale: THREE.Vector3 }
    | undefined;
  if (!base) return;

  const phase = elapsed * speed;
  target.position.copy(base.position);
  target.rotation.copy(base.rotation);
  target.scale.copy(base.scale);

  if (animation === "turntable") {
    target.rotation.y = base.rotation.y + (turntableAngle ?? phase * 1.5);
  } else if (animation === "floating") {
    target.position.y += Math.sin(phase * 2.2) * 0.22;
    target.rotation.y += Math.sin(phase * 1.2) * 0.08;
  } else if (animation === "wobble") {
    target.rotation.x += Math.sin(phase * 2.8) * 0.12;
    target.rotation.y += Math.cos(phase * 2.4) * 0.18;
  } else if (animation === "pulse") {
    const beatTime = (phase * 3.2) % (Math.PI * 2);
    const beat1 = Math.pow(Math.max(0, Math.sin(beatTime)), 8) * 0.14;
    const beat2 = Math.pow(Math.max(0, Math.sin(beatTime + 0.5)), 12) * 0.08;
    target.scale.multiplyScalar(1 + beat1 + beat2);
  } else if (animation === "swing") {
    target.rotation.y += Math.sin(phase * 2) * 0.55;
  } else if (animation === "orbit") {
    target.rotation.x += Math.sin(phase * 1.4) * 0.12;
    target.rotation.y += phase * 0.9;
    target.position.x += Math.cos(phase * 1.4) * 0.16;
    target.position.y += Math.sin(phase * 1.4) * 0.12;
  } else if (animation === "tilt") {
    target.rotation.x += Math.sin(phase * 1.8) * 0.2;
    target.rotation.z += Math.cos(phase * 1.8) * 0.12;
  } else if (animation === "bob") {
    target.position.y += Math.sin(phase * 2.6) * 0.28;
    target.rotation.y += Math.sin(phase * 2.6) * 0.06;
  }
}

/**
 * Poses every layer for one moment of the animation. With a Base that moves, the whole scene turns
 * around one shared centre, so the icon never swings through its Base. Otherwise the foreground
 * layers animate on their own and the Base holds its place.
 */
function poseScene(
  group: THREE.Group,
  moveBase: boolean,
  animation: AnimationKind,
  elapsed: number,
  speed: number,
  turntableAngle?: number
) {
  const layers = group.children;
  const hasBase = layers.some((layer) => layer.userData.assetRole === "template");
  if (!moveBase || !hasBase) {
    const targets = (group.userData.animationTargets as THREE.Object3D[] | undefined) ?? layers;
    layers.forEach((layer) => {
      applyAnimationPose(layer, targets.includes(layer) ? animation : "none", elapsed, speed, turntableAngle);
    });
    return;
  }

  const pivot = new THREE.Vector3();
  layers.forEach((layer) => pivot.add(layer.userData.animationBase.position));
  pivot.divideScalar(layers.length);

  const rig = new THREE.Object3D();
  rig.userData.animationBase = { position: pivot, rotation: new THREE.Euler(), scale: new THREE.Vector3(1, 1, 1) };
  applyAnimationPose(rig, animation, elapsed, speed, turntableAngle);

  layers.forEach((layer) => {
    const base = layer.userData.animationBase as { position: THREE.Vector3; rotation: THREE.Euler; scale: THREE.Vector3 };
    layer.position.copy(base.position).sub(pivot).multiply(rig.scale).applyQuaternion(rig.quaternion).add(rig.position);
    layer.quaternion.setFromEuler(base.rotation).premultiply(rig.quaternion);
    layer.scale.copy(base.scale).multiply(rig.scale);
  });
}

function applyLightingPreset(
  preset: LightingPreset,
  lightsGroup: THREE.Group,
  controls: Pick<
    StudioControls,
    | "keyLightPower"
    | "fillLightPower"
    | "rimLightPower"
    | "keyLightEnabled"
    | "fillLightEnabled"
    | "rimLightEnabled"
    | "keyLightSoftness"
    | "keyLightAzimuth"
    | "keyLightElevation"
    | "keyLightPosition"
    | "lightingEnabled"
    | "customLights"
    | "fastPreview"
  >,
  isExport = false
) {
  lightsGroup.clear();
  if (!controls.lightingEnabled) return;

  const configureShadow = (light: THREE.DirectionalLight, softness: number) => {
    const shadowResolution = isExport ? 2048 : controls.fastPreview ? 1024 : 2048;
    light.shadow.mapSize.set(shadowResolution, shadowResolution);
    light.shadow.camera.left = -4;
    light.shadow.camera.right = 4;
    light.shadow.camera.top = 4;
    light.shadow.camera.bottom = -4;
    light.shadow.camera.near = 0.1;
    light.shadow.camera.far = 20;
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.bias = -0.0002;
    light.shadow.normalBias = 0.012;
    light.shadow.radius = softness * 2;
    light.shadow.intensity = 0.85;
  };

  const createLight = (
    role: "key" | "fill" | "rim",
    color: THREE.ColorRepresentation,
    intensity: number,
    position: THREE.Vector3Tuple
  ) => {
    const light = new THREE.DirectionalLight(color, intensity);
    light.position.set(...position);
    light.userData.studioRole = role;
    light.userData.baseDirection = light.position.clone().normalize();
    if (role === "key") {
      light.castShadow = true;
      configureShadow(light, controls.keyLightSoftness);
    }
    return light;
  };

  if (preset === "studio") {
    lightsGroup.add(
      createLight("key", 0xffffff, 3.8, [5, 6, 7]),
      createLight("fill", 0xe0f2fe, 2.2, [-5, 3, 5]),
      createLight("rim", 0xffffff, 4.2, [0, 7, -5]),
      createLight("fill", 0xf1f5f9, 1.4, [0, -6, 2])
    );
  } else if (preset === "softbox") {
    lightsGroup.add(
      createLight("key", 0xffffff, 4.5, [0, 8, 8]),
      createLight("fill", 0xf8fafc, 2.8, [-6, 0, 4]),
      createLight("fill", 0xf8fafc, 2.8, [6, 0, 4]),
      createLight("rim", 0xffffff, 3.0, [0, 5, -6])
    );
  } else if (preset === "rim") {
    lightsGroup.add(
      createLight("key", 0xffffff, 1.8, [2, 4, 6]),
      createLight("rim", 0x27e39a, 6.0, [-6, 6, -4]),
      createLight("rim", 0x38bdf8, 5.0, [6, -4, -4])
    );
  } else if (preset === "warm") {
    lightsGroup.add(
      createLight("key", 0xffedd5, 4.6, [6, 7, 5]),
      createLight("fill", 0xfef3c7, 2.0, [-5, 2, 4]),
      createLight("rim", 0xffedd5, 3.8, [-2, 6, -5])
    );
  } else if (preset === "cyber") {
    lightsGroup.add(
      createLight("key", 0x16c784, 4.2, [5, 5, 5]),
      createLight("fill", 0x06b6d4, 4.8, [-6, 3, -3]),
      createLight("rim", 0xa855f7, 4.0, [0, -6, 4])
    );
  }

  for (const child of lightsGroup.children) {
    const light = child as THREE.DirectionalLight;
    const role = light.userData.studioRole as "key" | "fill" | "rim" | undefined;
    if (role === "key") {
      light.visible = controls.keyLightEnabled !== false;
      light.intensity *= controls.keyLightPower / 100;
      const baseDirection = light.userData.baseDirection as THREE.Vector3;
      const baseAzimuth = Math.atan2(baseDirection.x, baseDirection.z);
      const baseElevation = Math.asin(THREE.MathUtils.clamp(baseDirection.y, -1, 1));
      const azimuth = baseAzimuth + THREE.MathUtils.degToRad(controls.keyLightAzimuth);
      const elevation = THREE.MathUtils.clamp(
        baseElevation + THREE.MathUtils.degToRad(controls.keyLightElevation),
        -Math.PI * 0.46,
        Math.PI * 0.46
      );
      const radius = light.position.length();
      light.position.set(
        radius * Math.cos(elevation) * Math.sin(azimuth),
        radius * Math.sin(elevation),
        radius * Math.cos(elevation) * Math.cos(azimuth)
      );
      if (controls.keyLightPosition) light.position.fromArray(controls.keyLightPosition);
    } else if (role === "fill") {
      light.visible = controls.fillLightEnabled !== false;
      light.intensity *= controls.fillLightPower / 100;
    } else if (role === "rim") {
      light.visible = controls.rimLightEnabled !== false;
      light.intensity *= controls.rimLightPower / 100;
    }
  }

  for (const customLight of controls.customLights) {
    if (customLight.enabled === false) continue;
    const azimuth = THREE.MathUtils.degToRad(customLight.azimuth);
    const elevation = THREE.MathUtils.degToRad(customLight.elevation);
    const radius = 8;
    const light = new THREE.DirectionalLight(customLight.color, 3 * customLight.power / 100);
    light.userData.customLightId = customLight.id;
    light.position.set(
      radius * Math.cos(elevation) * Math.sin(azimuth),
      radius * Math.sin(elevation),
      radius * Math.cos(elevation) * Math.cos(azimuth)
    );
    if (customLight.position) light.position.fromArray(customLight.position);
    light.castShadow = true;
    configureShadow(light, customLight.softness);
    lightsGroup.add(light);
  }
}

function getLightAngleOffsets(position: THREE.Vector3, baseDirection: THREE.Vector3) {
  const direction = position.clone().normalize();
  const base = baseDirection.clone().normalize();
  const rawAzimuth = Math.atan2(direction.x, direction.z) - Math.atan2(base.x, base.z);
  const azimuth = ((rawAzimuth + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  const elevation =
    Math.asin(THREE.MathUtils.clamp(direction.y, -1, 1)) -
    Math.asin(THREE.MathUtils.clamp(base.y, -1, 1));
  return {
    keyLightAzimuth: THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(azimuth), -180, 180),
    keyLightElevation: THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(elevation), -60, 60),
  };
}

const LIGHT_GIZMO_RADIUS = 2;

function syncLightGizmoPosition(lightsGroup: THREE.Group, lightGizmo: THREE.Group, freePosition = false) {
  const keyLight = lightsGroup.children.find((child) => child.userData.studioRole === "key");
  if (!(keyLight instanceof THREE.DirectionalLight)) return;
  if (freePosition) {
    lightGizmo.position.copy(keyLight.position);
    return;
  }
  const direction = keyLight.position.clone().normalize();
  if (direction.lengthSq() > 0) lightGizmo.position.copy(direction.multiplyScalar(LIGHT_GIZMO_RADIUS));
}

function syncCustomLightGizmos(gizmo: THREE.Group, customLights: CustomStudioLight[]) {
  while (gizmo.children.length > 0) {
    const child = gizmo.children[0];
    gizmo.remove(child);
    disposeObject(child);
  }
  for (const light of customLights) {
    if (light.enabled === false) continue;
    const azimuth = THREE.MathUtils.degToRad(light.azimuth);
    const elevation = THREE.MathUtils.degToRad(light.elevation);
    const position = light.position
      ? new THREE.Vector3(...light.position)
      : new THREE.Vector3(
          LIGHT_GIZMO_RADIUS * Math.cos(elevation) * Math.sin(azimuth),
          LIGHT_GIZMO_RADIUS * Math.sin(elevation),
          LIGHT_GIZMO_RADIUS * Math.cos(elevation) * Math.cos(azimuth)
        );
    if (position.lengthSq() < 1e-8) position.set(0, 0, 0.1);
    const marker = new THREE.Group();
    marker.position.copy(position);
    marker.userData.customLightId = light.id;
    marker.userData.lastDirection = position.clone().normalize();
    const direction = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), position.clone().negate()]),
      new THREE.LineBasicMaterial({
        color: 0x263238,
        depthTest: false,
        transparent: true,
        opacity: 0.38,
      })
    );
    direction.userData.customLightDirection = true;
    direction.renderOrder = 49;
    const hitTarget = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 12, 8),
      new THREE.MeshBasicMaterial({
        colorWrite: false,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        opacity: 0,
      })
    );
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 16, 12),
      new THREE.MeshBasicMaterial({ color: light.color, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 })
    );
    const outline = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.03, 6, 32),
      new THREE.MeshBasicMaterial({ color: 0x263238, depthTest: false, depthWrite: false, transparent: true, opacity: 0.8 })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.19, 0.012, 6, 32),
      new THREE.MeshBasicMaterial({ color: light.color, depthTest: false, depthWrite: false, transparent: true, opacity: 0.9 })
    );
    outline.renderOrder = 50;
    ring.renderOrder = 51;
    bulb.renderOrder = 52;
    marker.add(direction, hitTarget, outline, ring, bulb);
    gizmo.add(marker);
  }
}

function syncCustomLightDirection(marker: THREE.Object3D, light?: THREE.DirectionalLight) {
  const markerPosition = marker.position.clone();
  if (markerPosition.lengthSq() < 1e-8) {
    const previousDirection = marker.userData.lastDirection;
    if (previousDirection instanceof THREE.Vector3) markerPosition.copy(previousDirection).multiplyScalar(0.1);
    else markerPosition.set(0, 0, 0.1);
  }
  marker.userData.lastDirection = markerPosition.clone().normalize();
  marker.position.copy(markerPosition);
  const directionLine = marker.children.find((child) => child.userData.customLightDirection);
  if (directionLine instanceof THREE.Line) {
    const position = directionLine.geometry.getAttribute("position") as THREE.BufferAttribute;
    position.setXYZ(1, -marker.position.x, -marker.position.y, -marker.position.z);
    position.needsUpdate = true;
    directionLine.geometry.computeBoundingSphere();
  }
  if (light) {
    light.position.copy(marker.position);
  }
}

let exportCanvasInstance: HTMLCanvasElement | null = null;
let exportRendererInstance: THREE.WebGLRenderer | null = null;
let exportPmremInstance: THREE.PMREMGenerator | null = null;
let exportEnvTextureInstance: THREE.Texture | null = null;

function getSharedExportRenderer(width: number, height: number, alpha: boolean) {
  if (!exportCanvasInstance) {
    exportCanvasInstance = document.createElement("canvas");
  }
  exportCanvasInstance.width = width;
  exportCanvasInstance.height = height;

  const isContextLost = exportRendererInstance?.getContext()?.isContextLost();
  if (!exportRendererInstance || isContextLost) {
    if (exportRendererInstance) {
      try {
        exportRendererInstance.dispose();
      } catch {}
    }
    exportRendererInstance = new THREE.WebGLRenderer({
      canvas: exportCanvasInstance,
      antialias: true,
      alpha,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    exportRendererInstance.setPixelRatio(1);
    exportRendererInstance.outputColorSpace = THREE.SRGBColorSpace;
    exportRendererInstance.toneMapping = THREE.ACESFilmicToneMapping;
    exportRendererInstance.toneMappingExposure = 1.15;
    exportRendererInstance.shadowMap.enabled = true;
    exportRendererInstance.shadowMap.type = THREE.PCFShadowMap;

    exportPmremInstance = new THREE.PMREMGenerator(exportRendererInstance);
    exportPmremInstance.compileEquirectangularShader();
    exportEnvTextureInstance = exportPmremInstance.fromScene(new RoomEnvironment(), 0.04).texture;
  }

  exportRendererInstance.shadowMap.enabled = true;
  exportRendererInstance.shadowMap.needsUpdate = true;
  exportRendererInstance.setSize(width, height, false);
  return {
    canvas: exportCanvasInstance,
    renderer: exportRendererInstance,
    envTexture: exportEnvTextureInstance,
  };
}

const IconPreview = forwardRef<
  PreviewHandle,
  {
    asset?: IconAsset;
    assets?: IconAsset[];
    sceneVisible: boolean;
    controls: StudioControls;
    anchorsVisible: boolean;
    onError: (error: string) => void;
    onTransformChange: (values: Partial<StudioControls>) => void;
    onTransformCommit: (values: Partial<StudioControls>) => void;
    onLightChange: (values: Partial<StudioControls>) => void;
    onCameraChange: (camera: CameraState) => void;
  }
>(function IconPreview(
  { asset, assets = [], sceneVisible, controls, anchorsVisible, onError, onTransformChange, onTransformCommit, onLightChange, onCameraChange },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const transformRef = useRef<TransformControls | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const axesRef = useRef<THREE.AxesHelper | null>(null);
  const iconRef = useRef<THREE.Group | null>(null);
  const selectedObjectRef = useRef<THREE.Object3D | null>(null);
  const selectedCustomLightIdRef = useRef<string | null>(null);
  const anchorHelpersRef = useRef<THREE.Group | null>(null);
  const lightGizmoRef = useRef<THREE.Group | null>(null);
  const customLightGizmosRef = useRef<THREE.Group | null>(null);
  const lightOrbitRef = useRef<THREE.Group | null>(null);
  const viewportToolRef = useRef<ViewportTool>("select");
  const cameraViewRef = useRef<CameraView>("perspective");
  const lightsGroupRef = useRef<THREE.Group | null>(null);
  const framedSceneSignatureRef = useRef<string | null>(null);
  const frameRef = useRef<number | null>(null);
  const animationStartedAtRef = useRef<number | null>(null);
  const previousAnimationRef = useRef<AnimationKind>("none");
  const needsRenderRef = useRef(true);
  const controlsRefCurrent = useRef<StudioControls>(controls);
  const anchorsVisibleRef = useRef(anchorsVisible);
  const onTransformCommitRef = useRef(onTransformCommit);
  const onTransformChangeRef = useRef(onTransformChange);
  const onLightChangeRef = useRef(onLightChange);
  const onCameraChangeRef = useRef(onCameraChange);

  useEffect(() => {
    controlsRefCurrent.current = controls;
  }, [controls]);

  useEffect(() => {
    anchorsVisibleRef.current = anchorsVisible;
    if (anchorHelpersRef.current) anchorHelpersRef.current.visible = anchorsVisible;
  }, [anchorsVisible]);

  useEffect(() => {
    onTransformCommitRef.current = onTransformCommit;
  }, [onTransformCommit]);

  useEffect(() => {
    onTransformChangeRef.current = onTransformChange;
    onLightChangeRef.current = onLightChange;
    onCameraChangeRef.current = onCameraChange;
  }, [onCameraChange, onLightChange, onTransformChange]);

  const clearIcon = useCallback(() => {
    needsRenderRef.current = true;
    transformRef.current?.detach();
    selectedObjectRef.current = null;
    if (sceneRef.current && iconRef.current) {
      sceneRef.current.remove(iconRef.current);
      disposeObject(iconRef.current);
      iconRef.current = null;
    }
    if (sceneRef.current && anchorHelpersRef.current) {
      sceneRef.current.remove(anchorHelpersRef.current);
      disposeObject(anchorHelpersRef.current);
      anchorHelpersRef.current = null;
    }
  }, []);

  const loadIcon = useCallback(
    async (nextAsset: IconAsset, nextControls: StudioControls) => {
      if (!sceneRef.current) return;
      clearIcon();
      const sceneAssets = assets;
      if (!sceneAssets.length) {
        onError("");
        return;
      }
      const group = await createSceneGroup(sceneAssets, nextControls, false);
      sceneRef.current.add(group);
      iconRef.current = group;
      const anchors = new THREE.Group();
      anchors.visible = anchorsVisibleRef.current;
      group.children.forEach((target, index) => {
        const marker = new THREE.Group();
        const hue = ((index * 67 + 168) % 360) / 360;
        const color = new THREE.Color().setHSL(hue, 0.9, 0.62);
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(0.055, 12, 8),
          new THREE.MeshBasicMaterial({ color, depthTest: false })
        );
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.14, 0.009, 4, 24),
          new THREE.MeshBasicMaterial({ color, depthTest: false })
        );
        const axes = new THREE.AxesHelper(0.24);
        marker.add(dot, ring, axes);
        marker.userData.anchorTarget = target;
        marker.renderOrder = 20;
        anchors.add(marker);
      });
      sceneRef.current.add(anchors);
      anchorHelpersRef.current = anchors;
      if (rendererRef.current && controlsRefCurrent.current.showShadow) {
        rendererRef.current.shadowMap.needsUpdate = true;
      }
      selectedObjectRef.current =
        group.children.find((child) => child.userData.assetId === nextAsset.id) ?? null;
      if (transformRef.current && viewportToolRef.current !== "select") {
        if (viewportToolRef.current === "light") {
          const selectedMarker = selectedCustomLightIdRef.current &&
            customLightGizmosRef.current?.children.find(
              (marker) => marker.userData.customLightId === selectedCustomLightIdRef.current
            );
          const target = selectedMarker || lightGizmoRef.current;
          if (target) transformRef.current.attach(target);
          else transformRef.current.detach();
          transformRef.current.setMode("translate");
          transformRef.current.setSpace("world");
          transformRef.current.getHelper().visible = Boolean(target);
          if (lightGizmoRef.current) lightGizmoRef.current.visible = !selectedMarker;
          if (lightOrbitRef.current) lightOrbitRef.current.visible = !selectedMarker;
        } else {
          if (selectedObjectRef.current) transformRef.current.attach(selectedObjectRef.current);
          else transformRef.current.detach();
        }
      }
      const sceneSignature = sceneAssets.map((sceneAsset) => sceneAsset.id).sort().join("|");
      if (framedSceneSignatureRef.current !== sceneSignature && cameraRef.current && controlsRef.current) {
        const bounds = new THREE.Box3().setFromObject(group);
        const sphere = bounds.getBoundingSphere(new THREE.Sphere());
        const fitDistance = sphere.radius / Math.tan(THREE.MathUtils.degToRad(cameraRef.current.fov * 0.5)) * 1.35;
        const direction = cameraRef.current.position.clone().sub(controlsRef.current.target).normalize();
        if (direction.lengthSq() < 1e-8) direction.set(0, 0, 1);
        cameraRef.current.position.copy(sphere.center).add(direction.multiplyScalar(Math.max(7.2, fitDistance)));
        controlsRef.current.target.copy(sphere.center);
        controlsRef.current.update();
        framedSceneSignatureRef.current = sceneSignature;
      }
      onError("");
    },
    [assets, clearIcon, onError]
  );

  useEffect(() => {
    // Scene is built once; later control changes are applied by the dedicated effects below.
    const initialControls = controlsRefCurrent.current;
    if (!mountRef.current) return;
    if (!window.WebGLRenderingContext) {
      onError("WebGL is not available in this browser.");
      return;
    }

    const mount = mountRef.current;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    camera.position.set(0, 0, 7.2);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    // A lower preview pixel ratio reduces GPU work substantially on high-DPI displays.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, initialControls.fastPreview ? 1.5 : 2));
    renderer.setClearColor(
      initialControls.alpha ? 0x000000 : new THREE.Color(initialControls.bgColor).getHex(),
      initialControls.alpha ? 0 : 1
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = initialControls.showShadow && initialControls.lightingEnabled;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = initialControls.animation !== "none";
    renderer.shadowMap.needsUpdate = initialControls.showShadow && initialControls.lightingEnabled;
    mount.appendChild(renderer.domElement);

    // Studio IBL Environment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.userData.studioEnvironmentTexture = envTexture;
    scene.environment = null;

    // Lights
    const lightsGroup = new THREE.Group();
    scene.add(lightsGroup);
    lightsGroupRef.current = lightsGroup;
    applyLightingPreset(initialControls.lighting, lightsGroup, initialControls);

    const lightOrbit = new THREE.Group();
    lightOrbit.name = "Key light orbit guide";
    lightOrbit.visible = false;
    for (const rotation of [
      new THREE.Euler(Math.PI / 2, 0, 0),
      new THREE.Euler(0, 0, 0),
      new THREE.Euler(0, Math.PI / 2, 0),
    ]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(LIGHT_GIZMO_RADIUS, 0.008, 6, 96),
        new THREE.MeshBasicMaterial({ color: 0xf6c759, transparent: true, opacity: 0.24, depthTest: false })
      );
      ring.rotation.copy(rotation);
      ring.renderOrder = 20;
      lightOrbit.add(ring);
    }
    const lightGizmo = new THREE.Group();
    lightGizmo.name = "Key light position";
    lightGizmo.visible = false;
    const lightBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 16, 12),
      new THREE.MeshBasicMaterial({
        color: 0xffbd3f,
        depthTest: false,
        depthWrite: false,
        transparent: true,
      })
    );
    const lightHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.23, 0.015, 6, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffd166,
        depthTest: false,
        depthWrite: false,
        transparent: true,
      })
    );
    const lightAxes = new THREE.AxesHelper(0.38);
    const axisMaterials = Array.isArray(lightAxes.material) ? lightAxes.material : [lightAxes.material];
    axisMaterials.forEach((material) => {
      material.depthTest = false;
      material.depthWrite = false;
      material.transparent = true;
      material.opacity = 0.9;
    });
    lightBulb.renderOrder = 51;
    lightHalo.renderOrder = 50;
    lightAxes.renderOrder = 52;
    lightGizmo.add(lightBulb, lightHalo, lightAxes);
    lightGizmo.renderOrder = 21;
    const customLightGizmos = new THREE.Group();
    customLightGizmos.name = "Custom light positions";
    customLightGizmos.visible = initialControls.lightingEnabled &&
      initialControls.customLights.some((light) => light.enabled !== false);
    customLightGizmos.renderOrder = 21;
    syncCustomLightGizmos(customLightGizmos, initialControls.customLights);
    scene.add(lightOrbit, lightGizmo, customLightGizmos);
    lightOrbitRef.current = lightOrbit;
    lightGizmoRef.current = lightGizmo;
    customLightGizmosRef.current = customLightGizmos;
    syncLightGizmoPosition(
      lightsGroup,
      lightGizmo,
      Boolean(controlsRefCurrent.current.keyLightPosition)
    );

    scene.environment = null;

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.08;
    orbit.enablePan = true;
    orbit.enableZoom = true;
    orbit.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    orbit.mouseButtons.RIGHT = THREE.MOUSE.PAN;
    orbit.minDistance = 3;
    orbit.maxDistance = 15;

    const grid = new THREE.GridHelper(8, 16, 0x64748b, 0x334155);
    grid.position.y = -2.25;
    grid.material.transparent = true;
    grid.material.opacity = 0.32;
    grid.visible = true;
    scene.add(grid);
    gridRef.current = grid;

    const axes = new THREE.AxesHelper(2.2);
    axes.position.set(-2.9, -2.05, 0);
    axes.visible = true;
    scene.add(axes);
    axesRef.current = axes;

    const transform = new TransformControls(camera, renderer.domElement);
    transform.setSize(0.72);
    const transformHelper = transform.getHelper();
    transformHelper.visible = false;
    scene.add(transformHelper);
    transformRef.current = transform;

    const publishCamera = () => {
      needsRenderRef.current = true;
      if (!cameraRef.current || !controlsRef.current) return;
      const position = cameraRef.current.position;
      const target = controlsRef.current.target;
      onCameraChangeRef.current({
        view: cameraViewRef.current,
        position: [position.x, position.y, position.z],
        target: [target.x, target.y, target.z],
        fov: cameraRef.current.fov,
        zoom: cameraRef.current.zoom,
      });
    };

    orbit.addEventListener("change", publishCamera);

    const readTransform = (): Partial<StudioControls> | null => {
      if (!selectedObjectRef.current) return null;
      const baseScale = (selectedObjectRef.current.userData?.baseScale as number) || 1;
      return {
        posX: selectedObjectRef.current.position.x * 30,
        posY: -selectedObjectRef.current.position.y * 30,
        posZ: selectedObjectRef.current.position.z * 30,
        rotX: THREE.MathUtils.radToDeg(selectedObjectRef.current.rotation.x),
        rotY: THREE.MathUtils.radToDeg(selectedObjectRef.current.rotation.y),
        rotZ: THREE.MathUtils.radToDeg(selectedObjectRef.current.rotation.z),
        scale: THREE.MathUtils.clamp((selectedObjectRef.current.scale.x / baseScale) * 100, 30, 250),
      };
    };
    const publishTransform = () => {
      needsRenderRef.current = true;
      const attachedCustomLightId = transform.object?.userData.customLightId;
      if (
        rendererRef.current &&
        controlsRefCurrent.current.showShadow &&
        typeof attachedCustomLightId !== "string"
      ) {
        rendererRef.current.shadowMap.needsUpdate = true;
      }
      if (viewportToolRef.current === "light") {
        const attachedObject = transform.object;
        const customLightId = attachedObject?.userData.customLightId;
        if (typeof customLightId === "string" && attachedObject) {
          const light = lightsGroupRef.current?.children.find(
            (child) => child.userData.customLightId === customLightId
          );
          syncCustomLightDirection(
            attachedObject,
            light instanceof THREE.DirectionalLight ? light : undefined
          );
          return;
        }
        const keyLight = lightsGroupRef.current?.children.find((child) => child.userData.studioRole === "key");
        const baseDirection = keyLight?.userData.baseDirection;
        const gizmoPosition = lightGizmoRef.current?.position;
        if (baseDirection instanceof THREE.Vector3 && gizmoPosition) {
          onLightChangeRef.current({
            ...getLightAngleOffsets(gizmoPosition, baseDirection),
            keyLightPosition: [gizmoPosition.x, gizmoPosition.y, gizmoPosition.z],
          });
        }
        return;
      }
      const values = readTransform();
      if (values) onTransformChangeRef.current(values);
    };
    const onTransformDragging = (event: { value: unknown }) => {
      orbit.enabled = event.value !== true;
      if (event.value !== true && viewportToolRef.current === "light") {
        const attachedObject = transform.object;
        const customLightId = attachedObject?.userData.customLightId;
        if (typeof customLightId === "string" && attachedObject) {
          const direction = attachedObject.position.clone().normalize();
          if (direction.lengthSq() > 0) {
            const azimuth = THREE.MathUtils.radToDeg(Math.atan2(direction.x, direction.z));
            const elevation = THREE.MathUtils.radToDeg(
              Math.asin(THREE.MathUtils.clamp(direction.y, -1, 1))
            );
            const position: [number, number, number] = [
              attachedObject.position.x,
              attachedObject.position.y,
              attachedObject.position.z,
            ];
            const customLights = controlsRefCurrent.current.customLights.map((light) =>
              light.id === customLightId
                ? {
                    ...light,
                    azimuth,
                    elevation,
                    position,
                  }
                : light
            );
            onLightChangeRef.current({ customLights });
          }
        } else {
          const keyLight = lightsGroupRef.current?.children.find((child) => child.userData.studioRole === "key");
          const baseDirection = keyLight?.userData.baseDirection;
          const gizmoPosition = lightGizmoRef.current?.position;
          if (baseDirection instanceof THREE.Vector3 && gizmoPosition) {
            onLightChangeRef.current({
              ...getLightAngleOffsets(gizmoPosition, baseDirection),
              keyLightPosition: [gizmoPosition.x, gizmoPosition.y, gizmoPosition.z],
            });
          }
        }
      } else if (event.value !== true) {
        const values = readTransform();
        if (values) onTransformCommitRef.current(values);
      }
    };
    transform.addEventListener("dragging-changed", onTransformDragging);
    transform.addEventListener("objectChange", publishTransform);

    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;
    controlsRef.current = orbit;

    const handleContextMenu = (event: MouseEvent) => event.preventDefault();
    renderer.domElement.addEventListener("contextmenu", handleContextMenu);

    const resize = () => {
      needsRenderRef.current = true;
      const rect = mount.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(mount);

    // Butter-smooth 60fps render loop
    const animate = () => {
      const c = controlsRefCurrent.current;
      if (c.animation !== previousAnimationRef.current) {
        previousAnimationRef.current = c.animation;
        animationStartedAtRef.current = performance.now();
        if (rendererRef.current && c.showShadow) rendererRef.current.shadowMap.needsUpdate = true;
      }
      const animationStartedAt = animationStartedAtRef.current ?? performance.now();
      const elapsed = (performance.now() - animationStartedAt) / 1000;
      const speed = c.animSpeed || 1;

      if (iconRef.current) {
        poseScene(iconRef.current, c.moveBase, c.animation, elapsed, speed);
        if (anchorHelpersRef.current) {
          anchorHelpersRef.current.children.forEach((marker) => {
            const target = marker.userData.anchorTarget as THREE.Object3D | undefined;
            if (target) target.getWorldPosition(marker.position);
          });
        }
      }

      orbit.update();
      const shouldRender = c.animation !== "none" || needsRenderRef.current;
      if (shouldRender) {
        renderer.render(scene, camera);
        needsRenderRef.current = false;
      }
      frameRef.current = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      observer.disconnect();
      clearIcon();
      orbit.removeEventListener("change", publishCamera);
      transform.removeEventListener("dragging-changed", onTransformDragging);
      transform.removeEventListener("objectChange", publishTransform);
      transform.detach();
      scene.remove(transform.getHelper());
      transform.dispose();
      orbit.dispose();
      scene.remove(lightOrbit, lightGizmo);
      disposeObject(lightOrbit);
      disposeObject(lightGizmo);
      lightOrbitRef.current = null;
      lightGizmoRef.current = null;
      if (customLightGizmosRef.current) {
        scene.remove(customLightGizmosRef.current);
        disposeObject(customLightGizmosRef.current);
        customLightGizmosRef.current = null;
      }
      lightsGroupRef.current = null;
      scene.remove(grid);
      grid.geometry.dispose();
      if (Array.isArray(grid.material)) grid.material.forEach((material) => material.dispose());
      else grid.material.dispose();
      scene.remove(axes);
      axes.geometry.dispose();
      if (Array.isArray(axes.material)) axes.material.forEach((material) => material.dispose());
      else axes.material.dispose();
      envTexture.dispose();
      pmremGenerator.dispose();
      renderer.domElement.removeEventListener("contextmenu", handleContextMenu);
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [clearIcon, onError]);

  // Lighting updates
  useEffect(() => {
    needsRenderRef.current = true;
    if (lightsGroupRef.current) {
      applyLightingPreset(controls.lighting, lightsGroupRef.current, {
        lightingEnabled: controls.lightingEnabled,
        keyLightPower: controls.keyLightPower,
        fillLightPower: controls.fillLightPower,
        rimLightPower: controls.rimLightPower,
        keyLightEnabled: controls.keyLightEnabled,
        fillLightEnabled: controls.fillLightEnabled,
        rimLightEnabled: controls.rimLightEnabled,
        keyLightSoftness: controls.keyLightSoftness,
        keyLightAzimuth: controls.keyLightAzimuth,
        keyLightElevation: controls.keyLightElevation,
        keyLightPosition: controls.keyLightPosition,
        customLights: controls.customLights,
        fastPreview: controls.fastPreview,
      });
      if (sceneRef.current) {
        sceneRef.current.environment = null;
        sceneRef.current.children
          .filter((child) => child instanceof THREE.AmbientLight || child instanceof THREE.HemisphereLight)
          .forEach((child) => sceneRef.current?.remove(child));
      }
      if (lightGizmoRef.current) {
        syncLightGizmoPosition(
          lightsGroupRef.current,
          lightGizmoRef.current,
          Boolean(controls.keyLightPosition)
        );
      }
      if (customLightGizmosRef.current) {
        if (viewportToolRef.current === "light" && selectedCustomLightIdRef.current) {
          transformRef.current?.detach();
        }
        syncCustomLightGizmos(customLightGizmosRef.current, controls.customLights);
        customLightGizmosRef.current.visible = controls.lightingEnabled &&
          controls.customLights.some((light) => light.enabled !== false);
        if (viewportToolRef.current === "light" && transformRef.current) {
          const selectedLightId = selectedCustomLightIdRef.current;
          const activeMarker = selectedLightId && customLightGizmosRef.current.children.find(
            (marker) => marker.userData.customLightId === selectedLightId
          );
          if (activeMarker) {
            transformRef.current.attach(activeMarker);
            transformRef.current.setMode("translate");
            transformRef.current.setSpace("world");
            transformRef.current.getHelper().visible = controls.lightingEnabled;
            if (lightGizmoRef.current) lightGizmoRef.current.visible = false;
            if (lightOrbitRef.current) lightOrbitRef.current.visible = false;
          } else {
            selectedCustomLightIdRef.current = null;
            if (lightGizmoRef.current) lightGizmoRef.current.visible = controls.lightingEnabled;
            if (lightOrbitRef.current) lightOrbitRef.current.visible = controls.lightingEnabled;
            if (controls.lightingEnabled && lightGizmoRef.current) {
              transformRef.current.attach(lightGizmoRef.current);
            } else {
              transformRef.current.detach();
            }
            transformRef.current.setMode("translate");
            transformRef.current.setSpace("world");
            transformRef.current.getHelper().visible = controls.lightingEnabled;
          }
        }
      }
      if (rendererRef.current && controls.showShadow) {
        rendererRef.current.shadowMap.needsUpdate = true;
      }
    }
  }, [
    controls.lighting,
    controls.lightingEnabled,
    controls.keyLightPower,
    controls.fillLightPower,
    controls.rimLightPower,
    controls.keyLightEnabled,
    controls.fillLightEnabled,
    controls.rimLightEnabled,
    controls.keyLightSoftness,
    controls.keyLightAzimuth,
    controls.keyLightElevation,
    controls.keyLightPosition,
    controls.customLights,
    controls.fastPreview,
  ]);

  useEffect(() => {
    if (rendererRef.current) {
      const pixelRatioCap = controls.animation === "none"
        ? controls.fastPreview ? 1.5 : 2
        : controls.fastPreview ? 1.25 : 1.5;
      rendererRef.current.setPixelRatio(Math.min(window.devicePixelRatio, pixelRatioCap));
      rendererRef.current.shadowMap.enabled = controls.showShadow && controls.lightingEnabled;
      rendererRef.current.shadowMap.autoUpdate = controls.animation !== "none";
      if (controls.showShadow && controls.lightingEnabled) rendererRef.current.shadowMap.needsUpdate = true;
    }
  }, [controls.animation, controls.fastPreview, controls.showShadow, controls.lightingEnabled]);

  // Shadow visibility
  useEffect(() => {
    if (rendererRef.current) {
      rendererRef.current.shadowMap.enabled = controls.showShadow && controls.lightingEnabled;
      rendererRef.current.shadowMap.needsUpdate = controls.showShadow && controls.lightingEnabled;
    }
  }, [controls.showShadow, controls.lightingEnabled]);

  // Instant 0ms Position & Rotation Transform Updates
  useEffect(() => {
    if (!selectedObjectRef.current) return;
    if (transformRef.current?.dragging) return;
    selectedObjectRef.current.rotation.x = THREE.MathUtils.degToRad(controls.rotX);
    selectedObjectRef.current.rotation.y = THREE.MathUtils.degToRad(controls.rotY);
    selectedObjectRef.current.rotation.z = THREE.MathUtils.degToRad(controls.rotZ);
    selectedObjectRef.current.position.set(controls.posX / 30, -controls.posY / 30, controls.posZ / 30);
    const baseScale = (selectedObjectRef.current.userData?.baseScale as number) || 1;
    selectedObjectRef.current.scale.setScalar(baseScale * controls.scale / 100);
    if (rendererRef.current && controls.showShadow) rendererRef.current.shadowMap.needsUpdate = true;
  }, [controls.rotX, controls.rotY, controls.rotZ, controls.posX, controls.posY, controls.posZ, controls.scale]);

  // Instant 0ms Material updates
  useEffect(() => {
    const target = selectedObjectRef.current;
    if (!target) return;
    let active = true;
    const current = controlsRefCurrent.current;
    const textureDimensions = asset?.text ? getSvgTextureDimensions(asset.text) : undefined;
    void createMaterialTexture(current, textureDimensions).then((textureMap) => {
      if (!active) {
        textureMap?.dispose();
        return;
      }
      const disposedTextures = new Set<THREE.Texture>();
      target.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh) return;
        const pathColor = mesh.userData?.pathColor || current.color;
        const newMat = makeMaterial(current, pathColor, textureMap);
        if (mesh.material) {
          if (Array.isArray(mesh.material)) mesh.material.forEach((material) => disposeMaterial(material, disposedTextures));
          else disposeMaterial(mesh.material, disposedTextures);
        }
        mesh.material = newMat;
      });
    }).catch((textureError: unknown) => {
      if (active) onError(textureError instanceof Error ? textureError.message : "Unable to load material texture.");
    });
    return () => {
      active = false;
    };
  }, [
    controls.material,
    controls.color,
    controls.colorMode,
    controls.roughness,
    controls.brightness,
    controls.texture,
    controls.textureDataUrl,
    controls.textureScale,
    asset?.text,
    onError,
  ]);

  // Background color / alpha updates
  useEffect(() => {
    if (rendererRef.current) {
      const bgHex = new THREE.Color(controls.bgColor).getHex();
      rendererRef.current.setClearColor(controls.alpha ? 0x000000 : bgHex, controls.alpha ? 0 : 1);
    }
  }, [controls.alpha, controls.bgColor]);

  // Latest asset for the rebuild effect below, which should only re-run when the asset id changes.
  const assetRef = useRef(asset);
  useEffect(() => {
    assetRef.current = asset;
  }, [asset]);

  // Debounced Geometry rebuild when geometry settings change. Scale is applied as a
  // transform in the render loop and must not trigger an expensive mesh rebuild.
  useEffect(() => {
    const asset = assetRef.current;
    if (!asset) {
      clearIcon();
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      if (!active) return;
      loadIcon(asset, controlsRefCurrent.current).catch((error: unknown) => {
        onError(error instanceof Error ? error.message : "Unable to load asset.");
      });
    }, 25);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    asset?.id,
    assets.map((item) => `${item.id}:${JSON.stringify(item.objectControls || {})}`).join("|"),
    controls.depth,
    controls.bevel,
    controls.fastPreview,
    controls.artboardMode,
    controls.customSize,
    clearIcon,
    loadIcon,
    onError,
  ]);

  useImperativeHandle(
    ref,
    () => ({
      resetView: () => {
        if (!cameraRef.current || !controlsRef.current) return;
        cameraViewRef.current = "perspective";
        cameraRef.current.position.set(0, 0, 7.2);
        cameraRef.current.zoom = 1;
        cameraRef.current.updateProjectionMatrix();
        controlsRef.current.target.set(0, 0, 0);
        controlsRef.current.update();
      },
      centerObject: () => {
        const target = selectedObjectRef.current || iconRef.current;
        if (!target || !controlsRef.current) return;
        target.position.set(0, 0, 0);
        controlsRef.current.target.set(0, 0, 0);
        controlsRef.current.update();
      },
      frameObject: () => {
        const target = iconRef.current || selectedObjectRef.current;
        if (!target || !cameraRef.current || !controlsRef.current) return;
        const bounds = new THREE.Box3().setFromObject(target);
        const sphere = bounds.getBoundingSphere(new THREE.Sphere());
        const fitDistance = sphere.radius / Math.tan(THREE.MathUtils.degToRad(cameraRef.current.fov * 0.5)) * 1.35;
        const direction = cameraRef.current.position.clone().sub(controlsRef.current.target).normalize();
        cameraRef.current.position.copy(sphere.center).add(direction.multiplyScalar(Math.max(3, fitDistance)));
        controlsRef.current.target.copy(sphere.center);
        cameraRef.current.zoom = 1;
        cameraRef.current.updateProjectionMatrix();
        controlsRef.current.update();
      },
      setCameraView: (view) => {
        if (!cameraRef.current || !controlsRef.current) return;
        cameraViewRef.current = view;
        const target = controlsRef.current.target.clone();
        const distance = 7.2;
        const positions: Record<CameraView, THREE.Vector3> = {
          perspective: new THREE.Vector3(0, 0, distance),
          front: new THREE.Vector3(0, 0, distance),
          top: new THREE.Vector3(0, distance, 0.001),
          side: new THREE.Vector3(distance, 0, 0.001),
          iso: new THREE.Vector3(distance * 0.65, distance * 0.55, distance * 0.65),
        };
        cameraRef.current.position.copy(target).add(positions[view]);
        cameraRef.current.zoom = 1;
        cameraRef.current.lookAt(target);
        cameraRef.current.updateProjectionMatrix();
        controlsRef.current.target.copy(target);
        controlsRef.current.update();
      },
      setViewportTool: (tool, customLightId) => {
        viewportToolRef.current = tool;
        needsRenderRef.current = true;
        selectedCustomLightIdRef.current = tool === "light" ? customLightId ?? null : null;
        const positioningCustomLight = tool === "light" && Boolean(customLightId);
        if (lightOrbitRef.current) lightOrbitRef.current.visible = tool === "light" && !positioningCustomLight;
        if (lightGizmoRef.current) lightGizmoRef.current.visible = tool === "light" && !positioningCustomLight;
        if (rendererRef.current) rendererRef.current.domElement.style.cursor = "";
        if (!transformRef.current) return;
        if (tool === "select") {
          transformRef.current.detach();
          transformRef.current.getHelper().visible = false;
          if (controlsRef.current) controlsRef.current.enabled = true;
          return;
        }
        if (positioningCustomLight) {
          const selectedMarker = customLightGizmosRef.current?.children.find(
            (marker) => marker.userData.customLightId === customLightId
          );
          if (!selectedMarker) {
            transformRef.current.detach();
            transformRef.current.getHelper().visible = false;
            return;
          }
          transformRef.current.attach(selectedMarker);
          transformRef.current.setMode("translate");
          transformRef.current.setSpace("world");
          transformRef.current.getHelper().visible = true;
          if (controlsRef.current) controlsRef.current.enabled = true;
          return;
        }
        const selectedCustomMarker = customLightId && customLightGizmosRef.current?.children.find(
          (marker) => marker.userData.customLightId === customLightId
        );
        const target = tool === "light"
          ? selectedCustomMarker || lightGizmoRef.current
          : selectedObjectRef.current;
        if (!target) {
          transformRef.current.detach();
          transformRef.current.getHelper().visible = false;
          return;
        }
        transformRef.current.attach(target);
        transformRef.current.setMode(tool === "translate" || tool === "light" ? "translate" : tool);
        transformRef.current.setSpace("world");
        transformRef.current.getHelper().visible = true;
        if (controlsRef.current) controlsRef.current.enabled = true;
      },
      setGuidesVisible: (visible) => {
        needsRenderRef.current = true;
        if (gridRef.current) gridRef.current.visible = visible;
        if (axesRef.current) axesRef.current.visible = visible;
      },
      getCameraState: () => {
        if (!cameraRef.current || !controlsRef.current) {
          return { view: "perspective", position: [0, 0, 7.2], target: [0, 0, 0], fov: 36, zoom: 1 };
        }
        const position = cameraRef.current.position;
        const target = controlsRef.current.target;
        return {
          view: cameraViewRef.current,
          position: [position.x, position.y, position.z],
          target: [target.x, target.y, target.z],
          fov: cameraRef.current.fov,
          zoom: cameraRef.current.zoom,
        };
      },
      setManualPose: (rotX, rotY, rotZ = 0) => {
        if (!iconRef.current) return;
        iconRef.current.rotation.set(
          THREE.MathUtils.degToRad(rotX),
          THREE.MathUtils.degToRad(rotY),
          THREE.MathUtils.degToRad(rotZ)
        );
      },
      exportBlob: async (targetAsset, format, resolution, sceneAssets) => {
        const size = resolutionSize[resolution];
        const aspect = cameraFrameAspect[controls.frameRatio];
        const width = aspect >= 1 ? size : Math.round(size * aspect);
        const height = aspect >= 1 ? Math.round(size / aspect) : size;
        const { canvas: offCanvas, renderer: offRenderer, envTexture } = getSharedExportRenderer(width, height, controls.alpha);

        const bgHex = new THREE.Color(controls.bgColor).getHex();
        offRenderer.setClearColor(controls.alpha ? 0x000000 : bgHex, controls.alpha ? 0 : 1);
        offRenderer.shadowMap.enabled = controls.lightingEnabled && controls.showShadow && controls.exportShadow;
        offRenderer.shadowMap.autoUpdate = true;

        const offScene = new THREE.Scene();
        const offCamera = new THREE.PerspectiveCamera(36, aspect, 0.1, 100);
        const previewCamera = cameraRef.current;
        offCamera.fov = previewCamera?.fov || 36;
        offCamera.zoom = previewCamera?.zoom || 1;
        offCamera.position.set(
          previewCamera?.position.x ?? 0,
          previewCamera?.position.y ?? 0,
          previewCamera?.position.z ?? 7.2
        );
        offCamera.lookAt(
          controlsRef.current?.target.x ?? 0,
          controlsRef.current?.target.y ?? 0,
          controlsRef.current?.target.z ?? 0
        );
        offCamera.updateProjectionMatrix();

        offScene.environment = null;

        const offLights = new THREE.Group();
        offScene.add(offLights);
        applyLightingPreset(controls.lighting, offLights, { ...controls, fastPreview: false }, true);
        offScene.environment = null;

        const exportGroup = await createSceneGroup(
          sceneAssets?.length ? sceneAssets : [targetAsset],
          controls,
          true
        );
        offScene.add(exportGroup);

        offRenderer.render(offScene, offCamera);

        const blob = await new Promise<Blob>((resolve, reject) => {
          offCanvas.toBlob(
            (result) => {
              if (result) resolve(result);
              else reject(new Error("Export render failed."));
            },
            format === "png" ? "image/png" : "image/webp",
            0.98
          );
        });

        // Clean up only geometry and mesh objects; keep persistent WebGL context alive for the next batch icon!
        offScene.remove(exportGroup);
        disposeObject(exportGroup);
        offScene.clear();

        return blob;
      },
      export3DModel: async (targetAsset, format, sceneAssets) => {
        const exportGroup = await createSceneGroup(
          sceneAssets?.length ? sceneAssets : [targetAsset],
          controls,
          true
        );
        try {
          if (format === "obj") {
            const exporter = new OBJExporter();
            const result = exporter.parse(exportGroup);
            disposeObject(exportGroup);
            return result;
          } else {
            const exporter = new GLTFExporter();
            const result = await new Promise<Blob>((resolve, reject) => {
              exporter.parse(
                exportGroup,
                (gltf) => {
                  if (gltf instanceof ArrayBuffer) {
                    resolve(new Blob([gltf], { type: "model/gltf-binary" }));
                  } else {
                    resolve(new Blob([JSON.stringify(gltf, null, 2)], { type: "model/gltf+json" }));
                  }
                },
                (error) => reject(error),
                { binary: true }
              );
            });
            disposeObject(exportGroup);
            return result;
          }
        } catch (err) {
          disposeObject(exportGroup);
          throw err;
        }
      },
      record360Video: async (targetAsset, durationSeconds, onProgress, sceneAssets) => {
        const qualityProfile = VIDEO_RESOLUTION_PROFILES[controls.videoResolution] || VIDEO_RESOLUTION_PROFILES["1080p"];
        const recordWidth = qualityProfile.width;
        const recordHeight = qualityProfile.height;
        const fps = controls.videoFps || 30;
        const bitrate = qualityProfile.defaultBitrate;

        const offCanvas = document.createElement("canvas");
        offCanvas.width = recordWidth;
        offCanvas.height = recordHeight;

        const offRenderer = new THREE.WebGLRenderer({
          canvas: offCanvas,
          antialias: true,
          alpha: false,
          preserveDrawingBuffer: true,
          powerPreference: "high-performance",
        });
        offRenderer.setSize(recordWidth, recordHeight, false);
        offRenderer.setPixelRatio(1);
        offRenderer.outputColorSpace = THREE.SRGBColorSpace;
        offRenderer.toneMapping = THREE.ACESFilmicToneMapping;
        offRenderer.toneMappingExposure = 1.15;
        offRenderer.shadowMap.enabled = controls.lightingEnabled && controls.showShadow && controls.exportShadow;
        offRenderer.shadowMap.type = THREE.PCFShadowMap;
        offRenderer.shadowMap.autoUpdate = true;

        const bgHex = new THREE.Color(controls.alpha ? "#101116" : controls.bgColor).getHex();
        offRenderer.setClearColor(bgHex, 1);

        const offScene = new THREE.Scene();
        const aspect = recordWidth / recordHeight;
        // Dynamically adjust camera distance for portrait (9:16) or square (1:1) so icon is never cropped
        const cameraDistance = aspect < 1 ? 7.2 / aspect : 7.2;
        const offCamera = new THREE.PerspectiveCamera(36, aspect, 0.1, 100);
        const previewCamera = cameraRef.current;
        offCamera.fov = previewCamera?.fov || 36;
        offCamera.zoom = previewCamera?.zoom || 1;
        if (previewCamera) {
          offCamera.position.set(previewCamera.position.x, previewCamera.position.y, previewCamera.position.z);
          offCamera.lookAt(
            controlsRef.current?.target.x ?? 0,
            controlsRef.current?.target.y ?? 0,
            controlsRef.current?.target.z ?? 0
          );
        } else {
          offCamera.position.set(0, 0, cameraDistance);
          offCamera.lookAt(0, 0, 0);
        }
        offCamera.updateProjectionMatrix();

        const pmremGenerator = new THREE.PMREMGenerator(offRenderer);
        pmremGenerator.compileEquirectangularShader();
        const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.02).texture;
        offScene.environment = null;

        const offLights = new THREE.Group();
        offScene.add(offLights);
        applyLightingPreset(controls.lighting, offLights, { ...controls, fastPreview: false }, true);
        offScene.environment = null;

        const exportGroup = await createSceneGroup(
          sceneAssets?.length ? sceneAssets : [targetAsset],
          controls,
          true
        );
        offScene.add(exportGroup);

        // Pre-render ready frame
        offRenderer.render(offScene, offCamera);

        const stream = offCanvas.captureStream(0);
        const videoTrack = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined;
        let mediaRecorder: MediaRecorder | null = null;

        try {
          if (typeof MediaRecorder === "undefined") {
            throw new Error("Video export is not supported by this browser. Try Chrome, Edge, or Firefox.");
          }

          let selectedMimeType = "video/webm";
          let formatExt = "webm";

          const candidateTypes = [
            { mime: "video/mp4;codecs=avc1.640028,mp4a.40.2", ext: "mp4" },
            { mime: "video/mp4;codecs=avc1.4d4028", ext: "mp4" },
            { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4" },
            { mime: "video/mp4", ext: "mp4" },
            { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
            { mime: "video/webm;codecs=vp9", ext: "webm" },
            { mime: "video/webm;codecs=vp8", ext: "webm" },
            { mime: "video/webm", ext: "webm" },
          ];

          for (const cand of candidateTypes) {
            if (MediaRecorder.isTypeSupported(cand.mime)) {
              selectedMimeType = cand.mime;
              formatExt = cand.ext;
              break;
            }
          }

          const recorder = new MediaRecorder(stream, {
            mimeType: selectedMimeType,
            videoBitsPerSecond: bitrate,
          });
          mediaRecorder = recorder;

          const chunks: Blob[] = [];
          recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) chunks.push(e.data);
          };

          const duration = Math.max(5, Math.min(60, durationSeconds || 10));
          const totalFrames = Math.round(duration * fps);
          const speed = controls.animSpeed || 1;
          const videoAnimation = controls.animation === "none" ? "turntable" : controls.animation;

          recorder.start(100);

          const frameDurationMs = 1000 / fps;
          const recordingStart = performance.now();

          for (let i = 0; i < totalFrames; i++) {
            const frameDeadline = recordingStart + i * frameDurationMs;
            const frameDelay = frameDeadline - performance.now();
            if (frameDelay > 0) {
              await new Promise<void>((resolve) => window.setTimeout(resolve, frameDelay));
            }
            const frameProgress = i / totalFrames;
            const animTime = frameProgress * duration;

            poseScene(
              exportGroup,
              controls.moveBase,
              videoAnimation,
              animTime,
              speed,
              videoAnimation === "turntable" ? frameProgress * Math.PI * 2 : undefined
            );

            offRenderer.render(offScene, offCamera);
            videoTrack?.requestFrame();
            onProgress(Math.round(frameProgress * 100));
          }
          onProgress(100);

          if (recorder.state === "recording") {
            recorder.requestData();
          }

          await new Promise((r) => setTimeout(r, 200));

          const videoBlob = await new Promise<Blob>((resolve, reject) => {
            recorder.onstop = () => {
              const blob = new Blob(chunks, { type: selectedMimeType });
              if (!blob.size) reject(new Error("Video export produced an empty file. Please try a shorter duration or 1080p."));
              else resolve(blob);
            };
            recorder.onerror = () => reject(new Error("Video recording failed. Please try WebM or a shorter duration."));
            recorder.stop();
          });

          return {
            blob: videoBlob,
            format: formatExt,
            width: recordWidth,
            height: recordHeight,
            fps,
          };
        } finally {
          try {
            if (mediaRecorder && (mediaRecorder as MediaRecorder).state === "recording") {
              (mediaRecorder as MediaRecorder).stop();
            }
          } catch {}
          try {
            stream.getTracks().forEach((track) => track.stop());
          } catch {}
          try {
            offScene.remove(exportGroup);
            disposeObject(exportGroup);
          } catch {}
          try {
            envTexture.dispose();
            pmremGenerator.dispose();
            offRenderer.dispose();
          } catch {}
          offCanvas.width = 0;
          offCanvas.height = 0;
        }
      },
    }),
    [controls]
  );

  return (
    <div
      ref={mountRef}
      className="absolute inset-0 cursor-grab active:cursor-grabbing"
      style={{ visibility: sceneVisible ? "visible" : "hidden" }}
      aria-hidden={!sceneVisible}
      aria-label="Interactive 3D icon viewport"
    />
  );
});

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  const safeVal = typeof value === "number" && !isNaN(value) ? value : min;
  const progress = `${Math.min(100, Math.max(0, ((safeVal - min) / (max - min)) * 100))}%`;
  const commitNumber = (rawValue: string) => {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) return;
    onChange(Math.min(max, Math.max(min, parsed)));
  };

  return (
    <label className="block space-y-2">
      <span className="flex items-center justify-between text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-secondary)]">
        <span>{label}</span>
        <span className="flex items-center gap-1 text-primary font-mono font-bold">
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={safeVal}
            onChange={(event) => commitNumber(event.target.value)}
            onBlur={(event) => commitNumber(event.target.value)}
            className="h-6 w-16 rounded border border-[var(--card-border)] bg-[var(--card-bg)] px-1 text-right text-xs text-primary outline-none focus:border-primary"
            aria-label={`${label} number`}
          />
          {suffix}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={safeVal}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-primary cursor-pointer h-2 bg-foreground/10 rounded-lg"
        style={{ "--range-progress": progress } as React.CSSProperties}
        aria-label={label}
      />
    </label>
  );
}

export default function IconStudio() {
  const router = useRouter();
  const [assets, setAssets] = useState<IconAsset[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeCustomLightId, setActiveCustomLightId] = useState<string | null>(null);
  const [previewIds, setPreviewIds] = useState<string[]>([]);
  const [cameraFrameVisible, setCameraFrameVisible] = useState(false);
  const [assetContextMenu, setAssetContextMenu] = useState<{ assetId: string; x: number; y: number } | null>(null);
  const [copiedLayerStyle, setCopiedLayerStyle] = useState<Partial<StudioControls> | null>(null);
  const [controls, setControls] = useState<StudioControls>(defaultControls);
  const [controlsHydrated, setControlsHydrated] = useState(false);
  const [viewportTool, setViewportTool] = useState<ViewportTool>("select");
  const [guidesVisible, setGuidesVisible] = useState(true);
  const [anchorsVisible, setAnchorsVisible] = useState(true);
  const [cameraState, setCameraState] = useState<CameraState>({
    view: "perspective",
    position: [0, 0, 7.2],
    target: [0, 0, 0],
    fov: 36,
    zoom: 1,
  });
  const [advancedTransform, setAdvancedTransform] = useState(false);
  const [hexDraft, setHexDraft] = useState(defaultControls.color);
  const [bgHexDraft, setBgHexDraft] = useState(defaultControls.bgColor);
  const [error, setError] = useState("");
  const [batch, setBatch] = useState<BatchStatus>({ running: false, current: "", completed: 0, failed: 0, total: 0 });
  const [videoRecording, setVideoRecording] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [completedVideos, setCompletedVideos] = useState<
    { id: string; name: string; url: string; blob: Blob; filename: string; size: string; res: string }[]
  >([]);
  const [copySuccess, setCopySuccess] = useState(false);
  const cancelBatch = useRef(false);
  const hasSavedControlsRef = useRef(false);
  const ffmpegRef = useRef<FFmpeg | null>(null);
  const ffmpegLoadRef = useRef<Promise<FFmpeg> | null>(null);
  const previewRef = useRef<PreviewHandle | null>(null);
  const viewportFileInputRef = useRef<HTMLInputElement | null>(null);
  const textureUploadRef = useRef<HTMLInputElement | null>(null);
  const restoredAssetsRef = useRef(false);
  const initializationStartedRef = useRef(false);
  const selectedAsset = assets.find((asset) => asset.id === selectedId);
  const activeSceneAssets = assets.filter((asset) => previewIds.includes(asset.id));

  useEffect(() => {
    if (!selectedAsset) return;
    setControls((current) => ({
      ...current,
      color: selectedAsset.objectControls?.color ?? defaultControls.color,
      colorMode: selectedAsset.objectControls?.colorMode ?? defaultControls.colorMode,
      material: selectedAsset.objectControls?.material ?? defaultControls.material,
      texture: selectedAsset.objectControls?.texture ?? defaultControls.texture,
      textureDataUrl: selectedAsset.objectControls?.textureDataUrl ?? defaultControls.textureDataUrl,
      textureScale: selectedAsset.objectControls?.textureScale ?? defaultControls.textureScale,
      depth: selectedAsset.objectControls?.depth ?? defaultControls.depth,
      bevel: selectedAsset.objectControls?.bevel ?? defaultControls.bevel,
      bevelSmoothing: selectedAsset.objectControls?.bevelSmoothing ?? defaultControls.bevelSmoothing,
      roughness: selectedAsset.objectControls?.roughness ?? defaultControls.roughness,
      brightness: selectedAsset.objectControls?.brightness ?? defaultControls.brightness,
      posX: selectedAsset.objectControls?.posX ?? defaultControls.posX,
      posY: selectedAsset.objectControls?.posY ?? defaultControls.posY,
      posZ: selectedAsset.objectControls?.posZ ?? defaultControls.posZ,
      rotX: selectedAsset.objectControls?.rotX ?? defaultControls.rotX,
      rotY: selectedAsset.objectControls?.rotY ?? defaultControls.rotY,
      rotZ: selectedAsset.objectControls?.rotZ ?? defaultControls.rotZ,
      scale: selectedAsset.objectControls?.scale ?? defaultControls.scale,
    }));
  }, [selectedAsset?.id]);

  const convertVideoToMp4 = async (blob: Blob, format: string, fps = 30) => {
    if (format === "mp4") return { blob, format };
    if (typeof window === "undefined") return { blob, format };

    if (!ffmpegLoadRef.current) {
      ffmpegLoadRef.current = (async () => {
        const ffmpeg = new FFmpeg();
        const baseURL = "https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm";
        await ffmpeg.load({
          coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, "text/javascript"),
          wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, "application/wasm"),
        });
        ffmpegRef.current = ffmpeg;
        return ffmpeg;
      })();
    }

    const ffmpeg = await ffmpegLoadRef.current;
    await ffmpeg.deleteFile("input.webm").catch(() => undefined);
    await ffmpeg.deleteFile("output.mp4").catch(() => undefined);
    await ffmpeg.writeFile("input.webm", await fetchFile(blob));
    try {
      await ffmpeg.exec([
        "-i", "input.webm",
        "-an",
        "-c:v", "libx264",
        "-preset", "medium",
        "-profile:v", "high",
        "-level:v", "5.1",
        "-r", String(fps),
        "-crf", "18",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        "output.mp4",
      ]);
      const output = await ffmpeg.readFile("output.mp4");
      if (typeof output === "string") throw new Error("FFmpeg returned invalid MP4 data.");
      const mp4Bytes = new Uint8Array(output);
      const mp4Buffer = new ArrayBuffer(mp4Bytes.byteLength);
      new Uint8Array(mp4Buffer).set(mp4Bytes);
      return { blob: new Blob([mp4Buffer], { type: "video/mp4" }), format: "mp4" };
    } finally {
      await ffmpeg.deleteFile("input.webm").catch(() => undefined);
      await ffmpeg.deleteFile("output.mp4").catch(() => undefined);
    }
  };

  const STUDIO_ASSETS_KEY = "mcustock_studio_assets";

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STUDIO_CONTROLS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<StudioControls>;
        if (parsed && typeof parsed === "object") {
          const restored = { ...defaultControls, ...parsed };
          hasSavedControlsRef.current = true;
          setControls(restored);
          setHexDraft(restored.color);
          setBgHexDraft(restored.bgColor);
        }
      }
    } catch {
    } finally {
      setControlsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!controlsHydrated) return;
    try {
      localStorage.setItem(STUDIO_CONTROLS_KEY, JSON.stringify({ ...controls, textureDataUrl: "" }));
    } catch {
    }
  }, [controls, controlsHydrated]);

  useEffect(() => {
    if (initializationStartedRef.current) return;
    initializationStartedRef.current = true;

    const initAssets = async () => {
      // 1. Restore existing assets from memory / IndexedDB
      const existingAssets: IconAsset[] =
        idbGetSync<IconAsset[]>(STUDIO_ASSETS_KEY) ||
        readSessionValue<IconAsset[]>(STUDIO_ASSETS_KEY) ||
        (await idbGet<IconAsset[]>(STUDIO_ASSETS_KEY)) ||
        [];

      // 2. Check for imported icons from Vector Splitter
      const importedValue =
        idbGetSync<Array<{ svg: string; name: string; createdAt?: number; preparedFor3D?: boolean }>>("mcustock_studio_import") ||
        readSessionValue<Array<{ svg: string; name: string; createdAt?: number; preparedFor3D?: boolean }>>("mcustock_studio_import") ||
        (await idbGet<Array<{ svg: string; name: string; createdAt?: number; preparedFor3D?: boolean }>>("mcustock_studio_import"));

      let finalAssets = [...existingAssets];
      let newSelectedId = existingAssets[0]?.id || "";

      if (importedValue) {
        const imported = Array.isArray(importedValue) ? importedValue : [importedValue];
        const batchImports = imported.filter((item) => item && typeof item.svg === "string" && typeof item.name === "string");

        if (batchImports.length > 0) {
          const assetsToAdd: IconAsset[] = batchImports.map((item, index) => ({
            id: `splitter-${Date.now()}-${index}`,
            name: item.name,
            text: item.svg,
            preview: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(item.svg)}`,
            preparedFor3D: item.preparedFor3D === true,
          }));

          // Avoid duplicates while PRESERVING existing 3D studio files!
          const nonDuplicateExisting = existingAssets.filter(
            (existing) => !assetsToAdd.some((added) => added.name === existing.name && added.text === existing.text)
          );

          finalAssets = [...assetsToAdd, ...nonDuplicateExisting].slice(0, MAX_FILES);
          newSelectedId = assetsToAdd[0]?.id || "";

          if (batchImports.some((item) => item.preparedFor3D) && !hasSavedControlsRef.current) {
            setControls((current) => ({
              ...current,
              material: "glossy",
              depth: 8,
              bevel: 5.5,
              roughness: 10,
              bevelSmoothing: 18,
              fastPreview: false,
              lighting: "studio",
              colorMode: "svg",
            }));
          }

          // Clear the one-time import queue so it doesn't re-import on refresh
          removeSessionValue("mcustock_studio_import");
          void idbRemove("mcustock_studio_import");
        }
      }

      setAssets(finalAssets);
      if (newSelectedId) {
        setSelectedId(newSelectedId);
        setSelectedIds([]);
        setPreviewIds([newSelectedId]);
      }
      restoredAssetsRef.current = true;
    };

    void initAssets();
  }, []);

  // Save assets to storage whenever they change
  useEffect(() => {
    if (!restoredAssetsRef.current) return;
    if (!assets.length) {
      removeSessionValue(STUDIO_ASSETS_KEY);
      void idbRemove(STUDIO_ASSETS_KEY);
      return;
    }
    writeSessionValue(STUDIO_ASSETS_KEY, assets);
    void idbSet(STUDIO_ASSETS_KEY, assets);
  }, [assets]);

  const addAssets = useCallback(
    async (files: FileList | File[]) => {
      const incoming = Array.from(files).slice(0, Math.max(0, MAX_FILES - assets.length));
      const parsed: IconAsset[] = [];
      for (const file of incoming) {
        const isSvg = file.name.toLowerCase().endsWith(".svg") || file.type === "image/svg+xml";
        if (!isSvg) {
          setError(`${file.name} is not an SVG file.`);
          continue;
        }
        if (file.size > MAX_FILE_SIZE) {
          setError(`${file.name} is too large. Keep SVG files under 4MB.`);
          continue;
        }
        const text = await file.text();
        if (!text.includes("<svg")) {
          setError(`${file.name} does not look like a valid SVG.`);
          continue;
        }
        parsed.push({
          id: `${Date.now()}-${file.name}-${parsed.length}`,
          name: file.name,
          text,
          preview: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`,
        });
      }
      if (!parsed.length) return;
      setAssets((current) => [...current, ...parsed].slice(0, MAX_FILES));
      setSelectedId(parsed[0].id);
      setSelectedIds([]);
      setPreviewIds((current) => current.length ? current : [parsed[0].id]);
      setError("");
    },
    [assets.length]
  );

  const loadSamplePreset = (type: "cursor" | "coins" | "check" | "chat") => {
    let svgStr = sampleSvgCursor;
    let name = "liquid-glass-cursor.svg";
    if (type === "coins") {
      svgStr = sampleSvgCoins;
      name = "liquid-glass-coin.svg";
    } else if (type === "check") {
      svgStr = sampleSvgCheck;
      name = "liquid-glass-check.svg";
    } else if (type === "chat") {
      svgStr = sampleSvgChat;
      name = "3d-glass-chat-bubbles.svg";
    }

    const sample = {
      id: `sample-${Date.now()}`,
      name,
      text: svgStr,
      preview: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`,
    };
    setAssets((current) => [sample, ...current].slice(0, MAX_FILES));
    setSelectedId(sample.id);
    setSelectedIds([]);
    setPreviewIds([sample.id]);
    setError("");
  };

  const addShape = (kind: ShapeKind) => {
    const labels: Record<ShapeKind, string> = {
      square: "Square",
      circle: "Circle",
      "rounded-square": "Rounded Square",
      ring: "Ring",
    };
    const svg = createShapeSvg(kind, controls.color);
    const shape: IconAsset = {
      id: `shape-${kind}-${Date.now()}`,
      name: `${labels[kind]}.svg`,
      text: svg,
      preview: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
      role: "template",
    };
    setAssets((current) => [shape, ...current].slice(0, MAX_FILES));
    setSelectedId(shape.id);
    setSelectedIds([]);
    setPreviewIds((current) => Array.from(new Set([...current, shape.id])));
    setError("");
  };

  const handleAssetSelect = (id: string, event?: React.MouseEvent) => {
    event?.stopPropagation();
    setSelectedId(id);
    if (event?.ctrlKey || event?.metaKey) {
      setSelectedIds((current) => current.includes(id)
        ? current.filter((selectedId) => selectedId !== id)
        : [...current, id]);
    } else {
      setSelectedIds([id]);
    }
  };

  const togglePreviewAsset = (id: string) => {
    setPreviewIds((current) => current.includes(id)
      ? current.filter((previewId) => previewId !== id)
      : [...current, id]);
  };

  const openAssetContextMenu = (assetId: string, event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setSelectedId(assetId);
    setAssetContextMenu({
      assetId,
      x: Math.min(event.clientX, window.innerWidth - 220),
      y: Math.min(event.clientY, window.innerHeight - 100),
    });
  };

  const copyLayerStyle = (assetId: string) => {
    const asset = assets.find((item) => item.id === assetId);
    if (!asset) return;
    const style: Partial<StudioControls> = {};
    const neutralTransform: Partial<StudioControls> = {
      posX: 0,
      posY: 0,
      posZ: 0,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      scale: 100,
    };
    for (const key of layerStyleKeys) {
      const value = asset.id === selectedId
        ? controls[key]
        : asset.objectControls?.[key] ?? neutralTransform[key] ?? defaultControls[key];
      Object.assign(style, { [key]: value });
    }
    setCopiedLayerStyle(style);
    setAssetContextMenu(null);
  };

  const pasteLayerStyle = () => {
    if (!copiedLayerStyle) return;
    const fallbackTargetId = assetContextMenu?.assetId || selectedId;
    const targetIds = selectedIds.length
      ? selectedIds
      : fallbackTargetId ? [fallbackTargetId] : [];
    if (!targetIds.length) return;
    setAssets((current) => current.map((asset) =>
      targetIds.includes(asset.id)
        ? { ...asset, objectControls: { ...asset.objectControls, ...copiedLayerStyle } }
        : asset
    ));
    if (targetIds.includes(selectedId)) {
      setControls((current) => ({ ...current, ...copiedLayerStyle }));
      if (copiedLayerStyle.color) setHexDraft(copiedLayerStyle.color);
    }
    setAssetContextMenu(null);
  };

  const layerStyleActionsRef = useRef({ copy: copyLayerStyle, paste: pasteLayerStyle, hasCopied: false });
  layerStyleActionsRef.current = { copy: copyLayerStyle, paste: pasteLayerStyle, hasCopied: copiedLayerStyle !== null };

  const removeAsset = (id: string, event?: React.MouseEvent) => {
    if (event) {
      event.stopPropagation();
      event.preventDefault();
    }
    const remaining = assets.filter((asset) => asset.id !== id);
    const nextSelection = selectedIds.filter((item) => item !== id);
    setAssets(remaining);
    setSelectedIds(nextSelection);
    setPreviewIds((currentPreview) => currentPreview.filter((item) => item !== id));
    if (selectedId === id) setSelectedId(nextSelection[0] ?? remaining[0]?.id ?? "");
  };

  const removeSelectedAssets = useCallback(() => {
    if (!selectedIds.length) return;

    const remaining = assets.filter((asset) => !selectedIds.includes(asset.id));
    setAssets(remaining);
    if (selectedIds.includes(selectedId)) setSelectedId(remaining[0]?.id ?? "");
    setSelectedIds([]);
    setPreviewIds((current) => current.filter((id) => !selectedIds.includes(id)));
  }, [assets, selectedIds]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Typing in a field (rename, color hex, search…) must not delete or select assets.
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)
      ) {
        return;
      }
      const isModifierPressed = event.metaKey || event.ctrlKey;
      if ((event.key === "a" || event.key === "A") && isModifierPressed) {
        event.preventDefault();
        if (!assets.length) return;
        const allIds = assets.map((asset) => asset.id);
        setSelectedIds(allIds);
        return;
      }

      // Ctrl/Cmd+C copies the selected layer's look (color, material, depth...), Ctrl/Cmd+V pastes it.
      // Position, rotation and scale are never copied.
      if ((event.key === "c" || event.key === "C") && isModifierPressed) {
        if (window.getSelection()?.toString()) return;
        const sourceId = selectedIds.length === 1 ? selectedIds[0] : selectedId;
        if (!sourceId) return;
        event.preventDefault();
        layerStyleActionsRef.current.copy(sourceId);
        return;
      }
      if ((event.key === "v" || event.key === "V") && isModifierPressed) {
        if (!layerStyleActionsRef.current.hasCopied) return;
        event.preventDefault();
        layerStyleActionsRef.current.paste();
        return;
      }

      if ((event.key === "Delete" || event.key === "Backspace") && selectedIds.length > 0) {
        event.preventDefault();
        removeSelectedAssets();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [assets, selectedIds, selectedId, removeSelectedAssets]);

  const clearAssets = () => {
    cancelBatch.current = true;
    removeSessionValue("mcustock_studio_import");
    void idbRemove("mcustock_studio_import");
    removeSessionValue(STUDIO_ASSETS_KEY);
    void idbRemove(STUDIO_ASSETS_KEY);
    setAssets([]);
    setSelectedId("");
    setSelectedIds([]);
    setPreviewIds([]);
    setAssetContextMenu(null);
    setBatch({ running: false, current: "", completed: 0, failed: 0, total: 0 });
    setError("");
  };

  const updateControl = <K extends keyof StudioControls>(key: K, value: StudioControls[K]) => {
    setControls((current) => ({
      ...current,
      [key]: value,
      ...(key === "lighting" || key === "keyLightAzimuth" || key === "keyLightElevation"
        ? { keyLightPosition: null }
        : {}),
    }));
    if (!selectedAsset) return;
    const objectKeys = new Set<keyof StudioControls>([
      "color", "colorMode", "material", "texture", "textureDataUrl", "textureScale",
      "depth", "bevel", "bevelSmoothing",
      "roughness", "brightness", "posX", "posY", "posZ", "rotX", "rotY", "rotZ", "scale",
    ]);
    if (!objectKeys.has(key)) return;
    setAssets((current) => current.map((asset) =>
      asset.id === selectedAsset.id
        ? { ...asset, objectControls: { ...asset.objectControls, [key]: value } }
        : asset
    ));
  };

  const addCustomLight = () => {
    if (controls.customLights.length >= 3) return;
    updateControl("customLights", [
      ...controls.customLights,
      {
        id: `custom-light-${Date.now()}`,
        color: "#ffffff",
        power: 70,
        azimuth: 45,
        elevation: 35,
        softness: 4,
        enabled: true,
      },
    ]);
  };

  const updateCustomLight = (id: string, patch: Partial<CustomStudioLight>) => {
    const clearFreePosition = "azimuth" in patch || "elevation" in patch;
    updateControl(
      "customLights",
      controls.customLights.map((light) => light.id === id
        ? { ...light, ...patch, ...(clearFreePosition ? { position: null } : {}) }
        : light)
    );
  };

  const updateColor = (color: string) => {
    setHexDraft(color);
    setControls((prev) => ({ ...prev, color, colorMode: "custom" }));
    if (selectedAsset) {
      setAssets((current) => current.map((asset) =>
        asset.id === selectedAsset.id
          ? { ...asset, objectControls: { ...asset.objectControls, color, colorMode: "custom" } }
          : asset
      ));
    }
  };

  const updateBgColor = (bgColor: string) => {
    setBgHexDraft(bgColor);
    setControls((prev) => ({ ...prev, bgColor, alpha: false }));
  };

  const handleTextureUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choose a PNG, JPEG, or WebP image texture.");
      return;
    }
    if (file.size > 1024 * 1024) {
      setError("Texture images must be 1 MB or smaller.");
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => setError(`Unable to read ${file.name}.`);
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setError(`Unable to read ${file.name} as an image texture.`);
        return;
      }
      updateControl("textureDataUrl", reader.result);
      updateControl("texture", "image");
      setError("");
    };
    reader.readAsDataURL(file);
  };

  // Undo / redo over control changes (debounced so a slider drag is one step)
  const historyRef = useRef<{ stack: StudioControls[]; index: number; skip: boolean }>({ stack: [], index: -1, skip: false });
  const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });
  useEffect(() => {
    if (!controlsHydrated) return;
    const h = historyRef.current;
    if (h.skip) { h.skip = false; return; }
    const timer = window.setTimeout(() => {
      if (h.index >= 0 && JSON.stringify(h.stack[h.index]) === JSON.stringify(controls)) return;
      h.stack = [...h.stack.slice(0, h.index + 1), controls].slice(-50);
      h.index = h.stack.length - 1;
      setHistoryState({ canUndo: h.index > 0, canRedo: false });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [controls, controlsHydrated]);

  const stepHistory = (direction: -1 | 1) => {
    const h = historyRef.current;
    const next = h.index + direction;
    if (next < 0 || next >= h.stack.length) return;
    h.index = next;
    h.skip = true;
    const snapshot = h.stack[next];
    setControls(snapshot);
    setHexDraft(snapshot.color);
    setBgHexDraft(snapshot.bgColor);
    setHistoryState({ canUndo: next > 0, canRedo: next < h.stack.length - 1 });
  };

  const stepHistoryRef = useRef(stepHistory);
  useEffect(() => { stepHistoryRef.current = stepHistory; });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (!event.ctrlKey && !event.metaKey) {
        if (event.key.toLowerCase() === "g") {
          event.preventDefault();
          previewRef.current?.setViewportTool("translate");
          setViewportTool("translate");
          return;
        }
        if (event.key.toLowerCase() === "r") {
          event.preventDefault();
          previewRef.current?.setViewportTool("rotate");
          setViewportTool("rotate");
          return;
        }
        if (event.key.toLowerCase() === "s") {
          event.preventDefault();
          previewRef.current?.setViewportTool("scale");
          setViewportTool("scale");
          return;
        }
        if (event.key.toLowerCase() === "f") {
          event.preventDefault();
          previewRef.current?.frameObject();
          return;
        }
        if (event.key === "Escape") {
          previewRef.current?.setViewportTool("select");
          setViewportTool("select");
          setActiveCustomLightId(null);
          return;
        }
      }
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return;
      event.preventDefault();
      stepHistoryRef.current(event.shiftKey ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const setViewPreset = (view: CameraView) => {
    previewRef.current?.setCameraView(view);
  };

  const setActiveViewportTool = (tool: ViewportTool, customLightId?: string) => {
    if (tool === "light" && !controls.lightingEnabled) return;
    if (tool !== "select" && selectedAsset && !activeSceneAssets.some((asset) => asset.id === selectedAsset.id)) {
      setPreviewIds((current) => current.includes(selectedAsset.id) ? current : [...current, selectedAsset.id]);
    }
    setViewportTool(tool);
    setActiveCustomLightId(tool === "light" ? customLightId ?? null : null);
    previewRef.current?.setViewportTool(tool, customLightId);
  };

  const setViewportGuides = (visible: boolean) => {
    setGuidesVisible(visible);
    previewRef.current?.setGuidesVisible(visible);
  };

  const resetView = () => {
    const resetTransform = {
      rotX: defaultControls.rotX,
      rotY: defaultControls.rotY,
      rotZ: defaultControls.rotZ,
      posX: 0,
      posY: 0,
      posZ: 0,
      scale: defaultControls.scale,
    };
    setControls((current) => ({ ...current, ...resetTransform }));
    if (selectedAsset) {
      setAssets((current) => current.map((asset) =>
        asset.id === selectedAsset.id
          ? { ...asset, objectControls: { ...asset.objectControls, ...resetTransform } }
          : asset
      ));
    }
    previewRef.current?.resetView();
    previewRef.current?.centerObject();
  };

  const centerAndAlignObject = () => {
    const centeredPosition = {
      posX: 0,
      posY: 0,
      posZ: 0,
    };
    setControls((current) => ({ ...current, ...centeredPosition }));
    if (selectedAsset) {
      setAssets((current) => current.map((asset) =>
        asset.id === selectedAsset.id
          ? { ...asset, objectControls: { ...asset.objectControls, ...centeredPosition } }
          : asset
      ));
    }
    previewRef.current?.centerObject();
  };

  const alignSelectedAssets = async (alignment: LayerAlignment) => {
    const targets = assets.filter((asset) => selectedIds.includes(asset.id));
    if (targets.length < 2) return;
    let group: THREE.Group | null = null;
    try {
      group = await createSceneGroup(targets, controls, false);
      group.updateMatrixWorld(true);
      const bounds = group.children.map((object) => ({
        id: object.userData.assetId as string,
        box: new THREE.Box3().setFromObject(object),
      }));
      const horizontal = alignment.endsWith("X");
      const axis = horizontal ? "x" : "y";
      const minOf = (box: THREE.Box3) => axis === "x" ? box.min.x : box.min.y;
      const maxOf = (box: THREE.Box3) => axis === "x" ? box.max.x : box.max.y;
      const centerOf = (box: THREE.Box3) => (minOf(box) + maxOf(box)) / 2;
      const adjustments = new Map<string, number>();

      if (alignment === "distributeX" || alignment === "distributeY") {
        if (bounds.length < 3) return;
        const sorted = [...bounds].sort((a, b) => centerOf(a.box) - centerOf(b.box));
        const totalSize = sorted.reduce((sum, item) => sum + maxOf(item.box) - minOf(item.box), 0);
        const gap = (maxOf(sorted[sorted.length - 1].box) - minOf(sorted[0].box) - totalSize) / (sorted.length - 1);
        let nextStart = minOf(sorted[0].box);
        sorted.forEach((item, index) => {
          if (index > 0) {
            adjustments.set(item.id, nextStart - minOf(item.box));
          }
          nextStart += maxOf(item.box) - minOf(item.box) + gap;
        });
      } else {
        const overallMin = Math.min(...bounds.map((item) => minOf(item.box)));
        const overallMax = Math.max(...bounds.map((item) => maxOf(item.box)));
        const overallCenter = (overallMin + overallMax) / 2;
        for (const item of bounds) {
          const target = alignment === "left" || alignment === "bottom"
            ? overallMin
            : alignment === "right" || alignment === "top"
              ? overallMax
              : overallCenter;
          const current = alignment === "left" || alignment === "bottom"
            ? minOf(item.box)
            : alignment === "right" || alignment === "top"
              ? maxOf(item.box)
              : centerOf(item.box);
          adjustments.set(item.id, target - current);
        }
      }

      const positions = new Map<string, { posX: number; posY: number }>();
      const alignedAssets = assets.map((asset) => {
        const delta = adjustments.get(asset.id);
        if (delta === undefined) return asset;
        const posX = (asset.objectControls?.posX ?? 0) + (axis === "x" ? delta * 30 : 0);
        const posY = (asset.objectControls?.posY ?? 0) - (axis === "y" ? delta * 30 : 0);
        positions.set(asset.id, { posX, posY });
        return { ...asset, objectControls: { ...asset.objectControls, posX, posY } };
      });
      setAssets(alignedAssets);
      const activePosition = positions.get(selectedId);
      if (activePosition) setControls((current) => ({ ...current, ...activePosition }));
    } catch (alignmentError) {
      setError(alignmentError instanceof Error ? alignmentError.message : "Unable to align selected layers.");
    } finally {
      if (group) disposeObject(group);
    }
  };

  /** A 3D design is its artwork plus look; resolution and file format do not make it a new one. */
  const iconItem = (kind: "image" | "video", asset: (typeof assets)[number], scene: typeof assets) =>
    itemId(kind, asset.text, scene.filter((item) => item.id !== asset.id).map((item) => item.text), { ...controls, resolution: null, videoResolution: null });

  const exportCurrent = async (format: ExportFormat) => {
    if (!selectedAsset || !previewRef.current) return;
    if (format !== "svg" && activeSceneAssets.length === 0) {
      setError("Tick at least one asset in the list to export the preview scene.");
      return;
    }
    if (format === "mp4" && document.visibilityState !== "visible") {
      setError(VIDEO_EXPORT_VISIBILITY_ERROR);
      return;
    }
    try {
      if (!(await payForDownload("three_d_generation", [iconItem(format === "mp4" ? "video" : "image", selectedAsset, activeSceneAssets)]))) return;
      const baseName = selectedAsset.name.replace(/\.svg$/i, "");
      if (format === "png" || format === "webp") {
        const blob = await previewRef.current.exportBlob(selectedAsset, format, controls.resolution, activeSceneAssets);
        downloadBlob(blob, `${baseName}-3d-${controls.resolution}-${controls.frameRatio.replace(":", "x")}.${format}`);
      } else if (format === "svg") {
        downloadText(selectedAsset.text, `${baseName}.svg`, "image/svg+xml;charset=utf-8");
      } else if (format === "obj") {
        const objData = await previewRef.current.export3DModel(selectedAsset, "obj", activeSceneAssets);
        downloadText(typeof objData === "string" ? objData : "", `${baseName}-3d.obj`);
      } else if (format === "gltf") {
        const gltfData = await previewRef.current.export3DModel(selectedAsset, "gltf", activeSceneAssets);
        if (gltfData instanceof Blob) {
          downloadBlob(gltfData, `${baseName}-3d.glb`);
        } else {
          downloadText(gltfData, `${baseName}-3d.gltf`, "application/json");
        }
      } else if (format === "mp4") {
        setVideoRecording(true);
        setVideoProgress(0);
        const vidResult = await previewRef.current.record360Video(
          selectedAsset,
          controls.videoDuration,
          setVideoProgress,
          activeSceneAssets
        );
        let videoOutput = { blob: vidResult.blob, format: vidResult.format };
        if (vidResult.format !== "mp4") {
          try {
            videoOutput = await convertVideoToMp4(vidResult.blob, vidResult.format, vidResult.fps);
          } catch (conversionError) {
            console.warn("FFmpeg conversion fallback to WebM:", conversionError);
            videoOutput = { blob: vidResult.blob, format: vidResult.format };
          }
        }
        downloadBlob(videoOutput.blob, `${baseName}-3d-${vidResult.width}x${vidResult.height}-${controls.videoDuration}s-${vidResult.fps}fps.${videoOutput.format}`);
        setVideoRecording(false);
      }
    } catch (exportError) {
      setVideoRecording(false);
      setError(exportError instanceof Error ? exportError.message : "Export failed.");
    }
  };

  const getBatchTargets = (mode: "preview" | "selected" | "all") => {
    const foregroundAssets = assets.filter((asset) => asset.role !== "template");
    if (mode === "all") return foregroundAssets;
    const ids = mode === "selected" ? selectedIds : previewIds;
    return foregroundAssets.filter((asset) => ids.includes(asset.id));
  };

  const exportSelectedVideos = async (mode: "preview" | "selected" | "all" = "preview") => {
    if (!previewRef.current || videoRecording || batch.running) return;
    const templateAssets = assets.filter((asset) => asset.role === "template");
    const targets = getBatchTargets(mode);
    if (!targets.length) {
      setError(mode === "selected" ? "Select at least one layer first." : mode === "preview" ? "Tick at least one layer for preview." : "No Template layers are available to export.");
      return;
    }

    cancelBatch.current = false;
    setBatch({ running: true, current: `Starting video export (0/${targets.length})...`, completed: 0, failed: 0, total: targets.length });
    setVideoRecording(true);
    setVideoProgress(0);

    try {
      await chargeDownload("three_d_generation", targets.map((asset) => iconItem("video", asset, [...templateAssets, asset])));
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();
      let completed = 0;
      let failed = 0;

      for (let idx = 0; idx < targets.length; idx++) {
        if (cancelBatch.current) break;
        const asset = targets[idx];
        const statusLabel = `(${idx + 1}/${targets.length}) ${asset.name}`;
        setBatch({ running: true, current: statusLabel, completed, failed, total: targets.length });
        setVideoProgress(0);

        try {
          // Render this icon's 360 video
          const vidResult = await previewRef.current.record360Video(
            asset,
            controls.videoDuration,
            (progress) => setVideoProgress(progress),
            [...templateAssets, asset]
          );

          let videoOutput = { blob: vidResult.blob, format: vidResult.format };
          if (vidResult.format !== "mp4") {
            try {
              videoOutput = await convertVideoToMp4(vidResult.blob, vidResult.format, vidResult.fps);
            } catch (conversionError) {
              console.warn("FFmpeg conversion fallback to WebM:", conversionError);
              videoOutput = { blob: vidResult.blob, format: vidResult.format };
            }
          }

          const baseName = asset.name.replace(/\.svg$/i, "");
          const fileName = `${baseName}-3d-${vidResult.width}x${vidResult.height}-${controls.videoDuration}s-${vidResult.fps}fps.${videoOutput.format}`;

          // Add to zip bundle
          zip.file(fileName, videoOutput.blob);

          // Add to persistent completed videos list
          const videoItem = {
            id: `${asset.id}-${Date.now()}`,
            name: asset.name,
            url: URL.createObjectURL(videoOutput.blob),
            blob: videoOutput.blob,
            filename: fileName,
            size: `${(videoOutput.blob.size / (1024 * 1024)).toFixed(1)} MB`,
            res: `${vidResult.width}×${vidResult.height}`,
          };
          setCompletedVideos((prev) => [...prev, videoItem]);

          // Trigger browser download for this individual file
          downloadBlob(videoOutput.blob, fileName);
          completed += 1;
        } catch (videoError) {
          failed += 1;
          console.error("Video export error for:", asset.name, videoError);
        }

        setBatch({ running: true, current: statusLabel, completed, failed, total: targets.length });
        // Give browser download pipeline and GPU thread time to breathe before next icon
        await new Promise((resolve) => window.setTimeout(resolve, 1000));
      }

      // If 2 or more videos were exported, provide a unified ZIP bundle
      // This guarantees the user gets ALL videos in one package even if browser blocks multiple automatic downloads!
      if (!cancelBatch.current && targets.length > 1 && completed > 0) {
        setBatch({ running: true, current: "Packaging all videos into ZIP bundle...", completed, failed, total: targets.length });
        const zipBlob = await zip.generateAsync({ type: "blob" });
        downloadBlob(zipBlob, `3d-icons-${controls.videoResolution}-${completed}-videos.zip`);
      }

      if (failed > 0) {
        setError(`${completed} exported successfully, ${failed} failed.`);
      }
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Selected video export failed.");
    } finally {
      setVideoRecording(false);
      setVideoProgress(0);
      setBatch((current) => ({ ...current, running: false, current: "" }));
      cancelBatch.current = false;
    }
  };

  const copyImageToClipboard = async () => {
    if (!selectedAsset || !previewRef.current) return;
    try {
      if (!(await payForDownload("three_d_generation", [iconItem("image", selectedAsset, activeSceneAssets)]))) return;
      const blob = await previewRef.current.exportBlob(selectedAsset, "png", "1K", activeSceneAssets);
      const ok = await copyBlobToClipboard(blob);
      if (ok) {
        setCopySuccess(true);
        setTimeout(() => setCopySuccess(false), 2500);
      } else {
        setError("Clipboard write not permitted by your browser.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Copy failed.");
    }
  };

  const exportBatch = async (mode: "preview" | "selected" | "all" = "preview") => {
    if (!assets.length || !previewRef.current) return;
    const templateAssets = assets.filter((asset) => asset.role === "template");
    const targets = getBatchTargets(mode);
    if (!targets.length) {
      setError(mode === "selected" ? "Select at least one layer first." : mode === "preview" ? "Tick at least one layer for preview." : "No Template layers are available to export.");
      return;
    }

    cancelBatch.current = false;
    setBatch({ running: true, current: `Starting ${controls.resolution} export (0/${targets.length})...`, completed: 0, failed: 0, total: targets.length });
    try {
      await chargeDownload("three_d_generation", targets.map((asset) => iconItem("image", asset, [...templateAssets, asset])));
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();
      let completed = 0;
      let failed = 0;
      for (let idx = 0; idx < targets.length; idx++) {
        if (cancelBatch.current) break;
        const asset = targets[idx];
        const statusLabel = `(${idx + 1}/${targets.length}) ${asset.name}`;
        setBatch({ running: true, current: statusLabel, completed, failed, total: targets.length });
        await yieldToBrowser();
        try {
          const blob = await previewRef.current.exportBlob(
            asset,
            "png",
            controls.resolution,
            [...templateAssets, asset]
          );
          zip.file(`${asset.name.replace(/\.svg$/i, "")}-3d-${controls.resolution}-${controls.frameRatio.replace(":", "x")}.png`, blob);
          completed += 1;
        } catch (itemErr) {
          console.error(`Export failed for ${asset.name}:`, itemErr);
          failed += 1;
        }
        setBatch({ running: true, current: statusLabel, completed, failed, total: targets.length });
        // Let React paint progress and allow memory/GPU buffer cleanup between 4K renders
        await new Promise((r) => setTimeout(r, 40));
      }
      if (!cancelBatch.current && completed > 0) {
        setBatch((cur) => ({ ...cur, current: "Building ZIP archive..." }));
        await yieldToBrowser();
        const zipBlob = await zip.generateAsync({ type: "blob" }, (metadata) => {
          setBatch((cur) => ({ ...cur, current: `Packaging ZIP (${Math.round(metadata.percent)}%)...` }));
        });
        downloadBlob(zipBlob, `3d-icons-${controls.resolution}-${controls.frameRatio.replace(":", "x")}-${completed}-items.zip`);
      }
      if (failed > 0) {
        setError(`${completed} exported successfully, ${failed} failed.`);
      }
    } catch (zipError) {
      setError(zipError instanceof Error ? zipError.message : "Batch export failed.");
    } finally {
      setBatch((current) => ({ ...current, running: false, current: "" }));
      cancelBatch.current = false;
    }
  };

  const onDrop = (event: DragEvent<HTMLLabelElement | HTMLDivElement>) => {
    event.preventDefault();
    void addAssets(event.dataTransfer.files);
  };

  return (
    <StudioWorkspace
      canvasClassName={!selectedAsset ? "studio-empty-canvas" : ""}
      canvasFlush
      badge={<span className="studio-chip">{selectedAsset?.name || "No SVG"}</span>}
      centerActions={
        null
      }
      exportOptions={[
        { group: "Image · current preview", label: "PNG", hint: `${controls.resolution} · ${controls.frameRatio}`, onClick: () => exportCurrent("png") },
        { group: "Image · current preview", label: "WebP", hint: `${controls.resolution} · ${controls.frameRatio}`, onClick: () => exportCurrent("webp") },
        { group: "3D model · current preview", label: "GLB", hint: "With colors and materials", onClick: () => exportCurrent("gltf") },
        { group: "3D model · current preview", label: "OBJ", hint: "Shape only, no colors", onClick: () => exportCurrent("obj") },
        { group: "Video · current preview", label: "Video (MP4)", hint: `${controls.videoDuration}s · ${controls.videoResolution}`, onClick: () => exportCurrent("mp4") },
        { group: "Separate files · ZIP", label: "Layers as PNG", hint: `${getBatchTargets("preview").length} ticked`, disabled: getBatchTargets("preview").length === 0, onClick: () => exportBatch("preview") },
        { group: "Separate files · ZIP", label: "Selected as PNG", hint: `${getBatchTargets("selected").length} selected`, disabled: getBatchTargets("selected").length === 0, onClick: () => exportBatch("selected") },
        { group: "Separate files · ZIP", label: "All layers as PNG", hint: `${getBatchTargets("all").length} layers`, disabled: getBatchTargets("all").length === 0, onClick: () => exportBatch("all") },
        { group: "Separate files · ZIP", label: "Layers as videos", hint: `${getBatchTargets("preview").length} ticked`, disabled: getBatchTargets("preview").length === 0, onClick: () => exportSelectedVideos("preview") },
      ]}
      exportDisabled={!selectedAsset || videoRecording || batch.running}
      hudLeft={
        <>
          <span className="text-[12px] font-semibold text-[var(--s-on-surface-variant)]">Viewport</span>
          <span className="studio-chip studio-mono">{controls.resolution}</span>
          <span className="studio-mono text-[12px] text-[var(--primary)]">{controls.fastPreview ? "WebGL · Fast" : "WebGL · HQ"}</span>
          {selectedAsset ? (
            <span className="studio-mono hidden text-[11px] text-[var(--s-on-surface-variant)] xl:inline">
              Camera X {cameraState.position[0].toFixed(1)} / Y {cameraState.position[1].toFixed(1)} / Z {cameraState.position[2].toFixed(1)}
              <span className="mx-1 text-[var(--s-outline)]">|</span>
              FOV {cameraState.fov.toFixed(0)}° / Zoom {Math.round(cameraState.zoom * 100)}%
            </span>
          ) : null}
        </>
      }
      hudRight={
        batch.running ? (
          <button type="button" className="studio-hbtn" onClick={() => { cancelBatch.current = true; }}>
            Cancel Batch
          </button>
        ) : null
      }
      inspectorChip="3D Mesh"
      inspector={
        <div className="studio-legacy">

          {/* VIEWPORT & SCENE CONTROLS */}
          <section className="studio-viewport-section space-y-3 rounded-[20px] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-foreground">Viewport & Scene</h2>
              <span className="text-[10px] font-bold text-primary">{activeSceneAssets.length} in scene</span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              <button type="button" onClick={() => stepHistory(-1)} disabled={!historyState.canUndo} className="rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] px-1 py-2 text-[10px] font-bold text-[var(--text-secondary)] hover:text-foreground disabled:opacity-40">Undo</button>
              <button type="button" onClick={() => stepHistory(1)} disabled={!historyState.canRedo} className="rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] px-1 py-2 text-[10px] font-bold text-[var(--text-secondary)] hover:text-foreground disabled:opacity-40">Redo</button>
              <button type="button" onClick={() => previewRef.current?.frameObject()} disabled={!selectedAsset} className="rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] px-1 py-2 text-[10px] font-bold text-[var(--text-secondary)] hover:text-foreground disabled:opacity-40">Frame</button>
              <button type="button" onClick={centerAndAlignObject} disabled={!selectedAsset} className="rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] px-1 py-2 text-[10px] font-bold text-[var(--text-secondary)] hover:text-foreground disabled:opacity-40">Center</button>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                Align selected layers
              </span>
              <div className="grid grid-cols-3 gap-1">
                {([
                  ["left", "Align left", AlignHorizontalJustifyStart],
                  ["centerX", "Align center horizontally", AlignHorizontalJustifyCenter],
                  ["right", "Align right", AlignHorizontalJustifyEnd],
                  ["top", "Align top", AlignVerticalJustifyStart],
                  ["centerY", "Align center vertically", AlignVerticalJustifyCenter],
                  ["bottom", "Align bottom", AlignVerticalJustifyEnd],
                  ["distributeX", "Distribute horizontally", AlignHorizontalDistributeCenter],
                  ["distributeY", "Distribute vertically", AlignVerticalDistributeCenter],
                ] as [LayerAlignment, string, IconGlyph][]).map(([alignment, label, AlignmentIcon]) => (
                  <button
                    key={alignment}
                    type="button"
                    onClick={() => void alignSelectedAssets(alignment)}
                    disabled={selectedIds.length < (alignment.startsWith("distribute") ? 3 : 2)}
                    className="flex h-9 items-center justify-center rounded-md border border-[var(--card-border)] bg-[var(--input-bg)] text-[var(--text-secondary)] hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
                    title={label}
                    aria-label={label}
                  >
                    <AlignmentIcon size={16} />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-secondary)]">Viewport Tool</span>
              <div className="grid grid-cols-5 gap-1.5">
                {([
                  ["select", "Select", MousePointer2],
                  ["translate", "Move", Move],
                  ["rotate", "Rotate", RotateCw],
                  ["scale", "Scale", Scaling],
                  ["light", "Light", Sun],
                ] as [ViewportTool, string, IconGlyph][]).map(([tool, label, ToolIcon]) => (
                  <button
                    key={tool}
                    type="button"
                    data-active={viewportTool === tool}
                    onClick={() => setActiveViewportTool(tool)}
                    disabled={!selectedAsset || (tool === "light" && !controls.lightingEnabled)}
                    className="studio-hbtn flex h-9 w-full items-center justify-center px-1"
                    title={tool === "light"
                      ? activeCustomLightId
                        ? "Use the X, Y, or Z handle to move the selected light"
                        : "Drag the key light around the object"
                      : label}
                    aria-label={label}
                  >
                    <ToolIcon size={16} />
                  </button>
                ))}
              </div>
              {viewportTool === "light" ? (
                <p className="mt-1.5 text-[10px] text-[var(--text-secondary)]">
                  {activeCustomLightId
                    ? "Drag an X, Y, or Z axis to position the selected light."
                    : "Drag the amber handle to move the key light."}
                </p>
              ) : null}
            </div>

            <div>
              <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-secondary)]">Camera View</span>
              <div className="grid grid-cols-4 gap-1.5">
                {([
                  ["iso", "Iso"],
                  ["front", "Front"],
                  ["top", "Top"],
                  ["side", "Side"],
                ] as const).map(([view, label]) => (
                  <button
                    key={view}
                    type="button"
                    data-active={cameraState.view === view}
                    onClick={() => setViewPreset(view)}
                    disabled={!selectedAsset}
                    className="rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] px-1 py-2 text-[10px] font-bold text-[var(--text-secondary)] hover:text-foreground disabled:opacity-40"
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <label className="flex items-center justify-between gap-2 rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] px-2 py-1.5 text-[10px] font-bold text-[var(--text-secondary)]">
                  Frame ratio
                  <select
                    value={controls.frameRatio}
                    onChange={(event) => updateControl("frameRatio", event.target.value as CameraFrameRatio)}
                    className="min-w-0 bg-transparent text-foreground outline-none"
                    aria-label="Export frame ratio"
                  >
                    {(["1:1", "4:3", "16:9", "9:16"] as CameraFrameRatio[]).map((ratio) => (
                      <option key={ratio} value={ratio}>{ratio}</option>
                    ))}
                  </select>
                </label>
                <span className="self-center text-[9px] text-[var(--text-muted)]">PNG / WebP export</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-active={guidesVisible}
                onClick={() => setViewportGuides(!guidesVisible)}
                disabled={!selectedAsset}
                className="studio-hbtn justify-center text-[10px]"
              >
                Grid & Axes
              </button>
              <button
                type="button"
                data-active={anchorsVisible}
                onClick={() => setAnchorsVisible((visible) => !visible)}
                disabled={!selectedAsset}
                className="studio-hbtn justify-center text-[10px]"
                aria-pressed={anchorsVisible}
              >
                Anchor Pivots
              </button>
              <button
                type="button"
                data-active={cameraFrameVisible}
                onClick={() => setCameraFrameVisible((visible) => !visible)}
                disabled={!selectedAsset}
                aria-pressed={cameraFrameVisible}
                className="studio-hbtn justify-center text-[10px]"
              >
                Camera
              </button>
              <button
                type="button"
                data-active={controls.fastPreview}
                onClick={() => updateControl("fastPreview", !controls.fastPreview)}
                className="studio-hbtn justify-center text-[10px]"
              >
                Fast Preview
              </button>
              <button
                type="button"
                onClick={() => void copyImageToClipboard()}
                disabled={!selectedAsset}
                className="studio-hbtn justify-center text-[10px]"
              >
                {copySuccess ? "Copied!" : "Copy PNG"}
              </button>
            </div>
          </section>

          {/* SHAPE LIBRARY */}
          <section className="space-y-3 rounded-[20px] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-lg">
            <h2 className="text-sm font-extrabold text-foreground">Add 3D Shape</h2>
            <div className="grid grid-cols-4 gap-1.5">
              {([
                ["square", "Square"],
                ["circle", "Circle"],
                ["rounded-square", "Round"],
                ["ring", "Ring"],
              ] as const).map(([shape, label]) => (
                <button
                  key={shape}
                  type="button"
                  onClick={() => addShape(shape)}
                  className="rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] px-1 py-2 text-[10px] font-bold text-[var(--text-secondary)] hover:border-primary/50 hover:text-primary"
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          {/* LOADED ASSETS */}
          <section className="studio-loaded-assets-section rounded-[20px] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 space-y-2.5 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="whitespace-nowrap text-sm font-extrabold text-foreground">Loaded Assets</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {assets.length}/{MAX_FILES} loaded · {selectedIds.length} selected · {previewIds.length} in preview
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <input
                  ref={viewportFileInputRef}
                  type="file"
                  accept=".svg,image/svg+xml"
                  multiple
                  className="sr-only"
                  onChange={(event) => {
                    const files = event.target.files ? Array.from(event.target.files) : [];
                    event.target.value = "";
                    if (files.length) void addAssets(files);
                  }}
                  aria-label="Add SVG assets"
                />
                <button
                  type="button"
                  onClick={() => viewportFileInputRef.current?.click()}
                  disabled={assets.length >= MAX_FILES || batch.running}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-primary/30 bg-primary/10 px-2.5 py-1.5 text-[11px] font-bold text-primary hover:bg-primary/20 transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-40"
                  title="Add SVGs to the asset list"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Add SVGs
                </button>
                {assets.length > 0 && (
                <button
                  type="button"
                  onClick={clearAssets}
                  disabled={batch.running}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-bold text-red-600 hover:bg-red-500/20 hover:border-red-500/40 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25 transition-all duration-150 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                  title="Remove all loaded SVGs"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear All
                </button>
                )}
              </div>
            </div>

            {assets.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1 text-xs">
                  <span className="min-w-0 truncate text-[11px] font-bold text-[var(--text-secondary)]" title={selectedAsset?.name}>
                    Editing: {selectedAsset?.name || "none"}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedIds.length === assets.length) {
                          setSelectedIds([]);
                        } else {
                          setSelectedIds(assets.map((a) => a.id));
                        }
                      }}
                      className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
                    >
                      {selectedIds.length === assets.length ? "Deselect all" : "Select all"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewIds(
                        previewIds.length === assets.length ? [] : assets.map((asset) => asset.id)
                      )}
                      className="text-[11px] font-bold text-[var(--text-secondary)] hover:text-primary cursor-pointer"
                    >
                      {previewIds.length === assets.length ? "Clear preview" : "Preview all"}
                    </button>
                  </div>
                </div>

                <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1 custom-scrollbar">
                  {assets.map((asset) => {
                    const isSelected = selectedIds.includes(asset.id);
                    const isInPreview = previewIds.includes(asset.id);
                    const isActive = selectedId === asset.id;

                    return (
                      <div
                        key={asset.id}
                        onClick={(event) => handleAssetSelect(asset.id, event)}
                        onContextMenu={(event) => openAssetContextMenu(asset.id, event)}
                        className={`flex w-full items-center gap-2.5 rounded-xl border p-2 text-left transition-all duration-150 cursor-pointer select-none ${
                          isActive
                            ? "border-amber-400 bg-amber-400/10 ring-1 ring-amber-400/40 shadow-sm"
                            : isSelected
                            ? "border-primary bg-primary/15 shadow-sm"
                            : "border-[var(--card-border)] bg-[var(--input-bg)] hover:border-primary/30"
                        }`}
                      >
                        {/* Preview membership is separate from row selection. */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            togglePreviewAsset(asset.id);
                          }}
                          className={`h-4 w-4 rounded border flex items-center justify-center transition-colors shrink-0 ${
                            isInPreview
                              ? "bg-primary border-primary text-black"
                              : "border-[var(--card-border)] bg-[var(--input-bg)] hover:border-primary"
                          }`}
                          aria-label={`Toggle ${asset.name} in preview`}
                          aria-pressed={isInPreview}
                        >
                          {isInPreview && <Check className="h-3 w-3 stroke-[3]" />}
                        </button>

                        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/90 p-1 shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={asset.preview} alt="" className="max-h-full max-w-full object-contain" />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-xs font-bold text-foreground">{asset.name}</span>
                        {isActive && (
                          <span className="shrink-0 rounded-md bg-amber-400/15 px-1.5 py-1 text-[9px] font-bold text-amber-700 dark:text-amber-300">
                            Editing
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setAssets((current) => current.map((item) =>
                              item.id === asset.id
                                ? { ...item, role: item.role === "template" ? "foreground" : "template" }
                                : item
                            ));
                          }}
                          className={`shrink-0 rounded-md border px-1.5 py-1 text-[9px] font-bold ${
                            asset.role === "template"
                              ? "border-primary bg-primary/15 text-primary"
                              : "border-[var(--card-border)] text-[var(--text-secondary)]"
                          }`}
                          title={asset.role === "template"
                            ? "Use as a fixed Base in every separate batch export"
                            : "Export this Template as an individual batch target"}
                        >
                          {asset.role === "template" ? "Base" : "Template"}
                        </button>
                        <button
                          type="button"
                          onClick={(event) => removeAsset(asset.id, event)}
                          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-red-500/20 hover:text-red-400 transition-colors shrink-0"
                          aria-label={`Remove ${asset.name}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {assetContextMenu ? (
              <>
                <button
                  type="button"
                  className="fixed inset-0 z-40 cursor-default"
                  aria-label="Close layer actions"
                  onClick={() => setAssetContextMenu(null)}
                />
                <div
                  role="menu"
                  className="fixed z-50 min-w-48 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] p-1.5 shadow-xl"
                  style={{ left: assetContextMenu.x, top: assetContextMenu.y }}
                  onClick={(event) => event.stopPropagation()}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => copyLayerStyle(assetContextMenu.assetId)}
                    className="block w-full rounded-md px-2.5 py-2 text-left text-xs font-semibold text-foreground hover:bg-primary/10"
                  >
                    Copy Layer Style
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!copiedLayerStyle}
                    onClick={pasteLayerStyle}
                    className="block w-full rounded-md px-2.5 py-2 text-left text-xs font-semibold text-foreground hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Paste Style to Selected
                  </button>
                </div>
              </>
            ) : null}
          </section>

          {/* 3D KINETIC ANIMATIONS & VIDEO DURATION */}
          <section className="rounded-[20px] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 space-y-2.5 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold flex items-center gap-2 text-foreground">
                <Play className="h-4 w-4 text-primary" /> 3D Kinetic Animations
              </h2>
              <span className="text-[10px] font-bold text-primary uppercase">{controls.animation}</span>
            </div>

            {/* Animation Kind Buttons */}
            <SegmentedToggle<AnimationKind>
              options={(
                [
                  ["none", "Static Pose"],
                  ["turntable", "360° Turntable"],
                  ["floating", "Floating Hover"],
                  ["wobble", "3D Wobble"],
                  ["pulse", "Heartbeat Pulse"],
                  ["swing", "45° Swing"],
                  ["orbit", "Orbit Drift"],
                  ["tilt", "Tilt Reveal"],
                  ["bob", "Soft Bob"],
                ] as [AnimationKind, string][]
              ).map(([id, label]) => ({ id, label }))}
              value={controls.animation}
              onChange={(val) => updateControl("animation", val)}
              columns={3}
              size="sm"
              className="w-full"
              ariaLabel="Kinetic animation"
            />

            {/* Stock video duration & Microstock specifications */}
            <div className="pt-3 border-t border-[var(--card-border)] space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-secondary)]">Video Resolution</span>
                </div>
                <SegmentedToggle<VideoResolution>
                  options={[
                    { id: "1080p", label: "1080p FHD" },
                    { id: "4K", label: "4K UHD" },
                    { id: "1:1", label: "1:1 Square" },
                    { id: "9:16", label: "9:16 Reel" },
                    { id: "720p", label: "720p Draft" },
                  ]}
                  value={controls.videoResolution}
                  onChange={(val) => updateControl("videoResolution", val)}
                  size="sm"
                  className="w-full"
                  ariaLabel="Video resolution"
                />
              </div>

              <div>
                <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-secondary)]">Frame Rate (FPS)</span>
                <SegmentedToggle<VideoFPS>
                  options={[
                    { id: 24, label: "24 FPS (Cinema)" },
                    { id: 30, label: "30 FPS (Standard)" },
                    { id: 60, label: "60 FPS (Ultra)" },
                  ]}
                  value={controls.videoFps}
                  onChange={(val) => updateControl("videoFps", val)}
                  size="sm"
                  className="w-full"
                  ariaLabel="Video frame rate"
                />
              </div>

              <Slider
                label="Video Duration (5–60s)"
                min={5}
                max={60}
                step={1}
                suffix="s"
                value={controls.videoDuration}
                onChange={(v) => updateControl("videoDuration", v)}
              />

            </div>

            {/* Speed Multiplier */}
            {controls.animation !== "none" && (
              <div className="flex items-center justify-between pt-1 border-t border-[var(--card-border)]">
                <span className="text-xs font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
                  <Gauge className="h-3.5 w-3.5 text-primary" /> Speed:
                </span>
                <SegmentedToggle<number>
                  options={[0.5, 1, 1.5, 2].map((spd) => ({ id: spd, label: `${spd}x` }))}
                  value={controls.animSpeed}
                  onChange={(val) => updateControl("animSpeed", val)}
                  size="sm"
                  className="w-[210px]"
                  ariaLabel="Animation speed"
                />
              </div>
            )}

            {controls.animation !== "none" && activeSceneAssets.some((asset) => asset.role === "template") ? (
              <div className="space-y-1 pt-1 border-t border-[var(--card-border)]">
                <label className="flex items-center gap-2 text-xs font-bold text-[var(--text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={controls.moveBase}
                    onChange={(event) => updateControl("moveBase", event.target.checked)}
                    className="accent-primary cursor-pointer h-3.5 w-3.5 rounded"
                  />
                  <span>Move Base with the icon</span>
                </label>
                {!controls.moveBase ? (
                  <p className="text-[10px] leading-snug text-[var(--text-secondary)]">
                    The Base stays still while the other layers animate. Turn this on to move them together.
                  </p>
                ) : null}
              </div>
            ) : null}
          </section>

          {/* BACKGROUND COLOR & ALPHA */}
          <section className="rounded-[20px] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 space-y-2.5 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold flex items-center gap-2 text-foreground">
                <Palette className="h-4 w-4 text-primary" /> Background Color
              </h2>
              <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={controls.alpha}
                  onChange={(e) => updateControl("alpha", e.target.checked)}
                  className="accent-primary cursor-pointer h-3.5 w-3.5 rounded"
                />
                <span>Transparent</span>
              </label>
            </div>

            {/* Background Color Presets */}
            <div className="grid grid-cols-4 gap-1.5">
              {presetBgColors.map(([label, color]) => (
                <button
                  key={color}
                  onClick={() => updateBgColor(color)}
                  className={`flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] font-bold transition-all border ${
                    !controls.alpha && controls.bgColor.toLowerCase() === color.toLowerCase()
                      ? "border-primary bg-primary/20 text-primary shadow-sm"
                      : "border-[var(--card-border)] bg-[var(--input-bg)] text-[var(--text-secondary)] hover:text-foreground"
                  }`}
                >
                  <span className="h-3 w-3 rounded-full border border-white/20 shrink-0" style={{ backgroundColor: color }} />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>

            {/* Custom Hex Picker */}
            <div className="flex gap-2">
              <input
                type="color"
                value={controls.bgColor}
                onChange={(e) => updateBgColor(e.target.value)}
                className="h-10 w-12 rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] p-1 cursor-pointer"
                aria-label="Custom background color"
              />
              <input
                value={bgHexDraft}
                onChange={(e) => {
                  const next = e.target.value;
                  setBgHexDraft(next);
                  const hex = sanitizeHex(next);
                  if (hex) updateBgColor(hex);
                }}
                onBlur={() => setBgHexDraft(sanitizeHex(bgHexDraft) || controls.bgColor)}
                placeholder="Hex #101116"
                className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] px-3 text-xs font-mono font-bold uppercase outline-none focus:border-primary"
              />
            </div>
          </section>

          {/* 3D POSITION, ROTATION & SCALE */}
          <section className="space-y-3 rounded-[20px] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold flex items-center gap-2 text-foreground">
                <Move className="h-4 w-4 text-primary" /> Position & Transform
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAdvancedTransform((value) => !value)}
                  className="text-[11px] font-bold text-[var(--text-secondary)] hover:text-primary"
                >
                  {advancedTransform ? "Basic" : "Advanced"}
                </button>
                <button
                  onClick={centerAndAlignObject}
                  className="flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
                  title="Reset X, Y, Z to center"
                >
                  <Crosshair className="h-3.5 w-3.5" /> Center
                </button>
              </div>
            </div>

            {!advancedTransform ? (
              <div className="space-y-3">
                <div className="grid grid-cols-5 gap-1.5">
                  {[50, 75, 100, 150, 200].map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => updateControl("scale", size)}
                      className={`rounded-xl border py-1.5 text-[11px] font-bold transition-colors ${
                        controls.scale === size
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-[var(--card-border)] bg-[var(--input-bg)] text-[var(--text-secondary)] hover:text-foreground"
                      }`}
                    >
                      {size}%
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    ["X", "posX", -150, 150],
                    ["Y", "posY", -150, 150],
                    ["Z", "posZ", -150, 150],
                  ] as const).map(([axis, key, min, max]) => (
                    <label key={axis} className="rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] px-2 py-1.5">
                      <span className="block text-[9px] font-bold text-[var(--text-secondary)]">{axis}</span>
                      <input
                        type="number"
                        min={min}
                        max={max}
                        value={controls[key]}
                        onChange={(event) => updateControl(key, THREE.MathUtils.clamp(Number(event.target.value) || 0, min, max))}
                        className="mt-0.5 w-full bg-transparent text-xs font-bold text-foreground outline-none"
                      />
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            {advancedTransform ? (
            <>
            {/* Quick Pose Presets */}
            <div className="grid grid-cols-4 gap-1.5">
              <button
                onClick={() => setControls((c) => ({ ...c, rotX: 0, rotY: 0, rotZ: 0 }))}
                className="rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-foreground"
              >
                Front
              </button>
              <button
                onClick={() => setControls((c) => ({ ...c, rotX: -22, rotY: 34, rotZ: 0 }))}
                className="rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-foreground"
              >
                Hero
              </button>
              <button
                onClick={() => setControls((c) => ({ ...c, rotX: -36, rotY: 48, rotZ: 0 }))}
                className="rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-foreground"
              >
                Isometric
              </button>
              <button
                onClick={() => setControls((c) => ({ ...c, rotX: -28, rotY: -52, rotZ: 0 }))}
                className="rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-foreground"
              >
                Iso Side
              </button>
              <button
                onClick={() => setControls((c) => ({ ...c, rotX: -88, rotY: 0, rotZ: 0 }))}
                className="rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-foreground"
              >
                Top
              </button>
              <button
                onClick={() => setControls((c) => ({ ...c, rotX: 0, rotY: 90, rotZ: 0 }))}
                className="rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-foreground"
              >
                Side
              </button>
              <button
                onClick={() => setControls((c) => ({ ...c, rotX: 26, rotY: 56, rotZ: 0 }))}
                className="rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-foreground"
              >
                Low
              </button>
              <button
                onClick={() => setControls((c) => ({ ...c, rotX: -14, rotY: -150, rotZ: 0 }))}
                className="rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-foreground"
              >
                Back
              </button>
            </div>

            <Slider label="Position X (Horizontal)" min={-150} max={150} value={controls.posX} onChange={(v) => updateControl("posX", v)} />
            <Slider label="Position Y (Vertical)" min={-150} max={150} value={controls.posY} onChange={(v) => updateControl("posY", v)} />
            <Slider label="Position Z (Distance)" min={-150} max={150} value={controls.posZ} onChange={(v) => updateControl("posZ", v)} />
            <Slider label="Rotation Pitch (X)" min={-180} max={180} suffix="°" value={controls.rotX} onChange={(v) => updateControl("rotX", v)} />
            <Slider label="Rotation Yaw (Y)" min={-180} max={180} suffix="°" value={controls.rotY} onChange={(v) => updateControl("rotY", v)} />
            <Slider label="Rotation Roll (Z)" min={-180} max={180} suffix="°" value={controls.rotZ} onChange={(v) => updateControl("rotZ", v)} />
            <Slider label="Size Scale" min={30} max={250} suffix="%" value={controls.scale} onChange={(v) => updateControl("scale", v)} />
            </>
            ) : null}
          </section>

          {/* 3D MATERIAL SELECTION */}
          <section className="rounded-[20px] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 space-y-2.5 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold flex items-center gap-2 text-foreground">
                <Sparkles className="h-4 w-4 text-primary" /> 3D Material
              </h2>
              <span className="text-[10px] font-bold text-primary uppercase">{materialLabels[controls.material]}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(materialLabels) as MaterialKind[]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => updateControl("material", kind)}
                  aria-pressed={controls.material === kind}
                  title={materialDescriptions[kind]}
                  className={`flex min-w-0 items-center gap-2 rounded-xl border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    controls.material === kind
                      ? "border-primary bg-primary/10"
                      : "border-[var(--card-border)] bg-[var(--input-bg)] hover:border-primary/40"
                  }`}
                >
                  <span
                    className="h-8 w-8 shrink-0 rounded-lg border border-black/10 shadow-sm"
                    style={{ background: materialSwatches[kind] }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-[11px] font-bold text-foreground">{materialLabels[kind]}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-3 rounded-[20px] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-foreground">Surface Texture</h2>
              <span className="text-[10px] font-bold text-primary">{textureLabels[controls.texture]}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(["none", "grain", "brushed", "carbon", "linen"] as TextureKind[]).map((texture) => (
                <button
                  key={texture}
                  type="button"
                  onClick={() => updateControl("texture", texture)}
                  aria-pressed={controls.texture === texture}
                  className={`rounded-lg border px-2 py-2 text-[10px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    controls.texture === texture
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-[var(--card-border)] bg-[var(--input-bg)] text-[var(--text-secondary)] hover:border-primary/40"
                  }`}
                >
                  {textureLabels[texture]}
                </button>
              ))}
              <button
                type="button"
                onClick={() => textureUploadRef.current?.click()}
                aria-pressed={controls.texture === "image"}
                className={`rounded-lg border px-2 py-2 text-[10px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  controls.texture === "image"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-[var(--card-border)] bg-[var(--input-bg)] text-[var(--text-secondary)] hover:border-primary/40"
                }`}
              >
                {controls.texture === "image" ? "Replace image" : "Image upload"}
              </button>
              <input
                ref={textureUploadRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={handleTextureUpload}
                aria-label="Upload surface texture image"
              />
            </div>
            <Slider label="Texture Scale" min={1} max={8} step={0.25} value={controls.textureScale} onChange={(value) => updateControl("textureScale", value)} />
          </section>

          {/* COLOR MANAGEMENT */}
          <section className="rounded-[20px] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 space-y-3 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold flex items-center gap-2 text-foreground">
                <Palette className="h-4 w-4 text-primary" /> Colors
              </h2>
              <SegmentedToggle<ColorMode>
                options={[
                  { id: "svg", label: "SVG Native", ariaLabel: "Preserve SVG colors" },
                  { id: "custom", label: "Custom", ariaLabel: "Custom color tint" },
                ]}
                value={controls.colorMode}
                onChange={(val) => updateControl("colorMode", val)}
                size="sm"
                className="w-auto min-w-[200px]"
                ariaLabel="Color mode"
              />
            </div>

            {controls.colorMode !== "svg" ? (
              <div className="space-y-3">
                <div className="grid grid-cols-4 gap-1.5">
                  {presetColors.map(([label, color]) => (
                    <button
                      key={color}
                      onClick={() => updateColor(color)}
                      className={`flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] font-bold transition-all border ${
                        controls.color === color
                          ? "border-primary bg-primary/20 text-primary shadow-sm"
                          : "border-[var(--card-border)] bg-[var(--input-bg)] text-[var(--text-secondary)] hover:text-foreground"
                      }`}
                    >
                      <span className="h-3 w-3 rounded-full border border-white/20 shrink-0" style={{ backgroundColor: color }} />
                      <span className="truncate">{label}</span>
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="color"
                    value={controls.color}
                    onChange={(event) => updateColor(event.target.value)}
                    className="h-10 w-12 rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] p-1 cursor-pointer"
                    aria-label="Custom color picker"
                  />
                  <input
                    value={hexDraft}
                    onChange={(event) => {
                      const next = event.target.value;
                      setHexDraft(next);
                      const hex = sanitizeHex(next);
                      if (hex) updateColor(hex);
                    }}
                    onBlur={() => setHexDraft(sanitizeHex(hexDraft) || controls.color)}
                    className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] px-3 text-xs font-mono font-bold uppercase outline-none focus:border-primary"
                    aria-label="HEX color"
                  />
                </div>
              </div>
            ) : null}
          </section>

          {/* EXTRUSION & BEVEL */}
          <section className="space-y-3 rounded-[20px] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-lg">
            <h2 className="text-sm font-extrabold text-foreground">Extrusion & Bevel Smoothing</h2>
            <Slider label="Depth (Thickness)" min={1} max={60} value={controls.depth} onChange={(value) => updateControl("depth", value)} />
            <Slider label="Bevel Sharpness" min={0} max={20} step={0.1} value={controls.bevel} onChange={(value) => updateControl("bevel", value)} />
            <Slider label="Surface Roughness" min={0} max={100} suffix="%" value={controls.roughness} onChange={(value) => updateControl("roughness", value)} />
            <Slider label="Brightness" min={50} max={180} suffix="%" value={controls.brightness} onChange={(value) => updateControl("brightness", value)} />
          </section>

          {/* STUDIO LIGHTING */}
          <section className="space-y-2 rounded-[20px] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-lg">
            <h2 className="text-sm font-extrabold flex items-center gap-2 text-foreground">
              <Sun className="h-4 w-4 text-primary" /> Studio Lighting
            </h2>
            <label className="flex items-center justify-between gap-3 border-b border-[var(--card-border)] pb-2 text-xs font-bold text-[var(--text-secondary)]">
              <span>Lighting enabled</span>
              <input
                type="checkbox"
                checked={controls.lightingEnabled}
                onChange={(event) => {
                  if (!event.target.checked && viewportTool === "light") setActiveViewportTool("select");
                  updateControl("lightingEnabled", event.target.checked);
                }}
                className="accent-primary h-4 w-4 rounded"
              />
            </label>
            <SegmentedToggle<LightingPreset>
              options={(
                [
                  ["studio", "Studio Soft"],
                  ["softbox", "Clean Apple"],
                  ["rim", "Neon Rim"],
                  ["warm", "Warm Sun"],
                  ["cyber", "Cyber Dark"],
                ] as [LightingPreset, string][]
              ).map(([id, label]) => ({ id, label }))}
              value={controls.lighting}
              onChange={(val) => updateControl("lighting", val)}
              columns={3}
              size="sm"
              className="w-full"
              ariaLabel="Studio lighting"
            />
            <div className="space-y-2 border-t border-[var(--card-border)] pt-3">
              <div className="grid grid-cols-3 gap-2">
                {([
                  ["keyLightEnabled", "Key"],
                  ["fillLightEnabled", "Fill"],
                  ["rimLightEnabled", "Rim"],
                ] as const).map(([key, label]) => (
                  <label key={key} className="flex items-center justify-center gap-1.5 rounded-md border border-[var(--card-border)] px-2 py-1.5 text-[10px] font-bold text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={controls[key]}
                      onChange={(event) => updateControl(key, event.target.checked)}
                      className="accent-primary h-3.5 w-3.5"
                    />
                    {label}
                  </label>
                ))}
              </div>
              <Slider label="Key Light Power" min={0} max={500} suffix="%" value={controls.keyLightPower} onChange={(value) => updateControl("keyLightPower", value)} />
              <Slider label="Fill Light Power" min={0} max={500} suffix="%" value={controls.fillLightPower} onChange={(value) => updateControl("fillLightPower", value)} />
              <Slider label="Rim Light Power" min={0} max={500} suffix="%" value={controls.rimLightPower} onChange={(value) => updateControl("rimLightPower", value)} />
              <Slider label="Key Azimuth" min={-180} max={180} suffix="°" value={controls.keyLightAzimuth} onChange={(value) => updateControl("keyLightAzimuth", value)} />
              <Slider label="Key Elevation" min={-60} max={60} suffix="°" value={controls.keyLightElevation} onChange={(value) => updateControl("keyLightElevation", value)} />
              <Slider label="Key Shadow Softness" min={0} max={12} step={0.5} value={controls.keyLightSoftness} onChange={(value) => updateControl("keyLightSoftness", value)} />
            </div>
            <div className="space-y-2 border-t border-[var(--card-border)] pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  Extra directional lights ({controls.customLights.length}/3)
                </span>
                <button
                  type="button"
                  onClick={addCustomLight}
                  disabled={controls.customLights.length >= 3}
                  className="rounded-md border border-[var(--card-border)] px-2 py-1 text-[10px] font-bold text-primary disabled:opacity-40"
                >
                  Add Light
                </button>
              </div>
              {controls.customLights.map((light, index) => (
                <div key={light.id} className="space-y-2 rounded-lg border border-[var(--card-border)] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-foreground">
                      <input
                        type="checkbox"
                        checked={light.enabled !== false}
                        onChange={(event) => {
                          if (!event.target.checked && activeCustomLightId === light.id) {
                            setActiveViewportTool("light");
                          }
                          updateCustomLight(light.id, { enabled: event.target.checked });
                        }}
                        className="accent-primary h-3.5 w-3.5"
                        aria-label={`Enable light ${index + 1}`}
                      />
                      Light {index + 1}
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={light.color}
                        onChange={(event) => updateCustomLight(light.id, { color: event.target.value })}
                        aria-label={`Light ${index + 1} color`}
                        className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                      <button
                        type="button"
                        data-active={activeCustomLightId === light.id}
                        onClick={() => setActiveViewportTool("light", light.id)}
                        disabled={!selectedAsset || !controls.lightingEnabled || light.enabled === false}
                        className="studio-hbtn flex items-center gap-1 px-2 py-1 text-[10px] disabled:cursor-not-allowed disabled:opacity-40"
                        aria-pressed={activeCustomLightId === light.id}
                        aria-label={`Position light ${index + 1} in viewport`}
                        title="Select this light to show its X, Y, and Z controls"
                      >
                        <Move className="h-3 w-3" />
                        Position
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (activeCustomLightId === light.id) setActiveViewportTool("light");
                          updateControl("customLights", controls.customLights.filter((item) => item.id !== light.id));
                        }}
                        className="text-[10px] font-bold text-red-400 hover:text-red-300"
                        aria-label={`Remove light ${index + 1}`}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <Slider label="Power" min={0} max={500} suffix="%" value={light.power} onChange={(value) => updateCustomLight(light.id, { power: value })} />
                  <Slider label="Azimuth" min={-180} max={180} suffix="°" value={light.azimuth} onChange={(value) => updateCustomLight(light.id, { azimuth: value })} />
                  <Slider label="Elevation" min={-60} max={60} suffix="°" value={light.elevation} onChange={(value) => updateCustomLight(light.id, { elevation: value })} />
                  <Slider label="Shadow Softness" min={0} max={12} step={0.5} value={light.softness} onChange={(value) => updateCustomLight(light.id, { softness: value })} />
                </div>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-[var(--text-secondary)] pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={controls.showShadow}
                onChange={(e) => updateControl("showShadow", e.target.checked)}
                className="accent-primary cursor-pointer h-4 w-4 rounded"
              />
              <span>Live Directional & Ground Shadows</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-[var(--text-secondary)] pt-1 cursor-pointer border-t border-[var(--card-border)] pt-3">
              <input
                type="checkbox"
                checked={Boolean(controls.exportShadow ?? true)}
                onChange={(e) => updateControl("exportShadow", e.target.checked)}
                className="accent-primary cursor-pointer h-4 w-4 rounded"
              />
              <span>Export shadow in transparent PNG/WebP</span>
            </label>
          </section>

          {/* EXPORT RESOLUTION */}
          <section className="space-y-3 rounded-[20px] border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-lg">
            <h2 className="text-sm font-extrabold text-foreground">Export Resolution</h2>
            <SegmentedToggle<Resolution>
              options={(["1K", "2K", "4K", "8K"] as Resolution[])}
              value={controls.resolution}
              onChange={(val) => updateControl("resolution", val)}
              size="sm"
              className="w-full"
              ariaLabel="Export resolution"
            />
          </section>
        </div>
      }
      canvas={
        <div className="flex h-full min-h-0 w-full min-w-0 flex-col">
          {/* 3D WebGL Viewport Container */}
          <div
            className="studio-empty-preview relative flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden transition-colors duration-200"
            onDragOver={(event) => event.preventDefault()}
            onDrop={onDrop}
            style={{
              backgroundColor: selectedAsset ? (controls.alpha ? "#111317" : controls.bgColor) : "#241d17",
              backgroundImage: selectedAsset && controls.alpha
                ? "linear-gradient(45deg, rgba(255,255,255,0.05) 25%, transparent 25%), linear-gradient(-45deg, rgba(255,255,255,0.05) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(255,255,255,0.05) 75%), linear-gradient(-45deg, transparent 75%, rgba(255,255,255,0.05) 75%)"
                : selectedAsset ? "none" : "radial-gradient(circle, color-mix(in srgb, var(--primary) 18%, transparent) 1px, transparent 1px)",
              backgroundPosition: "0 0, 0 12px, 12px -12px, -12px 0px",
              backgroundSize: "24px 24px",
            }}
          >
            {selectedAsset ? (
              <>
                <IconPreview
                  ref={previewRef}
                  asset={selectedAsset}
                  assets={activeSceneAssets}
                  sceneVisible={activeSceneAssets.length > 0}
                  controls={controls}
                  anchorsVisible={anchorsVisible}
                  onError={setError}
                  onTransformChange={(values) => setControls((current) => ({ ...current, ...values }))}
                  onLightChange={(values) => setControls((current) => ({ ...current, ...values }))}
                  onTransformCommit={(values) => {
                    if (!selectedAsset) return;
                    setAssets((current) => current.map((item) =>
                      item.id === selectedAsset.id
                        ? { ...item, objectControls: { ...item.objectControls, ...values } }
                        : item
                    ));
                  }}
                  onCameraChange={setCameraState}
                />
                {activeSceneAssets.length === 0 ? (
                  <div className="absolute inset-0 z-10 flex items-center justify-center p-6 text-center text-xs text-[var(--text-secondary)]">
                    No layers in preview. Tick an asset to show it here.
                  </div>
                ) : cameraFrameVisible ? (
                  <CameraFrameOverlay ratio={controls.frameRatio} />
                ) : null}
              </>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
                <button
                  type="button"
                  onClick={() => viewportFileInputRef.current?.click()}
                  className="flex min-h-36 w-full max-w-md cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-primary/35 bg-[var(--input-bg)] px-6 py-5 text-center transition-colors hover:border-primary/70"
                >
                  <Upload className="mb-3 h-8 w-8 text-primary" />
                  <span className="text-sm font-extrabold text-[var(--s-on-surface)]">Upload or drop SVG</span>
                  <span className="mt-1 text-xs text-[var(--s-on-surface-variant)]">Click to browse multiple SVG files</span>
                </button>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {([
                    ["cursor", "Cursor"],
                    ["coins", "Coin"],
                    ["check", "Checkmark"],
                    ["chat", "Chat"],
                  ] as const).map(([type, label]) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => loadSamplePreset(type)}
                      className="rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] px-2.5 py-1.5 text-[10px] font-bold text-[var(--text-secondary)] hover:border-primary/50 hover:text-primary"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {(error || videoRecording || batch.running || batch.completed > 0 || batch.failed > 0) && (
            <div className="mt-3 rounded-2xl border border-[var(--card-border)] bg-[var(--input-bg)] p-3 text-xs">
              {error && <p className="font-bold text-red-400">{error}</p>}
              {videoRecording && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
                    <span className="flex items-center gap-1.5">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Recording {controls.videoDuration}s Video...
                    </span>
                    <span>{videoProgress}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-foreground/10">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-150"
                      style={{ width: `${videoProgress}%` }}
                    />
                  </div>
                </div>
              )}
              {(batch.running || batch.completed > 0 || batch.failed > 0) && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                    <span>{batch.running ? `Processing ${batch.current}` : "Batch Complete"}</span>
                    <span>
                      {batch.completed} done / {batch.failed} failed
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-foreground/10">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-300"
                      style={{
                        width: `${batch.total ? ((batch.completed + batch.failed) / batch.total) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {completedVideos.length > 0 && (
            <div className="mt-3 rounded-2xl border border-primary/30 bg-primary/5 p-3.5 text-xs shadow-md">
              <div className="flex items-center justify-between mb-2.5">
                <span className="font-extrabold text-foreground flex items-center gap-1.5 text-xs">
                  <Video className="h-4 w-4 text-primary" />
                  Exported Videos Ready ({completedVideos.length})
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    const JSZip = (await import("jszip")).default;
                    const zip = new JSZip();
                    completedVideos.forEach((v) => zip.file(v.filename, v.blob));
                    const zipBlob = await zip.generateAsync({ type: "blob" });
                    downloadBlob(zipBlob, `3d-icons-${controls.videoResolution}-${completedVideos.length}-videos.zip`);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-primary text-black font-extrabold text-[11px] hover:bg-primary/90 transition shadow-sm cursor-pointer"
                >
                  <FileArchive className="h-3.5 w-3.5" /> Download All as ZIP
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-40 overflow-y-auto custom-scrollbar pr-1">
                {completedVideos.map((vid) => (
                  <div key={vid.id} className="flex items-center justify-between rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-2.5 gap-2">
                    <div className="min-w-0 flex-1 truncate">
                      <p className="font-bold text-foreground truncate text-xs">{vid.name}</p>
                      <p className="text-[10px] text-[var(--text-secondary)]">{vid.res} • {vid.size}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadBlob(vid.blob, vid.filename)}
                      className="px-2.5 py-1 rounded-lg border border-primary/40 bg-primary/10 hover:bg-primary/25 text-primary font-bold text-[10px] shrink-0 transition cursor-pointer"
                      title="Download this video"
                    >
                      Download
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      }
    />
  );
}
