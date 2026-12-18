"use client";

import React, { useMemo, useRef, useState } from "react";
import { Download } from "@/components/ui/kit-icons";
import { KnitChartState } from "@/lib/knit/types";
import { computeKnitGeometry, toMasterTileState } from "@/lib/knit/engine";
import { downloadBlob } from "@/lib/downloadHelper";

type KnitProductType = "sweater" | "beanie" | "mug" | "cushion";

const PRODUCTS: Array<{ id: KnitProductType; label: string }> = [
  { id: "sweater", label: "Knit Sweater" },
  { id: "beanie", label: "Winter Beanie" },
  { id: "mug", label: "Cozy Mug" },
  { id: "cushion", label: "Throw Pillow" },
];

export default function KnitMockupView({ state }: { state: KnitChartState }) {
  const [product, setProduct] = useState<KnitProductType>("sweater");
  const [patternScale, setPatternScale] = useState<number>(1);
  const [exporting, setExporting] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);

  const masterGeom = useMemo(() => {
    const master = toMasterTileState(state);
    return computeKnitGeometry(master);
  }, [state]);

  // Normalize tile size on the 600x480 mockup canvas
  const tileW = Math.max(24, Math.round(96 * patternScale));
  const tileH = Math.max(
    24,
    Math.round((tileW * masterGeom.height) / Math.max(1, masterGeom.width))
  );

  const handleExportMockupPng = async () => {
    const svgEl = svgRef.current;
    if (!svgEl || exporting) return;
    setExporting(true);
    try {
      const xml = new XMLSerializer().serializeToString(svgEl);
      const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml;charset=utf-8" }));
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error("Mockup render failed"));
          el.src = url;
        });
        const canvas = document.createElement("canvas");
        canvas.width = 1600;
        canvas.height = 1280;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.fillStyle = "#f4f6f4";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          if (blob) downloadBlob(blob, `knitcraft-mockup-${product}.png`);
        }, "image/png");
      } finally {
        URL.revokeObjectURL(url);
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <section
      aria-label="Knit product mockup preview"
      className="mono-icons relative flex min-h-[280px] min-w-0 flex-1 flex-col overflow-hidden bg-background"
      style={{
        backgroundImage:
          "radial-gradient(circle, color-mix(in srgb, var(--foreground) 9%, transparent) 1px, transparent 1px)",
        backgroundSize: "18px 18px",
      }}
    >
      {/* Mockup Top Controls */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-foreground/10 bg-background/90 px-3 py-2 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-1">
          {PRODUCTS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setProduct(item.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                product === item.id
                  ? "bg-primary text-background shadow-sm"
                  : "text-foreground/70 hover:bg-foreground/[0.06]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-[11px] font-medium text-foreground/70">
            <span>Scale</span>
            <input
              type="range"
              min={0.45}
              max={2}
              step={0.05}
              value={patternScale}
              onChange={(e) => setPatternScale(Number(e.target.value))}
              style={{ "--range-progress": `${((patternScale - 0.45) / (2 - 0.45)) * 100}%` } as React.CSSProperties}
              className="sidebar-range-pro w-24"
            />
          </label>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportMockupPng}
            className="flex h-7 items-center gap-1 rounded-lg border border-foreground/15 bg-background px-2.5 text-[11px] font-semibold text-foreground hover:border-primary/40 hover:text-primary disabled:opacity-50"
          >
            <Download className="h-3 w-3" />
            <span>{exporting ? "Saving..." : "Save Mockup"}</span>
          </button>
        </div>
      </div>

      {/* Centered Product Stage */}
      <div className="flex flex-1 min-h-0 items-center justify-center overflow-auto p-6">
        <div className="w-full max-w-[640px] overflow-hidden rounded-2xl border border-foreground/12 bg-white shadow-2xl">
          <svg
            ref={svgRef}
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 600 480"
            className="block h-auto w-full"
            role="img"
            aria-label={`${product} knitwear mockup`}
          >
            <defs>
              <pattern
                id="knit-mockup-pattern"
                width={tileW}
                height={tileH}
                patternUnits="userSpaceOnUse"
              >
                <rect width={tileW} height={tileH} fill={masterGeom.bgColor} />
                <g
                  transform={`scale(${tileW / Math.max(1, masterGeom.width)} ${
                    tileH / Math.max(1, masterGeom.height)
                  })`}
                >
                  {masterGeom.pathsByColor.map(({ color, svgPath }, idx) => (
                    <path key={`${color}-${idx}`} d={svgPath} fill={color} />
                  ))}
                </g>
              </pattern>

              <linearGradient id="fabric-fold-shade" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#000000" stopOpacity="0.18" />
                <stop offset="22%" stopColor="#ffffff" stopOpacity="0.06" />
                <stop offset="50%" stopColor="#000000" stopOpacity="0.02" />
                <stop offset="78%" stopColor="#ffffff" stopOpacity="0.08" />
                <stop offset="100%" stopColor="#000000" stopOpacity="0.2" />
              </linearGradient>

              <linearGradient id="cylinder-shade" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#000000" stopOpacity="0.22" />
                <stop offset="26%" stopColor="#ffffff" stopOpacity="0.16" />
                <stop offset="55%" stopColor="#000000" stopOpacity="0.02" />
                <stop offset="100%" stopColor="#000000" stopOpacity="0.26" />
              </linearGradient>

              <radialGradient id="stage-bg" cx="50%" cy="45%" r="65%">
                <stop offset="0%" stopColor="#fafbfa" />
                <stop offset="100%" stopColor="#e5e9e7" />
              </radialGradient>

              <filter id="soft-drop" x="-15%" y="-15%" width="130%" height="130%">
                <feDropShadow dx="0" dy="14" stdDeviation="14" floodColor="#0f172a" floodOpacity="0.18" />
              </filter>
            </defs>

            <rect width="600" height="480" fill="url(#stage-bg)" />

            {product === "sweater" && (
              <g filter="url(#soft-drop)">
                {/* Sweater Body + Sleeves */}
                <path
                  d="M235 66 Q300 94 365 66 L418 82 L505 244 L452 274 L410 176 L410 404 L190 404 L190 176 L148 274 L95 244 L182 82 Z"
                  fill="url(#knit-mockup-pattern)"
                />
                {/* Soft 3D Shading */}
                <path
                  d="M235 66 Q300 94 365 66 L418 82 L505 244 L452 274 L410 176 L410 404 L190 404 L190 176 L148 274 L95 244 L182 82 Z"
                  fill="url(#fabric-fold-shade)"
                  stroke="#0f172a"
                  strokeOpacity="0.14"
                  strokeWidth="1.5"
                />
                {/* Ribbed Collar */}
                <path
                  d="M232 64 Q300 96 368 64 Q362 84 300 108 Q238 84 232 64 Z"
                  fill={masterGeom.bgColor}
                  stroke="#0f172a"
                  strokeOpacity="0.18"
                  strokeWidth="1.5"
                />
                {/* Ribbed Bottom Hem & Cuffs */}
                <rect
                  x="190"
                  y="386"
                  width="220"
                  height="22"
                  rx="4"
                  fill={masterGeom.bgColor}
                  stroke="#0f172a"
                  strokeOpacity="0.16"
                  strokeWidth="1.5"
                />
                <path
                  d="M95 244 L148 274 L140 290 L87 260 Z"
                  fill={masterGeom.bgColor}
                  stroke="#0f172a"
                  strokeOpacity="0.16"
                  strokeWidth="1.5"
                />
                <path
                  d="M505 244 L452 274 L460 290 L513 260 Z"
                  fill={masterGeom.bgColor}
                  stroke="#0f172a"
                  strokeOpacity="0.16"
                  strokeWidth="1.5"
                />
                {/* Seam Accent Lines */}
                <path
                  d="M190 176 Q204 134 214 94 M410 176 Q396 134 386 94"
                  fill="none"
                  stroke="#0f172a"
                  strokeOpacity="0.12"
                  strokeWidth="1.4"
                />
              </g>
            )}

            {product === "beanie" && (
              <g filter="url(#soft-drop)">
                {/* Pom-pom */}
                <circle
                  cx="300"
                  cy="76"
                  r="34"
                  fill={state.activeColor || "#111111"}
                  stroke="#0f172a"
                  strokeOpacity="0.16"
                  strokeWidth="1.5"
                />
                {/* Crown */}
                <path
                  d="M168 296 C168 158 224 98 300 98 C376 98 432 158 432 296 Z"
                  fill="url(#knit-mockup-pattern)"
                />
                <path
                  d="M168 296 C168 158 224 98 300 98 C376 98 432 158 432 296 Z"
                  fill="url(#cylinder-shade)"
                  stroke="#0f172a"
                  strokeOpacity="0.14"
                  strokeWidth="1.5"
                />
                {/* Folded Ribbed Brim */}
                <rect
                  x="156"
                  y="286"
                  width="288"
                  height="84"
                  rx="24"
                  fill="url(#knit-mockup-pattern)"
                  stroke="#0f172a"
                  strokeOpacity="0.18"
                  strokeWidth="1.5"
                />
                <rect
                  x="156"
                  y="286"
                  width="288"
                  height="84"
                  rx="24"
                  fill="url(#cylinder-shade)"
                />
                {/* Ribbing vertical texture lines on brim */}
                {Array.from({ length: 16 }, (_, i) => {
                  const rx = 176 + i * 16.5;
                  return (
                    <line
                      key={i}
                      x1={rx}
                      y1="292"
                      x2={rx}
                      y2="364"
                      stroke="#0f172a"
                      strokeOpacity="0.12"
                      strokeWidth="1.5"
                    />
                  );
                })}
              </g>
            )}

            {product === "mug" && (
              <g filter="url(#soft-drop)">
                {/* Handle */}
                <path
                  d="M392 162 C466 162 466 322 392 322"
                  fill="none"
                  stroke="#f8fafc"
                  strokeWidth="28"
                  strokeLinecap="round"
                />
                <path
                  d="M392 162 C466 162 466 322 392 322"
                  fill="none"
                  stroke="#0f172a"
                  strokeOpacity="0.14"
                  strokeWidth="28"
                  strokeLinecap="round"
                />
                <path
                  d="M392 162 C454 162 454 322 392 322"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="18"
                  strokeLinecap="round"
                />
                {/* Mug Body */}
                <path
                  d="M174 128 L398 128 L398 352 C398 380 348 396 286 396 C224 396 174 380 174 352 Z"
                  fill="url(#knit-mockup-pattern)"
                />
                <path
                  d="M174 128 L398 128 L398 352 C398 380 348 396 286 396 C224 396 174 380 174 352 Z"
                  fill="url(#cylinder-shade)"
                  stroke="#0f172a"
                  strokeOpacity="0.14"
                  strokeWidth="1.5"
                />
                {/* Mug Top Rim */}
                <ellipse
                  cx="286"
                  cy="128"
                  rx="112"
                  ry="20"
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeOpacity="0.16"
                  strokeWidth="1.5"
                />
                <ellipse cx="286" cy="129" rx="98" ry="13" fill="#451a03" fillOpacity="0.82" />
              </g>
            )}

            {product === "cushion" && (
              <g filter="url(#soft-drop)">
                <path
                  d="M148 92 Q300 72 452 92 Q472 240 452 388 Q300 408 148 388 Q128 240 148 92 Z"
                  fill="url(#knit-mockup-pattern)"
                />
                <path
                  d="M148 92 Q300 72 452 92 Q472 240 452 388 Q300 408 148 388 Q128 240 148 92 Z"
                  fill="url(#fabric-fold-shade)"
                  stroke="#0f172a"
                  strokeOpacity="0.18"
                  strokeWidth="3"
                />
                <path
                  d="M162 106 Q300 88 438 106 Q456 240 438 374 Q300 392 162 374 Q144 240 162 106 Z"
                  fill="none"
                  stroke="#0f172a"
                  strokeOpacity="0.12"
                  strokeDasharray="4 4"
                  strokeWidth="1.5"
                />
              </g>
            )}
          </svg>
        </div>
      </div>
    </section>
  );
}
