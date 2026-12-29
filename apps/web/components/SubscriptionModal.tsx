"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Crown,
  Lock,
  Sparkles,
  Tag,
  X,
  AlertCircle,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

type Plan = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  duration_days: number;
  price_inr: number | null;
  badge_text: string | null;
  features: string[];
};

type PlansResponse = {
  access: {
    hasFullAccess: boolean;
    accessType: string;
    demoTestsUsed: number;
    demoTestsLimit: number;
    demoTestsRemaining: number;
    subscriptionStatus: string;
    planCode: string | null;
  };
  plans: Plan[];
  coupons: Array<{
    id: string;
    code: string;
    title: string;
    discount_percent: number;
  }>;
};

export default function SubscriptionModal({
  open,
  onClose,
  reason,
  onUpdated,
}: {
  open: boolean;
  onClose: () => void;
  reason?: string;
  onUpdated?: () => void;
}) {
  const [data, setData] = useState<PlansResponse | null>(null);
  const [selectedPlanCode, setSelectedPlanCode] = useState("INDIVIDUAL_ANNUAL");
  const [couponCode, setCouponCode] = useState("");
  const [couponMessage, setCouponMessage] = useState("");
  const [checkoutInfo, setCheckoutInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [unauthenticated, setUnauthenticated] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError("");
    setCheckoutInfo("");
    setCouponMessage("");
    setUnauthenticated(false);

    void apiFetch<PlansResponse>("/student/subscription/plans")
      .then((res) => {
        setData(res);
        if (res.plans?.length > 0) {
          const annual = res.plans.find((p) => p.code === "INDIVIDUAL_ANNUAL");
          setSelectedPlanCode((annual ?? res.plans[0]).code);
        }
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : "";
        if (msg.toLowerCase().includes("session")) {
          setUnauthenticated(true);
        } else {
          setError(msg || "Unable to load subscription plans.");
        }
      })
      .finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  async function handleValidateCoupon() {
    setError("");
    setCouponMessage("");
    if (!couponCode.trim()) return;
    try {
      const res = await apiFetch<{
        valid: boolean;
        discountPercent: number;
        message: string;
      }>("/rewards/coupons/validate", {
        method: "POST",
        body: JSON.stringify({
          code: couponCode.trim().toUpperCase(),
          planCode: selectedPlanCode,
        }),
      });
      setCouponMessage(`${res.discountPercent}% discount verified: ${res.message}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to verify coupon code."
      );
    }
  }

  async function handleProceed(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setCheckoutInfo("");
    try {
      const res = await apiFetch<{
        status: string;
        plan: Plan;
        message: string;
      }>("/student/subscription/checkout-intent", {
        method: "POST",
        body: JSON.stringify({
          planCode: selectedPlanCode,
          couponCode: couponCode.trim() || undefined,
        }),
      });
      setCheckoutInfo(res.message);
      onUpdated?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to start subscription."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
        {/* Top Banner */}
        <div className="relative bg-gradient-to-br from-[#061f40] via-[#0b2f5c] to-[#17468a] p-6 text-white sm:p-8">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close subscription popup"
            className="absolute right-4 top-4 rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
          >
            <X size={18} />
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-300/35 bg-blue-500/25 px-3 py-1 text-xs font-bold text-blue-100">
            <Crown size={13} /> Unlock Full Exam Preparation
          </div>

          <h2 className="mt-3 text-2xl font-extrabold sm:text-3xl">
            Subscribe to Unlock All Features
          </h2>
          <p className="mt-1.5 text-sm text-blue-100/85">
            {reason ||
              "Get unlimited access to complete subject syllabi, topic & chapter self-practice, platform mock tests, analytics, and achievement badges."}
          </p>

          {data?.access && !data.access.hasFullAccess && (
            <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold">
              <Lock size={14} className="text-sky-300" />
              Demo Tests Used: {data.access.demoTestsUsed} /{" "}
              {data.access.demoTestsLimit} (15 questions each)
            </div>
          )}
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
              <AlertCircle size={16} className="shrink-0" /> {error}
            </div>
          )}

          {checkoutInfo && (
            <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900 space-y-1">
              <p className="font-bold">Plan Selection Saved</p>
              <p className="text-xs leading-5 text-blue-800">{checkoutInfo}</p>
            </div>
          )}

          {unauthenticated ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center space-y-4">
              <Sparkles className="mx-auto text-blue-700" size={28} />
              <h3 className="text-lg font-bold text-slate-900">
                Create your account or sign in to subscribe
              </h3>
              <p className="text-sm text-slate-600">
                Sign up once to track your demo tests, select a subscription
                plan, and unlock full access.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <Link
                  href="/register"
                  className="rounded-xl bg-[#073568] px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-900"
                >
                  Create Account
                </Link>
                <Link
                  href="/login"
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Sign In
                </Link>
              </div>
            </div>
          ) : loading ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Loading subscription plans...
            </p>
          ) : (
            <form onSubmit={handleProceed} className="space-y-6">
              <div className="grid gap-4 md:grid-cols-3">
                {(data?.plans ?? []).map((plan) => {
                  const selected = selectedPlanCode === plan.code;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSelectedPlanCode(plan.code)}
                      className={`flex flex-col justify-between rounded-2xl border p-5 text-left transition ${
                        selected
                          ? "border-blue-600 bg-blue-50/70 ring-2 ring-blue-100 shadow-sm"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold uppercase text-blue-700">
                            {plan.duration_days} Days
                          </span>
                          {plan.badge_text && (
                            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                              {plan.badge_text}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-2 text-lg font-extrabold text-slate-900">
                          {plan.name}
                        </h3>
                        {plan.price_inr !== null && Number(plan.price_inr) > 0 ? (
                          <p className="mt-1 text-xl font-black text-[#073568]">
                            ₹{Number(plan.price_inr).toLocaleString("en-IN")}
                          </p>
                        ) : (
                          <p className="mt-1 text-xs font-semibold text-slate-500">
                            Subscription Plan
                          </p>
                        )}
                        <p className="mt-2 text-xs leading-5 text-slate-500">
                          {plan.description}
                        </p>
                      </div>

                      <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-700">
                        {(plan.features ?? []).slice(0, 4).map((feat) => (
                          <li key={feat} className="flex items-start gap-1.5">
                            <CheckCircle2
                              size={14}
                              className="mt-0.5 shrink-0 text-emerald-600"
                            />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </button>
                  );
                })}
              </div>

              {/* Optional Coupon Validation */}
              {data?.coupons && data.coupons.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-600">
                    <Tag size={14} className="text-blue-700" /> Apply Reward
                    Coupon (Optional)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value)}
                      placeholder="Enter coupon code"
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-mono uppercase"
                    />
                    <button
                      type="button"
                      onClick={() => void handleValidateCoupon()}
                      className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      Apply
                    </button>
                  </div>
                  {couponMessage && (
                    <p className="text-xs font-semibold text-emerald-700">
                      {couponMessage}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  {data?.access?.demoTestsRemaining
                    ? `Continue with Demo (${data.access.demoTestsRemaining} left)`
                    : "Close"}
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#073568] px-6 py-3 text-sm font-bold text-white shadow-md transition hover:bg-blue-900 disabled:opacity-50"
                >
                  {submitting ? "Processing..." : "Proceed to Subscribe"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
