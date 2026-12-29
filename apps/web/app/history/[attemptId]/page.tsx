"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, XCircle, MinusCircle } from "lucide-react";
import StudentShell from "@/components/StudentShell";
import { apiFetch } from "@/lib/api";

type ReviewResponse = {
  attempt: {
    id: string;
    title: string;
    score: number;
    submittedAt: string | null;
  };
  result: {
    total_questions: number;
    attempted_questions: number;
    correct_answers: number;
    incorrect_answers: number;
    skipped_questions: number;
    total_score: number;
    percentage: number;
  } | null;
  items: Array<{
    attemptQuestionId: string;
    questionOrder: number;
    questionText: string;
    questionType: string;
    sourceType?: string | null;
    pyqYear?: number | null;
    pyqExam?: string | null;
    pyqPaper?: string | null;
    explanation: string | null;
    options: Array<{
      id: string;
      optionText: string;
      optionOrder: number;
      isCorrect: boolean;
    }>;
    selectedOptionId: string | null;
    submittedAnswerText: string | null;
    correctAnswerText: string | null;
    isCorrect: boolean | null;
    marksAwarded: number;
  }>;
};

export default function AttemptReviewPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const [data, setData] = useState<ReviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!attemptId) return;
    void apiFetch<ReviewResponse>(`/student/attempts/${attemptId}/review`)
      .then(setData)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Unable to load review.")
      )
      .finally(() => setLoading(false));
  }, [attemptId]);

  return (
    <StudentShell>
      <div className="mx-auto max-w-4xl space-y-6 pb-10">
        <Link
          href="/history"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-700"
        >
          <ArrowLeft size={16} /> Back to History
        </Link>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading || !data ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Loading solution review...
          </p>
        ) : (
          <>
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h1 className="text-2xl font-bold text-slate-900">
                {data.attempt.title}
              </h1>
              {data.result && (
                <div className="mt-4 grid gap-3 sm:grid-cols-4">
                  <Stat label="Score" value={String(data.result.total_score)} />
                  <Stat label="Percentage" value={`${data.result.percentage}%`} />
                  <Stat
                    label="Correct"
                    value={String(data.result.correct_answers)}
                  />
                  <Stat
                    label="Wrong / Skipped"
                    value={`${data.result.incorrect_answers} / ${data.result.skipped_questions}`}
                  />
                </div>
              )}
            </section>

            <div className="space-y-4">
              {data.items.map((item) => (
                <section
                  key={item.attemptQuestionId}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold uppercase">
                    <span className="text-slate-500">
                      Question {item.questionOrder}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {(item.pyqYear || item.sourceType === "PREVIOUS_YEAR") && (
                        <span className="rounded-lg bg-[#061f40] px-2.5 py-0.5 text-[11px] font-bold normal-case text-white">
                          {item.pyqExam || "PYQ"}
                          {item.pyqYear ? ` · ${item.pyqYear}` : ""}
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 ${
                          item.isCorrect === true
                            ? "text-emerald-700"
                            : item.isCorrect === false
                              ? "text-red-600"
                              : "text-slate-500"
                        }`}
                      >
                        {item.isCorrect === true ? (
                          <>
                            <CheckCircle2 size={14} /> Correct (+
                            {item.marksAwarded})
                          </>
                        ) : item.isCorrect === false ? (
                          <>
                            <XCircle size={14} /> Incorrect ({item.marksAwarded})
                          </>
                        ) : (
                          <>
                            <MinusCircle size={14} /> Skipped
                          </>
                        )}
                      </span>
                    </div>
                  </div>

                  <p className="font-semibold text-slate-900">
                    {item.questionText}
                  </p>

                  {item.questionType === "NUMERICAL" ? (
                    <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-1">
                      <p>
                        <strong>Your answer:</strong>{" "}
                        {item.submittedAnswerText || "Not answered"}
                      </p>
                      <p className="text-emerald-700">
                        <strong>Correct answer:</strong>{" "}
                        {item.correctAnswerText ?? "—"}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {item.options.map((opt, idx) => {
                        const isSelected = opt.id === item.selectedOptionId;
                        return (
                          <div
                            key={opt.id}
                            className={`rounded-xl border px-3.5 py-2 text-xs ${
                              opt.isCorrect
                                ? "border-emerald-300 bg-emerald-50 font-semibold text-emerald-900"
                                : isSelected
                                  ? "border-red-300 bg-red-50 text-red-900"
                                  : "border-slate-100 bg-slate-50 text-slate-700"
                            }`}
                          >
                            {String.fromCharCode(65 + idx)}. {opt.optionText}
                            {opt.isCorrect && " ✓"}
                            {isSelected && !opt.isCorrect && " (Your choice)"}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {item.explanation && (
                    <div className="rounded-xl bg-blue-50 p-3 text-xs text-blue-900">
                      <strong>Explanation:</strong> {item.explanation}
                    </div>
                  )}
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </StudentShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
      <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
    </div>
  );
}
