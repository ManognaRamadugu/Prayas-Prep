
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Grade = {
  id: string;
  name: string;
};

type Props = {
  userId: string;
  grades: Grade[];
  initialPath: string;
  initialGrade: string;
};

const preparationOptions = [
  { value: "JEE", label: "JEE Main" },
  { value: "NEET", label: "NEET UG" },
  { value: "EAMCET", label: "TS EAMCET" },
  { value: "FOUNDATION", label: "IIT Foundation" },
];

export default function OnboardingForm({
  userId,
  grades,
  initialPath,
  initialGrade,
}: Props) {
  const router = useRouter();
  const supabase = createClient();

  const [preparationPath, setPreparationPath] = useState(initialPath);
  const [gradeId, setGradeId] = useState(initialGrade);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");

    if (!preparationPath || !gradeId) {
      setErrorMessage("Please select your preparation path and class.");
      return;
    }

    setSaving(true);

    try {
      const { error } = await supabase
        .from("student_profiles")
        .update({
          preparation_path: preparationPath,
          grade_id: gradeId,
          onboarding_completed: true,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", userId);

      if (error) {
        throw error;
      }

      router.replace("/dashboard/subjects");
      router.refresh();
    } catch (error) {
      console.error("Onboarding error:", error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to save your details. Please try again."
      );
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label
          htmlFor="preparationPath"
          className="mb-2 block text-sm font-semibold text-gray-800"
        >
          What are you preparing for?
        </label>

        <select
          id="preparationPath"
          value={preparationPath}
          onChange={(event) => setPreparationPath(event.target.value)}
          required
          className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-gray-800 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
        >
          <option value="">Select your preparation path</option>
          {preparationOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="grade"
          className="mb-2 block text-sm font-semibold text-gray-800"
        >
          Which class are you studying in?
        </label>

        <select
          id="grade"
          value={gradeId}
          onChange={(event) => setGradeId(event.target.value)}
          required
          className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-gray-800 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
        >
          <option value="">Select your class</option>
          {grades.map((grade) => (
            <option key={grade.id} value={grade.id}>
              {grade.name}
            </option>
          ))}
        </select>
      </div>

      {errorMessage && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {errorMessage}
        </p>
      )}

      <button
        type="submit"
        disabled={saving}
        className="w-full rounded-xl bg-gradient-to-r from-[#073568] to-blue-700 px-6 py-3.5 font-semibold text-white shadow-md transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {saving ? "Saving your details..." : "Continue to Dashboard"}
      </button>
    </form>
  );
}
