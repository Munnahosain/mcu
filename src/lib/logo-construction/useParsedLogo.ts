"use client";

import { useEffect, useState } from "react";
import { dataUrlToText, parseSvgLogo, type ParsedLogo } from "./engine";
import { shapeBox } from "./parts";

export type ParseStatus = "idle" | "tracing" | "ready" | "error";

interface RasterLike { data: Uint8ClampedArray | Uint8Array; width: number; height: number }

/** How many real ink colours a logo raster has (1-5), ignoring the background and anti-aliasing. */
function inkColourCount(r: RasterLike): number {
  const px = r.data;
  const total = r.width * r.height;
  const step = Math.max(1, Math.floor(total / 60000));
  const buckets = new Map<number, number>();
  const corner = (x: number, y: number) => {
    const i = (y * r.width + x) * 4;
    return [px[i], px[i + 1], px[i + 2], px[i + 3]];
  };
  const corners = [corner(0, 0), corner(r.width - 1, 0), corner(0, r.height - 1), corner(r.width - 1, r.height - 1)];
  const bg = corners.sort((a, b) => b[3] - a[3])[0];
  let ink = 0;
  for (let p = 0; p < total; p += step) {
    const i = p * 4;
    if (px[i + 3] < 128) continue;
    if (bg[3] > 128 && Math.abs(px[i] - bg[0]) + Math.abs(px[i + 1] - bg[1]) + Math.abs(px[i + 2] - bg[2]) < 60) continue;
    ink++;
    const key = ((px[i] >> 5) << 6) | ((px[i + 1] >> 5) << 3) | (px[i + 2] >> 5);
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  if (!ink) return 1;
  return Math.min(5, Math.max(1, [...buckets.values()].filter((n) => n / ink >= 0.04).length));
}

/** Raster logos are traced to vectors with the app's own vectorizer first. */
async function rasterToSvg(blob: Blob): Promise<string> {
  const [{ loadRasterFromFile, vectorizeRaster }, { buildIconSvg }] = await Promise.all([
    import("@/services/imageVectorizer"),
    import("@/services/epsParser"),
  ]);
  const raster = await loadRasterFromFile(blob);
  const n = inkColourCount(raster as RasterLike);
  // Few colours: trace exactly that many. Extra colour layers only create stacked, mismatched shapes.
  const result = await vectorizeRaster(
    raster,
    n <= 1
      ? { mode: "single", fill: null, smoothness: 55, corners: 70, detail: 3 }
      : { mode: "multicolor", colors: n, fill: null, smoothness: 55, corners: 70, detail: 3 }
  );
  const paths = result.icons.flatMap((icon) => icon.paths);
  if (!paths.length) throw new Error("Could not find any shapes in this image.");
  return buildIconSvg(paths, { x: 0, y: 0, width: result.width, height: result.height } as Parameters<typeof buildIconSvg>[1], 0);
}

/** SVG features the construction engine cannot read as filled outlines. */
function svgNeedsTrace(text: string, parsed: ParsedLogo): boolean {
  if (/<text[\s>]|<image[\s>]|<mask[\s>]|<foreignObject/i.test(text)) return true;
  return parsed.shapes.some((s) => s.stroke !== "none" && s.strokeWidth > 0 && s.fill === "none");
}

/** Draws an SVG to a PNG blob so it can go through the tracer (text, strokes and masks become real outlines). */
async function svgToPngBlob(svgText: string): Promise<Blob> {
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
  const img = new Image();
  img.src = url;
  await img.decode();
  const w0 = img.naturalWidth || 1000;
  const h0 = img.naturalHeight || 1000;
  const k = 1600 / Math.max(w0, h0);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w0 * k);
  canvas.height = Math.round(h0 * k);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/png"));
  if (!blob) throw new Error("Could not read this SVG.");
  return blob;
}

/** Traced artwork carries stray specks; drop shapes that are tiny next to the whole logo. */
function dropSpecks(p: ParsedLogo): ParsedLogo {
  const area = (b: { w: number; h: number }) => b.w * b.h;
  const total = area(p.bbox);
  const kept = p.shapes.filter((s) => {
    const b = shapeBox(s);
    return area(b) >= total * 0.0015 || Math.max(b.w, b.h) >= Math.max(p.bbox.w, p.bbox.h) * 0.06;
  });
  return kept.length && kept.length !== p.shapes.length ? { ...p, shapes: kept } : p;
}

export function useParsedLogo(src: string | null | undefined) {
  const [state, setState] = useState<{ src: string | null; parsed: ParsedLogo | null; status: ParseStatus; error: string | null }>({
    src: null,
    parsed: null,
    status: "idle",
    error: null,
  });

  useEffect(() => {
    if (!src) return;
    let cancelled = false;

    const run = async () => {
      try {
        const svgText = dataUrlToText(src);
        if (svgText) {
          const direct = parseSvgLogo(svgText);
          if (!svgNeedsTrace(svgText, direct)) {
            if (!cancelled) setState({ src, parsed: direct, status: "ready", error: null });
            return;
          }
          if (!cancelled) setState({ src, parsed: null, status: "tracing", error: null });
          const traced = await rasterToSvg(await svgToPngBlob(svgText));
          const parsed = dropSpecks(parseSvgLogo(traced));
          if (!cancelled) setState({ src, parsed, status: "ready", error: null });
          return;
        }
        if (!cancelled) setState({ src, parsed: null, status: "tracing", error: null });
        const traced = await rasterToSvg(await (await fetch(src)).blob());
        const parsed = dropSpecks(parseSvgLogo(traced));
        if (!cancelled) setState({ src, parsed, status: "ready", error: null });
      } catch (err) {
        if (!cancelled) setState({ src, parsed: null, status: "error", error: err instanceof Error ? err.message : "Could not read this logo." });
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [src]);

  if (!src) return { parsed: null, status: "idle" as ParseStatus, error: null };
  if (state.src !== src) return { parsed: null, status: "tracing" as ParseStatus, error: null };
  return { parsed: state.parsed, status: state.status, error: state.error };
}
