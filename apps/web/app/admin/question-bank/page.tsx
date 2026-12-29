"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  RefreshCw,
  FileQuestion,
  Clock,
  CheckCircle2,
  Archive,
  Eye,
  Send,
  ShieldCheck,
  Filter,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  X,
  AlertTriangle,
  Sparkles,
  BookOpen,
  XCircle,
  ExternalLink,
  Check,
  Layers,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

type QuestionOption = {
  id: string;
  option_text: string;
  option_order: number;
  is_correct: boolean;
};

type QuestionAnswer = {
  id: string;
  answer_text: string;
};

type Question = {
  id: string;
  school_id: string | null;
  question_text: string;
  question_type: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "NUMERICAL" | "TRUE_FALSE";
  difficulty: "EASY" | "MEDIUM" | "HARD";
  marks: number;
  negative_marks?: number;
  explanation?: string | null;
  hint?: string | null;
  version?: number;
  status: string;
  source_type: string;
  pyq_year?: number | null;
  pyq_exam?: string | null;
  pyq_paper?: string | null;
  tags?: string[];
  created_at: string;
  reviewed_at?: string | null;
  published_at?: string | null;
  question_topics?: Array<{ topic_id: string }>;
  question_options?: QuestionOption[];
  question_answers?: QuestionAnswer[];
};

type TopicIndexItem = {
  topic_id: string;
  topic_name: string;
  chapter_id: string;
  chapter_name: string;
  subject_id: string;
  subject_name: string;
  grade_id: string | null;
  grade_name: string;
  grade_sequence: number;
  curriculum_id: string;
  curriculum_name: string;
  exam_id: string;
  exam_name: string;
  exam_code: string;
};

const statusStyle: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700 border-slate-200",
  PENDING_REVIEW: "bg-amber-50 text-amber-800 border-amber-200",
  APPROVED: "bg-blue-50 text-blue-800 border-blue-200",
  PUBLISHED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-800 border-rose-200",
  ARCHIVED: "bg-slate-200/70 text-slate-600 border-slate-300",
};

const difficultyStyle: Record<string, string> = {
  EASY: "bg-emerald-50 text-emerald-700 border-emerald-200",
  MEDIUM: "bg-amber-50 text-amber-700 border-amber-200",
  HARD: "bg-rose-50 text-rose-700 border-rose-200",
};

const LETTERS = ["A", "B", "C", "D", "E", "F"];

function getQualitySummary(q: Question) {
  const options = q.question_options ?? [];
  const correctOptions = options.filter((o) => o.is_correct);
  const hasAnswerText = Boolean(q.question_answers?.[0]?.answer_text?.trim());
  const hasStem = Boolean(q.question_text?.trim());
  const hasTopics = (q.question_topics?.length ?? 0) > 0;
  const hasExplanation = Boolean(q.explanation?.trim());

  let answerValid = false;
  let answerNote = "";
  if (q.question_type === "NUMERICAL") {
    answerValid = hasAnswerText;
    answerNote = answerValid ? "Numerical answer set" : "Missing numerical answer";
  } else if (q.question_type === "MULTIPLE_CHOICE") {
    answerValid = options.length >= 2 && correctOptions.length >= 1;
    answerNote = answerValid
      ? `${correctOptions.length} of ${options.length} options marked correct`
      : "Requires >= 2 options and >= 1 correct answer";
  } else {
    answerValid = options.length >= 2 && correctOptions.length === 1;
    answerNote = answerValid
      ? `Option ${LETTERS[options.findIndex((o) => o.is_correct)] ?? "?"} marked correct`
      : "Requires >= 2 options and exactly 1 correct answer";
  }

  const ready = hasStem && answerValid && hasTopics;
  return {
    hasStem,
    answerValid,
    answerNote,
    hasTopics,
    hasExplanation,
    ready,
  };
}

