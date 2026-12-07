"use client";

import { Layers } from "@/components/ui/icon-compat";
import EmbeddedStudio from "@/components/EmbeddedStudio";
import DataStudioSwitch from "@/components/dashboard/DataStudioSwitch";

// Map Studio web build lives in public/map-studio (built with base path /map-studio/).
// Set NEXT_PUBLIC_MAP_STUDIO_URL to host the folder elsewhere (address ending in index.html).
const STUDIO_URL = process.env.NEXT_PUBLIC_MAP_STUDIO_URL || "/map-studio/index.html";

export default function MapStudioPage() {
  return (
    <EmbeddedStudio
      title="Map Studio"
      url={STUDIO_URL}
      icon={<Layers className="h-5 w-5" />}
      syncTheme={false}
      header={
        <div className="flex h-11 shrink-0 items-center border-b border-[var(--card-border)] bg-[var(--main-bg)] px-3">
          <DataStudioSwitch current="map" />
        </div>
      }
      installHint={
        <>
          Copy the Map Studio build (the <code>dist</code> folder, built with base path <code>/map-studio/</code>) into{" "}
          <code>public/map-studio</code>.
        </>
      }
    />
  );
}
