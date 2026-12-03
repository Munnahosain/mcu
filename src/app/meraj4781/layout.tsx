"use client";

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Activity, BarChart3, Coins, CreditCard, Flag, Gauge, LayoutDashboard, LifeBuoy, LogIn, MoreHorizontal, Receipt, Settings, ShieldAlert, ShieldCheck, Users } from "@/components/ui/icon-compat";
import Image from 'next/image';
import ThemeToggle from '@/components/ThemeToggle';
import Icon, { IconName } from '@/components/ui/Icon';
import DesktopWindowControls from '@/components/DesktopWindowControls';
import { ensureAccessToken, getAuthUser } from '@/lib/auth';
import { AnimatePresence, motion } from 'framer-motion';

const navigation = [
  { href: '/meraj4781', label: 'Overview', icon: 'layout-dashboard', color: 'teal' },
  { href: '/meraj4781/users', label: 'Users', icon: 'users', color: 'blue' },
  { href: '/meraj4781/plans', label: 'Plans', icon: 'credit-card', color: 'orange' },
  { href: '/meraj4781/payments', label: 'Payments', icon: 'receipt', color: 'green' },
  { href: '/meraj4781/support', label: 'Support', icon: 'life-buoy', color: 'pink' },
  { href: '/meraj4781/credits', label: 'Credits', icon: 'coins', color: 'yellow' },
  { href: '/meraj4781/analytics', label: 'Analytics', icon: 'bar-chart3', color: 'teal' },
  { href: '/meraj4781/usage', label: 'Usage', icon: 'gauge', color: 'purple' },
  { href: '/meraj4781/features', label: 'Feature flags', icon: 'flag', color: 'pink' },
  { href: '/meraj4781/security', label: 'Security', icon: 'shield-check', color: 'blue' },
  { href: '/meraj4781/settings', label: 'Settings', icon: 'settings', color: 'purple' },
] as const;

let adminAuthRaw: string | null | undefined;
let adminAuthSnapshot: ReturnType<typeof getAuthUser> = null;

