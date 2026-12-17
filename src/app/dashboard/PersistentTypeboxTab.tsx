"use client";

import { memo, useState } from "react";
import dynamic from "next/dynamic";
import { StudioActiveContext, StudioLoadingState } from "@/components/studio/StudioWorkspace";

const TypeboxEditor = dynamic(
  () => import("@/components/dashboard/TypeboxEditor"),
  { ssr: false, loading: () => <StudioLoadingState title="Typebox" /> }
);

function PersistentTypeboxTab({ active }: { active: boolean }) {
  // Keep the studio mounted after the first visit so switching back is instant and state survives.
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  if (!visited && !active) return null;

  return (
    <div className={active ? "min-h-full w-full" : "hidden"}>
      <StudioActiveContext.Provider value={active}>
          <TypeboxEditor />
        </StudioActiveContext.Provider>
    </div>
  );
}

// The shell re-renders on every hover and route change; a hidden studio must not re-render with it.
export default memo(PersistentTypeboxTab);
