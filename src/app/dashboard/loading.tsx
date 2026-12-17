"use client";

import { usePathname } from "next/navigation";

// These studios stay mounted by the layout and show their own loader.
const OWN_LOADER = new Set(["/dashboard/map-studio", "/dashboard/bento", "/dashboard/trading", "/dashboard/typebox"]);

// Shown at once while the next dashboard page loads, so a click on the left rail never looks frozen.
export default function DashboardLoading() {
  const pathname = usePathname();
  if (OWN_LOADER.has(pathname ?? "")) return null;
  return (
    <div role="status" aria-label="Loading" className="flex min-h-[60vh] w-full items-center justify-center">
      <span aria-hidden="true" className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--s-outline-variant)] border-t-[var(--primary)]" />
    </div>
  );
}
