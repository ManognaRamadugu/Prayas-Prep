"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { Bell, CheckCircle2, Megaphone, RefreshCw, Send, Users } from "lucide-react";

type SchoolOption = { id: string; name: string; code: string };

type RecentBroadcast = {
  key: string;
  title: string;
  body: string;
  category: string;
  role_target: string;
  action_url: string | null;
  created_at: string;
  recipientCount: number;
  readCount: number;
};

export default function AdminNotificationsPage() {
  const [audience, setAudience] = useState<
    "ALL_USERS" | "INDIVIDUAL_STUDENTS" | "SCHOOL_STUDENTS" | "SCHOOL_ADMINS" | "SPECIFIC_USER"
  >("ALL_USERS");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("ANNOUNCEMENT");
  const [actionUrl, setActionUrl] = useState("");
  const [schoolId, setSchoolId] = useState("");
  const [examCode, setExamCode] = useState("");
  const [targetEmail, setTargetEmail] = useState("");

  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [history, setHistory] = useState<RecentBroadcast[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function loadInitial() {
    setLoadingHistory(true);
    try {
      const [schoolsRes, recentRes] = await Promise.all([
        apiFetch<SchoolOption[]>("/platform/schools").catch(() => []),
        apiFetch<RecentBroadcast[]>("/notifications/admin/recent").catch(() => []),
      ]);
      setSchools(schoolsRes ?? []);
      setHistory(recentRes ?? []);
    } finally {
      setLoadingHistory(false);
    }
  }

  useEffect(() => {
    loadInitial();
  }, []);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!title.trim() || !body.trim()) {
      setFeedback({ type: "error", text: "Please enter a title and message body." });
      return;
    }

    setSending(true);
    try {
      const res = await apiFetch<{ sentCount: number }>("/notifications/admin/send", {
        method: "POST",
        body: JSON.stringify({
          audience,
          title: title.trim(),
          body: body.trim(),
          category,
          actionUrl: actionUrl.trim() || undefined,
          schoolId: schoolId || undefined,
          examCode: examCode || undefined,
          targetEmail: targetEmail.trim() || undefined,
        }),
      });
      setFeedback({
        type: "success",
        text: `Notification delivered to ${res.sentCount} user${res.sentCount === 1 ? "" : "s"}.`,
      });
      setTitle("");
      setBody("");
      setActionUrl("");
      setTargetEmail("");
      const recentRes = await apiFetch<RecentBroadcast[]>("/notifications/admin/recent").catch(() => []);
      setHistory(recentRes ?? []);
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Unable to send notification." });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Push & In-App Notifications</h1>
          <p className="mt-1 text-sm text-slate-600">
            Send targeted announcements, exam alerts, and maintenance updates to individual learners, school students, or school administrators.
          </p>
        </div>
        <button
          type="button"
          onClick={loadInitial}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw size={15} /> Refresh History
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSend}
          className="lg:col-span-5 space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Megaphone size={18} className="text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Compose Notification</h2>
          </div>

          {feedback && (
            <div
              className={`flex items-start gap-2 rounded-xl border p-3 text-xs font-medium ${
                feedback.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-800"
              }`}
            >
              {feedback.type === "success" && <CheckCircle2 size={15} className="mt-0.5 shrink-0" />}
              <span>{feedback.text}</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Target Audience</label>
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value as any)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL_USERS">All Active Users (Platform-wide)</option>
              <option value="INDIVIDUAL_STUDENTS">Individual Learners Only</option>
              <option value="SCHOOL_STUDENTS">School Students Only</option>
              <option value="SCHOOL_ADMINS">School Administrators Only</option>
              <option value="SPECIFIC_USER">Specific User (By Email)</option>
            </select>
          </div>

          {audience === "INDIVIDUAL_STUDENTS" && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Filter by Exam Track (Optional)
              </label>
              <select
                value={examCode}
                onChange={(e) => setExamCode(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="">All Exam Tracks</option>
                <option value="JEE_MAIN">JEE Main</option>
                <option value="NEET_UG">NEET UG</option>
                <option value="EAMCET">TS EAMCET</option>
                <option value="IIT_FOUNDATION">IIT Foundation</option>
              </select>
            </div>
          )}

          {(audience === "SCHOOL_STUDENTS" || audience === "SCHOOL_ADMINS") && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Filter by School (Optional)
              </label>
              <select
                value={schoolId}
                onChange={(e) => setSchoolId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="">All Schools</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>
          )}

          {audience === "SPECIFIC_USER" && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">User Email</label>
              <input
                type="email"
                value={targetEmail}
                onChange={(e) => setTargetEmail(e.target.value)}
                placeholder="user@example.com"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                required
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="ANNOUNCEMENT">Announcement</option>
                <option value="MOCK_TEST">Exam / Test Alert</option>
                <option value="SUBSCRIPTION_ALERT">Plan & Access</option>
                <option value="GENERAL">General</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Link Path (Optional)
              </label>
              <input
                type="text"
                value={actionUrl}
                onChange={(e) => setActionUrl(e.target.value)}
                placeholder="/tests or /dashboard"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Weekend All-India Mock Test Live"
              maxLength={120}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Message</label>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={4}
              maxLength={400}
              placeholder="Write a concise, clear update that displays cleanly on web and mobile push..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              required
            />
          </div>

          <button
            type="submit"
            disabled={sending}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:opacity-60"
          >
            <Send size={15} />
            {sending ? "Sending..." : "Send Notification"}
          </button>
        </form>

        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Bell size={18} className="text-slate-700" />
              <h2 className="text-base font-bold text-slate-900">Recent Broadcasts</h2>
            </div>
            <span className="text-xs font-medium text-slate-500">
              Automatic event alerts are logged per user
            </span>
          </div>

          {loadingHistory ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading history...</div>
          ) : history.length === 0 ? (
            <div className="py-12 text-center">
              <Users size={28} className="mx-auto mb-2 text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">No broadcasts sent yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Use the composer on the left to notify learners or school admins.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {history.map((item) => (
                <div
                  key={item.key}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
                        {item.role_target.replace("_", " ")}
                      </span>
                      <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {item.category}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500">
                      {new Date(item.created_at).toLocaleString()}
                    </span>
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.body}</p>
                  <div className="mt-2.5 flex items-center gap-4 text-[11px] font-medium text-slate-500">
                    <span>Recipients: {item.recipientCount}</span>
                    <span>
                      Read: {item.readCount} / {item.recipientCount}
                    </span>
                    {item.action_url && <span>Link: {item.action_url}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
