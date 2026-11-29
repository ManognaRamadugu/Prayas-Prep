"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Users,
  FileQuestion,
  ClipboardList,
  BarChart3,
  ArrowRight,
  BookOpen,
  Upload,
  Plus,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

type ReportSummary = {
  summary: {
    totalStudents: number;
    activeStudents: number;
    activatedStudents: number;
    totalTests: number;
    publishedTests: number;
    submittedAttempts: number;
    averagePercentage: number;
  };
};

const dashboardItems = [
  {
    title: "Student Management",
    description:
      "Add students, bulk upload records, issue activation codes, and manage exam overrides.",
    href: "/school-admin/students",
    button: "Manage Students",
    icon: Users,
  },
  {
    title: "Question Bank",
    description:
      "Browse the shared Master Question Bank and create or bulk-upload school-specific questions.",
    href: "/school-admin/question-bank",
    button: "Open Question Bank",
    icon: FileQuestion,
  },
  {
    title: "Tests & Assessments",
    description:
      "Create mock, weekly, and chapter tests from master and school questions, assign to classes, and review scores.",
    href: "/school-admin/tests",
    button: "Manage Tests",
    icon: ClipboardList,
  },
  {
    title: "Reports & Analytics",
    description:
      "Drill into class-by-class performance and download class or individual student Excel/CSV reports.",
    href: "/school-admin/reports",
    button: "View Reports",
    icon: BarChart3,
  },
];

export default function SchoolAdminDashboard() {
  const [data, setData] = useState<ReportSummary | null>(null);

  useEffect(() => {
    void apiFetch<ReportSummary>("/school-admin/reports")
      .then(setData)
      .catch(() => null);
  }, []);

  const s = data?.summary;
  const activationPct =
    s && s.totalStudents > 0
      ? Math.round((s.activatedStudents / s.totalStudents) * 100)
      : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      {/* Workspace Hero */}
      <section className="rounded-3xl bg-gradient-to-br from-[#073568] via-[#082b50] to-[#0d4685] p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-300">
              School Workspace
            </p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
              School Admin Dashboard
            </h1>
            <p className="mt-2 text-sm leading-6 text-blue-100/80">
              Manage your school&apos;s students, custom &amp; master question
              banks, mock assessments, and downloadable performance reports.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/school-admin/tests/new"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#073568] shadow transition hover:bg-blue-50"
            >
              <Plus size={15} /> Create Mock Test
            </Link>
            <Link
              href="/school-admin/question-bank/bulk-upload"
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
            >
              <Upload size={15} /> Bulk Upload Questions
            </Link>
          </div>
        </div>

        {s && (
          <div className="mt-6 grid gap-4 border-t border-white/10 pt-5 sm:grid-cols-2">
            <div>
              <div className="flex justify-between text-xs text-blue-200">
                <span>Student Account Activation Progress</span>
                <span className="font-bold text-white">
                  {s.activatedStudents} / {s.totalStudents} ({activationPct}%)
                </span>
              </div>
              <div className="mt-2 h-2 w-full rounded-full bg-white/15">
                <div
                  className="h-2 rounded-full bg-emerald-400 transition-all duration-500"
                  style={{ width: `${activationPct}%` }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-white/10 px-4 py-2.5 text-xs">
              <span className="text-blue-100">Submitted Test Attempts</span>
              <span className="text-base font-extrabold text-white">
                {s.submittedAttempts}
              </span>
            </div>
          </div>
        )}
      </section>

      {s && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="Students (Active)"
            value={`${s.activeStudents} / ${s.totalStudents}`}
          />
          <Stat label="Activated Accounts" value={String(s.activatedStudents)} />
          <Stat
            label="Published Tests"
            value={`${s.publishedTests} / ${s.totalTests}`}
          />
          <Stat label="Avg Test Score" value={`${s.averagePercentage}%`} />
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        {dashboardItems.map((item) => {
          const Icon = item.icon;
          return (
            <section
              key={item.title}
              className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700 transition group-hover:bg-[#073568] group-hover:text-white">
                <Icon size={24} />
              </div>
              <h2 className="mt-5 text-xl font-bold text-slate-900">
                {item.title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {item.description}
              </p>
              <Link
                href={item.href}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#073568] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-900"
              >
                {item.button}
                <ArrowRight size={16} />
              </Link>
            </section>
          );
        })}
      </div>

      <section className="rounded-2xl border border-blue-100 bg-blue-50/60 p-6">
        <div className="flex items-center gap-3">
          <BookOpen className="text-blue-700" size={22} />
          <h2 className="font-bold text-slate-900">School Isolation &amp; Shared Bank</h2>
        </div>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          All student records, school-specific questions, tests, and analytics
          are strictly isolated to your school. Shared Master Question Bank items
          are read-only and ready to include in your scheduled tests.
        </p>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
    </div>
  );
}
