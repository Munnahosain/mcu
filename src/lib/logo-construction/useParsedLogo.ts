"use client";

import { useEffect, useState } from "react";
import { dataUrlToText, parseSvgLogo, type ParsedLogo } from "./engine";

export type ParseStatus = "idle" | "tracing" | "ready" | "error";

/** Raster logos are traced to vectors with the app's own vectorizer first. */
async function rasterToSvg(src: string): Promise<string> {
  const [{ loadRasterFromFile, vectorizeRaster }, { buildIconSvg }] = await Promise.all([
    import("@/services/imageVectorizer"),
    import("@/services/epsParser"),
  ]);
  const blob = await (await fetch(src)).blob();
  const raster = await loadRasterFromFile(blob);
  const result = await vectorizeRaster(raster, { mode: "multicolor", colors: 6, fill: null });
  const paths = result.icons.flatMap((icon) => icon.paths);
  if (!paths.length) throw new Error("Could not find any shapes in this image.");
  return buildIconSvg(paths, { x: 0, y: 0, width: result.width, height: result.height } as Parameters<typeof buildIconSvg>[1], 0);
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
          const parsed = parseSvgLogo(svgText);
          if (!cancelled) setState({ src, parsed, status: "ready", error: null });
          return;
        }
        if (!cancelled) setState({ src, parsed: null, status: "tracing", error: null });
        const traced = await rasterToSvg(src);
        const parsed = parseSvgLogo(traced);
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
