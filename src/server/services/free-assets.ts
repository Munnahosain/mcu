/**
 * One search across libraries that allow it through their own API, keeping only material that may be
 * used commercially. Each provider maps its answer to `FreeAsset`; one failing never fails the rest.
 */
import type { AssetKind, FreeAsset, SourceState } from "@/lib/free-assets";

const AGENT = "MCUSTOCK-AI/1.0 (https://github.com/Munnahosain/mcu; free asset search)";
const PER_SOURCE = 20;

export type Query = { q: string; kind: AssetKind; page: number; credit: boolean };
type Provider = {
  id: string;
  name: string;
  kinds: AssetKind[];
  /** Environment variable holding the key, when the library needs one. */
  keyName?: string;
  search: (query: Query, key: string) => Promise<FreeAsset[]>;
};

async function getJson<T>(url: string, init: RequestInit & { revalidate?: number } = {}): Promise<T> {
  const { revalidate = 3600, headers, ...rest } = init;
  const response = await fetch(url, { ...rest, headers: { "User-Agent": AGENT, ...headers }, signal: AbortSignal.timeout(9000), next: { revalidate } } as RequestInit);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json() as Promise<T>;
}

const plain = (html = "") => html.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const https = (url?: string) => (url?.startsWith("https://") ? url : undefined);

/* ---------------- Openverse: images and audio gathered from many collections ---------------- */

type OpenverseItem = { id: string; title?: string; creator?: string; creator_url?: string; url: string; thumbnail?: string; license: string; license_version?: string; license_url?: string; foreign_landing_url?: string; width?: number; height?: number; duration?: number; source?: string };

const openverse: Provider = {
  id: "openverse",
  name: "Openverse",
  kinds: ["photo", "vector", "audio"],
  async search({ q, kind, page, credit }) {
    const params = new URLSearchParams({ q, page: String(page), page_size: String(PER_SOURCE), license: credit ? "cc0,pdm,by" : "cc0,pdm", mature: "false" });
    if (kind !== "audio") params.set("category", kind === "vector" ? "illustration,digitized_artwork" : "photograph");
    const data = await getJson<{ results?: OpenverseItem[] }>(`https://api.openverse.org/v1/${kind === "audio" ? "audio" : "images"}/?${params}`);
    return (data.results ?? []).flatMap((item) => {
      const file = https(item.url);
      if (!file) return [];
      const license = item.license === "cc0" ? "CC0" : item.license === "pdm" ? "Public domain" : `CC ${item.license.toUpperCase()} ${item.license_version ?? ""}`.trim();
      return [{
        id: `openverse-${item.id}`, source: "openverse", sourceName: item.source ? `Openverse · ${item.source}` : "Openverse", kind,
        title: item.title || "Untitled", creator: item.creator, creatorUrl: https(item.creator_url),
        thumb: kind === "audio" ? undefined : https(item.thumbnail) ?? file, preview: file, download: file,
        page: https(item.foreign_landing_url) ?? file, license, licenseUrl: https(item.license_url), needsCredit: item.license === "by",
        width: item.width, height: item.height, duration: item.duration ? item.duration / 1000 : undefined,
      } satisfies FreeAsset];
    });
  },
};

/* ---------------- Wikimedia Commons: video ---------------- */

type CommonsPage = { pageid: number; index?: number; title: string; imageinfo?: { url: string; thumburl?: string; descriptionurl: string; width?: number; height?: number; duration?: number; extmetadata?: Record<string, { value?: string }> }[] };

