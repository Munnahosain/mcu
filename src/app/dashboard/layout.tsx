"use client";

import { useEffect, useState, useRef } from "react";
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
import FeaturePageGate from "@/components/dashboard/FeaturePageGate";
import { StudioSlotsProvider } from "@/components/studio/StudioSlots";
import { formatStudioShortcut, getStudioShortcut, matchCustomStudioShortcut, matchesStudioShortcut } from "@/lib/studio-shortcuts";
import PersistentBentoTab from "./PersistentBentoTab";
import PersistentTradingTab from "./PersistentTradingTab";
import PersistentTypeboxTab from "./PersistentTypeboxTab";
import { DATA_STUDIO_NAME } from "@/components/dashboard/DataStudioSwitch";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/600.css";
import "@fontsource/geist-sans/400.css";
import "@fontsource/geist-sans/500.css";
import "@fontsource/geist-sans/600.css";
import "@fontsource/space-mono/400.css";
import "@/styles/studio-tokens.css";

const dashboardFeatureGates = [
  { path: "/dashboard/analytics", keys: ["analysis"], feature: "Market analysis" },
  { path: "/dashboard/generator", keys: ["ai_tools", "metadata_generation", "prompt_generation"], feature: "AI Generator" },
  { path: "/dashboard/prompts", keys: ["ai_tools", "prompt_generation"], feature: "Prompt Generator" },
  { path: "/dashboard/svg-motion", keys: ["ai_tools", "svg_motion"], feature: "Motion Studio AI" },
  { path: "/dashboard/video-studio", keys: ["ai_tools"], feature: "AI Video Studio" },
  { path: "/dashboard/bg-remover", keys: ["ai_tools", "background_removal"], feature: "Background remover" },
  { path: "/dashboard/3d-icon-studio", keys: ["three_d_generation"], feature: "3D Studio" },
  { path: "/dashboard/grid-generator", keys: ["grid_generation"], feature: "Grid Generator" },
  { path: "/dashboard/palette", keys: ["palette_generation"], feature: "Palette Studio" },
  { path: "/dashboard/ascii", keys: ["ascii_generation"], feature: "ASCII Studio" },
  { path: "/dashboard/events", keys: ["ai_tools", "general_ai"], feature: "AI Event Ideas" },
];

function getDashboardFeatureGate(pathname: string | null) {
  if (!pathname) return null;
  return dashboardFeatureGates.find(({ path }) => pathname === path || pathname.startsWith(`${path}/`)) || null;
}

function isDashboardNavActive(pathname: string | null, href: string) {
  if (!pathname) return false;
  if (href === "/dashboard") return pathname === "/dashboard";
  if (href === "/dashboard/map-studio" && pathname === "/dashboard/trading") return true; // Data Studio covers both views
  return pathname === href || pathname.startsWith(`${href}/`);
}

const navLinks = [
  { name: "Overview", href: "/dashboard", icon: "layout-dashboard", color: "teal" },
  { name: "Metadata", href: "/dashboard/generator", icon: "sparkles", color: "purple" },
  { name: "3D Icon Studio", href: "/dashboard/3d-icon-studio", icon: "box", color: "orange" },
  { name: DATA_STUDIO_NAME, href: "/dashboard/map-studio", icon: "map-pin", color: "green" },
  { name: "Motion Studio", href: "/dashboard/svg-motion", icon: "film", color: "pink" },
  { name: "Video Studio", href: "/dashboard/video-studio", icon: "film", color: "teal" },
  { name: "BG Remover", href: "/dashboard/bg-remover", icon: "eraser", color: "red" },
  { name: "Bento", href: "/dashboard/bento", icon: "layout-dashboard", color: "purple" },
  { name: "Grid", href: "/dashboard/grid-generator", icon: "grid3-x3", color: "pink" },
  { name: "Palette", href: "/dashboard/palette", icon: "pipette", color: "purple" },
  { name: "Typebox", href: "/dashboard/typebox", icon: "type", color: "pink" },
  { name: "Raster Lab", href: "/dashboard/ascii", icon: "binary", color: "yellow" },
  { name: "Events", href: "/dashboard/events", icon: "calendar", color: "blue" },
  { name: "Analytics", href: "/dashboard/analytics", icon: "bar-chart3", color: "teal" },
  { name: "History & Downloads", href: "/dashboard/downloads", icon: "history", color: "green" },
] as const;



