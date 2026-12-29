"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  Award,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  History,
  Lock,
  ShieldCheck,
  Sparkles,
  Ticket,
} from "lucide-react";
import StudentShell from "@/components/StudentShell";
import BadgeArtwork, { getTierBadgeClass } from "@/components/BadgeArtwork";
import { apiFetch } from "@/lib/api";

type WalletResponse = {
  overview: {
    totalBadgesEarned: number;
    totalBadgesAvailable: number;
    availableCoupons: number;
    redeemedCoupons: number;
    expiredCoupons: number;
    streakDays: number;
    submittedSessions: number;
    submittedSelfPractices?: number;
    submittedTests: number;
    overallAccuracy: number;
  };
  earnedBadges: Array<{
    id: string;
    code: string;
    name: string;
    category: string;
    description: string;
    tier: string;
    icon_key: string;
    reward_eligible: boolean;
    discount_percent: number;
    earnedAt: string;
    canExchange: boolean;
  }>;
  lockedAchievements: Array<{
    id: string;
    code: string;
    name: string;
    category: string;
    description: string;
    tier: string;
    icon_key: string;
    reward_eligible: boolean;
    discount_percent: number;
    progressCurrent: number;
    progressTarget: number;
    minAttempts: number;
    progressPercent: number;
  }>;
  coupons: {
    available: CouponItem[];
    redeemed: CouponItem[];
    expired: CouponItem[];
  };
  history: Array<{
    id: string;
    event_type: string;
    title: string;
    details: string | null;
    created_at: string;
  }>;
};

type CouponItem = {
  id: string;
  code: string;
  title: string;
  description: string | null;
  discount_percent: number;
  eligible_plans: string[];
  status: string;
  issued_via: string;
  expires_at: string;
  redeemed_at: string | null;
};

