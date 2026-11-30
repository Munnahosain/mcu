import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const RELEASE_URL = "https://api.github.com/repos/Munnahosain/mcu/releases/latest";
const RELEASE_ASSET_PREFIX = "https://github.com/Munnahosain/mcu/releases/download/";

type GitHubRelease = {
  tag_name?: string;
  name?: string | null;
  html_url?: string;
  published_at?: string;
  assets?: Array<{ name?: string; size?: number; browser_download_url?: string }>;
};

export async function GET() {
  try {
    // Unauthenticated GitHub calls share a 60/hour limit per Vercel IP. When a background
    // revalidation hits that limit, the old cached release (with no installer) is served
    // indefinitely, so we skip the data cache and use a token when one is configured.
    const headers: Record<string, string> = { Accept: "application/vnd.github+json" };
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const response = await fetch(RELEASE_URL, { headers, cache: "no-store" });
    if (!response.ok) {
      return NextResponse.json({ error: "Latest release is not available." }, { status: 502 });
    }

    const release = (await response.json()) as GitHubRelease;
    if (!release.tag_name || !release.html_url?.startsWith("https://github.com/Munnahosain/mcu/releases/")) {
      return NextResponse.json({ error: "Latest release information was invalid." }, { status: 502 });
    }

    const assets = (release.assets || [])
      .filter((asset) => asset.name && /\.exe$/i.test(asset.name))
      .filter((asset) => asset.browser_download_url?.startsWith(RELEASE_ASSET_PREFIX))
      .map((asset) => ({ name: asset.name, size: asset.size || 0, browser_download_url: asset.browser_download_url }));

    return NextResponse.json({
      tag_name: release.tag_name,
      name: release.name || "",
      html_url: release.html_url,
      published_at: release.published_at || null,
      assets,
    }, {
      // Short CDN cache keeps GitHub calls low without holding a stale release for long.
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60" },
    });
  } catch {
    return NextResponse.json({ error: "Could not check the latest release." }, { status: 502 });
  }
}
