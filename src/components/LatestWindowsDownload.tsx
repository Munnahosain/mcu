"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Download, ExternalLink, LoaderCircle, ShieldCheck } from "@/components/ui/icon-compat";

const RELEASES_PAGE = "https://github.com/Munnahosain/mcu/releases/latest";
const RELEASE_DOWNLOAD_BASE = "https://github.com/Munnahosain/mcu/releases/download/";
const CURRENT_RELEASE_TAG = "v0.1.2";

type Release = {
  tag_name: string;
  name?: string;
  html_url: string;
  published_at?: string;
  assets: Array<{ name: string; size: number; browser_download_url: string }>;
};

function formatSize(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(0)} MB`;
}

export default function LatestWindowsDownload() {
  const [release, setRelease] = useState<Release | null>(null);
  const [loading, setLoading] = useState(true);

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

  return (
    <section className="mx-auto w-full max-w-5xl px-4 pb-24 pt-16 sm:px-6 sm:pt-24 lg:px-8">
      <div className="relative overflow-hidden rounded-[2rem] border border-primary/20 bg-background/75 p-7 shadow-[0_30px_100px_rgba(7,27,23,.16)] backdrop-blur-2xl sm:p-12">
        <div className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(16,185,129,.18),transparent_70%)] blur-2xl" />
        <div className="relative max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary"><ShieldCheck className="h-4 w-4" /> Windows only · macOS not available</div>
          <h1 className="mt-6 text-4xl font-black tracking-[-0.045em] sm:text-6xl">Get the latest <span className="text-primary">MCUSTOCK AI.</span></h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-foreground/65 sm:text-lg">Download the current Windows installer from the latest official release. Run it to upgrade your existing installation and keep your workspace data.</p>
          <p className="mt-4 inline-flex rounded-xl border border-foreground/10 bg-foreground/[0.03] px-4 py-3 text-sm font-medium text-foreground/65">This app download is for Windows PCs only. A Mac version is not available.</p>

          <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
            {loading ? (
              <div className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary/15 px-6 text-sm font-bold text-primary"><LoaderCircle className="h-4 w-4 animate-spin" /> Checking latest version…</div>
            ) : (
              <a href={downloadUrl} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-[#06110f] shadow-[0_10px_30px_rgba(16,185,129,.24)] transition-transform hover:-translate-y-0.5 active:translate-y-0">
                <Download className="h-4 w-4" /> Download for Windows {installer ? <span className="text-[#06110f]/65">· {formatSize(installer.size)}</span> : null}
              </a>
            )}
            <a href={RELEASES_PAGE} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-foreground/15 bg-foreground/[0.03] px-5 text-sm font-semibold text-foreground/75 transition-colors hover:border-primary/40 hover:text-primary">Release notes <ExternalLink className="h-3.5 w-3.5" /></a>
          </div>

          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-xs font-semibold text-foreground/55">
            <span className="inline-flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary" />{loading ? "Loading release details" : version !== "Latest release" ? version : `Windows installer · ${fallbackTag}`}</span>
            {release?.published_at ? <span>Released {new Date(release.published_at).toLocaleDateString()}</span> : null}
          </div>
          {!loading && !installer ? <p className="mt-5 max-w-xl text-xs leading-relaxed text-foreground/50">The download button uses the direct Windows installer link for {fallbackTag}.</p> : null}
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {[
          ["1", "Download", "Save the latest Windows setup file."],
          ["2", "Run setup", "Close MCUSTOCK AI if the installer asks."],
          ["3", "Open MCUSTOCK AI", "The installer upgrades the existing app."],
        ].map(([step, title, detail]) => (
          <div key={step} className="rounded-2xl border border-foreground/10 bg-background/55 p-5">
            <span className="text-xs font-black text-primary">STEP {step}</span>
            <h2 className="mt-2 text-base font-bold">{title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-foreground/55">{detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
