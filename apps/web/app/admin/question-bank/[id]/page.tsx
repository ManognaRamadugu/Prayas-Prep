"use client";

import { useEffect, useState } from "react";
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

type QuestionDetail = {
  id: string;
  question_text: string;
  question_type: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "NUMERICAL" | "TRUE_FALSE";
  difficulty: "EASY" | "MEDIUM" | "HARD";
  source_type: string;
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
};

export default function QuestionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [question, setQuestion] = useState<QuestionDetail | null>(null);
  const [topicIndex, setTopicIndex] = useState<TopicIndexItem[]>([]);
  const [topicIds, setTopicIds] = useState<string[]>([]);
  const [questionText, setQuestionText] = useState("");
  const [questionType, setQuestionType] =
    useState<QuestionDetail["question_type"]>("SINGLE_CHOICE");
  const [difficulty, setDifficulty] =
    useState<QuestionDetail["difficulty"]>("MEDIUM");
  const [sourceType, setSourceType] = useState("VERIFIED");
  const [options, setOptions] = useState<Option[]>([]);
  const [answerText, setAnswerText] = useState("");
  const [explanation, setExplanation] = useState("");
  const [hint, setHint] = useState("");
  const [marks, setMarks] = useState("1");
  const [negativeMarks, setNegativeMarks] = useState("0");
  const [tags, setTags] = useState("");
  const [isGroupQuestion, setIsGroupQuestion] = useState(false);
  const [reviewComments, setReviewComments] = useState("");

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

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      <Link
        href="/admin/question-bank"
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-700"
      >
        <ArrowLeft size={16} /> Back to Question Bank
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
            Question v{question.version ?? 1} · {question.status.replaceAll("_", " ")}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            View &amp; Manage Question
          </h1>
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
              Publish Question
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

      {question.status === "PENDING_REVIEW" && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 space-y-4">
          <h2 className="font-bold text-slate-900">Review Decision</h2>
          <textarea
            rows={2}
            value={reviewComments}
            onChange={(e) => setReviewComments(e.target.value)}
            placeholder="Optional review comments..."
            className="w-full rounded-xl border border-amber-200 bg-white p-3 text-sm outline-none"
          />
          <div className="flex flex-wrap gap-3">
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <CheckCircle2 size={15} /> Approve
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
            >
              <RotateCcw size={15} /> Return to Draft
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
            >
              <XCircle size={15} /> Reject
            </button>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="grid gap-4 sm:grid-cols-4">
          <label className="text-xs font-semibold uppercase text-slate-600">
            Type
            <select
              disabled={isReadOnly}
              className={inputClass}
              value={questionType}
              onChange={(e) =>
                setQuestionType(e.target.value as QuestionDetail["question_type"])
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
                setDifficulty(e.target.value as QuestionDetail["difficulty"])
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
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase text-slate-600">
                Options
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
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700"
                >
                  <Plus size={14} /> Add Option
                </button>
              )}
            </div>
            {options.map((opt, idx) => (
              <div
                key={idx}
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-2.5"
              >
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
                />
                <input
                  disabled={isReadOnly || questionType === "TRUE_FALSE"}
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                  value={opt.option_text}
                  onChange={(e) =>
                    setOptions((prev) =>
                      prev.map((o, i) =>
                        i === idx ? { ...o, option_text: e.target.value } : o
                      )
                    )
                  }
                />
                {!isReadOnly &&
                  questionType !== "TRUE_FALSE" &&
                  options.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        setOptions((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-red-500 hover:text-red-700"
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
              rows={3}
              disabled={isReadOnly}
              className={inputClass}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
            />
          </label>
          <label className="text-xs font-semibold uppercase text-slate-600">
            Hint
            <textarea
              rows={3}
              disabled={isReadOnly}
              className={inputClass}
              value={hint}
              onChange={(e) => setHint(e.target.value)}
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

        <div>
          <p className="mb-2 text-xs font-semibold uppercase text-slate-600">
            Topic Associations ({topicIds.length} selected)
          </p>
          <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 p-3 space-y-1.5">
            {topicIndex.map((item) => (
              <label
                key={item.topic_id}
                className="flex items-center gap-2 text-xs text-slate-700"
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
                />
                <span className="font-semibold">{item.exam_name}</span>
                <span className="text-slate-500">({item.grade_name})</span>
                <span>→ {item.subject_name}</span>
                <span>→ {item.chapter_name}</span>
                <span className="font-semibold text-blue-700">
                  → {item.topic_name}
                </span>
              </label>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
