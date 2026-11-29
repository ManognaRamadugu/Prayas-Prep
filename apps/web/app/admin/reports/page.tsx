"use client";

import { useEffect, useState } from "react";
import { RefreshCw, Building2, FileQuestion, GraduationCap, Activity } from "lucide-react";
import { apiFetch } from "@/lib/api";

type PlatformReport = {
  summary: {
    totalSchools: number;
    activeSchools: number;
    totalStudents: number;
    activatedStudents: number;
    totalQuestions: number;
    masterQuestions: number;
    publishedQuestions: number;
    pendingReviewQuestions: number;
    totalTests: number;
    totalAttempts: number;
    submittedAttempts: number;
    activeExams: number;
  };
  questionsByStatus: Record<string, number>;
  questionsByDifficulty: Record<string, number>;
  schoolBreakdown: Array<{
    id: string;
    name: string;
    code: string;
    status: string;
    totalStudents: number;
    activeStudents: number;
    activatedStudents: number;
    totalTests: number;
  }>;
  exams: Array<{ id: string; name: string; code: string; is_active: boolean }>;
};

export default function PlatformReportsPage() {
  const [report, setReport] = useState<PlatformReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<PlatformReport>("/platform/overview");
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load reports.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-blue-700">
            SUPER ADMIN / ANALYTICS
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Platform Reports &amp; Oversight
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live snapshot across schools, student activations, question bank
            readiness, and test attempts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-100"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading || !report ? (
        <p className="py-12 text-center text-sm text-slate-500">
          Loading platform metrics...
        </p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat
              title="Schools Active"
              value={`${report.summary.activeSchools} / ${report.summary.totalSchools}`}
              icon={Building2}
            />
            <Stat
              title="Activated Students"
              value={`${report.summary.activatedStudents} / ${report.summary.totalStudents}`}
              icon={GraduationCap}
            />
            <Stat
              title="Master Questions (Published)"
              value={`${report.summary.publishedQuestions} / ${report.summary.masterQuestions}`}
              icon={FileQuestion}
            />
            <Stat
              title="Submitted Attempts"
              value={`${report.summary.submittedAttempts} / ${report.summary.totalAttempts}`}
              icon={Activity}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                Question Bank by Status
              </h2>
              <div className="mt-4 space-y-3">
                {Object.entries(report.questionsByStatus).map(([key, count]) => (
                  <div key={key} className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-700">
                      {key.replaceAll("_", " ")}
                    </span>
                    <span className="rounded-lg bg-slate-100 px-3 py-1 font-bold text-slate-900">
                      {count}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                Question Bank by Difficulty
              </h2>
              <div className="mt-4 space-y-3">
                {Object.entries(report.questionsByDifficulty).map(([key, count]) => (
                  <div key={key} className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-700">{key}</span>
                    <span className="rounded-lg bg-blue-50 px-3 py-1 font-bold text-blue-700">
                      {count}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-5">
              <h2 className="text-lg font-bold text-slate-900">
                School-by-School Breakdown
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">School</th>
                    <th className="px-5 py-3">Code</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Active Students</th>
                    <th className="px-5 py-3">Activated</th>
                    <th className="px-5 py-3">Tests Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.schoolBreakdown.map((school) => (
                    <tr key={school.id}>
                      <td className="px-5 py-4 font-semibold text-slate-900">
                        {school.name}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs">
                        {school.code}
                      </td>
                      <td className="px-5 py-4">{school.status}</td>
                      <td className="px-5 py-4">
                        {school.activeStudents} / {school.totalStudents}
                      </td>
                      <td className="px-5 py-4">{school.activatedStudents}</td>
                      <td className="px-5 py-4">{school.totalTests}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Stat({
  title,
  value,
  icon: Icon,
}: {
  title: string;
  value: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase text-slate-500">
          {title}
        </p>
        <Icon size={18} className="text-blue-600" />
      </div>
      <p className="mt-3 text-2xl font-bold text-slate-900">{value}</p>
    </div>
  );
}