export default function QuestionBankPage() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [topicIndex, setTopicIndex] = useState<TopicIndexItem[]>([]);

  // Search & attribute filters
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [questionType, setQuestionType] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [sourceType, setSourceType] = useState("");
  const [ownership, setOwnership] = useState("");

  // Cascading syllabus filters
  const [examId, setExamId] = useState("");
  const [curriculumId, setCurriculumId] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [topicId, setTopicId] = useState("");

  // Selection & Review Inspector state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inspectorId, setInspectorId] = useState<string | null>(null);
  const [reviewComment, setReviewComment] = useState("");

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    void apiFetch<TopicIndexItem[]>("/cms/syllabus/topic-index")
      .then((res) => setTopicIndex(Array.isArray(res) ? res : []))
      .catch(() => null);
  }, []);

  const examOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const item of topicIndex) {
      map.set(item.exam_id, { id: item.exam_id, name: item.exam_name });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [topicIndex]);

  const curriculumOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const item of topicIndex) {
      if (!examId || item.exam_id === examId) {
        map.set(item.curriculum_id, {
          id: item.curriculum_id,
          name: item.curriculum_name,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [topicIndex, examId]);

  const gradeOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; seq: number }>();
    for (const item of topicIndex) {
      if (
        item.grade_id &&
        (!examId || item.exam_id === examId) &&
        (!curriculumId || item.curriculum_id === curriculumId)
      ) {
        map.set(item.grade_id, {
          id: item.grade_id,
          name: item.grade_name,
          seq: item.grade_sequence,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.seq - b.seq);
  }, [topicIndex, examId, curriculumId]);

  const subjectOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const item of topicIndex) {
      if (
        (!examId || item.exam_id === examId) &&
        (!curriculumId || item.curriculum_id === curriculumId) &&
        (!gradeId || !item.grade_id || item.grade_id === gradeId)
      ) {
        map.set(item.subject_id, { id: item.subject_id, name: item.subject_name });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [topicIndex, examId, curriculumId, gradeId]);

  const chapterOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const item of topicIndex) {
      if (
        (!examId || item.exam_id === examId) &&
        (!curriculumId || item.curriculum_id === curriculumId) &&
        (!gradeId || !item.grade_id || item.grade_id === gradeId) &&
        (!subjectId || item.subject_id === subjectId)
      ) {
        map.set(item.chapter_id, { id: item.chapter_id, name: item.chapter_name });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [topicIndex, examId, curriculumId, gradeId, subjectId]);

  const topicOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const item of topicIndex) {
      if (
        (!examId || item.exam_id === examId) &&
        (!curriculumId || item.curriculum_id === curriculumId) &&
        (!gradeId || !item.grade_id || item.grade_id === gradeId) &&
        (!subjectId || item.subject_id === subjectId) &&
        (!chapterId || item.chapter_id === chapterId)
      ) {
        map.set(item.topic_id, { id: item.topic_id, name: item.topic_name });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [topicIndex, examId, curriculumId, gradeId, subjectId, chapterId]);

  const topicLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of topicIndex) {
      map.set(
        item.topic_id,
        `${item.exam_code} · ${item.grade_name} · ${item.subject_name} → ${item.chapter_name} → ${item.topic_name}`
      );
    }
    return map;
  }, [topicIndex]);

  async function loadQuestions() {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      if (questionType) params.set("questionType", questionType);
      if (difficulty) params.set("difficulty", difficulty);
      if (sourceType) params.set("sourceType", sourceType);
      if (ownership) params.set("ownership", ownership);
      if (examId) params.set("examId", examId);
      if (curriculumId) params.set("curriculumId", curriculumId);
      if (gradeId) params.set("gradeId", gradeId);
      if (subjectId) params.set("subjectId", subjectId);
      if (chapterId) params.set("chapterId", chapterId);
      if (topicId) params.set("topicId", topicId);

      const result = await apiFetch<Question[]>(
        `/cms/questions?${params.toString()}`
      );

      const nextList = Array.isArray(result) ? result : [];
      setQuestions(nextList);
      setSelectedIds((prev) =>
        prev.filter((id) => nextList.some((q) => q.id === id))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadQuestions();
  }, [
    status,
    questionType,
    difficulty,
    sourceType,
    ownership,
    examId,
    curriculumId,
    gradeId,
    subjectId,
    chapterId,
    topicId,
  ]);

  function clearFilters() {
    setSearch("");
    setStatus("");
    setQuestionType("");
    setDifficulty("");
    setSourceType("");
    setOwnership("");
    setExamId("");
    setCurriculumId("");
    setGradeId("");
    setSubjectId("");
    setChapterId("");
    setTopicId("");
  }

  const activeFilterCount = [
    search.trim(),
    status,
    questionType,
    difficulty,
    sourceType,
    ownership,
    examId,
    curriculumId,
    gradeId,
    subjectId,
    chapterId,
    topicId,
  ].filter(Boolean).length;

  async function runAction(
    id: string,
    path: string,
    body?: Record<string, unknown>,
    successLabel?: string,
    advanceNext = false
  ) {
    const nextCandidate =
      advanceNext && inspectorId === id
        ? (() => {
            const idx = questions.findIndex((q) => q.id === id);
            return questions[idx + 1]?.id ?? questions[idx - 1]?.id ?? null;
          })()
        : undefined;

    setBusyId(id);
    setError("");
    setMessage("");
    try {
      await apiFetch(path, {
        method: "POST",
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (successLabel) setMessage(successLabel);
      setReviewComment("");
      await loadQuestions();
      if (advanceNext && nextCandidate !== undefined) {
        setInspectorId(nextCandidate);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function runBulkAction(
    action:
      | "SUBMIT_REVIEW"
      | "APPROVE"
      | "PUBLISH"
      | "RETURN_DRAFT"
      | "REJECT"
      | "ARCHIVE",
    idsToUpdate = selectedIds,
    label?: string
  ) {
    if (!idsToUpdate.length) return;
    setBulkBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await apiFetch<{
        requested: number;
        updated: number;
        skipped: number;
      }>("/cms/questions/bulk-action", {
        method: "POST",
        body: JSON.stringify({
          ids: idsToUpdate,
          action,
          comments: reviewComment.trim() || undefined,
        }),
      });
      setMessage(
        `${label || action}: ${res.updated} question(s) updated${
          res.skipped > 0 ? ` (${res.skipped} skipped due to current status)` : ""
        }.`
      );
      setSelectedIds([]);
      setReviewComment("");
      await loadQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk action failed.");
    } finally {
      setBulkBusy(false);
    }
  }

  const inspectorIndex = useMemo(
    () => questions.findIndex((q) => q.id === inspectorId),
    [questions, inspectorId]
  );
  const inspectedQuestion =
    inspectorIndex >= 0 ? questions[inspectorIndex] : null;

  useEffect(() => {
    if (!inspectorId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "TEXTAREA" ||
        document.activeElement?.tagName === "INPUT"
      ) {
        return;
      }
      if (e.key === "Escape") {
        setInspectorId(null);
      } else if (e.key === "ArrowRight" && inspectorIndex < questions.length - 1) {
        setInspectorId(questions[inspectorIndex + 1].id);
        setReviewComment("");
      } else if (e.key === "ArrowLeft" && inspectorIndex > 0) {
        setInspectorId(questions[inspectorIndex - 1].id);
        setReviewComment("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [inspectorId, inspectorIndex, questions]);

  const counts = {
    total: questions.length,
    drafts: questions.filter((q) => q.status === "DRAFT").length,
    pending: questions.filter((q) => q.status === "PENDING_REVIEW").length,
    approved: questions.filter((q) => q.status === "APPROVED").length,
    published: questions.filter((q) => q.status === "PUBLISHED").length,
  };

  const allVisibleSelected =
    questions.length > 0 && selectedIds.length === questions.length;

  const selectClass =
    "rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500";

  const statusTabs = [
    { label: "All Questions", value: "" },
    { label: "Pending Review", value: "PENDING_REVIEW" },
    { label: "Drafts", value: "DRAFT" },
    { label: "Approved", value: "APPROVED" },
    { label: "Published (Live)", value: "PUBLISHED" },
    { label: "Rejected", value: "REJECTED" },
    { label: "Archived", value: "ARCHIVED" },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-12">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-medium text-blue-700">
            SUPER ADMIN / LEARNING
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Master Question Bank &amp; Review Console
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Inspect answers, verify syllabus links, review drafts, and publish
            questions live across all school and student portals.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/admin/question-bank/bulk-upload"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-5 py-3 text-sm font-semibold text-blue-700 shadow-sm hover:bg-blue-50"
          >
            <FileQuestion size={18} />
            Bulk Upload
          </Link>

          <Link
            href="/admin/question-bank/new"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"
          >
            <Plus size={18} />
            Add New Question
          </Link>
        </div>
      </div>

      {/* Summary KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Matching Questions",
            value: counts.total,
            icon: FileQuestion,
            tone: "text-blue-600 bg-blue-50",
          },
          {
            label: "Drafts",
            value: counts.drafts,
            icon: Clock,
            tone: "text-slate-600 bg-slate-100",
          },
          {
            label: "Pending Review",
            value: counts.pending,
            icon: RefreshCw,
            tone: "text-amber-600 bg-amber-50",
          },
          {
            label: "Published (Live)",
            value: counts.published,
            icon: CheckCircle2,
            tone: "text-emerald-600 bg-emerald-50",
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">{item.label}</p>
                <span className={`rounded-xl p-2 ${item.tone}`}>
                  <Icon size={18} />
                </span>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {item.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Status Queue Tabs */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        {statusTabs.map((tab) => {
          const active = status === tab.value;
          return (
            <button
              key={tab.label}
              type="button"
              onClick={() => setStatus(tab.value)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-blue-700 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        {/* Search & reset bar */}
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search
              className="absolute left-3 top-3 text-slate-400"
              size={18}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void loadQuestions();
              }}
              placeholder="Search question text or tags..."
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-blue-500"
            />
          </div>

          <button
            type="button"
            onClick={() => void loadQuestions()}
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Search
          </button>

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw size={15} />
              Clear ({activeFilterCount})
            </button>
          )}
        </div>

        {/* Syllabus filters */}
        <div className="space-y-2 border-t border-slate-100 pt-4">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Filter size={13} /> Syllabus Filters
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <select
              value={examId}
              onChange={(e) => {
                setExamId(e.target.value);
                setCurriculumId("");
                setGradeId("");
                setSubjectId("");
                setChapterId("");
                setTopicId("");
              }}
              className={selectClass}
            >
              <option value="">All Exams</option>
              {examOptions.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>

            <select
              value={curriculumId}
              onChange={(e) => {
                setCurriculumId(e.target.value);
                setGradeId("");
                setSubjectId("");
                setChapterId("");
                setTopicId("");
              }}
              className={selectClass}
            >
              <option value="">All Curricula</option>
              {curriculumOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={gradeId}
              onChange={(e) => {
                setGradeId(e.target.value);
                setSubjectId("");
                setChapterId("");
                setTopicId("");
              }}
              className={selectClass}
            >
              <option value="">All Grades</option>
              {gradeOptions.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>

            <select
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setChapterId("");
                setTopicId("");
              }}
              className={selectClass}
            >
              <option value="">All Subjects</option>
              {subjectOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={chapterId}
              onChange={(e) => {
                setChapterId(e.target.value);
                setTopicId("");
              }}
              className={selectClass}
            >
              <option value="">All Chapters</option>
              {chapterOptions.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name}
                </option>
              ))}
            </select>

            <select
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
              className={selectClass}
            >
              <option value="">All Topics</option>
              {topicOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Question attribute filters */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={questionType}
            onChange={(e) => setQuestionType(e.target.value)}
            className={selectClass}
          >
            <option value="">All Question Types</option>
            <option value="SINGLE_CHOICE">Single Choice</option>
            <option value="MULTIPLE_CHOICE">Multiple Choice</option>
            <option value="NUMERICAL">Numerical</option>
            <option value="TRUE_FALSE">True / False</option>
          </select>

          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className={selectClass}
          >
            <option value="">All Difficulties</option>
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
          </select>

          <select
            value={sourceType}
            onChange={(e) => setSourceType(e.target.value)}
            className={selectClass}
          >
            <option value="">All Sources</option>
            <option value="VERIFIED">Verified</option>
            <option value="IMPORTED">Imported</option>
            <option value="PREVIOUS_YEAR">Previous Year</option>
            <option value="TEACHER_CREATED">Teacher Created</option>
          </select>

          <select
            value={ownership}
            onChange={(e) => setOwnership(e.target.value)}
            className={selectClass}
          >
            <option value="">All Ownership</option>
            <option value="MASTER">Master Bank Only</option>
            <option value="SCHOOL">School-Specific Only</option>
          </select>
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

        {/* Selection & Bulk Review Bar */}
        {!loading && questions.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={(e) =>
                  setSelectedIds(
                    e.target.checked ? questions.map((q) => q.id) : []
                  )
                }
                className="h-4 w-4 accent-blue-700"
              />
              {selectedIds.length > 0
                ? `${selectedIds.length} of ${questions.length} selected`
                : `Select all ${questions.length} visible questions`}
            </label>

            {selectedIds.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    void runBulkAction(
                      "SUBMIT_REVIEW",
                      selectedIds,
                      "Submitted for review"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                >
                  <Send size={13} /> Submit for Review
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    void runBulkAction("APPROVE", selectedIds, "Approved")
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
                >
                  <ShieldCheck size={13} /> Approve
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    void runBulkAction(
                      "PUBLISH",
                      selectedIds,
                      "Published live"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 size={13} /> Publish Live
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    void runBulkAction("ARCHIVE", selectedIds, "Archived")
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  <Archive size={13} /> Archive
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="px-2 text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  Clear
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Tip: Click <strong>Inspect &amp; Review</strong> on any card to verify options, answer key, and explanation step by step.
              </p>
            )}
          </div>
        )}

        {loading ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Loading questions...
          </p>
        ) : questions.length === 0 ? (
          <div className="py-14 text-center">
            <Archive className="mx-auto mb-3 text-slate-300" size={38} />
            <h3 className="font-semibold text-slate-800">No questions found</h3>
            <p className="mt-1 text-sm text-slate-500">
              Try adjusting your filters or create a new question.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {questions.map((question, idx) => {
              const busy = busyId === question.id;
              const checked = selectedIds.includes(question.id);
              const quality = getQualitySummary(question);
              const topicLabels = (question.question_topics ?? [])
                .map((t) => topicLabelMap.get(t.topic_id))
                .filter(Boolean) as string[];
              const opts = question.question_options ?? [];
              const numAnswer = question.question_answers?.[0]?.answer_text;

              return (
                <article
                  key={question.id}
                  className={`rounded-2xl border p-4 transition ${
                    checked
                      ? "border-blue-400 bg-blue-50/30"
                      : inspectorId === question.id
                        ? "border-blue-500 bg-blue-50/20 shadow-sm"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm"
                  }`}
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    {/* Left: Checkbox + Question + Inline Options/Answer */}
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked
                              ? [...prev, question.id]
                              : prev.filter((id) => id !== question.id)
                          )
                        }
                        className="mt-1 h-4 w-4 shrink-0 accent-blue-700"
                        aria-label={`Select question ${idx + 1}`}
                      />

                      <div className="min-w-0 flex-1 space-y-2.5">
                        {/* Metadata Badges Row */}
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">
                            #{idx + 1}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 ${
                              statusStyle[question.status] ||
                              "bg-slate-100 text-slate-700 border-slate-200"
                            }`}
                          >
                            {question.status.replaceAll("_", " ")}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 ${
                              difficultyStyle[question.difficulty] ||
                              "bg-slate-100 text-slate-700 border-slate-200"
                            }`}
                          >
                            {question.difficulty}
                          </span>
                          <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-700">
                            {question.question_type.replaceAll("_", " ")}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">
                            +{question.marks} / -{question.negative_marks ?? 0}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 ${
                              question.school_id
                                ? "bg-indigo-50 text-indigo-700"
                                : "bg-blue-50 text-blue-700"
                            }`}
                          >
                            {question.school_id ? "School" : "Master Bank"}
                          </span>
                          {question.source_type === "PREVIOUS_YEAR" &&
                            question.pyq_year && (
                              <span className="rounded-md bg-purple-50 px-2 py-0.5 text-purple-700">
                                PYQ · {question.pyq_exam || ""} {question.pyq_year}
                              </span>
                            )}
                          {!quality.hasExplanation && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-amber-700">
                              <AlertTriangle size={11} /> No Explanation
                            </span>
                          )}
                          {!quality.answerValid && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-rose-700">
                              <AlertTriangle size={11} /> Check Answer
                            </span>
                          )}
                        </div>

                        {/* Syllabus Path */}
                        {topicLabels.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                            <BookOpen size={13} className="shrink-0 text-blue-600" />
                            <span>{topicLabels[0]}</span>
                            {topicLabels.length > 1 && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                                +{topicLabels.length - 1} more
                              </span>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs font-medium text-rose-600">
                            Unmapped (no topic assigned)
                          </p>
                        )}

                        {/* Question Stem */}
                        <p className="text-sm font-semibold leading-relaxed text-slate-900">
                          {question.question_text}
                        </p>

                        {/* Compact Options & Correct Answer Preview */}
                        {question.question_type === "NUMERICAL" ? (
                          <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                            <Check size={13} /> Answer: {numAnswer || "(Missing)"}
                          </div>
                        ) : opts.length > 0 ? (
                          <div className="grid gap-1.5 sm:grid-cols-2">
                            {opts.map((opt, optIdx) => (
                              <div
                                key={opt.id || optIdx}
                                className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                                  opt.is_correct
                                    ? "border-emerald-300 bg-emerald-50 font-semibold text-emerald-900"
                                    : "border-slate-200 bg-slate-50/70 text-slate-600"
                                }`}
                              >
                                <span
                                  className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                                    opt.is_correct
                                      ? "bg-emerald-600 text-white"
                                      : "bg-slate-200 text-slate-700"
                                  }`}
                                >
                                  {LETTERS[optIdx] ?? optIdx + 1}
                                </span>
                                <span className="min-w-0 flex-1 break-words">
                                  {opt.option_text}
                                </span>
                                {opt.is_correct && (
                                  <CheckCircle2
                                    size={14}
                                    className="mt-0.5 shrink-0 text-emerald-600"
                                  />
                                )}
                              </div>
                            ))}
                          </div>
                        ) : null}

                        {/* Inline Explanation Preview */}
                        {question.explanation && (
                          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                            <span className="font-semibold text-slate-700">
                              Explanation:{" "}
                            </span>
                            <span className="line-clamp-2">
                              {question.explanation}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Right: Review & Quick Actions */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2 lg:flex-col lg:items-end">
                      <button
                        type="button"
                        onClick={() => {
                          setInspectorId(question.id);
                          setReviewComment("");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <Eye size={14} />
                        Inspect &amp; Review
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {question.status === "DRAFT" && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runAction(
                                  question.id,
                                  `/cms/questions/${question.id}/submit-review`,
                                  undefined,
                                  "Submitted for review."
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                            >
                              <Send size={12} /> Submit
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runAction(
                                  question.id,
                                  "/cms/questions/bulk-action",
                                  { ids: [question.id], action: "PUBLISH" },
                                  "Approved and published live."
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                            >
                              <CheckCircle2 size={12} /> Publish
                            </button>
                          </>
                        )}

                        {question.status === "PENDING_REVIEW" && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runAction(
                                  question.id,
                                  `/cms/questions/${question.id}/review`,
                                  { decision: "APPROVED" },
                                  "Question approved."
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                            >
                              <ShieldCheck size={12} /> Approve
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runAction(
                                  question.id,
                                  "/cms/questions/bulk-action",
                                  { ids: [question.id], action: "PUBLISH" },
                                  "Approved and published live."
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                            >
                              <CheckCircle2 size={12} /> Publish
                            </button>
                          </>
                        )}

                        {question.status === "APPROVED" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(
                                question.id,
                                `/cms/questions/${question.id}/publish`,
                                undefined,
                                "Question published."
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                          >
                            <CheckCircle2 size={12} /> Publish Live
                          </button>
                        )}

                        <Link
                          href={`/admin/question-bank/${question.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          Edit <ExternalLink size={11} />
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Slide-Over Question Review Inspector Drawer */}
      {inspectedQuestion && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
          onClick={() => setInspectorId(null)}
        >
          <aside
            className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-3">
                <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                  Question {inspectorIndex + 1} of {questions.length}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    statusStyle[inspectedQuestion.status] || "bg-slate-100"
                  }`}
                >
                  {inspectedQuestion.status.replaceAll("_", " ")}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={inspectorIndex <= 0}
                  onClick={() => {
                    setInspectorId(questions[inspectorIndex - 1].id);
                    setReviewComment("");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft size={14} /> Prev
                </button>
                <button
                  type="button"
                  disabled={inspectorIndex >= questions.length - 1}
                  onClick={() => {
                    setInspectorId(questions[inspectorIndex + 1].id);
                    setReviewComment("");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Next <ChevronRight size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorId(null)}
                  className="ml-2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Close inspector"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {(() => {
                const quality = getQualitySummary(inspectedQuestion);
                const opts = inspectedQuestion.question_options ?? [];
                const topicLabels = (inspectedQuestion.question_topics ?? [])
                  .map((t) => topicLabelMap.get(t.topic_id))
                  .filter(Boolean) as string[];

                return (
                  <>
                    {/* Quality Check Strip */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                        <Sparkles size={13} className="text-blue-600" />
                        Accuracy &amp; Readiness Checks
                      </p>
                      <div className="grid gap-2 text-xs sm:grid-cols-2">
                        <div className="flex items-center gap-2">
                          {quality.answerValid ? (
                            <CheckCircle2
                              size={15}
                              className="shrink-0 text-emerald-600"
                            />
                          ) : (
                            <AlertTriangle
                              size={15}
                              className="shrink-0 text-rose-600"
                            />
                          )}
                          <span
                            className={
                              quality.answerValid
                                ? "text-slate-700"
                                : "font-semibold text-rose-700"
                            }
                          >
                            {quality.answerNote}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {quality.hasTopics ? (
                            <CheckCircle2
                              size={15}
                              className="shrink-0 text-emerald-600"
                            />
                          ) : (
                            <AlertTriangle
                              size={15}
                              className="shrink-0 text-rose-600"
                            />
                          )}
                          <span className="text-slate-700">
                            {quality.hasTopics
                              ? `${topicLabels.length || inspectedQuestion.question_topics?.length} syllabus topic(s) linked`
                              : "No syllabus topic linked"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {quality.hasExplanation ? (
                            <CheckCircle2
                              size={15}
                              className="shrink-0 text-emerald-600"
                            />
                          ) : (
                            <AlertTriangle
                              size={15}
                              className="shrink-0 text-amber-600"
                            />
                          )}
                          <span className="text-slate-700">
                            {quality.hasExplanation
                              ? "Explanation provided"
                              : "No explanation written yet"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Layers
                            size={15}
                            className="shrink-0 text-blue-600"
                          />
                          <span className="text-slate-700">
                            Scoring: +{inspectedQuestion.marks} / -
                            {inspectedQuestion.negative_marks ?? 0} ·{" "}
                            {inspectedQuestion.difficulty}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Student-View Preview */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Student Preview
                        </span>
                        <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700">
                            {inspectedQuestion.question_type.replaceAll("_", " ")}
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 ${
                              difficultyStyle[inspectedQuestion.difficulty] || ""
                            }`}
                          >
                            {inspectedQuestion.difficulty}
                          </span>
                          {inspectedQuestion.pyq_year && (
                            <span className="rounded bg-purple-50 px-2 py-0.5 text-purple-700">
                              {inspectedQuestion.pyq_exam || "PYQ"}{" "}
                              {inspectedQuestion.pyq_year}
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="whitespace-pre-wrap text-base font-semibold leading-relaxed text-slate-900">
                        {inspectedQuestion.question_text}
                      </p>

                      {inspectedQuestion.question_type === "NUMERICAL" ? (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                          <p className="text-xs font-bold uppercase text-emerald-700">
                            Accepted Numerical Answer
                          </p>
                          <p className="mt-1 text-lg font-bold text-emerald-900">
                            {inspectedQuestion.question_answers?.[0]?.answer_text ||
                              "(Not set)"}
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {opts.map((opt, idx) => (
                            <div
                              key={opt.id || idx}
                              className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-sm ${
                                opt.is_correct
                                  ? "border-emerald-300 bg-emerald-50/90 font-semibold text-emerald-950"
                                  : "border-slate-200 bg-slate-50/60 text-slate-700"
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <span
                                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                                    opt.is_correct
                                      ? "bg-emerald-600 text-white"
                                      : "bg-slate-200 text-slate-700"
                                  }`}
                                >
                                  {LETTERS[idx] ?? idx + 1}
                                </span>
                                <span className="pt-0.5 leading-snug">
                                  {opt.option_text}
                                </span>
                              </div>
                              {opt.is_correct && (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                                  <CheckCircle2 size={12} /> Correct
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {inspectedQuestion.explanation && (
                        <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4">
                          <p className="text-xs font-bold uppercase text-blue-800">
                            Explanation
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                            {inspectedQuestion.explanation}
                          </p>
                        </div>
                      )}

                      {inspectedQuestion.hint && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
                          <p className="text-xs font-bold uppercase text-amber-800">
                            Hint
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                            {inspectedQuestion.hint}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Syllabus Links */}
                    <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Syllabus Associations ({topicLabels.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {topicLabels.length > 0 ? (
                          topicLabels.map((lbl, i) => (
                            <span
                              key={i}
                              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700"
                            >
                              {lbl}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-rose-600">
                            No syllabus topic mapped.
                          </span>
                        )}
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>

            {/* Drawer Footer: Decision & Actions */}
            <div className="border-t border-slate-200 bg-slate-50 px-6 py-4 space-y-3">
              {inspectedQuestion.status !== "PUBLISHED" &&
                inspectedQuestion.status !== "ARCHIVED" && (
                  <textarea
                    rows={2}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Optional review note (saved to audit history)..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
                  />
                )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {(inspectedQuestion.status === "DRAFT" ||
                    inspectedQuestion.status === "PENDING_REVIEW") && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === inspectedQuestion.id}
                        onClick={() =>
                          void runAction(
                            inspectedQuestion.id,
                            "/cms/questions/bulk-action",
                            {
                              ids: [inspectedQuestion.id],
                              action: "PUBLISH",
                              comments: reviewComment.trim() || undefined,
                            },
                            "Approved & published live.",
                            true
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 size={14} /> Approve &amp; Publish Next
                      </button>

                      <button
                        type="button"
                        disabled={busyId === inspectedQuestion.id}
                        onClick={() =>
                          void runAction(
                            inspectedQuestion.id,
                            "/cms/questions/bulk-action",
                            {
                              ids: [inspectedQuestion.id],
                              action: "APPROVE",
                              comments: reviewComment.trim() || undefined,
                            },
                            "Question approved.",
                            true
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        <ShieldCheck size={14} /> Approve
                      </button>
                    </>
                  )}

                  {inspectedQuestion.status === "APPROVED" && (
                    <button
                      type="button"
                      disabled={busyId === inspectedQuestion.id}
                      onClick={() =>
                        void runAction(
                          inspectedQuestion.id,
                          `/cms/questions/${inspectedQuestion.id}/publish`,
                          undefined,
                          "Question published live.",
                          true
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 size={14} /> Publish Live &amp; Next
                    </button>
                  )}

                  {inspectedQuestion.status === "PENDING_REVIEW" && (
                    <button
                      type="button"
                      disabled={busyId === inspectedQuestion.id}
                      onClick={() =>
                        void runAction(
                          inspectedQuestion.id,
                          `/cms/questions/${inspectedQuestion.id}/review`,
                          {
                            decision: "RETURNED",
                            comments: reviewComment.trim() || undefined,
                          },
                          "Returned to Draft.",
                          true
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                    >
                      <RotateCcw size={13} /> Return
                    </button>
                  )}

                  {(inspectedQuestion.status === "DRAFT" ||
                    inspectedQuestion.status === "PENDING_REVIEW" ||
                    inspectedQuestion.status === "APPROVED") && (
                    <button
                      type="button"
                      disabled={busyId === inspectedQuestion.id}
                      onClick={() =>
                        void runAction(
                          inspectedQuestion.id,
                          "/cms/questions/bulk-action",
                          {
                            ids: [inspectedQuestion.id],
                            action: "REJECT",
                            comments: reviewComment.trim() || undefined,
                          },
                          "Question rejected.",
                          true
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                    >
                      <XCircle size={13} /> Reject
                    </button>
                  )}

                  {inspectedQuestion.status === "PUBLISHED" && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 size={15} /> Live across School &amp; Student logins
                    </span>
                  )}
                </div>

                <Link
                  href={`/admin/question-bank/${inspectedQuestion.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Open Full Editor <ExternalLink size={13} />
                </Link>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
