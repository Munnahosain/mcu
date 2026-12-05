"use client";

import dynamic from "next/dynamic";
import FeaturePageGate from "@/components/dashboard/FeaturePageGate";

const BentoBuilder = dynamic(
  () => import("@/components/dashboard/BentoBuilder"),
  { ssr: false }
);

export default function PersistentBentoTab({ active }: { active: boolean }) {
  if (!active) return null;

  return (
    <div className="h-full min-h-0 w-full">
      <FeaturePageGate active={active} feature="Bento Studio" keys={["bento_generation"]}>
        <BentoBuilder active={active} />
      </FeaturePageGate>
    </div>
  );
}
