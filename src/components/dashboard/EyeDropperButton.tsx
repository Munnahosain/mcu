"use client";

type EyeDropperApi = { new (): { open: () => Promise<{ sRGBHex: string }> } };

/** Picks a colour from anywhere on screen. Hidden where the browser has no eyedropper. */
export function EyeDropperButton({ onPick }: { onPick: (hex: string) => void }) {
  if (typeof window === "undefined" || !("EyeDropper" in window)) return null;
  const pick = async () => {
    try { onPick((await new ((window as unknown as { EyeDropper: EyeDropperApi }).EyeDropper)().open()).sRGBHex); } catch { /* cancelled */ }
  };
  return <button type="button" className="studio-hbtn !px-1.5 !py-0.5 !text-[12px]" onClick={pick} aria-label="Pick colour from screen">Pick</button>;
}

