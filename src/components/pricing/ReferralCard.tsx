"use client";

import { useEffect, useState } from "react";
import { ensureAccessToken } from "@/lib/auth";

type Referral = { code: string; invited: number; earned: number; rewards: { signup: number; purchaseReferrer: number; purchaseReferee: number } };

export default function ReferralCard() {
  const [referral, setReferral] = useState<Referral | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void ensureAccessToken()
      .then((token) => fetch("/api/account/referral", { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: "include" }))
      .then((response) => response.json())
      .then((data) => setReferral(data.success ? data.referral : null))
      .catch(() => {});
  }, []);

  if (!referral) return null;
  const link = `${window.location.origin}/signup?ref=${referral.code}`;
  const { signup, purchaseReferrer, purchaseReferee } = referral.rewards;

  return (
    <section className="rounded-3xl border border-foreground/10 bg-foreground/[0.02] p-6 space-y-4">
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
}
