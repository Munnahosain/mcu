"use client";

import { useState, useEffect, Fragment } from "react";
import Link from "next/link";
import { ArrowRight, Check, Minus, ChevronDown } from "@/components/ui/icon-compat";
import { motion, AnimatePresence } from "framer-motion";
import MarketingChrome from "../../components/MarketingChrome";
import MarketingFooter from "../../components/MarketingFooter";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import { ensureAccessToken, getAuthUser } from "@/lib/auth";
import PaymentCheckoutModal from "@/components/PaymentCheckoutModal";
import ReferralCard from "@/components/pricing/ReferralCard";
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
    <div className="min-h-screen bg-background pt-24 text-foreground">
      <MarketingChrome activePath="/pricing" />

      <main className="mx-auto max-w-7xl space-y-16 px-4 sm:px-6 lg:px-8">
        {/* Header Section */}
        <div className="flex flex-col gap-6 pt-10 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-primary">Pricing in Bangladeshi Taka</p>
            <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-5xl">Simple pricing for serious stock creators.</h1>
            <p className="mt-4 text-sm leading-relaxed text-foreground/65">
              Start free and upgrade when you need more. Creating is free; a credit is used only when you download.
            </p>
          </div>
          <SegmentedToggle<BillingInterval>
            options={BILLING_OPTIONS}
            value={billingCycle}
            onChange={(val) => setBillingCycle(val)}
            size="md"
            className="w-full min-w-[280px] sm:w-auto"
            ariaLabel="Billing period"
          />
        </div>

        {/* Pricing Cards Grid (4 Plans) */}
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 items-stretch">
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
                className={`relative flex flex-col justify-between border p-6 transition-colors ${
                  isPopular
                    ? "border-primary bg-primary/[0.05]"
                    : "border-foreground/[0.1] bg-background/60 hover:border-primary/40"
                }`}
              >
                {isPopular && (
                  <div className="absolute -top-px left-6 -translate-y-1/2 whitespace-nowrap bg-primary px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white">
                    {plan.badgeText || "MOST POPULAR"}
                  </div>
                )}

                <div>
                  {/* Title & Description */}
                  <div className="mb-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-2xl font-black text-foreground tracking-tight">{plan.name}</h3>
                      {plan.activeDeviceLimit && (
                        <span className="text-[11px] font-semibold text-foreground/50 whitespace-nowrap">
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
                      <div className="text-sm font-bold text-primary">
                        {plan.monthlyCredits.toLocaleString()} Credits / mo
                      </div>
                      <div className="flex flex-col gap-0.5 text-xs text-foreground/60">
                        <span>Batch: <strong className="text-foreground">{plan.batchLimit || (isFree ? 5 : 25)} files</strong></span>
                        <span>Metadata: <strong className="text-foreground">{plan.metadataLimit ? `${plan.metadataLimit}/mo` : "Unlimited"}</strong></span>
                      </div>
                    </div>
                  </div>

                  {/* CTA Button */}
                  {isFree || !isLoggedIn ? <Link
                    href={ctaHref}
                    className={`mt-4 flex w-full items-center justify-center gap-2 rounded-full px-4 py-3 text-xs font-bold transition-colors ${
                      isPopular
                        ? "bg-primary text-white hover:bg-primary/90"
                        : "border border-primary/30 text-primary hover:bg-primary/10"
                    }`}
                  >
                    <span>{plan.ctaText || (isFree ? "Get Started Free" : "Start Creating")}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link> : <button
                    type="button"
                    onClick={() => { setPaymentMessage(""); setCheckoutPlan(plan); }}
                    className={`mt-4 flex w-full items-center justify-center gap-2 rounded-full px-4 py-3 text-xs font-bold transition-colors ${isPopular ? "bg-primary text-white hover:bg-primary/90" : "!border !border-primary/30 text-primary hover:bg-primary/10"}`}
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

        {paymentMessage ? <div className="border border-primary/30 bg-primary/10 p-4 text-center text-sm font-bold text-primary">Payment submitted successfully. Payment ID: {paymentMessage}. Verification is pending.</div> : null}

        {checkoutPlan ? <PaymentCheckoutModal plan={checkoutPlan} billingInterval={billingCycle} onClose={() => setCheckoutPlan(null)} onSubmitted={(paymentId) => { setPaymentMessage(paymentId); }} /> : null}

        <ReferralCard marketing />

        {/* Feature Comparison Section */}
        <div className="space-y-6">
          <div>
            <h2 className="text-2xl font-black tracking-tight sm:text-4xl">Compare plans</h2>
            <p className="mt-3 text-sm text-foreground/65">*Unlimited metadata has a fair-use limit of 2,000 files a day.</p>
          </div>

          <div className="custom-scrollbar overflow-x-auto border border-foreground/[0.1] bg-background/60">
            <table className="w-full text-left text-xs border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-foreground/10 text-foreground/70 font-semibold text-[11px]">
                  <th className="py-3 px-4 w-2/5">Feature / Capability</th>
                  <th className="py-3 px-4 text-center">Free</th>
                  <th className="py-3 px-4 text-center">Creator</th>
                  <th className="py-3 px-4 text-center text-primary font-black bg-primary/5">Pro</th>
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
        <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
          <div>
            <h2 className="text-2xl font-black tracking-tight sm:text-4xl">Frequently asked questions</h2>
            <p className="mt-3 text-sm text-foreground/65">Credits, renewals and features.</p>
          </div>

          <div className="border-t border-foreground/[0.1]">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div
                  key={idx}
                  className="overflow-hidden border-b border-foreground/[0.1]"
                >
                  <button
                    onClick={() => toggleFaq(idx)}
                    className="w-full py-4 text-left font-bold text-xs sm:text-sm flex items-center justify-between gap-4 text-foreground hover:text-primary transition-colors"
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
                        className="pb-4 text-xs sm:text-sm text-foreground/70 leading-relaxed"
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
        <div className="border border-primary/25 bg-primary/[0.06] p-8 sm:p-14">
          <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Ready to build faster?</h2>
          <p className="mt-3 text-sm leading-relaxed text-foreground/70">Start with the free plan and upgrade when your work needs more.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={isLoggedIn ? "/dashboard" : "/signup"} className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-bold text-white hover:bg-primary/90">
              Start Creating Free <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/dashboard" className="inline-flex items-center gap-2 rounded-full border border-foreground/20 bg-background/50 px-7 py-3.5 text-sm font-bold hover:border-primary hover:text-primary">
              Explore Platform
            </Link>
          </div>
        </div>
      </main>

      <div className="h-20" />
      <MarketingFooter />
    </div>
  );
}
