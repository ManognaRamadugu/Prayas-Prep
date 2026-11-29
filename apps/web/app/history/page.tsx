"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { History, ArrowRight } from "lucide-react";
import StudentShell from "@/components/StudentShell";
import { apiFetch } from "@/lib/api";

type HistoryRow = {
  id: string;
  status: string;
  score: number;
  submitted_at: string | null;
  started_at: string;
  tests?: { name: string; test_type: string } | null;
  topics?: { name: string } | null;
  results?: {
    total_questions: number;
    correct_answers: number;
    incorrect_answers: number;
    skipped_questions: number;
    total_score: number;
    percentage: number;
  } | null;
};

export default function StudentHistoryPage() {
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    void apiFetch<HistoryRow[]>("/practice-attempts/history")
      .then((res) => setRows(Array.isArray(res) ? res : []))
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Unable to load history.")
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <StudentShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <p className="text-sm font-semibold text-blue-700">
            STUDENT PORTAL / HISTORY
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Attempt History &amp; Solutions
          </h1>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Loading attempt history...
          </p>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
            <History className="mx-auto mb-3 text-slate-300" size={38} />
            <p className="font-semibold text-slate-800">No attempts yet</p>
            <Link
              href="/practice"
              className="mt-3 inline-block text-sm font-semibold text-blue-700"
            >
              Start practicing →
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {rows.map((item) => {
              const title =
                item.tests?.name ?? item.topics?.name ?? "Practice Session";
              const res = Array.isArray(item.results)
                ? item.results[0]
                : item.results;
              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div>
                    <p className="font-bold text-slate-900">{title}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.status} ·{" "}
                      {new Date(
                        item.submitted_at || item.started_at
                      ).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-6">
                    {res && (
                      <div className="text-right">
                        <p className="text-lg font-bold text-blue-700">
                          {res.percentage}%
                        </p>
                        <p className="text-xs text-slate-500">
                          {res.correct_answers}✓ · {res.incorrect_answers}✗ ·{" "}
                          {res.skipped_questions} skipped
                        </p>
                      </div>
                    )}

                    {item.status === "SUBMITTED" && (
                      <Link
                        href={`/history/${item.id}`}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50"
                      >
                        Review Solutions <ArrowRight size={14} />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </StudentShell>
  );
}
