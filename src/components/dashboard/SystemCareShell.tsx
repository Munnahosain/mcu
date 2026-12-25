"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import Icon, { type IconName } from "@/components/ui/Icon";

type CareNavItem = { label: string; href: string; icon: IconName; match?: string[] };

const primaryItems: CareNavItem[] = [
  { label: "Smart Scan", href: "/dashboard/workspaces/care", icon: "search" },
  { label: "Cleanup", href: "/dashboard/cleanup", icon: "eraser", match: ["/dashboard/cleanup", "/dashboard/cleanup/temporary", "/dashboard/cleanup/browser", "/dashboard/cleanup/apps"] },
  { label: "Protection", href: "/dashboard/cleanup/security", icon: "shield-check" },
  { label: "Speed", href: "/dashboard/cleanup/startup", icon: "gauge" },
  { label: "Applications", href: "/dashboard/cleanup/applications", icon: "layout-grid" },
];

const fileItems: CareNavItem[] = [
  { label: "Space Map", href: "/dashboard/cleanup/storage", icon: "hard-drive" },
  { label: "Large Files", href: "/dashboard/cleanup/large", icon: "file" },
  { label: "Duplicates", href: "/dashboard/cleanup/duplicates", icon: "copy" },
  { label: "Assistant", href: "/dashboard/cleanup/assistant", icon: "message-square" },
];

function isActive(pathname: string, item: CareNavItem) {
  if (item.match?.some((path) => pathname === path || pathname.startsWith(`${path}/`))) return true;
  if (pathname === item.href) return true;
  return item.href !== "/dashboard/workspaces/care" && pathname.startsWith(`${item.href}/`);
}

function NavGroup({ title, items, pathname }: { title?: string; items: CareNavItem[]; pathname: string }) {
  return <div className="flex shrink-0 gap-1 lg:block lg:space-y-1">
    {title && <p className="hidden px-3 pb-1 pt-4 font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--s-on-surface-variant)] lg:block">{title}</p>}
    {items.map((item) => {
      const active = isActive(pathname, item);
      return <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={`group flex min-h-10 min-w-max items-center gap-3 rounded-xl px-3 text-[13px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] lg:min-w-0 ${active ? "bg-[color-mix(in_srgb,var(--primary)_12%,var(--s-surface-lowest))] text-[var(--s-on-surface)] ring-1 ring-[color-mix(in_srgb,var(--primary)_42%,transparent)]" : "text-[var(--s-on-surface-variant)] hover:bg-[var(--s-surface-container)] hover:text-[var(--s-on-surface)]"}`}>
        <Icon name={item.icon} palette="teal" className={`h-[18px] w-[18px] shrink-0 ${active ? "text-[var(--primary)]" : "opacity-75 group-hover:opacity-100"}`} />
        <span className="truncate">{item.label}</span>
      </Link>;
    })}
  </div>;
}

export default function SystemCareShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/dashboard/workspaces/care";
  const settings = { label: "Settings", href: "/dashboard/cleanup/settings", icon: "settings" as const };
  const settingsActive = isActive(pathname, settings);

  return <div className="mx-auto grid min-h-[calc(100dvh-var(--studio-chrome-top))] w-full max-w-[1680px] grid-cols-1 bg-[var(--s-surface-lowest)] lg:grid-cols-[190px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)]">
    <aside aria-label="System Care navigation" className="border-b border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] px-3 py-3 lg:sticky lg:top-[var(--studio-chrome-top)] lg:h-[calc(100dvh-var(--studio-chrome-top))] lg:overflow-y-auto lg:border-b-0 lg:border-r lg:px-3 lg:py-5">
      <Link href="/dashboard/workspaces/care" className="mb-3 flex min-w-0 items-center gap-2.5 rounded-xl px-2 py-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)]">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--primary)_14%,var(--s-surface-lowest))] text-[var(--primary)]"><Icon name="shield-check" palette="teal" className="h-5 w-5" /></span>
        <span className="min-w-0"><span className="block truncate text-[13px] font-bold tracking-wide text-[var(--s-on-surface)]">MCUSTOCK</span><span className="block truncate text-[10px] font-medium uppercase tracking-[0.15em] text-[var(--s-on-surface-variant)]">System Care</span></span>
      </Link>
      <nav aria-label="System Care sections" className="flex gap-1 overflow-x-auto pb-1 lg:block lg:space-y-0 lg:overflow-visible lg:pb-0">
        <NavGroup items={primaryItems} pathname={pathname} />
        <div className="hidden border-t border-[var(--s-outline-variant)] lg:block" />
        <NavGroup title="Files" items={fileItems} pathname={pathname} />
        <div className="hidden border-t border-[var(--s-outline-variant)] lg:block" />
        <NavGroup items={[settings]} pathname={pathname} />
      </nav>
      <div className="mt-5 hidden rounded-2xl border border-[var(--s-outline-variant)] bg-[var(--s-surface-lowest)] p-3 lg:block">
        <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-[var(--s-on-surface)]">Local scans</span><span className="h-2 w-2 rounded-full bg-[var(--primary)]" /></div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--s-on-surface-variant)]">Files are checked on this device. Review before removing personal files.</p>
      </div>
    </aside>
    <main className="min-w-0 px-4 py-5 sm:px-6 xl:px-8">{children}</main>
  </div>;
}
