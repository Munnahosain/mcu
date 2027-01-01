"use client";

import { useEffect, useLayoutEffect, useState, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { getStartupWorkspace } from "@/lib/studio-prefs";
import {
  LogOut,
  ShieldCheck,
  CreditCard,
  LifeBuoy,
  Search,
  Settings as SettingsIcon,
  MoreHorizontal,
  X,
  Scissors,
} from "@/components/ui/icon-compat";
import { motion, AnimatePresence } from "framer-motion";
import { AuthUser, clearAuthUser, disableGoogleAutoSelect, ensureAccessToken, getAuthUser, refreshAuthSession, setAuthUser } from "@/lib/auth";
import ThemeToggle from "@/components/ThemeToggle";
import DesktopWindowControls from "@/components/DesktopWindowControls";
import Icon, { IconName, type IconPalette } from "@/components/ui/Icon";
import { GeneratorStateProvider } from "./GeneratorStateContext";
import { prefetchCreditSummary } from "@/components/dashboard/CreditSummary";
import { StudioSlotsProvider } from "@/components/studio/StudioSlots";
import { formatStudioShortcut, getStudioShortcut, matchCustomStudioShortcut, matchesStudioShortcut } from "@/lib/studio-shortcuts";
import BrandLoader from "@/components/BrandLoader";
import PersistentMapStudioTab from "./PersistentMapStudioTab";
import PersistentBentoTab from "./PersistentBentoTab";
import PersistentTradingTab from "./PersistentTradingTab";
import PersistentTypeboxTab from "./PersistentTypeboxTab";
import PersistentShaderStudioTab from "./PersistentShaderStudioTab";
import PersistentPressmarkTab from "./PersistentPressmarkTab";
import { DATA_STUDIO_NAME } from "@/components/dashboard/DataStudioSwitch";
import { DASHBOARD_COMMAND_LINKS as commandLinks, DASHBOARD_RAIL_LINKS as railLinks, findParentGroup } from "@/lib/dashboard-navigation";
import MiniRobot, { robotIsQuiet, setRobotQuiet } from "@/components/dashboard/MiniRobot";
import { OPEN_GAMES } from "@/components/dashboard/RobotGames";
import { setSoundOn, soundIsOn } from "@/lib/sounds";
import { finishCardTransition } from "@/lib/page-transition";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/600.css";
import "@fontsource/geist-sans/400.css";
import "@fontsource/geist-sans/500.css";
import "@fontsource/geist-sans/600.css";
import "@fontsource/space-mono/400.css";
import "@/styles/studio-tokens.css";
import "@/styles/top-menu.css";
import "@/styles/creative-workspace.css";

function isDashboardNavActive(pathname: string | null, href: string) {
  if (!pathname) return false;
  if (href === "/dashboard") return pathname === "/dashboard";
  if (href === "/dashboard/map-studio" && pathname === "/dashboard/trading") return true; // Data Studio covers both views
  return pathname === href || pathname.startsWith(`${href}/`);
}

const navLinks = railLinks;

/** Short names for the top menu. Its icons are the app's own, so the icon style and theme colours apply. */
const SHORT_NAMES: Record<string, string> = {
  "/dashboard/generator": "Metadata",
  "/dashboard/workspaces/design": "Design",
  "/dashboard/workspaces/motion": "Motion",
  "/dashboard/cleanup": "Care",
  "/dashboard/downloads": "History",
  "/dashboard/assets": "Assets",
};

/** Routes with an inspector reserve its width on the first render to avoid shifting previews. */
const INSPECTOR_ROUTES = new Set([
  "/dashboard/generator",
  "/dashboard/settings",
  "/dashboard/ascii",
  "/dashboard/aura-forge",
  "/dashboard/kinetic-fx",
  "/dashboard/bg-remover",
  "/dashboard/bento",
  "/dashboard/grid-generator",
  "/dashboard/palette",
  "/dashboard/trading",
  "/dashboard/typebox",
  "/dashboard/3d-icon-studio",
]);
const FLUSH_ROUTES = new Set(["/dashboard/grid-generator", "/dashboard/trading", "/dashboard/typebox", "/dashboard/bento", "/dashboard", "/dashboard/generator", "/dashboard/settings", "/dashboard/bg-remover", "/dashboard/3d-icon-studio", "/dashboard/palette", "/dashboard/knit-studio", "/dashboard/ascii", "/dashboard/events", "/dashboard/assets"]);

function getRouteTitle(pathname: string | null): string {
  if (!pathname) return "Workspace";
  if (pathname === "/dashboard") return "Overview";
  if (pathname === "/dashboard/splitter") return "Icon Splitter";
  if (pathname === "/dashboard/map-studio" || pathname === "/dashboard/trading") return DATA_STUDIO_NAME;
  const match = [...commandLinks]
    .filter((link) => link.href !== "/dashboard")
    .sort((a, b) => b.href.length - a.href.length)
    .find((link) => pathname === link.href || pathname.startsWith(`${link.href}/`));
  if (match) return match.name;
  const segment = pathname.split("/").filter(Boolean).pop() || "workspace";
  return segment.replace(/[-_]+/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function getInitials(nameOrEmail: string): string {
  if (!nameOrEmail) return "MC";
  const parts = nameOrEmail.trim().split(/[\s@._-]+/);
  if (parts.length >= 2 && parts[0] && parts[1]) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return nameOrEmail.slice(0, 2).toUpperCase();
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  // Menu pages have the tall header and tools use the folded one.
  const menuPage = pathname === "/dashboard" || Boolean(pathname?.startsWith("/dashboard/workspaces/"));
  const mainRef = useRef<HTMLElement>(null);
  const shown = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (shown.current !== null && shown.current !== pathname) finishCardTransition();
    shown.current = pathname;
    // The page may not be mounted on the first pass (the layout is still checking the session).
  }, [pathname]);
  const [chromeHidden, setChromeHidden] = useState(false);
  const [commandShortcutLabel, setCommandShortcutLabel] = useState("Ctrl+K");
  // The clicked link lights up at once, before the next page has loaded.
  const [pendingNav, setPendingNav] = useState<{ href: string; from: string | null } | null>(null);
  const pendingHref = pendingNav && pendingNav.from === pathname ? pendingNav.href : null;
  const toggleChrome = () => setChromeHidden((hidden) => !hidden);

  useEffect(() => {
    const updateShortcutLabel = () => setCommandShortcutLabel(formatStudioShortcut(getStudioShortcut("commandSearch")));
    updateShortcutLabel();
    window.addEventListener("mcustock-shortcuts-changed", updateShortcutLabel);
    window.addEventListener("storage", updateShortcutLabel);
    return () => {
      window.removeEventListener("mcustock-shortcuts-changed", updateShortcutLabel);
      window.removeEventListener("storage", updateShortcutLabel);
    };
  }, []);

  useEffect(() => {
    if (pathname !== "/dashboard") return;
    try {
      if (sessionStorage.getItem("mcustock_startup_done")) return;
      sessionStorage.setItem("mcustock_startup_done", "1");
    } catch { return; }
    const target = getStartupWorkspace();
    if (target !== "/dashboard") router.replace(target);
  }, [pathname, router]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (matchesStudioShortcut(event, "toggleChrome")) {
        event.preventDefault();
        setChromeHidden((prev) => !prev);
      } else if (matchesStudioShortcut(event, "export")) {
        const target = document.querySelector<HTMLButtonElement>("[data-studio-export]:not([disabled])");
        if (target) {
          event.preventDefault();
          target.click();
        }
      } else {
        const target = event.target;
        const isEditing = target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
        if (isEditing) return;
        const customShortcut = matchCustomStudioShortcut(event);
        if (customShortcut) {
          event.preventDefault();
          router.push(customShortcut.href);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const [user, setUser] = useState<AuthUser | null>(() => getAuthUser());
  const [canAccessAdmin, setCanAccessAdmin] = useState(() => {
    const u = getAuthUser();
    return u?.role === 'super_admin' || u?.role === 'admin' || u?.role === 'support';
  });
  const [activePlan, setActivePlan] = useState<{ name: string; slug: string } | null>(() => {
    const u = getAuthUser();
    return u?.plan || null;
  });
  const [isHydrated, setIsHydrated] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [centerEl, setCenterEl] = useState<HTMLElement | null>(null);
  const [badgeEl, setBadgeEl] = useState<HTMLElement | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorEl, setInspectorEl] = useState<HTMLElement | null>(null);
  const [actionsEl, setActionsEl] = useState<HTMLElement | null>(null);
  const [hasInspector, setHasInspector] = useState(false);
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;

    const restoreSession = async () => {
      const storedUser = getAuthUser();
      if (storedUser) {
        setUser(storedUser);
        if (storedUser.plan) setActivePlan(storedUser.plan);
        if (storedUser.role === 'super_admin' || storedUser.role === 'admin' || storedUser.role === 'support') {
          setCanAccessAdmin(true);
        }
      }

      const token = await ensureAccessToken();
      if (cancelled) return;

      const latestUser = getAuthUser();
      if (!token || !latestUser) {
        clearAuthUser();
        setUser(null);
        setCanAccessAdmin(false);
        setActivePlan(null);
        setIsHydrated(true);
        return;
      }

      setUser(latestUser);
      if (latestUser.plan) setActivePlan(latestUser.plan);
      if (latestUser.role === 'super_admin' || latestUser.role === 'admin' || latestUser.role === 'support') {
        setCanAccessAdmin(true);
      }
      setIsHydrated(true);
      prefetchCreditSummary();

      if (!latestUser.avatarUrl) {
        void refreshAuthSession().then((refreshedUser) => {
          if (!cancelled && refreshedUser && getAuthUser()?.id === latestUser.id) {
            setUser({ ...refreshedUser, signedInAt: Date.now() });
            if (refreshedUser.plan) setActivePlan(refreshedUser.plan);
          }
        });
      }

      // Silent background sync for latest billing plan (updates state and localStorage without blocking)
      void fetch('/api/account/billing', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${token}` },
      })
        .then(async (res) => {
          if (!res.ok || cancelled) return;
          const billingData = (await res.json().catch(() => null)) as { plan?: { name?: string; slug?: string } } | null;
          if (billingData?.plan?.name && billingData.plan.slug) {
            const resolvedPlan = { name: billingData.plan.name, slug: billingData.plan.slug };
            setActivePlan(resolvedPlan);
            const currentUser = getAuthUser();
            if (currentUser && currentUser.id === latestUser.id) {
              setAuthUser({ ...currentUser, plan: resolvedPlan });
            }
          }
        })
        .catch(() => null);
    };

    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    if (!user) {
      router.replace("/login");
    }
  }, [isHydrated, router, user]);


  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (matchesStudioShortcut(event, "commandSearch")) {
        event.preventDefault();
        setCommandQuery("");
        setIsCommandOpen(true);
      }
      if (event.key === "Escape") setIsCommandOpen(false);
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  // Close profile dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (profileRef.current && !profileRef.current.contains(target)) setIsProfileOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Close popovers on route change
  useEffect(() => {
    const closeMenus = window.setTimeout(() => {
      setIsProfileOpen(false);
      setIsMobileMoreOpen(false);
    }, 0);
    return () => window.clearTimeout(closeMenus);
  }, [pathname]);

  const handleSignOut = async () => {
    disableGoogleAutoSelect();
    clearAuthUser();
    setUser(null);
    window.dispatchEvent(new Event("mcustock-auth-changed"));
    await fetch("/api/auth/logout", { method: "POST", credentials: "include", keepalive: true }).catch(() => undefined);
    router.replace("/login");
  };

  if (!isHydrated || !user) {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-[var(--main-bg)] text-primary">
        <div className="desktop-app-titlebar fixed left-0 right-0 top-0 z-[200] flex h-10 items-center justify-between border-b border-[var(--s-outline-variant)] bg-[var(--s-surface-low)] px-3 text-[12px] text-[var(--s-on-surface)]">
          <span className="font-semibold">MCUSTOCK AI</span>
          <DesktopWindowControls />
        </div>
        <BrandLoader />
      </div>
    );
  }

  const userInitials = getInitials(user.name || user.email || "mcu");
  const effectivePlan = activePlan || user.plan;
  const planSlug = (effectivePlan?.slug || 'free').toLowerCase();
  const planTier = planSlug === 'free' ? 'free' : planSlug === 'creator' ? 'creator' : planSlug === 'pro' ? 'pro' : planSlug === 'studio' || planSlug === 'max' ? 'studio' : 'creator';
  const planLabel = planTier === 'free' ? 'FREE' : (effectivePlan?.name || 'CREATOR').toUpperCase();

  const isSvgMotion = pathname?.startsWith('/dashboard/svg-motion');
  const isShaderStudio = pathname?.startsWith('/dashboard/shader-studio');
  const isMapStudio = pathname === '/dashboard/map-studio';
  const isKnitStudio = pathname === '/dashboard/knit-studio';
  const isPressmark = pathname === '/dashboard/pressmark';

  const filteredCommandLinks = commandLinks.filter((link) =>
    `${link.name} ${link.href}`.toLowerCase().includes(commandQuery.trim().toLowerCase())
  );

  const openCommandLink = (href: string) => {
    setIsCommandOpen(false);
    finishCardTransition();
    router.push(href);
  };


  const isFlush = FLUSH_ROUTES.has(pathname || "") || Boolean(pathname?.startsWith("/dashboard/workspaces/"));
  const isCanvasRoute = isSvgMotion || isShaderStudio || isMapStudio || isKnitStudio || isPressmark;
  const routeTitle = getRouteTitle(pathname);
  const parentGroup = findParentGroup(pathname);
  const showInspector = (hasInspector || INSPECTOR_ROUTES.has(pathname || "")) && !isCanvasRoute && inspectorOpen;

  const toggleInspector = () => setInspectorOpen((open) => !open);

  const openCommand = () => {
    setCommandQuery("");
    setIsCommandOpen(true);
  };

  const avatar = (size: string, rounded = "rounded-full") => (
    <span className={`relative flex ${size} shrink-0 items-center justify-center overflow-hidden ${rounded} bg-[var(--s-surface-high)] text-[13px] font-semibold text-[var(--s-on-surface)]`}>
      {userInitials}
      {user.avatarUrl ? <Image src={user.avatarUrl} alt="" width={72} height={72} unoptimized className="absolute inset-0 h-full w-full object-cover" /> : null}
    </span>
  );

  return (
    <GeneratorStateProvider>
      <StudioSlotsProvider inspectorEl={inspectorEl} actionsEl={actionsEl} centerEl={centerEl} badgeEl={badgeEl} inspectorOpen={inspectorOpen} toggleInspector={toggleInspector} onInspectorChange={setHasInspector}>
      <div data-chrome={chromeHidden ? "collapsed" : "open"} data-menu={menuPage ? "tall" : "slim"} className={`studio-app relative flex w-full flex-col ${isCanvasRoute ? "h-dvh overflow-hidden" : "min-h-dvh"}`}>
        <button
          type="button"
          onClick={toggleChrome}
          aria-label="Toggle topbar and sidebar"
          aria-expanded={!chromeHidden}
          aria-pressed={chromeHidden}
          data-no-drag
          title="Toggle workspace chrome"
          className="studio-logo-trigger fixed left-3 top-2 z-[95] flex h-9 w-9 items-center justify-center rounded-full border border-transparent hover:bg-[var(--s-surface-container)]"
          style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
        >
          <Image src="/MCU-LOGO-0.2V-1.png" alt="MCUSTOCK" width={28} height={28} className="h-7 w-7 shrink-0 rounded-full object-contain" priority />
          <span className="tm-word">MCUSTOCK</span>
        </button>
        {/* Top menu */}
        <header className="studio-topbar studio-chrome-header tm fixed left-0 right-0 top-0 z-[80] w-full shrink-0">
          <div className="desktop-header-drag desktop-header-drag-start" aria-hidden="true" />
          <div className="desktop-header-drag desktop-header-drag-end" aria-hidden="true" />
          <nav className="tm-tabs" aria-label="Workspace tools">
            {railLinks.map((link) => {
              const active = pendingHref ? pendingHref === link.href : isDashboardNavActive(pathname, link.href) || (link.type === "group" && link.children.some((child) => isDashboardNavActive(pathname, child.href)));
              return (
                <Link key={link.href} href={link.href} scroll={false} data-no-drag onNavigate={() => { finishCardTransition(); setPendingNav({ href: link.href, from: pathname }); }} onMouseEnter={() => router.prefetch(link.href)} aria-current={active ? "page" : undefined} aria-label={link.name} title={link.name} className="tm-tab">
                  <Icon name={link.icon} palette={link.color} />
                  <span>{SHORT_NAMES[link.href] ?? link.name}</span>
                </Link>
              );
            })}
          </nav>

          <div className="tm-side">
          <div className="tm-context">
            {parentGroup && (
              <Link href={parentGroup.href} scroll={false} data-no-drag onNavigate={finishCardTransition} className="studio-hbtn" style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties} aria-label={`Back to ${parentGroup.name}`} title={`Back to ${parentGroup.name}`}>
                <Icon name="chevron-left" palette="purple" size={16} />
              </Link>
            )}
            <span className="studio-title whitespace-nowrap">{routeTitle}</span>
            <span ref={setBadgeEl} className="flex min-w-0 items-center gap-2 empty:hidden" />
          </div>

          <div className="tm-right">
            <button type="button" onClick={openCommand} className="studio-hbtn tm-search-trigger" aria-label="Search tools and settings" title={`Search tools (${commandShortcutLabel})`}>
              <Search className="h-[18px] w-[18px]" />
            </button>
            {pathname === "/dashboard/3d-icon-studio" ? (
            <Link href="/dashboard/splitter" className="studio-btn-primary min-h-9 whitespace-nowrap" aria-label="Open Icon Splitter" title="Icon Splitter">
              <Scissors className="h-4 w-4" />
              <span className="hidden xl:inline">Icon Splitter</span>
            </Link>
            ) : null}
            <div ref={setActionsEl} className="hidden items-center gap-2 empty:hidden sm:flex" />
            <div className="relative" ref={profileRef}>
              <div className="tm-card">
                <MiniRobot />
                <button type="button" onClick={() => setIsProfileOpen((open) => !open)} className="tm-account" aria-label={`Account menu, ${planLabel} plan`} aria-expanded={isProfileOpen}>
                  <span className="tm-who"><small>Current plan</small><b>{planTier === "free" ? "Free" : effectivePlan?.name || "Creator"}</b><i>{user.name || user.email}</i></span>
                  <span className="tm-face">{avatar("h-[34px] w-[34px]")}</span>
                </button>
              </div>
              <AnimatePresence>
                {isProfileOpen ? (
                  <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15, ease: [0.2, 0, 0, 1] }} className="studio-popover tm-account-popover absolute right-0 top-[calc(100%+6px)] z-[80] w-64 p-2">
                    <div className="mb-2 flex items-center gap-2.5 border-b border-[var(--s-outline-variant)] px-1.5 pb-2.5 pt-1">
                      {avatar("h-9 w-9", "rounded-lg")}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold">{user.name || "mcu"}</p>
                        <p className="truncate text-[13px] text-[var(--s-on-surface-variant)]">{user.email}</p>
                      </div>
                      <span className="studio-chip studio-plan-badge" data-plan-tier={planTier}>{planLabel}</span>
                    </div>
                    <nav className="space-y-0.5" aria-label="Account">
                      <Link href="/dashboard/settings" onClick={() => setIsProfileOpen(false)} className="studio-menu-item"><Icon name="settings" palette="purple" size={16} /> Settings</Link>
                      <div className="studio-menu-item justify-between"><span>Theme</span><ThemeToggle iconOnly className="studio-icon-btn" /></div>
                      <label className="studio-menu-item cursor-pointer justify-between"><span>Robot messages</span><input type="checkbox" defaultChecked={!robotIsQuiet()} onChange={(event) => setRobotQuiet(!event.target.checked)} /></label>
                      <label className="studio-menu-item cursor-pointer justify-between"><span>Sounds</span><input type="checkbox" defaultChecked={soundIsOn()} onChange={(event) => setSoundOn(event.target.checked)} /></label>
                      <button type="button" className="studio-menu-item" onClick={() => window.dispatchEvent(new Event(OPEN_GAMES))}>Play with the robot</button>
                      <Link href="/dashboard/billing" onClick={() => setIsProfileOpen(false)} className="studio-menu-item"><CreditCard className="h-4 w-4 text-[var(--s-on-surface-variant)]" /> Billing, Usage &amp; Plans</Link>
                      <Link href="/dashboard/support" onClick={() => setIsProfileOpen(false)} className="studio-menu-item"><LifeBuoy className="h-4 w-4 text-[var(--s-on-surface-variant)]" /> Support</Link>
                      {canAccessAdmin ? <Link href="/meraj4781" onClick={() => setIsProfileOpen(false)} className="studio-menu-item"><ShieldCheck className="h-4 w-4 text-[var(--s-on-surface-variant)]" /> Admin Panel</Link> : null}
                    </nav>
                    <div className="mt-2 border-t border-[var(--s-outline-variant)] pt-2">
                      <button type="button" onClick={handleSignOut} className="studio-menu-item text-red-500"><LogOut className="h-4 w-4" /> Sign Out</button>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </div>
          </div>

          {/* A tool's own header buttons get their own line, so nothing is squeezed beside the logo. */}
          <div ref={setCenterEl} className="studio-topbar-center tm-tools hidden items-center gap-1.5 empty:hidden md:flex" />

          <div className="tm-win"><DesktopWindowControls /></div>
        </header>

        <div className="studio-chrome-spacer shrink-0" aria-hidden="true" />

        {/* Right inspector (desktop, 296px). Pages fill it through <StudioInspector>. */}
        <aside ref={setInspectorEl} className={`studio-inspector fixed bottom-0 right-0 top-[var(--studio-chrome-top)] z-[50] ${showInspector ? "hidden lg:flex" : "hidden"}`} aria-label="Properties" />

        {/* Mobile bottom navigation */}
        <nav className={`studio-mobile-nav fixed bottom-0 left-0 right-0 z-[60] lg:hidden ${isSvgMotion || isShaderStudio ? "hidden" : ""}`} aria-label="Mobile navigation">
          <div className="mx-auto flex h-14 max-w-lg items-center justify-around px-2">
            {railLinks.slice(0, 4).map((link) => {
              const active = isDashboardNavActive(pathname, link.href) || (link.type === "group" && link.children.some((child) => isDashboardNavActive(pathname, child.href)));
              return (
                <Link key={link.href} href={link.href} scroll={false} onClick={() => setIsMobileMoreOpen(false)} aria-current={active ? "page" : undefined} aria-label={link.name} className="studio-rail-link !h-10 !w-10">
                  <Icon name={link.icon} palette={link.color} className="h-[18px] w-[18px]" />
                </Link>
              );
            })}
            <button type="button" onClick={() => setIsMobileMoreOpen((open) => !open)} aria-label="More tools" aria-expanded={isMobileMoreOpen} data-active={isMobileMoreOpen || navLinks.slice(4).some((item) => isDashboardNavActive(pathname, item.href) || (item.type === "group" && item.children.some((child) => isDashboardNavActive(pathname, child.href))))} className="studio-rail-link !h-10 !w-10">
              <MoreHorizontal className="h-5 w-5" />
            </button>
          </div>
          <AnimatePresence>
            {isMobileMoreOpen ? (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.15, ease: [0.2, 0, 0, 1] }} className="studio-popover absolute bottom-[calc(100%+8px)] left-3 right-3 mx-auto grid max-h-[min(60dvh,420px)] max-w-lg grid-cols-2 gap-0.5 overflow-y-auto p-1.5">
                {navLinks.slice(4).map((link) => (
                  <Link key={link.href} href={link.href} onClick={() => setIsMobileMoreOpen(false)} data-active={isDashboardNavActive(pathname, link.href) || (link.type === "group" && link.children.some((child) => isDashboardNavActive(pathname, child.href)))} className="studio-menu-item min-h-11">
                    <Icon name={link.icon} palette={link.color} className="h-4 w-4 shrink-0" />
                    <span className="truncate">{link.name}</span>
                  </Link>
                ))}
                <Link href="/dashboard/settings" onClick={() => setIsMobileMoreOpen(false)} className="studio-menu-item min-h-11"><SettingsIcon className="h-4 w-4" /> Settings</Link>
                <Link href="/dashboard/billing" onClick={() => setIsMobileMoreOpen(false)} className="studio-menu-item min-h-11"><CreditCard className="h-4 w-4" /> Billing &amp; Plans</Link>
                <Link href="/dashboard/support" onClick={() => setIsMobileMoreOpen(false)} className="studio-menu-item min-h-11"><LifeBuoy className="h-4 w-4" /> Support</Link>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </nav>

        {/* Workspace content */}
        <main
          ref={mainRef}
          data-filled-icons="true"
          data-compact-workspace={!isCanvasRoute && !isFlush ? "true" : undefined}
          data-flush={isFlush ? "true" : undefined}
          data-canvas={isCanvasRoute ? "true" : undefined}
          data-inspector={INSPECTOR_ROUTES.has(pathname || "") && inspectorOpen ? "true" : undefined}
          className={`dashboard-workspace relative z-10 flex w-full min-w-0 flex-1 flex-col  ${
            isCanvasRoute
              ? "min-h-0 overflow-hidden pb-14 lg:pb-0"
              : isFlush
                ? "pb-20 lg:pb-0"
                : "px-3 pb-20 pt-4 sm:px-6 lg:pb-6"
          }`}
        >
          <div className={isCanvasRoute ? "flex w-full min-h-0 min-w-0 flex-1 flex-col" : isFlush ? "w-full" : "mx-auto w-full max-w-[1920px]"}>
            <div className={isCanvasRoute ? "flex w-full min-h-0 min-w-0 flex-1 flex-col" : "w-full"}>
              {children}
              <PersistentMapStudioTab active={pathname === "/dashboard/map-studio"} />
              <PersistentBentoTab active={pathname === "/dashboard/bento"} />
              <PersistentTradingTab active={pathname === "/dashboard/trading"} />
              <PersistentTypeboxTab active={pathname === "/dashboard/typebox"} />
              <PersistentShaderStudioTab active={Boolean(isShaderStudio)} />
              <PersistentPressmarkTab active={pathname === "/dashboard/pressmark"} />
            </div>
          </div>
        </main>

        <AnimatePresence>
          {isCommandOpen ? (
            <div className="fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[12vh] sm:pt-[16vh]" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsCommandOpen(false); }}>
              <motion.button
                type="button"
                aria-label="Close tool search"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsCommandOpen(false)}
                className="workspace-search-backdrop absolute inset-0 cursor-default"
              />
              <motion.section
                role="dialog"
                aria-modal="true"
                aria-labelledby="workspace-command-title"
                onMouseDown={(event) => event.stopPropagation()}
                initial={{ opacity: 0, y: -10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.98 }}
                className="studio-popover workspace-search-panel relative z-10 w-full max-w-xl overflow-hidden"
              >
                <h2 id="workspace-command-title" className="sr-only">Search workspace tools</h2>
                <div className="flex items-center gap-3 border-b border-[var(--s-outline-variant)] px-4">
                  <Search className="h-4 w-4 shrink-0 text-[var(--s-on-surface-variant)]" />
                  <input
                    autoFocus
                    value={commandQuery}
                    onChange={(event) => setCommandQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && filteredCommandLinks[0]) openCommandLink(filteredCommandLinks[0].href);
                    }}
                    placeholder="Find a tool or setting…"
                    aria-label="Find a tool or setting"
                    className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--s-on-surface-variant)]"
                  />
                  <kbd className="studio-shortcut-hint">ESC</kbd>
                  <button type="button" onClick={() => setIsCommandOpen(false)} aria-label="Close search" title="Close search" className="studio-icon-btn !border-transparent"><X className="h-4 w-4" /></button>
                </div>
                <div className="max-h-[min(55vh,420px)] overflow-y-auto p-2">
                  {filteredCommandLinks.length ? filteredCommandLinks.map((link) => {
                    return (
                      <button
                        key={link.href}
                        type="button"
                        onClick={() => openCommandLink(link.href)}
                        className="workspace-search-result group flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors"
                      >
                        <span className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--s-outline-variant)]"><Icon name={link.icon as IconName} palette={"color" in link ? (link.color as IconPalette) : undefined} className="h-4 w-4" /></span>
                        <span className="min-w-0 flex-1"><span className="block text-[13px] font-medium">{link.name}</span></span>
                        <span className="studio-mono text-xs text-[var(--s-outline)]">↵</span>
                      </button>
                    );
                  }) : <p className="px-3 py-8 text-center text-sm text-[var(--s-on-surface-variant)]">No tools match that search.</p>}
                </div>
              </motion.section>
            </div>
          ) : null}
        </AnimatePresence>
      </div>
      </StudioSlotsProvider>
    </GeneratorStateProvider>
  );
}
