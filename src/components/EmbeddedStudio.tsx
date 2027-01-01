"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Loader2, RotateCcw } from "@/components/ui/icon-compat";
import { payForDownload, type FeatureCreditKey } from "@/lib/feature-credits";

type Status =
  | { kind: "checking" }
  | { kind: "ready" }
  | { kind: "missing" }
  | { kind: "broken"; reason: string };

const PROBE_TIMEOUT_MS = 10_000;

// Checks index.html and the *_bg.wasm it names, so a missing engine shows a message instead of an endless "Loading…".
async function probe(url: string, signal: AbortSignal): Promise<Status> {
  const page = await fetch(url, { cache: "no-store", signal });
  if (!page.ok) return { kind: "missing" };
  const html = await page.text();
  const wasmName = html.match(/["'(]([^"'()\s]+_bg\.wasm)["')]/)?.[1];
  if (!wasmName) return { kind: "ready" };
  const wasmUrl = new URL(wasmName, new URL(url, window.location.href)).href;
  const wasm = await fetch(wasmUrl, { method: "HEAD", cache: "no-store", signal });
  if (!wasm.ok) return { kind: "broken", reason: `Engine file not found (${wasm.status}): ${wasmName.split("/").pop()}` };
  const type = wasm.headers.get("content-type") || "";
  if (type && !type.includes("application/wasm")) {
    return { kind: "broken", reason: `Engine file is served as "${type}", it must be "application/wasm".` };
  }
  return { kind: "ready" };
}

type Props = {
  title: string;
  /** Address of the app's index.html: a /public path or a full CDN URL. */
  url: string;
  icon: ReactNode;
  /** Shown when the files are not installed. */
  installHint: ReactNode;
  /** Optional slim bar rendered above the embedded app (e.g. a view switcher). */
  header?: ReactNode;
  /** Set to false for embedded apps that ship their own fixed theme and ignore the host theme. */
  syncTheme?: boolean;
  /** Credit feature for downloads the embedded app asks to be charged. */
  chargeFeature?: FeatureCreditKey;
};

const THEME_TOKENS = [
  ["--mcu-bg", "--s-surface"],
  ["--mcu-surface-lowest", "--s-surface-lowest"],
  ["--mcu-surface-low", "--s-surface-low"],
  ["--mcu-surface", "--s-surface-container"],
  ["--mcu-surface-high", "--s-surface-high"],
  ["--mcu-surface-highest", "--s-surface-highest"],
  ["--mcu-secondary-container", "--hover-bg-strong"],
  ["--mcu-on-secondary-container", "--primary"],
  ["--mcu-on-surface", "--s-on-surface"],
  ["--mcu-on-surface-variant", "--s-on-surface-variant"],
  ["--mcu-outline", "--s-outline"],
  ["--mcu-outline-variant", "--s-outline-variant"],
  ["--mcu-primary", "--primary"],
  ["--mcu-primary-hover", "--primary-hover"],
  ["--mcu-on-primary", "--s-on-accent"],
] as const;

