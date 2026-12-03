"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import DesktopWindowControls from "@/components/DesktopWindowControls";

/**
 * Windows app title strip for routes that do not use the dashboard shell.
 * Dashboard routes render controls in their shared topbar instead.
 */
export default function DesktopTitleBar() {
  const pathname = usePathname();
  const [enabled, setEnabled] = useState(false);
  const inShell = (pathname ?? "").startsWith("/dashboard");
  const inAdmin = (pathname ?? "").startsWith("/meraj4781");

  useEffect(() => {
    const desktop = typeof window !== "undefined" ? window.mcustockDesktop : undefined;
    if (!desktop?.isDesktop || !desktop.customTitleBar) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEnabled(true);
    document.documentElement.setAttribute("data-desktop-titlebar", "");
    return () => document.documentElement.removeAttribute("data-desktop-titlebar");
  }, []);

  if (!enabled || inShell || inAdmin) return null;
  return (
    <>
      <style>{"body{padding-top:40px}"}</style>
      <div className="desktop-app-titlebar fixed left-0 right-0 top-0 z-[200] flex h-10 items-center justify-between border-b border-[var(--s-outline-variant,rgba(120,130,120,.2))] bg-[var(--s-surface-low,#f4f6f4)] px-3 text-[12px] font-medium text-[var(--s-on-surface,#1a1c1a)]">
        <div className="flex min-w-0 items-center gap-2.5">
          <Image src="/MCU-LOGO-0.2V-1.png" alt="" width={22} height={22} className="h-[22px] w-[22px] rounded-full object-contain" priority />
          <span className="truncate">MCUSTOCK AI</span>
        </div>
        <DesktopWindowControls />
      </div>
    </>
  );
}
