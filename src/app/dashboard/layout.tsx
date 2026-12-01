"use client";

import { useEffect, useState, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Sparkles,
  Eraser,
  Box,
  Layout as LayoutIcon,
  Pipette,
  Binary,
  BarChart3,
  Activity,
  LayoutDashboard,
  Grid3X3,
  Crown,
  LogOut,
  ShieldCheck,
  ChevronDown,
  Type,
  Calendar,
  Clock3,
  CreditCard,
  LifeBuoy,
  Film,
  PenTool,
  Image as ImageIcon,
  Search,
  Settings as SettingsIcon,
  MoreHorizontal,
  X,
} from "@/components/ui/icon-compat";
import { motion, AnimatePresence } from "framer-motion";
import { AuthUser, clearAuthUser, disableGoogleAutoSelect, ensureAccessToken, getAuthUser, refreshAuthSession, setAuthUser } from "@/lib/auth";
import ThemeToggle from "@/components/ThemeToggle";
import Icon, { IconName } from "@/components/ui/Icon";
import { GeneratorStateProvider } from "./GeneratorStateContext";
import CreditSummary, { prefetchCreditSummary } from "@/components/dashboard/CreditSummary";
import FeaturePageGate from "@/components/dashboard/FeaturePageGate";
import PersistentBentoTab from "./PersistentBentoTab";
import PersistentTradingTab from "./PersistentTradingTab";
import PersistentTypeboxTab from "./PersistentTypeboxTab";

const dashboardFeatureGates = [
  { path: "/dashboard/analytics", keys: ["analysis"], feature: "Market analysis" },
  { path: "/dashboard/generator", keys: ["ai_tools", "metadata_generation", "prompt_generation"], feature: "AI Generator" },
  { path: "/dashboard/prompts", keys: ["ai_tools", "prompt_generation"], feature: "Prompt Generator" },
  { path: "/dashboard/svg-motion", keys: ["ai_tools", "svg_motion"], feature: "Motion Studio AI" },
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
  return pathname === href || pathname.startsWith(`${href}/`);
}