const commons: Provider = {
  id: "commons",
  name: "Wikimedia Commons",
  kinds: ["video"],
  async search({ q, page, credit }) {
    const params = new URLSearchParams({ action: "query", format: "json", generator: "search", gsrsearch: `filetype:video ${q}`, gsrnamespace: "6", gsrlimit: String(PER_SOURCE), gsroffset: String((page - 1) * PER_SOURCE), prop: "imageinfo", iiprop: "url|size|extmetadata", iiurlwidth: "480" });
    const data = await getJson<{ query?: { pages?: Record<string, CommonsPage> } }>(`https://commons.wikimedia.org/w/api.php?${params}`);
    return Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).flatMap((entry) => {
      const info = entry.imageinfo?.[0];
      const license = plain(info?.extmetadata?.LicenseShortName?.value);
      // Share-alike and anything unclear stays out.
      const free = /^(cc0|public domain|pd\b)/i.test(license);
      const byOnly = /^cc by \d/i.test(license);
      if (!info || !(free || (credit && byOnly))) return [];
      return [{
        id: `commons-${entry.pageid}`, source: "commons", sourceName: "Wikimedia Commons", kind: "video",
        title: entry.title.replace(/^File:/, "").replace(/\.\w+$/, ""), creator: plain(info.extmetadata?.Artist?.value) || undefined,
        thumb: https(info.thumburl), preview: info.url, download: info.url, page: info.descriptionurl, license,
        licenseUrl: https(info.extmetadata?.LicenseUrl?.value), needsCredit: byOnly, width: info.width, height: info.height, duration: info.duration,
      } satisfies FreeAsset];
    });
  },
};

/* ---------------- Pixabay: photos, illustrations, video ---------------- */

type PixabayImage = { id: number; pageURL: string; tags: string; user: string; user_id: number; previewURL: string; webformatURL: string; largeImageURL: string; imageWidth: number; imageHeight: number };
type PixabayVideo = { id: number; pageURL: string; tags: string; user: string; duration: number; videos: Record<"large" | "medium" | "small" | "tiny", { url: string; width: number; height: number; thumbnail?: string }> };
const PIXABAY_LICENSE = "https://pixabay.com/service/license-summary/";

const pixabay: Provider = {
  id: "pixabay",
  name: "Pixabay",
  kinds: ["photo", "vector", "video"],
  keyName: "PIXABAY_API_KEY",
  async search({ q, kind, page }, key) {
    const params = new URLSearchParams({ key, q: q.slice(0, 100), page: String(page), per_page: String(PER_SOURCE), safesearch: "true" });
    // Their terms ask for answers to be cached for a day.
    const revalidate = 86400;
    const base = { source: "pixabay", sourceName: "Pixabay", license: "Pixabay License", licenseUrl: PIXABAY_LICENSE, needsCredit: false };
    if (kind === "video") {
      const data = await getJson<{ hits?: PixabayVideo[] }>(`https://pixabay.com/api/videos/?${params}`, { revalidate });
      return (data.hits ?? []).map((hit) => {
        const best = hit.videos.large?.url ? hit.videos.large : hit.videos.medium;
        return { ...base, id: `pixabay-v${hit.id}`, kind, title: hit.tags, creator: hit.user, thumb: hit.videos.tiny?.thumbnail, preview: hit.videos.tiny.url, download: best.url, page: hit.pageURL, width: best.width, height: best.height, duration: hit.duration };
      });
    }
    params.set("image_type", kind === "vector" ? "vector" : "photo");
    const data = await getJson<{ hits?: PixabayImage[] }>(`https://pixabay.com/api/?${params}`, { revalidate });
    return (data.hits ?? []).map((hit) => ({ ...base, id: `pixabay-${hit.id}`, kind, title: hit.tags, creator: hit.user, thumb: hit.webformatURL, preview: hit.largeImageURL, download: hit.largeImageURL, page: hit.pageURL, width: hit.imageWidth, height: hit.imageHeight }));
  },
};

/* ---------------- Pexels: photos, video ---------------- */

type PexelsPhoto = { id: number; url: string; alt?: string; photographer: string; photographer_url: string; width: number; height: number; src: { original: string; large: string; large2x: string } };
type PexelsVideo = { id: number; url: string; image: string; duration: number; user: { name: string; url: string }; video_files: { link: string; width?: number; height?: number; file_type: string }[] };
const PEXELS_LICENSE = "https://www.pexels.com/license/";

