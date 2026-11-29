"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  Settings,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Save,
  Bell,
  Sliders,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

type AccountSettingsMe = {
  preferences: Record<string, any>;
  schoolContext?: {
    school?: {
      name: string;
      settings?: Record<string, any>;
    } | null;
  } | null;
};

export default function PortalSettingsPage({
  roleLabel,
}: {
  roleLabel: "SUPER_ADMIN" | "SCHOOL_ADMIN" | "STUDENT";
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // User preferences
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [compactTables, setCompactTables] = useState(false);
  const [dailyStudyGoalMins, setDailyStudyGoalMins] = useState("45");
  const [defaultPracticeCount, setDefaultPracticeCount] = useState("10");
  const [defaultPracticeDifficulty, setDefaultPracticeDifficulty] =
    useState("ANY");
  const [showHintsInPractice, setShowHintsInPractice] = useState(true);

  // Super Admin platform preferences
  const [requireReviewBeforePublish, setRequireReviewBeforePublish] =
    useState(true);
  const [expiryAlertDays, setExpiryAlertDays] = useState("14");

  // School Admin school-level test defaults
  const [defaultTestDuration, setDefaultTestDuration] = useState("60");
  const [defaultMarks, setDefaultMarks] = useState("4");
  const [defaultNegativeMarks, setDefaultNegativeMarks] = useState("1");
  const [autoPublishSchoolQuestions, setAutoPublishSchoolQuestions] =
    useState(true);
  const [showSolutionsAfterSubmit, setShowSolutionsAfterSubmit] =
    useState(true);

  useEffect(() => {
    void apiFetch<AccountSettingsMe>("/account/me")
      .then((res) => {
        const p = res.preferences ?? {};
        if (p.emailNotifications !== undefined)
          setEmailNotifications(Boolean(p.emailNotifications));
        if (p.compactTables !== undefined)
          setCompactTables(Boolean(p.compactTables));
        if (p.dailyStudyGoalMins)
          setDailyStudyGoalMins(String(p.dailyStudyGoalMins));
        if (p.defaultPracticeCount)
          setDefaultPracticeCount(String(p.defaultPracticeCount));
        if (p.defaultPracticeDifficulty)
          setDefaultPracticeDifficulty(String(p.defaultPracticeDifficulty));
        if (p.showHintsInPractice !== undefined)
          setShowHintsInPractice(Boolean(p.showHintsInPractice));
        if (p.requireReviewBeforePublish !== undefined)
          setRequireReviewBeforePublish(Boolean(p.requireReviewBeforePublish));
        if (p.expiryAlertDays) setExpiryAlertDays(String(p.expiryAlertDays));

        const s = res.schoolContext?.school?.settings ?? {};
        if (s.defaultTestDuration)
          setDefaultTestDuration(String(s.defaultTestDuration));
        if (s.defaultMarks !== undefined) setDefaultMarks(String(s.defaultMarks));
        if (s.defaultNegativeMarks !== undefined)
          setDefaultNegativeMarks(String(s.defaultNegativeMarks));
        if (s.autoPublishSchoolQuestions !== undefined)
          setAutoPublishSchoolQuestions(Boolean(s.autoPublishSchoolQuestions));
        if (s.showSolutionsAfterSubmit !== undefined)
          setShowSolutionsAfterSubmit(Boolean(s.showSolutionsAfterSubmit));
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Unable to load settings.")
      )
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const preferences: Record<string, unknown> = {
        emailNotifications,
        compactTables,
      };
      if (roleLabel === "STUDENT") {
        preferences.dailyStudyGoalMins = Number(dailyStudyGoalMins);
        preferences.defaultPracticeCount = Number(defaultPracticeCount);
        preferences.defaultPracticeDifficulty = defaultPracticeDifficulty;
        preferences.showHintsInPractice = showHintsInPractice;
      }
      if (roleLabel === "SUPER_ADMIN") {
        preferences.requireReviewBeforePublish = requireReviewBeforePublish;
        preferences.expiryAlertDays = Number(expiryAlertDays);
      }

      const schoolSettings =
        roleLabel === "SCHOOL_ADMIN"
          ? {
              defaultTestDuration: Number(defaultTestDuration),
              defaultMarks: Number(defaultMarks),
              defaultNegativeMarks: Number(defaultNegativeMarks),
              autoPublishSchoolQuestions,
              showSolutionsAfterSubmit,
            }
          : undefined;

      await apiFetch("/account/settings", {
        method: "PATCH",
        body: JSON.stringify({ preferences, schoolSettings }),
      });

      setMessage("Settings saved successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save settings.");
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500";

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10">
      <div>
        <p className="text-sm font-semibold text-blue-700">
          {roleLabel.replace("_", " ")} / SETTINGS
        </p>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">
          Workspace &amp; Portal Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure notifications, display options, and default workflows for
          your role.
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

      {loading ? (
        <div className="flex items-center justify-center py-14 text-sm text-slate-500 gap-2">
          <Loader2 size={18} className="animate-spin text-blue-600" />
          Loading settings...
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Bell size={18} className="text-blue-700" />
              <h2 className="font-bold text-slate-900">
                General &amp; Display Preferences
              </h2>
            </div>

            <label className="flex items-center justify-between rounded-xl border border-slate-100 p-3.5 text-sm">
              <div>
                <p className="font-semibold text-slate-800">
                  Email Alerts &amp; Summaries
                </p>
                <p className="text-xs text-slate-500">
                  Receive important updates about assessments and account activity.
                </p>
              </div>
              <input
                type="checkbox"
                checked={emailNotifications}
                onChange={(e) => setEmailNotifications(e.target.checked)}
                className="h-4 w-4 accent-blue-700"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl border border-slate-100 p-3.5 text-sm">
              <div>
                <p className="font-semibold text-slate-800">
                  Compact Table Rows
                </p>
                <p className="text-xs text-slate-500">
                  Use denser spacing on analytics and question bank tables.
                </p>
              </div>
              <input
                type="checkbox"
                checked={compactTables}
                onChange={(e) => setCompactTables(e.target.checked)}
                className="h-4 w-4 accent-blue-700"
              />
            </label>
          </section>

          {roleLabel === "SUPER_ADMIN" && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Sliders size={18} className="text-blue-700" />
                <h2 className="font-bold text-slate-900">
                  Platform Governance Defaults
                </h2>
              </div>

              <label className="flex items-center justify-between rounded-xl border border-slate-100 p-3.5 text-sm">
                <div>
                  <p className="font-semibold text-slate-800">
                    Require Review Before Publishing Master Questions
                  </p>
                  <p className="text-xs text-slate-500">
                    Keep imported master questions in Draft / Pending Review
                    until approved.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={requireReviewBeforePublish}
                  onChange={(e) =>
                    setRequireReviewBeforePublish(e.target.checked)
                  }
                  className="h-4 w-4 accent-blue-700"
                />
              </label>

              <label className="block max-w-xs text-xs font-semibold uppercase text-slate-600">
                Subscription Expiry Warning Window (Days)
                <select
                  className={inputClass}
                  value={expiryAlertDays}
                  onChange={(e) => setExpiryAlertDays(e.target.value)}
                >
                  <option value="7">7 days before expiry</option>
                  <option value="14">14 days before expiry</option>
                  <option value="30">30 days before expiry</option>
                </select>
              </label>
            </section>
          )}

          {roleLabel === "SCHOOL_ADMIN" && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Settings size={18} className="text-blue-700" />
                <h2 className="font-bold text-slate-900">
                  School Test &amp; Question Bank Defaults
                </h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Default Test Duration (mins)
                  <input
                    type="number"
                    min={5}
                    max={600}
                    className={inputClass}
                    value={defaultTestDuration}
                    onChange={(e) => setDefaultTestDuration(e.target.value)}
                  />
                </label>
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Default Marks
                  <input
                    type="number"
                    step="0.25"
                    min={0}
                    className={inputClass}
                    value={defaultMarks}
                    onChange={(e) => setDefaultMarks(e.target.value)}
                  />
                </label>
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Default Negative Marks
                  <input
                    type="number"
                    step="0.25"
                    min={0}
                    className={inputClass}
                    value={defaultNegativeMarks}
                    onChange={(e) => setDefaultNegativeMarks(e.target.value)}
                  />
                </label>
              </div>

              <label className="flex items-center justify-between rounded-xl border border-slate-100 p-3.5 text-sm">
                <div>
                  <p className="font-semibold text-slate-800">
                    Auto-Publish New School Questions
                  </p>
                  <p className="text-xs text-slate-500">
                    Make new school-authored questions immediately available in
                    mock tests.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={autoPublishSchoolQuestions}
                  onChange={(e) =>
                    setAutoPublishSchoolQuestions(e.target.checked)
                  }
                  className="h-4 w-4 accent-blue-700"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl border border-slate-100 p-3.5 text-sm">
                <div>
                  <p className="font-semibold text-slate-800">
                    Show Solutions Immediately After Submission
                  </p>
                  <p className="text-xs text-slate-500">
                    Allow students to inspect step-by-step explanations once
                    tests are submitted.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={showSolutionsAfterSubmit}
                  onChange={(e) => setShowSolutionsAfterSubmit(e.target.checked)}
                  className="h-4 w-4 accent-blue-700"
                />
              </label>
            </section>
          )}

          {roleLabel === "STUDENT" && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Sliders size={18} className="text-blue-700" />
                <h2 className="font-bold text-slate-900">
                  Practice &amp; Study Preferences
                </h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Daily Study Goal
                  <select
                    className={inputClass}
                    value={dailyStudyGoalMins}
                    onChange={(e) => setDailyStudyGoalMins(e.target.value)}
                  >
                    <option value="15">15 mins / day</option>
                    <option value="30">30 mins / day</option>
                    <option value="45">45 mins / day</option>
                    <option value="60">60 mins / day</option>
                    <option value="90">90 mins / day</option>
                  </select>
                </label>

                <label className="text-xs font-semibold uppercase text-slate-600">
                  Default Questions / Practice
                  <select
                    className={inputClass}
                    value={defaultPracticeCount}
                    onChange={(e) => setDefaultPracticeCount(e.target.value)}
                  >
                    <option value="5">5 Questions</option>
                    <option value="10">10 Questions</option>
                    <option value="15">15 Questions</option>
                    <option value="20">20 Questions</option>
                  </select>
                </label>

                <label className="text-xs font-semibold uppercase text-slate-600">
                  Default Difficulty
                  <select
                    className={inputClass}
                    value={defaultPracticeDifficulty}
                    onChange={(e) =>
                      setDefaultPracticeDifficulty(e.target.value)
                    }
                  >
                    <option value="ANY">Mixed (All Levels)</option>
                    <option value="EASY">Easy</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HARD">Hard</option>
                  </select>
                </label>
              </div>

              <label className="flex items-center justify-between rounded-xl border border-slate-100 p-3.5 text-sm">
                <div>
                  <p className="font-semibold text-slate-800">
                    Enable Hints During Topic Practice
                  </p>
                  <p className="text-xs text-slate-500">
                    Show quick hint button when solving auto-generated practice
                    questions.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={showHintsInPractice}
                  onChange={(e) => setShowHintsInPractice(e.target.checked)}
                  className="h-4 w-4 accent-blue-700"
                />
              </label>
            </section>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#073568] px-6 py-3 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
            >
              <Save size={16} />
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
