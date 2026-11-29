
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock3,
  FileText,
  ClipboardCheck,
} from "lucide-react";

export default async function TestsPage() {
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

  const { data: memberships } = await supabase
    .from("school_students")
    .select("school_id")
    .eq("student_id", user.id);

  const schoolIds = memberships?.map((item) => item.school_id) ?? [];

  let tests: any[] = [];
  let testsError = false;

  if (schoolIds.length) {
    const { data, error } = await supabase
      .from("tests")
      .select("*")
      .in("school_id", schoolIds)
      .order("created_at", { ascending: false });

    tests = data ?? [];
    testsError = !!error;
  }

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
            <ClipboardCheck size={25} />
            <span className="text-sm font-bold tracking-wider">
              TEST CENTRE
            </span>
          </div>

          <h1 className="mt-5 text-3xl font-black sm:text-4xl">
            Weekly Tests
          </h1>

          <p className="mt-3 text-blue-100">
            Track your preparation with tests assigned by your school.
          </p>
        </section>

        <section className="mt-10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm font-bold uppercase tracking-widest text-blue-700">
                Your assessments
              </p>
              <h2 className="mt-2 text-2xl font-black text-slate-900">
                Available Tests
              </h2>
            </div>

            <span className="text-sm text-slate-500">
              {tests.length} tests
            </span>
          </div>

          {testsError ? (
            <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
              Unable to load tests. Please try again later.
            </div>
          ) : !tests.length ? (
            <div className="mt-6 rounded-2xl border bg-white p-10 text-center">
              <FileText className="mx-auto text-slate-400" size={38} />
              <h3 className="mt-4 font-bold text-slate-900">
                No tests assigned yet
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Tests assigned by your school will appear here.
              </p>
            </div>
          ) : (
            <div className="mt-6 grid gap-5 md:grid-cols-2">
              {tests.map((test) => (
                <article
                  key={test.id}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
                      <FileText size={25} />
                    </div>

                    <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                      {test.status || "Scheduled"}
                    </span>
                  </div>

                  <h3 className="mt-5 text-xl font-black text-slate-900">
                    {test.title || test.name || "Weekly Test"}
                  </h3>

                  {test.description && (
                    <p className="mt-2 text-sm text-slate-500">
                      {test.description}
                    </p>
                  )}

                  <div className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-sm text-slate-500">
                    {test.duration_minutes != null && (
                      <div className="flex items-center gap-2">
                        <Clock3 size={17} />
                        {test.duration_minutes} minutes
                      </div>
                    )}

                    {test.scheduled_at && (
                      <div className="flex items-center gap-2">
                        <CalendarDays size={17} />
                        {new Date(test.scheduled_at).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </div>
                    )}
                  </div>

                  <div className="mt-6">
                    <Link
                      href={`/dashboard/tests/${test.id}`}
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-800"
                    >
                      View Test <ArrowRight size={17} />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
