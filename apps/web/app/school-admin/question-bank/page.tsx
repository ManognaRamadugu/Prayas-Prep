"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  Plus,
  BookOpen,
  Building2,
  X,
  Pencil,
  Power,
  Trash2,
  Filter,
  RotateCcw,
  Upload,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

type SyllabusData = {
  exams: Array<{ id: string; name: string; code: string }>;
  curricula: Array<{ id: string; exam_id: string; name: string }>;
  grades: Array<{ id: string; name: string; code: string; sequence: number }>;
  subjects: Array<{ id: string; name: string; code: string; exam_id: string }>;
  curriculumSubjects: Array<{
    id: string;
    curriculum_id: string;
    subject_id: string;
    grade_id: string | null;
  }>;
  chapters: Array<{ id: string; curriculum_subject_id: string; name: string }>;
  topics: Array<{ id: string; chapter_id: string; name: string }>;
};

type Question = {
  id: string;
  school_id: string | null;
  question_text: string;
  question_type: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "NUMERICAL" | "TRUE_FALSE";
  difficulty: "EASY" | "MEDIUM" | "HARD";
  marks: number;
  negative_marks: number;
  status: string;
  is_active: boolean;
  source_type?: string;
  tags?: string[];
  explanation: string | null;
  hint: string | null;
  question_topics: Array<{ topic_id: string }>;
  question_options: Array<{
    id: string;
    option_text: string;
    option_order: number;
    is_correct: boolean;
  }>;
  question_answers: Array<{ id: string; answer_text: string }>;
};

