"use client";

import { useMemo, useState } from "react";
import ThemedSelect from "@/components/ui/ThemedSelect";
import { scanLocalFontFamilies } from "@/lib/local-fonts";

type FontOption = { value: string; label: string };

type LocalFontPickerProps = {
  value: string;
  onChange: (value: string) => void;
  builtInOptions: FontOption[];
  ariaLabel?: string;
  className?: string;
};

export default function LocalFontPicker({
  value,
  onChange,
  builtInOptions,
  ariaLabel = "Font family",
  className,
}: LocalFontPickerProps) {
  const [localFonts, setLocalFonts] = useState<string[]>([]);
  const [scanState, setScanState] = useState<"idle" | "scanning" | "ready" | "unsupported" | "denied" | "empty" | "error">("idle");

  const options = useMemo(() => {
    const merged = new Map<string, FontOption>();
    for (const option of builtInOptions) merged.set(option.value, option);
    for (const family of localFonts) {
      if (!merged.has(family)) merged.set(family, { value: family, label: family });
    }
    if (value && !merged.has(value)) merged.set(value, { value, label: value });
    return [...merged.values()];
  }, [builtInOptions, localFonts, value]);

  const scanFonts = async () => {
    setScanState("scanning");
    const result = await scanLocalFontFamilies();
    setLocalFonts(result.families);
    setScanState(result.status);
  };

  const message = scanState === "scanning"
    ? "Scanning fonts installed on this computer…"
    : scanState === "unsupported"
      ? "Installed font scanning needs the Windows app or a supported desktop Chromium browser."
      : scanState === "denied"
        ? "Font access was denied. Allow local font access in this site’s browser permissions, then reopen this list."
        : scanState === "empty"
          ? "No installed fonts were returned. Built-in font choices are still available."
          : scanState === "error"
            ? "Could not read installed fonts. Check local-font permission and try opening this list again."
            : scanState === "ready"
              ? `${localFonts.length} installed font families found. Reopen this list after adding fonts to refresh it.`
              : undefined;

  return (
    <ThemedSelect
      value={value}
      options={options}
      onChange={onChange}
      ariaLabel={ariaLabel}
      className={className}
      searchable
      optionFontFamily
      menuMessage={message}
      onOpen={() => { void scanFonts(); }}
    />
  );
}
