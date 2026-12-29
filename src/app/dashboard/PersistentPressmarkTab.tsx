"use client";

import { memo, useState } from "react";
import dynamic from "next/dynamic";
import { StudioLoadingState } from "@/components/studio/StudioWorkspace";

const PressmarkApp = dynamic(() => import("@/features/pressmark/PressmarkApp"), {
  ssr: false,
  loading: () => <StudioLoadingState title="Pressmark" />,
});

function PersistentPressmarkTab({ active }: { active: boolean }) {
  // Keep the studio mounted after the first visit, so uploads and the sheet survive a page change.
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  if (!visited && !active) return null;

  return (
    <div className={active ? "flex h-[calc(100dvh-var(--studio-chrome-top))] min-h-0 w-full min-w-0 flex-col overflow-hidden" : "hidden"}>
      <PressmarkApp />
    </div>
  );
}

export default memo(PersistentPressmarkTab);
