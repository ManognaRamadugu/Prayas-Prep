
"use client";

import { useEffect, useState } from "react";
import type { Student, StudentFormData } from "../types/student";
import { createClient } from "@/lib/supabase/client";
import { X } from "lucide-react";

type ExamChoice = "INHERIT" | "ALLOW" | "DENY";

type Exam = {
  id: string;
  name: string;
  code: string;
};

type Props = {
  student: Student;
  onClose: () => void;
  onSave: (
    studentId: string,
    data: StudentFormData,
    examAccess: Record<string, ExamChoice>
  ) => Promise<{ success: boolean; message: string }>;
};

export default function EditStudentModal({
  student,
  onClose,
  onSave,
}: Props) {
  const [form, setForm] = useState<StudentFormData>({
    name: student.name ?? "",
    rollNumber: student.rollNumber ?? "",
    email: student.email ?? "",
    className: student.className ?? "Class 10",
    section: student.section ?? "A",
  });

  const [exams, setExams] = useState<Exam[]>([]);
  const [examAccess, setExamAccess] = useState<Record<string, ExamChoice>>({});
  const [inheritedAccess, setInheritedAccess] = useState<Record<string, boolean>>({});
  const [loadingExams, setLoadingExams] = useState(true);
  const [examError, setExamError] = useState("");

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadExamAccess() {
      setLoadingExams(true);
      setExamError("");

      try {
        const supabase = createClient();

        const [examResult, classResult, overrideResult] =
          await Promise.all([
            supabase
              .from("exams")
              .select("id, name, code")
              .eq("is_active", true)
              .order("name"),

            supabase
              .from("school_class_exam_access")
              .select("exam_id, section")
              .eq("class_name", form.className)
              .in("section", ["ALL", form.section]),

            supabase
              .from("school_student_exam_overrides")
              .select("exam_id, is_allowed")
              .eq("student_id", student.id),
          ]);

        if (examResult.error) throw examResult.error;
        if (classResult.error) throw classResult.error;
        if (overrideResult.error) throw overrideResult.error;

        if (cancelled) return;

        const activeExams = (examResult.data ?? []) as Exam[];

        const inherited: Record<string, boolean> = {};

        // Apply class-wide defaults first.
        for (const access of classResult.data ?? []) {
          if (access.section === "ALL") {
            inherited[access.exam_id] = true;
          }
        }

        // Exact-section assignments take priority over ALL.
        for (const access of classResult.data ?? []) {
          if (access.section === form.section) {
            inherited[access.exam_id] = true;
          }
        }

        const choices: Record<string, ExamChoice> = {};

        for (const override of overrideResult.data ?? []) {
          choices[override.exam_id] = override.is_allowed
            ? "ALLOW"
            : "DENY";
        }

        setExams(activeExams);
        setInheritedAccess(inherited);
        setExamAccess(choices);
      } catch (error) {
        console.error("Failed to load exam access:", error);

        if (!cancelled) {
          setExamError(
            "Unable to load exam access. Please refresh and try again."
          );
        }
      } finally {
        if (!cancelled) setLoadingExams(false);
      }
    }

    void loadExamAccess();

    return () => {
      cancelled = true;
    };
  }, [student.id, form.className, form.section]);

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      const result = await onSave(student.id, form, examAccess);

      if (result.success) {
        onClose();
      } else {
        setMessage(result.message);
      }
    } catch {
      setMessage("Unable to update student. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-student-title"
        className="my-auto w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2
            id="edit-student-title"
            className="text-xl font-bold text-slate-900"
          >
            Edit Student
          </h2>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-2 hover:bg-slate-100"
          >
            <X size={19} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium">
              Full Name *
            </label>
            <input
              required
              className={inputClass}
              value={form.name}
              onChange={(e) =>
                setForm({ ...form, name: e.target.value })
              }
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium">
              Roll Number *
            </label>
            <input
              required
              className={inputClass}
              value={form.rollNumber}
              onChange={(e) =>
                setForm({ ...form, rollNumber: e.target.value })
              }
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium">
              Email (Optional)
            </label>
            <input
              type="email"
              className={inputClass}
              value={form.email}
              onChange={(e) =>
                setForm({ ...form, email: e.target.value })
              }
              placeholder="Student email (optional)"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium">
                Class *
              </label>
              <select
                required
                className={inputClass}
                value={form.className}
                onChange={(e) =>
                  setForm({ ...form, className: e.target.value })
                }
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={`Class ${n}`}>
                    Class {n}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">
                Section *
              </label>
              <select
                required
                className={inputClass}
                value={form.section}
                onChange={(e) =>
                  setForm({ ...form, section: e.target.value })
                }
              >
                {["A", "B", "C", "D", "E"].map((section) => (
                  <option key={section} value={section}>
                    Section {section}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Exam Access */}
          <div className="border-t border-slate-100 pt-4">
            <div className="mb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Exam Access
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Customize exam access for this student. Inherit uses the
                class and section assignment.
              </p>
            </div>

            {loadingExams && (
              <p className="text-sm text-slate-500">
                Loading available exams...
              </p>
            )}

            {examError && (
              <p role="alert" className="text-sm text-red-600">
                {examError}
              </p>
            )}

            {!loadingExams && !examError && exams.length === 0 && (
              <p className="text-sm text-slate-500">
                No active exams are available.
              </p>
            )}

            {!loadingExams && !examError && exams.length > 0 && (
              <div className="max-h-56 space-y-3 overflow-y-auto rounded-lg border border-slate-200 p-3">
                {exams.map((exam) => {
                  const choice = examAccess[exam.id] ?? "INHERIT";
                  const inherited = inheritedAccess[exam.id] ?? false;
                  const effective =
                    choice === "ALLOW"
                      ? true
                      : choice === "DENY"
                        ? false
                        : inherited;

                  return (
                    <div
                      key={exam.id}
                      className="flex flex-col gap-2 border-b border-slate-100 pb-3 last:border-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-slate-800">
                            {exam.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {exam.code}
                          </p>
                        </div>

                        <span
                          className={`text-xs font-medium ${
                            effective ? "text-green-700" : "text-slate-500"
                          }`}
                        >
                          {effective ? "Access allowed" : "No access"}
                        </span>
                      </div>

                      <select
                        className={inputClass}
                        value={choice}
                        onChange={(e) =>
                          setExamAccess((previous) => ({
                            ...previous,
                            [exam.id]: e.target.value as ExamChoice,
                          }))
                        }
                      >
                        <option value="INHERIT">
                          Inherit class setting (
                          {inherited ? "Allowed" : "Not allowed"})
                        </option>
                        <option value="ALLOW">
                          Allow for this student
                        </option>
                        <option value="DENY">
                          Deny for this student
                        </option>
                      </select>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {message && (
            <p role="alert" className="text-sm text-red-600">
              {message}
            </p>
          )}

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border px-4 py-2.5 text-sm"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving || loadingExams || !!examError}
              className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
