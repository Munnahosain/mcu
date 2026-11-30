"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, ArrowRight, ArrowUpRight, BarChart3, CheckCircle2, Clock3, CreditCard, LifeBuoy, ShieldCheck, Users, UserRoundPlus } from "@/components/ui/icon-compat";
import { ensureAccessToken } from "@/lib/auth";

type Overview = {
  stats: { totalUsers: number; activeUsers: number; suspendedUsers: number; bannedUsers: number; admins: number };
  recentUsers: Array<{ _id: string; name: string; email: string; role: string; status: string; createdAt: string }>;
};

const cards = [
  { label: "Total users", key: "totalUsers" as const, icon: Users, iconStyle: "bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300" },
  { label: "Active users", key: "activeUsers" as const, icon: CheckCircle2, iconStyle: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300" },
  { label: "Admins & support", key: "admins" as const, icon: ShieldCheck, iconStyle: "bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300" },
  { label: "Suspended / banned", key: "suspendedUsers" as const, icon: Activity, iconStyle: "bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300" },
];

const quickLinks = [
  { label: "Manage users", detail: "Accounts, roles and access", href: "/meraj4781/users", icon: Users, iconStyle: "bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300" },
  { label: "Review payments", detail: "Check recent transactions", href: "/meraj4781/payments", icon: CreditCard, iconStyle: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300" },
  { label: "Support inbox", detail: "Resolve customer requests", href: "/meraj4781/support", icon: LifeBuoy, iconStyle: "bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300" },
  { label: "Platform analytics", detail: "Review usage and activity", href: "/meraj4781/analytics", icon: BarChart3, iconStyle: "bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300" },
];

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void ensureAccessToken().then((token) => fetch("/api/admin/overview", {
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })).then(async (response) => {
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load admin overview.");
      if (!cancelled) setData(payload);
    }).catch((reason: unknown) => {
      if (!cancelled) setError(reason instanceof Error ? reason.message : "Unable to load admin overview.");
    });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-7 pb-4 text-foreground">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">MCUSTOCK AI · Admin workspace</p>
          <h1 className="mt-1.5 text-3xl font-black tracking-tight sm:text-4xl">Control center</h1>
          <p className="mt-1.5 max-w-xl text-sm text-foreground/60">Review platform health, manage users, and follow up on payments and support.</p>
        </div>
        <Link href="/meraj4781/users" className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-[#06251b] shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:self-auto"><UserRoundPlus className="h-4 w-4" /> Manage users</Link>
      </section>

      {error ? <div role="alert" className="rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-200">{error}</div> : null}

      <section aria-label="Platform summary" className="grid grid-cols-2 gap-3 xl:grid-cols-4 xl:gap-4">
        {cards.map(({ label, key, icon: Icon, iconStyle }) => (
          <article key={key} className="min-w-0 rounded-2xl border border-foreground/[0.09] bg-background/80 p-3.5 shadow-[0_4px_18px_rgba(20,50,35,.045)] sm:p-5">
            <div className="flex items-center gap-3"><span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconStyle}`}><Icon className="h-[18px] w-[18px]" /></span><div className="min-w-0"><p className="text-[11px] font-semibold leading-tight text-foreground/55 sm:text-xs">{label}</p><p className="mt-1 truncate text-xl font-black tabular-nums sm:text-2xl">{data ? (key === "suspendedUsers" ? `${data.stats.suspendedUsers} / ${data.stats.bannedUsers}` : data.stats[key].toLocaleString()) : "—"}</p></div></div>
          </article>
        ))}
      </section>

      <section>
        <div className="mb-3"><h2 className="text-lg font-extrabold tracking-tight">Admin shortcuts</h2><p className="mt-0.5 text-xs text-foreground/55">Common tasks in one tap.</p></div>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {quickLinks.map(({ label, detail, href, icon: Icon, iconStyle }) => <Link key={label} href={href} className="group flex min-h-[94px] min-w-0 items-center gap-3 rounded-2xl border border-foreground/[0.09] bg-background/80 p-3.5 shadow-[0_4px_18px_rgba(20,50,35,.04)] transition hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-md sm:p-4"><span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconStyle}`}><Icon className="h-[18px] w-[18px]" /></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold sm:text-sm">{label}</span><span className="mt-1 hidden truncate text-[11px] text-foreground/50 sm:block">{detail}</span></span><ArrowUpRight className="h-4 w-4 shrink-0 text-foreground/35 transition group-hover:text-primary" /></Link>)}
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-foreground/[0.09] bg-background/80 shadow-[0_4px_18px_rgba(20,50,35,.04)]">
        <div className="flex items-center justify-between gap-4 border-b border-foreground/[0.08] px-4 py-4 sm:px-5"><div><p className="text-[10px] font-bold uppercase tracking-[0.17em] text-primary">Latest accounts</p><h2 className="mt-1 text-lg font-extrabold">Recently joined</h2></div><Link href="/meraj4781/users" className="flex h-9 w-9 items-center justify-center rounded-full border border-foreground/10 text-foreground/60 transition hover:border-primary/30 hover:text-primary" aria-label="View all users" title="View all users"><ArrowRight className="h-4 w-4" /></Link></div>
        {data?.recentUsers.length ? <>
          <div className="hidden overflow-x-auto sm:block"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-foreground/[0.025] text-[10px] font-bold uppercase tracking-wide text-foreground/45"><tr><th className="px-5 py-3">User</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Status</th><th className="px-5 py-3 text-right">Joined</th></tr></thead><tbody>{data.recentUsers.slice(0, 8).map((user) => <tr key={user._id} className="border-t border-foreground/[0.07] transition hover:bg-primary/[0.025]"><td className="px-5 py-3.5"><p className="text-xs font-bold">{user.name || "Unnamed user"}</p><p className="mt-0.5 text-[10px] text-foreground/50">{user.email}</p></td><td className="px-4 py-3.5 text-xs capitalize text-foreground/65">{user.role.replaceAll("_", " ")}</td><td className="px-4 py-3.5"><span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${user.status === "active" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-amber-500/10 text-amber-700 dark:text-amber-300"}`}>{user.status}</span></td><td className="px-5 py-3.5 text-right text-xs text-foreground/55">{formatDate(user.createdAt)}</td></tr>)}</tbody></table></div>
          <div className="divide-y divide-foreground/[0.07] sm:hidden">{data.recentUsers.slice(0, 8).map((user) => <article key={user._id} className="flex items-center gap-3 px-4 py-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-xs font-extrabold text-sky-700 dark:text-sky-300">{user.name.trim().slice(0, 1).toUpperCase() || "U"}</span><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{user.name || "Unnamed user"}</p><p className="truncate text-[10px] text-foreground/50">{user.email}</p></div><div className="shrink-0 text-right"><span className="block text-[10px] font-bold capitalize text-foreground/65">{user.role.replaceAll("_", " ")}</span><span className="mt-1 inline-flex items-center gap-1 text-[9px] text-foreground/45"><Clock3 className="h-3 w-3" />{formatDate(user.createdAt)}</span></div></article>)}</div>
        </> : <div className="px-5 py-10 text-center text-sm text-foreground/50">{data ? "No accounts to show yet." : "Loading platform data…"}</div>}
        <div className="border-t border-foreground/[0.07] px-4 py-3 text-center sm:px-5"><Link href="/meraj4781/users" className="text-xs font-bold text-primary hover:underline">View all users</Link></div>
      </section>
    </div>
  );
}
