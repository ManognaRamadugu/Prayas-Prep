"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Save,
  Send,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Archive,
  CopyPlus,
  Plus,
  Trash2,
  Eye,
  Pencil,
  AlertTriangle,
  History,
  Search,
  Sparkles,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

type Option = {
  option_text: string;
  is_correct: boolean;
};

type TopicIndexItem = {
  topic_id: string;
  topic_name: string;
  chapter_name: string;
  subject_name: string;
  grade_name: string;
  exam_name: string;
};

type ReviewRecord = {
  id: string;
  decision: string;
  comments?: string | null;
  reviewed_at?: string | null;
  created_at?: string | null;
};

type QuestionDetail = {
  id: string;
  question_text: string;
  question_type: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "NUMERICAL" | "TRUE_FALSE";
  difficulty: "EASY" | "MEDIUM" | "HARD";
  source_type: string;
  pyq_year?: number | null;
  pyq_exam?: string | null;
  pyq_paper?: string | null;
  explanation: string | null;
  hint: string | null;
  marks: number;
  negative_marks: number;
  tags: string[];
  is_group_question: boolean;
  status: string;
  version: number;
  question_options: Array<{
    id: string;
    option_text: string;
    option_order: number;
    is_correct: boolean;
  }>;
  question_answers: Array<{ id: string; answer_text: string }>;
  question_topics: Array<{ topic_id: string }>;
  question_reviews?: ReviewRecord[];
};

const LETTERS = ["A", "B", "C", "D", "E", "F"];

const statusStyle: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700 border-slate-200",
  PENDING_REVIEW: "bg-amber-50 text-amber-800 border-amber-200",
  APPROVED: "bg-blue-50 text-blue-800 border-blue-200",
  PUBLISHED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-800 border-rose-200",
  ARCHIVED: "bg-slate-200/70 text-slate-600 border-slate-300",
};

