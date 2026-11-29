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
    const response = await fetch(RELEASE_URL, {
      headers: { Accept: "application/vnd.github+json" },
      next: { revalidate: 120 },
    });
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
    });
  } catch {
    return NextResponse.json({ error: "Could not check the latest release." }, { status: 502 });
  }
}
