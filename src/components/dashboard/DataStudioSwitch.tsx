"use client";

import { useRouter } from "next/navigation";
import SegmentedToggle from "@/components/ui/SegmentedToggle";

/** One name for the Trading + Map pair. Change it here and the nav, switcher and shortcuts follow. */
export const DATA_STUDIO_NAME = "Data Studio";

export type DataStudioView = "trading" | "map";

export const DATA_STUDIO_ROUTES: Record<DataStudioView, string> = {
  trading: "/dashboard/trading",
  map: "/dashboard/map-studio",
};

/** Switches between the Trading Studio and Map Studio routes without leaving the Data Studio section. */
export default function DataStudioSwitch({ current }: { current: DataStudioView }) {
  const router = useRouter();

  return (
    <SegmentedToggle<DataStudioView>
      options={[
        { id: "trading", label: "Trading" },
        { id: "map", label: "Map" },
      ]}
      value={current}
      onChange={(view) => {
        if (view !== current) router.push(DATA_STUDIO_ROUTES[view]);
      }}
      size="sm"
      ariaLabel={`${DATA_STUDIO_NAME} view`}
    />
  );
}
