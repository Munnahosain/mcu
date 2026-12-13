"use client";

import { useState, useEffect, Fragment } from "react";
import Link from "next/link";
import { ArrowRight, Check, Minus, Sparkles, Star, Layers, HelpCircle, ChevronDown, ShieldCheck } from "@/components/ui/icon-compat";
import { motion, AnimatePresence } from "framer-motion";
import MarketingChrome from "../../components/MarketingChrome";
import MarketingFooter from "../../components/MarketingFooter";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import { ensureAccessToken, getAuthUser } from "@/lib/auth";
import PaymentCheckoutModal from "@/components/PaymentCheckoutModal";
import { BILLING_OPTIONS, BILLING_SUFFIX, COMPARISON_CATEGORIES, FALLBACK_PLANS, type IPlanData } from "@/lib/pricing-plans";
import { INTERVALS, planPrice, type BillingInterval } from "@/server/credits/pricing";

const FAQS = [
  {
    q: "What is a credit?",
    a: "One credit pays for one downloaded item. Generating and previewing is free; you pay only when you take a file. Downloading the same item again within 24 hours is free. AI metadata does not use credits: it has its own file limit.",
  },
  {
    q: "Do credits expire?",
    a: "Monthly plan credits last one month, and on paid plans unused ones roll over for one more month. Credits you buy last 12 months. Referral and bonus credits last 90 days.",
  },
  {
    q: "Can I use my own API key?",
    a: "Yes. You can add your own Groq, Google Gemini, OpenAI, Mistral AI or OpenRouter keys in Settings.",
  },
  {
    q: "What happens when I run out of credits?",
    a: "Downloads that need a credit pause until your monthly credits renew, you upgrade, or you buy more. Creating and previewing keeps working.",
  },
  {
    q: "Can I buy just a few credits?",
    a: "Yes. Choose any amount from 50 to 10,000 on the plans page inside your dashboard.",
  },
  {
    q: "How do renewals work?",
    a: "Plans are paid by mobile payment for 1, 6 or 12 months and do not renew by themselves. After the period ends there are 3 extra days, then the account moves to Free. Bought credits stay.",
  },
];

