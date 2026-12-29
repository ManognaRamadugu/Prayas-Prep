"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  GraduationCap,
  CheckCircle2,
  Building2,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { apiFetch } from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false);

  async function handleSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedName || !trimmedEmail) {
      setError("Full name and email address are required.");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/confirm?next=/onboarding`,
          data: {
            full_name: trimmedName,
            signup_channel: "B2C_STUDENT",
            ...(phone.trim() ? { phone: phone.trim() } : {}),
          },
        },
      });

      if (signUpError) {
        setError(signUpError.message);
        return;
      }

      if (data.session) {
        await apiFetch("/student/ensure-b2c-role", { method: "POST" }).catch(
          () => null
        );
        router.replace("/onboarding");
        router.refresh();
        return;
      }

      setNeedsEmailConfirm(true);
    } catch {
      setError("Unable to create your account. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10 font-sans">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-xl md:grid-cols-2">
        {/* Left brand & dual-mode info */}
        <section className="relative flex flex-col justify-between overflow-hidden bg-[#101d40] p-8 text-white sm:p-11">
          <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-blue-400/10" />
          <div className="absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-indigo-400/10" />

          <div className="relative z-10">
            <Link href="/" className="inline-flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#101d40]">
                <GraduationCap size={24} />
              </div>
              <div>
                <p className="text-lg font-black tracking-tight">PRAYAS PREP</p>
                <p className="text-[10px] tracking-[0.2em] text-blue-200">
                  LEARN · PRACTICE · ACHIEVE
                </p>
              </div>
            </Link>

            <div className="mt-8 inline-flex items-center gap-1.5 rounded-full border border-blue-300/25 bg-blue-400/15 px-3 py-1 text-xs font-semibold text-blue-100">
              <Sparkles size={13} /> Free Individual Access
            </div>

            <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
              Start your exam prep today.
            </h1>

            <p className="mt-3 text-sm leading-6 text-slate-300">
              Create your free individual account to unlock structured JEE,
              NEET, EAMCET, and IIT Foundation syllabi, topic practice, and
              platform mock tests.
            </p>

            <div className="mt-6 space-y-3 text-sm text-blue-100/90">
              <p className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-emerald-300" />
                Grade-specific syllabus &amp; chapter practice
              </p>
              <p className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-emerald-300" />
                Unlimited auto-generated topic practice sessions
              </p>
              <p className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-emerald-300" />
                Timed platform mock tests &amp; detailed solutions
              </p>
            </div>
          </div>

          {/* B2B School Activation Callout */}
          <div className="relative z-10 mt-10 rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-200">
              <Building2 size={15} />
              Joining Through a School?
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-200">
              If your school administrator gave you a username and activation
              code, activate your school-linked account instead.
            </p>
            <Link
              href="/student-activation"
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-bold text-[#101d40] transition hover:bg-blue-50"
            >
              Activate School Account <ArrowRight size={14} />
            </Link>
          </div>
        </section>

        {/* Right Signup Form */}
        <section className="flex items-center justify-center p-6 sm:p-11">
          <div className="w-full max-w-sm">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-700">
              Individual Student
            </p>
            <h2 className="mt-2 text-3xl font-bold text-slate-900">
              Create free account
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Sign up in seconds and pick your target exam &amp; class next.
            </p>

            {needsEmailConfirm ? (
              <div className="mt-7 space-y-4">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
                  <h3 className="text-base font-bold text-emerald-900">
                    Check your inbox!
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-emerald-800">
                    We sent a verification link to <strong>{email}</strong>.
                    Confirm your email to jump straight into exam selection.
                  </p>
                </div>
                <Link
                  href="/login"
                  className="flex w-full items-center justify-center rounded-xl bg-[#172b59] px-4 py-3 text-sm font-semibold text-white hover:bg-[#223d79]"
                >
                  Go to Sign In
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSignup} className="mt-7 space-y-4">
                <div>
                  <label
                    htmlFor="fullName"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Full Name
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Aarav Sharma"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-600/10"
                  />
                </div>

                <div>
                  <label
                    htmlFor="email"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Email Address
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-600/10"
                  />
                </div>

                <div>
                  <label
                    htmlFor="phone"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Phone Number{" "}
                    <span className="text-xs font-normal text-slate-400">
                      (Optional)
                    </span>
                  </label>
                  <input
                    id="phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 ..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-600/10"
                  />
                </div>

                <div>
                  <label
                    htmlFor="password"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 pr-16 text-sm text-slate-900 outline-none focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-600/10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-3 text-xs font-semibold text-blue-700"
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="confirmPassword"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="confirmPassword"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-600/10"
                  />
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center rounded-xl bg-[#172b59] px-4 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-[#223d79] disabled:opacity-60"
                >
                  {loading ? "Creating account..." : "Create Free Account"}
                </button>
              </form>
            )}

            <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-semibold text-blue-700 hover:underline"
              >
                Sign in
              </Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
