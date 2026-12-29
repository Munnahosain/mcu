import { notFound, redirect } from "next/navigation";
import { DASHBOARD_NAVIGATION, findDashboardGroup } from "@/lib/dashboard-navigation";
import { StudioTopbarBadge } from "@/components/studio/StudioSlots";
import ZoneCarousel from "./ZoneCarousel";

export function generateStaticParams() {
  return DASHBOARD_NAVIGATION.flatMap((item) => item.type === "group" ? [{ group: item.id }] : []);
}

export default async function DashboardWorkspaceOverview({ params }: { params: Promise<{ group: string }> }) {
  const { group: groupId } = await params;
  if (groupId === "care") redirect("/dashboard/cleanup");
  const group = findDashboardGroup(groupId);
  if (!group) notFound();
  return (
    <div className="flex h-[calc(100dvh-var(--studio-chrome-top))] min-h-[500px] max-lg:h-[calc(100dvh-var(--studio-chrome-top)-52px)] w-full flex-col bg-[var(--s-surface-lowest)]">
      <StudioTopbarBadge><span className="studio-chip">{group.children.length} tools</span></StudioTopbarBadge>
      <ZoneCarousel key={group.id} group={group} />
    </div>
  );
}
