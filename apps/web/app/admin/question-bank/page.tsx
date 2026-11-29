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
} from "lucide-react";
import { apiFetch } from "@/lib/api";

type Question = {
  id: string;
  school_id: string | null;
  question_text: string;
  question_type: string;
  difficulty: string;
  marks: number;
  status: string;
  source_type: string;
  tags?: string[];
  created_at: string;
  question_topics?: Array<{ topic_id: string }>;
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
  DRAFT: "bg-slate-100 text-slate-700",
  PENDING_REVIEW: "bg-amber-100 text-amber-700",
  APPROVED: "bg-blue-100 text-blue-700",
  PUBLISHED: "bg-green-100 text-green-700",
  REJECTED: "bg-red-100 text-red-700",
  ARCHIVED: "bg-gray-200 text-gray-600",
};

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

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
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
        `${item.exam_code} · ${item.grade_name} · ${item.subject_name} → ${item.topic_name}`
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

      setQuestions(Array.isArray(result) ? result : []);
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
    successLabel?: string
  ) {
    setBusyId(id);
    setError("");
    setMessage("");
    try {
      await apiFetch(path, {
        method: "POST",
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (successLabel) setMessage(successLabel);
      await loadQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  }

  const counts = {
    total: questions.length,
    drafts: questions.filter((q) => q.status === "DRAFT").length,
    pending: questions.filter((q) => q.status === "PENDING_REVIEW").length,
    published: questions.filter((q) => q.status === "PUBLISHED").length,
  };

  const selectClass =
    "rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500";

  return (
    <div className="mx-auto max-w-7xl space-y-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-medium text-blue-700">
            SUPER ADMIN / LEARNING
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Master Question Bank
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Manage, filter, review, and publish the central question collection
            shared across schools.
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Matching questions", value: counts.total, icon: FileQuestion },
          { label: "Drafts", value: counts.drafts, icon: Clock },
          { label: "Pending review", value: counts.pending, icon: RefreshCw },
          { label: "Published", value: counts.published, icon: CheckCircle2 },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="rounded-2xl border bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500">{item.label}</p>
                <Icon size={20} className="text-blue-600" />
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {item.value}
              </p>
            </div>
          );
        })}
      </div>

      <section className="rounded-2xl border bg-white p-5 shadow-sm space-y-4">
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
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className={selectClass}
          >
            <option value="">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="PENDING_REVIEW">Pending Review</option>
            <option value="APPROVED">Approved</option>
            <option value="PUBLISHED">Published</option>
            <option value="REJECTED">Rejected</option>
            <option value="ARCHIVED">Archived</option>
          </select>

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
          <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}
        {message && (
          <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700">
            {message}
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
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Question</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Difficulty</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {questions.map((question) => {
                  const busy = busyId === question.id;
                  const topicLabels = (question.question_topics ?? [])
                    .map((t) => topicLabelMap.get(t.topic_id))
                    .filter(Boolean);

                  return (
                    <tr key={question.id} className="hover:bg-slate-50">
                      <td className="max-w-md px-4 py-4">
                        <Link
                          href={`/admin/question-bank/${question.id}`}
                          className="line-clamp-2 font-medium text-slate-800 hover:text-blue-700 hover:underline"
                        >
                          {question.question_text}
                        </Link>
                        {topicLabels.length > 0 && (
                          <p className="mt-1 text-xs text-slate-500">
                            {topicLabels.slice(0, 2).join(" | ")}
                          </p>
                        )}
                        {question.tags && question.tags.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {question.tags.slice(0, 4).map((tag) => (
                              <span
                                key={tag}
                                className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-600">
                        {question.question_type.replaceAll("_", " ")}
                        <p className="text-slate-400">{question.marks} marks</p>
                      </td>
                      <td className="px-4 py-4">{question.difficulty}</td>
                      <td className="px-4 py-4 text-xs text-slate-600">
                        <span>{question.source_type?.replaceAll("_", " ")}</span>
                        <span
                          className={`mt-1 block w-fit rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            question.school_id
                              ? "bg-indigo-50 text-indigo-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {question.school_id ? "School" : "Master"}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            statusStyle[question.status] || "bg-slate-100"
                          }`}
                        >
                          {question.status.replaceAll("_", " ")}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            href={`/admin/question-bank/${question.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100"
                          >
                            <Eye size={13} />
                            Open
                          </Link>

                          {question.status === "DRAFT" && (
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
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-100 disabled:opacity-50"
                            >
                              <Send size={13} />
                              Submit
                            </button>
                          )}

                          {question.status === "PENDING_REVIEW" && (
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
                              <ShieldCheck size={13} />
                              Approve
                            </button>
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
                              <CheckCircle2 size={13} />
                              Publish
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