const navLinks = [
  { name: "Overview", href: "/dashboard", icon: "layout-dashboard", color: "teal" },
  { name: "Metadata", href: "/dashboard/generator", icon: "sparkles", color: "purple" },
  { name: "3D Icon Studio", href: "/dashboard/3d-icon-studio", icon: "box", color: "orange" },
  { name: "Motion Studio", href: "/dashboard/svg-motion", icon: "film", color: "pink" },
  { name: "Mata Pattern Studio", href: "/dashboard/vector-editor", icon: "pen-tool", color: "yellow" },
  { name: "Photo Studio", href: "/dashboard/photo-studio", icon: "image", color: "blue" },
  { name: "BG Remover", href: "/dashboard/bg-remover", icon: "eraser", color: "red" },
  { name: "Bento", href: "/dashboard/bento", icon: "layout-dashboard", color: "purple" },
  { name: "Grid", href: "/dashboard/grid-generator", icon: "grid3-x3", color: "pink" },
  { name: "Trading", href: "/dashboard/trading", icon: "bar-chart3", color: "green" },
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
  const [isNavCompact, setIsNavCompact] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const profileRef = useRef<HTMLDivElement>(null);
  const mobileProfileRef = useRef<HTMLDivElement>(null);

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
    const handleScroll = () => setIsNavCompact(window.scrollY > 80);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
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
      if (profileRef.current && !profileRef.current.contains(event.target as Node) && mobileProfileRef.current && !mobileProfileRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Close popovers on route change
  useEffect(() => {
    const closeMenus = window.setTimeout(() => {
      setIsProfileOpen(false);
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
      <div className="flex min-h-screen items-center justify-center bg-[var(--main-bg)] text-primary">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
      </div>
    );
  }

  const userInitials = getInitials(user.name || user.email || "mcu");
  const effectivePlan = activePlan || user.plan;
  const planBadge = effectivePlan?.slug === 'free'
    ? { label: 'FREE', className: 'dashboard-plan-badge dashboard-plan-badge-free' }
    : { label: (effectivePlan?.name || 'STUDIO').toUpperCase(), className: `dashboard-plan-badge dashboard-plan-badge-${effectivePlan?.slug || 'studio'}` };

  const isSvgMotion = pathname?.startsWith('/dashboard/svg-motion');
  const isVectorEditor = pathname === '/dashboard/vector-editor';
  const isRasterLab = pathname === '/dashboard/ascii';
  const isPhotoStudio = pathname === '/dashboard/photo-studio';

  const currentFeatureGate = getDashboardFeatureGate(pathname);
  const filteredCommandLinks = commandLinks.filter((link) =>
    `${link.name} ${link.href}`.toLowerCase().includes(commandQuery.trim().toLowerCase())
  );

  const openCommandLink = (href: string) => {
    setIsCommandOpen(false);
    router.push(href);
  };

  return (
    <GeneratorStateProvider>
      <div className={`relative w-full flex flex-col bg-[var(--main-bg)] text-foreground selection:bg-primary selection:text-white ${
        isSvgMotion || isVectorEditor || isPhotoStudio
          ? "h-dvh overflow-hidden"
          : isRasterLab
            ? "min-h-screen lg:h-dvh lg:overflow-hidden"
            : "min-h-screen"
      }`}>
        <aside data-collapsed={!isSidebarOpen} className="dashboard-icon-rail fixed left-0 top-0 z-[70] hidden h-dvh w-[76px] flex-col items-center border-r backdrop-blur-2xl lg:flex" aria-label="Workspace sidebar">
          <button type="button" onClick={() => setIsSidebarOpen((open) => !open)} className="dashboard-rail-logo group mt-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform duration-300 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={isSidebarOpen ? "Close workspace menu" : "Open workspace menu"} title={isSidebarOpen ? "Close workspace menu" : "Open workspace menu"} aria-expanded={isSidebarOpen}>
            <Image src="/MCU-LOGO-0.2V-1.png" alt="MCUSTOCK" width={30} height={30} className="h-7 w-7 rounded-full object-contain transition-transform duration-300 group-hover:rotate-[-6deg]" priority />
          </button>
          <motion.div
            className="dashboard-rail-content flex min-h-0 w-full flex-col items-center overflow-hidden origin-top"
            initial={false}
            animate={isSidebarOpen ? { height: "auto", flexGrow: 1, flexBasis: "0%", opacity: 1, scaleY: 1 } : { height: 0, flexGrow: 0, flexBasis: "0%", opacity: 0, scaleY: 0.04 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            aria-hidden={!isSidebarOpen}
            inert={!isSidebarOpen}
          >
          <nav className="dashboard-rail-links mt-4 flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto px-2 pb-2" aria-label="Workspace tools">
            {navLinks.map((link) => {
              const active = isDashboardNavActive(pathname, link.href);
              return <Link key={link.href} href={link.href} scroll={false} onMouseEnter={() => router.prefetch(link.href)} aria-current={active ? "page" : undefined} aria-label={link.name} title={link.name} className={`dashboard-rail-link group relative flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] transition-all duration-200 ${active ? "is-active" : ""}`} style={{ "--rail-color": `var(--c-${link.color})` } as React.CSSProperties}>
                {active ? <motion.span layoutId="dashboard-rail-active" className="absolute inset-0 rounded-[15px]" transition={{ duration: .24, ease: [0.22, 1, .36, 1] }} /> : null}
                <Icon name={link.icon} palette={link.color} className="h-[19px] w-[19px] transition-transform duration-200 group-hover:scale-110" />
                <span className="dashboard-rail-tooltip">{link.name}</span>
              </Link>;
            })}
          </nav>
          <div className="dashboard-rail-bottom flex w-full flex-col items-center gap-1 border-t px-2 py-3">
            <Link href="/dashboard/settings" aria-label="Settings" title="Settings" className={`dashboard-rail-link group flex h-11 w-11 items-center justify-center rounded-[15px] ${isDashboardNavActive(pathname, "/dashboard/settings") ? "is-active" : ""}`} style={{ "--rail-color": "var(--c-purple)" } as React.CSSProperties}><Icon name="settings" palette="purple" className="h-[19px] w-[19px]" /><span className="dashboard-rail-tooltip">Settings</span></Link>
          </div>
          </motion.div>
        </aside>

        <button
          type="button"
          onClick={() => setIsSidebarOpen((open) => !open)}
          className="dashboard-mobile-home-logo fixed left-3 top-3 z-50 flex h-12 w-12 items-center justify-center rounded-full lg:hidden"
          aria-label={isSidebarOpen ? "Close workspace menu" : "Open workspace menu"}
          title={isSidebarOpen ? "Close workspace menu" : "Open workspace menu"}
          aria-expanded={isSidebarOpen}
        >
          <Image
            src="/MCU-LOGO-0.2V-1.png"
            alt="MCUSTOCK"
            width={36}
            height={36}
            className="h-9 w-9 rounded-full object-contain"
            priority
          />
        </button>

        <div ref={mobileProfileRef} className="fixed right-3 top-3 z-[60] lg:hidden flex items-center gap-2">
          <button type="button" onClick={() => setIsProfileOpen((current) => !current)} className="relative flex h-11 w-11 items-center justify-center rounded-full border border-foreground/15 bg-background/90 p-1 shadow-lg backdrop-blur-xl" aria-label="Open account menu">
            <span className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-primary to-[#27e39a] text-xs font-extrabold text-[#071b17]">
              {userInitials}
              {user.avatarUrl ? <Image src={user.avatarUrl} alt="" width={72} height={72} unoptimized className="absolute inset-0 h-full w-full object-cover" /> : null}
              <span className="absolute bottom-0 right-0 h-2 w-2 rounded-full bg-emerald-400 ring-1 ring-white" />
            </span>
            <span className={`${planBadge.className} dashboard-plan-badge-mobile`} aria-label={planBadge.label}>
              <span className="dashboard-plan-badge-stars" aria-hidden="true">
                <span className="spark spark-1">✦</span>
                <span className="spark spark-2">✦</span>
                <span className="spark spark-3">✦</span>
              </span>
              <span className="dashboard-plan-badge-text">{planBadge.label}</span>
            </span>
          </button>
          <AnimatePresence>
            {isProfileOpen ? <motion.div initial={{ opacity: 0, y: -6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.96 }} className="absolute right-0 mt-2 w-64 rounded-2xl border border-foreground/10 bg-background/95 p-3 text-foreground shadow-2xl backdrop-blur-xl">
              <div className="flex items-center gap-3 border-b border-foreground/[0.08] px-1.5 pb-3"><span className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-primary to-[#27e39a] text-xs font-extrabold text-[#071b17]">{userInitials}{user.avatarUrl ? <Image src={user.avatarUrl} alt="" width={72} height={72} unoptimized className="absolute inset-0 h-full w-full object-cover" /> : null}</span><div className="min-w-0"><p className="truncate text-xs font-extrabold">{user.name || "mcu"}</p><p className="truncate text-[10px] text-foreground/60">{user.email}</p></div></div>
              <CreditSummary compact />
              <div className="space-y-1"><Link href="/dashboard/settings" onClick={() => setIsProfileOpen(false)} className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold text-foreground/80 hover:bg-primary/10"><SettingsIcon className="h-3.5 w-3.5 text-primary" /> Settings</Link><Link href="/pricing" onClick={() => setIsProfileOpen(false)} className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold text-foreground/80 hover:bg-primary/10"><Crown className="h-3.5 w-3.5 text-primary" /> Pricing &amp; Plans</Link><Link href="/support" onClick={() => setIsProfileOpen(false)} className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold text-foreground/80 hover:bg-primary/10"><LifeBuoy className="h-3.5 w-3.5 text-primary" /> Support</Link><Link href="/dashboard/billing" onClick={() => setIsProfileOpen(false)} className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold text-foreground/80 hover:bg-primary/10"><CreditCard className="h-3.5 w-3.5 text-primary" /> Billing &amp; Usage</Link>{canAccessAdmin ? <Link href="/meraj4781" onClick={() => setIsProfileOpen(false)} className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold text-foreground/80 hover:bg-primary/10"><ShieldCheck className="h-3.5 w-3.5 text-primary" /> Admin Panel</Link> : null}</div>
              <div className="mt-2 border-t border-foreground/[0.08] pt-2"><button type="button" onClick={handleSignOut} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold text-red-500 hover:bg-red-500/10"><LogOut className="h-3.5 w-3.5" /> Sign Out</button></div>
            </motion.div> : null}
          </AnimatePresence>
        </div>

        {/* Subtle Ambient Aurora Background Glow */}
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <div className="absolute left-[15%] top-[-8%] h-[36rem] w-[36rem] rounded-full bg-[radial-gradient(circle,rgba(22,199,132,0.06)_0%,transparent_70%)] " />
          <div className="absolute right-[10%] top-[20%] h-[32rem] w-[32rem] rounded-full bg-[radial-gradient(circle,rgba(39,227,154,0.04)_0%,transparent_70%)] " />
        </div>

        {/* 1. TOP STICKY ALWAYS-VISIBLE LIQUID GLASS NAVBAR */}
        <motion.header
          className={`sticky top-0 z-50 relative hidden w-full px-2 py-2 sm:px-6 sm:py-3 pointer-events-none lg:flex justify-center transition-[padding] duration-300 ${isSidebarOpen ? "lg:pl-[88px]" : ""}`}
          initial={false}
          animate={isSidebarOpen ? { opacity: 1, scale: 1, y: 0, height: "auto" } : { opacity: 0, scale: 0.04, y: -18, height: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformOrigin: "38px 32px", overflow: isSidebarOpen ? "visible" : "hidden" }}
          aria-hidden={!isSidebarOpen}
          inert={!isSidebarOpen}
        >
          <div
            className={`dashboard-topbar pointer-events-auto flex items-center rounded-full bg-[#071b17]/78 p-1.5 w-full max-w-fit justify-center gap-2 sm:gap-3 px-3.5 py-1.5 ${isNavCompact ? "compact" : ""}`}
            style={{
              backdropFilter: "blur(24px) saturate(1.2)",
              WebkitBackdropFilter: "blur(24px) saturate(1.2)",
              isolation: "isolate",
            }}
          >
            {/* Left: Brand Logo & Title */}
            <Link
              href="/dashboard"
              className="dashboard-brand group flex items-center gap-2.5 rounded-full px-2 py-2 transition-opacity duration-150 shrink-0"
              title="Open workspace"
            >
              <span className="liquid-icon-shell flex h-9 w-9 items-center justify-center rounded-xl shrink-0">
                <Image
                  src="/MCU-LOGO-0.2V-1.png"
                  alt="MCUSTOCK Logo"
                  width={26}
                  height={26}
                  className="h-5 w-5 object-contain transition-transform duration-500 group-hover:scale-110"
                  priority
                />
              </span>
              <div className="hidden min-[520px]:block leading-tight select-none">
                <span className="liquid-wordmark text-[15px] font-bold tracking-[0.15em]">
                  MCUSTOCK
                </span>
              </div>
            </Link>

            {/* Center: Dynamic Morphing Horizontal Navigation (Icons only on scroll down, Name at top / scroll up) */}
            <nav className="dashboard-nav-segments hidden lg:hidden items-center gap-1 overflow-x-auto no-scrollbar py-1 px-1 relative z-10 pointer-events-auto">
                {navLinks.map((link) => {
                  const isActive = isDashboardNavActive(pathname, link.href);

                  return (
                    <Link
                      key={link.name}
                      href={link.href}
                      scroll={false}
                      onMouseEnter={() => router.prefetch(link.href)}
                      onFocus={() => router.prefetch(link.href)}
                      aria-current={isActive ? "page" : undefined}
                      aria-label={link.name}
                      title={link.name}
                      className={`nav-pill-link relative flex items-center justify-center rounded-full text-[11px] font-semibold tracking-[0.08em] uppercase transition-colors duration-200 ease-linear whitespace-nowrap shrink-0 cursor-pointer select-none pointer-events-auto px-2.5 py-2 sm:px-3 ${
                        isActive
                          ? "is-active text-[#dffaf1]"
                          : "text-foreground/65 hover:text-white"
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="dashboard-nav-active-pill-desktop"
                          className="nav-active-pill"
                          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                          aria-hidden="true"
                        />
                      )}
                      <Icon name={link.icon as IconName} palette={link.color} className="h-4 w-4 relative z-10 transition-colors shrink-0 pointer-events-none" />
                      <div className="collapsible pointer-events-none">
                        <div className="collapsible-inner pointer-events-none">
                          <span className="label font-bold text-[10px] uppercase tracking-[0.12em] pointer-events-none">{link.name}</span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
            </nav>

            <button
              type="button"
              onClick={() => { if (isCommandOpen) setIsCommandOpen(false); else { setCommandQuery(""); setIsCommandOpen(true); } }}
              aria-label="Search workspace tools"
              title="Search tools (Ctrl+K)"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-foreground/10 bg-foreground/[0.03] text-foreground/60 transition-colors hover:border-primary/30 hover:bg-primary/10 hover:text-primary"
            >
              <Search className="h-4 w-4" />
            </button>

            {/* Right: Theme Toggle, Profile Pill (2 Short Letters), Sign Out (Snugly attached) */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Theme Toggle */}
              <div className="hidden sm:flex items-center justify-center">
                <ThemeToggle iconOnly />
              </div>

              {/* User Profile Pill & Dropdown */}
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setIsProfileOpen(!isProfileOpen)}
                  className={`relative flex items-center gap-1.5 rounded-full border-none outline-none focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 ring-0 hover:ring-0 active:ring-0 bg-foreground/[0.03] hover:bg-foreground/[0.07] p-1 pr-2 transition-all duration-150 active:scale-95 ${isProfileOpen ? "bg-primary/10" : ""
                    }`}
                  aria-label="User profile menu"
                >
                  {/* 2-Letter Avatar Badge */}
                  <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-primary to-[#27e39a] text-[#071b17] font-extrabold text-xs shadow-sm ring-2 ring-white/50 dark:ring-[#071b17]/80 shrink-0">
                    <span className="text-[#071b17] font-extrabold tracking-tight">{userInitials}</span>
                    {user.avatarUrl ? <Image src={user.avatarUrl} alt="" width={72} height={72} unoptimized className="absolute inset-0 h-full w-full rounded-full object-cover" /> : null}
                    <span className="absolute bottom-0 right-0 h-2 w-2 rounded-full bg-emerald-400 ring-1 ring-white dark:ring-[#071b17]" />
                  </span>
                  <span className={`${planBadge.className} dashboard-plan-badge-desktop`} aria-label={planBadge.label}>
                    <span className="dashboard-plan-badge-stars" aria-hidden="true">
                      <span className="spark spark-1">✦</span>
                      <span className="spark spark-2">✦</span>
                      <span className="spark spark-3">✦</span>
                    </span>
                    <span className="dashboard-plan-badge-text">{planBadge.label}</span>
                  </span>

                  <div className="hidden md:flex items-center gap-1 overflow-hidden whitespace-nowrap">
                    <span className="max-w-[75px] truncate text-xs font-bold text-foreground">
                      {user.name || "mcu"}
                    </span>
                    <ChevronDown
                      className={`h-3 w-3 text-foreground/50 transition-transform duration-200 ${isProfileOpen ? "rotate-180 text-primary" : ""
                        }`}
                    />
                  </div>
                </button>

                {/* Profile Popover Dropdown */}
                <AnimatePresence>
                  {isProfileOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.96 }}
                      transition={{ duration: 0.15, ease: "easeOut" }}
                      className="absolute right-0 mt-2.5 w-60 rounded-3xl border border-white/50 dark:border-[rgba(22,199,132,0.2)] bg-white/95 dark:bg-[#071713]/95 p-3 shadow-2xl backdrop-blur-2xl z-50 text-foreground"
                    >
                      {/* User Info Header */}
                      <div className="flex items-center gap-3 p-1.5 border-b border-foreground/[0.08] pb-2.5 mb-2">
                        <span className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-[#27e39a] text-[#071b17] font-extrabold text-xs shadow shrink-0">
                          {userInitials}
                          {user.avatarUrl ? <Image src={user.avatarUrl} alt="" width={72} height={72} unoptimized className="absolute inset-0 h-full w-full object-cover" /> : null}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-extrabold text-foreground">
                            {user.name || "mcu"}
                          </p>
                          <p className="truncate text-[10px] font-medium text-foreground/60">
                            {user.email}
                          </p>
                        </div>
                      </div>

                      <CreditSummary compact />

                      {/* Quick Pro Plan Badge */}
                      <div className="space-y-1">
                        <Link
                          href="/pricing"
                          onClick={() => setIsProfileOpen(false)}
                          className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold text-foreground/80 hover:bg-primary/10 hover:text-primary transition-colors"
                        >
                          <span className="flex items-center gap-2">
                            <Crown className="h-3.5 w-3.5 text-primary" /> Pricing &amp; Plans
                          </span>
                        </Link>
                        <Link
                          href="/support"
                          onClick={() => setIsProfileOpen(false)}
                          className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold text-foreground/80 hover:bg-primary/10 hover:text-primary transition-colors"
                        >
                          <span className="flex items-center gap-2">
                            <LifeBuoy className="h-3.5 w-3.5 text-primary" /> Support
                          </span>
                        </Link>
                        <Link
                          href="/dashboard/billing"
                          onClick={() => setIsProfileOpen(false)}
                          className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold text-foreground/80 hover:bg-primary/10 hover:text-primary transition-colors"
                        >
                          <span className="flex items-center gap-2">
                            <CreditCard className="h-3.5 w-3.5 text-primary" /> Billing &amp; Usage
                          </span>
                        </Link>
                        {canAccessAdmin ? (
                          <Link
                            href="/meraj4781"
                            onClick={() => setIsProfileOpen(false)}
                            className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold text-foreground/80 hover:bg-primary/10 hover:text-primary transition-colors"
                          >
                            <span className="flex items-center gap-2">
                              <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Admin Panel
                            </span>
                          </Link>
                        ) : null}
                        <div className="sm:hidden px-2.5 py-1.5 flex items-center justify-between">
                          <span className="text-xs font-bold text-foreground/80">Theme</span>
                          <ThemeToggle />
                        </div>
                      </div>

                      {/* Sign Out inside Dropdown */}
                      <div className="mt-2 pt-2 border-t border-foreground/[0.08]">
                        <button
                          type="button"
                          onClick={handleSignOut}
                          className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-bold text-red-500 hover:bg-red-500/10 transition-colors"
                        >
                          <LogOut className="h-3.5 w-3.5 shrink-0" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Direct Sign Out Button */}
              <button
                type="button"
                onClick={handleSignOut}
                className="hidden sm:flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-white/40 dark:border-red-500/20 bg-foreground/[0.02] text-foreground/60 hover:text-red-500 hover:bg-red-500/10 transition-colors duration-150"
                title="Sign Out"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>

            </div>
          </div>
        </motion.header>

        <nav
          className={`dashboard-mobile-nav fixed bottom-0 left-0 right-0 z-50 lg:hidden transition-[opacity,transform] duration-300 ${
            isSvgMotion ? "hidden" : isSidebarOpen ? "" : "translate-y-full opacity-0 pointer-events-none"
          }`}
          aria-label="Mobile navigation"
          style={{
            backdropFilter: "blur(24px) saturate(1.2)",
            WebkitBackdropFilter: "blur(24px) saturate(1.2)",
            isolation: "isolate",
          }}
        >
          <div className="dashboard-mobile-nav-inner mx-auto flex max-w-lg items-center gap-1 overflow-x-auto px-2 no-scrollbar">
            {navLinks.slice(0, 4).map((link) => {
              const isActive = isDashboardNavActive(pathname, link.href);

              return (
                <motion.div key={link.name} whileTap={{ scale: 0.88 }} className="shrink-0">
                  <Link
                    href={link.href}
                    scroll={false}
                    onClick={() => setIsMobileMoreOpen(false)}
                    onMouseEnter={() => router.prefetch(link.href)}
                    aria-current={isActive ? "page" : undefined}
                    aria-label={link.name}
                    title={link.name}
                    className={`relative flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-200 ${isActive ? "text-primary" : "text-foreground/55 hover:text-foreground"}`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="dashboard-nav-active-pill-mobile"
                        className="absolute inset-0 rounded-full bg-primary/15 ring-1 ring-primary/35"
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        aria-hidden="true"
                      />
                    )}
                    <Icon name={link.icon as IconName} palette={link.color} className="h-[18px] w-[18px] relative z-10" />
                  </Link>
                </motion.div>
              );
            })}
            <div className="relative shrink-0">
              <motion.button type="button" whileTap={{ scale: 0.9 }} onClick={() => setIsMobileMoreOpen((open) => !open)} aria-label="More workspace tools" aria-expanded={isMobileMoreOpen} className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${isMobileMoreOpen || navLinks.slice(4).some((item) => pathname === item.href || pathname?.startsWith(`${item.href}/`)) ? "bg-primary text-[#063b2c]" : "text-foreground/55 hover:text-foreground"}`}><MoreHorizontal className="h-5 w-5" /></motion.button>
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.88 }}
              onClick={handleSignOut}
              className="flex h-10 shrink-0 items-center justify-center gap-1 rounded-2xl px-2 text-foreground/55 transition-colors hover:bg-red-500/10 hover:text-red-500"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-[18px] w-[18px]" />
              <span className="text-[9px] font-semibold uppercase tracking-wide">Logout</span>
            </motion.button>
          </div>
          <AnimatePresence>
            {isMobileMoreOpen ? <motion.div initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }} className="absolute bottom-[calc(100%+0.6rem)] left-3 right-3 mx-auto grid max-h-[min(60dvh,420px)] max-w-lg grid-cols-2 gap-1 overflow-y-auto rounded-2xl border border-foreground/10 bg-background/95 p-2 shadow-2xl backdrop-blur-2xl">
              {navLinks.slice(4).map((link) => { const active = isDashboardNavActive(pathname, link.href); return <Link key={link.href} href={link.href} onClick={() => setIsMobileMoreOpen(false)} className={`flex min-h-11 items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold ${active ? "bg-primary/10 text-primary" : "text-foreground/75 hover:bg-foreground/5"}`}><Icon name={link.icon as IconName} palette={link.color} className="h-4 w-4 shrink-0" /> <span className="truncate">{link.name}</span></Link>; })}
              <Link href="/dashboard/settings" onClick={() => setIsMobileMoreOpen(false)} className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-xs font-semibold text-foreground/75 hover:bg-foreground/5"><SettingsIcon className="h-4 w-4" /> Settings</Link>
              <Link href="/dashboard/billing" onClick={() => setIsMobileMoreOpen(false)} className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-xs font-semibold text-foreground/75 hover:bg-foreground/5"><CreditCard className="h-4 w-4" /> Billing &amp; Usage</Link>
            </motion.div> : null}
          </AnimatePresence>
        </nav>

        {/* 2. FULL-WIDTH WORKSPACE CONTENT */}
        <main
          data-sidebar-open={isSidebarOpen}
          data-canvas-layout={isPhotoStudio || isVectorEditor ? "true" : undefined}
          data-filled-icons="true"
          data-compact-workspace={!isPhotoStudio && !isVectorEditor ? "true" : undefined}
          className={`dashboard-workspace flex-1 w-full min-w-0 bg-transparent relative z-10 flex flex-col transition-[padding] duration-[240ms] ease-[cubic-bezier(.22,1,.36,1)] ${
            isPhotoStudio
              ? "min-h-0 overflow-hidden !p-0 !pb-20 lg:!pb-0"
              : isSvgMotion || isVectorEditor || isRasterLab
                ? `min-h-0 overflow-hidden !p-0 ${isRasterLab ? "!pb-20 lg:!pb-0" : ""} ${isVectorEditor ? "dashboard-vector-editor-main" : ""}`
            : "px-3 pt-16 pb-20 sm:px-6 sm:py-4 lg:pb-4"
          }`}
        >
          <div className={
            isSvgMotion || isVectorEditor || isRasterLab || isPhotoStudio
              ? "flex w-full min-h-0 min-w-0 flex-1 flex-col"
              : "mx-auto w-full max-w-[1920px]"
          }>
            <div
              className={
                isSvgMotion || isVectorEditor || isRasterLab || isPhotoStudio
                  ? "flex w-full min-h-0 min-w-0 flex-1 flex-col"
                  : "w-full"
              }
            >
              {currentFeatureGate ? (
                    <FeaturePageGate
                      feature={currentFeatureGate.feature}
                      keys={currentFeatureGate.keys}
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
                className="absolute inset-0 cursor-default bg-black/65 backdrop-blur-sm"
              />
              <motion.section
                role="dialog"
                aria-modal="true"
                aria-labelledby="workspace-command-title"
                onMouseDown={(event) => event.stopPropagation()}
                initial={{ opacity: 0, y: -10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.98 }}
                className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-foreground/15 bg-background shadow-2xl"
              >
                <h2 id="workspace-command-title" className="sr-only">Search workspace tools</h2>
                <div className="flex items-center gap-3 border-b border-foreground/10 px-4">
                  <Search className="h-5 w-5 shrink-0 text-primary" />
                  <input
                    autoFocus
                    value={commandQuery}
                    onChange={(event) => setCommandQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && filteredCommandLinks[0]) openCommandLink(filteredCommandLinks[0].href);
                    }}
                    placeholder="Find a tool or setting…"
                    aria-label="Find a tool or setting"
                    className="h-14 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-foreground/40"
                  />
                  <kbd className="rounded-md border border-foreground/15 px-1.5 py-1 text-[10px] text-foreground/45">ESC</kbd>
                  <button type="button" onClick={() => setIsCommandOpen(false)} aria-label="Close search" title="Close search" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-foreground/55 transition hover:bg-foreground/5 hover:text-foreground"><X className="h-4 w-4" /></button>
                </div>
                <div className="max-h-[min(55vh,420px)] overflow-y-auto p-2">
                  {filteredCommandLinks.length ? filteredCommandLinks.map((link) => {
                    return (
                      <button
                        key={link.href}
                        type="button"
                        onClick={() => openCommandLink(link.href)}
                        className="group flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-foreground/10 bg-foreground/[0.035] text-foreground/65 group-hover:border-primary/25 group-hover:text-primary"><Icon name={link.icon as IconName} className="h-4 w-4" /></span>
                        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{link.name}</span><span className="mt-0.5 block truncate text-[11px] text-foreground/45">{link.href}</span></span>
                        <span className="text-xs text-foreground/35">↵</span>
                      </button>
                    );
                  }) : <p className="px-3 py-8 text-center text-sm text-foreground/50">No tools match that search.</p>}
                </div>
                <div className="flex items-center justify-between border-t border-foreground/10 px-4 py-2.5 text-[10px] text-foreground/45"><span>Workspace switcher</span><span>Use <kbd className="rounded border border-foreground/15 px-1 py-0.5">Ctrl K</kbd> anytime</span></div>
              </motion.section>
            </div>
          ) : null}
        </AnimatePresence>
      </div>
    </GeneratorStateProvider>
  );
}
