"use client";

import { memo, useState } from "react";
import { Layers } from "@/components/ui/icon-compat";
import EmbeddedStudio from "@/components/EmbeddedStudio";
import DataStudioSwitch from "@/components/dashboard/DataStudioSwitch";
import { StudioTopbarBadge } from "@/components/studio/StudioSlots";

// Map Studio web build lives in public/map-studio (built with base path /map-studio/).
// Set NEXT_PUBLIC_MAP_STUDIO_URL to host the folder elsewhere (address ending in index.html).
const STUDIO_URL = process.env.NEXT_PUBLIC_MAP_STUDIO_URL || "/map-studio/index.html";

function PersistentMapStudioTab({ active }: { active: boolean }) {
  // The embedded app is heavy, so it stays mounted after the first visit instead of reloading on every tab switch.
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  if (!visited && !active) return null;

  return (
    <div className={active ? "flex min-h-0 w-full min-w-0 flex-1 flex-col" : "hidden"}>
      {active ? (
        <StudioTopbarBadge>
          <DataStudioSwitch current="map" />
        </StudioTopbarBadge>
      ) : null}
      <EmbeddedStudio
        title="Map Studio"
        url={STUDIO_URL}
        icon={<Layers className="h-5 w-5" />}
        syncTheme
        chargeFeature="map_studio"
        installHint={
          <>
            Copy the Map Studio build (the <code>dist</code> folder, built with base path <code>/map-studio/</code>) into{" "}
            <code>public/map-studio</code>.
          </>
        }
      />
    </div>
  );
}

// The shell re-renders on every hover and route change; a hidden studio must not re-render with it.
export default memo(PersistentMapStudioTab);
