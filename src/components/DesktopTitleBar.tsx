"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

const STRIP_HEIGHT = 40;
const SHELL_HEIGHT = 52;

function toHex(value: string, fallback: string) {
  const match = value.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (match) {
    const hex = match[1].length === 3 ? match[1].split("").map((c) => c + c).join("") : match[1];
    return `#${hex}`;
  }
  const rgb = value.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
  if (rgb) return `#${[rgb[1], rgb[2], rgb[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`;
  return fallback;
}

/**
 * Desktop app only (Windows): the native title bar is hidden and the system
 * minimize / maximize / close buttons are drawn over the top-right corner.
 * Inside the dashboard the app's own header is the drag area; on other pages a
 * slim strip provides it. Renders nothing in a normal browser.
 */
export default function DesktopTitleBar() {
  const pathname = usePathname();
  const [enabled, setEnabled] = useState(false);
  const inShell = (pathname ?? "").startsWith("/dashboard");

  useEffect(() => {
    const desktop = typeof window !== "undefined" ? window.mcustockDesktop : undefined;
    if (!desktop?.isDesktop || !desktop.customTitleBar) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEnabled(true);
    document.documentElement.setAttribute("data-desktop-titlebar", "");
    return () => document.documentElement.removeAttribute("data-desktop-titlebar");
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const sync = () => {
      const probe = document.querySelector<HTMLElement>(inShell ? ".studio-topbar" : "body") ?? document.body;
      const style = getComputedStyle(probe);
      const dark = document.documentElement.classList.contains("dark");
      void window.mcustockDesktop?.setTitleBar?.({
        color: toHex(style.backgroundColor, dark ? "#1a1c1a" : "#f4f6f4"),
        symbolColor: toHex(style.color, dark ? "#e4e6e3" : "#1a1c1a"),
        height: inShell ? SHELL_HEIGHT : STRIP_HEIGHT,
      });
    };
    const timer = window.setTimeout(sync, 60);
    const observer = new MutationObserver(() => window.setTimeout(sync, 60));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "data-theme-palette", "data-theme-palette-dark", "data-theme-palette-light"] });
    return () => { window.clearTimeout(timer); observer.disconnect(); };
  }, [enabled, inShell]);

  if (!enabled || inShell) return null;
  return (
    <>
      <style>{`body{padding-top:${STRIP_HEIGHT}px}`}</style>
      <div
        aria-hidden="true"
        className="fixed left-0 right-0 top-0 z-[200] flex items-center gap-2 bg-[var(--background,transparent)] px-3 text-[12px] font-medium opacity-80"
        style={{ height: STRIP_HEIGHT, WebkitAppRegion: "drag", paddingRight: 150 } as React.CSSProperties}
      >
        MCUSTOCK
      </div>
    </>
  );
}
