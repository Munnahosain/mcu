import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const RELEASE_URL = "https://api.github.com/repos/Munnahosain/mcu/releases/latest";
const RELEASE_ASSET_BASE = "https://github.com/Munnahosain/mcu/releases/download/";
const FALLBACK_TAG = "v0.1.17";
const FALLBACK_INSTALLER = "MCUSTOCK-AI-Setup-0.1.17.exe";

type GitHubRelease = {
  tag_name?: string;
  name?: string | null;
  html_url?: string;
  published_at?: string;
  assets?: Array<{ name?: string; size?: number; browser_download_url?: string }>;
};

export async function GET() {
  try {
    // Vercel IPs share GitHub's unauthenticated API limit. Use a server-only
    // token when configured, while keeping the response uncached so releases
    // uploaded moments apart are visible immediately.
    const headers: Record<string, string> = { Accept: "application/vnd.github+json" };
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const response = await fetch(RELEASE_URL, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      return NextResponse.json({
        tag_name: FALLBACK_TAG,
        name: FALLBACK_TAG,
        html_url: `https://github.com/Munnahosain/mcu/releases/tag/${FALLBACK_TAG}`,
        published_at: null,
        assets: [{
          name: FALLBACK_INSTALLER,
          size: 0,
          browser_download_url: `/api/releases/desktop/${encodeURIComponent(FALLBACK_INSTALLER)}`,
        }],
      }, { headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" } });
    }

    const release = (await response.json()) as GitHubRelease;
    const releasePage = release.html_url ? new URL(release.html_url) : null;
    if (!release.tag_name || releasePage?.hostname !== "github.com" || !releasePage.pathname.toLowerCase().startsWith("/munnahosain/mcu/releases/")) {
      return NextResponse.json({ error: "Latest release information was invalid." }, { status: 502 });
    }

    const assets = (release.assets || [])
      .filter((asset) => asset.name && /\.exe$/i.test(asset.name))
      .map((asset) => ({
        name: asset.name!,
        size: asset.size || 0,
        browser_download_url: `/api/releases/desktop/${encodeURIComponent(asset.name!)}`,
      }));

    return NextResponse.json({
      tag_name: release.tag_name,
      name: release.name || "",
      html_url: releasePage.toString(),
      published_at: release.published_at || null,
      assets,
    }, { headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" } });
  } catch {
    return NextResponse.json({
      tag_name: FALLBACK_TAG,
      name: FALLBACK_TAG,
      html_url: `https://github.com/Munnahosain/mcu/releases/tag/${FALLBACK_TAG}`,
      published_at: null,
      assets: [{
        name: FALLBACK_INSTALLER,
        size: 0,
        browser_download_url: `/api/releases/desktop/${encodeURIComponent(FALLBACK_INSTALLER)}`,
      }],
    }, { headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" } });
  }
}
