
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Target,
  ListChecks,
} from "lucide-react";

type Props = {
  searchParams: Promise<{ chapter?: string }>;
};

export default async function TopicsPage({ searchParams }: Props) {
  const { chapter: chapterId } = await searchParams;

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

  if (!chapterId) redirect("/dashboard/subjects");

  const { data: chapter, error: chapterError } = await supabase
    .from("chapters")
    .select("id, name, description, curriculum_subject_id")
    .eq("id", chapterId)
    .maybeSingle();

  if (chapterError || !chapter) redirect("/dashboard/subjects");

  const { data: topics, error: topicsError } = await supabase
    .from("topics")
    .select("id, name")
    .eq("chapter_id", chapterId)
    .order("name");

  return (
    <main className="min-h-screen bg-[#f5f7fb] px-5 py-8 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link
          href={`/dashboard/chapters?subject=${chapter.curriculum_subject_id}`}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-blue-700"
        >
          <ArrowLeft size={17} />
          Back to Chapters
        </Link>

        <section className="mt-7 rounded-2xl bg-gradient-to-r from-[#073568] to-blue-700 p-8 text-white sm:p-10">
          <div className="flex items-center gap-3 text-blue-200">
            <BookOpen size={25} />
            <span className="text-sm font-bold tracking-wider">
              CHAPTER LEARNING
            </span>
          </div>

          <h1 className="mt-5 text-3xl font-black sm:text-4xl">
            {chapter.name}
          </h1>

          <p className="mt-3 text-blue-100">
            Learn each topic step by step and practise what you understand.
          </p>
        </section>

        <section className="mt-10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm font-bold uppercase tracking-widest text-blue-700">
                Chapter contents
              </p>
              <h2 className="mt-2 text-2xl font-black text-slate-900">
                Topics
              </h2>
            </div>

            <span className="text-sm text-slate-500">
              {topics?.length ?? 0} topics
            </span>
          </div>

          {topicsError ? (
            <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
              Unable to load topics. Please try again later.
            </div>
          ) : !topics?.length ? (
            <div className="mt-6 rounded-2xl border bg-white p-10 text-center">
              <ListChecks className="mx-auto text-slate-400" size={36} />
              <h3 className="mt-4 font-bold text-slate-900">
                Topics coming soon
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Topics will appear here once they are added to this chapter.
              </p>
            </div>
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {topics.map((topic, index) => (
                <Link
                  key={topic.id}
                  href={`/dashboard/practice?topic=${topic.id}`}
                  className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-blue-200 hover:shadow-md"
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                    <Target size={23} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-400">
                      TOPIC {String(index + 1).padStart(2, "0")}
                    </p>
                    <h3 className="mt-1 font-bold text-slate-900 group-hover:text-blue-700">
                      {topic.name}
                    </h3>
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
