"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Clock, CheckCircle2, ArrowLeft, ArrowRight } from "lucide-react";
import StudentShell from "@/components/StudentShell";
import { apiFetch } from "@/lib/api";

type TestQuestion = {
  attemptQuestionId: string;
  questionId: string;
  questionOrder: number;
  questionText: string;
  questionType: string;
  difficulty: string;
  sourceType?: string | null;
  pyqYear?: number | null;
  pyqExam?: string | null;
  pyqPaper?: string | null;
  marks: number;
  negativeMarks: number;
  options: Array<{ id: string; optionText: string; optionOrder: number }>;
};

type StartedTest = {
  attempt: { id: string; started_at: string };
  test: {
    id: string;
    name: string;
    duration_minutes: number;
    total_marks: number;
  };
  questions: TestQuestion[];
};

export default function TimedTestRunnerPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [session, setSession] = useState<StartedTest | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<
    Record<string, { selectedOptionId?: string; answerText?: string }>
  >({});
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    void apiFetch<StartedTest>(`/student/tests/${id}/start`, {
      method: "POST",
    })
      .then((res) => {
        setSession(res);
        setSecondsLeft((res.test.duration_minutes || 60) * 60);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Unable to start test.")
      )
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (secondsLeft === null || submitting) return;
    if (secondsLeft <= 0) {
      void submitTest();
      return;
    }
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft, submitting]);

  async function selectAnswer(
    q: TestQuestion,
    payload: { selectedOptionId?: string; answerText?: string }
  ) {
    if (!session) return;
    setAnswers((prev) => ({ ...prev, [q.attemptQuestionId]: payload }));

    if (
      (payload.selectedOptionId || payload.answerText?.trim()) &&
      session.attempt.id
    ) {
      try {
        await apiFetch(`/practice-attempts/${session.attempt.id}/answer`, {
          method: "POST",
          body: JSON.stringify({
            attemptQuestionId: q.attemptQuestionId,
            ...payload,
          }),
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save answer.");
      }
    }
  }

  async function submitTest() {
    if (!session || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      await apiFetch(`/practice-attempts/${session.attempt.id}/submit`, {
        method: "POST",
      });
      router.replace(`/history/${session.attempt.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit test.");
      setSubmitting(false);
    }
  }

  function formatTimer(total: number) {
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  const current = session?.questions[index] ?? null;

  return (
    <StudentShell>
      <div className="mx-auto max-w-5xl space-y-6">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading || !session || !current ? (
          <p className="py-12 text-center text-sm text-slate-500">
            {loading ? "Preparing test..." : "Unable to load test questions."}
          </p>
        ) : (
          <>
            {/* Top bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  {session.test.name}
                </h1>
                <p className="text-xs text-slate-500">
                  {Object.keys(answers).length} of {session.questions.length}{" "}
                  answered · {session.test.total_marks} marks
                </p>
              </div>

              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 px-3.5 py-2 font-mono text-sm font-bold text-blue-700">
                  <Clock size={16} />
                  {secondsLeft !== null ? formatTimer(secondsLeft) : "--:--"}
                </span>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void submitTest()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 size={16} />
                  {submitting ? "Submitting..." : "Submit Test"}
                </button>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-[1fr_240px]">
              {/* Question card */}
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold uppercase text-slate-500">
                  <span>
                    Question {index + 1} of {session.questions.length}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {(current.pyqYear || current.sourceType === "PREVIOUS_YEAR") && (
                      <span className="rounded-lg bg-[#061f40] px-2.5 py-1 text-[11px] font-bold normal-case text-white">
                        {current.pyqExam || "PYQ"}
                        {current.pyqYear ? ` · ${current.pyqYear}` : ""}
                      </span>
                    )}
                    <span>
                      +{current.marks} / -{current.negativeMarks} marks
                    </span>
                  </div>
                </div>

                <p className="text-lg font-semibold text-slate-900">
                  {current.questionText}
                </p>

                {current.questionType === "NUMERICAL" ? (
                  <input
                    value={answers[current.attemptQuestionId]?.answerText ?? ""}
                    onChange={(e) =>
                      void selectAnswer(current, { answerText: e.target.value })
                    }
                    placeholder="Enter numerical answer..."
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                  />
                ) : (
                  <div className="space-y-2.5">
                    {current.options.map((opt, idx) => {
                      const picked =
                        answers[current.attemptQuestionId]?.selectedOptionId ===
                        opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            void selectAnswer(current, {
                              selectedOptionId: opt.id,
                            })
                          }
                          className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left text-sm transition ${
                            picked
                              ? "border-blue-500 bg-blue-50 font-semibold text-blue-900"
                              : "border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <span className="font-bold text-slate-400">
                            {String.fromCharCode(65 + idx)}.
                          </span>
                          <span>{opt.optionText}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex justify-between border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => setIndex((i) => i - 1)}
                    className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-40"
                  >
                    <ArrowLeft size={15} /> Previous
                  </button>
                  <button
                    type="button"
                    disabled={index >= session.questions.length - 1}
                    onClick={() => setIndex((i) => i + 1)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#061f40] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
                  >
                    Next <ArrowRight size={15} />
                  </button>
                </div>
              </section>

              {/* Question palette */}
              <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm h-fit">
                <p className="mb-3 text-xs font-bold uppercase text-slate-500">
                  Question Palette
                </p>
                <div className="grid grid-cols-5 gap-2">
                  {session.questions.map((q, i) => {
                    const answered = Boolean(answers[q.attemptQuestionId]);
                    const isCurrent = i === index;
                    return (
                      <button
                        key={q.attemptQuestionId}
                        type="button"
                        onClick={() => setIndex(i)}
                        className={`h-9 rounded-lg text-xs font-bold transition ${
                          isCurrent
                            ? "ring-2 ring-blue-600 bg-blue-600 text-white"
                            : answered
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        {i + 1}
                      </button>
                    );
                  })}
                </div>
              </aside>
            </div>
          </>
        )}
      </div>
    </StudentShell>
  );
}
