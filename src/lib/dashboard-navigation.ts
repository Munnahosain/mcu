import type { IconName, IconPalette } from "@/components/ui/Icon";

export type DashboardFeature = {
  name: string;
  href: string;
  icon: IconName;
  color: IconPalette;
  preview?: "motion" | "shader" | "data" | "cleanup-temp" | "cleanup-browser" | "cleanup-app" | "storage" | "large" | "duplicates" | "startup" | "security" | "maintenance" | "system-status" | "smart-scan" | "downloads" | "applications" | "history" | "assistant" | "settings";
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
    type: "group", id: "design", name: "Design", href: "/dashboard/workspaces/design", icon: "palette", color: "purple",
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
    ],
  },
  {
    type: "group", id: "motion", name: "Motion", href: "/dashboard/workspaces/motion", icon: "clapperboard", color: "pink",
    children: [
      { name: "Motion Studio", href: "/dashboard/svg-motion", icon: "film", color: "pink", preview: "motion" },
      { name: "Shader Studio", href: "/dashboard/shader-studio", icon: "layers3", color: "purple", preview: "shader" },
      { name: "Kinetic FX", href: "/dashboard/kinetic-fx", icon: "sparkles", color: "blue" },
      { name: "Data Studio", href: "/dashboard/map-studio", icon: "map-pin", color: "green", preview: "data" },
    ],
  },
  {
    type: "group", id: "care", name: "System Care", href: "/dashboard/workspaces/care", icon: "shield-check", color: "green",
    children: [
      { name: "Smart Scan", href: "/dashboard/cleanup", icon: "search", color: "teal", preview: "smart-scan" },
      { name: "Temporary Files", href: "/dashboard/cleanup/temporary", icon: "trash2", color: "orange", preview: "cleanup-temp" },
      { name: "Browser Cache", href: "/dashboard/cleanup/browser", icon: "globe", color: "blue", preview: "cleanup-browser" },
      { name: "App Cache", href: "/dashboard/cleanup/apps", icon: "box", color: "purple", preview: "cleanup-app" },
      { name: "Storage Map", href: "/dashboard/cleanup/storage", icon: "hard-drive", color: "teal", preview: "storage" },
      { name: "Large Files", href: "/dashboard/cleanup/large", icon: "file", color: "orange", preview: "large" },
      { name: "Duplicates", href: "/dashboard/cleanup/duplicates", icon: "copy", color: "pink", preview: "duplicates" },
      { name: "Old Downloads", href: "/dashboard/cleanup/downloads", icon: "download", color: "blue", preview: "downloads" },
      { name: "Startup Apps", href: "/dashboard/cleanup/startup", icon: "activity", color: "blue", preview: "startup" },
      { name: "System Status", href: "/dashboard/cleanup/status", icon: "gauge", color: "teal", preview: "system-status" },
      { name: "Cleanup History", href: "/dashboard/cleanup/history", icon: "history", color: "green", preview: "history" },
      { name: "Security Check", href: "/dashboard/cleanup/security", icon: "shield-check", color: "green", preview: "security" },
      { name: "Applications", href: "/dashboard/cleanup/applications", icon: "layout-dashboard", color: "blue", preview: "applications" },
      { name: "Assistant", href: "/dashboard/cleanup/assistant", icon: "sparkles", color: "purple", preview: "assistant" },
      { name: "Settings", href: "/dashboard/cleanup/settings", icon: "settings", color: "purple", preview: "settings" },
    ],
  },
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

export function isNavigationItemActive(pathname: string | null, item: DashboardNavigationItem) {
  if (!pathname) return false;
  if (pathname === item.href || pathname.startsWith(`${item.href}/`)) return true;
  if (item.type !== "group") return false;
  return item.children.some((child) => pathname === child.href || pathname.startsWith(`${child.href}/`));
}
