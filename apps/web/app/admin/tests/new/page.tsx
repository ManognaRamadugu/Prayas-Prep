"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Search } from "lucide-react";
import { apiFetch } from "@/lib/api";

type Curriculum = {
  id: string;
  exam_id: string;
  name: string;
  is_active: boolean;
  exam?: { id: string; name: string; code: string } | null;
};

type Exam = { id: string; name: string; code: string; is_active: boolean };
type Grade = { id: string; name: string; code: string; sequence: number };

type TopicIndexItem = {
  topic_id: string;
  topic_name: string;
  chapter_id: string;
  chapter_name: string;
  subject_id: string;
  subject_name: string;
  grade_id: string | null;
  grade_name: string;
  curriculum_id: string;
  exam_id: string;
};

type MasterQuestion = {
  id: string;
  question_text: string;
  question_type: string;
  difficulty: string;
  marks: number;
  question_topics?: Array<{ topic_id: string }>;
};

export default function NewPlatformTestPage() {
  const router = useRouter();

  const [exams, setExams] = useState<Exam[]>([]);
  const [curricula, setCurricula] = useState<Curriculum[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [topicIndex, setTopicIndex] = useState<TopicIndexItem[]>([]);
  const [questions, setQuestions] = useState<MasterQuestion[]>([]);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [curriculumId, setCurriculumId] = useState("");
  const [testType, setTestType] = useState<"MOCK" | "WEEKLY" | "CHAPTER_TEST">(
    "MOCK"
  );
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [publishNow, setPublishNow] = useState(true);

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
      apiFetch<Exam[]>("/cms/exams"),
      apiFetch<Curriculum[]>("/cms/curricula"),
      apiFetch<Grade[]>("/cms/grades"),
      apiFetch<TopicIndexItem[]>("/cms/syllabus/topic-index"),
      apiFetch<MasterQuestion[]>(
        "/cms/questions?ownership=MASTER&status=PUBLISHED"
      ),
    ])
      .then(([ex, cur, gr, idx, qs]) => {
        setExams(Array.isArray(ex) ? ex : []);
        const curList = Array.isArray(cur) ? cur : [];
        setCurricula(curList);
        if (curList[0]) setCurriculumId(curList[0].id);
        setGrades(Array.isArray(gr) ? gr : []);
        setTopicIndex(Array.isArray(idx) ? idx : []);
        setQuestions(Array.isArray(qs) ? qs : []);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Unable to load data.")
      )
      .finally(() => setLoading(false));
  }, []);

  const examById = useMemo(
    () => new Map(exams.map((e) => [e.id, e])),
    [exams]
  );

  const subjects = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of topicIndex) {
      if (curriculumId && item.curriculum_id !== curriculumId) continue;
      if (gradeFilter && item.grade_id && item.grade_id !== gradeFilter)
        continue;
      map.set(item.subject_id, item.subject_name);
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, name: label }));
  }, [topicIndex, curriculumId, gradeFilter]);

  const chapters = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of topicIndex) {
      if (curriculumId && item.curriculum_id !== curriculumId) continue;
      if (gradeFilter && item.grade_id && item.grade_id !== gradeFilter)
        continue;
      if (subjectFilter && item.subject_id !== subjectFilter) continue;
      map.set(item.chapter_id, item.chapter_name);
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, name: label }));
  }, [topicIndex, curriculumId, gradeFilter, subjectFilter]);

  const allowedTopicIds = useMemo(() => {
    if (!curriculumId && !gradeFilter && !subjectFilter && !chapterFilter) {
      return null;
    }
    const set = new Set<string>();
    for (const item of topicIndex) {
      if (curriculumId && item.curriculum_id !== curriculumId) continue;
      if (gradeFilter && item.grade_id && item.grade_id !== gradeFilter)
        continue;
      if (subjectFilter && item.subject_id !== subjectFilter) continue;
      if (chapterFilter && item.chapter_id !== chapterFilter) continue;
      set.add(item.topic_id);
    }
    return set;
  }, [topicIndex, curriculumId, gradeFilter, subjectFilter, chapterFilter]);

  const filteredQuestions = useMemo(() => {
    const term = search.trim().toLowerCase();
    return questions.filter((q) => {
      const matchesText =
        !term || q.question_text.toLowerCase().includes(term);
      const matchesDiff =
        !difficultyFilter || q.difficulty === difficultyFilter;
      const matchesTopic =
        !allowedTopicIds ||
        q.question_topics?.some((qt) => allowedTopicIds.has(qt.topic_id));
      return matchesText && matchesDiff && matchesTopic;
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
      setError("Select at least one published Master Bank question.");
      return;
    }
    setSaving(true);
    try {
      await apiFetch("/platform/tests", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          curriculum_id: curriculumId,
          test_type: testType,
          duration_minutes: Number(durationMinutes) || 60,
          is_active: publishNow,
          question_ids: selectedIds,
        }),
      });
      router.push("/admin/tests");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create platform test."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link
            href="/admin/tests"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline"
          >
            <ArrowLeft size={15} /> Back to Platform Tests
          </Link>
          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            Create Platform Mock Test
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Visible to individual learners enrolled in the selected exam.
            School students remain strictly scoped to their school tests.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <p className="py-12 text-center text-sm text-slate-500">
          Loading syllabus &amp; Master Question Bank...
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              1. Test Configuration
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="text-xs font-semibold uppercase text-slate-600">
                Test Name *
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., JEE Main All-India Mock Test #1"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </label>

              <label className="text-xs font-semibold uppercase text-slate-600">
                Target Exam / Curriculum *
                <select
                  required
                  value={curriculumId}
                  onChange={(e) => {
                    setCurriculumId(e.target.value);
                    setSubjectFilter("");
                    setChapterFilter("");
                  }}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                >
                  {curricula.map((c) => {
                    const ex = examById.get(c.exam_id);
                    return (
                      <option key={c.id} value={c.id}>
                        {ex ? `${ex.name} (${ex.code}) — ` : ""}
                        {c.name}
                      </option>
                    );
                  })}
                </select>
              </label>

              <label className="text-xs font-semibold uppercase text-slate-600">
                Test Type
                <select
                  value={testType}
                  onChange={(e) => setTestType(e.target.value as any)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                >
                  <option value="MOCK">Mock Test</option>
                  <option value="WEEKLY">Weekly Test</option>
                  <option value="CHAPTER_TEST">Chapter Test</option>
                </select>
              </label>

              <label className="text-xs font-semibold uppercase text-slate-600">
                Duration (Minutes)
                <input
                  type="number"
                  min={5}
                  max={600}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </label>
            </div>

            <label className="block text-xs font-semibold uppercase text-slate-600">
              Description (Optional)
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Syllabus coverage or instructions for B2C learners..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </label>

            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={publishNow}
                onChange={(e) => setPublishNow(e.target.checked)}
              />
              Publish immediately so individual learners in this exam can attempt it
            </label>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  2. Select Published Master Bank Questions
                </h2>
                <p className="text-xs text-slate-500">
                  Selected: <strong>{selectedIds.length}</strong> questions ·{" "}
                  <strong>{totalMarks}</strong> total marks
                </p>
              </div>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  Clear Selection
                </button>
              )}
            </div>

            <div className="grid gap-3 md:grid-cols-5">
              <div className="relative md:col-span-2">
                <Search
                  size={15}
                  className="absolute left-3 top-3 text-slate-400"
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search question text..."
                  className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm"
                />
              </div>

              <select
                value={gradeFilter}
                onChange={(e) => {
                  setGradeFilter(e.target.value);
                  setSubjectFilter("");
                  setChapterFilter("");
                }}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">All Grades</option>
                {grades.map((g) => (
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
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">All Difficulty</option>
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
              </select>
            </div>

            {chapters.length > 0 && (
              <select
                value={chapterFilter}
                onChange={(e) => setChapterFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm md:w-72"
              >
                <option value="">All Chapters</option>
                {chapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}

            <div className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
              {filteredQuestions.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  No published Master Bank questions match these filters.
                </p>
              ) : (
                filteredQuestions.slice(0, 150).map((q) => {
                  const picked = selectedIds.includes(q.id);
                  return (
                    <label
                      key={q.id}
                      className={`flex cursor-pointer items-start gap-3 p-3.5 text-sm transition ${
                        picked ? "bg-blue-50/70" : "hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={picked}
                        onChange={() => toggleQuestion(q.id)}
                        className="mt-1"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 font-medium text-slate-900">
                          {q.question_text}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-2 text-xs text-slate-500">
                          <span>{q.question_type}</span>
                          <span>·</span>
                          <span>{q.difficulty}</span>
                          <span>·</span>
                          <span>{q.marks} marks</span>
                        </div>
                      </div>
                      {picked && (
                        <CheckCircle2
                          size={17}
                          className="shrink-0 text-blue-600"
                        />
                      )}
                    </label>
                  );
                })
              )}
            </div>
          </section>

          <div className="flex justify-end gap-3">
            <Link
              href="/admin/tests"
              className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold hover:bg-slate-100"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#073568] px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
            >
              {saving ? "Creating Test..." : "Create Platform Test"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