const pexels: Provider = {
  id: "pexels",
  name: "Pexels",
  kinds: ["photo", "video"],
  keyName: "PEXELS_API_KEY",
  async search({ q, kind, page }, key) {
    const params = new URLSearchParams({ query: q, page: String(page), per_page: String(PER_SOURCE) });
    const init = { headers: { Authorization: key }, revalidate: 86400 };
    const base = { source: "pexels", sourceName: "Pexels", license: "Pexels License", licenseUrl: PEXELS_LICENSE, needsCredit: false };
    if (kind === "video") {
      const data = await getJson<{ videos?: PexelsVideo[] }>(`https://api.pexels.com/v1/videos/search?${params}`, init);
      return (data.videos ?? []).flatMap((video) => {
        const files = video.video_files.filter((file) => file.file_type === "video/mp4").sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
        const best = files[files.length - 1];
        if (!best) return [];
        return [{ ...base, id: `pexels-v${video.id}`, kind, title: `Video by ${video.user.name}`, creator: video.user.name, creatorUrl: video.user.url, thumb: video.image, preview: files[0].link, download: best.link, page: video.url, width: best.width, height: best.height, duration: video.duration }];
      });
    }
    const data = await getJson<{ photos?: PexelsPhoto[] }>(`https://api.pexels.com/v1/search?${params}`, init);
    return (data.photos ?? []).map((photo) => ({ ...base, id: `pexels-${photo.id}`, kind, title: photo.alt || "Photo", creator: photo.photographer, creatorUrl: photo.photographer_url, thumb: photo.src.large, preview: photo.src.large2x, download: photo.src.original, page: photo.url, width: photo.width, height: photo.height }));
  },
};

/* ---------------- Poly Haven: 3D models, textures, HDRIs ---------------- */

type PolyAsset = { name: string; type: number; tags?: string[]; categories?: string[]; authors?: Record<string, string>; download_count?: number };

const polyhaven: Provider = {
  id: "polyhaven",
  name: "Poly Haven",
  kinds: ["model"],
  async search({ q, page }) {
    // There is no search address: the whole list is fetched (and cached) and matched here.
    const all = await getJson<Record<string, PolyAsset>>("https://api.polyhaven.com/assets?t=all", { revalidate: 86400 });
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return Object.entries(all)
      .filter(([id, asset]) => {
        const text = `${id} ${asset.name} ${(asset.tags ?? []).join(" ")} ${(asset.categories ?? []).join(" ")}`.toLowerCase();
        return words.every((word) => text.includes(word));
      })
      .sort((a, b) => (b[1].download_count ?? 0) - (a[1].download_count ?? 0))
      .slice((page - 1) * PER_SOURCE, page * PER_SOURCE)
      .map(([id, asset]) => ({
        id: `polyhaven-${id}`, source: "polyhaven", sourceName: "Poly Haven", kind: "model" as const, title: asset.name,
        creator: Object.keys(asset.authors ?? {}).join(", ") || undefined,
        thumb: `https://cdn.polyhaven.com/asset_img/thumbs/${encodeURIComponent(id)}.png?height=360`,
        preview: `https://cdn.polyhaven.com/asset_img/thumbs/${encodeURIComponent(id)}.png?height=760`,
        // Models and textures are sets of files, chosen on their own page.
        page: `https://polyhaven.com/a/${encodeURIComponent(id)}`, license: "CC0", licenseUrl: "https://polyhaven.com/license", needsCredit: false,
      }));
  },
};

const PROVIDERS = [openverse, pixabay, pexels, commons, polyhaven];

/** One from each in turn, so no library fills the first screen by itself. */
export function interleave<T>(lists: T[][]): T[] {
  const out: T[] = [];
  for (let i = 0; lists.some((list) => i < list.length); i++) for (const list of lists) if (i < list.length) out.push(list[i]);
  return out;
}

export async function searchFreeAssets(query: Query) {
  const sources: SourceState[] = [];
  const lists = await Promise.all(PROVIDERS.filter((p) => p.kinds.includes(query.kind)).map(async (provider) => {
    const key = provider.keyName ? process.env[provider.keyName]?.trim() ?? "" : "";
    const state: SourceState = { id: provider.id, name: provider.name, status: "ok", count: 0 };
    sources.push(state);
    if (provider.keyName && !key) { state.status = "nokey"; return []; }
    try {
      const found = await provider.search(query, key);
      state.count = found.length;
      return found;
    } catch (error) {
      // The message can carry the request address, and with it a key: log the reason only.
      console.warn(`[free-assets] ${provider.id}: ${error instanceof Error ? error.message.slice(0, 80) : "failed"}`);
      state.status = "error";
      return [];
    }
  }));
  return { results: interleave<FreeAsset>(lists), sources, hasMore: lists.some((list) => list.length >= PER_SOURCE * 0.75) };
}
