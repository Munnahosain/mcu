"use client";

import dynamic from "next/dynamic";
import FeaturePageGate from "@/components/dashboard/FeaturePageGate";
import { StudioActiveContext, StudioLoadingState } from "@/components/studio/StudioWorkspace";

const TypeboxStudio = dynamic(
  () => import("@/components/dashboard/TypeboxStudio"),
  { ssr: false, loading: () => <StudioLoadingState title="Typebox Studio" /> }
);

export default function PersistentTypeboxTab({ active }: { active: boolean }) {
  if (!active) return null;

  return (
    <div className="min-h-full w-full">
      <FeaturePageGate active={active} feature="Typebox" keys={["typebox_generation"]}>
        <StudioActiveContext.Provider value={active}>
          <TypeboxStudio />
        </StudioActiveContext.Provider>
      </FeaturePageGate>
    </div>
  );
}
