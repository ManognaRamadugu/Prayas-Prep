"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Play,
  Lightbulb,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Flag,
} from "lucide-react";
import StudentShell from "@/components/StudentShell";
import { apiFetch } from "@/lib/api";

type Syllabus = {
  exam: { id: string; name: string; code: string };
  subjects: Array<{
    id: string;
    name: string;
    chapters: Array<{
      id: string;
      name: string;
      topics: Array<{ id: string; name: string; question_count: number }>;
    }>;
  }>;
};

type PracticeQuestion = {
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
  hint: string | null;
  options: Array<{ id: string; optionText: string; optionOrder: number }>;
};

function PracticeContent() {
  const searchParams = useSearchParams();
  const initialTopicId = searchParams.get("topicId") || "";

  const [syllabus, setSyllabus] = useState<Syllabus | null>(null);
  const [mode, setMode] = useState<"TOPIC" | "CHAPTER" | "SUBJECT" | "MIX">(
    initialTopicId ? "TOPIC" : "TOPIC"
  );
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [topicId, setTopicId] = useState(initialTopicId);
  const [difficulty, setDifficulty] = useState("");
  const [limit, setLimit] = useState("10");

  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [topicTitle, setTopicTitle] = useState("");
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState("");
  const [answerText, setAnswerText] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<{
    isCorrect: boolean;
    marksAwarded: number;
    explanation: string | null;
  } | null>(null);

  const [summary, setSummary] = useState<{
    total_questions: number;
    attempted_questions: number;
    correct_answers: number;
    incorrect_answers: number;
    skipped_questions: number;
    total_score: number;
    percentage: number;
  } | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void apiFetch<Syllabus>("/student/syllabus")
      .then((res) => {
        setSyllabus(res);
        const subjects = res.subjects ?? [];
        if (initialTopicId) {
          for (const s of subjects) {
            for (const c of s.chapters) {
              if (c.topics.some((t) => t.id === initialTopicId)) {
                setSubjectId(s.id);
                setChapterId(c.id);
                setTopicId(initialTopicId);
                return;
              }
            }
          }
        } else if (subjects[0]) {
          setSubjectId(subjects[0].id);
          if (subjects[0].chapters?.[0]) {
            setChapterId(subjects[0].chapters[0].id);
            if (subjects[0].chapters[0].topics?.[0]) {
              setTopicId(subjects[0].chapters[0].topics[0].id);
            }
          }
        }
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Unable to load syllabus.")
      );
  }, [initialTopicId]);

  const subjects = syllabus?.subjects ?? [];
  const currentSubject = subjects.find((s) => s.id === subjectId);
  const chapters = currentSubject?.chapters ?? [];
  const currentChapter = chapters.find((c) => c.id === chapterId);
  const topics = currentChapter?.topics ?? [];

  async function startSession() {
    setLoading(true);
    setError("");
    setSummary(null);
    setFeedback(null);
    setSelectedOptionId("");
    setAnswerText("");
    setShowHint(false);
    setIndex(0);

    try {
      const payload: Record<string, unknown> = {
        difficulty: difficulty || undefined,
        limit: Number(limit),
      };
      if (mode === "TOPIC") payload.topicId = topicId;
      else if (mode === "CHAPTER") payload.chapterId = chapterId;
      else if (mode === "SUBJECT") payload.subjectId = subjectId;
      else payload.autoMix = true;

      const res = await apiFetch<{
        attempt: { id: string };
        topic: { name: string };
        questions: PracticeQuestion[];
      }>("/practice-attempts/start", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setAttemptId(res.attempt.id);
      setTopicTitle(res.topic?.name ?? "Practice Test");
      setQuestions(res.questions ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to generate practice test."
      );
    } finally {
      setLoading(false);
    }
  }

  const current = questions[index] ?? null;

  async function checkAnswer() {
    if (!attemptId || !current) return;
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{
        isCorrect: boolean;
        marksAwarded: number;
        explanation: string | null;
      }>(`/practice-attempts/${attemptId}/answer`, {
        method: "POST",
        body: JSON.stringify({
          attemptQuestionId: current.attemptQuestionId,
          ...(current.questionType === "NUMERICAL"
            ? { answerText: answerText.trim() }
            : { selectedOptionId }),
        }),
      });
      setFeedback(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit answer.");
    } finally {
      setLoading(false);
    }
  }

  async function finishPractice() {
    if (!attemptId) return;
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<typeof summary>(
        `/practice-attempts/${attemptId}/submit`,
        { method: "POST" }
      );
      setSummary(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to finish practice."
      );
    } finally {
      setLoading(false);
    }
  }

  function nextQuestion() {
    if (index < questions.length - 1) {
      setIndex((i) => i + 1);
      setSelectedOptionId("");
      setAnswerText("");
      setFeedback(null);
      setShowHint(false);
    } else {
      void finishPractice();
    }
  }

  const canStart =
    mode === "MIX" ||
    (mode === "SUBJECT" && Boolean(subjectId)) ||
    (mode === "CHAPTER" && Boolean(chapterId)) ||
    (mode === "TOPIC" && Boolean(topicId));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-sm font-semibold text-blue-700">
          STUDENT PORTAL / AUTO-GENERATED PRACTICE
        </p>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">
          Practice Test Generator
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Automatically generate a practice test from existing questions for
          your grade by topic, chapter, subject, or full syllabus mix.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {!attemptId && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase text-slate-600">
              Practice Scope
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  { id: "TOPIC", label: "Single Topic" },
                  { id: "CHAPTER", label: "Full Chapter" },
                  { id: "SUBJECT", label: "Full Subject" },
                  { id: "MIX", label: "Grade Syllabus Mix" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                    mode === item.id
                      ? "border-blue-600 bg-blue-50 text-blue-800"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {mode !== "MIX" && (
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="text-xs font-semibold uppercase text-slate-600">
                Subject
                <select
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                  value={subjectId}
                  onChange={(e) => {
                    const nextSub = subjects.find(
                      (s) => s.id === e.target.value
                    );
                    setSubjectId(e.target.value);
                    const ch = nextSub?.chapters?.[0];
                    setChapterId(ch?.id ?? "");
                    setTopicId(ch?.topics?.[0]?.id ?? "");
                  }}
                >
                  <option value="">Select subject...</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>

              {(mode === "CHAPTER" || mode === "TOPIC") && (
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Chapter
                  <select
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                    value={chapterId}
                    onChange={(e) => {
                      const nextCh = chapters.find(
                        (c) => c.id === e.target.value
                      );
                      setChapterId(e.target.value);
                      setTopicId(nextCh?.topics?.[0]?.id ?? "");
                    }}
                  >
                    <option value="">Select chapter...</option>
                    {chapters.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {mode === "TOPIC" && (
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Topic
                  <select
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                    value={topicId}
                    onChange={(e) => setTopicId(e.target.value)}
                  >
                    <option value="">Select topic...</option>
                    {topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.question_count} Qs)
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-semibold uppercase text-slate-600">
              Difficulty
              <select
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
              >
                <option value="">Mixed</option>
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
              </select>
            </label>

            <label className="text-xs font-semibold uppercase text-slate-600">
              Questions
              <select
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
              >
                <option value="5">5 Questions</option>
                <option value="10">10 Questions</option>
                <option value="20">20 Questions</option>
                <option value="30">30 Questions</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            disabled={!canStart || loading}
            onClick={() => void startSession()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#061f40] px-6 py-3 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
          >
            <Play size={16} />
            {loading ? "Generating..." : "Generate & Start Practice Test"}
          </button>
        </section>
      )}

      {attemptId && summary && (
        <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-5 text-center">
          <CheckCircle2 className="mx-auto text-emerald-600" size={44} />
          <h2 className="text-2xl font-bold text-slate-900">
            Practice Completed!
          </h2>
          <p className="text-sm text-slate-500">{topicTitle}</p>

          <div className="grid gap-3 sm:grid-cols-4 text-left">
            <Box label="Score" value={String(summary.total_score)} />
            <Box label="Accuracy" value={`${summary.percentage}%`} />
            <Box label="Correct" value={String(summary.correct_answers)} />
            <Box label="Wrong" value={String(summary.incorrect_answers)} />
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              href={`/history/${attemptId}`}
              className="rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
            >
              Review Solutions
            </Link>
            <button
              type="button"
              onClick={() => {
                setAttemptId(null);
                setSummary(null);
                setQuestions([]);
              }}
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold hover:bg-slate-50"
            >
              Generate Another
            </button>
          </div>
        </section>
      )}

      {attemptId && !summary && current && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold uppercase text-slate-500">
            <span>
              {topicTitle} · Question {index + 1} of {questions.length}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {(current.pyqYear || current.sourceType === "PREVIOUS_YEAR") && (
                <span className="rounded-lg bg-[#061f40] px-2.5 py-1 text-[11px] font-bold normal-case text-white">
                  {current.pyqExam || syllabus?.exam?.name || "PYQ"}
                  {current.pyqYear ? ` · ${current.pyqYear}` : ""}
                </span>
              )}
              <span>
                {current.difficulty} · +{current.marks} / -{current.negativeMarks}
              </span>
            </div>
          </div>

          <p className="text-lg font-semibold text-slate-900">
            {current.questionText}
          </p>

          {current.questionType === "NUMERICAL" ? (
            <input
              disabled={Boolean(feedback)}
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              placeholder="Enter numerical answer..."
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
            />
          ) : (
            <div className="space-y-2.5">
              {current.options.map((opt, idx) => {
                const picked = selectedOptionId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={Boolean(feedback)}
                    onClick={() => setSelectedOptionId(opt.id)}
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

          {current.hint && (
            <div>
              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700"
              >
                <Lightbulb size={14} />
                {showHint ? "Hide Hint" : "Show Hint"}
              </button>
              {showHint && (
                <p className="mt-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                  {current.hint}
                </p>
              )}
            </div>
          )}

          {feedback && (
            <div
              className={`rounded-xl border p-4 text-sm ${
                feedback.isCorrect
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-red-200 bg-red-50 text-red-900"
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {feedback.isCorrect ? (
                  <CheckCircle2 size={17} />
                ) : (
                  <XCircle size={17} />
                )}
                {feedback.isCorrect ? "Correct!" : "Incorrect"} (
                {feedback.marksAwarded >= 0
                  ? `+${feedback.marksAwarded}`
                  : feedback.marksAwarded}{" "}
                marks)
              </div>
              {feedback.explanation && (
                <p className="mt-2 text-xs leading-5">{feedback.explanation}</p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => void finishPractice()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Flag size={14} /> End &amp; Submit
            </button>

            {!feedback ? (
              <button
                type="button"
                disabled={
                  loading ||
                  (current.questionType === "NUMERICAL"
                    ? !answerText.trim()
                    : !selectedOptionId)
                }
                onClick={() => void checkAnswer()}
                className="rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                Check Answer
              </button>
            ) : (
              <button
                type="button"
                onClick={nextQuestion}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#061f40] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-900"
              >
                {index < questions.length - 1 ? "Next Question" : "View Result"}
                <ArrowRight size={15} />
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

function Box({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
    </div>
  );
}

export default function StudentPracticePage() {
  return (
    <StudentShell>
      <Suspense
        fallback={
          <p className="p-8 text-sm text-slate-500">Loading practice...</p>
        }
      >
        <PracticeContent />
      </Suspense>
    </StudentShell>
  );
}
