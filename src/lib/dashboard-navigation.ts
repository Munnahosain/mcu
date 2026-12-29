import type { IconName, IconPalette } from "@/components/ui/Icon";

export type DashboardFeature = {
  name: string;
  href: string;
  icon: IconName;
  color: IconPalette;
  preview?: "motion" | "shader" | "data";
};

export type DashboardNavigationItem = DashboardFeature & {
  type: "link";
} | {
  type: "group";
  id: string;
  name: string;
  href: string;
  icon: IconName;
  color: IconPalette;
  children: DashboardFeature[];
};
export type DashboardNavigationGroup = Extract<DashboardNavigationItem, { type: "group" }>;

export const DASHBOARD_NAVIGATION: DashboardNavigationItem[] = [
  { type: "link", name: "Overview", href: "/dashboard", icon: "layout-dashboard", color: "teal" },
  { type: "link", name: "Metadata", href: "/dashboard/generator", icon: "sparkles", color: "purple" },
  {
    type: "group", id: "design", name: "Design Zone", href: "/dashboard/workspaces/design", icon: "palette", color: "purple",
    children: [
      { name: "3D Icon Studio", href: "/dashboard/3d-icon-studio", icon: "box", color: "orange" },
      { name: "BG Remover", href: "/dashboard/bg-remover", icon: "eraser", color: "red" },
      { name: "Bento", href: "/dashboard/bento", icon: "layout-dashboard", color: "purple" },
      { name: "Grid", href: "/dashboard/grid-generator", icon: "grid3-x3", color: "pink" },
      { name: "Palette", href: "/dashboard/palette", icon: "pipette", color: "purple" },
      { name: "KnitCraft", href: "/dashboard/knit-studio", icon: "grid", color: "teal" },
      { name: "Typebox", href: "/dashboard/typebox", icon: "type", color: "pink" },
      { name: "Raster Lab", href: "/dashboard/ascii", icon: "binary", color: "yellow" },
      { name: "Aura Forge", href: "/dashboard/aura-forge", icon: "palette", color: "purple" },
      { name: "Pressmark", href: "/dashboard/pressmark", icon: "layers3", color: "orange" },
    ],
  },
  {
    type: "group", id: "motion", name: "Motion Zone", href: "/dashboard/workspaces/motion", icon: "clapperboard", color: "pink",
    children: [
      { name: "Motion Studio", href: "/dashboard/svg-motion", icon: "film", color: "pink", preview: "motion" },
      { name: "Shader Studio", href: "/dashboard/shader-studio", icon: "layers3", color: "purple", preview: "shader" },
      { name: "Kinetic FX", href: "/dashboard/kinetic-fx", icon: "sparkles", color: "blue" },
      { name: "Data Studio", href: "/dashboard/map-studio", icon: "map-pin", color: "green", preview: "data" },
    ],
  },
  { type: "link", name: "System Care", href: "/dashboard/cleanup", icon: "shield-check", color: "green" },
  { type: "link", name: "Events", href: "/dashboard/events", icon: "calendar", color: "blue" },
  { type: "link", name: "Analytics", href: "/dashboard/analytics", icon: "bar-chart3", color: "teal" },
  { type: "link", name: "History & Downloads", href: "/dashboard/downloads", icon: "history", color: "green" },
];

export const DASHBOARD_RAIL_LINKS = DASHBOARD_NAVIGATION;

export const DASHBOARD_COMMAND_LINKS: DashboardFeature[] = [
  ...DASHBOARD_NAVIGATION.flatMap((item) =>
  item.type === "group"
    ? [{ name: item.name, href: item.href, icon: item.icon, color: item.color }, ...item.children]
    : [item]
  ),
  { name: "Settings", href: "/dashboard/settings", icon: "settings", color: "purple" },
  { name: "Billing & Usage", href: "/dashboard/billing", icon: "credit-card", color: "green" },
];

export function findDashboardGroup(id: string): DashboardNavigationGroup | null {
  return DASHBOARD_NAVIGATION.find((item): item is DashboardNavigationGroup => item.type === "group" && item.id === id) ?? null;
}

/** The group whose page lists this tool, if any. */
export function findParentGroup(pathname: string | null) {
  if (!pathname) return null;
  return DASHBOARD_NAVIGATION.find((item): item is DashboardNavigationGroup =>
    item.type === "group" && item.children.some((child) => pathname === child.href || pathname.startsWith(`${child.href}/`))) ?? null;
}

export function isNavigationItemActive(pathname: string | null, item: DashboardNavigationItem) {
  if (!pathname) return false;
  if (pathname === item.href || pathname.startsWith(`${item.href}/`)) return true;
  if (item.type !== "group") return false;
  return item.children.some((child) => pathname === child.href || pathname.startsWith(`${child.href}/`));
}
