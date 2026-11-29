"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  PenTool,
  ClipboardList,
  BarChart3,
  ArrowRight,
  Clock,
  Target,
  CheckCircle2,
} from "lucide-react";
import StudentShell from "@/components/StudentShell";
import { apiFetch } from "@/lib/api";

type ProfileData = {
  fullName: string;
  profile: {
    preparation_path: string | null;
    grade_id: string | null;
    onboarding_completed: boolean;
  };
  schoolStudent: {
    class_name: string;
    section: string;
    roll_number: string;
  } | null;
};

type PerformanceData = {
  summary: {
    submittedAttempts: number;
    averagePercentage: number;
    overallAccuracy: number;
    todayStudyMinutes: number;
  };
};

type AvailableTest = {
  id: string;
  name: string;
  test_type: string;
  duration_minutes: number;
  total_questions: number;
  latestAttempt: { status: string; percentage: number | null } | null;
};

export default function StudentDashboardPage() {
  const router = useRouter();
  const [profileData, setProfileData] = useState<ProfileData | null>(null);
  const [perf, setPerf] = useState<PerformanceData | null>(null);
  const [tests, setTests] = useState<AvailableTest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const prof = await apiFetch<ProfileData>("/student/profile");
        if (!prof.profile?.onboarding_completed) {
          router.replace("/onboarding");
          return;
        }
        setProfileData(prof);

        const [perfRes, testsRes] = await Promise.all([
          apiFetch<PerformanceData>("/student/performance").catch(() => null),
          apiFetch<AvailableTest[]>("/student/tests").catch(() => []),
        ]);
        if (perfRes) setPerf(perfRes);
        setTests(Array.isArray(testsRes) ? testsRes : []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load dashboard.");
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [router]);

  return (
    <StudentShell>
      <div className="mx-auto max-w-6xl space-y-8">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Loading your student dashboard...
          </p>
        ) : (
          <>
            <section className="rounded-3xl bg-gradient-to-br from-[#061f40] via-[#082b50] to-[#0f4482] p-6 text-white shadow-lg sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="inline-flex items-center rounded-full border border-blue-300/30 bg-blue-400/15 px-3 py-1 text-xs font-bold text-blue-200">
                    {profileData?.profile.preparation_path ?? "EXAM PREP"}
                    {profileData?.schoolStudent
                      ? ` · ${profileData.schoolStudent.class_name} (${profileData.schoolStudent.section})`
                      : ""}
                  </span>
                  <h1 className="mt-3 text-3xl font-extrabold tracking-tight">
                    Welcome back, {profileData?.fullName}
                  </h1>
                  <p className="mt-1 text-sm text-blue-100/80">
                    Stay consistent with auto-generated practice sessions and
                    school assessments.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/practice"
                    className="rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#061f40] shadow transition hover:bg-blue-50"
                  >
                    Quick Practice →
                  </Link>
                  <Link
                    href="/onboarding"
                    className="rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
                  >
                    Change Exam / Class
                  </Link>
                </div>
              </div>
            </section>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Metric
                label="Today's Study Time"
                value={`${perf?.summary.todayStudyMinutes ?? 0} mins`}
                icon={Clock}
              />
              <Metric
                label="Overall Accuracy"
                value={`${perf?.summary.overallAccuracy ?? 0}%`}
                icon={Target}
              />
              <Metric
                label="Average Score"
                value={`${perf?.summary.averagePercentage ?? 0}%`}
                icon={BarChart3}
              />
              <Metric
                label="Completed Sessions"
                value={String(perf?.summary.submittedAttempts ?? 0)}
                icon={CheckCircle2}
              />
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              <QuickCard
                title="Browse Syllabus"
                desc="Explore subjects, chapters, and topics for your selected exam."
                href="/learn"
                cta="Open Syllabus"
                icon={BookOpen}
              />
              <QuickCard
                title="Topic Practice"
                desc="Practice questions topic-by-topic with hints and solutions."
                href="/practice"
                cta="Start Practice"
                icon={PenTool}
              />
              <QuickCard
                title="Mock & School Tests"
                desc="Attempt timed tests assigned by your school or platform."
                href="/tests"
                cta="View Tests"
                icon={ClipboardList}
              />
            </div>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">
                  Available &amp; Assigned Tests
                </h2>
                <Link
                  href="/tests"
                  className="text-sm font-semibold text-blue-700 hover:underline"
                >
                  View all →
                </Link>
              </div>
              {tests.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No tests assigned yet. Try topic-based practice in the
                  meantime!
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {tests.slice(0, 4).map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 p-4"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">{t.name}</p>
                        <p className="text-xs text-slate-500">
                          {t.test_type} · {t.total_questions} Qs ·{" "}
                          {t.duration_minutes} mins
                        </p>
                      </div>
                      <Link
                        href={`/tests/${t.id}`}
                        className="rounded-lg bg-[#061f40] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-900"
                      >
                        {t.latestAttempt?.status === "SUBMITTED"
                          ? "Retake"
                          : "Start Test"}
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </StudentShell>
  );
}

function Metric({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
        <Icon size={18} className="text-blue-600" />
      </div>
      <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
    </div>
  );
}

function QuickCard({
  title,
  desc,
  href,
  cta,
  icon: Icon,
}: {
  title: string;
  desc: string;
  href: string;
  cta: string;
  icon: React.ComponentType<{ size?: number }>;
}) {
  return (
    <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div>
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
          <Icon size={22} />
        </div>
        <h3 className="mt-4 text-lg font-bold text-slate-900">{title}</h3>
        <p className="mt-2 text-sm text-slate-500">{desc}</p>
      </div>
      <Link
        href={href}
        className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline"
      >
        {cta}
        <ArrowRight size={15} />
      </Link>
    </section>
  );
}
