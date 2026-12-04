"use client";

import { useEffect, useState } from "react";
import { Download, ExternalLink, LoaderCircle } from "@/components/ui/icon-compat";

const RELEASES_PAGE = "https://github.com/Munnahosain/mcu/releases/latest";
const RELEASE_DOWNLOAD_BASE = "https://github.com/Munnahosain/mcu/releases/download/";
const CURRENT_RELEASE_TAG = "v0.1.9";

type Release = {
  tag_name: string;
  name?: string;
  html_url: string;
  published_at?: string;
  assets: Array<{ name: string; size: number; browser_download_url: string }>;
};

type StudioInfo = { name: string; category: string; badge?: string };
const STUDIO_CATEGORIES = ["All", "Metadata", "3D & Vector", "Image", "Layout", "Data"] as const;
const STUDIOS: StudioInfo[] = [
  { name: "Metadata Generator", category: "Metadata", badge: "CSV · Embed in file" },
  { name: "3D Icon Studio", category: "3D & Vector", badge: "PNG · WebP · GLB · OBJ · MP4" },
  { name: "Motion Studio", category: "3D & Vector" },
  { name: "Mata Pattern Studio", category: "Image" },
  { name: "Photo Studio", category: "Image" },
  { name: "Background Remover", category: "Image", badge: "PNG · WebP · JPG · Offline" },
  { name: "Bento Grid", category: "Layout", badge: "PNG · JPG · SVG" },
  { name: "AI Smart Grid", category: "Layout", badge: "CSS · SVG" },
  { name: "Trading Studio", category: "Data" },
  { name: "Palette", category: "Image" },
  { name: "Typebox", category: "Layout", badge: "SVG" },
  { name: "Raster Lab", category: "Image", badge: "PNG · SVG" },
];

function formatSize(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(0)} MB`;
}

export default function LatestWindowsDownload() {
  const [release, setRelease] = useState<Release | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [category, setCategory] = useState<(typeof STUDIO_CATEGORIES)[number]>("All");

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/releases/latest", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("The latest release is not available yet.");
        const data = (await response.json()) as Release;
        const releaseUrl = data.html_url ? new URL(data.html_url) : null;
        if (releaseUrl?.hostname !== "github.com" || !releaseUrl.pathname.toLowerCase().startsWith("/munnahosain/mcu/releases/")) {
          throw new Error("Release source was not recognized.");
        }
        setRelease(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setRelease(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const installer = release?.assets.find((asset) => /\.exe$/i.test(asset.name));
  const version = release?.name?.trim() || release?.tag_name || "Latest release";
  const fallbackTag = release?.tag_name || CURRENT_RELEASE_TAG;
  const fallbackName = `MCUSTOCK-AI-Setup-${fallbackTag.replace(/^v/i, "")}.exe`;
  const downloadUrl = installer?.browser_download_url
    || `${RELEASE_DOWNLOAD_BASE}${encodeURIComponent(fallbackTag)}/${encodeURIComponent(fallbackName)}`;

  const installerName = installer?.name || fallbackName;
  const copyInstallerUrl = () => {
    void navigator.clipboard?.writeText(downloadUrl).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }).catch(() => undefined);
  };

  return (
    <>
      <section className="border-b border-foreground/10 bg-[linear-gradient(var(--card-border)_1px,transparent_1px),linear-gradient(90deg,var(--card-border)_1px,transparent_1px)] [background-size:40px_40px]">
        <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-28 sm:px-6 sm:pt-36 lg:px-8">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-md border border-foreground/10 bg-background px-3 py-1 font-mono text-[11px] text-foreground/70">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              Windows only · {loading ? "Loading release" : version !== "Latest release" ? version : fallbackTag}
            </span>
            <h1 className="mt-5 text-4xl font-bold tracking-[-0.03em] sm:text-5xl">Get the latest MCUSTOCK AI.</h1>
            <p className="mt-4 text-base leading-relaxed text-foreground/65">Download the current Windows installer from the latest official release. Run it to upgrade your existing installation and keep your workspace data. A Mac version is not available.</p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
              {loading ? (
                <div className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary/15 px-5 text-sm font-semibold text-primary"><LoaderCircle className="h-4 w-4 animate-spin" /> Checking latest version…</div>
              ) : (
                <a href={downloadUrl} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-[#06110f] transition-opacity hover:opacity-90">
                  <Download className="h-4 w-4" /> Download for Windows {installer ? <span className="text-[#06110f]/65">· {formatSize(installer.size)}</span> : null}
                </a>
              )}
              <a href={RELEASES_PAGE} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-foreground/15 bg-background px-5 text-sm font-semibold text-foreground/75 transition-colors hover:border-primary/40 hover:text-primary">Release notes <ExternalLink className="h-3.5 w-3.5" /></a>
            </div>

            <div className="mt-6 flex items-center justify-between gap-3 rounded-lg border border-foreground/10 bg-background p-2 pl-4">
              <span className="min-w-0 truncate font-mono text-xs text-primary">{installerName}</span>
              <button type="button" onClick={copyInstallerUrl} className="shrink-0 rounded-md border border-foreground/10 bg-foreground/[0.04] px-3 py-1.5 text-xs font-semibold text-foreground/75 hover:text-primary">{copied ? "Copied" : "Copy"}</button>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11px] text-foreground/50">
              {release?.published_at ? <span>Released {new Date(release.published_at).toLocaleDateString()}</span> : null}
              {!loading && !installer ? <span>Direct installer link for {fallbackTag}</span> : null}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold tracking-tight">Included Studios</h2>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Studio category">
            {STUDIO_CATEGORIES.map((item) => (
              <button key={item} type="button" role="tab" aria-selected={category === item} onClick={() => setCategory(item)} className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${category === item ? "border-primary/50 text-primary" : "border-foreground/10 text-foreground/60 hover:text-primary"}`}>{item}</button>
            ))}
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {STUDIOS.filter((studio) => category === "All" || studio.category === category).map((studio) => (
            <div key={studio.name} className="rounded-lg border border-foreground/10 bg-foreground/[0.03] px-4 py-3">
              <div className="text-sm font-semibold">{studio.name}</div>
              {studio.badge ? <div className="mt-1 font-mono text-[11px] text-foreground/50">{studio.badge}</div> : null}
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ["1", "Download", "Save the latest Windows setup file."],
            ["2", "Run setup", "Close MCUSTOCK AI if the installer asks."],
            ["3", "Open MCUSTOCK AI", "The installer upgrades the existing app."],
          ].map(([step, title, detail]) => (
            <div key={step} className="rounded-lg border border-foreground/10 bg-foreground/[0.03] p-5">
              <span className="font-mono text-[11px] font-bold text-primary">STEP {step}</span>
              <h3 className="mt-2 text-base font-bold">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-foreground/55">{detail}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
