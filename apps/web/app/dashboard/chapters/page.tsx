
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Layers3,
} from "lucide-react";

type Props = {
  searchParams: Promise<{ subject?: string }>;
};

export default async function ChaptersPage({ searchParams }: Props) {
  const { subject: subjectId } = await searchParams;

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // Verify student role
  const { data: assignments } = await supabase
    .from("user_roles")
    .select("role_id")
    .eq("user_id", user.id);

  if (!assignments?.length) redirect("/unauthorized");

  const { data: roles } = await supabase
    .from("roles")
    .select("name")
    .in("id", assignments.map((r) => r.role_id));

  if (!roles?.some((r) => r.name === "STUDENT")) {
    redirect("/unauthorized");
  }

  // Get student's preparation path and grade
  const { data: student } = await supabase
    .from("student_profiles")
    .select("onboarding_completed, preparation_path, grade_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!student?.onboarding_completed) redirect("/onboarding");

  if (!student.preparation_path || !student.grade_id) {
    redirect("/onboarding");
  }

  if (!subjectId) redirect("/dashboard/subjects");

  // Get selected subject
  const { data: subject, error: subjectError } = await supabase
    .from("subjects")
    .select("id, name, code, exam_id")
    .eq("id", subjectId)
    .maybeSingle();

  if (subjectError || !subject) redirect("/dashboard/subjects");

  // Verify that the selected subject belongs to the student's exam
  const { data: exam, error: examError } = await supabase
    .from("exams")
    .select("id")
    .eq("code", student.preparation_path)
    .eq("is_active", true)
    .maybeSingle();

  if (examError || !exam || subject.exam_id !== exam.id) {
    redirect("/dashboard/subjects");
  }

  // Find the active curriculum for the student's exam
  const { data: curriculum, error: curriculumError } = await supabase
    .from("curricula")
    .select("id")
    .eq("exam_id", exam.id)
    .eq("is_active", true)
    .maybeSingle();

  if (curriculumError || !curriculum) {
    redirect("/dashboard/subjects");
  }

  // Verify that the student's grade belongs to this curriculum
  const { data: gradeMapping, error: gradeError } = await supabase
    .from("curriculum_grades")
    .select("grade_id")
    .eq("curriculum_id", curriculum.id)
    .eq("grade_id", student.grade_id)
    .maybeSingle();

  if (gradeError || !gradeMapping) {
    redirect("/dashboard/subjects");
  }

  // Find the curriculum-subject mapping.
  // Shared mappings have grade_id NULL; grade-specific mappings
  // are also supported.
  const { data: mappings, error: mappingError } = await supabase
    .from("curriculum_subjects")
    .select("id, grade_id")
    .eq("curriculum_id", curriculum.id)
    .eq("subject_id", subject.id);

  if (mappingError) {
    throw new Error("Unable to load the subject syllabus.");
  }

  const matchingMappings = (mappings ?? []).filter(
    (mapping) =>
      mapping.grade_id === student.grade_id ||
      mapping.grade_id === null
  );

  // Prefer a grade-specific mapping if one exists.
  const selectedMapping =
    matchingMappings.find(
      (mapping) => mapping.grade_id === student.grade_id
    ) ?? matchingMappings.find((mapping) => mapping.grade_id === null);

  // Fetch chapters using curriculum_subjects.id,
  // not subjects.id.
  let chapters: {
    id: string;
    name: string;
    description: string | null;
    sequence: number;
  }[] = [];

  if (selectedMapping) {
    const { data, error } = await supabase
      .from("chapters")
      .select("id, name, description, sequence")
      .eq("curriculum_subject_id", selectedMapping.id)
      .eq("is_active", true)
      .order("sequence");

    if (error) {
      throw new Error("Unable to load chapters.");
    }

    chapters = data ?? [];
  }

  return (
    <main className="min-h-screen bg-[#f5f7fb] px-5 py-8 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/dashboard/subjects"
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-blue-700"
        >
          <ArrowLeft size={17} />
          Back to Subjects
        </Link>

        <section className="mt-7 rounded-2xl bg-gradient-to-r from-[#073568] to-blue-700 p-8 text-white sm:p-10">
          <div className="flex items-center gap-3 text-blue-200">
            <Layers3 size={25} />
            <span className="text-sm font-bold tracking-wider">
              SUBJECT SYLLABUS
            </span>
          </div>

          <h1 className="mt-5 text-3xl font-black sm:text-4xl">
            {subject.name}
          </h1>

          <p className="mt-3 text-blue-100">
            Explore chapters, understand concepts and strengthen your preparation.
          </p>

          <span className="mt-6 inline-flex rounded-lg bg-white/15 px-4 py-2 text-sm font-bold">
            {subject.code}
          </span>
        </section>

        <section className="mt-10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm font-bold uppercase tracking-widest text-blue-700">
                Your syllabus
              </p>
              <h2 className="mt-2 text-2xl font-black text-slate-900">
                Chapters
              </h2>
            </div>

            <span className="text-sm text-slate-500">
              {chapters.length} chapters
            </span>
          </div>

          {!chapters.length ? (
            <div className="mt-6 rounded-2xl border bg-white p-10 text-center">
              <BookOpen className="mx-auto text-slate-400" size={36} />
              <h3 className="mt-4 font-bold text-slate-900">
                Chapters coming soon
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Chapters for this subject will appear here once added.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              {chapters.map((chapter, index) => (
                <Link
                  key={chapter.id}
                  href={`/dashboard/topics?chapter=${chapter.id}`}
                  className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-200 hover:shadow-md sm:p-6"
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 font-black text-blue-700">
                    {String(index + 1).padStart(2, "0")}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-slate-900 group-hover:text-blue-700">
                      {chapter.name}
                    </h3>

                    <p className="mt-1 line-clamp-2 text-sm text-slate-500">
                      {chapter.description ||
                        "Explore this chapter and its topics."}
                    </p>
                  </div>

                  <ArrowRight
                    size={20}
                    className="shrink-0 text-slate-300 transition group-hover:translate-x-1 group-hover:text-blue-700"
                  />
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