export default function EmbeddedStudio({ title, url, icon, installHint, header, syncTheme = true, chargeFeature }: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState<Status>({ kind: "checking" });
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setStatus({ kind: "checking" });
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!url.startsWith("/")) {
      setStatus({ kind: "ready" }); // cross-origin: cannot probe without CORS, trust the URL
      return;
    }
    const controller = new AbortController();
    let timedOut = false;
    const timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, PROBE_TIMEOUT_MS);
    probe(url, controller.signal)
      .then(setStatus)
      .catch(() => {
        if (controller.signal.aborted && !timedOut) return;
        setStatus({ kind: "broken", reason: timedOut ? "The files did not answer in time." : "The files could not be reached." });
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [url, attempt]);

  const getThemeUrl = useCallback(() => {
    if (!syncTheme) return url;
    try {
      const u = new URL(url, window.location.href);
      const stored = typeof window !== "undefined" ? localStorage.getItem("mcustock_theme") : null;
      const mode = stored === "light" || stored === "dark"
        ? stored
        : typeof document !== "undefined" && document.documentElement.classList.contains("light")
          ? "light"
          : "dark";
      u.searchParams.set("theme", mode);
      return u.pathname + u.search;
    } catch {
      return url;
    }
  }, [url, syncTheme]);

  const syncEditorTheme = useCallback(() => {
    if (!syncTheme) return;
    const frame = iframeRef.current?.contentWindow;
    if (!frame) return;

    const editorUrl = new URL(url, window.location.href);
    if (editorUrl.origin !== window.location.origin) return;

    const stored = localStorage.getItem("mcustock_theme");
    const mode = stored === "light" || stored === "dark"
      ? stored
      : document.documentElement.classList.contains("light")
        ? "light"
        : "dark";
    const hostRoot = document.documentElement;
    const hostStyles = window.getComputedStyle(hostRoot);
    const frameDocument = frame.document;
    const frameRoot = frameDocument.documentElement;
    frameRoot.classList.remove("dark", "light");
    frameRoot.classList.add(mode);
    frameRoot.style.colorScheme = mode;

    const palette = hostRoot.dataset.themePalette;
    if (palette) frameRoot.dataset.themePalette = palette;
    else delete frameRoot.dataset.themePalette;
    for (const key of ["themePaletteDark", "themePaletteLight"] as const) {
      const value = hostRoot.dataset[key];
      if (value) frameRoot.dataset[key] = value;
      else delete frameRoot.dataset[key];
    }

    for (const [target, source] of THEME_TOKENS) {
      const value = hostStyles.getPropertyValue(source).trim();
      if (value) frameRoot.style.setProperty(target, value);
    }

    if (frameDocument.body) {
      frameDocument.body.style.background = "var(--mcu-bg)";
      frameDocument.body.style.color = "var(--mcu-on-surface)";
    }
    frame.postMessage({ type: "mcustock:theme", mode }, editorUrl.origin);
  }, [url, syncTheme]);

  useEffect(() => {
    if (!chargeFeature) return;
    const onCharge = async (event: MessageEvent) => {
      const frame = iframeRef.current?.contentWindow;
      if (!frame || event.source !== frame || event.data?.type !== "mcustock:charge") return;
      const { requestId, items } = event.data;
      if (!Array.isArray(items) || !items.every((item) => typeof item === "string")) return;
      const ok = await payForDownload(chargeFeature, items);
      frame.postMessage({ type: "mcustock:charge-result", requestId, ok }, event.origin);
    };
    window.addEventListener("message", onCharge);
    return () => window.removeEventListener("message", onCharge);
  }, [chargeFeature]);

  useEffect(() => {
    const sync = () => syncEditorTheme();
    window.addEventListener("mcustock-theme-changed", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("mcustock-theme-changed", sync);
      window.removeEventListener("storage", sync);
    };
  }, [syncEditorTheme]);

  if (status.kind === "missing" || status.kind === "broken") {
    const missing = status.kind === "missing";
    return (
      <section className="min-h-0 min-w-0 flex-1 overflow-auto p-6 sm:p-8">
        <div className="flex items-center gap-3 text-primary">
          {missing ? icon : <AlertTriangle className="h-5 w-5" />}
          <h1 className="text-xl font-black">{missing ? `${title} is not installed yet` : `${title} could not start`}</h1>
        </div>
        {!missing && <p className="mt-3 text-sm font-semibold text-red-400">{status.reason}</p>}
        <div className="mt-3 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">{installHint}</div>
        <button
          type="button"
          onClick={retry}
          className="mt-5 inline-flex h-9 items-center gap-2 rounded-full border border-[var(--card-border)] px-4 text-xs font-bold uppercase tracking-wider text-primary hover:bg-primary/10"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Try again
        </button>
      </section>
    );
  }

  return (
    <section
      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
    >
      {header}
      {status.kind === "checking" ? (
        <div className="flex min-h-0 flex-1 items-center justify-center gap-2 text-sm text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin" />
        </div>
      ) : (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="relative flex min-h-0 min-w-0 flex-1">
            <iframe
              ref={iframeRef}
              onLoad={syncEditorTheme}
              src={getThemeUrl()}
              title={title}
              className="block h-full min-h-0 w-full flex-1 border-0 bg-[var(--main-bg)]"
              allow="fullscreen; clipboard-read; clipboard-write"
              allowFullScreen
            />
          </div>
        </div>
      )}
    </section>
  );
}
