export type LocalFontFaceInfo = {
  family: string;
  fullName: string;
  postscriptName: string;
  style: string;
};

export type LocalFontScanResult = {
  families: string[];
  status: "ready" | "unsupported" | "denied" | "empty" | "error";
};

declare global {
  interface Window {
    queryLocalFonts?: () => Promise<LocalFontFaceInfo[]>;
  }
}

/** Query only after a user opens a font picker; Chromium may ask for local-font permission. */
export async function scanLocalFontFamilies(): Promise<LocalFontScanResult> {
  if (typeof window === "undefined" || typeof window.queryLocalFonts !== "function") {
    return { families: [], status: "unsupported" };
  }

  try {
    const faces = await window.queryLocalFonts();
    const families = [...new Set(faces.map((font) => font.family.trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
    return { families, status: families.length ? "ready" : "empty" };
  } catch (error) {
    const name = error instanceof DOMException ? error.name : "";
    return { families: [], status: name === "NotAllowedError" ? "denied" : "error" };
  }
}
