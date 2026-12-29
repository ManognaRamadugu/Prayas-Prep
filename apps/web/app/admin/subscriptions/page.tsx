"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  CreditCard,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  XCircle,
  Download,
  Pencil,
  X,
  Building2,
  UserCheck,
  RotateCcw,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

type IndividualLearnerSub = {
  userId: string;
  fullName: string;
  email: string | null;
  preparationPath: string | null;
  demoTestsUsed: number;
  demoTestsLimit: number;
  isFreeDevAccount: boolean;
  subscriptionStatus: "DEMO_ONLY" | "PENDING_PAYMENT" | "ACTIVE" | "EXPIRED";
  planCode: string | null;
  subscriptionEndsAt: string | null;
};

type IndividualPlan = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  duration_days: number;
  price_inr: number | null;
  badge_text: string | null;
  is_active: boolean;
};

type SubscriptionItem = {
  school: {
    id: string;
    name: string;
    code: string;
    status: string;
    city?: string | null;
    state?: string | null;
    contact_email?: string | null;
  };
  subscription: {
    school_id: string;
    plan_name: "TRIAL" | "STANDARD" | "PRO" | "ENTERPRISE";
    billing_cycle: "MONTHLY" | "QUARTERLY" | "ANNUAL";
    status: "TRIAL" | "ACTIVE" | "EXPIRED" | "SUSPENDED";
    max_students: number;
    amount_inr: number;
    starts_at: string;
    ends_at: string;
    auto_renew: boolean;
    notes?: string | null;
  };
  effectiveStatus: string;
  daysRemaining: number;
  activeStudents: number;
  totalStudents: number;
  activeAdmins: number;
};

type SubscriptionsResponse = {
  summary: {
    totalSchools: number;
    activeCount: number;
    trialCount: number;
    expiringSoonCount: number;
    expiredOrSuspendedCount: number;
    totalCommittedRevenueInr: number;
  };
  items: SubscriptionItem[];
};

const statusBadge: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  TRIAL: "bg-blue-50 text-blue-700 border-blue-200",
  EXPIRING_SOON: "bg-amber-50 text-amber-800 border-amber-200",
  EXPIRED: "bg-red-50 text-red-700 border-red-200",
  SUSPENDED: "bg-slate-200 text-slate-700 border-slate-300",
};

const planDefaults: Record<string, { seats: number; annualInr: number }> = {
  TRIAL: { seats: 100, annualInr: 0 },
  STANDARD: { seats: 500, annualInr: 25000 },
  PRO: { seats: 1500, annualInr: 60000 },
  ENTERPRISE: { seats: 5000, annualInr: 150000 },
};

