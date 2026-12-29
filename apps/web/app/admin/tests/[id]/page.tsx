"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Power } from "lucide-react";
import { apiFetch } from "@/lib/api";

type PlatformTestDetail = {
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
    };
  }>;
  attempts: Array<{
    id: string;
    status: string;
    submitted_at: string | null;
    score: number;
    student_name: string;
    student_email: string | null;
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

export default function PlatformTestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<PlatformTestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<PlatformTestDetail>(`/platform/tests/${id}`);
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load platform test."
      );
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
      await apiFetch(`/platform/tests/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !data.test.is_active }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update status.");
    }
  }

  if (loading) {
    return (
      <p className="py-12 text-center text-sm text-slate-500">
        Loading test details...
      </p>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <Link
          href="/admin/tests"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700"
        >
          <ArrowLeft size={16} /> Back to Platform Tests
        </Link>
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error || "Platform test not found."}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/admin/tests"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline"
          >
            <ArrowLeft size={16} /> Back to Platform Tests
          </Link>
          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            {data.test.name}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {data.test.curricula?.exams?.name ?? ""} · {data.test.test_type} ·{" "}
            {data.test.duration_minutes} mins · {data.test.total_questions}{" "}
            questions · {data.test.total_marks} marks
          </p>
        </div>

        <button
          type="button"
          onClick={() => void toggleActive()}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-100"
        >
          <Power size={16} />
          {data.test.is_active ? "Published (Click to Draft)" : "Draft (Click to Publish)"}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h2 className="text-lg font-bold text-slate-900">
            Questions ({data.questions.length})
          </h2>
          <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
            {data.questions.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm"
              >
                <p className="font-semibold text-slate-800">
                  Q{item.question_order}. {item.questions.question_text}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {item.questions.question_type} · {item.questions.difficulty} ·{" "}
                  {item.questions.marks} marks
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h2 className="text-lg font-bold text-slate-900">
            Learner Attempts ({data.attempts.length})
          </h2>
          {data.attempts.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No individual learners have attempted this test yet.
            </p>
          ) : (
            <div className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto">
              {data.attempts.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between py-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {a.student_name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {a.student_email ?? "Individual Learner"} · {a.status}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-slate-900">
                      {a.result ? `${a.result.percentage}%` : "In progress"}
                    </p>
                    {a.result && (
                      <p className="text-xs text-slate-500">
                        {a.result.correct_answers}/{a.result.total_questions} correct
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
