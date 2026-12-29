"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ClipboardList, Clock, Play, CheckCircle2 } from "lucide-react";
import StudentShell from "@/components/StudentShell";
import { apiFetch } from "@/lib/api";

type StudentTest = {
  id: string;
  name: string;
  description: string | null;
  test_type: string;
  duration_minutes: number;
  total_questions: number;
  total_marks: number;
  source: "SCHOOL" | "PLATFORM";
  latestAttempt: {
    attemptId: string;
    status: string;
    score: number | null;
    percentage: number | null;
  } | null;
};

export default function StudentTestsPage() {
  const [tests, setTests] = useState<StudentTest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    void apiFetch<StudentTest[]>("/student/tests")
      .then((res) => setTests(Array.isArray(res) ? res : []))
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Unable to load tests.")
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <StudentShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <p className="text-sm font-semibold text-blue-700">
            STUDENT PORTAL / ASSESSMENTS
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Mock &amp; Assigned Tests
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Take timed platform mock tests or tests assigned by your school and
            review your results.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Loading available tests...
          </p>
        ) : tests.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
            <ClipboardList className="mx-auto mb-3 text-slate-300" size={38} />
            <p className="font-semibold text-slate-800">
              No tests available yet
            </p>
            <p className="mt-1 text-sm text-slate-500">
              When your school assigns a test or a mock test is published, it
              will appear here.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {tests.map((test) => (
              <section
                key={test.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                      {test.test_type}
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      {test.source === "SCHOOL"
                        ? "School Assigned"
                        : "Platform Mock"}
                    </span>
                  </div>
                  <h2 className="mt-3 text-xl font-bold text-slate-900">
                    {test.name}
                  </h2>
                  {test.description && (
                    <p className="mt-1 text-sm text-slate-500">
                      {test.description}
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-4 text-xs font-medium text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Clock size={14} /> {test.duration_minutes} mins
                    </span>
                    <span>{test.total_questions} Questions</span>
                    <span>{test.total_marks} Marks</span>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                  {test.latestAttempt?.status === "SUBMITTED" ? (
                    <Link
                      href={`/history/${test.latestAttempt.attemptId}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      <CheckCircle2 size={15} />
                      Last Score: {test.latestAttempt.percentage ?? 0}% (Review)
                    </Link>
                  ) : (
                    <span className="text-xs text-slate-400">Not attempted</span>
                  )}

                  <Link
                    href={`/tests/${test.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#061f40] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900"
                  >
                    <Play size={14} />
                    {test.latestAttempt?.status === "SUBMITTED"
                      ? "Retake Test"
                      : "Start Test"}
                  </Link>
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </StudentShell>
  );
}
