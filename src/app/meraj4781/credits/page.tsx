"use client";

import { useState, useEffect, FormEvent } from "react";
import {
  Coins,
  Save,
  UserPlus,
  Loader2,
  Check,
  AlertCircle,
  Sparkles,
  ShieldAlert,
} from "@/components/ui/icon-compat";
import { CREDIT_COST_KEYS, DEFAULT_CREDIT_COSTS, type CreditCostKey } from "@/server/services/credit-costs";

const COST_LABELS: Record<CreditCostKey, string> = {
  three_d_generation: "3D Studio",
  grid_generation: "Grid Generator",
  palette_generation: "Palette Studio",
  knit_generation: "KnitCraft Studio",
  typebox_generation: "Typebox Studio",
  bento_generation: "Bento Lab & logo tools",
  ascii_generation: "ASCII Studio",
  trading_generation: "Trading Charts",
  splitter_export: "Vector Splitter",
  svg_motion: "SVG Motion",
  motion_generation: "Motion Studio",
  background_removal: "Background Remover",
  map_studio: "Map Studio",
  pattern_export: "Pattern Maker",
  presentation_export: "Presentation Studio",
  veo_video: "Veo video",
  prompt_export: "Prompt download",
};

export default function AdminCreditsPage() {
  const [costs, setCosts] = useState<Record<string, number>>({ ...DEFAULT_CREDIT_COSTS });
  const [loading, setLoading] = useState(true);
  const [savingCosts, setSavingCosts] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Manual User Adjustment Form
  const [targetUserId, setTargetUserId] = useState("");
  const [adjustAmount, setAdjustAmount] = useState("100");
  const [adjustReason, setAdjustReason] = useState("Promotional Bonus");
  const [adjustingUser, setAdjustingUser] = useState(false);
  const [adjustFeedback, setAdjustFeedback] = useState("");

  useEffect(() => {
    fetch("/api/admin/credits", { credentials: "include" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || "Unable to load credit costs.");
        if (data.success && data.creditCosts) {
          setCosts((prev) => ({ ...prev, ...data.creditCosts }));
        }
      })
      .catch((reason: unknown) => {
        setError(reason instanceof Error ? reason.message : "Unable to load credit costs.");
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSaveCosts = async (e: FormEvent) => {
    e.preventDefault();
    setSavingCosts(true);
    setMessage("");
    setError("");

    try {
      const res = await fetch("/api/admin/credits", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ creditCosts: costs }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to update costs");
      setMessage("Credit costs updated and applied server-side!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update costs");
    } finally {
      setSavingCosts(false);
    }
  };

  const handleManualAdjustment = async (e: FormEvent) => {
    e.preventDefault();
    setAdjustingUser(true);
    setAdjustFeedback("");

    try {
      const res = await fetch("/api/admin/credits", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "adjust_user",
          userId: targetUserId.trim(),
          amount: Number(adjustAmount),
          reason: adjustReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Adjustment failed");
      setAdjustFeedback(`Success: ${data.message} (New Balance: ${data.user.balance})`);
      setTargetUserId("");
    } catch (err) {
      setAdjustFeedback(`Error: ${err instanceof Error ? err.message : "Adjustment failed"}`);
    } finally {
      setAdjustingUser(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      {/* Header */}
      <div className="border-b border-white/10 pb-6">
        <p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">
          Economy &amp; Metering Controls
        </p>
        <h1 className="mt-1 text-3xl font-black text-white flex items-center gap-3">
          <Coins className="h-8 w-8 text-primary" />
          <span>Credit Cost &amp; Metering Management</span>
        </h1>
        <p className="mt-1 text-sm text-white/55">
          Set how many credits each download takes and adjust user balances.
        </p>
      </div>

      {message && (
        <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 text-sm text-primary flex items-center gap-2">
          <Check className="h-4 w-4" /> {message}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Cost Configuration Form */}
        <form
          onSubmit={handleSaveCosts}
          className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:p-8 backdrop-blur-xl space-y-6 shadow-xl"
        >
          <div className="flex items-center gap-2 text-base font-bold text-white">
            <Sparkles className="h-5 w-5 text-primary" />
            <span>Credits per downloaded item</span>
          </div>
          <p className="text-xs text-white/50">Creating and previewing is free. Use 0 to make a download free.</p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {CREDIT_COST_KEYS.map((key) => (
              <label key={key} className="block text-xs font-semibold text-white/60">
                {COST_LABELS[key]}
                <input
                  type="number"
                  min="0"
                  value={costs[key] ?? 0}
                  onChange={(event) => setCosts({ ...costs, [key]: Number(event.target.value) })}
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white outline-none focus:border-primary"
                />
              </label>
            ))}
          </div>

          <button
            type="submit"
            disabled={savingCosts}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary py-3 text-xs font-bold text-[#06251b] hover:bg-primary-hover active:scale-[0.98] transition-all shadow-lg shadow-primary/20"
          >
            {savingCosts ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>Save Credit Costs Configuration</span>
          </button>
        </form>

        {/* Manual Credit Adjustment Form */}
        <div className="space-y-6">
          <form
            onSubmit={handleManualAdjustment}
            className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:p-8 backdrop-blur-xl space-y-5 shadow-xl"
          >
            <div className="flex items-center gap-2 text-base font-bold text-white">
              <UserPlus className="h-5 w-5 text-primary" />
              <span>Manual User Credit Adjustment</span>
            </div>
            <p className="text-xs text-white/50">
              Directly grant bonus credits or deduct credits from a user with full ledger auditing.
            </p>

            <label className="block text-xs font-semibold text-white/60">
              User ID (MongoDB ObjectId) *
              <input
                required
                value={targetUserId}
                onChange={(e) => setTargetUserId(e.target.value)}
                placeholder="e.g. 66e8fa12b98f230012abcde4"
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white outline-none focus:border-primary"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block text-xs font-semibold text-white/60">
                Amount (+ / − Credits) *
                <input
                  type="number"
                  required
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  placeholder="e.g. 500 or -100"
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white outline-none focus:border-primary"
                />
              </label>

              <label className="block text-xs font-semibold text-white/60">
                Reason / Note *
                <input
                  required
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="e.g. Promotional Bonus"
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white outline-none focus:border-primary"
                />
              </label>
            </div>

            {adjustFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-bold ${
                  adjustFeedback.startsWith("Success")
                    ? "bg-primary/10 text-primary border border-primary/20"
                    : "bg-red-500/10 text-red-300 border border-red-500/20"
                }`}
              >
                {adjustFeedback}
              </div>
            )}

            <button
              type="submit"
              disabled={adjustingUser}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/10 py-3 text-xs font-bold text-primary hover:bg-primary/20 active:scale-[0.98] transition-all"
            >
              {adjustingUser ? <Loader2 className="h-4 w-4 animate-spin" /> : <Coins className="h-4 w-4" />}
              <span>Execute Credit Adjustment</span>
            </button>
          </form>

          {/* Guidelines Box */}
          <div className="rounded-3xl border border-white/5 bg-black/30 p-6 space-y-2 text-xs text-white/50">
            <h3 className="text-white font-bold flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-primary" /> Security &amp; Fail-Safe Rules
            </h3>
            <ul className="list-disc pl-4 space-y-1">
              <li>Credits are taken when a file is downloaded, not when it is generated.</li>
              <li>The same item is free to download again for 24 hours.</li>
              <li>Every credit adjustment is permanently recorded in the credit transaction ledger.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