function getAdminAuthSnapshot() {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem('mcustock_user');
  if (raw === adminAuthRaw) return adminAuthSnapshot;
  adminAuthRaw = raw;
  adminAuthSnapshot = getAuthUser();
  return adminAuthSnapshot;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isLoginPage = pathname === '/meraj4781/login';
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);
  const [accessState, setAccessState] = useState<'checking' | 'allowed' | 'forbidden' | 'unauthenticated'>(() => {
    if (isLoginPage) return 'allowed';
    const snapshot = getAdminAuthSnapshot();
    if (!snapshot) return 'checking';
    if (snapshot.role === 'super_admin' || snapshot.role === 'admin' || snapshot.role === 'support') {
      return 'allowed';
    }
    return 'forbidden';
  });
  const user = useSyncExternalStore(
    (callback: () => void) => {
      window.addEventListener('mcustock-auth-changed', callback);
      window.addEventListener('storage', callback);
      return () => {
        window.removeEventListener('mcustock-auth-changed', callback);
        window.removeEventListener('storage', callback);
      };
    },
    getAdminAuthSnapshot,
    () => null,
  );

  useEffect(() => {
    if (isLoginPage) return;
    let active = true;
    void (async () => {
      const token = await ensureAccessToken();
      if (!token) {
        if (active) setAccessState('unauthenticated');
        return;
      }
      try {
        const response = await fetch('/api/admin/overview', {
          credentials: 'include',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!active) return;
        if (response.ok) {
          setAccessState('allowed');
        } else if (response.status === 401) {
          setAccessState('unauthenticated');
        } else {
          setAccessState('forbidden');
        }
      } catch {
        if (active) setAccessState('forbidden');
      }
    })();
    return () => { active = false; };
  }, [isLoginPage]);

  useEffect(() => {
    if (accessState === 'unauthenticated') {
      const nextParam = pathname ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`/meraj4781/login${nextParam}`);
    }
  }, [accessState, pathname, router]);

  if (isLoginPage) return <div className="admin-login-shell">{children}<div className="fixed right-0 top-0 z-[200] h-10"><DesktopWindowControls /></div></div>;

  if (accessState === 'checking' || accessState === 'unauthenticated') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#06110f] text-white">
        <div className="fixed right-0 top-0 z-[200] h-10"><DesktopWindowControls /></div>
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
        <p className="mt-4 text-xs font-semibold tracking-wider text-white/50 uppercase">Verifying administrative access...</p>
      </div>
    );
  }

  if (accessState === 'forbidden') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#06110f] px-4 py-12 text-white">
        <div className="fixed right-0 top-0 z-[200] h-10"><DesktopWindowControls /></div>
        <div className="relative w-full max-w-lg rounded-3xl border border-primary/25 bg-[#071b17]/90 p-8 shadow-2xl backdrop-blur-2xl">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <ShieldAlert className="h-8 w-8" />
          </div>

          <div className="mt-6 text-center">
            <span className="inline-block rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-400">
              Access Restricted
            </span>
            <h1 className="mt-3 text-2xl font-black">Admin Access Denied</h1>
            <p className="mt-2 text-sm text-white/60">
              Your account is signed in, but it does not have administrative permissions for the MCUSTOCK Control Center.
            </p>
          </div>

          <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-white/40 font-medium">Signed in as</span>
              <span className="font-semibold text-white truncate max-w-[220px]">{user?.email || 'Logged in user'}</span>
            </div>
            <div className="flex items-center justify-between border-t border-white/5 pt-2">
              <span className="text-white/40 font-medium">Assigned Role</span>
              <span className="font-bold text-amber-400 capitalize">{user?.role || 'user'}</span>
            </div>
          </div>

          <div className="mt-6 space-y-3">
            <Link
              href={`/meraj4781/login?next=${encodeURIComponent(pathname || '/meraj4781')}`}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-[#06110f] transition hover:bg-primary/90"
            >
              <LogIn className="h-4 w-4" /> Switch to Admin Account
            </Link>
            <Link
              href="/dashboard/generator"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-semibold text-white/80 transition hover:bg-white/10 hover:text-white"
            >
              Return to User Dashboard
            </Link>
          </div>

          <p className="mt-6 text-center text-[11px] text-white/35">
            Deployment owner? Ensure <code className="text-primary/70">ADMIN_EMAIL</code> is set in your Vercel project environment variables.
          </p>
        </div>
      </div>
    );
  }

  const displayName = user?.name || 'admin';
  const initials = displayName.trim().split(/\s+/).map((part: string) => part[0]).join('').slice(0, 2).toUpperCase() || 'AD';

  return (
      <div className="admin-shell min-h-screen bg-[#06110f] text-white" data-admin-theme="adaptive">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_10%_0%,rgba(22,199,132,0.14),transparent_30%),radial-gradient(circle_at_100%_100%,rgba(39,227,154,0.08),transparent_32%)]" />
      <div className="relative min-h-screen">
        <aside data-collapsed={!isSidebarOpen} className="admin-icon-rail fixed left-0 top-0 z-[70] hidden h-dvh w-[76px] flex-col items-center border-r backdrop-blur-2xl lg:flex" aria-label="Admin sidebar">
          <button type="button" onClick={() => setIsSidebarOpen((open) => !open)} className="admin-rail-logo group mt-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={isSidebarOpen ? 'Close admin menu' : 'Open admin menu'} title={isSidebarOpen ? 'Close admin menu' : 'Open admin menu'} aria-expanded={isSidebarOpen}>
            <Image src="/MCU-LOGO-0.2V-1.png" alt="MCUSTOCK" width={30} height={30} className="h-7 w-7 rounded-full object-contain transition-transform duration-300 group-hover:rotate-[-6deg]" priority />
          </button>
          <motion.div className="admin-rail-content flex min-h-0 w-full flex-col items-center overflow-hidden origin-top" initial={false} animate={isSidebarOpen ? { height: 'auto', flexGrow: 1, flexBasis: '0%', opacity: 1, scaleY: 1 } : { height: 0, flexGrow: 0, flexBasis: '0%', opacity: 0, scaleY: 0.04 }} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }} aria-hidden={!isSidebarOpen} inert={!isSidebarOpen}>
          <nav className="admin-rail-links mt-4 flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto px-2 pb-2" aria-label="Admin navigation">
            {navigation.map((item) => {
              const active = pathname === item.href || (item.href !== '/meraj4781' && pathname?.startsWith(`${item.href}/`) === true);
              return <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined} aria-label={item.label} title={item.label} className={`admin-rail-link group relative flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] transition-all duration-200 ${active ? 'is-active' : ''}`} style={{ '--rail-color': `var(--c-${item.color})` } as React.CSSProperties}>
                {active ? <span className="admin-rail-active absolute inset-0 rounded-[15px]" aria-hidden="true" /> : null}
                <Icon name={item.icon} palette={item.color} className="relative z-10 h-[19px] w-[19px] transition-transform duration-200 group-hover:scale-110" />
                <span className="admin-rail-tooltip">{item.label}</span>
              </Link>;
            })}
          </nav>
          </motion.div>
        </aside>
        <button type="button" onClick={() => setIsSidebarOpen((open) => !open)} className="admin-mobile-home-logo fixed left-3 top-3 z-50 flex h-11 w-11 items-center justify-center rounded-full lg:hidden" aria-label={isSidebarOpen ? "Close admin menu" : "Open admin menu"} title={isSidebarOpen ? "Close admin menu" : "Open admin menu"} aria-expanded={isSidebarOpen}>
          <Image src="/MCU-LOGO-0.2V-1.png" alt="MCUSTOCK" width={30} height={30} className="h-7 w-7 rounded-full object-contain" priority />
        </button>
        <div className="fixed right-3 top-3 z-50 flex items-center gap-2 lg:hidden">
          <ThemeToggle iconOnly />
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/15 text-xs font-extrabold text-primary" aria-label={`Signed in as ${displayName}`}>{initials}</span>
          <DesktopWindowControls />
        </div>

        <motion.header className={`admin-header sticky top-0 z-20 hidden justify-center px-2 py-2 sm:px-6 sm:py-3 transition-[padding] duration-300 lg:flex ${isSidebarOpen ? 'lg:pl-[88px]' : ''}`} initial={false} animate={isSidebarOpen ? { opacity: 1, scale: 1, y: 0, height: 'auto' } : { opacity: 0, scale: 0.04, y: -18, height: 0 }} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }} style={{ transformOrigin: '38px 32px', overflow: isSidebarOpen ? 'visible' : 'hidden' }} aria-hidden={!isSidebarOpen} inert={!isSidebarOpen}>
          <div className="dashboard-topbar admin-topbar flex w-full max-w-full items-center justify-between gap-2 rounded-full bg-[#071b17]/80 p-1.5 px-2 py-1.5 backdrop-blur-2xl sm:w-fit sm:px-3.5 sm:py-1.5 sm:gap-3">
            <Link href="/" className="dashboard-brand group flex shrink-0 items-center gap-2.5 rounded-full px-2 py-2" title="MCUSTOCK marketing home">
              <span className="liquid-icon-shell flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
                <Image src="/MCU-LOGO-0.2V-1.png" alt="MCUSTOCK" width={26} height={26} className="h-5 w-5 object-contain transition-transform duration-500 group-hover:scale-110" priority />
              </span>
              <div className="hidden leading-tight min-[560px]:block">
                <span className="block text-[9px] font-bold uppercase tracking-[0.32em] text-white/40">Stock AI</span>
                <span className="liquid-wordmark text-[15px] font-bold tracking-[0.12em]">MCUSTOCK</span>
              </div>
            </Link>

            <nav className="dashboard-nav-segments hidden min-w-0 max-w-[calc(100vw-15rem)] flex-none items-center gap-1 overflow-x-auto px-1 py-1 lg:hidden" aria-label="Admin navigation">
              {navigation.map((item) => {
                const isActive = pathname === item.href || (item.href !== '/meraj4781' && pathname?.startsWith(`${item.href}/`) === true);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={item.label}
                    title={item.label}
                    className={`nav-pill-link relative flex shrink-0 cursor-pointer select-none items-center justify-center rounded-full px-2.5 py-2 text-[10px] font-semibold uppercase tracking-[0.08em] transition-colors duration-200 sm:px-3 ${isActive ? 'is-active text-[#dffaf1]' : 'text-foreground/65 hover:text-white'}`}
                  >
                    {isActive ? <span className="nav-active-pill" aria-hidden="true" /> : null}
                    <Icon name={item.icon} palette={item.color} className="relative z-10 h-4 w-4 shrink-0" />
                    <span className="collapsible pointer-events-none"><span className="collapsible-inner"><span className="label font-bold text-[10px] uppercase tracking-[0.1em]">{item.label}</span></span></span>
                  </Link>
                );
              })}
            </nav>

            <div className="hidden shrink-0 items-center gap-2 sm:flex">
              <ThemeToggle iconOnly />
              <div className="flex items-center gap-1.5 rounded-full border border-white/40 bg-foreground/[0.03] p-1 pr-2 dark:border-primary/20">
                <span className="relative flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-primary to-[#27e39a] text-xs font-extrabold text-[#071b17] shadow-sm">
                  {initials}
                  {user?.avatarUrl ? <Image src={user.avatarUrl} alt="" width={72} height={72} unoptimized className="absolute inset-0 h-full w-full object-cover" /> : null}
                </span>
                <span className="hidden max-w-[90px] truncate text-xs font-bold text-foreground md:inline">{displayName}</span>
              </div>
              <div className="flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary">
                <Activity className="h-3.5 w-3.5" /> <span className="hidden xl:inline">Secure session</span>
              </div>
              <DesktopWindowControls />
            </div>
          </div>
        </motion.header>

        <nav className={`dashboard-mobile-nav admin-mobile-nav fixed bottom-0 left-0 right-0 z-50 lg:hidden transition-[opacity,transform] duration-300 ${isSidebarOpen ? "" : "translate-y-full opacity-0 pointer-events-none"}`} aria-label="Admin navigation">
          <div className="dashboard-mobile-nav-inner mx-auto flex max-w-lg items-center gap-1 overflow-x-auto px-2 no-scrollbar">
            {navigation.slice(0, 4).map((item) => {
              const isActive = pathname === item.href || (item.href !== '/meraj4781' && pathname?.startsWith(`${item.href}/`) === true);
              return <div key={item.href} className="shrink-0"><Link href={item.href} onClick={() => setIsMobileMoreOpen(false)} aria-current={isActive ? 'page' : undefined} aria-label={item.label} title={item.label} className={`relative flex h-11 w-11 items-center justify-center rounded-full transition-colors ${isActive ? 'text-[#063b2c]' : 'text-foreground/55 hover:text-foreground'}`}>{isActive ? <span className="absolute inset-0 rounded-full bg-primary shadow-[0_4px_14px_rgba(22,199,132,0.3)]" aria-hidden="true" /> : null}<Icon name={item.icon} palette={item.color} className="relative z-10 h-[18px] w-[18px]" /></Link></div>;
            })}
            <button type="button" onClick={() => setIsMobileMoreOpen((open) => !open)} aria-label="More admin sections" aria-expanded={isMobileMoreOpen} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${isMobileMoreOpen || navigation.slice(4).some((item) => pathname === item.href || pathname?.startsWith(`${item.href}/`)) ? 'bg-primary text-[#063b2c]' : 'text-foreground/55'}`}><MoreHorizontal className="h-5 w-5" /></button>
          </div>
          <AnimatePresence>{isMobileMoreOpen ? <motion.div initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }} className="absolute bottom-[calc(100%+0.6rem)] left-3 right-3 mx-auto grid max-h-[min(60dvh,420px)] max-w-lg grid-cols-2 gap-1 overflow-y-auto rounded-2xl border border-foreground/10 bg-background/95 p-2 shadow-2xl backdrop-blur-2xl">
            {navigation.slice(4).map((item) => { const active = pathname === item.href || pathname?.startsWith(`${item.href}/`); return <Link key={item.href} href={item.href} onClick={() => setIsMobileMoreOpen(false)} className={`flex min-h-11 items-center gap-2 rounded-xl px-3 text-xs font-semibold ${active ? 'bg-primary/10 text-primary' : 'text-foreground/75 hover:bg-foreground/5'}`}><Icon name={item.icon} palette={item.color} className="h-4 w-4 shrink-0" /><span className="truncate">{item.label}</span></Link>; })}
            <Link href="/dashboard" onClick={() => setIsMobileMoreOpen(false)} className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-xs font-semibold text-foreground/75 hover:bg-foreground/5"><LayoutDashboard className="h-4 w-4" /> User workspace</Link>
          </motion.div> : null}</AnimatePresence>
        </nav>

        <main data-sidebar-open={isSidebarOpen} className={`admin-workspace min-w-0 px-3 pt-16 pb-24 sm:p-8 lg:pb-8 transition-[padding] duration-250 ease-[cubic-bezier(.22,1,.36,1)] ${isSidebarOpen ? 'lg:pl-[calc(76px+2rem)]' : 'lg:pl-[76px]'}`}>{children}</main>
      </div>
    </div>
  );
}
