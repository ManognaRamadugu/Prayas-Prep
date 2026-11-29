"use client";

import { useEffect, useState } from "react";
import { Target, BarChart3, Clock, CheckCircle2 } from "lucide-react";
import StudentShell from "@/components/StudentShell";
import { apiFetch } from "@/lib/api";

type PerformanceResponse = {
  summary: {
    submittedAttempts: number;
    averagePercentage: number;
    overallAccuracy: number;
    todayStudyMinutes: number;
    totalStudyMinutes: number;
  };
  scoreTrend: Array<{
    attemptId: string;
    title: string;
    submittedAt: string | null;
    percentage: number;
    score: number;
  }>;
  topicPerformance: Array<{
    topicId: string;
    topicName: string;
    attempted: number;
    correct: number;
    accuracyPercent: number;
  }>;
};

export default function StudentPerformancePage() {
  const [data, setData] = useState<PerformanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    void apiFetch<PerformanceResponse>("/student/performance")
      .then(setData)
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Unable to load performance."
        )
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <StudentShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <p className="text-sm font-semibold text-blue-700">
            STUDENT PORTAL / ANALYTICS
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            My Performance &amp; Analytics
          </h1>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading || !data ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Loading your analytics...
          </p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Metric
                label="Overall Accuracy"
                value={`${data.summary.overallAccuracy}%`}
                icon={Target}
              />
              <Metric
                label="Average Score"
                value={`${data.summary.averagePercentage}%`}
                icon={BarChart3}
              />
              <Metric
                label="Completed Sessions"
                value={String(data.summary.submittedAttempts)}
                icon={CheckCircle2}
              />
              <Metric
                label="Total Study Time"
                value={`${data.summary.totalStudyMinutes} mins`}
                icon={Clock}
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Recent Score Trend
                </h2>
                {data.scoreTrend.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">
                    Complete a practice session or test to see trends.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {data.scoreTrend.map((row) => (
                      <div key={row.attemptId} className="space-y-1">
                        <div className="flex justify-between text-xs font-semibold">
                          <span className="text-slate-700">{row.title}</span>
                          <span className="text-blue-700">
                            {row.percentage}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100">
                          <div
                            className="h-2 rounded-full bg-blue-600"
                            style={{
                              width: `${Math.max(
                                0,
                                Math.min(100, row.percentage)
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Topic-Level Accuracy
                </h2>
                {data.topicPerformance.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">
                    No topic accuracy data yet.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {data.topicPerformance.map((t) => (
                      <div
                        key={t.topicId}
                        className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-slate-800">
                            {t.topicName}
                          </p>
                          <p className="text-xs text-slate-500">
                            {t.correct} / {t.attempted} correct
                          </p>
                        </div>
                        <span
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                            t.accuracyPercent >= 75
                              ? "bg-emerald-50 text-emerald-700"
                              : t.accuracyPercent >= 50
                                ? "bg-amber-50 text-amber-700"
                                : "bg-red-50 text-red-700"
                          }`}
                        >
                          {t.accuracyPercent}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </StudentShell>
  );
}

function Metric({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
        <Icon size={18} className="text-blue-600" />
      </div>
      <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
    </div>
  );
}
