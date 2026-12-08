"use client";

import { useRouter } from "next/navigation";
import SegmentedToggle from "@/components/ui/SegmentedToggle";

/** One name for the Trading + Map pair. Change it here and the nav, switcher and shortcuts follow. */
export const DATA_STUDIO_NAME = "Data Studio";

export type DataStudioView = "map" | "trading";

export const DATA_STUDIO_ROUTES: Record<DataStudioView, string> = {
  map: "/dashboard/map-studio",
  trading: "/dashboard/trading",
};

/** Switches between the Trading Studio and Map Studio routes without leaving the Data Studio section. */
export default function DataStudioSwitch({ current }: { current: DataStudioView }) {
  const router = useRouter();

  return (
    <SegmentedToggle<DataStudioView>
      options={[
        { id: "map", label: "Map" },
        { id: "trading", label: "Trading" },
      ]}
      value={current}
      onChange={(view) => {
        if (view !== current) router.push(DATA_STUDIO_ROUTES[view], { scroll: false });
      }}
      size="sm"
      ariaLabel={`${DATA_STUDIO_NAME} view`}
    />
  );
}
