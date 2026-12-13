"use client";

import { useState } from "react";
import { CUSTOM_CREDITS, customCreditPrice } from "@/server/credits/pricing";

export default function BuyCreditsCard({ onBuy }: { onBuy: (credits: number) => void }) {
  const [credits, setCredits] = useState(500);
  return (
    <section className="rounded-3xl border border-foreground/10 bg-foreground/[0.02] p-6 space-y-4">
      <div>
        <h2 className="text-lg font-black text-foreground">Buy credits</h2>
        <p className="mt-1 text-xs text-foreground/60">Choose how many you need. Bought credits last 12 months.</p>
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-2xl font-black text-foreground">{credits.toLocaleString()} credits</span>
        <span className="text-lg font-black text-primary">৳{customCreditPrice(credits).toLocaleString()}</span>
      </div>
      <input type="range" min={CUSTOM_CREDITS.min} max={CUSTOM_CREDITS.max} step={CUSTOM_CREDITS.step} value={credits} onChange={(event) => setCredits(Number(event.target.value))} aria-label="Number of credits" className="w-full accent-primary" />
      <button type="button" onClick={() => onBuy(credits)} className="w-full rounded-2xl bg-primary px-4 py-3 text-xs font-bold text-background hover:bg-primary-hover">Buy with mobile payment</button>
    </section>
  );
}