export default function StudentRewardsWalletPage() {
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [couponTab, setCouponTab] = useState<
    "available" | "redeemed" | "expired"
  >("available");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Backend coupon validator (no currency/prices shown; percentage-only)
  const [selectedPlan, setSelectedPlan] = useState("INDIVIDUAL_ANNUAL");
  const [manualCode, setManualCode] = useState("");
  const [validationResult, setValidationResult] = useState<{
    valid: boolean;
    discountPercent: number;
    message: string;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadWallet() {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<WalletResponse>("/rewards/wallet");
      setWallet(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load rewards wallet."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadWallet();
  }, []);

  async function handleExchange(badgeId: string) {
    setBusyId(badgeId);
    setError("");
    setMessage("");
    try {
      const res = await apiFetch<{ coupon: CouponItem }>(
        `/rewards/badges/${badgeId}/exchange`,
        { method: "POST" }
      );
      setMessage(
        `Exchanged badge for ${res.coupon.discount_percent}% reward coupon (${res.coupon.code})!`
      );
      await loadWallet();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to exchange badge."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleValidateCoupon(codeToCheck: string, plan = selectedPlan) {
    setError("");
    setValidationResult(null);
    if (!codeToCheck.trim()) {
      setError("Enter a coupon code to verify eligibility.");
      return;
    }
    setBusyId("validate");
    try {
      const res = await apiFetch<{
        valid: boolean;
        discountPercent: number;
        message: string;
      }>("/rewards/coupons/validate", {
        method: "POST",
        body: JSON.stringify({
          code: codeToCheck.trim().toUpperCase(),
          planCode: plan,
        }),
      });
      setManualCode(codeToCheck.trim().toUpperCase());
      setValidationResult(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Coupon validation failed."
      );
    } finally {
      setBusyId(null);
    }
  }

  function handleValidateSubmit(e: FormEvent) {
    e.preventDefault();
    void handleValidateCoupon(manualCode, selectedPlan);
  }

  async function copyCoupon(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      setManualCode(code);
    }
  }

  const ov = wallet?.overview;
  const overallProgress =
    ov && ov.totalBadgesAvailable > 0
      ? Math.round((ov.totalBadgesEarned / ov.totalBadgesAvailable) * 100)
      : 0;

  const activeCouponList = wallet?.coupons[couponTab] ?? [];

  return (
    <StudentShell>
      <div className="mx-auto max-w-6xl space-y-8 pb-12">
        {/* Hero Overview Banner */}
        <section className="rounded-3xl bg-gradient-to-br from-[#061f40] via-[#0b2f5c] to-[#17468a] p-6 text-white shadow-lg sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-300/30 bg-blue-400/15 px-3 py-1 text-xs font-bold text-blue-100">
                <Sparkles size={13} /> Achievement Badges &amp; Streaks
              </span>
              <h1 className="mt-3 text-3xl font-extrabold tracking-tight">
                Your Learning Milestones &amp; Badges
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-blue-100/80">
                Build daily practice consistency across Bronze, Silver, Gold,
                and Platinum weekly levels and unlock practice milestone badges.
              </p>
            </div>

            {ov && (
              <div className="rounded-2xl border border-white/15 bg-white/10 px-5 py-4 text-center backdrop-blur">
                <div className="flex items-center justify-center gap-1.5 text-amber-300">
                  <Flame size={20} />
                  <span className="text-2xl font-black text-white">
                    {ov.streakDays}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] font-bold uppercase tracking-wider text-blue-200">
                  Day Study Streak
                </p>
              </div>
            )}
          </div>

          {ov && (
            <div className="mt-6 border-t border-white/10 pt-5">
              <div className="flex items-center justify-between text-xs text-blue-100">
                <span>
                  Achievement Collection Progress ({ov.totalBadgesEarned} of{" "}
                  {ov.totalBadgesAvailable} unlocked)
                </span>
                <span className="font-bold text-white">{overallProgress}%</span>
              </div>
              <div className="mt-2 h-2.5 w-full rounded-full bg-white/15">
                <div
                  className="h-2.5 rounded-full bg-gradient-to-r from-emerald-400 to-cyan-300 transition-all duration-500"
                  style={{ width: `${overallProgress}%` }}
                />
              </div>
            </div>
          )}
        </section>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}
        {message && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
            <CheckCircle2 size={17} /> {message}
          </div>
        )}

        {loading || !wallet ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Loading your badges and rewards wallet...
          </p>
        ) : (
          <>
            {/* A. Rewards Overview Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <OverviewCard
                label="Badges Earned"
                value={`${ov?.totalBadgesEarned ?? 0} / ${
                  ov?.totalBadgesAvailable ?? 0
                }`}
                icon={Award}
                accent="text-blue-600"
              />
              <OverviewCard
                label="Daily Practice Streak"
                value={`${ov?.streakDays ?? 0} days`}
                icon={Flame}
                accent="text-amber-600"
              />
              <OverviewCard
                label="Self-Practice Tests"
                value={String(
                  ov?.submittedSelfPractices ?? ov?.submittedSessions ?? 0
                )}
                icon={CheckCircle2}
                accent="text-emerald-600"
              />
              <OverviewCard
                label="Overall Accuracy"
                value={`${ov?.overallAccuracy ?? 0}%`}
                icon={Sparkles}
                accent="text-indigo-600"
              />
            </div>

            {/* B. My Earned Badges */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-slate-900">
                  My Badges ({wallet.earnedBadges.length})
                </h2>
              </div>

              {wallet.earnedBadges.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  Complete your first practice session or test to unlock your
                  first badge!
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {wallet.earnedBadges.map((badge) => (
                    <div
                      key={badge.id}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                    >
                      <div className="flex items-start gap-4">
                        <BadgeArtwork
                          tier={badge.tier}
                          iconKey={badge.icon_key}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${getTierBadgeClass(
                                badge.tier
                              )}`}
                            >
                              {badge.tier}
                            </span>
                            <span className="text-[10px] font-semibold uppercase text-slate-400">
                              {badge.category.replaceAll("_", " ")}
                            </span>
                          </div>
                          <h3 className="mt-1 font-bold text-slate-900">
                            {badge.name}
                          </h3>
                          <p className="mt-1 text-xs leading-5 text-slate-500">
                            {badge.description}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                        <span className="text-slate-500">
                          Earned{" "}
                          {new Date(badge.earnedAt).toLocaleDateString()}
                        </span>

                        {badge.canExchange ? (
                          <button
                            type="button"
                            disabled={busyId === badge.id}
                            onClick={() => void handleExchange(badge.id)}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {busyId === badge.id
                              ? "Claiming..."
                              : `Exchange for ${badge.discount_percent}% Off`}
                          </button>
                        ) : badge.reward_eligible &&
                          badge.discount_percent > 0 ? (
                          <span className="font-semibold text-emerald-700">
                            {badge.discount_percent}% Reward Unlocked
                          </span>
                        ) : (
                          <span className="font-medium text-slate-400">
                            Milestone Badge
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* C. Locked Achievements */}
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <Lock size={18} className="text-slate-500" />
                <h2 className="text-xl font-bold text-slate-900">
                  Locked Achievements ({wallet.lockedAchievements.length})
                </h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {wallet.lockedAchievements.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white/80 p-5 shadow-sm"
                  >
                    <div className="flex items-start gap-4">
                      <BadgeArtwork
                        tier={item.tier}
                        iconKey={item.icon_key}
                        locked
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                            {item.tier}
                          </span>
                          {item.reward_eligible && item.discount_percent > 0 && (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              Reward: {item.discount_percent}% OFF
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1 font-bold text-slate-800">
                          {item.name}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3">
                      <div className="flex justify-between text-xs font-semibold text-slate-600">
                        <span>
                          Progress: {item.progressCurrent} /{" "}
                          {item.progressTarget}
                        </span>
                        <span>{item.progressPercent}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100">
                        <div
                          className="h-2 rounded-full bg-blue-600 transition-all"
                          style={{ width: `${item.progressPercent}%` }}
                        />
                      </div>
                      {item.minAttempts > 1 && (
                        <p className="text-[11px] text-slate-400">
                          Requires at least {item.minAttempts} completed attempts
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* D. My Coupons (shown once coupons/discounts are issued) */}
            {(ov?.availableCoupons ?? 0) +
              (ov?.redeemedCoupons ?? 0) +
              (ov?.expiredCoupons ?? 0) >
              0 && (
              <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    My Reward Coupons
                  </h2>
                  <p className="text-xs text-slate-500">
                    Percentage discounts ready for individual subscription
                    checkout.
                  </p>
                </div>

                <div className="flex gap-2">
                  {(
                    [
                      { id: "available", label: "Available" },
                      { id: "redeemed", label: "Redeemed" },
                      { id: "expired", label: "Expired" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setCouponTab(t.id)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                        couponTab === t.id
                          ? "bg-[#073568] text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {t.label} ({wallet.coupons[t.id].length})
                    </button>
                  ))}
                </div>
              </div>

              {activeCouponList.length === 0 ? (
                <p className="rounded-2xl bg-slate-50 p-8 text-center text-sm text-slate-500">
                  No {couponTab} coupons in your wallet yet.
                </p>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {activeCouponList.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-col justify-between rounded-2xl border border-dashed border-blue-200 bg-gradient-to-br from-blue-50/60 to-white p-5 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="inline-block rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-black text-white">
                            {c.discount_percent}% OFF
                          </span>
                          <h3 className="mt-2 font-bold text-slate-900">
                            {c.title}
                          </h3>
                          {c.description && (
                            <p className="mt-1 text-xs text-slate-500">
                              {c.description}
                            </p>
                          )}
                        </div>
                        <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 border border-slate-200">
                          {c.status}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                        <span className="font-mono text-sm font-bold tracking-wider text-[#073568]">
                          {c.code}
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void copyCoupon(c.code)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold hover:bg-slate-50"
                          >
                            {copiedCode === c.code ? (
                              <>
                                <Check size={13} className="text-emerald-600" />{" "}
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy size={13} /> Copy
                              </>
                            )}
                          </button>
                          {c.status === "AVAILABLE" && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleValidateCoupon(c.code, selectedPlan)
                              }
                              className="rounded-lg bg-[#073568] px-3 py-1 text-xs font-semibold text-white hover:bg-blue-900"
                            >
                              Verify Apply
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-500">
                        <span>
                          Eligible: {(c.eligible_plans ?? []).join(", ")}
                        </span>
                        <span>
                          Expires:{" "}
                          {new Date(c.expires_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Subscription Plan Coupon Checkout Validator */}
              <form
                onSubmit={handleValidateSubmit}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <ShieldCheck size={18} className="text-blue-700" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Subscription Plan Coupon Validation (Checkout Preview)
                  </h3>
                </div>
                <p className="text-xs text-slate-500">
                  Verify any coupon against an individual subscription plan on
                  the backend. Coupons are only marked redeemed once a payment
                  is confirmed.
                </p>

                <div className="grid gap-3 sm:grid-cols-3">
                  <select
                    value={selectedPlan}
                    onChange={(e) => setSelectedPlan(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold"
                  >
                    <option value="INDIVIDUAL_MONTHLY">
                      Individual Monthly Plan
                    </option>
                    <option value="INDIVIDUAL_ANNUAL">
                      Individual Annual Plan
                    </option>
                    <option value="PRO_B2C">Individual Pro Plan</option>
                  </select>

                  <input
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="Enter coupon code..."
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono uppercase"
                  />

                  <button
                    type="submit"
                    disabled={busyId === "validate"}
                    className="rounded-xl bg-[#073568] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
                  >
                    {busyId === "validate"
                      ? "Validating..."
                      : "Validate Coupon"}
                  </button>
                </div>

                {validationResult && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-800">
                    <strong>{validationResult.discountPercent}% Discount</strong>{" "}
                    — {validationResult.message}
                  </div>
                )}
              </form>
            </section>
            )}

            {/* E. Achievement History */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2">
                <History size={18} className="text-blue-700" />
                <h2 className="text-xl font-bold text-slate-900">
                  Achievement &amp; Rewards History
                </h2>
              </div>
              {wallet.history.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Your chronological badge and reward activity will appear here.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {wallet.history.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          {ev.title}
                        </p>
                        {ev.details && (
                          <p className="text-xs text-slate-500">{ev.details}</p>
                        )}
                      </div>
                      <span className="text-xs text-slate-400">
                        {new Date(ev.created_at).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </StudentShell>
  );
}

function OverviewCard({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  accent: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
        <Icon size={18} className={accent} />
      </div>
      <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
    </div>
  );
}
