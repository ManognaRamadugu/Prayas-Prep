"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Power } from "lucide-react";
import { apiFetch } from "@/lib/api";

type TestDetailResponse = {
  test: {
    id: string;
    name: string;
    description: string | null;
    test_type: string;
    duration_minutes: number;
    total_questions: number;
    total_marks: number;
    is_active: boolean;
    curricula?: { name: string; exams?: { name: string; code: string } };
    test_assignments?: Array<{ id: string; class_name: string; section: string }>;
  };
  questions: Array<{
    id: string;
    question_order: number;
    questions: {
      id: string;
      question_text: string;
      question_type: string;
      difficulty: string;
      marks: number;
      school_id: string | null;
    };
  }>;
  attempts: Array<{
    id: string;
    status: string;
    submitted_at: string | null;
    score: number;
    student_name: string;
    roll_number: string;
    class_name: string;
    section: string;
    result: {
      total_questions: number;
      correct_answers: number;
      incorrect_answers: number;
      skipped_questions: number;
      total_score: number;
      percentage: number;
    } | null;
  }>;
};

export default function SchoolTestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<TestDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<TestDetailResponse>(`/school-admin/tests/${id}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load test.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id) void load();
  }, [id]);

  async function toggleActive() {
    if (!data) return;
    try {
      await apiFetch(`/school-admin/tests/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !data.test.is_active }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update status.");
    }
  }

  if (loading) {
    return <p className="p-8 text-sm text-slate-500">Loading test details...</p>;
  }

  if (!data) {
    return (
      <div className="p-8 space-y-3">
        <p className="text-sm text-red-600">{error || "Test not found."}</p>
        <Link href="/school-admin/tests" className="text-sm font-semibold text-blue-700">
          ← Back to Tests
        </Link>
      </div>
    );
  }

  const { test, questions, attempts } = data;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link
        href="/school-admin/tests"
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-700"
      >
        <ArrowLeft size={16} /> Back to Tests
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase text-blue-700">
            {test.test_type} · {test.curricula?.exams?.name ?? ""}
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">{test.name}</h1>
          {test.description && (
            <p className="mt-1 text-sm text-slate-500">{test.description}</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => void toggleActive()}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold ${
            test.is_active
              ? "bg-emerald-50 text-emerald-700"
              : "bg-slate-200 text-slate-700"
          }`}
        >
          <Power size={15} />
          {test.is_active ? "Published (Click to Hide)" : "Hidden (Click to Publish)"}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-4">
        <Info label="Duration" value={`${test.duration_minutes} mins`} />
        <Info label="Questions" value={String(test.total_questions)} />
        <Info label="Total Marks" value={String(test.total_marks)} />
        <Info label="Attempts" value={String(attempts.length)} />
      </div>

      {/* Student Attempts */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-5">
          <h2 className="text-lg font-bold text-slate-900">
            Student Attempts &amp; Results ({attempts.length})
          </h2>
        </div>

        {attempts.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            No student attempts yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-5 py-3">Class</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Correct / Wrong</th>
                  <th className="px-5 py-3">Score</th>
                  <th className="px-5 py-3">Percentage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attempts.map((a) => (
                  <tr key={a.id}>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-900">
                        {a.student_name}
                      </p>
                      <p className="text-xs text-slate-500">{a.roll_number}</p>
                    </td>
                    <td className="px-5 py-4">
                      {a.class_name} - {a.section}
                    </td>
                    <td className="px-5 py-4">{a.status}</td>
                    <td className="px-5 py-4">
                      {a.result
                        ? `${a.result.correct_answers} / ${a.result.incorrect_answers}`
                        : "—"}
                    </td>
                    <td className="px-5 py-4 font-semibold">{a.score ?? 0}</td>
                    <td className="px-5 py-4 font-bold text-blue-700">
                      {a.result ? `${a.result.percentage}%` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Questions in test */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
        <h2 className="text-lg font-bold text-slate-900">
          Included Questions ({questions.length})
        </h2>
        {questions.map((row) => (
          <div
            key={row.id}
            className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 p-3 text-sm"
          >
            <div>
              <p className="font-medium text-slate-800">
                {row.question_order}. {row.questions?.question_text}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {row.questions?.school_id ? "School Question" : "Master Bank"} ·{" "}
                {row.questions?.difficulty} · {row.questions?.marks} marks
              </p>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
    </div>
  );
}
