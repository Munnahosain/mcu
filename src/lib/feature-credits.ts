import { ensureAccessToken } from "@/lib/auth";

export type FeatureCreditKey =
  | "three_d_generation"
  | "grid_generation"
  | "palette_generation"
  | "knit_generation"
  | "typebox_generation"
  | "bento_generation"
  | "ascii_generation"
  | "trading_generation"
  | "splitter_export"
  | "svg_motion"
  | "motion_generation"
  | "background_removal"
  | "map_studio"
  | "pattern_export"
  | "presentation_export"
  | "prompt_export";

/**
 * Identifies what is being downloaded, from whatever describes the design (not the file format).
 * The same identity within 24 hours is not charged again.
 */
export function itemId(...parts: unknown[]): string {
  const text = parts.map((part) => (typeof part === "string" ? part : JSON.stringify(part) ?? "")).join("\u0001");
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 0x01000193);
    b = Math.imul(b ^ code, 0x5bd1e995);
  }
  return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}-${text.length.toString(36)}`;
}

/** Takes one credit per new item before a download. Throws with a readable message if it cannot. */
export async function chargeDownload(feature: FeatureCreditKey, items: string[]): Promise<void> {
  const token = await ensureAccessToken();
  const response = await fetch("/api/account/credits", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ feature, items }),
    credentials: "include",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.success) {
    throw new Error(data.error || "Unable to use credits for this download.");
  }
  window.dispatchEvent(new CustomEvent("mcustock:credits-updated"));
}

/** For buttons without their own error display: shows the reason and returns false. */
export async function payForDownload(feature: FeatureCreditKey, items: string[]): Promise<boolean> {
  try {
    await chargeDownload(feature, items);
    return true;
  } catch (error) {
    window.alert(error instanceof Error ? error.message : "Unable to use credits for this download.");
    return false;
  }
}
