"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BookOpen, PlayCircle, ChevronRight } from "lucide-react";
import StudentShell from "@/components/StudentShell";
import { apiFetch } from "@/lib/api";

type SyllabusResponse = {
  exam: { id: string; name: string; code: string };
  curriculum: { id: string; name: string } | null;
  subjects: Array<{
    id: string;
    name: string;
    code: string;
    chapters: Array<{
      id: string;
      name: string;
      description?: string | null;
      sequence: number;
      topics: Array<{
        id: string;
        name: string;
        description?: string | null;
        sequence: number;
        question_count: number;
      }>;
    }>;
  }>;
};

export default function StudentLearnPage() {
  const [syllabus, setSyllabus] = useState<SyllabusResponse | null>(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    void apiFetch<SyllabusResponse>("/student/syllabus")
      .then((res) => {
        setSyllabus(res);
        if (res.subjects.length > 0) {
          setSelectedSubjectId(res.subjects[0].id);
        }
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Unable to load syllabus.")
      )
      .finally(() => setLoading(false));
  }, []);

  const currentSubject = syllabus?.subjects.find(
    (s) => s.id === selectedSubjectId
  );

  return (
    <StudentShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <p className="text-sm font-semibold text-blue-700">
            {syllabus?.exam?.name ?? "SYLLABUS"}
            {syllabus?.curriculum ? ` · ${syllabus.curriculum.name}` : ""}
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Structured Syllabus
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Select a subject, explore chapters and topics, and launch topic
            practice directly.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Loading syllabus...
          </p>
        ) : !syllabus || syllabus.subjects.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            No subjects configured for your current preparation path yet.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {syllabus.subjects.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedSubjectId(sub.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                    sub.id === selectedSubjectId
                      ? "bg-[#061f40] text-white"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <BookOpen size={15} />
                  {sub.name}
                </button>
              ))}
            </div>

            <div className="space-y-4">
              {(currentSubject?.chapters ?? []).length === 0 ? (
                <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  No chapters added to this subject yet.
                </p>
              ) : (
                currentSubject!.chapters.map((ch) => (
                  <section
                    key={ch.id}
                    className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
                  >
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        {ch.sequence}. {ch.name}
                      </h2>
                      {ch.description && (
                        <p className="mt-1 text-sm text-slate-500">
                          {ch.description}
                        </p>
                      )}
                    </div>

                    {ch.topics.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        No topics added yet.
                      </p>
                    ) : (
                      <div className="grid gap-3 md:grid-cols-2">
                        {ch.topics.map((topic) => (
                          <div
                            key={topic.id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4"
                          >
                            <div>
                              <p className="font-semibold text-slate-800">
                                {topic.sequence}. {topic.name}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {topic.question_count} practice{" "}
                                {topic.question_count === 1
                                  ? "question"
                                  : "questions"}
                              </p>
                            </div>
                            <Link
                              href={`/practice?topicId=${encodeURIComponent(
                                topic.id
                              )}`}
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                            >
                              <PlayCircle size={14} />
                              Practice
                              <ChevronRight size={13} />
                            </Link>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </StudentShell>
  );
}