const commandLinks = [
  ...navLinks,
  { name: "Settings", href: "/dashboard/settings", icon: "settings" },
  { name: "Billing & Usage", href: "/dashboard/billing", icon: "credit-card" },
] as const;

const railLinks = navLinks;

/** Routes with an inspector reserve its width on the first render to avoid shifting previews. */
const INSPECTOR_ROUTES = new Set([
  "/dashboard/generator",
  "/dashboard/settings",
  "/dashboard/ascii",
  "/dashboard/bg-remover",
  "/dashboard/bento",
  "/dashboard/grid-generator",
  "/dashboard/palette",
  "/dashboard/trading",
  "/dashboard/typebox",
  "/dashboard/3d-icon-studio",
]);
const FLUSH_ROUTES = new Set(["/dashboard/grid-generator", "/dashboard/trading", "/dashboard/typebox", "/dashboard/bento", "/dashboard", "/dashboard/generator", "/dashboard/settings", "/dashboard/bg-remover", "/dashboard/3d-icon-studio", "/dashboard/palette", "/dashboard/ascii"]);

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
  const [chromeHidden, setChromeHidden] = useState(false);
  const [commandShortcutLabel, setCommandShortcutLabel] = useState("Ctrl+K");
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
  const [isOfflineDesktop, setIsOfflineDesktop] = useState(false);
  const [networkNotice, setNetworkNotice] = useState("");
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
      const offlineDesktop = Boolean(window.mcustockDesktop?.isOfflineMode);
      setIsOfflineDesktop(offlineDesktop);
      const storedUser = getAuthUser();
      if (offlineDesktop) {
        const localUser: AuthUser = storedUser?.role === "local"
          ? {
              ...storedUser,
              name: "MCU",
              email: "local@mcustock.local",
              plan: storedUser.plan || { name: "Local", slug: "free" },
            }
          : storedUser || {
              id: "local-desktop-user",
              email: "local@mcustock.local",
              name: "MCU",
              role: "local",
              signedInAt: Date.now(),
              plan: { name: "Local", slug: "free" },
            };
        if (!storedUser || storedUser.role === "local") setAuthUser(localUser);
        setUser(localUser);
        setActivePlan(localUser.plan || { name: "Local", slug: "free" });
        setIsHydrated(true);
        return;
      }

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
    if (!isOfflineDesktop) return;
    const originalFetch = window.fetch.bind(window);
    const guardedFetch: typeof window.fetch = async (input, init) => {
      const rawUrl = typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
      const isApiRequest = rawUrl.startsWith("/api/") || rawUrl.startsWith("http://127.0.0.1") === false && /^https?:\/\//.test(rawUrl);
      if (isApiRequest && !navigator.onLine) {
        setNetworkNotice("Internet required: this feature uses an online API.");
        throw new Error("Internet required: this feature uses an online API.");
      }
      try {
        return await originalFetch(input, init);
      } catch (error) {
        if (/^\/api\//.test(rawUrl) || /^https?:\/\//.test(rawUrl)) {
          setNetworkNotice("Internet required: this feature uses an online API.");
        }
        throw error;
      }
    };
    window.fetch = guardedFetch;
    return () => { window.fetch = originalFetch; };
  }, [isOfflineDesktop]);

  useEffect(() => {
    if (!networkNotice) return;
    const timer = window.setTimeout(() => setNetworkNotice(""), 5000);
    return () => window.clearTimeout(timer);
  }, [networkNotice]);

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
    if (isOfflineDesktop) return;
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
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
      </div>
    );
  }

  const userInitials = getInitials(user.name || user.email || "mcu");
  const effectivePlan = activePlan || user.plan;
  const planSlug = (effectivePlan?.slug || 'free').toLowerCase();
  const planTier = planSlug === 'free' ? 'free' : planSlug === 'creator' ? 'creator' : planSlug === 'pro' ? 'pro' : planSlug === 'studio' || planSlug === 'max' ? 'studio' : 'creator';
  const planLabel = planTier === 'free' ? 'FREE' : (effectivePlan?.name || 'CREATOR').toUpperCase();
  const planSparkleCount = planTier === 'free' ? 1 : planTier === 'creator' ? 2 : planTier === 'pro' ? 3 : 4;

  const isSvgMotion = pathname?.startsWith('/dashboard/svg-motion');
  const isMapStudio = pathname === '/dashboard/map-studio';

  const currentFeatureGate = getDashboardFeatureGate(pathname);
  const filteredCommandLinks = commandLinks.filter((link) =>
    `${link.name} ${link.href}`.toLowerCase().includes(commandQuery.trim().toLowerCase())
  );

  const openCommandLink = (href: string) => {
    setIsCommandOpen(false);
    router.push(href);
  };


  const isFlush = FLUSH_ROUTES.has(pathname || "");
  const isCanvasRoute = isSvgMotion || isMapStudio || pathname === "/dashboard/video-studio";
  const routeTitle = getRouteTitle(pathname);
  const showInspector = (hasInspector || INSPECTOR_ROUTES.has(pathname || "")) && !isCanvasRoute && inspectorOpen;

  const toggleInspector = () => setInspectorOpen((open) => !open);

  const openCommand = () => {
    setCommandQuery("");
    setIsCommandOpen(true);
  };

  const avatar = (size: string, rounded = "rounded-full") => (
    <span className={`relative flex ${size} shrink-0 items-center justify-center overflow-hidden ${rounded} bg-[var(--s-surface-high)] text-[11px] font-semibold text-[var(--s-on-surface)]`}>
      {userInitials}
      {user.avatarUrl ? <Image src={user.avatarUrl} alt="" width={72} height={72} unoptimized className="absolute inset-0 h-full w-full object-cover" /> : null}
    </span>
  );

  return (
    <GeneratorStateProvider>
      <StudioSlotsProvider inspectorEl={inspectorEl} actionsEl={actionsEl} centerEl={centerEl} badgeEl={badgeEl} inspectorOpen={inspectorOpen} toggleInspector={toggleInspector} onInspectorChange={setHasInspector}>
      <div data-chrome={chromeHidden ? "collapsed" : "open"} className={`studio-app relative flex w-full flex-col ${isCanvasRoute ? "h-dvh overflow-hidden" : "min-h-dvh"}`}>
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
        </button>
        {/* Topbar (52px) */}
        <header className="studio-topbar studio-chrome-header fixed left-0 right-0 top-0 z-[80] flex w-full shrink-0 items-center justify-between gap-4 px-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="block h-7 w-9 shrink-0" aria-hidden="true" />
            <span className="studio-divider-v" aria-hidden="true" />
            <div className="flex min-w-0 items-center gap-2">
              <span className="studio-title whitespace-nowrap">{routeTitle}</span>
              <span ref={setBadgeEl} className="flex min-w-0 items-center gap-2 empty:hidden" />
            </div>
          </div>

          <div ref={setCenterEl} className="studio-topbar-center hidden min-w-0 items-center gap-1.5 empty:hidden md:flex" />

          <div className="flex shrink-0 items-center gap-2">
            <button type="button" onClick={openCommand} className="studio-hbtn" aria-label="Search tools and settings" title="Search tools (Ctrl+K)">
              <Search className="h-4 w-4" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="studio-shortcut-hint hidden sm:inline">{commandShortcutLabel}</kbd>
            </button>
            {isOfflineDesktop ? (
              <span
                className="studio-chip hidden whitespace-nowrap border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300 sm:inline-flex"
                title="Cloud AI, login, sync, and payment features need internet"
              >
                Offline · Cloud features need internet
              </span>
            ) : null}
            <Link
              href="/dashboard/splitter"
              className="studio-btn-primary min-h-9 whitespace-nowrap"
              aria-label="Open Icon Splitter"
              aria-current={pathname === "/dashboard/splitter" ? "page" : undefined}
              title="Icon Splitter"
            >
              <Scissors className="h-4 w-4" />
              <span className="hidden sm:inline">Icon Splitter</span>
            </Link>
            <ThemeToggle iconOnly className="studio-icon-btn" />
            <div ref={setActionsEl} className="hidden items-center gap-2 empty:hidden sm:flex" />
            <div className="relative" ref={profileRef}>
              <button type="button" onClick={() => setIsProfileOpen((open) => !open)} className="studio-plan-card flex items-center gap-2 rounded-full border py-1 pl-1 pr-2.5" data-plan-tier={planTier} aria-label={`Account menu, ${planLabel} plan`} aria-expanded={isProfileOpen}>
                <span className="studio-plan-sparkles" aria-hidden="true">
                  {Array.from({ length: planSparkleCount }, (_, index) => <span key={index} className="studio-plan-sparkle">✦</span>)}
                </span>
                <span className="relative flex h-6 w-6 items-center justify-center overflow-hidden rounded-full bg-[var(--primary)] text-[12px] font-bold text-[var(--s-on-accent)]">
                  {userInitials}
                  {user.avatarUrl ? <Image src={user.avatarUrl} alt="" width={48} height={48} unoptimized className="absolute inset-0 h-full w-full object-cover" /> : null}
                </span>
                <span className="studio-plan-badge" data-plan-tier={planTier}>{planLabel}</span>
              </button>
              <AnimatePresence>
                {isProfileOpen ? (
                  <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15, ease: [0.2, 0, 0, 1] }} className="studio-popover absolute right-0 top-[calc(100%+6px)] z-[80] w-64 p-2">
                    <div className="mb-2 flex items-center gap-2.5 border-b border-[var(--s-outline-variant)] px-1.5 pb-2.5 pt-1">
                      {avatar("h-9 w-9", "rounded-lg")}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold">{user.name || "mcu"}</p>
                        <p className="truncate text-[11px] text-[var(--s-on-surface-variant)]">{user.email}</p>
                      </div>
                      <span className="studio-chip studio-plan-badge" data-plan-tier={planTier}>{planLabel}</span>
                    </div>
                    {isOfflineDesktop ? (
                      <div className="border-t border-[var(--s-outline-variant)] pt-3">
                        <p className="text-xs text-[var(--s-on-surface-variant)]">
                          Local profile · projects stay on this device
                        </p>
                        <p className="mt-1 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                          Cloud features require internet
                        </p>
                      </div>
                    ) : (
                      <>
                        <nav className="space-y-0.5" aria-label="Account">
                          <Link href="/dashboard/billing" onClick={() => setIsProfileOpen(false)} className="studio-menu-item"><CreditCard className="h-4 w-4 text-[var(--s-on-surface-variant)]" /> Billing, Usage &amp; Plans</Link>
                          <Link href="/dashboard/support" onClick={() => setIsProfileOpen(false)} className="studio-menu-item"><LifeBuoy className="h-4 w-4 text-[var(--s-on-surface-variant)]" /> Support</Link>
                          {canAccessAdmin ? <Link href="/meraj4781" onClick={() => setIsProfileOpen(false)} className="studio-menu-item"><ShieldCheck className="h-4 w-4 text-[var(--s-on-surface-variant)]" /> Admin Panel</Link> : null}
                        </nav>
                        <div className="mt-2 border-t border-[var(--s-outline-variant)] pt-2">
                          <button type="button" onClick={handleSignOut} className="studio-menu-item text-red-500"><LogOut className="h-4 w-4" /> Sign Out</button>
                        </div>
                      </>
                    )}
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
            <DesktopWindowControls />
          </div>
        </header>

        <div className="studio-chrome-spacer shrink-0" aria-hidden="true" />

        {/* Left rail (desktop, 68px) */}
        <aside className="studio-rail studio-chrome-rail fixed bottom-0 left-0 top-[var(--studio-chrome-top)] z-[55] hidden flex-col items-center justify-between py-2.5 lg:flex" aria-label="Workspace tools">
          <nav className="no-scrollbar flex w-full flex-col items-center gap-1 overflow-y-auto px-2">
            {railLinks.map((link) => {
              const active = isDashboardNavActive(pathname, link.href);
              return (
                <Link key={link.href} href={link.href} scroll={false} onMouseEnter={() => router.prefetch(link.href)} aria-current={active ? "page" : undefined} aria-label={link.name} className="studio-rail-link" style={{ "--rail-accent": `var(--c-${link.color})` } as React.CSSProperties}>
                  <Icon name={link.icon} palette={link.color} className="h-5 w-5" />
                  <span className="studio-rail-tip">{link.name}</span>
                </Link>
              );
            })}
          </nav>
          <div className="flex w-full flex-col items-center border-t border-[var(--s-outline-variant)] px-2 pt-2.5">
            <Link href="/dashboard/settings" aria-current={isDashboardNavActive(pathname, "/dashboard/settings") ? "page" : undefined} aria-label="Settings" className="studio-rail-link" style={{ "--rail-accent": "var(--c-purple)" } as React.CSSProperties}>
              <Icon name="settings" palette="purple" className="h-5 w-5" />
              <span className="studio-rail-tip">Settings</span>
            </Link>
          </div>
        </aside>

        {/* Right inspector (desktop, 296px). Pages fill it through <StudioInspector>. */}
        <aside ref={setInspectorEl} className={`studio-inspector fixed bottom-0 right-0 top-[var(--studio-chrome-top)] z-[50] ${showInspector ? "hidden lg:flex" : "hidden"}`} aria-label="Properties" />

        {/* Mobile bottom navigation */}
        <nav className={`studio-mobile-nav fixed bottom-0 left-0 right-0 z-[60] lg:hidden ${isSvgMotion ? "hidden" : ""}`} aria-label="Mobile navigation">
          <div className="mx-auto flex h-14 max-w-lg items-center justify-around px-2">
            {railLinks.slice(0, 4).map((link) => {
              const active = isDashboardNavActive(pathname, link.href);
              return (
                <Link key={link.href} href={link.href} scroll={false} onClick={() => setIsMobileMoreOpen(false)} aria-current={active ? "page" : undefined} aria-label={link.name} className="studio-rail-link !h-10 !w-10">
                  <Icon name={link.icon} palette={link.color} className="h-[18px] w-[18px]" />
                </Link>
              );
            })}
            <button type="button" onClick={() => setIsMobileMoreOpen((open) => !open)} aria-label="More tools" aria-expanded={isMobileMoreOpen} data-active={isMobileMoreOpen || navLinks.slice(4).some((item) => isDashboardNavActive(pathname, item.href))} className="studio-rail-link !h-10 !w-10">
              <MoreHorizontal className="h-5 w-5" />
            </button>
          </div>
          <AnimatePresence>
            {isMobileMoreOpen ? (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.15, ease: [0.2, 0, 0, 1] }} className="studio-popover absolute bottom-[calc(100%+8px)] left-3 right-3 mx-auto grid max-h-[min(60dvh,420px)] max-w-lg grid-cols-2 gap-0.5 overflow-y-auto p-1.5">
                {navLinks.slice(4).map((link) => (
                  <Link key={link.href} href={link.href} onClick={() => setIsMobileMoreOpen(false)} data-active={isDashboardNavActive(pathname, link.href)} className="studio-menu-item min-h-11">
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
              {currentFeatureGate ? (
                <FeaturePageGate
                  feature={currentFeatureGate.feature}
                  keys={currentFeatureGate.keys}
                  offlineMode={isOfflineDesktop}
                >
                  {children}
                </FeaturePageGate>
              ) : (
                children
              )}
              <PersistentBentoTab active={pathname === "/dashboard/bento"} />
              <PersistentTradingTab active={pathname === "/dashboard/trading"} />
              <PersistentTypeboxTab active={pathname === "/dashboard/typebox"} />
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
                className="absolute inset-0 cursor-default bg-black/55"
              />
              <motion.section
                role="dialog"
                aria-modal="true"
                aria-labelledby="workspace-command-title"
                onMouseDown={(event) => event.stopPropagation()}
                initial={{ opacity: 0, y: -10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.98 }}
                className="studio-popover relative z-10 w-full max-w-xl overflow-hidden"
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
                        className="group flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-[var(--s-surface-high)]"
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
        <AnimatePresence>
          {networkNotice ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              role="status"
              aria-live="polite"
              className="fixed bottom-16 right-4 z-[220] max-w-[340px] rounded-xl border border-amber-500/30 bg-[var(--s-surface-high)] px-4 py-3 text-xs font-semibold text-amber-700 shadow-[0_16px_48px_rgba(0,0,0,.22)] dark:text-amber-300 lg:bottom-5"
            >
              {networkNotice}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
      </StudioSlotsProvider>
    </GeneratorStateProvider>
  );
}
