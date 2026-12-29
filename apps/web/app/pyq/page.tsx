"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookMarked,
  Calendar,
  CheckCircle2,
  Flag,
  FolderTree,
  Layers,
  Lightbulb,
  Play,
  XCircle,
} from "lucide-react";
import StudentShell from "@/components/StudentShell";
import { apiFetch } from "@/lib/api";

type PyqCatalog = {
  hasFullAccess: boolean;
  exam: { id: string; name: string; code: string; description: string | null } | null;
  totalPyqs: number;
  years: Array<{
    year: number;
    questionCount: number;
    papers: Array<{
      pyqExam: string;
      pyqPaper: string | null;
      questionCount: number;
    }>;
  }>;
  subjects: Array<{
    id: string;
    name: string;
    code: string;
    pyqCount: number;
    chapters: Array<{
      id: string;
      name: string;
      pyqCount: number;
      topics: Array<{
        id: string;
        name: string;
        pyqCount: number;
        years: number[];
      }>;
    }>;
  }>;
};

type PyqQuestion = {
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

export default function StudentPyqPage() {
  const [catalog, setCatalog] = useState<PyqCatalog | null>(null);
  const [tab, setTab] = useState<"YEAR" | "SUBJECT">("YEAR");

  // By-Year selections
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [selectedPaper, setSelectedPaper] = useState<string>("");

  // By-Subject -> Chapter -> Topic selections
  const [scopeMode, setScopeMode] = useState<"TOPIC" | "CHAPTER" | "SUBJECT">("TOPIC");
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [topicId, setTopicId] = useState("");
  const [optionalYearFilter, setOptionalYearFilter] = useState<string>("");

  const [difficulty, setDifficulty] = useState("");
  const [limit, setLimit] = useState("20");

  // Active Practice Runner
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [sessionTitle, setSessionTitle] = useState("");
  const [questions, setQuestions] = useState<PyqQuestion[]>([]);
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

  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void apiFetch<PyqCatalog>("/student/pyqs/catalog")
      .then((res) => {
        setCatalog(res);
        if (res.years?.length > 0) {
          setSelectedYear(res.years[0].year);
        }
        if (res.subjects?.length > 0) {
          setSubjectId(res.subjects[0].id);
          if (res.subjects[0].chapters?.[0]) {
            setChapterId(res.subjects[0].chapters[0].id);
            if (res.subjects[0].chapters[0].topics?.[0]) {
              setTopicId(res.subjects[0].chapters[0].topics[0].id);
            }
          }
        }
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Unable to load PYQ bank.")
      )
      .finally(() => setLoadingCatalog(false));
  }, []);

  const currentYearObj = catalog?.years.find((y) => y.year === selectedYear) ?? null;
  const currentSubject = catalog?.subjects.find((s) => s.id === subjectId) ?? null;
  const chapters = currentSubject?.chapters ?? [];
  const currentChapter = chapters.find((c) => c.id === chapterId) ?? null;
  const topics = currentChapter?.topics ?? [];

  async function startPyqSession() {
    setBusy(true);
    setError("");
    setSummary(null);
    setFeedback(null);
    setSelectedOptionId("");
    setAnswerText("");
    setShowHint(false);
    setIndex(0);

    try {
      const payload: Record<string, unknown> = {
        pyqOnly: true,
        difficulty: difficulty || undefined,
        limit: Number(limit),
      };

      if (tab === "YEAR") {
        if (selectedYear != null) payload.pyqYear = selectedYear;
        if (selectedPaper) {
          const [pExam, pPaper] = selectedPaper.split("::");
          if (pExam) payload.pyqExam = pExam;
          if (pPaper) payload.pyqPaper = pPaper;
        }
        payload.autoMix = true;
      } else {
        if (optionalYearFilter) payload.pyqYear = Number(optionalYearFilter);
        if (scopeMode === "TOPIC") payload.topicId = topicId;
        else if (scopeMode === "CHAPTER") payload.chapterId = chapterId;
        else payload.subjectId = subjectId;
      }

      const res = await apiFetch<{
        attempt: { id: string };
        topic: { name: string };
        questions: PyqQuestion[];
      }>("/practice-attempts/start", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setAttemptId(res.attempt.id);
      setSessionTitle(res.topic?.name ?? "Previous Year Questions");
      setQuestions(res.questions ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to start PYQ practice."
      );
    } finally {
      setBusy(false);
    }
  }

  const current = questions[index] ?? null;

  async function checkAnswer() {
    if (!attemptId || !current) return;
    setBusy(true);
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
      setBusy(false);
    }
  }

  async function finishSession() {
    if (!attemptId) return;
    setBusy(true);
    setError("");
    try {
      const res = await apiFetch<typeof summary>(
        `/practice-attempts/${attemptId}/submit`,
        { method: "POST" }
      );
      setSummary(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit session.");
    } finally {
      setBusy(false);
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
      void finishSession();
    }
  }

  const canStart =
    tab === "YEAR"
      ? Boolean(selectedYear != null)
      : scopeMode === "SUBJECT"
        ? Boolean(subjectId)
        : scopeMode === "CHAPTER"
          ? Boolean(chapterId)
          : Boolean(topicId);

  return (
    <StudentShell>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-blue-700">
              STUDENT PORTAL / PREVIOUS YEAR PAPERS
            </p>
            <h1 className="mt-1 text-3xl font-bold text-slate-900">
              Previous Year Questions (PYQs)
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Practice authentic past exam papers by Year or implicitly organized
              by Subject → Chapter → Topic.
            </p>
          </div>
          {catalog?.exam && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-right">
              <p className="text-[11px] font-bold uppercase text-blue-700">
                {catalog.exam.name}
              </p>
              <p className="text-sm font-extrabold text-[#061f40]">
                {catalog.totalPyqs} Published PYQs
              </p>
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {!attemptId && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
            <div className="flex flex-wrap gap-2 border-b border-slate-100 pb-4">
              <button
                type="button"
                onClick={() => setTab("YEAR")}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                  tab === "YEAR"
                    ? "bg-[#061f40] text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Calendar size={16} /> Practice by Year / Paper
              </button>
              <button
                type="button"
                onClick={() => setTab("SUBJECT")}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                  tab === "SUBJECT"
                    ? "bg-[#061f40] text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <FolderTree size={16} /> Practice by Subject → Chapter → Topic
              </button>
            </div>

            {loadingCatalog ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Loading previous year papers...
              </p>
            ) : catalog?.totalPyqs === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
                <BookMarked size={32} className="mx-auto mb-2 text-slate-400" />
                <p className="font-semibold text-slate-800">
                  No Previous Year Questions published yet for{" "}
                  {catalog.exam?.name ?? "your exam"}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Check back soon once administrators upload and publish past papers.
                </p>
              </div>
            ) : tab === "YEAR" ? (
              <div className="space-y-5">
                <div>
                  <p className="mb-2.5 text-xs font-bold uppercase text-slate-500">
                    1. Select Exam Year
                  </p>
                  <div className="grid gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {(catalog?.years ?? []).map((y) => {
                      const active = selectedYear === y.year;
                      return (
                        <button
                          key={y.year}
                          type="button"
                          onClick={() => {
                            setSelectedYear(y.year);
                            setSelectedPaper("");
                          }}
                          className={`rounded-2xl border p-4 text-left transition ${
                            active
                              ? "border-blue-600 bg-blue-50/80 ring-2 ring-blue-100"
                              : "border-slate-200 hover:border-blue-300"
                          }`}
                        >
                          <p className="text-xl font-black text-[#061f40]">
                            {y.year}
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-blue-700">
                            {y.questionCount} Questions
                          </p>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {y.papers.length} paper{y.papers.length === 1 ? "" : "s"}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {currentYearObj && currentYearObj.papers.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-bold uppercase text-slate-500">
                      2. Filter Paper / Shift (Optional)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedPaper("")}
                        className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                          selectedPaper === ""
                            ? "bg-blue-600 text-white"
                            : "border border-slate-200 bg-slate-50 text-slate-700"
                        }`}
                      >
                        All {currentYearObj.year} Papers ({currentYearObj.questionCount})
                      </button>
                      {currentYearObj.papers.map((p) => {
                        const key = `${p.pyqExam}::${p.pyqPaper ?? ""}`;
                        const active = selectedPaper === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setSelectedPaper(key)}
                            className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                              active
                                ? "bg-blue-600 text-white"
                                : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            {p.pyqExam}
                            {p.pyqPaper ? ` · ${p.pyqPaper}` : ""} ({p.questionCount})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {(["TOPIC", "CHAPTER", "SUBJECT"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setScopeMode(m)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                        scopeMode === m
                          ? "bg-blue-600 text-white"
                          : "border border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      By {m === "TOPIC" ? "Topic" : m === "CHAPTER" ? "Chapter" : "Subject"}
                    </button>
                  ))}
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="text-xs font-semibold uppercase text-slate-600">
                    Subject
                    <select
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                      value={subjectId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setSubjectId(nextId);
                        const nextSub = catalog?.subjects.find((s) => s.id === nextId);
                        const nextChap = nextSub?.chapters?.[0];
                        setChapterId(nextChap?.id ?? "");
                        setTopicId(nextChap?.topics?.[0]?.id ?? "");
                      }}
                    >
                      {(catalog?.subjects ?? []).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.pyqCount} PYQs)
                        </option>
                      ))}
                    </select>
                  </label>

                  {scopeMode !== "SUBJECT" && (
                    <label className="text-xs font-semibold uppercase text-slate-600">
                      Chapter
                      <select
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                        value={chapterId}
                        onChange={(e) => {
                          const nextCid = e.target.value;
                          setChapterId(nextCid);
                          const nextCh = chapters.find((c) => c.id === nextCid);
                          setTopicId(nextCh?.topics?.[0]?.id ?? "");
                        }}
                      >
                        {chapters.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.pyqCount} PYQs)
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {scopeMode === "TOPIC" && (
                    <label className="text-xs font-semibold uppercase text-slate-600">
                      Topic
                      <select
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                        value={topicId}
                        onChange={(e) => setTopicId(e.target.value)}
                      >
                        {topics.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.pyqCount} PYQs)
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <label className="text-xs font-semibold uppercase text-slate-600">
                    Year Filter (Optional)
                    <select
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                      value={optionalYearFilter}
                      onChange={(e) => setOptionalYearFilter(e.target.value)}
                    >
                      <option value="">All Years</option>
                      {(catalog?.years ?? []).map((y) => (
                        <option key={y.year} value={String(y.year)}>
                          {y.year} ({y.questionCount} Qs)
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            )}

            {catalog && catalog.totalPyqs > 0 && (
              <div className="flex flex-wrap items-end justify-between gap-4 border-t border-slate-100 pt-5">
                <div className="flex flex-wrap gap-3">
                  <label className="text-xs font-semibold uppercase text-slate-600">
                    Difficulty
                    <select
                      className="mt-1 block rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value)}
                    >
                      <option value="">All Difficulties</option>
                      <option value="EASY">Easy</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HARD">Hard</option>
                    </select>
                  </label>
                  <label className="text-xs font-semibold uppercase text-slate-600">
                    Questions
                    <select
                      className="mt-1 block rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                      value={limit}
                      onChange={(e) => setLimit(e.target.value)}
                    >
                      <option value="10">Up to 10 Qs</option>
                      <option value="20">Up to 20 Qs</option>
                      <option value="30">Up to 30 Qs</option>
                      <option value="60">Up to 60 Qs</option>
                      <option value="100">Up to 100 Qs (Full Paper)</option>
                    </select>
                  </label>
                </div>

                <button
                  type="button"
                  disabled={!canStart || busy}
                  onClick={() => void startPyqSession()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#061f40] px-6 py-3 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-50"
                >
                  <Play size={16} />
                  {busy ? "Loading PYQs..." : "Start PYQ Practice"}
                </button>
              </div>
            )}
          </section>
        )}

        {/* Result Summary */}
        {attemptId && summary && (
          <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-5 text-center">
            <CheckCircle2 className="mx-auto text-emerald-600" size={44} />
            <h2 className="text-2xl font-bold text-slate-900">
              PYQ Practice Completed!
            </h2>
            <p className="text-sm text-slate-500">{sessionTitle}</p>

            <div className="grid gap-3 sm:grid-cols-4 text-left">
              <StatBox label="Score" value={String(summary.total_score)} />
              <StatBox label="Accuracy" value={`${summary.percentage}%`} />
              <StatBox label="Correct" value={String(summary.correct_answers)} />
              <StatBox label="Wrong" value={String(summary.incorrect_answers)} />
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
                Choose Another Paper / Topic
              </button>
            </div>
          </section>
        )}

        {/* Active PYQ Question Runner with Corner Exam + Year Badge */}
        {attemptId && !summary && current && (
          <section className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="text-xs font-semibold uppercase text-slate-500">
                <span>
                  {sessionTitle} · Question {index + 1} of {questions.length}
                </span>
                <p className="mt-1 text-[11px] font-medium text-slate-400">
                  {current.difficulty} · +{current.marks} / -{current.negativeMarks} marks
                </p>
              </div>

              {(current.pyqYear || current.sourceType === "PREVIOUS_YEAR") && (
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-gradient-to-r from-[#061f40] to-blue-800 px-3 py-1.5 text-xs font-extrabold text-white shadow-sm">
                  <Layers size={12} className="text-sky-300" />
                  <span>
                    {current.pyqExam || catalog?.exam?.name || "PYQ"}
                    {current.pyqYear ? ` · ${current.pyqYear}` : ""}
                    {current.pyqPaper ? ` (${current.pyqPaper})` : ""}
                  </span>
                </div>
              )}
            </div>

            <p className="text-lg font-semibold leading-relaxed text-slate-900">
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
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700"
                >
                  <Lightbulb size={14} />
                  {showHint ? "Hide Hint" : "Show Hint"}
                </button>
                {showHint && (
                  <p className="mt-2 rounded-xl bg-blue-50 p-3 text-xs text-blue-900">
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
                onClick={() => void finishSession()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Flag size={14} /> End &amp; Submit
              </button>

              {!feedback ? (
                <button
                  type="button"
                  disabled={
                    busy ||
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
    </StudentShell>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
    </div>
  );
}
