"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ensureAccessToken, getAuthUser } from "@/lib/auth";

type Referral = { code: string; invited: number; earned: number; rewards: { signup: number; purchaseReferrer: number; purchaseReferee: number } };

function subscribeToAuth(callback: () => void) {
  window.addEventListener("mcustock-auth-changed", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("mcustock-auth-changed", callback);
    window.removeEventListener("storage", callback);
  };
}

export default function ReferralCard({ marketing = false, className }: { marketing?: boolean; className?: string }) {
  const userId = useSyncExternalStore(subscribeToAuth, () => getAuthUser()?.email ?? "", () => "");
  const [referral, setReferral] = useState<Referral | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!userId) return;
    void ensureAccessToken()
      .then((token) => fetch("/api/account/referral", { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: "include" }))
      .then((response) => response.json())
      .then((data) => setReferral(data.success ? data.referral : null))
      .catch(() => {});
  }, [userId]);

  if (!userId || !referral) return null;
  const link = `${window.location.origin}/signup?ref=${referral.code}`;
  const { signup, purchaseReferrer, purchaseReferee } = referral.rewards;

  const card = (
    <section className={`${marketing ? "border border-primary/25 bg-primary/[0.06] p-6 sm:p-8" : "rounded-3xl border border-foreground/10 bg-foreground/[0.02] p-6"} space-y-4`}>
      <div>
        <h2 className="text-lg font-black text-foreground">Invite friends</h2>
        <p className="mt-1 text-xs text-foreground/60">
          You both get {signup} credits when a friend joins and makes a first download. When they buy a plan, you get {purchaseReferrer} and they get {purchaseReferee}.
        </p>
      </div>
      <div className="flex gap-2">
        <input readOnly value={link} aria-label="Your invite link" onFocus={(event) => event.target.select()} className="min-w-0 flex-1 rounded-xl border border-foreground/15 bg-background px-3 py-2 text-xs text-foreground" />
        <button type="button" onClick={() => { void navigator.clipboard.writeText(link).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); }); }} className="rounded-xl border border-primary/30 px-4 text-xs font-bold text-primary hover:bg-primary/10">{copied ? "Copied" : "Copy"}</button>
      </div>
      <p className="text-xs text-foreground/60">{referral.invited} joined · {referral.earned} credits earned</p>
    </section>
  );

  return className ? <div className={className}>{card}</div> : card;
}
