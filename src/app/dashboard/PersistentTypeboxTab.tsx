"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { StudioActiveContext, StudioLoadingState } from "@/components/studio/StudioWorkspace";

const TypeboxStudio = dynamic(
  () => import("@/components/dashboard/TypeboxStudio"),
  { ssr: false, loading: () => <StudioLoadingState title="Typebox Studio" /> }
);

export default function PersistentTypeboxTab({ active }: { active: boolean }) {
  // Keep the studio mounted after the first visit so switching back is instant and state survives.
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  if (!visited && !active) return null;

  return (
    <div className={active ? "min-h-full w-full" : "hidden"}>
      <StudioActiveContext.Provider value={active}>
          <TypeboxStudio />
        </StudioActiveContext.Provider>
    </div>
  );
}
