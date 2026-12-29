"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  Award,
  BarChart3,
  Plus,
  RefreshCw,
  Ticket,
  Pencil,
  Send,
  Ban,
  CheckCircle2,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import BadgeArtwork, {
  BADGE_ICON_OPTIONS,
  getTierBadgeClass,
} from "@/components/BadgeArtwork";

type BadgeDef = {
  id: string;
  code: string;
  name: string;
  category: string;
  description: string;
  tier: string;
  icon_key: string;
  condition_type: string;
  condition_value: number;
  min_attempts: number;
  reward_eligible: boolean;
  reward_mode: "AUTO" | "EXCHANGE" | "BOTH";
  discount_percent: number;
  coupon_validity_days: number;
  eligible_plans: string[];
  allow_repeat_exchange: boolean;
  is_active: boolean;
};

type CouponTemplate = {
  id: string;
  code_prefix: string;
  name: string;
  description: string | null;
  discount_percent: number;
  validity_days: number;
  eligible_plans: string[];
  max_redemptions_per_coupon: number;
  is_active: boolean;
};

type IssuedCoupon = {
  id: string;
  code: string;
  title: string;
  discount_percent: number;
  status: string;
  issued_via: string;
  expires_at: string;
  studentName: string;
  studentEmail: string | null;
  eligible_plans: string[];
};

type RewardsAnalytics = {
  summary: {
    totalBadgesConfigured: number;
    totalBadgesAwarded: number;
    totalCouponsGenerated: number;
    availableCoupons: number;
    redeemedCoupons: number;
    expiredCoupons: number;
    redemptionRatePercent: number;
  };
  mostEarnedBadges: Array<{
    badgeId: string;
    name: string;
    category: string;
    tier: string;
    count: number;
  }>;
  popularCategories: Array<{ category: string; count: number }>;
  recentEvents: Array<{
    id: string;
    event_type: string;
    title: string;
    details: string | null;
    created_at: string;
  }>;
};

const CONDITION_TYPES = [
  { value: "STREAK_DAYS", label: "Consecutive Daily Practice (Days)" },
  { value: "SELF_PRACTICE_SESSIONS", label: "Self-Practice Tests Completed (Count)" },
  { value: "SUBMITTED_SESSIONS", label: "Total Completed Sessions (Count)" },
  { value: "PERFECT_SCORE_TEST", label: "Perfect Score Test (100%)" },
  { value: "MIN_TEST_SCORE", label: "Best Test Score (%)" },
  { value: "HIGH_AVG_SCORE", label: "Average Test Score (%)" },
  { value: "OVERALL_ACCURACY", label: "Overall Answer Accuracy (%)" },
  { value: "CHAPTER_MASTERY_COUNT", label: "Chapters Mastered (80%+)" },
  { value: "SUBMITTED_MOCK_TESTS", label: "Completed Mock/Chapter Tests" },
  { value: "COMEBACK_IMPROVEMENT", label: "Score Jump Between Attempts (+%)" },
  { value: "ACCURACY_IMPROVEMENT", label: "Recent Accuracy Improvement (+%)" },
];