export default function PricingPage() {
  const [billingCycle, setBillingCycle] = useState<BillingInterval>("month");
  const [plans, setPlans] = useState<IPlanData[]>(FALLBACK_PLANS);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [checkoutPlan, setCheckoutPlan] = useState<IPlanData | null>(null);
  const [paymentMessage, setPaymentMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    void ensureAccessToken().then((token) => {
      if (!cancelled) setIsLoggedIn(Boolean(token && getAuthUser()));
    });

    fetch("/api/plans")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.plans) && data.plans.length > 0) {
          setPlans(data.plans);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const toggleFaq = (idx: number) => {
    setOpenFaqIndex(openFaqIndex === idx ? null : idx);
  };

  return (
    <div className="liquid-page-shell min-h-screen pt-24 bg-background text-foreground">
      <MarketingChrome activePath="/pricing" />

      <main className="mx-auto max-w-7xl space-y-20 px-4 pb-24 sm:px-6 lg:px-8">
        {/* Header Section */}
        <div className="mx-auto max-w-3xl space-y-5 text-center pt-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-xs font-semibold text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            Transparent Bangladeshi Taka (৳ BDT) Pricing
          </div>

          <h1 className="liquid-title text-4xl font-extrabold tracking-tight md:text-6xl text-foreground">
            Simple pricing for serious stock creators.
          </h1>

          <p className="liquid-copy text-base md:text-lg text-foreground/70 max-w-2xl mx-auto leading-relaxed">
            Start free, upgrade when you need more AI power. Choose the plan that fits your workflow and scale your content production without unnecessary complexity.
          </p>

          {/* Billing Cycle Toggle */}
          <div className="pt-4 flex flex-col items-center justify-center gap-3">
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
          </div>
        </div>

        {/* Pricing Cards Grid (4 Plans) */}
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 items-stretch">
          {plans.map((plan) => {
            const monthlyPrice = Number(plan.monthlyPrice ?? plan.price ?? 0);
            const isFree = monthlyPrice === 0;
            const price = planPrice(plan, billingCycle);
            const isPopular = plan.isPopular || plan.slug === "pro";

            const savings = monthlyPrice * INTERVALS[billingCycle].months - price;

            const ctaHref = isFree
              ? (isLoggedIn ? "/dashboard" : "/signup")
              : `/signup?plan=${plan.slug}&cycle=${billingCycle}`;

            return (
              <div
                key={plan.slug || plan.name}
                className={`relative flex flex-col justify-between rounded-3xl border p-7 transition-all duration-300 ${
                  isPopular
                    ? "z-10 border-primary bg-primary/[0.04] shadow-[0_0_40px_rgba(22,199,132,0.18)] ring-2 ring-primary/60 lg:-translate-y-2"
                    : "border-foreground/10 bg-foreground/[0.02] hover:border-primary/40 hover:bg-foreground/[0.04] shadow-lg"
                }`}
              >
                {isPopular && (
                  <div className="absolute left-1/2 -top-3.5 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-primary px-4 py-1 text-[11px] font-black uppercase tracking-wider text-background shadow-md">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    {plan.badgeText || "MOST POPULAR"}
                  </div>
                )}

                <div>
                  {/* Title & Description */}
                  <div className="mb-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-2xl font-black text-foreground tracking-tight">{plan.name}</h3>
                      {plan.activeDeviceLimit && (
                        <span className="text-[10px] font-semibold text-foreground/50 border border-foreground/10 px-2 py-0.5 rounded-full">
                          {plan.activeDeviceLimit} {plan.activeDeviceLimit > 1 ? "devices" : "device"}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-foreground/60 min-h-[34px] leading-relaxed">
                      {plan.description}
                    </p>
                  </div>

                  <div className="h-px bg-foreground/10 my-4" />

                  {/* Price Block */}
                  <div className="my-5">
                    <div className="flex items-baseline gap-1 text-foreground">
                      <span className="text-4xl font-black tracking-tight">
                        {isFree ? "৳0" : `৳${price.toLocaleString()}`}
                      </span>
                      <span className="text-xs font-semibold text-foreground/50">
                        {isFree ? "Forever" : BILLING_SUFFIX[billingCycle]}
                      </span>
                    </div>

                    {!isFree && savings > 0 && (
                      <p className="mt-1.5 text-xs font-bold text-primary">Save ৳{savings.toLocaleString()}</p>
                    )}

                    {/* Credits Allocation & Quotas */}
                    <div className="mt-3 space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 rounded-xl border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
                        <Sparkles className="h-3.5 w-3.5" />
                        {plan.monthlyCredits.toLocaleString()} Credits / mo
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-foreground/60 px-1">
                        <span>Batch: <strong className="text-foreground">{plan.batchLimit || (isFree ? 5 : 25)} files</strong></span>
                        <span>Metadata: <strong className="text-foreground">{plan.metadataLimit ? `${plan.metadataLimit}/mo` : "Unlimited"}</strong></span>
                      </div>
                    </div>
                  </div>

                  {/* CTA Button */}
                  {isFree || !isLoggedIn ? <Link
                    href={ctaHref}
                    className={`mt-4 flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold transition-all ${
                      isPopular
                        ? "bg-primary text-background shadow-lg shadow-primary/30 hover:bg-primary-hover active:scale-[0.98]"
                        : "border border-primary/30 text-primary hover:bg-primary/10 active:scale-[0.98]"
                    }`}
                  >
                    <span>{plan.ctaText || (isFree ? "Get Started Free" : "Start Creating")}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link> : <button
                    type="button"
                    onClick={() => { setPaymentMessage(""); setCheckoutPlan(plan); }}
                    className={`mt-4 flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold transition-all ${isPopular ? "bg-primary text-background shadow-lg shadow-primary/30 hover:bg-primary-hover active:scale-[0.98]" : "border border-primary/30 text-primary hover:bg-primary/10 active:scale-[0.98]"}`}
                  >
                    <span>{plan.ctaText || "Start Creating"}</span><ArrowRight className="h-4 w-4" />
                  </button>}

                  {/* Explicit Features List */}
                  <div className="mt-6 space-y-2.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-foreground/40">
                      Features Included:
                    </p>
                    {plan.features.slice(0, 11).map((feat, idx) => (
                      <div key={idx} className="flex items-start gap-2.5 text-xs font-medium text-foreground/80">
                        <Check className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5 stroke-[2.5]" />
                        <span>{feat}</span>
                      </div>
                    ))}
                    {plan.features.length > 11 && (
                      <p className="text-[11px] text-foreground/50 font-medium pl-6">
                        + {plan.features.length - 11} more capabilities
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-6 mt-4 border-t border-foreground/5 text-center text-[11px] text-foreground/40 font-medium">
                  {isFree ? "No credit card required" : (plan.creditRolloverEnabled ? "Includes credit rollover" : "Instant activation")}
                </div>
              </div>
            );
          })}
        </div>

        {paymentMessage ? <div className="rounded-2xl border border-primary/30 bg-primary/10 p-4 text-center text-sm font-bold text-primary">Payment submitted successfully. Payment ID: {paymentMessage}. Verification is pending.</div> : null}

        {checkoutPlan ? <PaymentCheckoutModal plan={checkoutPlan} billingInterval={billingCycle} onClose={() => setCheckoutPlan(null)} onSubmitted={(paymentId) => { setPaymentMessage(paymentId); }} /> : null}

        {/* Feature Comparison Section */}
        <div className="mx-auto max-w-6xl rounded-3xl border border-foreground/10 bg-foreground/[0.02] p-6 sm:p-10 space-y-8 shadow-xl">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-foreground/5 px-3 py-1 text-xs font-semibold text-foreground/70">
              <Layers className="h-4 w-4 text-primary" /> Official Feature Matrix
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-foreground">
              Compare plans
            </h2>
            <p className="text-xs sm:text-sm text-foreground/60 max-w-xl mx-auto">
              *Unlimited metadata has a fair-use limit of 2,000 files a day.
            </p>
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

        {/* Pricing FAQ Section */}
        <div className="mx-auto max-w-4xl rounded-3xl border border-foreground/10 bg-foreground/[0.02] p-6 sm:p-10 space-y-6 shadow-xl">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-black text-foreground flex items-center justify-center gap-2">
              <HelpCircle className="h-6 w-6 text-primary" /> Frequently Asked Questions
            </h2>
            <p className="text-xs sm:text-sm text-foreground/60">Everything you need to know about credits, renewals, and features.</p>
          </div>

          <div className="space-y-3 max-w-3xl mx-auto pt-2">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div
                  key={idx}
                  className="rounded-2xl border border-foreground/10 bg-foreground/[0.02] overflow-hidden transition-colors"
                >
                  <button
                    onClick={() => toggleFaq(idx)}
                    className="w-full p-4 text-left font-bold text-xs sm:text-sm flex items-center justify-between gap-4 text-foreground hover:text-primary transition-colors"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? "rotate-180 text-primary" : "text-foreground/40"}`} />
                  </button>
                  <AnimatePresence>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="px-4 pb-4 text-xs sm:text-sm text-foreground/70 leading-relaxed border-t border-foreground/5 pt-3"
                      >
                        {faq.a}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom CTA Banner */}
        <div className="mx-auto max-w-5xl rounded-3xl border border-primary/30 bg-gradient-to-br from-primary/15 via-background to-primary/5 p-8 sm:p-12 text-center space-y-6 shadow-2xl relative overflow-hidden">
          <div className="absolute -top-16 -right-16 w-64 h-64 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 -left-16 w-64 h-64 bg-primary/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 space-y-3 max-w-2xl mx-auto">
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-foreground">
              Ready to build faster?
            </h2>
            <p className="text-sm sm:text-base text-foreground/70 leading-relaxed">
              Turn your stock workflow into a streamlined AI-powered production system.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center justify-center gap-4 pt-2">
            <Link
              href={isLoggedIn ? "/dashboard" : "/signup"}
              className="inline-flex items-center gap-2 rounded-2xl bg-primary px-6 py-3.5 text-xs sm:text-sm font-bold text-background shadow-lg shadow-primary/25 hover:bg-primary-hover active:scale-[0.98] transition-all"
            >
              <Sparkles className="h-4 w-4" />
              <span>Start Creating Free</span>
            </Link>

            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-2xl border border-foreground/15 bg-foreground/5 px-6 py-3.5 text-xs sm:text-sm font-bold text-foreground hover:bg-foreground/10 active:scale-[0.98] transition-all"
            >
              <ShieldCheck className="h-4 w-4 text-primary" />
              <span>Explore Platform</span>
            </Link>
          </div>
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
}