export default function SchoolQuestionBankPage() {
  const [scope, setScope] = useState<"master" | "school">("master");
  const [syllabus, setSyllabus] = useState<SyllabusData | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);

  // Cascading syllabus filters
  const [examId, setExamId] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [topicFilter, setTopicFilter] = useState("");

  // Search & attribute filters
  const [search, setSearch] = useState("");
  const [questionTypeFilter, setQuestionTypeFilter] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [sourceTypeFilter, setSourceTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Modal state for school-specific question authoring (supports cascading & multi-grade topics)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [mExamId, setMExamId] = useState("");
  const [mGradeId, setMGradeId] = useState("");
  const [mCheckedGradeIds, setMCheckedGradeIds] = useState<string[]>([]);
  const [mSubjectId, setMSubjectId] = useState("");
  const [mChapterId, setMChapterId] = useState("");
  const [mTopicPick, setMTopicPick] = useState("");
  const [topicIds, setTopicIds] = useState<string[]>([]);

  const [questionText, setQuestionText] = useState("");
  const [questionType, setQuestionType] =
    useState<Question["question_type"]>("SINGLE_CHOICE");
  const [qDifficulty, setQDifficulty] =
    useState<Question["difficulty"]>("MEDIUM");
  const [marks, setMarks] = useState("4");
  const [negativeMarks, setNegativeMarks] = useState("1");
  const [tagsInput, setTagsInput] = useState("");
  const [explanation, setExplanation] = useState("");
  const [hint, setHint] = useState("");
  const [answerText, setAnswerText] = useState("");
  const [publishNow, setPublishNow] = useState(true);
  const [options, setOptions] = useState([
    { option_text: "", is_correct: true },
    { option_text: "", is_correct: false },
    { option_text: "", is_correct: false },
    { option_text: "", is_correct: false },
  ]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void apiFetch<SyllabusData>("/school-admin/syllabus")
      .then(setSyllabus)
      .catch(() => null);
  }, []);

  const filteredSubjects = useMemo(() => {
    if (!syllabus) return [];
    const currIds = examId
      ? new Set(
          syllabus.curricula
            .filter((c) => c.exam_id === examId)
            .map((c) => c.id)
        )
      : null;
    const subIds = new Set(
      syllabus.curriculumSubjects
        .filter(
          (cs) =>
            (!currIds || currIds.has(cs.curriculum_id)) &&
            (!gradeId || !cs.grade_id || cs.grade_id === gradeId)
        )
        .map((cs) => cs.subject_id)
    );
    return syllabus.subjects.filter((s) => subIds.has(s.id));
  }, [syllabus, examId, gradeId]);

  const filteredChapters = useMemo(() => {
    if (!syllabus) return [];
    const currIds = examId
      ? new Set(
          syllabus.curricula
            .filter((c) => c.exam_id === examId)
            .map((c) => c.id)
        )
      : null;

    const validCsIds = new Set(
      syllabus.curriculumSubjects
        .filter(
          (cs) =>
            (!currIds || currIds.has(cs.curriculum_id)) &&
            (!gradeId || !cs.grade_id || cs.grade_id === gradeId) &&
            (!subjectId || cs.subject_id === subjectId)
        )
        .map((cs) => cs.id)
    );
    return syllabus.chapters.filter((ch) =>
      validCsIds.has(ch.curriculum_subject_id)
    );
  }, [syllabus, examId, gradeId, subjectId]);

  const filteredTopics = useMemo(() => {
    if (!syllabus) return [];
    if (chapterId) {
      return syllabus.topics.filter((t) => t.chapter_id === chapterId);
    }
    const chIds = new Set(filteredChapters.map((c) => c.id));
    return syllabus.topics.filter((t) => chIds.has(t.chapter_id));
  }, [syllabus, chapterId, filteredChapters]);

  // Modal cascading options
  const modalSubjects = useMemo(() => {
    if (!syllabus) return [];
    const currIds = mExamId
      ? new Set(
          syllabus.curricula
            .filter((c) => c.exam_id === mExamId)
            .map((c) => c.id)
        )
      : null;
    const subIds = new Set(
      syllabus.curriculumSubjects
        .filter(
          (cs) =>
            (!currIds || currIds.has(cs.curriculum_id)) &&
            (!mGradeId || !cs.grade_id || cs.grade_id === mGradeId)
        )
        .map((cs) => cs.subject_id)
    );
    return syllabus.subjects.filter((s) => subIds.has(s.id));
  }, [syllabus, mExamId, mGradeId]);

  const modalChapters = useMemo(() => {
    if (!syllabus) return [];
    const currIds = mExamId
      ? new Set(
          syllabus.curricula
            .filter((c) => c.exam_id === mExamId)
            .map((c) => c.id)
        )
      : null;
    const validCsIds = new Set(
      syllabus.curriculumSubjects
        .filter(
          (cs) =>
            (!currIds || currIds.has(cs.curriculum_id)) &&
            (!mGradeId || !cs.grade_id || cs.grade_id === mGradeId) &&
            (!mSubjectId || cs.subject_id === mSubjectId)
        )
        .map((cs) => cs.id)
    );
    return syllabus.chapters.filter((ch) =>
      validCsIds.has(ch.curriculum_subject_id)
    );
  }, [syllabus, mExamId, mGradeId, mSubjectId]);

  const modalTopics = useMemo(() => {
    if (!syllabus) return [];
    if (mChapterId) {
      return syllabus.topics.filter((t) => t.chapter_id === mChapterId);
    }
    const chIds = new Set(modalChapters.map((c) => c.id));
    return syllabus.topics.filter((t) => chIds.has(t.chapter_id));
  }, [syllabus, mChapterId, modalChapters]);

  const topicDetailsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        label: string;
        topicName: string;
        chapterName: string;
        subjectName: string;
        gradeId: string | null;
        examId: string | null;
      }
    >();
    if (!syllabus) return map;
    const chMap = new Map(syllabus.chapters.map((c) => [c.id, c]));
    const csMap = new Map(syllabus.curriculumSubjects.map((m) => [m.id, m]));
    const gradeMap = new Map((syllabus.grades ?? []).map((g) => [g.id, g]));
    const subMap = new Map(syllabus.subjects.map((s) => [s.id, s]));
    const curMap = new Map(syllabus.curricula.map((c) => [c.id, c]));
    const exMap = new Map(syllabus.exams.map((e) => [e.id, e]));

    for (const t of syllabus.topics) {
      const ch = chMap.get(t.chapter_id);
      const cs = ch ? csMap.get(ch.curriculum_subject_id) : null;
      const grade = cs?.grade_id ? gradeMap.get(cs.grade_id) : null;
      const sub = cs ? subMap.get(cs.subject_id) : null;
      const cur = cs ? curMap.get(cs.curriculum_id) : null;
      const ex = cur ? exMap.get(cur.exam_id) : null;
      map.set(t.id, {
        label: [
          ex?.code,
          grade?.name ?? "All Grades",
          sub?.name,
          ch?.name,
          t.name,
        ]
          .filter(Boolean)
          .join(" → "),
        topicName: t.name,
        chapterName: ch?.name ?? "",
        subjectName: sub?.name ?? "",
        gradeId: cs?.grade_id ?? null,
        examId: ex?.id ?? null,
      });
    }
    return map;
  }, [syllabus]);

  async function loadQuestions(targetScope = scope) {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ scope: targetScope });
      if (search.trim()) params.set("search", search.trim());
      if (examId) params.set("examId", examId);
      if (gradeId) params.set("gradeId", gradeId);
      if (subjectId) params.set("subjectId", subjectId);
      if (chapterId) params.set("chapterId", chapterId);
      if (topicFilter) params.set("topicId", topicFilter);
      if (questionTypeFilter) params.set("questionType", questionTypeFilter);
      if (difficulty) params.set("difficulty", difficulty);
      if (sourceTypeFilter) params.set("sourceType", sourceTypeFilter);
      if (targetScope === "school" && statusFilter) {
        params.set("status", statusFilter);
      }

      const data = await apiFetch<Question[]>(
        `/school-admin/questions?${params.toString()}`
      );
      setQuestions(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load questions.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadQuestions(scope);
  }, [
    scope,
    examId,
    gradeId,
    subjectId,
    chapterId,
    topicFilter,
    questionTypeFilter,
    difficulty,
    sourceTypeFilter,
    statusFilter,
  ]);

  function clearFilters() {
    setSearch("");
    setExamId("");
    setGradeId("");
    setSubjectId("");
    setChapterId("");
    setTopicFilter("");
    setQuestionTypeFilter("");
    setDifficulty("");
    setSourceTypeFilter("");
    setStatusFilter("");
  }

  const activeFilterCount = [
    search.trim(),
    examId,
    gradeId,
    subjectId,
    chapterId,
    topicFilter,
    questionTypeFilter,
    difficulty,
    sourceTypeFilter,
    scope === "school" ? statusFilter : "",
  ].filter(Boolean).length;

  function openCreateModal() {
    setEditingId(null);
    setMExamId(examId || syllabus?.exams[0]?.id || "");
    setMGradeId(gradeId);
    setMCheckedGradeIds(gradeId ? [gradeId] : []);
    setMSubjectId(subjectId);
    setMChapterId(chapterId);
    setMTopicPick(topicFilter || "");
    setTopicIds(topicFilter ? [topicFilter] : []);
    setQuestionText("");
    setQuestionType("SINGLE_CHOICE");
    setQDifficulty("MEDIUM");
    setMarks("4");
    setNegativeMarks("1");
    setTagsInput("");
    setExplanation("");
    setHint("");
    setAnswerText("");
    setPublishNow(true);
    setOptions([
      { option_text: "", is_correct: true },
      { option_text: "", is_correct: false },
      { option_text: "", is_correct: false },
      { option_text: "", is_correct: false },
    ]);
    setModalOpen(true);
  }

  function openEditModal(q: Question) {
    setEditingId(q.id);
    setMExamId(examId || syllabus?.exams[0]?.id || "");
    setMGradeId("");
    setMCheckedGradeIds([]);
    setMSubjectId("");
    setMChapterId("");
    setMTopicPick("");
    setTopicIds((q.question_topics ?? []).map((t) => t.topic_id));
    setQuestionText(q.question_text ?? "");
    setQuestionType(q.question_type ?? "SINGLE_CHOICE");
    setQDifficulty(q.difficulty ?? "MEDIUM");
    setMarks(String(q.marks ?? 4));
    setNegativeMarks(String(q.negative_marks ?? 1));
    setTagsInput((q.tags ?? []).join(", "));
    setExplanation(q.explanation ?? "");
    setHint(q.hint ?? "");
    setPublishNow(q.is_active !== false);
    setAnswerText(q.question_answers?.[0]?.answer_text ?? "");
    setOptions(
      q.question_options?.length
        ? [...q.question_options]
            .sort((a, b) => a.option_order - b.option_order)
            .map((o) => ({
              option_text: o.option_text ?? "",
              is_correct: Boolean(o.is_correct),
            }))
        : [
            { option_text: "", is_correct: true },
            { option_text: "", is_correct: false },
          ]
    );
    setModalOpen(true);
  }

  function addModalTopicAcrossGrades() {
    if (!mTopicPick) return;
    const base = topicDetailsMap.get(mTopicPick);
    if (!base) {
      setTopicIds((prev) => [...new Set([...prev, mTopicPick])]);
      return;
    }

    const targetGrades = new Set(
      mCheckedGradeIds.length > 0
        ? mCheckedGradeIds
        : mGradeId
          ? [mGradeId]
          : []
    );

    const matched: string[] = [];
    for (const [id, info] of topicDetailsMap.entries()) {
      if (
        info.topicName.toLowerCase() === base.topicName.toLowerCase() &&
        info.chapterName.toLowerCase() === base.chapterName.toLowerCase() &&
        info.subjectName.toLowerCase() === base.subjectName.toLowerCase() &&
        info.examId === base.examId &&
        (!targetGrades.size || !info.gradeId || targetGrades.has(info.gradeId))
      ) {
        matched.push(id);
      }
    }

    const toAdd = matched.length > 0 ? matched : [mTopicPick];
    setTopicIds((prev) => [...new Set([...prev, ...toAdd])]);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!topicIds.length) {
      setError("Add at least one syllabus topic before saving.");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const payload = {
        question_text: questionText.trim(),
        question_type: questionType,
        difficulty: qDifficulty,
        marks: Number(marks),
        negative_marks: Number(negativeMarks),
        tags: tagsInput
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        explanation,
        hint,
        publish: publishNow,
        topic_ids: topicIds,
        options:
          questionType === "NUMERICAL"
            ? []
            : options.filter((o) => o.option_text.trim()),
        answer_text:
          questionType === "NUMERICAL" ? answerText.trim() : undefined,
      };

      if (editingId) {
        await apiFetch(`/school-admin/questions/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setMessage("School question updated.");
      } else {
        await apiFetch("/school-admin/questions", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setMessage("School question created.");
      }
      setModalOpen(false);
      setScope("school");
      await loadQuestions("school");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save question.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(q: Question) {
    setError("");
    setMessage("");
    try {
      await apiFetch(`/school-admin/questions/${q.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !q.is_active }),
      });
      setMessage(`Question ${q.is_active ? "archived" : "activated"}.`);
      await loadQuestions("school");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update status.");
    }
  }

  const inputClass =
    "mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500";
  const selectClass =
    "rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500";

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-blue-700">
            SCHOOL WORKSPACE / QUESTION BANK
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Question Bank
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Browse the shared Master Question Bank (read-only) or author and
            bulk upload school-specific questions across grades.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/school-admin/question-bank/bulk-upload"
            className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-semibold text-blue-800 hover:bg-blue-50"
          >
            <Upload size={16} />
            Bulk Upload
          </Link>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-[#073568] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-900"
          >
            <Plus size={17} />
            Add School Question
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setScope("master")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              scope === "master"
                ? "bg-[#073568] text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <BookOpen size={16} />
            Shared Master Bank (Read-Only)
          </button>
          <button
            type="button"
            onClick={() => setScope("school")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              scope === "school"
                ? "bg-[#073568] text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Building2 size={16} />
            School-Specific Questions
          </button>
        </div>

        <span className="text-xs font-semibold text-slate-500">
          {questions.length}{" "}
          {questions.length === 1 ? "question" : "questions"} found
        </span>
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

      {/* Filters */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void loadQuestions();
              }}
              placeholder="Search question text or tags..."
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
            />
          </div>

          <button
            type="button"
            onClick={() => void loadQuestions()}
            className="rounded-xl bg-[#073568] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-900"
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

        {/* Cascading Syllabus Filters */}
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Filter size={13} /> Syllabus Filters
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <select
              value={examId}
              onChange={(e) => {
                setExamId(e.target.value);
                setGradeId("");
                setSubjectId("");
                setChapterId("");
                setTopicFilter("");
              }}
              className={selectClass}
            >
              <option value="">All Exams</option>
              {(syllabus?.exams ?? []).map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>

            <select
              value={gradeId}
              onChange={(e) => {
                setGradeId(e.target.value);
                setSubjectId("");
                setChapterId("");
                setTopicFilter("");
              }}
              className={selectClass}
            >
              <option value="">All Grades</option>
              {(syllabus?.grades ?? []).map((g) => (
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
                setTopicFilter("");
              }}
              className={selectClass}
            >
              <option value="">All Subjects</option>
              {filteredSubjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>

            <select
              value={chapterId}
              onChange={(e) => {
                setChapterId(e.target.value);
                setTopicFilter("");
              }}
              className={selectClass}
            >
              <option value="">All Chapters</option>
              {filteredChapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name}
                </option>
              ))}
            </select>

            <select
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              className={selectClass}
            >
              <option value="">All Topics</option>
              {filteredTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Attribute Filters */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={questionTypeFilter}
            onChange={(e) => setQuestionTypeFilter(e.target.value)}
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
            value={sourceTypeFilter}
            onChange={(e) => setSourceTypeFilter(e.target.value)}
            className={selectClass}
          >
            <option value="">All Sources</option>
            <option value="VERIFIED">Verified</option>
            <option value="IMPORTED">Imported</option>
            <option value="PREVIOUS_YEAR">Previous Year</option>
            <option value="TEACHER_CREATED">Teacher Created</option>
          </select>

          {scope === "school" && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={selectClass}
            >
              <option value="">All Statuses</option>
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Draft</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          )}
        </div>

        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">
            Loading questions...
          </p>
        ) : questions.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">
            No questions match your current filters.
          </p>
        ) : (
          <div className="space-y-3">
            {questions.map((q) => (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200 p-4 space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 flex-1">
                    <p className="font-semibold text-slate-900">
                      {q.question_text}
                    </p>
                    <p className="text-xs text-slate-500">
                      {q.question_type.replaceAll("_", " ")} · {q.difficulty} ·{" "}
                      {q.marks} marks (-{q.negative_marks}) ·{" "}
                      {(q.question_topics ?? [])
                        .map((t) => topicDetailsMap.get(t.topic_id)?.label)
                        .filter(Boolean)
                        .join(" | ")}
                    </p>
                    {q.tags && q.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {q.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        q.school_id
                          ? "bg-indigo-50 text-indigo-700"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {q.school_id ? `School · ${q.status}` : "Master Bank"}
                    </span>

                    {q.school_id && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(q)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Edit"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleStatus(q)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title={q.is_active ? "Archive" : "Activate"}
                        >
                          <Power size={14} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {q.question_options?.length > 0 && (
                  <div className="grid gap-1.5 pt-1 sm:grid-cols-2">
                    {[...q.question_options]
                      .sort((a, b) => a.option_order - b.option_order)
                      .map((opt, idx) => (
                        <div
                          key={opt.id}
                          className={`rounded-lg border px-3 py-1.5 text-xs ${
                            opt.is_correct
                              ? "border-emerald-200 bg-emerald-50 font-semibold text-emerald-800"
                              : "border-slate-100 bg-slate-50 text-slate-700"
                          }`}
                        >
                          {String.fromCharCode(65 + idx)}. {opt.option_text}
                        </div>
                      ))}
                  </div>
                )}

                {q.question_answers?.length > 0 && (
                  <p className="text-xs font-semibold text-emerald-700">
                    Answer: {q.question_answers[0].answer_text}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Upgraded Add / Edit School Question Modal (Cascading + Multi-Grade Topic Mapping) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4">
          <div className="my-auto w-full max-w-3xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {editingId
                    ? "Edit School Question"
                    : "Create School-Specific Question"}
                </h2>
                <p className="text-xs text-slate-500">
                  Map this question to one or multiple grades, configure options
                  &amp; marking, and publish to your school bank.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              {/* Cascading Syllabus & Multi-Grade Target Picker */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Syllabus &amp; Multi-Grade Mapping *
                </p>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <select
                    className={selectClass}
                    value={mExamId}
                    onChange={(e) => {
                      setMExamId(e.target.value);
                      setMSubjectId("");
                      setMChapterId("");
                      setMTopicPick("");
                    }}
                  >
                    <option value="">All Exams</option>
                    {(syllabus?.exams ?? []).map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name}
                      </option>
                    ))}
                  </select>

                  <select
                    className={selectClass}
                    value={mGradeId}
                    onChange={(e) => {
                      const next = e.target.value;
                      setMGradeId(next);
                      if (next && !mCheckedGradeIds.includes(next)) {
                        setMCheckedGradeIds((prev) => [...prev, next]);
                      }
                      setMSubjectId("");
                      setMChapterId("");
                      setMTopicPick("");
                    }}
                  >
                    <option value="">All Grades</option>
                    {(syllabus?.grades ?? []).map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>

                  <select
                    className={selectClass}
                    value={mSubjectId}
                    onChange={(e) => {
                      setMSubjectId(e.target.value);
                      setMChapterId("");
                      setMTopicPick("");
                    }}
                  >
                    <option value="">All Subjects</option>
                    {modalSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  <select
                    className={selectClass}
                    value={mChapterId}
                    onChange={(e) => {
                      setMChapterId(e.target.value);
                      setMTopicPick("");
                    }}
                  >
                    <option value="">All Chapters</option>
                    {modalChapters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>

                  <select
                    className={`${selectClass} sm:col-span-1`}
                    value={mTopicPick}
                    onChange={(e) => setMTopicPick(e.target.value)}
                  >
                    <option value="">Select topic...</option>
                    {modalTopics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={!mTopicPick}
                    onClick={addModalTopicAcrossGrades}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-400"
                  >
                    <Plus size={14} /> Add Topic Target
                  </button>
                </div>

                {(syllabus?.grades ?? []).length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] font-semibold text-slate-500 mr-1">
                      Also map to grades:
                    </span>
                    {(syllabus?.grades ?? []).map((g) => {
                      const active = mCheckedGradeIds.includes(g.id);
                      return (
                        <label
                          key={g.id}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                            active
                              ? "border-blue-400 bg-blue-50 text-blue-800"
                              : "border-slate-200 bg-white text-slate-600"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() =>
                              setMCheckedGradeIds((prev) =>
                                prev.includes(g.id)
                                  ? prev.filter((id) => id !== g.id)
                                  : [...prev, g.id]
                              )
                            }
                            className="accent-blue-700"
                          />
                          {g.name}
                        </label>
                      );
                    })}
                  </div>
                )}

                {topicIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {topicIds.map((id) => (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-900"
                      >
                        {topicDetailsMap.get(id)?.label ?? id}
                        <button
                          type="button"
                          onClick={() =>
                            setTopicIds((prev) => prev.filter((t) => t !== id))
                          }
                          className="text-blue-600 hover:text-red-600"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Type
                  <select
                    className={inputClass}
                    value={questionType}
                    onChange={(e) => {
                      const next = e.target.value as Question["question_type"];
                      setQuestionType(next);
                      if (next === "TRUE_FALSE") {
                        setOptions([
                          { option_text: "True", is_correct: true },
                          { option_text: "False", is_correct: false },
                        ]);
                      } else if (next === "NUMERICAL") {
                        setOptions([]);
                      } else if (options.length < 2) {
                        setOptions([
                          { option_text: "", is_correct: true },
                          { option_text: "", is_correct: false },
                          { option_text: "", is_correct: false },
                          { option_text: "", is_correct: false },
                        ]);
                      }
                    }}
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
                    className={inputClass}
                    value={qDifficulty}
                    onChange={(e) =>
                      setQDifficulty(e.target.value as Question["difficulty"])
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
                    className={inputClass}
                    value={marks}
                    onChange={(e) => setMarks(e.target.value)}
                  />
                </label>

                <label className="text-xs font-semibold uppercase text-slate-600">
                  Neg. Marks
                  <input
                    type="number"
                    step="0.25"
                    className={inputClass}
                    value={negativeMarks}
                    onChange={(e) => setNegativeMarks(e.target.value)}
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold uppercase text-slate-600">
                Question Text *
                <textarea
                  required
                  rows={3}
                  className={inputClass}
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  placeholder="Enter the complete question statement..."
                />
              </label>

              {questionType === "NUMERICAL" ? (
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Numerical Answer *
                  <input
                    required
                    className={inputClass}
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                    placeholder="e.g. 9.8 or 42"
                  />
                </label>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase text-slate-600">
                      Options (check the correct answer
                      {questionType === "MULTIPLE_CHOICE" ? "s" : ""})
                    </span>
                    {questionType !== "TRUE_FALSE" && (
                      <button
                        type="button"
                        onClick={() =>
                          setOptions((prev) => [
                            ...prev,
                            { option_text: "", is_correct: false },
                          ])
                        }
                        className="text-xs font-semibold text-blue-700 hover:underline"
                      >
                        + Add Option
                      </button>
                    )}
                  </div>
                  {options.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="checkbox"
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
                        className="h-4 w-4 accent-emerald-600"
                      />
                      <input
                        required
                        disabled={questionType === "TRUE_FALSE"}
                        className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"
                        placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                        value={opt.option_text}
                        onChange={(e) =>
                          setOptions((prev) =>
                            prev.map((o, i) =>
                              i === idx
                                ? { ...o, option_text: e.target.value }
                                : o
                            )
                          )
                        }
                      />
                      {questionType !== "TRUE_FALSE" && options.length > 2 && (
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

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Explanation
                  <textarea
                    rows={2}
                    className={inputClass}
                    value={explanation}
                    onChange={(e) => setExplanation(e.target.value)}
                    placeholder="Step-by-step solution..."
                  />
                </label>
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Hint
                  <textarea
                    rows={2}
                    className={inputClass}
                    value={hint}
                    onChange={(e) => setHint(e.target.value)}
                    placeholder="Optional hint for practice..."
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 items-center">
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Tags (comma-separated)
                  <input
                    className={inputClass}
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="e.g. Kinematics, Important, Weekly Test"
                  />
                </label>

                {!editingId && (
                  <label className="mt-4 flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={publishNow}
                      onChange={(e) => setPublishNow(e.target.checked)}
                      className="h-4 w-4 accent-blue-700"
                    />
                    Publish immediately (available for tests &amp; practice)
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border px-4 py-2 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#073568] px-5 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Question"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
