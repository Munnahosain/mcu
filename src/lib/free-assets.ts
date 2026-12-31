export const ASSET_KINDS = ["photo", "video", "vector", "audio", "model"] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

export type FreeAsset = {
  id: string;
  source: string;
  sourceName: string;
  kind: AssetKind;
  title: string;
  creator?: string;
  creatorUrl?: string;
  thumb?: string;
  preview: string;
  /** Missing when the files are picked on the source's own page. */
  download?: string;
  page: string;
  license: string;
  licenseUrl?: string;
  needsCredit: boolean;
  width?: number;
  height?: number;
  duration?: number;
};

export type SourceState = { id: string; name: string; status: "ok" | "error" | "nokey"; count: number };

export const creditLine = (asset: FreeAsset) =>
  `"${asset.title}"${asset.creator ? ` by ${asset.creator}` : ""} (${asset.license}) via ${asset.sourceName}: ${asset.page}`;
