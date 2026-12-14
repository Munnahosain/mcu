"use client";

import { useState, useEffect, Fragment } from "react";
import Link from "next/link";
import {
  Check,
  Crown,
  Sparkles,
  Star,
  ArrowRight,
  Layers,
  CreditCard,
  Loader2,
  Minus,
  X,
  ShieldCheck,
} from "@/components/ui/icon-compat";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import PaymentCheckoutModal from "@/components/PaymentCheckoutModal";
import BuyCreditsCard from "@/components/pricing/BuyCreditsCard";
import ReferralCard from "@/components/pricing/ReferralCard";
import { BILLING_OPTIONS, BILLING_SUFFIX, COMPARISON_CATEGORIES, FALLBACK_PLANS, type IPlanData } from "@/lib/pricing-plans";
import { INTERVALS, planPrice, type BillingInterval } from "@/server/credits/pricing";

export default function DashboardPricingPage() {
  const [billingCycle, setBillingCycle] = useState<BillingInterval>("month");
  const [plans, setPlans] = useState<IPlanData[]>(FALLBACK_PLANS);
  const [currentPlanSlug, setCurrentPlanSlug] = useState<string>("free");
  const [subscribingSlug, setSubscribingSlug] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [checkout, setCheckout] = useState<{ plan?: IPlanData; credits?: number } | null>(null);

  useEffect(() => {
    fetch("/api/plans")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.plans) && data.plans.length > 0) {
          setPlans(data.plans);
        }
      })
      .catch(() => {});

    fetch("/api/account/billing")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.plan) {
          setCurrentPlanSlug(data.plan.slug || "free");
          const interval = data.subscription?.billingInterval;
          if (interval === "year" || interval === "half_year") setBillingCycle(interval);
        }
      })
      .catch(() => {});
  }, []);

  const handleSelectPlan = async (plan: IPlanData) => {
    if (plan.slug === currentPlanSlug && plan.slug === "free") return;

    setFeedbackMessage(null);

    // Free plan: Instant switch without payment
    if (plan.slug === "free") {
      setSubscribingSlug(plan.slug);
      try {
        const res = await fetch("/api/plans/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "activate_free" }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || "Failed to switch plan");
        setCurrentPlanSlug("free");
        setFeedbackMessage({ type: "success", text: "Successfully switched to Free plan!" });
        window.dispatchEvent(new CustomEvent("mcustock:credits-updated"));
      } catch (err) {
        setFeedbackMessage({ type: "error", text: err instanceof Error ? err.message : "Failed to switch plan" });
      } finally {
        setSubscribingSlug(null);
      }
      return;
    }

    setCheckout({ plan });
  };

  return (
    <div className="studio-account-workspace w-full max-w-7xl mx-auto space-y-6 pb-24 pt-2 font-sans">
      {/* Header Banner */}
      <div className="flex flex-col gap-4 border-b border-foreground/10 pb-5 pt-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
          <Crown className="h-4 w-4" /> Plans
        </div>
        <h1 className="mt-1 text-2xl font-black tracking-tight text-foreground sm:text-3xl">
          Choose a plan
        </h1>
        <p className="mt-1 text-sm text-foreground/60">
          Compare plans and submit payment securely in your workspace.
        </p>
        </div>

        {feedbackMessage && (
          <div
            className={`p-4 rounded-2xl text-xs font-bold transition-all ${
              feedbackMessage.type === "success"
                ? "bg-primary/15 text-primary border border-primary/30"
                : "bg-red-500/15 text-red-400 border border-red-500/30"
            }`}
          >
            {feedbackMessage.text}
          </div>
        )}

        {/* Monthly / Yearly Billing Toggle */}
        <div className="flex flex-col items-start gap-3 sm:items-end">
          <div className="flex items-center justify-center gap-3">
            <SegmentedToggle<BillingInterval>
              options={BILLING_OPTIONS}
              value={billingCycle}
              onChange={(val) => setBillingCycle(val)}
              size="md"
              className="w-auto min-w-[280px]"
              ariaLabel="Billing period"
            />
          </div>

          <Link
            href="/dashboard/billing"
            className="studio-hbtn inline-flex items-center gap-1.5 text-xs font-bold"
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span>Manage billing &amp; view credit transactions &rarr;</span>
          </Link>
        </div>
      </div>

      {/* Pricing Cards Grid (4 Plans) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
        {plans.map((plan) => {
          const monthlyPrice = Number(plan.monthlyPrice ?? plan.price ?? 0);
          const isCurrent = plan.slug === currentPlanSlug;
          const isFree = monthlyPrice === 0;
          const price = planPrice(plan, billingCycle);
          const displayPrice = Number.isFinite(price) ? price : 0;
          const isPopular = plan.isPopular || plan.slug === "pro";
          const isSubmitting = subscribingSlug === plan.slug;

          const savings = monthlyPrice * INTERVALS[billingCycle].months - price;

          return (
            <div
              key={plan.slug || plan.name}
              className={`relative rounded-3xl border p-6 flex flex-col justify-between transition-all duration-300 ${
                isCurrent
                  ? "border-primary/80 bg-primary/[0.06] ring-2 ring-primary/40 shadow-xl"
                  : isPopular
                  ? "border-primary bg-primary/[0.03] shadow-[0_0_35px_rgba(22,199,132,0.16)] ring-1 ring-primary/40 lg:-translate-y-1"
                  : "border-foreground/10 bg-foreground/[0.02] hover:border-primary/40 shadow-lg"
              }`}
            >
              {isPopular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-primary text-background font-black text-[10px] tracking-widest uppercase shadow-md flex items-center gap-1.5">
                  <Star className="h-3 w-3 fill-current" /> {plan.badgeText || "MOST POPULAR"}
                </div>
              )}

              {isCurrent && !isPopular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-foreground/20 text-foreground font-black text-[10px] tracking-widest uppercase border border-foreground/30 shadow-md">
                  CURRENT PLAN
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xl font-black text-foreground">{plan.name}</h2>
                    {plan.activeDeviceLimit && (
                      <span className="text-[10px] font-semibold text-foreground/50 border border-foreground/10 px-2 py-0.5 rounded-full">
                        {plan.activeDeviceLimit} {plan.activeDeviceLimit > 1 ? "devices" : "device"}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-foreground/60 min-h-[34px] leading-relaxed">
                    {plan.description}
                  </p>
                </div>

                <div className="pt-2 border-t border-foreground/10">
                  <div className="flex items-baseline gap-1 text-foreground">
                    <span className="text-3xl sm:text-4xl font-black tracking-tight">
                      {isFree ? "৳0" : `৳${displayPrice.toLocaleString()}`}
                    </span>
                    <span className="text-xs font-semibold text-foreground/50">
                      {isFree ? "Forever" : BILLING_SUFFIX[billingCycle]}
                    </span>
                  </div>

                  {!isFree && savings > 0 && (
                    <p className="mt-1 text-xs font-bold text-primary">Save ৳{savings.toLocaleString()}</p>
                  )}

                  <div className="mt-2.5 space-y-1">
                    <div className="inline-flex items-center gap-1.5 rounded-xl border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
                      <Sparkles className="h-3 w-3" />
                      {(plan.monthlyCredits ?? 0).toLocaleString()} Credits / mo
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-foreground/60 px-1">
                      <span>Batch: <strong className="text-foreground">{plan.batchLimit || (isFree ? 5 : 25)} files</strong></span>
                      <span>Metadata: <strong className="text-foreground">{plan.metadataLimit ? `${plan.metadataLimit}/mo` : "Unlimited"}</strong></span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isSubmitting || (isCurrent && isFree)}
                  onClick={() => handleSelectPlan(plan)}
                  className={`w-full py-3 px-4 rounded-2xl text-xs font-bold tracking-wide transition-all flex items-center justify-center gap-2 ${
                    isCurrent && isFree
                      ? "bg-foreground/10 text-foreground/50 cursor-default"
                      : isPopular
                      ? "bg-primary text-background hover:bg-primary-hover shadow-lg shadow-primary/25 active:scale-[0.98]"
                      : "border border-primary/30 text-primary hover:bg-primary/10 active:scale-[0.98]"
                  }`}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Processing...</span>
                    </>
                  ) : isCurrent ? (
                    <span>{isFree ? "Active Plan" : "Extend Plan"}</span>
                  ) : (
                    <>
                      <span>{isFree ? "Switch to Free" : `Upgrade to ${plan.name}`}</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                {/* Feature Checklist */}
                <div className="space-y-2.5 pt-4 border-t border-foreground/10">
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-primary/70 block">
                    Included Capabilities:
                  </span>
                  {plan.features.slice(0, 10).map((feat, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs font-medium text-foreground/80">
                      <Check className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5 stroke-[2.5]" />
                      <span>{feat}</span>
                    </div>
                  ))}
                  {plan.features.length > 10 && (
                    <p className="text-[10px] text-foreground/40 font-medium pl-5">
                      + {plan.features.length - 10} more capabilities
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-4 text-center text-[11px] text-foreground/40 font-medium border-t border-foreground/5 mt-4">
                {isFree ? "No payment needed" : (plan.creditRolloverEnabled ? "Includes credit rollover" : "Instant activation")}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2 items-start">
        <BuyCreditsCard onBuy={(credits) => setCheckout({ credits })} />
        <ReferralCard />
      </div>

      {/* Feature Comparison Table */}
      <div className="rounded-3xl border border-foreground/10 bg-foreground/[0.02] p-6 sm:p-10 space-y-6 shadow-xl">
        <div className="text-center space-y-1">
          <h2 className="text-xl sm:text-2xl font-black text-foreground flex items-center justify-center gap-2">
            <Layers className="h-5 w-5 text-primary" /> Official Feature Matrix
          </h2>
          <p className="text-xs text-foreground/50">*Unlimited metadata has a fair-use limit of 2,000 files a day.</p>
        </div>

        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left text-xs border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-foreground/10 text-foreground/70 font-semibold text-[11px]">
                <th className="py-3 px-4 w-2/5">Feature / Capability</th>
                <th className="py-3 px-4 text-center">Free</th>
                <th className="py-3 px-4 text-center">Creator</th>
                <th className="py-3 px-4 text-center text-primary font-black bg-primary/5 rounded-t-xl">Pro</th>
                <th className="py-3 px-4 text-center">Studio</th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON_CATEGORIES.map((cat, ci) => (
                <Fragment key={ci}>
                  <tr>
                    <td colSpan={5} className="pt-6 pb-2 px-4 font-bold text-primary text-xs uppercase tracking-wider bg-foreground/[0.02]">
                      {cat.category}
                    </td>
                  </tr>
                  {cat.items.map((item, ii) => (
                    <tr key={ii} className="border-b border-foreground/5 hover:bg-foreground/[0.02] transition-colors">
                      <td className="py-3 px-4 font-medium text-foreground/80">{item.name}</td>
                      <td className="py-3 px-4 text-center text-foreground/60">
                        {item.free === "✓" ? <Check className="h-4 w-4 text-primary mx-auto stroke-[2.5]" /> : item.free === "—" ? <Minus className="h-4 w-4 text-foreground/25 mx-auto" /> : item.free}
                      </td>
                      <td className="py-3 px-4 text-center text-foreground/80 font-medium">
                        {item.creator === "✓" ? <Check className="h-4 w-4 text-primary mx-auto stroke-[2.5]" /> : item.creator === "—" ? <Minus className="h-4 w-4 text-foreground/25 mx-auto" /> : item.creator}
                      </td>
                      <td className="py-3 px-4 text-center text-primary font-bold bg-primary/5">
                        {item.pro === "✓" ? <Check className="h-4 w-4 text-primary mx-auto stroke-[2.5]" /> : item.pro === "—" ? <Minus className="h-4 w-4 text-foreground/25 mx-auto" /> : item.pro}
                      </td>
                      <td className="py-3 px-4 text-center text-foreground font-semibold">
                        {item.studio === "✓" ? <Check className="h-4 w-4 text-primary mx-auto stroke-[2.5]" /> : item.studio === "—" ? <Minus className="h-4 w-4 text-foreground/25 mx-auto" /> : item.studio}
                      </td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {checkout ? (
        <PaymentCheckoutModal plan={checkout.plan} billingInterval={billingCycle} credits={checkout.credits} onClose={() => setCheckout(null)} />
      ) : null}
    </div>
  );
}
