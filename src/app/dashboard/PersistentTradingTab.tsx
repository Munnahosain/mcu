"use client";

import dynamic from "next/dynamic";
import FeaturePageGate from "@/components/dashboard/FeaturePageGate";
import { StudioActiveContext, StudioLoadingState } from "@/components/studio/StudioWorkspace";

const TradingStudio = dynamic(
  () => import("@/components/dashboard/TradingStudio"),
  { ssr: false, loading: () => <StudioLoadingState title="Trading Studio" /> }
);

export default function PersistentTradingTab({ active }: { active: boolean }) {
  if (!active) return null;

  return (
    <div className="min-h-full w-full">
      <FeaturePageGate active={active} feature="Trading Studio" keys={["trading_generation"]}>
        <StudioActiveContext.Provider value={active}>
          <TradingStudio active={active} />
        </StudioActiveContext.Provider>
      </FeaturePageGate>
    </div>
  );
}