export default function QuestionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [question, setQuestion] = useState<QuestionDetail | null>(null);
  const [topicIndex, setTopicIndex] = useState<TopicIndexItem[]>([]);
  const [topicIds, setTopicIds] = useState<string[]>([]);
  const [topicSearch, setTopicSearch] = useState("");
  const [questionText, setQuestionText] = useState("");
  const [questionType, setQuestionType] =
    useState<QuestionDetail["question_type"]>("SINGLE_CHOICE");
  const [difficulty, setDifficulty] =
    useState<QuestionDetail["difficulty"]>("MEDIUM");
  const [sourceType, setSourceType] = useState("VERIFIED");
  const [pyqYear, setPyqYear] = useState("");
  const [pyqExam, setPyqExam] = useState("");
  const [pyqPaper, setPyqPaper] = useState("");
  const [options, setOptions] = useState<Option[]>([]);
  const [answerText, setAnswerText] = useState("");
  const [explanation, setExplanation] = useState("");
  const [hint, setHint] = useState("");
  const [marks, setMarks] = useState("1");
  const [negativeMarks, setNegativeMarks] = useState("0");
  const [tags, setTags] = useState("");
  const [isGroupQuestion, setIsGroupQuestion] = useState(false);
  const [reviewComments, setReviewComments] = useState("");
  const [showStudentPreview, setShowStudentPreview] = useState(true);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [q, index] = await Promise.all([
        apiFetch<QuestionDetail>(`/cms/questions/${id}`),
        apiFetch<TopicIndexItem[]>("/cms/syllabus/topic-index"),
      ]);
      setQuestion(q);
      setTopicIndex(index);
      setQuestionText(q.question_text ?? "");
      setQuestionType(q.question_type ?? "SINGLE_CHOICE");
      setDifficulty(q.difficulty ?? "MEDIUM");
      setSourceType(q.source_type || "VERIFIED");
      setPyqYear(q.pyq_year != null ? String(q.pyq_year) : "");
      setPyqExam(q.pyq_exam || "");
      setPyqPaper(q.pyq_paper || "");
      setExplanation(q.explanation || "");
      setHint(q.hint || "");
      setMarks(String(q.marks ?? 1));
      setNegativeMarks(String(q.negative_marks ?? 0));
      setTags((q.tags ?? []).join(", "));
      setIsGroupQuestion(Boolean(q.is_group_question));
      setTopicIds((q.question_topics ?? []).map((t) => t.topic_id));
      setOptions(
        [...(q.question_options ?? [])]
          .sort((a, b) => a.option_order - b.option_order)
          .map((o) => ({
            option_text: o.option_text ?? "",
            is_correct: Boolean(o.is_correct),
          }))
      );
      setAnswerText(q.question_answers?.[0]?.answer_text ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load question.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id) void load();
  }, [id]);

  const isReadOnly = question?.status === "PUBLISHED";

  const selectedTopicObjects = useMemo(() => {
    const map = new Map(topicIndex.map((t) => [t.topic_id, t]));
    return topicIds
      .map((tid) => map.get(tid))
      .filter(Boolean) as TopicIndexItem[];
  }, [topicIds, topicIndex]);

  const filteredTopicIndex = useMemo(() => {
    const q = topicSearch.trim().toLowerCase();
    if (!q) return topicIndex;
    return topicIndex.filter(
      (t) =>
        t.topic_name.toLowerCase().includes(q) ||
        t.chapter_name.toLowerCase().includes(q) ||
        t.subject_name.toLowerCase().includes(q) ||
        t.grade_name.toLowerCase().includes(q) ||
        t.exam_name.toLowerCase().includes(q)
    );
  }, [topicIndex, topicSearch]);

  const qualityChecks = useMemo(() => {
    const validOpts = options.filter((o) => o.option_text.trim() !== "");
    const correctCount = validOpts.filter((o) => o.is_correct).length;
    const answerOk =
      questionType === "NUMERICAL"
        ? answerText.trim() !== ""
        : questionType === "MULTIPLE_CHOICE"
          ? validOpts.length >= 2 && correctCount >= 1
          : validOpts.length >= 2 && correctCount === 1;

    return {
      stemOk: questionText.trim().length > 0,
      answerOk,
      topicsOk: topicIds.length > 0,
      explanationOk: explanation.trim().length > 0,
      correctCount,
      validOptsCount: validOpts.length,
    };
  }, [questionText, questionType, options, answerText, topicIds, explanation]);

  async function saveChanges() {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await apiFetch(`/cms/questions/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          question_text: questionText.trim(),
          question_type: questionType,
          difficulty,
          source_type: sourceType,
          ...(sourceType === "PREVIOUS_YEAR" || pyqYear.trim()
            ? {
                pyq_year: pyqYear.trim() ? Number(pyqYear) : null,
                pyq_exam: pyqExam.trim() || null,
                pyq_paper: pyqPaper.trim() || null,
              }
            : {}),
          explanation,
          hint,
          marks: Number(marks),
          negative_marks: Number(negativeMarks),
          tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
          is_group_question: isGroupQuestion,
          topic_ids: topicIds,
          options: questionType === "NUMERICAL" ? [] : options,
          answer_text: questionType === "NUMERICAL" ? answerText.trim() : undefined,
        }),
      });
      setMessage("Question updated successfully.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update question.");
    } finally {
      setSaving(false);
    }
  }

  async function runWorkflow(
    path: string,
    body?: Record<string, unknown>,
    successMsg?: string,
    redirectToNew?: boolean
  ) {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const res = await apiFetch<{ id?: string }>(path, {
        method: "POST",
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (redirectToNew && res?.id) {
        router.push(`/admin/question-bank/${res.id}`);
        return;
      }
      if (successMsg) setMessage(successMsg);
      setReviewComments("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Workflow action failed.");
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50";

  if (loading) {
    return <p className="p-8 text-sm text-slate-500">Loading question...</p>;
  }

  if (!question) {
    return (
      <div className="p-8 space-y-3">
        <p className="text-sm text-red-600">{error || "Question not found."}</p>
        <Link href="/admin/question-bank" className="text-sm font-semibold text-blue-700">
          ← Back to Question Bank
        </Link>
      </div>
    );
  }

  const sortedReviews = [...(question.question_reviews ?? [])].sort((a, b) =>
    String(b.reviewed_at ?? b.created_at ?? "").localeCompare(
      String(a.reviewed_at ?? a.created_at ?? "")
    )
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/question-bank"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-700"
        >
          <ArrowLeft size={16} /> Back to Master Question Bank
        </Link>

        <button
          type="button"
          onClick={() => setShowStudentPreview((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          {showStudentPreview ? <Pencil size={14} /> : <Eye size={14} />}
          {showStudentPreview ? "Hide Student Preview" : "Show Student Preview"}
        </button>
      </div>

      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">
              v{question.version ?? 1}
            </span>
            <span
              className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${
                statusStyle[question.status] || "bg-slate-100"
              }`}
            >
              {question.status.replaceAll("_", " ")}
            </span>
            <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
              +{marks} / -{negativeMarks} marks
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            Review &amp; Manage Question
          </h1>
          <p className="text-xs text-slate-500">
            {isReadOnly
              ? "Published questions are locked for integrity. Create a new draft version to revise."
              : "Verify the rendered student view, check syllabus links, and save or transition workflow status."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {!isReadOnly && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveChanges()}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              <Save size={16} />
              Save Changes
            </button>
          )}

          {question.status === "DRAFT" && (
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void runWorkflow(
                  `/cms/questions/${id}/submit-review`,
                  undefined,
                  "Submitted for review."
                )
              }
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              <Send size={16} />
              Submit for Review
            </button>
          )}

          {question.status === "APPROVED" && (
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void runWorkflow(
                  `/cms/questions/${id}/publish`,
                  undefined,
                  "Question published to active bank."
                )
              }
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 size={16} />
              Publish Live
            </button>
          )}

          {isReadOnly && (
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void runWorkflow(
                  `/cms/questions/${id}/new-version`,
                  undefined,
                  undefined,
                  true
                )
              }
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <CopyPlus size={16} />
              Create New Draft Version
            </button>
          )}

          {question.status !== "ARCHIVED" && (
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void runWorkflow(
                  `/cms/questions/${id}/archive`,
                  undefined,
                  "Question archived."
                )
              }
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <Archive size={16} />
              Archive
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          {message}
        </div>
      )}

      {/* Live Student Preview & Quality Audit Banner */}
      {showStudentPreview && (
        <section className="rounded-2xl border border-blue-200 bg-gradient-to-br from-white to-slate-50 p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
            <div className="flex items-center gap-2">
              <Eye size={17} className="text-blue-700" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                Student View &amp; Answer Verification
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                  qualityChecks.answerOk
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-rose-100 text-rose-800"
                }`}
              >
                {qualityChecks.answerOk ? (
                  <CheckCircle2 size={12} />
                ) : (
                  <AlertTriangle size={12} />
                )}
                {qualityChecks.answerOk ? "Answer Key Valid" : "Check Answer Key"}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                  qualityChecks.topicsOk
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-rose-100 text-rose-800"
                }`}
              >
                {qualityChecks.topicsOk ? (
                  <CheckCircle2 size={12} />
                ) : (
                  <AlertTriangle size={12} />
                )}
                {topicIds.length} Topic(s)
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                  qualityChecks.explanationOk
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {qualityChecks.explanationOk ? (
                  <CheckCircle2 size={12} />
                ) : (
                  <AlertTriangle size={12} />
                )}
                {qualityChecks.explanationOk ? "Explanation Added" : "No Explanation"}
              </span>
            </div>
          </div>

          <div className="space-y-4">
            <p className="whitespace-pre-wrap text-base font-semibold leading-relaxed text-slate-900">
              {questionText || "(Question text is empty)"}
            </p>

            {questionType === "NUMERICAL" ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <p className="text-xs font-bold uppercase text-emerald-700">
                  Correct Numerical Answer
                </p>
                <p className="mt-1 text-lg font-bold text-emerald-950">
                  {answerText || "(Not specified)"}
                </p>
              </div>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {options.map((opt, idx) => (
                  <div
                    key={idx}
                    className={`flex items-start justify-between gap-2.5 rounded-xl border p-3.5 text-sm ${
                      opt.is_correct
                        ? "border-emerald-300 bg-emerald-50 font-semibold text-emerald-950"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                          opt.is_correct
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {LETTERS[idx] ?? idx + 1}
                      </span>
                      <span className="pt-0.5">
                        {opt.option_text || "(Empty option)"}
                      </span>
                    </div>
                    {opt.is_correct && (
                      <CheckCircle2
                        size={16}
                        className="mt-0.5 shrink-0 text-emerald-600"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            {(explanation.trim() || hint.trim()) && (
              <div className="grid gap-3 sm:grid-cols-2">
                {explanation.trim() && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5">
                    <p className="text-xs font-bold uppercase text-blue-800">
                      Explanation
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                      {explanation}
                    </p>
                  </div>
                )}
                {hint.trim() && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
                    <p className="text-xs font-bold uppercase text-amber-800">
                      Hint
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                      {hint}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Two-Column Content & Review Layout */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left 2 Columns: Question Stem, Options, Explanation */}
        <section className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Question Content
          </h2>

          <label className="block text-xs font-semibold uppercase text-slate-600">
            Question Text
            <textarea
              rows={5}
              disabled={isReadOnly}
              className={inputClass}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
            />
          </label>

          {questionType === "NUMERICAL" ? (
            <label className="block text-xs font-semibold uppercase text-slate-600">
              Numerical Answer
              <input
                disabled={isReadOnly}
                className={inputClass}
                value={answerText}
                onChange={(e) => setAnswerText(e.target.value)}
              />
            </label>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase text-slate-600">
                  Options (Mark Correct Answer)
                </p>
                {!isReadOnly && questionType !== "TRUE_FALSE" && (
                  <button
                    type="button"
                    onClick={() =>
                      setOptions((prev) => [
                        ...prev,
                        { option_text: "", is_correct: false },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                  >
                    <Plus size={14} /> Add Option
                  </button>
                )}
              </div>
              {options.map((opt, idx) => (
                <div
                  key={idx}
                  className={`flex items-center gap-3 rounded-xl border p-2.5 transition ${
                    opt.is_correct
                      ? "border-emerald-300 bg-emerald-50/50"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                      opt.is_correct
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {LETTERS[idx] ?? idx + 1}
                  </span>
                  <input
                    disabled={isReadOnly || questionType === "TRUE_FALSE"}
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
                    value={opt.option_text}
                    onChange={(e) =>
                      setOptions((prev) =>
                        prev.map((o, i) =>
                          i === idx ? { ...o, option_text: e.target.value } : o
                        )
                      )
                    }
                  />
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      disabled={isReadOnly}
                      checked={opt.is_correct}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setOptions((prev) =>
                          prev.map((o, i) => {
                            if (i === idx) return { ...o, is_correct: checked };
                            if (
                              checked &&
                              (questionType === "SINGLE_CHOICE" ||
                                questionType === "TRUE_FALSE")
                            ) {
                              return { ...o, is_correct: false };
                            }
                            return o;
                          })
                        );
                      }}
                      className="accent-emerald-600"
                    />
                    Correct
                  </label>
                  {!isReadOnly &&
                    questionType !== "TRUE_FALSE" &&
                    options.length > 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          setOptions((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-red-500 hover:text-red-700"
                        aria-label="Remove option"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-semibold uppercase text-slate-600">
              Explanation
              <textarea
                rows={4}
                disabled={isReadOnly}
                className={inputClass}
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
              />
            </label>
            <label className="text-xs font-semibold uppercase text-slate-600">
              Hint
              <textarea
                rows={4}
                disabled={isReadOnly}
                className={inputClass}
                value={hint}
                onChange={(e) => setHint(e.target.value)}
              />
            </label>
          </div>
        </section>

        {/* Right Column: Review Actions, Settings, Topics, Audit */}
        <div className="space-y-6">
          {/* Review Decision Box */}
          {(question.status === "DRAFT" ||
            question.status === "PENDING_REVIEW" ||
            question.status === "APPROVED") && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 space-y-3">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Sparkles size={15} className="text-amber-600" />
                Review Decision
              </h2>
              <textarea
                rows={2}
                value={reviewComments}
                onChange={(e) => setReviewComments(e.target.value)}
                placeholder="Optional review comments..."
                className="w-full rounded-xl border border-amber-200 bg-white p-3 text-xs outline-none focus:border-amber-400"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    void runWorkflow(
                      "/cms/questions/bulk-action",
                      {
                        ids: [id],
                        action: "PUBLISH",
                        comments: reviewComments.trim() || undefined,
                      },
                      "Approved and published live."
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 size={14} /> Approve &amp; Publish Live
                </button>

                {question.status === "PENDING_REVIEW" && (
                  <>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void runWorkflow(
                          `/cms/questions/${id}/review`,
                          { decision: "APPROVED", comments: reviewComments },
                          "Question approved."
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      <CheckCircle2 size={14} /> Approve Only
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void runWorkflow(
                          `/cms/questions/${id}/review`,
                          { decision: "RETURNED", comments: reviewComments },
                          "Returned to Draft."
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                    >
                      <RotateCcw size={14} /> Return to Draft
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void runWorkflow(
                          `/cms/questions/${id}/review`,
                          { decision: "REJECTED", comments: reviewComments },
                          "Question rejected."
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      <XCircle size={14} /> Reject
                    </button>
                  </>
                )}
              </div>
            </section>
          )}

          {/* Classification & Scoring */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Classification &amp; Scoring
            </h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold uppercase text-slate-600">
                Type
                <select
                  disabled={isReadOnly}
                  className={inputClass}
                  value={questionType}
                  onChange={(e) =>
                    setQuestionType(
                      e.target.value as QuestionDetail["question_type"]
                    )
                  }
                >
                  <option value="SINGLE_CHOICE">Single Choice</option>
                  <option value="MULTIPLE_CHOICE">Multiple Choice</option>
                  <option value="NUMERICAL">Numerical</option>
                  <option value="TRUE_FALSE">True / False</option>
                </select>
              </label>
              <label className="text-xs font-semibold uppercase text-slate-600">
                Difficulty
                <select
                  disabled={isReadOnly}
                  className={inputClass}
                  value={difficulty}
                  onChange={(e) =>
                    setDifficulty(
                      e.target.value as QuestionDetail["difficulty"]
                    )
                  }
                >
                  <option value="EASY">Easy</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HARD">Hard</option>
                </select>
              </label>
              <label className="text-xs font-semibold uppercase text-slate-600">
                Marks
                <input
                  type="number"
                  step="0.25"
                  disabled={isReadOnly}
                  className={inputClass}
                  value={marks}
                  onChange={(e) => setMarks(e.target.value)}
                />
              </label>
              <label className="text-xs font-semibold uppercase text-slate-600">
                Negative Marks
                <input
                  type="number"
                  step="0.25"
                  disabled={isReadOnly}
                  className={inputClass}
                  value={negativeMarks}
                  onChange={(e) => setNegativeMarks(e.target.value)}
                />
              </label>
            </div>

            <label className="block text-xs font-semibold uppercase text-slate-600">
              Tags (comma separated)
              <input
                disabled={isReadOnly}
                className={inputClass}
                value={tags}
                onChange={(e) => setTags(e.target.value)}
              />
            </label>

            {(sourceType === "PREVIOUS_YEAR" || pyqYear) && (
              <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-3.5">
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  PYQ Year
                  <input
                    type="number"
                    min={1970}
                    max={2100}
                    disabled={isReadOnly}
                    className={inputClass}
                    value={pyqYear}
                    onChange={(e) => setPyqYear(e.target.value)}
                    placeholder="e.g. 2024"
                  />
                </label>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  PYQ Exam Label
                  <input
                    disabled={isReadOnly}
                    className={inputClass}
                    value={pyqExam}
                    onChange={(e) => setPyqExam(e.target.value)}
                    placeholder="e.g. JEE Main"
                  />
                </label>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Paper / Shift
                  <input
                    disabled={isReadOnly}
                    className={inputClass}
                    value={pyqPaper}
                    onChange={(e) => setPyqPaper(e.target.value)}
                    placeholder="e.g. Jan 27 Shift 1"
                  />
                </label>
              </div>
            )}
          </section>

          {/* Topic Associations */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Topic Associations ({topicIds.length} selected)
            </p>

            {selectedTopicObjects.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedTopicObjects.map((t) => (
                  <span
                    key={t.topic_id}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-800"
                  >
                    {t.exam_name} ({t.grade_name}) → {t.topic_name}
                  </span>
                ))}
              </div>
            )}

            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-2.5 text-slate-400"
              />
              <input
                value={topicSearch}
                onChange={(e) => setTopicSearch(e.target.value)}
                placeholder="Filter syllabus topics..."
                className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs outline-none focus:border-blue-500"
              />
            </div>

            <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 p-3 space-y-1.5">
              {filteredTopicIndex.map((item) => (
                <label
                  key={item.topic_id}
                  className="flex cursor-pointer items-start gap-2 text-xs text-slate-700"
                >
                  <input
                    type="checkbox"
                    disabled={isReadOnly}
                    checked={topicIds.includes(item.topic_id)}
                    onChange={() =>
                      setTopicIds((prev) =>
                        prev.includes(item.topic_id)
                          ? prev.filter((t) => t !== item.topic_id)
                          : [...prev, item.topic_id]
                      )
                    }
                    className="mt-0.5 accent-blue-700"
                  />
                  <span>
                    <span className="font-semibold">{item.exam_name}</span>{" "}
                    <span className="text-slate-500">({item.grade_name})</span>{" "}
                    → {item.subject_name} → {item.chapter_name} →{" "}
                    <span className="font-semibold text-blue-700">
                      {item.topic_name}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </section>

          {/* Review Audit History */}
          {sortedReviews.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                <History size={14} /> Review History ({sortedReviews.length})
              </p>
              <div className="space-y-2">
                {sortedReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">
                        {rev.decision}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {rev.reviewed_at || rev.created_at
                          ? new Date(
                              String(rev.reviewed_at || rev.created_at)
                            ).toLocaleString()
                          : ""}
                      </span>
                    </div>
                    {rev.comments && (
                      <p className="mt-1 text-slate-600">{rev.comments}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
