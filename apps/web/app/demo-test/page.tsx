"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Crown,
  GraduationCap,
  HelpCircle,
  Lock,
  Sparkles,
  Trophy,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { API_BASE_URL, apiFetch } from "@/lib/api";
import SubscriptionModal from "@/components/SubscriptionModal";

type CatalogResponse = {
  exams: Array<{ id: string; name: string; code: string; description: string | null }>;
  grades: Array<{ id: string; name: string; code: string; sequence: number }>;
  curricula: Array<{ id: string; exam_id: string; name: string }>;
  curriculumGrades: Array<{ curriculum_id: string; grade_id: string }>;
};

type DemoQuestion = {
  questionOrder: number;
  questionId: string;
  questionText: string;
  questionType: string;
  difficulty: string;
  marks: number;
  negativeMarks: number;
  hint: string | null;
  options: Array<{ id: string; optionText: string; optionOrder: number }>;
};

type DemoEvaluation = {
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

type StudentAccess = {
  hasFullAccess: boolean;
  accessType: "SCHOOL" | "DEV_FREE" | "SUBSCRIBED" | "DEMO_ONLY";
  demoTestsUsed: number;
  demoTestsLimit: number;
  demoTestsRemaining: number;
};

export default function DemoTestFunnelPage() {
  const router = useRouter();

  const [step, setStep] = useState<
    "SELECT" | "TEST" | "REGISTER" | "RESULT" | "VERIFY"
  >("SELECT");
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [access, setAccess] = useState<StudentAccess | null>(null);

  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [selectedExam, setSelectedExam] = useState("JEE");
  const [selectedGradeId, setSelectedGradeId] = useState("");

  const [questions, setQuestions] = useState<DemoQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<
    Record<string, { selectedOptionId?: string; answerText?: string }>
  >({});
  const [showHint, setShowHint] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(900);

  // Registration step fields
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [evaluation, setEvaluation] = useState<DemoEvaluation | null>(null);
  const [showSubModal, setShowSubModal] = useState(false);
  const [subReason, setSubReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function refreshProfileAndCatalog() {
    const params = new URLSearchParams(window.location.search);
    const examParam = params.get("exam")?.toUpperCase();

    try {
      const catRes = await fetch(`${API_BASE_URL}/student/public-demo/catalog`, {
        cache: "no-store",
      });
      if (!catRes.ok) throw new Error("Unable to load demo test options.");
      const data = (await catRes.json()) as CatalogResponse;
      setCatalog(data);

      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.access_token) {
        const roleRes = await apiFetch<{ roles?: string[] }>(
          "/student/ensure-b2c-role",
          { method: "POST" }
        ).catch(() => null);

        if (roleRes?.roles?.includes("STUDENT")) {
          setIsLoggedIn(true);
          const prof = await apiFetch<any>("/student/profile").catch(() => null);
          if (prof?.access) {
            setAccess(prof.access);
            if (!prof.access.hasFullAccess && prof.access.demoTestsRemaining <= 0) {
              setSubReason(
                "You have completed all 3 free demo tests (15 questions each). Subscribe to unlock unlimited practice, full mock tests, and analytics."
              );
              setShowSubModal(true);
            }
          }
          if (prof?.profile?.preparation_path) {
            setSelectedExam(prof.profile.preparation_path);
          } else if (
            examParam &&
            data.exams.some((e) => e.code.toUpperCase() === examParam)
          ) {
            setSelectedExam(examParam);
          } else if (data.exams[0]) {
            setSelectedExam(data.exams[0].code);
          }
          if (prof?.profile?.grade_id) {
            setSelectedGradeId(prof.profile.grade_id);
          }
        } else {
          // Non-student sessions (e.g., Super Admin / School Admin previewing the landing demo)
          setIsLoggedIn(false);
          setAccess(null);
          if (
            examParam &&
            data.exams.some((e) => e.code.toUpperCase() === examParam)
          ) {
            setSelectedExam(examParam);
          } else if (data.exams[0]) {
            setSelectedExam(data.exams[0].code);
          }
        }
      } else if (
        examParam &&
        data.exams.some((e) => e.code.toUpperCase() === examParam)
      ) {
        setSelectedExam(examParam);
      } else if (data.exams[0]) {
        setSelectedExam(data.exams[0].code);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load demo catalog."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshProfileAndCatalog();
  }, []);

  const availableGrades = useMemo(() => {
    if (!catalog) return [];
    const examObj = catalog.exams.find(
      (e) => e.code.toUpperCase() === selectedExam.toUpperCase()
    );
    const curr = examObj
      ? catalog.curricula.find((c) => c.exam_id === examObj.id)
      : null;

    if (curr) {
      const mappedIds = new Set(
        catalog.curriculumGrades
          .filter((cg) => cg.curriculum_id === curr.id)
          .map((cg) => cg.grade_id)
      );
      if (mappedIds.size > 0) {
        return catalog.grades.filter((g) => mappedIds.has(g.id));
      }
    }

    if (selectedExam.toUpperCase() === "FOUNDATION") {
      return catalog.grades.filter((g) => g.sequence >= 6 && g.sequence <= 12);
    }
    return catalog.grades.filter((g) => g.sequence === 11 || g.sequence === 12);
  }, [catalog, selectedExam]);

  useEffect(() => {
    if (
      availableGrades.length > 0 &&
      !availableGrades.some((g) => g.id === selectedGradeId)
    ) {
      setSelectedGradeId(availableGrades[0].id);
    }
  }, [availableGrades, selectedGradeId]);

  useEffect(() => {
    if (step !== "TEST") return;
    if (secondsLeft <= 0) {
      void finishDemoStep();
      return;
    }
    const timer = setInterval(() => {
      setSecondsLeft((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [step, secondsLeft]);

  async function handleStartDemo() {
    if (!selectedExam || !selectedGradeId) {
      setError("Please select your exam goal and grade.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      if (isLoggedIn) {
        if (access && !access.hasFullAccess && access.demoTestsRemaining <= 0) {
          setSubReason(
            "You have completed all 3 free demo tests. Subscribe to unlock full access."
          );
          setShowSubModal(true);
          return;
        }

        const payload = await apiFetch<{
          questions: DemoQuestion[];
          access: StudentAccess;
        }>("/student/demo-test/start", {
          method: "POST",
          body: JSON.stringify({
            examCode: selectedExam,
            gradeId: selectedGradeId,
            limit: 15,
          }),
        });

        setAccess(payload.access);
        const qs = Array.isArray(payload.questions) ? payload.questions : [];
        setQuestions(qs);
        setAnswers({});
        setIndex(0);
        setShowHint(false);
        setSecondsLeft(Math.max(300, qs.length * 60));
        setStep("TEST");
        return;
      }

      // Anonymous visitor (Demo #1 before registration)
      const anonCount = Number(
        localStorage.getItem("prayas_anon_demo_count") || "0"
      );
      if (anonCount >= 3) {
        setSubReason(
          "You have used all 3 free demo tests. Register and subscribe to unlock full access."
        );
        setShowSubModal(true);
        return;
      }

      const res = await fetch(`${API_BASE_URL}/student/public-demo/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          examCode: selectedExam,
          gradeId: selectedGradeId,
          limit: 15,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.message || "Unable to start demo test.");
      }

      const qs: DemoQuestion[] = Array.isArray(payload.questions)
        ? payload.questions
        : [];
      setQuestions(qs);
      setAnswers({});
      setIndex(0);
      setShowHint(false);
      setSecondsLeft(Math.max(300, qs.length * 60));

      if (qs.length === 0) {
        setStep("REGISTER");
      } else {
        setStep("TEST");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to start demo test.";
      if (msg.includes("DEMO_LIMIT_REACHED") || msg.includes("3 demo")) {
        setSubReason(msg.replace("DEMO_LIMIT_REACHED:", "").trim());
        setShowSubModal(true);
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  }

  async function finishDemoStep() {
    if (!isLoggedIn) {
      const anonCount = Number(
        localStorage.getItem("prayas_anon_demo_count") || "0"
      );
      localStorage.setItem("prayas_anon_demo_count", String(anonCount + 1));
      setStep("REGISTER");
      return;
    }

    // Logged-in learner finishing Demo #2 or #3 (or #1 if signed in directly)
    setBusy(true);
    setError("");
    try {
      const evalRes = await apiFetch<DemoEvaluation>(
        "/student/demo-test/evaluate",
        {
          method: "POST",
          body: JSON.stringify({
            answers: questions.map((q) => ({
              questionId: q.questionId,
              selectedOptionId: answers[q.questionId]?.selectedOptionId,
              answerText: answers[q.questionId]?.answerText,
            })),
          }),
        }
      );
      setEvaluation(evalRes);
      setStep("RESULT");

      // Refresh access count; if 3rd demo just finished, open Subscription Pop-up
      const prof = await apiFetch<any>("/student/profile").catch(() => null);
      if (prof?.access) {
        setAccess(prof.access);
        if (!prof.access.hasFullAccess && prof.access.demoTestsRemaining <= 0) {
          setSubReason(
            "You have completed all 3 free demo tests! Subscribe to unlock full syllabus, unlimited practice, and mock tests."
          );
          setShowSubModal(true);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to evaluate demo.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterAndUnlock(e: FormEvent) {
    e.preventDefault();
    setError("");

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPhone = phone.trim();

    if (!trimmedName || !trimmedEmail) {
      setError("Name and email address are required.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setBusy(true);
    try {
      // 1. Evaluate Demo #1 answers if questions were attempted
      if (questions.length > 0) {
        const evalRes = await fetch(
          `${API_BASE_URL}/student/public-demo/evaluate`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              answers: questions.map((q) => ({
                questionId: q.questionId,
                selectedOptionId: answers[q.questionId]?.selectedOptionId,
                answerText: answers[q.questionId]?.answerText,
              })),
            }),
          }
        );
        if (evalRes.ok) {
          const evalData = (await evalRes.json()) as DemoEvaluation;
          setEvaluation(evalData);
          localStorage.setItem(
            "prayas_demo_result",
            JSON.stringify({
              examCode: selectedExam,
              gradeId: selectedGradeId,
              ...evalData,
            })
          );
        }
      }

      // 2. Register student account via Supabase Auth
      const supabase = createClient();
      const onboardingPath = `/onboarding?exam=${encodeURIComponent(
        selectedExam
      )}&gradeId=${encodeURIComponent(selectedGradeId)}${
        questions.length > 0 ? "&demo=1" : ""
      }`;

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/confirm?next=${encodeURIComponent(
            onboardingPath
          )}`,
          data: {
            full_name: trimmedName,
            signup_channel: "B2C_STUDENT",
            ...(trimmedPhone ? { phone: trimmedPhone } : {}),
          },
        },
      });

      if (signUpError) {
        setError(signUpError.message);
        return;
      }

      // 3. If immediate session, assign role, mark Demo #1 used, save Exam + Grade, go to Home Page
      if (data.session) {
        await apiFetch("/student/ensure-b2c-role", { method: "POST" }).catch(
          () => null
        );
        await apiFetch("/student/onboarding", {
          method: "PATCH",
          body: JSON.stringify({
            preparation_path: selectedExam,
            grade_id: selectedGradeId,
            demoCompleted: questions.length > 0,
          }),
        }).catch(() => null);

        if (trimmedPhone) {
          await apiFetch("/account/profile", {
            method: "PATCH",
            body: JSON.stringify({
              fullName: trimmedName,
              phone: trimmedPhone,
            }),
          }).catch(() => null);
        }

        router.replace("/dashboard");
        router.refresh();
        return;
      }

      setStep("VERIFY");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to complete registration. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  const currentQuestion = questions[index] ?? null;
  const attemptedCount = Object.values(answers).filter(
    (a) => Boolean(a.selectedOptionId || a.answerText?.trim())
  ).length;
  const selectedGradeObj = availableGrades.find(
    (g) => g.id === selectedGradeId
  );

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#073568] text-white">
              <GraduationCap size={20} />
            </div>
            <span className="text-lg font-black tracking-tight text-[#073568]">
              PRAYAS PREP
            </span>
          </Link>

          <div className="flex items-center gap-3 text-xs font-semibold">
            {isLoggedIn ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSubReason("");
                    setShowSubModal(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 font-bold text-[#073568] hover:bg-blue-100"
                >
                  <Crown size={14} /> Subscribe
                </button>
                <Link
                  href="/dashboard"
                  className="text-slate-600 hover:text-blue-700"
                >
                  Home Page
                </Link>
              </>
            ) : (
              <Link href="/login" className="text-slate-600 hover:text-blue-700">
                Already registered? Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        {!isLoggedIn && (
          <div className="mb-8 flex items-center justify-center gap-2 text-xs font-bold">
            {[
              { id: "SELECT", label: "1. Select Grade & Exam" },
              { id: "TEST", label: "2. 15-Question Demo Test" },
              { id: "REGISTER", label: "3. Register & Enter Home" },
            ].map((s, idx) => {
              const active =
                step === s.id || (step === "VERIFY" && s.id === "REGISTER");
              return (
                <div key={s.id} className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-3 py-1.5 ${
                      active
                        ? "bg-[#073568] text-white"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {s.label}
                  </span>
                  {idx < 2 && <span className="text-slate-300">→</span>}
                </div>
              );
            })}
          </div>
        )}

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 shadow-sm">
            Loading exams and grades...
          </div>
        ) : step === "SELECT" ? (
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10 space-y-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                  <Sparkles size={13} /> Free Demo Tests (15 Questions Each)
                </p>
                <h1 className="mt-3 text-3xl font-extrabold text-slate-900">
                  Start Your Demo Test
                </h1>
                <p className="mt-2 text-sm text-slate-500">
                  Try up to 3 demo tests with 15 real grade-matched questions
                  each. Subscribe anytime after 1, 2, or 3 demo tests to unlock
                  the full platform.
                </p>
              </div>

              {isLoggedIn && access && !access.hasFullAccess && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs">
                  <p className="font-bold text-amber-900">
                    Demo Allowance Remaining
                  </p>
                  <p className="mt-0.5 text-amber-800">
                    {access.demoTestsRemaining} of {access.demoTestsLimit} demo
                    tests left
                  </p>
                </div>
              )}
            </div>

            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                1. Choose Target Exam
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {(catalog?.exams ?? []).map((exam) => {
                  const active =
                    selectedExam.toUpperCase() === exam.code.toUpperCase();
                  return (
                    <button
                      key={exam.id}
                      type="button"
                      onClick={() => setSelectedExam(exam.code)}
                      className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                        active
                          ? "border-blue-600 bg-blue-50/70 ring-2 ring-blue-100"
                          : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <div>
                        <p className="font-bold text-slate-900">{exam.name}</p>
                        <p className="text-xs text-slate-500">{exam.code}</p>
                      </div>
                      {active && (
                        <CheckCircle2 size={20} className="text-blue-600" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                2. Select Your Class / Grade
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {availableGrades.map((grade) => {
                  const active = selectedGradeId === grade.id;
                  return (
                    <button
                      key={grade.id}
                      type="button"
                      onClick={() => setSelectedGradeId(grade.id)}
                      className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                        active
                          ? "border-blue-600 bg-[#073568] text-white shadow-sm"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {grade.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-6">
              <Link
                href={isLoggedIn ? "/dashboard" : "/"}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft size={16} /> Back
              </Link>
              <div className="flex flex-wrap gap-3">
                {isLoggedIn && access && !access.hasFullAccess && (
                  <button
                    type="button"
                    onClick={() => {
                      setSubReason("");
                      setShowSubModal(true);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-sm font-bold text-amber-900 hover:bg-amber-100"
                  >
                    <Crown size={16} /> Subscribe Now
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy || !selectedGradeId}
                  onClick={() => void handleStartDemo()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#073568] px-6 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-blue-900 disabled:opacity-50"
                >
                  {busy ? "Preparing 15 Questions..." : "Start 15-Question Demo Test"}
                  <ArrowRight size={17} />
                </button>
              </div>
            </div>
          </section>
        ) : step === "TEST" && currentQuestion ? (
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-bold uppercase text-blue-700">
                  {selectedExam} · {selectedGradeObj?.name ?? ""} DEMO TEST
                </p>
                <h2 className="text-lg font-bold text-slate-900">
                  Question {index + 1} of {questions.length}
                </h2>
              </div>

              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-3.5 py-2 text-sm font-bold text-amber-800">
                  <Clock size={15} />
                  {Math.floor(secondsLeft / 60)}:
                  {String(secondsLeft % 60).padStart(2, "0")}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void finishDemoStep()}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  Finish Demo ({attemptedCount}/{questions.length})
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {questions.map((q, i) => {
                const answered = Boolean(
                  answers[q.questionId]?.selectedOptionId ||
                    answers[q.questionId]?.answerText?.trim()
                );
                return (
                  <button
                    key={q.questionId}
                    type="button"
                    onClick={() => {
                      setIndex(i);
                      setShowHint(false);
                    }}
                    className={`h-8 w-8 rounded-lg text-xs font-bold ${
                      i === index
                        ? "bg-[#073568] text-white"
                        : answered
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  {currentQuestion.difficulty} · +{currentQuestion.marks} / -
                  {currentQuestion.negativeMarks} marks
                </span>
                {currentQuestion.hint && (
                  <button
                    type="button"
                    onClick={() => setShowHint((h) => !h)}
                    className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                  >
                    <HelpCircle size={14} />{" "}
                    {showHint ? "Hide Hint" : "Show Hint"}
                  </button>
                )}
              </div>

              {showHint && currentQuestion.hint && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <strong>Hint:</strong> {currentQuestion.hint}
                </div>
              )}

              <p className="text-base font-semibold leading-7 text-slate-900">
                {currentQuestion.questionText}
              </p>

              {currentQuestion.questionType === "NUMERICAL" ? (
                <input
                  value={answers[currentQuestion.questionId]?.answerText ?? ""}
                  onChange={(e) =>
                    setAnswers((prev) => ({
                      ...prev,
                      [currentQuestion.questionId]: {
                        answerText: e.target.value,
                      },
                    }))
                  }
                  placeholder="Enter numerical answer..."
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-600"
                />
              ) : (
                <div className="space-y-2.5">
                  {currentQuestion.options.map((opt, idx) => {
                    const picked =
                      answers[currentQuestion.questionId]?.selectedOptionId ===
                      opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [currentQuestion.questionId]: {
                              selectedOptionId: opt.id,
                            },
                          }))
                        }
                        className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left text-sm transition ${
                          picked
                            ? "border-blue-600 bg-blue-50 font-semibold text-blue-950"
                            : "border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                            picked
                              ? "bg-blue-600 text-white"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span>{opt.optionText}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => {
                  setIndex((i) => i - 1);
                  setShowHint(false);
                }}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold disabled:opacity-40"
              >
                Previous
              </button>

              {index < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setIndex((i) => i + 1);
                    setShowHint(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#073568] px-5 py-2 text-sm font-semibold text-white hover:bg-blue-900"
                >
                  Next Question <ArrowRight size={15} />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void finishDemoStep()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700"
                >
                  {isLoggedIn
                    ? "Submit Demo Test"
                    : "Submit & Register to Unlock"}{" "}
                  <ArrowRight size={15} />
                </button>
              )}
            </div>
          </section>
        ) : step === "REGISTER" ? (
          <section className="grid overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm md:grid-cols-5">
            <div className="flex flex-col justify-between bg-[#073568] p-7 text-white md:col-span-2">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-blue-100">
                  <Lock size={13} />
                  {questions.length > 0 ? "Score Ready to Unlock" : "Setup Ready"}
                </div>
                <h2 className="mt-4 text-2xl font-extrabold">
                  {questions.length > 0
                    ? `You answered ${attemptedCount} of ${questions.length} questions!`
                    : `Ready for ${selectedExam} (${selectedGradeObj?.name ?? ""})`}
                </h2>
                <p className="mt-3 text-sm leading-6 text-blue-100/80">
                  Register in seconds to unlock your instant demo score,
                  step-by-step solutions, and enter your personal Home Page (plus
                  2 more free demo tests or subscribe anytime!).
                </p>
              </div>

              <div className="mt-8 rounded-2xl border border-white/15 bg-white/10 p-4 text-xs text-blue-100">
                <p className="font-bold text-white">Selected Goal</p>
                <p className="mt-1">
                  {selectedExam} · {selectedGradeObj?.name ?? ""}
                </p>
              </div>
            </div>

            <form
              onSubmit={handleRegisterAndUnlock}
              className="space-y-4 p-7 md:col-span-3 sm:p-9"
            >
              <h3 className="text-xl font-bold text-slate-900">
                Complete Registration to Enter Home Page
              </h3>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                  Full Name *
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                  Phone Number{" "}
                  <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 ..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                  Create Password *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 pr-16 text-sm outline-none focus:border-blue-600 focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 right-3 text-xs font-semibold text-blue-700"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#073568] px-5 py-3 text-sm font-bold text-white shadow-md transition hover:bg-blue-900 disabled:opacity-50"
              >
                {busy
                  ? "Creating Account & Unlocking..."
                  : "Register & Go to Home Page"}
                <ArrowRight size={16} />
              </button>
            </form>
          </section>
        ) : step === "RESULT" && evaluation ? (
          <section className="space-y-6 rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-blue-50 p-5">
              <div className="flex items-center gap-3">
                <Trophy className="text-blue-700" size={28} />
                <div>
                  <p className="text-xs font-bold uppercase text-blue-700">
                    Demo Test Complete
                  </p>
                  <p className="text-2xl font-black text-slate-900">
                    {evaluation.summary.totalScore} /{" "}
                    {evaluation.summary.maxScore} (
                    {evaluation.summary.percentage}%)
                  </p>
                  <p className="text-xs text-slate-600">
                    {evaluation.summary.correct} Correct ·{" "}
                    {evaluation.summary.incorrect} Incorrect ·{" "}
                    {evaluation.summary.skipped} Skipped
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {access && !access.hasFullAccess && (
                  <button
                    type="button"
                    onClick={() => {
                      setSubReason("");
                      setShowSubModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700"
                  >
                    <Crown size={14} /> Subscribe Now
                  </button>
                )}
                {access &&
                  (access.hasFullAccess || access.demoTestsRemaining > 0) && (
                    <button
                      type="button"
                      onClick={() => setStep("SELECT")}
                      className="rounded-xl bg-[#073568] px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-900"
                    >
                      Take Another Demo ({access.demoTestsRemaining} left)
                    </button>
                  )}
                <Link
                  href="/dashboard"
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Go to Home Page
                </Link>
              </div>
            </div>

            <div className="space-y-3">
              {evaluation.review.map((r, i) => (
                <div
                  key={r.questionId}
                  className="rounded-xl border border-slate-200 p-4 text-sm"
                >
                  <p className="font-semibold text-slate-900">
                    Q{i + 1}. {r.questionText}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-emerald-700">
                    Correct Answer:{" "}
                    {r.correctOptionText ?? r.correctAnswerText ?? "—"}
                  </p>
                  {r.explanation && (
                    <p className="mt-1.5 text-xs text-slate-600">
                      {r.explanation}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        ) : (
          <section className="space-y-6 rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase text-emerald-700">
                  Account Created
                </p>
                <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
                  Confirm your email to open your Home Page
                </h2>
                <p className="mt-2 text-sm text-slate-600">
                  We sent a verification link to <strong>{email}</strong>. Once
                  confirmed, you&apos;ll land directly in your {selectedExam} (
                  {selectedGradeObj?.name ?? ""}) workspace.
                </p>
              </div>
              <Link
                href="/login"
                className="rounded-xl bg-[#073568] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-900"
              >
                Go to Sign In
              </Link>
            </div>

            {evaluation && (
              <div className="space-y-4 border-t border-slate-100 pt-6">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-blue-50 p-5">
                  <div className="flex items-center gap-3">
                    <Trophy className="text-blue-700" size={26} />
                    <div>
                      <p className="text-xs font-bold uppercase text-blue-700">
                        Your Demo Test Score
                      </p>
                      <p className="text-2xl font-black text-slate-900">
                        {evaluation.summary.totalScore} /{" "}
                        {evaluation.summary.maxScore} (
                        {evaluation.summary.percentage}%)
                      </p>
                    </div>
                  </div>
                  <p className="text-xs font-semibold text-slate-600">
                    {evaluation.summary.correct} Correct ·{" "}
                    {evaluation.summary.incorrect} Incorrect ·{" "}
                    {evaluation.summary.skipped} Skipped
                  </p>
                </div>

                <div className="space-y-3">
                  {evaluation.review.map((r, i) => (
                    <div
                      key={r.questionId}
                      className="rounded-xl border border-slate-200 p-4 text-sm"
                    >
                      <p className="font-semibold text-slate-900">
                        Q{i + 1}. {r.questionText}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-emerald-700">
                        Correct Answer:{" "}
                        {r.correctOptionText ?? r.correctAnswerText ?? "—"}
                      </p>
                      {r.explanation && (
                        <p className="mt-1.5 text-xs text-slate-600">
                          {r.explanation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </div>

      <SubscriptionModal
        open={showSubModal}
        onClose={() => setShowSubModal(false)}
        reason={subReason}
        onUpdated={() => void refreshProfileAndCatalog()}
      />
    </main>
  );
}
