
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  ArrowLeft,
  ArrowRight,
  Timer,
  Trophy,
  ClipboardList,
  Target,
  GraduationCap,
} from "lucide-react";

const examNames: Record<string, string> = {
  JEE: "JEE Main",
  NEET: "NEET UG",
  EAMCET: "TS EAMCET",
  FOUNDATION: "IIT Foundation",
};

const mockTests = [
  {
    title: "Full Length Mock Test",
    description: "Practice a complete examination under timed conditions.",
    duration: "180 Minutes",
    type: "FULL LENGTH",
    icon: GraduationCap,
  },
  {
    title: "Physics Mock Test",
    description: "Test your understanding of Physics concepts.",
    duration: "60 Minutes",
    type: "SUBJECT TEST",
    icon: Target,
  },
  {
    title: "Chemistry Mock Test",
    description: "Evaluate your Chemistry preparation.",
    duration: "60 Minutes",
    type: "SUBJECT TEST",
    icon: ClipboardList,
  },
  {
    title: "Mathematics Mock Test",
    description: "Challenge yourself with Mathematics questions.",
    duration: "60 Minutes",
    type: "SUBJECT TEST",
    icon: Trophy,
  },
];

export default async function MockTestsPage() {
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

  if (!student?.onboarding_completed) redirect("/onboarding");

  const examName =
    examNames[student.preparation_path || ""] || "Your Examination";

  return (
    <main className="min-h-screen bg-[#f5f7fb] px-5 py-8 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-blue-700"
        >
          <ArrowLeft size={17} />
          Back to Dashboard
        </Link>

        <section className="mt-7 rounded-2xl bg-gradient-to-r from-[#073568] to-blue-700 p-8 text-white sm:p-10">
          <div className="flex items-center gap-3 text-blue-200">
            <Trophy size={26} />
            <span className="text-sm font-bold tracking-wider">
              EXAM SIMULATION CENTRE
            </span>
          </div>

          <h1 className="mt-5 text-3xl font-black sm:text-4xl">
            Mock Tests
          </h1>

          <p className="mt-3 text-blue-100">
            Experience exam-style practice and prepare with confidence.
          </p>

          <div className="mt-6 inline-flex items-center gap-2 rounded-lg bg-white/15 px-4 py-2 text-sm font-bold">
            <GraduationCap size={18} />
            {examName}
          </div>
        </section>

        <section className="mt-10">
          <p className="text-sm font-bold uppercase tracking-widest text-blue-700">
            Test yourself
          </p>
          <h2 className="mt-2 text-2xl font-black text-slate-900">
            Choose Your Mock Test
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Full-length and subject-wise practice.
          </p>

          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {mockTests.map((test) => {
              const Icon = test.icon;

              return (
                <article
                  key={test.title}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
                >
                  <div className="flex items-start justify-between">
                    <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
                      <Icon size={27} />
                    </div>
                    <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                      {test.type}
                    </span>
                  </div>

                  <h3 className="mt-6 text-xl font-black text-slate-900">
                    {test.title}
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    {test.description}
                  </p>

                  <div className="mt-5 flex items-center gap-2 text-sm text-slate-500">
                    <Timer size={17} />
                    {test.duration}
                  </div>

                  <div className="mt-6 border-t border-slate-100 pt-5">
                    <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-400">
                      Coming soon
                      <ArrowRight size={17} />
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
