"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { GraduationCap, ArrowRight, CheckCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/api";

type Exam = {
  id: string;
  name: string;
  code: string;
  description: string | null;
};

type Grade = {
  id: string;
  name: string;
  code: string;
  sequence: number;
};

type StudentProfileResponse = {
  fullName: string;
  profile: {
    preparation_path: string | null;
    grade_id: string | null;
    onboarding_completed: boolean;
  };
  allowedExams: Exam[];
  grades: Grade[];
};

export default function StudentOnboardingPage() {
  const router = useRouter();
  const [data, setData] = useState<StudentProfileResponse | null>(null);
  const [selectedExam, setSelectedExam] = useState<string>("");
  const [selectedGradeId, setSelectedGradeId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const qExam = params.get("exam")?.trim().toUpperCase();
    const qGradeId = params.get("gradeId")?.trim();
    const qDemo = params.get("demo") === "1";

    async function load() {
      try {
        await apiFetch("/student/ensure-b2c-role", { method: "POST" }).catch(
          () => null
        );
        const res = await apiFetch<StudentProfileResponse>("/student/profile");
        setData(res);

        // If arriving from email confirmation after the public demo test, auto-apply selection
        if (
          qExam &&
          qGradeId &&
          !res.profile.onboarding_completed &&
          res.allowedExams.some((e) => e.code.toUpperCase() === qExam) &&
          res.grades.some((g) => g.id === qGradeId)
        ) {
          await apiFetch("/student/onboarding", {
            method: "PATCH",
            body: JSON.stringify({
              preparation_path: qExam,
              grade_id: qGradeId,
              demoCompleted: qDemo,
            }),
          });
          router.replace("/dashboard");
          return;
        }

        if (res.profile.preparation_path) {
          setSelectedExam(res.profile.preparation_path);
        } else if (
          qExam &&
          res.allowedExams.some((e) => e.code.toUpperCase() === qExam)
        ) {
          setSelectedExam(qExam);
        } else if (res.allowedExams.length === 1) {
          setSelectedExam(res.allowedExams[0].code);
        }

        if (res.profile.grade_id) {
          setSelectedGradeId(res.profile.grade_id);
        } else if (qGradeId && res.grades.some((g) => g.id === qGradeId)) {
          setSelectedGradeId(qGradeId);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load profile.");
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, []);

  const availableGrades = useMemo(() => {
    const grades = data?.grades ?? [];
    if (selectedExam === "FOUNDATION") {
      return grades.filter((g) => g.sequence >= 6 && g.sequence <= 12);
    }
    return grades.filter((g) => g.sequence === 11 || g.sequence === 12);
  }, [data?.grades, selectedExam]);

  async function handleSave() {
    if (!selectedExam || !selectedGradeId) {
      setError("Choose both your preparation path and class.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await apiFetch("/student/onboarding", {
        method: "PATCH",
        body: JSON.stringify({
          preparation_path: selectedExam,
          grade_id: selectedGradeId,
        }),
      });
      router.replace("/dashboard");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save onboarding."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-sm text-slate-500">Loading your study setup...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#061f40] px-4 py-12 text-white">
      <div className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-white/5 p-6 shadow-2xl backdrop-blur sm:p-10">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#061f40]">
            <GraduationCap size={24} />
          </div>
          <div>
            <p className="text-xs font-bold tracking-widest text-blue-300">
              PRAYAS PREP
            </p>
            <h1 className="text-2xl font-bold">
              Welcome, {data?.fullName ?? "Student"}
            </h1>
          </div>
        </div>

        <p className="mt-4 text-sm text-blue-100/80">
          Select your target examination and current class to personalize your
          syllabus, practice questions, and tests.
        </p>

        {error && (
          <div className="mt-5 rounded-xl border border-red-400/40 bg-red-500/20 p-4 text-sm text-red-100">
            {error}
          </div>
        )}

        <div className="mt-8 space-y-6">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-blue-200">
              1. Choose Your Preparation Path
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {(data?.allowedExams ?? []).map((exam) => {
                const active = selectedExam === exam.code;
                return (
                  <button
                    key={exam.id}
                    type="button"
                    onClick={() => {
                      setSelectedExam(exam.code);
                      setSelectedGradeId("");
                    }}
                    className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                      active
                        ? "border-blue-400 bg-blue-500/25"
                        : "border-white/15 bg-white/5 hover:bg-white/10"
                    }`}
                  >
                    <div>
                      <p className="font-bold text-white">{exam.name}</p>
                      <p className="text-xs text-blue-200/80">{exam.code}</p>
                    </div>
                    {active && <CheckCircle2 size={20} className="text-blue-300" />}
                  </button>
                );
              })}
            </div>
          </div>

          {selectedExam && (
            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-blue-200">
                2. Select Your Class
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {availableGrades.map((grade) => {
                  const active = selectedGradeId === grade.id;
                  return (
                    <button
                      key={grade.id}
                      type="button"
                      onClick={() => setSelectedGradeId(grade.id)}
                      className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                        active
                          ? "border-blue-400 bg-blue-500/30 text-white"
                          : "border-white/15 bg-white/5 text-blue-100 hover:bg-white/10"
                      }`}
                    >
                      {grade.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-4">
            <button
              type="button"
              disabled={!selectedExam || !selectedGradeId || saving}
              onClick={() => void handleSave()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-500 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-blue-400 disabled:opacity-40"
            >
              {saving ? "Saving..." : "Continue to Dashboard"}
              <ArrowRight size={17} />
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
