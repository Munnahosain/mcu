import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const RELEASE_URL = "https://api.github.com/repos/Munnahosain/mcu/releases/latest";
const RELEASE_ASSET_BASE = "https://github.com/Munnahosain/mcu/releases/download/";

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
      return NextResponse.json({ error: "Latest release is not available." }, { status: 502 });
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
        browser_download_url: `${RELEASE_ASSET_BASE}${encodeURIComponent(release.tag_name!)}/${encodeURIComponent(asset.name!)}`,
      }));

    return NextResponse.json({
      tag_name: release.tag_name,
      name: release.name || "",
      html_url: releasePage.toString(),
      published_at: release.published_at || null,
      assets,
    }, { headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" } });
  } catch {
    return NextResponse.json({ error: "Could not check the latest release." }, { status: 502 });
  }
}
