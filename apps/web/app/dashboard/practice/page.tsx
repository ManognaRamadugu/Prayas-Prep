
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  ArrowLeft,
  Target,
  CircleHelp,
} from "lucide-react";
import PracticeSession from "./practice-session";

type Props = {
  searchParams: Promise<{
    topic?: string;
    difficulty?: string;
  }>;
};

export default async function PracticePage({ searchParams }: Props) {
  const params = await searchParams;
  const topicId = params.topic;
  const difficulty = params.difficulty;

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
    .in("id", assignments.map((role) => role.role_id));

  if (!roles?.some((role) => role.name === "STUDENT")) {
    redirect("/unauthorized");
  }

  const { data: student } = await supabase
    .from("student_profiles")
    .select("onboarding_completed")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!student?.onboarding_completed) redirect("/onboarding");

  let topicName = "";

  let query = supabase
    .from("questions")
    .select("id")
    .eq("is_active", true);

  if (topicId) {
    const { data: topic } = await supabase
      .from("topics")
      .select("id, name")
      .eq("id", topicId)
      .maybeSingle();

    if (!topic) redirect("/dashboard/subjects");

    topicName = topic.name;

    const { data: links } = await supabase
      .from("question_topics")
      .select("question_id")
      .eq("topic_id", topicId);

    const questionIds = links?.map((item) => item.question_id) ?? [];

    if (questionIds.length > 0) {
      query = query.in("id", questionIds);
    } else {
      query = query.eq(
        "id",
        "00000000-0000-0000-0000-000000000000"
      );
    }
  }

  if (difficulty) {
    query = query.eq("difficulty", difficulty);
  }

  const { data: questions, error } = await query.limit(50);

  const questionIds = questions?.map((question) => question.id) ?? [];

  return (
    <main className="min-h-screen bg-[#f5f7fb] px-5 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/dashboard/subjects"
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-blue-700"
        >
          <ArrowLeft size={17} />
          Back to Subjects
        </Link>

        <section className="mt-7 rounded-2xl bg-gradient-to-r from-[#073568] to-blue-700 p-8 text-white sm:p-10">
          <div className="flex items-center gap-3 text-blue-200">
            <Target size={25} />
            <span className="text-sm font-bold tracking-wider">
              PRACTICE ZONE
            </span>
          </div>

          <h1 className="mt-5 text-3xl font-black sm:text-4xl">
            Question Practice
          </h1>

          <p className="mt-3 text-blue-100">
            Strengthen your concepts with questions from your Question Bank.
          </p>

          {topicName && (
            <p className="mt-4 inline-block rounded-lg bg-white/15 px-4 py-2 text-sm font-semibold">
              Topic: {topicName}
            </p>
          )}
        </section>

        <section className="mt-8 rounded-2xl border bg-white p-5">
          <h2 className="font-bold text-slate-900">
            Filter by difficulty
          </h2>

          <div className="mt-4 flex flex-wrap gap-3">
            {[
              { label: "All", value: "" },
              { label: "Easy", value: "EASY" },
              { label: "Medium", value: "MEDIUM" },
              { label: "Hard", value: "HARD" },
            ].map((item) => {
              const queryParams = new URLSearchParams();

              if (topicId) queryParams.set("topic", topicId);
              if (item.value) queryParams.set("difficulty", item.value);

              const href = queryParams.toString()
                ? `/dashboard/practice?${queryParams.toString()}`
                : "/dashboard/practice";

              return (
                <Link
                  key={item.value}
                  href={href}
                  className={`rounded-lg border px-4 py-2 text-sm font-semibold transition ${
                    (difficulty || "") === item.value
                      ? "border-blue-700 bg-blue-700 text-white"
                      : "border-slate-200 text-slate-600 hover:border-blue-400"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </section>

        <section className="mt-8">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <p className="text-sm font-bold uppercase tracking-widest text-blue-700">
                Question Bank
              </p>
              <h2 className="mt-1 text-2xl font-black text-slate-900">
                Practice Questions
              </h2>
            </div>

            <span className="text-sm text-slate-500">
              {questionIds.length} questions
            </span>
          </div>

          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
              Unable to load questions. Please try again later.
            </div>
          ) : questionIds.length === 0 ? (
            <div className="rounded-2xl border bg-white p-10 text-center">
              <CircleHelp
                className="mx-auto text-slate-400"
                size={38}
              />
              <h3 className="mt-4 font-bold text-slate-900">
                No questions available
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Questions will appear here once they are added to your
                Question Bank.
              </p>
            </div>
          ) : (
            <PracticeSession questionIds={questionIds} />
          )}
        </section>
      </div>
    </main>
  );
}
