"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Search, Trash2, CheckCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/api";

type Syllabus = {
  exams: Array<{ id: string; name: string; code: string }>;
  curricula: Array<{ id: string; exam_id: string; name: string }>;
  grades: Array<{ id: string; name: string; code: string; sequence: number }>;
  subjects: Array<{ id: string; name: string; code: string }>;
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
  question_type: string;
  difficulty: string;
  marks: number;
  question_topics?: Array<{ topic_id: string }>;
};

export default function NewSchoolTestPage() {
  const router = useRouter();

  const [syllabus, setSyllabus] = useState<Syllabus | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [curriculumId, setCurriculumId] = useState("");
  const [testType, setTestType] = useState<"MOCK" | "WEEKLY" | "CHAPTER_TEST">(
    "MOCK"
  );
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [publishNow, setPublishNow] = useState(true);

  const [assignments, setAssignments] = useState<
    Array<{ class_name: string; section: string }>
  >([{ class_name: "Class 11", section: "ALL" }]);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [chapterFilter, setChapterFilter] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void Promise.all([
      apiFetch<Syllabus>("/school-admin/syllabus"),
      apiFetch<Question[]>("/school-admin/questions?scope=all"),
    ])
      .then(([syl, qs]) => {
        setSyllabus(syl);
        if (syl.curricula.length > 0) setCurriculumId(syl.curricula[0].id);
        setQuestions(Array.isArray(qs) ? qs : []);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Unable to load data.")
      )
      .finally(() => setLoading(false));
  }, []);

  const filteredChapters = useMemo(() => {
    if (!syllabus) return [];
    const validCsIds = new Set(
      syllabus.curriculumSubjects
        .filter(
          (cs) =>
            (!curriculumId || cs.curriculum_id === curriculumId) &&
            (!gradeFilter || !cs.grade_id || cs.grade_id === gradeFilter) &&
            (!subjectFilter || cs.subject_id === subjectFilter)
        )
        .map((cs) => cs.id)
    );
    return syllabus.chapters.filter((ch) =>
      validCsIds.has(ch.curriculum_subject_id)
    );
  }, [syllabus, curriculumId, gradeFilter, subjectFilter]);

  const allowedTopicIds = useMemo(() => {
    if (!syllabus || (!gradeFilter && !subjectFilter && !chapterFilter)) {
      return null;
    }
    if (chapterFilter) {
      return new Set(
        syllabus.topics
          .filter((t) => t.chapter_id === chapterFilter)
          .map((t) => t.id)
      );
    }
    const chIds = new Set(filteredChapters.map((c) => c.id));
    return new Set(
      syllabus.topics.filter((t) => chIds.has(t.chapter_id)).map((t) => t.id)
    );
  }, [syllabus, gradeFilter, subjectFilter, chapterFilter, filteredChapters]);

  const filteredQuestions = useMemo(() => {
    const term = search.trim().toLowerCase();
    return questions.filter((q) => {
      const matchesText = !term || q.question_text.toLowerCase().includes(term);
      const matchesDiff =
        !difficultyFilter || q.difficulty === difficultyFilter;
      const matchesSyllabus =
        !allowedTopicIds ||
        q.question_topics?.some((t) => allowedTopicIds.has(t.topic_id));
      return matchesText && matchesDiff && matchesSyllabus;
    });
  }, [questions, search, difficultyFilter, allowedTopicIds]);

  const totalMarks = useMemo(
    () =>
      selectedIds.reduce((sum, id) => {
        const q = questions.find((item) => item.id === id);
        return sum + Number(q?.marks ?? 0);
      }, 0),
    [selectedIds, questions]
  );

  function toggleQuestion(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (selectedIds.length === 0) {
      setError("Select at least one question.");
      return;
    }

    setSaving(true);
    try {
      const created = await apiFetch<{ id: string }>("/school-admin/tests", {
        method: "POST",
        body: JSON.stringify({
          curriculum_id: curriculumId,
          name: name.trim(),
          description: description.trim() || undefined,
          test_type: testType,
          duration_minutes: Number(durationMinutes),
          is_active: publishNow,
          question_ids: selectedIds,
          assignments,
        }),
      });
      router.push(`/school-admin/tests/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create test.");
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500";

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <Link
        href="/school-admin/tests"
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-700"
      >
        <ArrowLeft size={16} /> Back to Tests
      </Link>

      <div>
        <h1 className="text-3xl font-bold text-slate-900">
          Create Mock / Scheduled Test
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Build mock, weekly, or chapter tests for your school from the Master
          Bank and school questions. (Student practice tests are generated
          automatically.)
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="font-bold text-slate-900">1. Test Settings</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-xs font-semibold uppercase text-slate-600">
              Test Name *
              <input
                required
                className={inputClass}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Class 11 JEE Full Mock Test 1"
              />
            </label>

            <label className="text-xs font-semibold uppercase text-slate-600">
              Curriculum *
              <select
                required
                className={inputClass}
                value={curriculumId}
                onChange={(e) => setCurriculumId(e.target.value)}
              >
                <option value="">Select curriculum</option>
                {(syllabus?.curricula ?? []).map((c) => {
                  const exam = syllabus?.exams.find((e) => e.id === c.exam_id);
                  return (
                    <option key={c.id} value={c.id}>
                      {exam ? `${exam.name} — ` : ""}
                      {c.name}
                    </option>
                  );
                })}
              </select>
            </label>

            <label className="text-xs font-semibold uppercase text-slate-600">
              Test Type
              <select
                className={inputClass}
                value={testType}
                onChange={(e) =>
                  setTestType(e.target.value as typeof testType)
                }
              >
                <option value="MOCK">Mock Test</option>
                <option value="WEEKLY">Weekly Test</option>
                <option value="CHAPTER_TEST">Chapter Test</option>
              </select>
            </label>

            <label className="text-xs font-semibold uppercase text-slate-600">
              Duration (Minutes) *
              <input
                required
                type="number"
                min="1"
                max="600"
                className={inputClass}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
              />
            </label>
          </div>

          <label className="block text-xs font-semibold uppercase text-slate-600">
            Description / Instructions
            <textarea
              rows={2}
              className={inputClass}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>

          <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={publishNow}
              onChange={(e) => setPublishNow(e.target.checked)}
            />
            Publish immediately for assigned students
          </label>
        </section>

        {/* Class Assignments */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-900">
                2. Class &amp; Section Assignment
              </h2>
              <p className="text-xs text-slate-500">
                Assign this test to specific classes and sections. Students only
                see tests matching both their class/section and selected exam.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setAssignments((prev) => [
                  ...prev,
                  { class_name: "Class 11", section: "ALL" },
                ])
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50"
            >
              <Plus size={14} /> Add Class
            </button>
          </div>

          <div className="space-y-2">
            {assignments.map((row, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-3">
                <select
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  value={row.class_name}
                  onChange={(e) =>
                    setAssignments((prev) =>
                      prev.map((a, i) =>
                        i === idx ? { ...a, class_name: e.target.value } : a
                      )
                    )
                  }
                >
                  {Array.from({ length: 12 }, (_, i) => `Class ${i + 1}`).map(
                    (c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    )
                  )}
                </select>

                <select
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  value={row.section}
                  onChange={(e) =>
                    setAssignments((prev) =>
                      prev.map((a, i) =>
                        i === idx ? { ...a, section: e.target.value } : a
                      )
                    )
                  }
                >
                  <option value="ALL">All Sections</option>
                  {["A", "B", "C", "D", "E"].map((s) => (
                    <option key={s} value={s}>
                      Section {s}
                    </option>
                  ))}
                </select>

                {assignments.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setAssignments((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="rounded-lg p-2 text-red-500 hover:bg-red-50"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Question Picker */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-900">
                3. Select Questions ({selectedIds.length} selected · {totalMarks}{" "}
                marks)
              </h2>
              <p className="text-xs text-slate-500">
                Filter by Grade, Subject, Chapter, or Difficulty to pick
                grade-appropriate questions.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter questions..."
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm"
              />
            </div>

            <select
              value={gradeFilter}
              onChange={(e) => {
                setGradeFilter(e.target.value);
                setChapterFilter("");
              }}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">All Grades</option>
              {(syllabus?.grades ?? []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>

            <select
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value);
                setChapterFilter("");
              }}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">All Subjects</option>
              {(syllabus?.subjects ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={chapterFilter}
              onChange={(e) => setChapterFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">All Chapters</option>
              {filteredChapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3">
            <select
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">All Difficulties</option>
              <option value="EASY">Easy</option>
              <option value="MEDIUM">Medium</option>
              <option value="HARD">Hard</option>
            </select>
            <span className="text-xs text-slate-500">
              Showing {filteredQuestions.length} matching questions
            </span>
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Loading question pool...
            </p>
          ) : (
            <div className="max-h-96 space-y-2 overflow-y-auto rounded-xl border border-slate-100 p-2">
              {filteredQuestions.map((q) => {
                const picked = selectedIds.includes(q.id);
                return (
                  <label
                    key={q.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                      picked
                        ? "border-blue-400 bg-blue-50/50"
                        : "border-slate-100 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={picked}
                      onChange={() => toggleQuestion(q.id)}
                      className="mt-1"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-800">
                        {q.question_text}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {q.school_id ? "School" : "Master"} ·{" "}
                        {q.question_type.replaceAll("_", " ")} · {q.difficulty}{" "}
                        · {q.marks} marks
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </section>

        <div className="flex justify-end gap-3">
          <Link
            href="/school-admin/tests"
            className="rounded-xl border px-5 py-3 text-sm font-semibold"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#073568] px-6 py-3 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
          >
            <CheckCircle2 size={17} />
            {saving ? "Creating..." : "Create Test"}
          </button>
        </div>
      </form>
    </div>
  );
}