export default function SuperAdminRewardsPage() {
  const [tab, setTab] = useState<"BADGES" | "COUPONS" | "ANALYTICS">("BADGES");

  const [badges, setBadges] = useState<BadgeDef[]>([]);
  const [templates, setTemplates] = useState<CouponTemplate[]>([]);
  const [issuedCoupons, setIssuedCoupons] = useState<IssuedCoupon[]>([]);
  const [analytics, setAnalytics] = useState<RewardsAnalytics | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Badge create/edit modal state
  const [showBadgeModal, setShowBadgeModal] = useState(false);
  const [editingBadgeId, setEditingBadgeId] = useState<string | null>(null);
  const [badgeForm, setBadgeForm] = useState({
    code: "",
    name: "",
    category: "ACADEMIC_PERFORMANCE",
    description: "",
    tier: "GOLD",
    icon_key: "trophy",
    condition_type: "MIN_TEST_SCORE",
    condition_value: "90",
    min_attempts: "1",
    reward_eligible: true,
    reward_mode: "AUTO" as "AUTO" | "EXCHANGE" | "BOTH",
    discount_percent: "10",
    coupon_validity_days: "30",
    eligible_plans: "INDIVIDUAL_MONTHLY,INDIVIDUAL_ANNUAL",
    allow_repeat_exchange: false,
    is_active: true,
  });

  // Template & issue state
  const [tplForm, setTplForm] = useState({
    code_prefix: "",
    name: "",
    description: "",
    discount_percent: "15",
    validity_days: "30",
    eligible_plans: "INDIVIDUAL_MONTHLY,INDIVIDUAL_ANNUAL",
  });
  const [issueTemplateId, setIssueTemplateId] = useState("");
  const [issueEmail, setIssueEmail] = useState("");
  const [saving, setSaving] = useState(false);

  async function loadAll() {
    setLoading(true);
    setError("");
    try {
      const [bRes, cRes, aRes] = await Promise.all([
        apiFetch<BadgeDef[]>("/rewards/admin/badges"),
        apiFetch<{ templates: CouponTemplate[]; coupons: IssuedCoupon[] }>(
          "/rewards/admin/coupons"
        ),
        apiFetch<RewardsAnalytics>("/rewards/admin/analytics"),
      ]);
      setBadges(Array.isArray(bRes) ? bRes : []);
      const tplList = Array.isArray(cRes?.templates) ? cRes.templates : [];
      setTemplates(tplList);
      if (tplList[0] && !issueTemplateId) setIssueTemplateId(tplList[0].id);
      setIssuedCoupons(Array.isArray(cRes?.coupons) ? cRes.coupons : []);
      setAnalytics(aRes);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load rewards data."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  function openNewBadge() {
    setEditingBadgeId(null);
    setBadgeForm({
      code: "",
      name: "",
      category: "ACADEMIC_PERFORMANCE",
      description: "",
      tier: "GOLD",
      icon_key: "trophy",
      condition_type: "MIN_TEST_SCORE",
      condition_value: "90",
      min_attempts: "1",
      reward_eligible: true,
      reward_mode: "AUTO",
      discount_percent: "10",
      coupon_validity_days: "30",
      eligible_plans: "INDIVIDUAL_MONTHLY,INDIVIDUAL_ANNUAL",
      allow_repeat_exchange: false,
      is_active: true,
    });
    setShowBadgeModal(true);
  }

  function openEditBadge(b: BadgeDef) {
    setEditingBadgeId(b.id);
    setBadgeForm({
      code: b.code,
      name: b.name,
      category: b.category,
      description: b.description,
      tier: b.tier,
      icon_key: b.icon_key,
      condition_type: b.condition_type,
      condition_value: String(b.condition_value),
      min_attempts: String(b.min_attempts),
      reward_eligible: b.reward_eligible,
      reward_mode: b.reward_mode,
      discount_percent: String(b.discount_percent),
      coupon_validity_days: String(b.coupon_validity_days),
      eligible_plans: (b.eligible_plans ?? []).join(","),
      allow_repeat_exchange: b.allow_repeat_exchange,
      is_active: b.is_active,
    });
    setShowBadgeModal(true);
  }

  async function saveBadge(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const payload = {
        ...badgeForm,
        condition_value: Number(badgeForm.condition_value),
        min_attempts: Number(badgeForm.min_attempts),
        discount_percent: Number(badgeForm.discount_percent),
        coupon_validity_days: Number(badgeForm.coupon_validity_days),
        eligible_plans: badgeForm.eligible_plans
          .split(",")
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean),
      };

      if (editingBadgeId) {
        await apiFetch(`/rewards/admin/badges/${editingBadgeId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setMessage(`Updated badge "${badgeForm.name}".`);
      } else {
        await apiFetch("/rewards/admin/badges", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setMessage(`Created badge "${badgeForm.name}".`);
      }
      setShowBadgeModal(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save badge.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleBadgeActive(b: BadgeDef) {
    setError("");
    try {
      await apiFetch(`/rewards/admin/badges/${b.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !b.is_active }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update badge.");
    }
  }

  async function createTemplate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await apiFetch("/rewards/admin/templates", {
        method: "POST",
        body: JSON.stringify({
          ...tplForm,
          discount_percent: Number(tplForm.discount_percent),
          validity_days: Number(tplForm.validity_days),
          eligible_plans: tplForm.eligible_plans
            .split(",")
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean),
        }),
      });
      setMessage(`Coupon template "${tplForm.name}" created.`);
      setTplForm({
        code_prefix: "",
        name: "",
        description: "",
        discount_percent: "15",
        validity_days: "30",
        eligible_plans: "INDIVIDUAL_MONTHLY,INDIVIDUAL_ANNUAL",
      });
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create template."
      );
    } finally {
      setSaving(false);
    }
  }

  async function issueCoupon(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const issued = await apiFetch<IssuedCoupon>("/rewards/admin/coupons/issue", {
        method: "POST",
        body: JSON.stringify({
          templateId: issueTemplateId,
          studentEmail: issueEmail.trim(),
        }),
      });
      setMessage(
        `Issued ${issued.discount_percent}% coupon (${issued.code}) to ${issueEmail}.`
      );
      setIssueEmail("");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to issue coupon.");
    } finally {
      setSaving(false);
    }
  }

  async function revokeCoupon(id: string) {
    setError("");
    setMessage("");
    try {
      await apiFetch(`/rewards/admin/coupons/${id}/revoke`, { method: "PATCH" });
      setMessage("Coupon revoked.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to revoke coupon.");
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-blue-700">
            SUPER ADMIN / GAMIFICATION
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Badges &amp; Rewards Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure achievement badges, consistency streaks, and optional
            discount rules as requirements evolve.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-100"
          >
            <RefreshCw size={16} /> Refresh
          </button>
          <button
            type="button"
            onClick={openNewBadge}
            className="inline-flex items-center gap-2 rounded-xl bg-[#073568] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-900"
          >
            <Plus size={16} /> New Badge &amp; Rule
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: "BADGES", label: "Badges & Reward Rules", icon: Award },
          { id: "COUPONS", label: "Coupon Templates & Issuance", icon: Ticket },
          { id: "ANALYTICS", label: "Rewards Analytics", icon: BarChart3 },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as any)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                active
                  ? "bg-[#073568] text-white shadow-sm"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Icon size={16} /> {item.label}
            </button>
          );
        })}
      </div>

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

      {loading ? (
        <p className="py-12 text-center text-sm text-slate-500">
          Loading rewards configuration...
        </p>
      ) : tab === "BADGES" ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {badges.map((b) => (
            <section
              key={b.id}
              className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-sm transition ${
                b.is_active ? "border-slate-200" : "border-slate-200 opacity-60"
              }`}
            >
              <div className="flex items-start gap-4">
                <BadgeArtwork
                  tier={b.tier}
                  iconKey={b.icon_key}
                  size="md"
                  locked={!b.is_active}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${getTierBadgeClass(
                        b.tier
                      )}`}
                    >
                      {b.tier}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      {b.category.replaceAll("_", " ")}
                    </span>
                  </div>
                  <h3 className="mt-1.5 font-bold text-slate-900">{b.name}</h3>
                  <p className="text-xs text-slate-500">{b.description}</p>
                </div>
              </div>

              <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                <p>
                  Condition:{" "}
                  <strong className="text-slate-900">
                    {b.condition_type.replaceAll("_", " ")} ≥ {b.condition_value}
                  </strong>{" "}
                  (min {b.min_attempts} attempts)
                </p>
                <p>
                  Reward:{" "}
                  {b.reward_eligible && b.discount_percent > 0 ? (
                    <span className="font-bold text-emerald-700">
                      {b.discount_percent}% discount ({b.reward_mode},{" "}
                      {b.coupon_validity_days}d validity)
                    </span>
                  ) : (
                    <span className="text-slate-400">Recognition only</span>
                  )}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => openEditBadge(b)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100"
                >
                  <Pencil size={13} /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => void toggleBadgeActive(b)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100"
                >
                  {b.is_active ? "Deactivate" : "Activate"}
                </button>
              </div>
            </section>
          ))}
        </div>
      ) : tab === "COUPONS" ? (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Create Template */}
            <form
              onSubmit={createTemplate}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
            >
              <h2 className="text-lg font-bold text-slate-900">
                Create Coupon Template
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Code Prefix *
                  <input
                    required
                    value={tplForm.code_prefix}
                    onChange={(e) =>
                      setTplForm({ ...tplForm, code_prefix: e.target.value })
                    }
                    placeholder="e.g., PRYFEST"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Template Name *
                  <input
                    required
                    value={tplForm.name}
                    onChange={(e) =>
                      setTplForm({ ...tplForm, name: e.target.value })
                    }
                    placeholder="e.g., Merit Prep Offer"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Discount (%) *
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={tplForm.discount_percent}
                    onChange={(e) =>
                      setTplForm({
                        ...tplForm,
                        discount_percent: e.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Validity (Days)
                  <input
                    type="number"
                    min={1}
                    value={tplForm.validity_days}
                    onChange={(e) =>
                      setTplForm({ ...tplForm, validity_days: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
              </div>
              <label className="block text-xs font-semibold uppercase text-slate-600">
                Eligible Plans (comma separated)
                <input
                  value={tplForm.eligible_plans}
                  onChange={(e) =>
                    setTplForm({ ...tplForm, eligible_plans: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </label>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#073568] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
              >
                Create Template
              </button>
            </form>

            {/* Issue Coupon to B2C Learner */}
            <form
              onSubmit={issueCoupon}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
            >
              <h2 className="text-lg font-bold text-slate-900">
                Issue Coupon to Individual Learner
              </h2>
              <p className="text-xs text-slate-500">
                Send a promotional coupon directly into an individual
                learner&apos;s rewards wallet. School-linked accounts are excluded.
              </p>
              <label className="block text-xs font-semibold uppercase text-slate-600">
                Select Template *
                <select
                  required
                  value={issueTemplateId}
                  onChange={(e) => setIssueTemplateId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.discount_percent}% off · {t.code_prefix})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-semibold uppercase text-slate-600">
                Student Email *
                <input
                  type="email"
                  required
                  value={issueEmail}
                  onChange={(e) => setIssueEmail(e.target.value)}
                  placeholder="student@example.com"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                />
              </label>
              <button
                type="submit"
                disabled={saving || templates.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Send size={15} /> Issue Coupon to Wallet
              </button>
            </form>
          </div>

          {/* Issued Coupons Table */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-5">
              <h2 className="text-lg font-bold text-slate-900">
                Issued Student Coupons ({issuedCoupons.length})
              </h2>
            </div>
            {issuedCoupons.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No coupons issued yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Code</th>
                      <th className="px-5 py-3">Learner</th>
                      <th className="px-5 py-3">Discount</th>
                      <th className="px-5 py-3">Source</th>
                      <th className="px-5 py-3">Expires</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {issuedCoupons.map((c) => (
                      <tr key={c.id}>
                        <td className="px-5 py-3 font-mono font-bold text-slate-900">
                          {c.code}
                        </td>
                        <td className="px-5 py-3">
                          <p className="font-semibold">{c.studentName}</p>
                          <p className="text-xs text-slate-500">
                            {c.studentEmail ?? "—"}
                          </p>
                        </td>
                        <td className="px-5 py-3 font-bold text-emerald-700">
                          {c.discount_percent}% OFF
                        </td>
                        <td className="px-5 py-3 text-xs">{c.issued_via}</td>
                        <td className="px-5 py-3 text-xs text-slate-600">
                          {new Date(c.expires_at).toLocaleDateString()}
                        </td>
                        <td className="px-5 py-3">
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                            {c.status}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right">
                          {c.status === "AVAILABLE" && (
                            <button
                              type="button"
                              onClick={() => void revokeCoupon(c.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                            >
                              <Ban size={12} /> Revoke
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : (
        analytics && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricBox
                label="Total Badges Awarded"
                value={String(analytics.summary.totalBadgesAwarded)}
              />
              <MetricBox
                label="Coupons Generated"
                value={String(analytics.summary.totalCouponsGenerated)}
              />
              <MetricBox
                label="Redemption Rate"
                value={`${analytics.summary.redemptionRatePercent}%`}
              />
              <MetricBox
                label="Available / Expired"
                value={`${analytics.summary.availableCoupons} / ${analytics.summary.expiredCoupons}`}
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Most Frequently Earned Badges
                </h2>
                <div className="mt-4 space-y-3">
                  {analytics.mostEarnedBadges.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No badges awarded yet.
                    </p>
                  ) : (
                    analytics.mostEarnedBadges.map((b) => (
                      <div
                        key={b.badgeId}
                        className="flex items-center justify-between text-sm"
                      >
                        <span className="font-semibold text-slate-800">
                          {b.name} ({b.tier})
                        </span>
                        <span className="rounded-lg bg-blue-50 px-3 py-1 font-bold text-blue-700">
                          {b.count} earned
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Popular Achievement Categories
                </h2>
                <div className="mt-4 space-y-3">
                  {analytics.popularCategories.length === 0 ? (
                    <p className="text-sm text-slate-500">No data yet.</p>
                  ) : (
                    analytics.popularCategories.map((c) => (
                      <div
                        key={c.category}
                        className="flex items-center justify-between text-sm"
                      >
                        <span className="font-medium text-slate-700">
                          {c.category.replaceAll("_", " ")}
                        </span>
                        <span className="rounded-lg bg-slate-100 px-3 py-1 font-bold text-slate-900">
                          {c.count}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          </div>
        )
      )}

      {/* Badge Create / Edit Modal */}
      {showBadgeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={saveBadge}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-xl font-bold text-slate-900">
                {editingBadgeId ? "Edit Badge & Reward Rule" : "Create Badge"}
              </h2>
              <button
                type="button"
                onClick={() => setShowBadgeModal(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex items-center gap-4 rounded-2xl bg-slate-50 p-4">
              <BadgeArtwork tier={badgeForm.tier} iconKey={badgeForm.icon_key} />
              <div>
                <p className="font-bold text-slate-900">
                  {badgeForm.name || "Badge Preview"}
                </p>
                <p className="text-xs text-slate-500">
                  {badgeForm.tier} · {badgeForm.category.replaceAll("_", " ")}
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold uppercase text-slate-600">
                Unique Code *
                <input
                  required
                  disabled={Boolean(editingBadgeId)}
                  value={badgeForm.code}
                  onChange={(e) =>
                    setBadgeForm({ ...badgeForm, code: e.target.value })
                  }
                  placeholder="e.g., SPEED_DEMON"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-100"
                />
              </label>
              <label className="text-xs font-semibold uppercase text-slate-600">
                Badge Name *
                <input
                  required
                  value={badgeForm.name}
                  onChange={(e) =>
                    setBadgeForm({ ...badgeForm, name: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-semibold uppercase text-slate-600">
                Category
                <select
                  value={badgeForm.category}
                  onChange={(e) =>
                    setBadgeForm({ ...badgeForm, category: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="ACADEMIC_PERFORMANCE">
                    Academic Performance
                  </option>
                  <option value="CONSISTENCY">Consistency</option>
                  <option value="LEARNING_ACHIEVEMENT">
                    Learning Achievement
                  </option>
                  <option value="IMPROVEMENT">Improvement</option>
                </select>
              </label>
              <label className="text-xs font-semibold uppercase text-slate-600">
                Tier
                <select
                  value={badgeForm.tier}
                  onChange={(e) =>
                    setBadgeForm({ ...badgeForm, tier: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="BRONZE">Bronze</option>
                  <option value="SILVER">Silver</option>
                  <option value="GOLD">Gold</option>
                  <option value="PLATINUM">Platinum</option>
                </select>
              </label>
              <label className="text-xs font-semibold uppercase text-slate-600">
                Icon Preset
                <select
                  value={badgeForm.icon_key}
                  onChange={(e) =>
                    setBadgeForm({ ...badgeForm, icon_key: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {BADGE_ICON_OPTIONS.map((ic) => (
                    <option key={ic} value={ic}>
                      {ic}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold uppercase text-slate-600">
                Condition Type
                <select
                  value={badgeForm.condition_type}
                  onChange={(e) =>
                    setBadgeForm({
                      ...badgeForm,
                      condition_type: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {CONDITION_TYPES.map((ct) => (
                    <option key={ct.value} value={ct.value}>
                      {ct.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold uppercase text-slate-600">
                Target Value
                <input
                  type="number"
                  step="0.5"
                  value={badgeForm.condition_value}
                  onChange={(e) =>
                    setBadgeForm({
                      ...badgeForm,
                      condition_value: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-semibold uppercase text-slate-600">
                Minimum Qualifying Attempts
                <input
                  type="number"
                  min={1}
                  value={badgeForm.min_attempts}
                  onChange={(e) =>
                    setBadgeForm({ ...badgeForm, min_attempts: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </label>
            </div>

            <label className="block text-xs font-semibold uppercase text-slate-600">
              Description *
              <textarea
                rows={2}
                required
                value={badgeForm.description}
                onChange={(e) =>
                  setBadgeForm({ ...badgeForm, description: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </label>

            <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
              <label className="inline-flex items-center gap-2 text-sm font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={badgeForm.reward_eligible}
                  onChange={(e) =>
                    setBadgeForm({
                      ...badgeForm,
                      reward_eligible: e.target.checked,
                    })
                  }
                />
                Reward Eligible (Generates Percentage Discount Coupon)
              </label>

              {badgeForm.reward_eligible && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="text-xs font-semibold uppercase text-slate-600">
                    Generation Mode
                    <select
                      value={badgeForm.reward_mode}
                      onChange={(e) =>
                        setBadgeForm({
                          ...badgeForm,
                          reward_mode: e.target.value as any,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    >
                      <option value="AUTO">Automatic on Earn</option>
                      <option value="EXCHANGE">Manual Badge Exchange</option>
                      <option value="BOTH">Auto + Exchange</option>
                    </select>
                  </label>
                  <label className="text-xs font-semibold uppercase text-slate-600">
                    Discount (%)
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={badgeForm.discount_percent}
                      onChange={(e) =>
                        setBadgeForm({
                          ...badgeForm,
                          discount_percent: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="text-xs font-semibold uppercase text-slate-600">
                    Validity (Days)
                    <input
                      type="number"
                      min={1}
                      value={badgeForm.coupon_validity_days}
                      onChange={(e) =>
                        setBadgeForm({
                          ...badgeForm,
                          coupon_validity_days: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </label>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowBadgeModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#073568] px-5 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Badge"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function MetricBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
    </div>
  );
}
