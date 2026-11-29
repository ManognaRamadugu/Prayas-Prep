
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  ArrowLeft,
  Trophy,
  Target,
  ChartNoAxesColumnIncreasing,
  ClipboardCheck,
  BookOpen,
} from "lucide-react";

export default async function ResultsPage() {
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
    .select("onboarding_completed")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!student?.onboarding_completed) redirect("/onboarding");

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
            <ChartNoAxesColumnIncreasing size={26} />
            <span className="text-sm font-bold tracking-wider">
              PERFORMANCE CENTRE
            </span>
          </div>

          <h1 className="mt-5 text-3xl font-black sm:text-4xl">
            Results & Analytics
          </h1>

          <p className="mt-3 text-blue-100">
            Understand your performance, track your progress and keep improving.
          </p>
        </section>

        <section className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              title: "Tests Completed",
              value: "—",
              description: "Your completed assessments",
              icon: ClipboardCheck,
            },
            {
              title: "Average Score",
              value: "—",
              description: "Your overall test performance",
              icon: Target,
            },
            {
              title: "Best Performance",
              value: "—",
              description: "Your highest achieved score",
              icon: Trophy,
            },
          ].map((item) => {
            const Icon = item.icon;

            return (
              <article
                key={item.title}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-500">
                    {item.title}
                  </p>
                  <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
                    <Icon size={23} />
                  </div>
                </div>

                <h2 className="mt-5 text-3xl font-black text-slate-900">
                  {item.value}
                </h2>

                <p className="mt-2 text-sm text-slate-400">
                  {item.description}
                </p>
              </article>
            );
          })}
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white p-7">
            <div className="flex items-center gap-3">
              <ChartNoAxesColumnIncreasing className="text-blue-700" size={23} />
              <h2 className="text-lg font-black text-slate-900">
                Performance Overview
              </h2>
            </div>

            <div className="mt-8 flex min-h-44 flex-col items-center justify-center text-center">
              <Target size={38} className="text-slate-300" />
              <h3 className="mt-4 font-bold text-slate-700">
                Your performance chart will appear here
              </h3>
              <p className="mt-2 max-w-sm text-sm text-slate-400">
                Complete practice sessions and tests to build your performance history.
              </p>
            </div>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-7">
            <div className="flex items-center gap-3">
              <BookOpen className="text-blue-700" size={23} />
              <h2 className="text-lg font-black text-slate-900">
                Subject-wise Performance
              </h2>
            </div>

            <div className="mt-8 flex min-h-44 flex-col items-center justify-center text-center">
              <Trophy size={38} className="text-slate-300" />
              <h3 className="mt-4 font-bold text-slate-700">
                Subject analysis coming soon
              </h3>
              <p className="mt-2 max-w-sm text-sm text-slate-400">
                Your strengths and improvement areas will appear here.
              </p>
            </div>
          </article>
        </section>

        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-7">
          <h2 className="text-lg font-black text-slate-900">
            Recent Test Results
          </h2>

          <div className="py-12 text-center">
            <ClipboardCheck className="mx-auto text-slate-300" size={38} />
            <h3 className="mt-4 font-bold text-slate-700">
              No results available yet
            </h3>
            <p className="mt-2 text-sm text-slate-400">
              Your submitted test results will appear here.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