export default function AdminSubscriptionsPage() {
  const [activeTab, setActiveTab] = useState<"SCHOOLS" | "INDIVIDUALS">(
    "SCHOOLS"
  );
  const [data, setData] = useState<SubscriptionsResponse | null>(null);
  const [indLearners, setIndLearners] = useState<IndividualLearnerSub[]>([]);
  const [indPlans, setIndPlans] = useState<IndividualPlan[]>([]);
  const [indSearch, setIndSearch] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Edit modal
  const [editing, setEditing] = useState<SubscriptionItem | null>(null);
  const [planName, setPlanName] = useState<"TRIAL" | "STANDARD" | "PRO" | "ENTERPRISE">("STANDARD");
  const [billingCycle, setBillingCycle] = useState<"MONTHLY" | "QUARTERLY" | "ANNUAL">("ANNUAL");
  const [subStatus, setSubStatus] = useState<"TRIAL" | "ACTIVE" | "EXPIRED" | "SUSPENDED">("ACTIVE");
  const [maxStudents, setMaxStudents] = useState("500");
  const [amountInr, setAmountInr] = useState("0");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [autoRenew, setAutoRenew] = useState(false);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [res, indRes] = await Promise.all([
        apiFetch<SubscriptionsResponse>("/platform/subscriptions"),
        apiFetch<{ plans: IndividualPlan[]; learners: IndividualLearnerSub[] }>(
          "/platform/individual-subscriptions"
        ).catch(() => ({ plans: [], learners: [] })),
      ]);
      setData(res);
      setIndLearners(Array.isArray(indRes.learners) ? indRes.learners : []);
      setIndPlans(Array.isArray(indRes.plans) ? indRes.plans : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load subscriptions.");
    } finally {
      setLoading(false);
    }
  }

  async function updateLearnerAccess(
    userId: string,
    payload: Record<string, any>,
    successMsg: string
  ) {
    setError("");
    setMessage("");
    try {
      await apiFetch(`/platform/individual-subscriptions/${userId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setMessage(successMsg);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update account.");
    }
  }

  async function togglePlanActive(plan: IndividualPlan) {
    setError("");
    try {
      await apiFetch(`/platform/plans/${plan.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !plan.is_active }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update plan.");
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const filteredItems = useMemo(() => {
    const items = data?.items ?? [];
    const term = search.trim().toLowerCase();
    return items.filter((item) => {
      const matchesText =
        !term ||
        item.school.name.toLowerCase().includes(term) ||
        (item.school.code ?? "").toLowerCase().includes(term) ||
        (item.school.city ?? "").toLowerCase().includes(term);
      const matchesStatus =
        !statusFilter || item.effectiveStatus === statusFilter;
      return matchesText && matchesStatus;
    });
  }, [data, search, statusFilter]);

  function openEdit(item: SubscriptionItem) {
    setEditing(item);
    setPlanName(item.subscription.plan_name ?? "STANDARD");
    setBillingCycle(item.subscription.billing_cycle ?? "ANNUAL");
    setSubStatus(item.subscription.status ?? "ACTIVE");
    setMaxStudents(String(item.subscription.max_students ?? 500));
    setAmountInr(String(item.subscription.amount_inr ?? 0));
    setStartsAt(item.subscription.starts_at ?? new Date().toISOString().slice(0, 10));
    setEndsAt(item.subscription.ends_at ?? "");
    setAutoRenew(Boolean(item.subscription.auto_renew));
    setNotes(item.subscription.notes ?? "");
  }

  function extendEndDate(days: number) {
    const base = endsAt ? new Date(endsAt) : new Date();
    const today = new Date();
    const anchor = base > today ? base : today;
    anchor.setDate(anchor.getDate() + days);
    setEndsAt(anchor.toISOString().slice(0, 10));
    if (subStatus === "EXPIRED") setSubStatus("ACTIVE");
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await apiFetch(`/platform/subscriptions/${editing.school.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          plan_name: planName,
          billing_cycle: billingCycle,
          status: subStatus,
          max_students: Number(maxStudents),
          amount_inr: Number(amountInr),
          starts_at: startsAt,
          ends_at: endsAt,
          auto_renew: autoRenew,
          notes,
        }),
      });
      setMessage(`Updated subscription for ${editing.school.name}.`);
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update subscription.");
    } finally {
      setSaving(false);
    }
  }

  function exportCsv() {
    if (!filteredItems.length) return;
    const rows = [
      [
        "School",
        "Code",
        "Plan",
        "Cycle",
        "Status",
        "Active Students",
        "Max Students",
        "Starts At",
        "Ends At",
        "Days Left",
        "Amount (INR)",
      ],
      ...filteredItems.map((i) => [
        i.school.name,
        i.school.code ?? "",
        i.subscription.plan_name,
        i.subscription.billing_cycle,
        i.effectiveStatus,
        String(i.activeStudents),
        String(i.subscription.max_students),
        i.subscription.starts_at,
        i.subscription.ends_at,
        String(i.daysRemaining),
        String(i.subscription.amount_inr),
      ]),
    ];
    const csv = rows
      .map((line) =>
        line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "school-subscriptions.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const inputClass =
    "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-blue-700">
            SUPER ADMIN / BILLING &amp; LICENSING
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Subscriptions &amp; Access Plans
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage school licensing, individual learner subscriptions, demo
            quotas, and free development accounts.
          </p>
        </div>

        <div className="flex gap-2">
          {activeTab === "SCHOOLS" && (
            <button
              type="button"
              onClick={exportCsv}
              disabled={!filteredItems.length}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-100 disabled:opacity-50"
            >
              <Download size={16} /> Export CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-100"
          >
            <RefreshCw size={16} /> Refresh
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("SCHOOLS")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            activeTab === "SCHOOLS"
              ? "bg-[#101d40] text-white"
              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <Building2 size={16} /> School Subscriptions
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("INDIVIDUALS")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            activeTab === "INDIVIDUALS"
              ? "bg-[#101d40] text-white"
              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <UserCheck size={16} /> Individual Learners &amp; Plans (
          {indLearners.length})
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          {message}
        </div>
      )}

      {activeTab === "SCHOOLS" && (
        <>
      {data && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard
            label="Active Plans"
            value={String(data.summary.activeCount)}
            icon={CheckCircle2}
            tone="text-emerald-600"
          />
          <StatCard
            label="Trial Schools"
            value={String(data.summary.trialCount)}
            icon={Clock}
            tone="text-blue-600"
          />
          <StatCard
            label="Expiring (≤14d)"
            value={String(data.summary.expiringSoonCount)}
            icon={AlertTriangle}
            tone="text-amber-600"
          />
          <StatCard
            label="Expired / Suspended"
            value={String(data.summary.expiredOrSuspendedCount)}
            icon={XCircle}
            tone="text-red-600"
          />
          <StatCard
            label="Contract Value"
            value={`₹${data.summary.totalCommittedRevenueInr.toLocaleString("en-IN")}`}
            icon={CreditCard}
            tone="text-indigo-600"
          />
        </div>
      )}

      {/* Search & filter */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search school name, code, or city..."
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
          >
            <option value="">All Subscription Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="TRIAL">Trial</option>
            <option value="EXPIRING_SOON">Expiring Soon</option>
            <option value="EXPIRED">Expired</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
        </div>

        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">
            Loading school subscriptions...
          </p>
        ) : filteredItems.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            <Building2 className="mx-auto mb-2 text-slate-300" size={32} />
            No school subscriptions match your filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">School</th>
                  <th className="px-4 py-3">Plan &amp; Cycle</th>
                  <th className="px-4 py-3">Student Quota</th>
                  <th className="px-4 py-3">Validity Window</th>
                  <th className="px-4 py-3">Contract</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((item) => {
                  const pct = Math.min(
                    100,
                    Math.round(
                      (item.activeStudents /
                        Math.max(1, item.subscription.max_students)) *
                        100
                    )
                  );
                  return (
                    <tr key={item.school.id} className="hover:bg-slate-50">
                      <td className="px-4 py-4">
                        <p className="font-semibold text-slate-900">
                          {item.school.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {item.school.code ?? "—"}
                          {item.school.city ? ` · ${item.school.city}` : ""}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-800">
                          {item.subscription.plan_name}
                        </span>
                        <p className="mt-1 text-xs text-slate-500">
                          {item.subscription.billing_cycle}
                          {item.subscription.auto_renew ? " · Auto-renew" : ""}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <div className="w-36 space-y-1">
                          <div className="flex justify-between text-xs font-medium">
                            <span>{item.activeStudents} active</span>
                            <span className="text-slate-500">
                              / {item.subscription.max_students}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-100">
                            <div
                              className={`h-1.5 rounded-full ${
                                pct >= 90 ? "bg-red-500" : "bg-blue-600"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-600">
                        <p>
                          {item.subscription.starts_at} →{" "}
                          {item.subscription.ends_at}
                        </p>
                        <p
                          className={`mt-0.5 font-semibold ${
                            item.daysRemaining < 0
                              ? "text-red-600"
                              : item.daysRemaining <= 14
                                ? "text-amber-700"
                                : "text-slate-500"
                          }`}
                        >
                          {item.daysRemaining < 0
                            ? `Expired ${Math.abs(item.daysRemaining)}d ago`
                            : `${item.daysRemaining} days left`}
                        </p>
                      </td>
                      <td className="px-4 py-4 font-semibold text-slate-800">
                        ₹
                        {Number(
                          item.subscription.amount_inr ?? 0
                        ).toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${
                            statusBadge[item.effectiveStatus] ??
                            "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {item.effectiveStatus.replaceAll("_", " ")}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil size={13} /> Manage Plan
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Edit Subscription Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4">
          <div className="my-auto w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Manage Subscription
                </h2>
                <p className="text-xs text-slate-500">
                  {editing.school.name} ({editing.school.code})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1.5 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Plan
                  <select
                    className={inputClass}
                    value={planName}
                    onChange={(e) => {
                      const next = e.target.value as typeof planName;
                      setPlanName(next);
                      const def = planDefaults[next];
                      if (def) {
                        setMaxStudents(String(def.seats));
                        setAmountInr(String(def.annualInr));
                      }
                    }}
                  >
                    <option value="TRIAL">TRIAL</option>
                    <option value="STANDARD">STANDARD</option>
                    <option value="PRO">PRO</option>
                    <option value="ENTERPRISE">ENTERPRISE</option>
                  </select>
                </label>

                <label className="text-xs font-semibold uppercase text-slate-600">
                  Billing Cycle
                  <select
                    className={inputClass}
                    value={billingCycle}
                    onChange={(e) =>
                      setBillingCycle(e.target.value as typeof billingCycle)
                    }
                  >
                    <option value="MONTHLY">MONTHLY</option>
                    <option value="QUARTERLY">QUARTERLY</option>
                    <option value="ANNUAL">ANNUAL</option>
                  </select>
                </label>

                <label className="text-xs font-semibold uppercase text-slate-600">
                  Status
                  <select
                    className={inputClass}
                    value={subStatus}
                    onChange={(e) =>
                      setSubStatus(e.target.value as typeof subStatus)
                    }
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="TRIAL">TRIAL</option>
                    <option value="EXPIRED">EXPIRED</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                  </select>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Max Student Seats
                  <input
                    type="number"
                    min={1}
                    required
                    className={inputClass}
                    value={maxStudents}
                    onChange={(e) => setMaxStudents(e.target.value)}
                  />
                </label>
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Contract Amount (INR)
                  <input
                    type="number"
                    min={0}
                    required
                    className={inputClass}
                    value={amountInr}
                    onChange={(e) => setAmountInr(e.target.value)}
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Start Date
                  <input
                    type="date"
                    required
                    className={inputClass}
                    value={startsAt}
                    onChange={(e) => setStartsAt(e.target.value)}
                  />
                </label>
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Expiry Date
                  <input
                    type="date"
                    required
                    className={inputClass}
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-500">
                  Quick extend:
                </span>
                {[
                  { label: "+30 days", days: 30 },
                  { label: "+90 days", days: 90 },
                  { label: "+1 year", days: 365 },
                ].map((opt) => (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => extendEndDate(opt.days)}
                    className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={autoRenew}
                  onChange={(e) => setAutoRenew(e.target.checked)}
                  className="h-4 w-4 accent-blue-700"
                />
                Auto-renew subscription on expiry
              </label>

              <label className="block text-xs font-semibold uppercase text-slate-600">
                Billing / Admin Notes
                <textarea
                  rows={2}
                  className={inputClass}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional invoice reference or remarks..."
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-xl border px-4 py-2 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#101d40] px-5 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Subscription"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        </>
      )}

      {activeTab === "INDIVIDUALS" && (
        <div className="space-y-6">
          {/* Individual Plans */}
          <section className="grid gap-4 md:grid-cols-3">
            {indPlans.map((plan) => (
              <div
                key={plan.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-blue-700">
                      {plan.code}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        plan.is_active
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {plan.is_active ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <h3 className="mt-2 text-lg font-bold text-slate-900">
                    {plan.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {plan.duration_days} days
                    {plan.price_inr !== null && Number(plan.price_inr) > 0
                      ? ` · ₹${Number(plan.price_inr).toLocaleString("en-IN")}`
                      : " · Price TBD"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void togglePlanActive(plan)}
                  className="mt-4 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50"
                >
                  {plan.is_active ? "Deactivate Plan" : "Activate Plan"}
                </button>
              </div>
            ))}
          </section>

          {/* Individual Learners Access & Free Dev Toggle */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Individual Learners &amp; Free Developer Account
                </h2>
                <p className="text-xs text-slate-500">
                  All individual learners get 3 demo tests (15 questions each)
                  before subscription. Toggle &ldquo;Free Dev&rdquo; to keep a
                  development student account permanently unlocked.
                </p>
              </div>
              <input
                value={indSearch}
                onChange={(e) => setIndSearch(e.target.value)}
                placeholder="Search name or email..."
                className="w-64 rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Learner</th>
                    <th className="px-4 py-3">Exam</th>
                    <th className="px-4 py-3">Demo Tests</th>
                    <th className="px-4 py-3">Access Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {indLearners
                    .filter((l) => {
                      const q = indSearch.trim().toLowerCase();
                      return (
                        !q ||
                        l.fullName.toLowerCase().includes(q) ||
                        (l.email ?? "").toLowerCase().includes(q)
                      );
                    })
                    .map((l) => (
                      <tr key={l.userId} className="hover:bg-slate-50">
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-slate-900">
                            {l.fullName}
                          </p>
                          <p className="text-xs text-slate-500">
                            {l.email ?? "—"}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-blue-700">
                          {l.preparationPath ?? "—"}
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          {l.demoTestsUsed} / {l.demoTestsLimit} used
                        </td>
                        <td className="px-4 py-3.5">
                          {l.isFreeDevAccount ? (
                            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                              Free Dev Account
                            </span>
                          ) : (
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                l.subscriptionStatus === "ACTIVE"
                                  ? "bg-blue-50 text-blue-700"
                                  : l.subscriptionStatus === "PENDING_PAYMENT"
                                  ? "bg-amber-50 text-amber-800"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {l.subscriptionStatus}
                              {l.planCode ? ` (${l.planCode})` : ""}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void updateLearnerAccess(
                                  l.userId,
                                  { is_free_dev_account: !l.isFreeDevAccount },
                                  `${l.fullName} ${
                                    l.isFreeDevAccount
                                      ? "switched back to subscription-based"
                                      : "enabled as Free Dev Student"
                                  }.`
                                )
                              }
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold hover:bg-slate-100"
                            >
                              {l.isFreeDevAccount
                                ? "Disable Free Dev"
                                : "Make Free Dev"}
                            </button>

                            {l.subscriptionStatus !== "ACTIVE" ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateLearnerAccess(
                                    l.userId,
                                    {
                                      subscription_status: "ACTIVE",
                                      plan_code: l.planCode || "INDIVIDUAL_ANNUAL",
                                      duration_days: 365,
                                    },
                                    `Activated subscription for ${l.fullName}.`
                                  )
                                }
                                className="rounded-lg bg-[#101d40] px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-900"
                              >
                                Activate (365d)
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateLearnerAccess(
                                    l.userId,
                                    { subscription_status: "DEMO_ONLY" },
                                    `Moved ${l.fullName} back to Demo mode.`
                                  )
                                }
                                className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                              >
                                Revoke Sub
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                void updateLearnerAccess(
                                  l.userId,
                                  { demo_tests_used: 0 },
                                  `Reset demo count for ${l.fullName}.`
                                )
                              }
                              title="Reset Demo Count"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold hover:bg-slate-100"
                            >
                              <RotateCcw size={12} /> Reset Demos
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  tone: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
        <Icon size={18} className={tone} />
      </div>
      <p className="mt-2.5 text-2xl font-bold text-slate-900">{value}</p>
    </div>
  );
}
