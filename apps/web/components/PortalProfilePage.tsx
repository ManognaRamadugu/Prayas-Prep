"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import {
  User,
  Mail,
  Phone,
  Shield,
  KeyRound,
  Building2,
  GraduationCap,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Save,
  CreditCard,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { apiFetch } from "@/lib/api";

type AccountMe = {
  userId: string;
  email: string | null;
  roles: string[];
  fullName: string;
  phone: string;
  bio: string;
  createdAt: string | null;
  lastSignInAt: string | null;
  schoolContext?: {
    school?: {
      id: string;
      name: string;
      code: string;
      status: string;
      city?: string | null;
      state?: string | null;
      contact_email?: string | null;
      contact_phone?: string | null;
    } | null;
    subscription?: {
      plan_name: string;
      billing_cycle: string;
      status: string;
      max_students: number;
      starts_at: string;
      ends_at: string;
    } | null;
    activeStudents: number;
  } | null;
  studentContext?: {
    studentProfile?: {
      preparation_path: string | null;
      grade_id: string | null;
      onboarding_completed: boolean;
      grades?: { id: string; name: string; code: string } | null;
    } | null;
    schoolStudent?: {
      full_name: string;
      roll_number: string;
      class_name: string;
      section: string;
      status: string;
      schools?: { name: string; code: string; city?: string | null } | null;
    } | null;
  } | null;
};

