
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  ArrowLeft,
  UserRound,
  Mail,
  GraduationCap,
  ShieldCheck,
  BookOpen,
} from "lucide-react";

const examNames: Record<string, string> = {
  JEE: "JEE Main",
  NEET: "NEET UG",
  EAMCET: "TS EAMCET",
  FOUNDATION: "IIT Foundation",
};

export default async function ProfilePage() {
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

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  const { data: student } = await supabase
    .from("student_profiles")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!student?.onboarding_completed) redirect("/onboarding");

  const fullName =
    profile?.full_name ||
    user.user_metadata?.full_name ||
    "Student";

  const examName =
    examNames[student.preparation_path || ""] || "Not selected";

  const details = [
    {
      label: "Full Name",
      value: fullName,
      icon: UserRound,
    },
    {
      label: "Email Address",
      value: user.email || "Not available",
      icon: Mail,
    },
    {
      label: "Preparation Path",
      value: examName,
      icon: GraduationCap,
    },
    {
      label: "Account Role",
      value: "Student",
      icon: ShieldCheck,
    },
  ];

  return (
    <main className="min-h-screen bg-[#f5f7fb] px-5 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-blue-700"
        >
          <ArrowLeft size={17} />
          Back to Dashboard
        </Link>

        <section className="mt-7 rounded-2xl bg-gradient-to-r from-[#073568] to-blue-700 p-8 text-white sm:p-10">
          <div className="flex items-center gap-3 text-blue-200">
            <UserRound size={26} />
            <span className="text-sm font-bold tracking-wider">
              STUDENT ACCOUNT
            </span>
          </div>

          <h1 className="mt-5 text-3xl font-black sm:text-4xl">
            My Profile
          </h1>

          <p className="mt-3 text-blue-100">
            View your personal and preparation details.
          </p>
        </section>

        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
          <div className="flex flex-wrap items-center gap-5 border-b border-slate-100 pb-7">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
              <UserRound size={38} />
            </div>

            <div>
              <h2 className="text-2xl font-black text-slate-900">
                {fullName}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {user.email}
              </p>
              <span className="mt-3 inline-flex rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                <ShieldCheck size={14} className="mr-1" />
                Verified Account
              </span>
            </div>
          </div>

          <h3 className="mt-8 text-lg font-black text-slate-900">
            Personal Information
          </h3>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            {details.map((item) => {
              const Icon = item.icon;

              return (
                <div
                  key={item.label}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-5"
                >
                  <div className="flex items-center gap-2 text-sm text-slate-500">
                    <Icon size={17} />
                    {item.label}
                  </div>

                  <p className="mt-3 break-words font-bold text-slate-900">
                    {item.value}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-7">
          <div className="flex items-center gap-3">
            <BookOpen className="text-blue-700" size={23} />
            <h3 className="text-lg font-black text-slate-900">
              Your Learning Journey
            </h3>
          </div>

          <p className="mt-3 text-sm leading-6 text-slate-500">
            Your preparation path is currently set to {examName}.
            Explore your syllabus and continue practising to make progress.
          </p>

          <Link
            href="/dashboard/subjects"
            className="mt-5 inline-flex items-center rounded-lg bg-blue-700 px-5 py-3 text-sm font-bold text-white hover:bg-blue-800"
          >
            Explore My Subjects
          </Link>
        </section>
      </div>
    </main>
  );
}
