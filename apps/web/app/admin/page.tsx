"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Building2,
  BookOpen,
  FileQuestion,
  BarChart3,
  ArrowRight,
  Users,
  CheckCircle2,
  CreditCard,
  Upload,
  AlertCircle,
  ClipboardList,
  UserCheck,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

type Overview = {
  summary: {
    totalSchools: number;
    activeSchools: number;
    totalStudents: number;
    activatedStudents: number;
    b2cStudents?: number;
    b2cOnboardedStudents?: number;
    totalQuestions: number;
    publishedQuestions: number;
    pendingReviewQuestions: number;
    totalTests: number;
    platformTests?: number;
    schoolTests?: number;
    submittedAttempts: number;
    activeExams: number;
  };
};

const cards = [
  {
    title: "Schools & Access",
    description:
      "Create and manage schools, assign School Admins, and configure class exam permissions.",
    href: "/admin/schools",
    icon: Building2,
    cta: "Manage Schools",
  },
  {
    title: "School Subscriptions",
    description:
      "Configure plans, student seat quotas, billing cycles, renewals, and validity windows.",
    href: "/admin/subscriptions",
    icon: CreditCard,
    cta: "Manage Subscriptions",
  },
  {
    title: "Syllabus Management",
    description:
      "Organize or bulk import exams, curricula, grades, subjects, chapters, and topics.",
    href: "/admin/syllabus",
    icon: BookOpen,
    cta: "Manage Syllabus",
  },
  {
    title: "Master Question Bank",
    description:
      "Author, multi-format bulk import across grades, review, and publish shared questions.",
    href: "/admin/question-bank",
    icon: FileQuestion,
    cta: "Open Question Bank",
  },
  {
    title: "Platform Mock Tests",
    description:
      "Publish platform mock and chapter tests for individual learners.",
    href: "/admin/tests",
    icon: ClipboardList,
    cta: "Manage Platform Tests",
  },
  {
    title: "Platform Reports",
    description:
      "Inspect school adoption, student activations, question coverage, and test activity.",
    href: "/admin/reports",
    icon: BarChart3,
    cta: "View Reports",
  },
];

export default function SuperAdminDashboard() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void apiFetch<Overview>("/platform/overview")
      .then(setOverview)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Unable to load metrics.")
      );
  }, []);

  const summary = overview?.summary;
  const publishPct =
    summary && summary.totalQuestions > 0
      ? Math.round((summary.publishedQuestions / summary.totalQuestions) * 100)
      : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      {/* Executive Command Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#101d40] via-[#172b45] to-[#1e3a6e] p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-300">
              Platform Administration
            </p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
              Super Admin Command Center
            </h1>
            <p className="mt-2 text-sm leading-6 text-blue-100/80">
              Oversee schools, subscriptions, grade-layered syllabi, shared Master
              Question Bank quality, and cross-school engagement in real time.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/admin/question-bank/bulk-upload"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#101d40] shadow transition hover:bg-blue-50"
            >
              <Upload size={15} /> Bulk Upload Questions
            </Link>
            <Link
              href="/admin/subscriptions"
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
            >
              <CreditCard size={15} /> Manage Subscriptions
            </Link>
          </div>
        </div>

        {summary && (
          <div className="mt-6 grid gap-4 border-t border-white/10 pt-5 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <div className="flex justify-between text-xs text-blue-200">
                <span>Master Question Bank Publish Readiness</span>
                <span className="font-bold text-white">{publishPct}%</span>
              </div>
              <div className="mt-2 h-2 w-full rounded-full bg-white/15">
                <div
                  className="h-2 rounded-full bg-emerald-400 transition-all duration-500"
                  style={{ width: `${publishPct}%` }}
                />
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs text-blue-100">
              <AlertCircle
                size={18}
                className={
                  summary.pendingReviewQuestions > 0
                    ? "text-amber-300"
                    : "text-emerald-300"
                }
              />
              <span>
                <strong className="text-white">
                  {summary.pendingReviewQuestions}
                </strong>{" "}
                questions pending review
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs text-blue-100">
              <CheckCircle2 size={18} className="text-blue-300" />
              <span>
                <strong className="text-white">{summary.activeExams}</strong>{" "}
                active exam tracks live
              </span>
            </div>
          </div>
        )}
      </section>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <MetricCard
          label="Active Schools"
          value={
            summary ? `${summary.activeSchools} / ${summary.totalSchools}` : "—"
          }
          icon={Building2}
        />
        <MetricCard
          label="School Students"
          value={
            summary
              ? `${summary.activatedStudents} / ${summary.totalStudents}`
              : "—"
          }
          icon={Users}
        />
        <MetricCard
          label="Individual Learners"
          value={
            summary
              ? `${summary.b2cStudents ?? 0} (${summary.b2cOnboardedStudents ?? 0} onboarded)`
              : "—"
          }
          icon={UserCheck}
        />
        <MetricCard
          label="Published Questions"
          value={
            summary
              ? `${summary.publishedQuestions} / ${summary.totalQuestions}`
              : "—"
          }
          icon={CheckCircle2}
        />
        <MetricCard
          label="Tests & Attempts"
          value={
            summary
              ? `${summary.totalTests} tests · ${summary.submittedAttempts} attempts`
              : "—"
          }
          icon={BarChart3}
        />
      </div>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {cards.map((item) => {
          const Icon = item.icon;
          return (
            <section
              key={item.title}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
            >
              <div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700 transition group-hover:bg-blue-600 group-hover:text-white">
                  <Icon size={22} />
                </div>
                <h2 className="mt-4 text-lg font-bold text-slate-900">
                  {item.title}
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  {item.description}
                </p>
              </div>
              <Link
                href={item.href}
                className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline"
              >
                {item.cta}
                <ArrowRight size={15} />
              </Link>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function MetricCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {label}
        </p>
        <Icon size={18} className="text-blue-600" />
      </div>
      <p className="mt-3 text-2xl font-bold text-slate-900">{value}</p>
    </div>
  );
}
