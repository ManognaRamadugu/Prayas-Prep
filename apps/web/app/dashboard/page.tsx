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
  Trophy,
  X,
  Award,
  Flame,
  Crown,
  Lock,
  Sparkles,
  BookMarked,
} from "lucide-react";
import StudentShell from "@/components/StudentShell";
import SubscriptionModal from "@/components/SubscriptionModal";
import { apiFetch } from "@/lib/api";

type DemoResultBanner = {
  examCode: string;
  summary: {
    totalQuestions: number;
    attempted: number;
    correct: number;
    incorrect: number;
    skipped: number;
    totalScore: number;
    maxScore: number;
    percentage: number;
  };
  review: Array<{
    questionId: string;
    questionText: string;
    isCorrect: boolean | null;
    marksAwarded: number;
    correctOptionText: string | null;
    correctAnswerText: string | null;
    explanation: string | null;
  }>;
};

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
  access?: {
    hasFullAccess: boolean;
    accessType: "SCHOOL" | "DEV_FREE" | "SUBSCRIBED" | "DEMO_ONLY";
    demoTestsUsed: number;
    demoTestsLimit: number;
    demoTestsRemaining: number;
    subscriptionStatus: string;
    planCode: string | null;
  };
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
  const [walletSummary, setWalletSummary] = useState<{
    totalBadgesEarned: number;
    totalBadgesAvailable: number;
    availableCoupons: number;
    streakDays: number;
  } | null>(null);
  const [demoResult, setDemoResult] = useState<DemoResultBanner | null>(null);
  const [showDemoSolutions, setShowDemoSolutions] = useState(false);
  const [showSubModal, setShowSubModal] = useState(false);
  const [subReason, setSubReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadDashboard() {
    try {
      const prof = await apiFetch<ProfileData>("/student/profile");
      if (!prof.profile?.onboarding_completed) {
        router.replace("/onboarding");
        return;
      }
      setProfileData(prof);

      if (prof.access && !prof.access.hasFullAccess) {
        if (prof.access.demoTestsRemaining <= 0) {
          setSubReason(
            "You have completed all 3 free demo tests (15 questions each). Subscribe to unlock full syllabus, unlimited practice, and mock tests."
          );
          setShowSubModal(true);
        }
        return;
      }

      const [perfRes, testsRes] = await Promise.all([
        apiFetch<PerformanceData>("/student/performance").catch(() => null),
        apiFetch<AvailableTest[]>("/student/tests").catch(() => []),
      ]);
      if (perfRes) setPerf(perfRes);
      setTests(Array.isArray(testsRes) ? testsRes : []);

      if (!prof.schoolStudent) {
        const wRes = await apiFetch<{ overview: any }>("/rewards/wallet").catch(
          () => null
        );
        if (wRes?.overview) setWalletSummary(wRes.overview);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load dashboard.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    try {
      const raw = localStorage.getItem("prayas_demo_result");
      if (raw) {
        setDemoResult(JSON.parse(raw) as DemoResultBanner);
      }
    } catch {
      // ignore storage errors
    }

    void loadDashboard();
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
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full border border-blue-300/30 bg-blue-400/15 px-3 py-1 text-xs font-bold text-blue-200">
                      {profileData?.profile.preparation_path ?? "EXAM PREP"}
                      {profileData?.schoolStudent
                        ? ` · ${profileData.schoolStudent.class_name} (${profileData.schoolStudent.section})`
                        : " · Individual Learner"}
                    </span>
                    {profileData?.access?.accessType === "DEV_FREE" && (
                      <span className="inline-flex items-center rounded-full border border-emerald-300/40 bg-emerald-400/20 px-3 py-1 text-xs font-bold text-emerald-200">
                        Free Developer Account
                      </span>
                    )}
                    {profileData?.access?.accessType === "SUBSCRIBED" && (
                      <span className="inline-flex items-center rounded-full border border-sky-300/40 bg-sky-400/20 px-3 py-1 text-xs font-bold text-sky-100">
                        Active Subscription
                      </span>
                    )}
                    {profileData?.access && !profileData.access.hasFullAccess && (
                      <span className="inline-flex items-center rounded-full border border-blue-300/40 bg-blue-400/20 px-3 py-1 text-xs font-bold text-blue-100">
                        Demo Access ({profileData.access.demoTestsRemaining}/
                        {profileData.access.demoTestsLimit} left)
                      </span>
                    )}
                  </div>
                  <h1 className="mt-3 text-3xl font-extrabold tracking-tight">
                    Welcome back, {profileData?.fullName}
                  </h1>
                  <p className="mt-1 text-sm text-blue-100/80">
                    {profileData?.schoolStudent
                      ? "Stay consistent with auto-generated practice sessions and school assessments."
                      : profileData?.access?.hasFullAccess
                      ? "Stay consistent with auto-generated practice sessions and platform mock tests."
                      : "Try up to 3 demo tests (15 questions each) or subscribe anytime to unlock full access."}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {profileData?.access && !profileData.access.hasFullAccess ? (
                    <>
                      <Link
                        href="/demo-test"
                        className="rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#061f40] shadow transition hover:bg-blue-50"
                      >
                        Demo Tests ({profileData.access.demoTestsRemaining} left) →
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setSubReason("");
                          setShowSubModal(true);
                        }}
                        className="rounded-xl border border-blue-300/40 bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow transition hover:bg-blue-500"
                      >
                        Subscribe Now
                      </button>
                    </>
                  ) : (
                    <Link
                      href="/practice"
                      className="rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#061f40] shadow transition hover:bg-blue-50"
                    >
                      Quick Practice →
                    </Link>
                  )}
                  <Link
                    href="/onboarding"
                    className="rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
                  >
                    Change Exam / Class
                  </Link>
                </div>
              </div>
            </section>

            {demoResult && (
              <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white">
                      <Trophy size={22} />
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                        {demoResult.examCode} Demo Test Result Unlocked
                      </p>
                      <h2 className="text-xl font-extrabold text-slate-900">
                        Score: {demoResult.summary.totalScore} /{" "}
                        {demoResult.summary.maxScore} (
                        {demoResult.summary.percentage}%)
                      </h2>
                      <p className="text-xs text-slate-600">
                        {demoResult.summary.correct} Correct ·{" "}
                        {demoResult.summary.incorrect} Incorrect ·{" "}
                        {demoResult.summary.skipped} Skipped
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowDemoSolutions((s) => !s)}
                      className="rounded-xl border border-emerald-300 bg-white px-4 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50"
                    >
                      {showDemoSolutions ? "Hide Solutions" : "View Solutions"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        localStorage.removeItem("prayas_demo_result");
                        setDemoResult(null);
                      }}
                      className="rounded-xl p-2 text-slate-500 hover:bg-white hover:text-slate-800"
                      aria-label="Dismiss demo result"
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>

                {showDemoSolutions && (
                  <div className="space-y-2.5 border-t border-emerald-200/80 pt-4">
                    {demoResult.review.map((r, idx) => (
                      <div
                        key={r.questionId}
                        className="rounded-xl border border-emerald-200/70 bg-white p-4 text-sm"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold text-slate-900">
                            Q{idx + 1}. {r.questionText}
                          </p>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              r.isCorrect === true
                                ? "bg-emerald-100 text-emerald-800"
                                : r.isCorrect === false
                                ? "bg-red-100 text-red-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {r.isCorrect === true
                              ? "Correct"
                              : r.isCorrect === false
                              ? "Incorrect"
                              : "Skipped"}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-emerald-700">
                          Answer: {r.correctOptionText ?? r.correctAnswerText ?? "—"}
                        </p>
                        {r.explanation && (
                          <p className="mt-1 text-xs text-slate-600">
                            {r.explanation}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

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

            {!profileData?.schoolStudent && walletSummary && (
              <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 via-white to-blue-50 p-5 shadow-sm">
                <div className="flex flex-wrap items-center gap-5">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500 text-white shadow">
                    <Award size={22} />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                      Achievements &amp; Badges
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-800">
                      {walletSummary.totalBadgesEarned} /{" "}
                      {walletSummary.totalBadgesAvailable} Badges Earned
                      {walletSummary.availableCoupons > 0
                        ? ` · ${walletSummary.availableCoupons} Reward Coupons`
                        : ""}{" "}
                      ·{" "}
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        <Flame size={14} /> {walletSummary.streakDays}-Day Streak
                      </span>
                    </p>
                  </div>
                </div>
                <Link
                  href="/rewards"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#061f40] px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-900"
                >
                  View Badges <ArrowRight size={14} />
                </Link>
              </section>
            )}

            {profileData?.access && !profileData.access.hasFullAccess && (
              <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 via-white to-blue-50 p-5 shadow-sm">
                <div className="flex items-center gap-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500 text-white shadow">
                    <Sparkles size={22} />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                      Demo Access · {profileData.access.demoTestsUsed} /{" "}
                      {profileData.access.demoTestsLimit} Completed (15 Qs Each)
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-800">
                      {profileData.access.demoTestsRemaining > 0
                        ? `You have ${profileData.access.demoTestsRemaining} free demo test(s) remaining. Subscribe anytime to unlock everything.`
                        : "You have used all 3 demo tests. Subscribe now to unlock full syllabus, practice & mock tests."}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {profileData.access.demoTestsRemaining > 0 && (
                    <Link
                      href="/demo-test"
                      className="rounded-xl bg-[#061f40] px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-900"
                    >
                      Start Demo Test
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSubReason("");
                      setShowSubModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700"
                  >
                    <Crown size={14} /> Subscribe to Unlock All
                  </button>
                </div>
              </section>
            )}

            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              <QuickCard
                title="Browse Syllabus"
                desc="Explore subjects, chapters, and topics for your selected exam."
                href="/learn"
                cta="Open Syllabus"
                icon={BookOpen}
                locked={Boolean(
                  profileData?.access && !profileData.access.hasFullAccess
                )}
                onUnlock={() => {
                  setSubReason("Subscribe to unlock full syllabus access.");
                  setShowSubModal(true);
                }}
              />
              <QuickCard
                title="Topic Practice"
                desc="Practice questions topic-by-topic with hints and solutions."
                href="/practice"
                cta="Start Practice"
                icon={PenTool}
                locked={Boolean(
                  profileData?.access && !profileData.access.hasFullAccess
                )}
                onUnlock={() => {
                  setSubReason("Subscribe to unlock unlimited topic practice.");
                  setShowSubModal(true);
                }}
              />
              <QuickCard
                title="Previous Year Qs"
                desc="Solve past exam questions by Year/Paper or Subject → Chapter → Topic."
                href="/pyq"
                cta="Practice PYQs"
                icon={BookMarked}
                locked={Boolean(
                  profileData?.access && !profileData.access.hasFullAccess
                )}
                onUnlock={() => {
                  setSubReason("Subscribe to unlock Previous Year Questions (PYQs).");
                  setShowSubModal(true);
                }}
              />
              <QuickCard
                title={
                  profileData?.schoolStudent
                    ? "School & Assigned Tests"
                    : "Platform Mock Tests"
                }
                desc={
                  profileData?.schoolStudent
                    ? "Attempt timed tests assigned by your school."
                    : "Attempt timed mock and chapter tests for your exam."
                }
                href="/tests"
                cta="View Tests"
                icon={ClipboardList}
                locked={Boolean(
                  profileData?.access && !profileData.access.hasFullAccess
                )}
                onUnlock={() => {
                  setSubReason("Subscribe to unlock full platform mock tests.");
                  setShowSubModal(true);
                }}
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

      <SubscriptionModal
        open={showSubModal}
        onClose={() => setShowSubModal(false)}
        reason={subReason}
        onUpdated={() => void loadDashboard()}
      />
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
  locked = false,
  onUnlock,
}: {
  title: string;
  desc: string;
  href: string;
  cta: string;
  icon: React.ComponentType<{ size?: number }>;
  locked?: boolean;
  onUnlock?: () => void;
}) {
  return (
    <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div>
        <div className="flex items-center justify-between">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <Icon size={22} />
          </div>
          {locked && (
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-700">
              <Lock size={11} /> Subscription
            </span>
          )}
        </div>
        <h3 className="mt-4 text-lg font-bold text-slate-900">{title}</h3>
        <p className="mt-2 text-sm text-slate-500">{desc}</p>
      </div>
      {locked ? (
        <button
          type="button"
          onClick={onUnlock}
          className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline"
        >
          Unlock with Subscription
          <ArrowRight size={15} />
        </button>
      ) : (
        <Link
          href={href}
          className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline"
        >
          {cta}
          <ArrowRight size={15} />
        </Link>
      )}
    </section>
  );
}