export default function PortalProfilePage({
  roleLabel,
}: {
  roleLabel: "SUPER_ADMIN" | "SCHOOL_ADMIN" | "STUDENT";
}) {
  const [data, setData] = useState<AccountMe | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [bio, setBio] = useState("");

  // School Admin contact details
  const [schoolEmail, setSchoolEmail] = useState("");
  const [schoolPhone, setSchoolPhone] = useState("");
  const [schoolCity, setSchoolCity] = useState("");
  const [schoolState, setSchoolState] = useState("");

  // Password change
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadAccount() {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<AccountMe>("/account/me");
      setData(res);
      setFullName(res.fullName ?? "");
      setPhone(res.phone ?? "");
      setBio(res.bio ?? "");
      if (res.schoolContext?.school) {
        setSchoolEmail(res.schoolContext.school.contact_email ?? "");
        setSchoolPhone(res.schoolContext.school.contact_phone ?? "");
        setSchoolCity(res.schoolContext.school.city ?? "");
        setSchoolState(res.schoolContext.school.state ?? "");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load profile.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAccount();
  }, []);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setError("");
    setMessage("");
    try {
      await apiFetch("/account/profile", {
        method: "PATCH",
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          bio: bio.trim(),
          ...(roleLabel === "SCHOOL_ADMIN"
            ? {
                schoolProfile: {
                  contact_email: schoolEmail.trim(),
                  contact_phone: schoolPhone.trim(),
                  city: schoolCity.trim(),
                  state: schoolState.trim(),
                },
              }
            : {}),
        }),
      });
      setMessage("Profile updated successfully.");
      await loadAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }

    setSavingPassword(true);
    try {
      const supabase = createClient();
      const { error: pwErr } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (pwErr) throw pwErr;
      setNewPassword("");
      setConfirmPassword("");
      setMessage("Password updated successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update password."
      );
    } finally {
      setSavingPassword(false);
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const initials = (fullName || data?.email || "U")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10">
      <div>
        <p className="text-sm font-semibold text-blue-700">
          {roleLabel.replace("_", " ")} / ACCOUNT
        </p>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">My Profile</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your personal identity, contact information, and account
          security.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={17} className="shrink-0" />
          {error}
        </div>
      )}
      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          <CheckCircle2 size={17} className="shrink-0" />
          {message}
        </div>
      )}

      {loading || !data ? (
        <div className="flex items-center justify-center py-14 text-sm text-slate-500 gap-2">
          <Loader2 size={18} className="animate-spin text-blue-600" />
          Loading account profile...
        </div>
      ) : (
        <>
          {/* Identity Banner */}
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#073568] text-xl font-bold text-white shadow-sm">
                {initials}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold text-slate-900">
                    {data.fullName}
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                    <Shield size={12} /> {roleLabel.replace("_", " ")}
                  </span>
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                  <Mail size={14} /> {data.email ?? "Internal username account"}
                </p>
              </div>
            </div>

            <div className="text-xs text-slate-500 space-y-1">
              {data.createdAt && (
                <p>
                  Joined: {new Date(data.createdAt).toLocaleDateString()}
                </p>
              )}
              {data.lastSignInAt && (
                <p>
                  Last sign-in:{" "}
                  {new Date(data.lastSignInAt).toLocaleString()}
                </p>
              )}
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Personal Details Form */}
            <form
              onSubmit={handleSaveProfile}
              className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5"
            >
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <User size={18} className="text-blue-700" />
                <h3 className="font-bold text-slate-900">Personal Details</h3>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Full Name *
                  <input
                    required
                    className={inputClass}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </label>

                <label className="text-xs font-semibold uppercase text-slate-600">
                  Phone Number
                  <div className="relative">
                    <Phone
                      size={14}
                      className="absolute left-3 top-[22px] text-slate-400"
                    />
                    <input
                      className={`${inputClass} pl-8`}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 ..."
                    />
                  </div>
                </label>
              </div>

              <label className="block text-xs font-semibold uppercase text-slate-600">
                Bio / Role Notes
                <textarea
                  rows={2}
                  className={inputClass}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Optional bio, department, or study goal..."
                />
              </label>

              {roleLabel === "SCHOOL_ADMIN" && data.schoolContext?.school && (
                <div className="space-y-4 border-t border-slate-100 pt-4">
                  <div className="flex items-center gap-2">
                    <Building2 size={17} className="text-blue-700" />
                    <h4 className="font-bold text-slate-900 text-sm">
                      School Contact Information —{" "}
                      {data.schoolContext.school.name}
                    </h4>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="text-xs font-semibold uppercase text-slate-600">
                      School Contact Email
                      <input
                        type="email"
                        className={inputClass}
                        value={schoolEmail}
                        onChange={(e) => setSchoolEmail(e.target.value)}
                      />
                    </label>
                    <label className="text-xs font-semibold uppercase text-slate-600">
                      School Phone
                      <input
                        className={inputClass}
                        value={schoolPhone}
                        onChange={(e) => setSchoolPhone(e.target.value)}
                      />
                    </label>
                    <label className="text-xs font-semibold uppercase text-slate-600">
                      City
                      <input
                        className={inputClass}
                        value={schoolCity}
                        onChange={(e) => setSchoolCity(e.target.value)}
                      />
                    </label>
                    <label className="text-xs font-semibold uppercase text-slate-600">
                      State
                      <input
                        className={inputClass}
                        value={schoolState}
                        onChange={(e) => setSchoolState(e.target.value)}
                      />
                    </label>
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#073568] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
                >
                  <Save size={16} />
                  {savingProfile ? "Saving..." : "Save Profile"}
                </button>
              </div>
            </form>

            {/* Right column: Password & Context Summary */}
            <div className="space-y-6">
              {roleLabel === "SCHOOL_ADMIN" &&
                data.schoolContext?.subscription && (
                  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                    <div className="flex items-center gap-2">
                      <CreditCard size={18} className="text-indigo-700" />
                      <h3 className="font-bold text-slate-900 text-sm">
                        School Subscription
                      </h3>
                    </div>
                    <div className="space-y-1.5 text-xs text-slate-600">
                      <p>
                        Plan:{" "}
                        <span className="font-bold text-indigo-700">
                          {data.schoolContext.subscription.plan_name}
                        </span>{" "}
                        ({data.schoolContext.subscription.billing_cycle})
                      </p>
                      <p>
                        Status:{" "}
                        <span className="font-semibold text-emerald-700">
                          {data.schoolContext.subscription.status}
                        </span>
                      </p>
                      <p>
                        Seats: {data.schoolContext.activeStudents} /{" "}
                        {data.schoolContext.subscription.max_students} active
                        students
                      </p>
                      <p>
                        Valid until: {data.schoolContext.subscription.ends_at}
                      </p>
                    </div>
                  </section>
                )}

              {roleLabel === "STUDENT" && data.studentContext && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                  <div className="flex items-center gap-2">
                    <GraduationCap size={18} className="text-blue-700" />
                    <h3 className="font-bold text-slate-900 text-sm">
                      Academic Profile
                    </h3>
                  </div>
                  <div className="space-y-1.5 text-xs text-slate-600">
                    <p>
                      Target Exam:{" "}
                      <span className="font-bold text-slate-900">
                        {data.studentContext.studentProfile?.preparation_path ??
                          "Not selected"}
                      </span>
                    </p>
                    <p>
                      Grade:{" "}
                      <span className="font-bold text-slate-900">
                        {data.studentContext.studentProfile?.grades?.name ??
                          "Not selected"}
                      </span>
                    </p>
                    {data.studentContext.schoolStudent ? (
                      <>
                        <p>
                          Account Type:{" "}
                          <span className="font-semibold text-slate-800">
                            School Student
                          </span>
                        </p>
                        <p>
                          School:{" "}
                          <span className="font-semibold text-slate-800">
                            {data.studentContext.schoolStudent.schools?.name ??
                              "Linked School"}
                          </span>
                        </p>
                        <p>
                          Class / Section:{" "}
                          <span className="font-semibold text-slate-800">
                            {data.studentContext.schoolStudent.class_name} -{" "}
                            {data.studentContext.schoolStudent.section}
                          </span>
                        </p>
                        <p>
                          Roll No:{" "}
                          <span className="font-mono font-semibold text-slate-800">
                            {data.studentContext.schoolStudent.roll_number}
                          </span>
                        </p>
                      </>
                    ) : (
                      <p>
                        Account Type:{" "}
                        <span className="font-semibold text-emerald-700">
                          Individual Learner
                        </span>
                      </p>
                    )}
                  </div>
                  <Link
                    href="/onboarding"
                    className="inline-block rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    Change Exam / Grade
                  </Link>
                </section>
              )}

              <form
                onSubmit={handleChangePassword}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
              >
                <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
                  <KeyRound size={17} className="text-blue-700" />
                  <h3 className="font-bold text-slate-900 text-sm">
                    Change Password
                  </h3>
                </div>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  New Password
                  <input
                    type="password"
                    required
                    minLength={8}
                    className={inputClass}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                  />
                </label>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Confirm New Password
                  <input
                    type="password"
                    required
                    minLength={8}
                    className={inputClass}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                  />
                </label>
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="w-full rounded-xl border border-slate-200 bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingPassword ? "Updating..." : "Update Password"}
                </button>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
