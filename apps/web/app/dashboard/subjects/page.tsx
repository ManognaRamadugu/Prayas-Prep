
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Atom,
  FlaskConical,
  Calculator,
  Dna,
  GraduationCap,
} from "lucide-react";

const examNames: Record<string, string> = {
  JEE: "JEE Main",
  NEET: "NEET UG",
  EAMCET: "TS EAMCET",
  FOUNDATION: "IIT Foundation",
};

const subjectIcons: Record<string, typeof Atom> = {
  Physics: Atom,
  Chemistry: FlaskConical,
  Mathematics: Calculator,
  Biology: Dna,
};

const subjectColors: Record<string, string> = {
  Physics: "bg-blue-50 text-blue-700",
  Chemistry: "bg-emerald-50 text-emerald-700",
  Mathematics: "bg-violet-50 text-violet-700",
  Biology: "bg-rose-50 text-rose-700",
};

export default async function SubjectsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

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

  const { data: student } = await supabase
    .from("student_profiles")
    .select("preparation_path, onboarding_completed")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!student?.onboarding_completed || !student.preparation_path) {
    redirect("/onboarding");
  }

  const examName = examNames[student.preparation_path];

  if (!examName) redirect("/onboarding");

  const { data: exam, error: examError } = await supabase
    .from("exams")
    .select("id, name")
    .eq("name", examName)
    .maybeSingle();

  if (examError || !exam) {
    return (
      <main className="min-h-screen bg-slate-50 p-8">
        <div className="mx-auto max-w-4xl rounded-2xl border bg-white p-8">
          <h1 className="text-xl font-bold">Exam not available</h1>
          <p className="mt-2 text-slate-500">
            We couldn't find the selected examination. Please contact your administrator.
          </p>
        </div>
      </main>
    );
  }

  const { data: subjects, error: subjectsError } = await supabase
    .from("subjects")
    .select("id, name, code")
    .eq("exam_id", exam.id)
    .eq("is_active", true)
    .order("name");

  return (
    <main className="min-h-screen bg-[#f5f7fb] px-5 py-8 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-blue-700"
        >
          <ArrowLeft size={17} /> Back to Dashboard
        </Link>

        <section className="mt-7 rounded-2xl bg-gradient-to-r from-[#073568] to-blue-700 p-8 text-white sm:p-10">
          <div className="flex items-center gap-3">
            <GraduationCap size={27} />
            <span className="text-sm font-semibold tracking-wider text-blue-200">
              YOUR LEARNING PATH
            </span>
          </div>

          <h1 className="mt-5 text-3xl font-black sm:text-4xl">
            Subjects & Syllabus
          </h1>

          <p className="mt-3 text-blue-100">
            Explore your subjects and start building strong concepts.
          </p>

          <div className="mt-6 inline-flex rounded-lg bg-white/15 px-4 py-2 text-sm font-bold">
            {exam.name}
          </div>
        </section>

        <section className="mt-10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm font-bold uppercase tracking-widest text-blue-700">
                Your examination
              </p>
              <h2 className="mt-2 text-2xl font-black text-slate-900">
                Explore Subjects
              </h2>
            </div>

            <span className="text-sm text-slate-500">
              {subjects?.length ?? 0} subjects
            </span>
          </div>

          {subjectsError ? (
            <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
              Unable to load subjects. Please try again later.
            </div>
          ) : !subjects?.length ? (
            <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <BookOpen className="mx-auto text-slate-400" size={35} />
              <h3 className="mt-4 font-bold">No subjects available yet</h3>
              <p className="mt-2 text-sm text-slate-500">
                Your administrator has not added subjects for this examination.
              </p>
            </div>
          ) : (
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {subjects.map((subject) => {
                const Icon = subjectIcons[subject.name] || BookOpen;
                const color =
                  subjectColors[subject.name] || "bg-blue-50 text-blue-700";

                return (
                  <Link
                    key={subject.id}
                    href={`/dashboard/chapters?subject=${subject.id}`}
                    className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg"
                  >
                    <div className="flex items-start justify-between">
                      <div className={`rounded-xl p-3 ${color}`}>
                        <Icon size={27} />
                      </div>
                      <ArrowRight
                        size={20}
                        className="text-slate-300 transition group-hover:translate-x-1 group-hover:text-blue-700"
                      />
                    </div>

                    <h3 className="mt-6 text-xl font-black text-slate-900">
                      {subject.name}
                    </h3>

                    <p className="mt-2 text-sm text-slate-500">
                      Subject code: {subject.code}
                    </p>

                    <div className="mt-6 border-t border-slate-100 pt-4">
                      <span className="text-sm font-bold text-blue-700">
                        Explore Chapters →
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
