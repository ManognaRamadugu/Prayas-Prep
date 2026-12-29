"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Plus, RefreshCw, ClipboardList, Eye, Power, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";

type PlatformTest = {
  id: string;
  name: string;
  description: string | null;
  test_type: string;
  duration_minutes: number;
  total_questions: number;
  total_marks: number;
  is_active: boolean;
  created_at: string;
  attempt_count: number;
  submitted_count: number;
  curricula?: { name: string; exams?: { name: string; code: string } };
};

export default function SuperAdminPlatformTestsPage() {
  const [tests, setTests] = useState<PlatformTest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadTests() {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<PlatformTest[]>("/platform/tests");
      setTests(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load platform tests."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadTests();
  }, []);

  async function togglePublish(test: PlatformTest) {
    setError("");
    setMessage("");
    try {
      await apiFetch(`/platform/tests/${test.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !test.is_active }),
      });
      setMessage(
        `Platform test "${test.name}" ${test.is_active ? "moved to Draft" : "published for individual learners"}.`
      );
      await loadTests();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update test.");
    }
  }

  async function handleDelete(test: PlatformTest) {
    if (!window.confirm(`Delete platform test "${test.name}"?`)) return;
    setError("");
    setMessage("");
    try {
      await apiFetch(`/platform/tests/${test.id}`, { method: "DELETE" });
      setMessage(`Deleted "${test.name}".`);
      await loadTests();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete test.");
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-blue-700">
            SUPER ADMIN / PLATFORM ASSESSMENTS
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Platform Mock Tests
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create open mock and chapter tests for individual learners.
            School students stay strictly scoped to their own school tests.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadTests()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-100"
          >
            <RefreshCw size={16} /> Refresh
          </button>
          <Link
            href="/admin/tests/new"
            className="inline-flex items-center gap-2 rounded-xl bg-[#073568] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-900"
          >
            <Plus size={17} /> Create Platform Test
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          {message}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <p className="p-10 text-center text-sm text-slate-500">
            Loading platform tests...
          </p>
        ) : tests.length === 0 ? (
          <div className="p-12 text-center">
            <ClipboardList className="mx-auto mb-3 text-slate-300" size={36} />
            <p className="font-semibold text-slate-800">
              No platform tests created yet
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Publish mock tests from the Master Question Bank for independent
              learners.
            </p>
            <Link
              href="/admin/tests/new"
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline"
            >
              <Plus size={16} /> Create first platform test
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Test</th>
                  <th className="px-5 py-3">Exam / Curriculum</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Questions / Marks</th>
                  <th className="px-5 py-3">Attempts</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tests.map((test) => (
                  <tr key={test.id} className="hover:bg-slate-50">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-900">{test.name}</p>
                      <p className="text-xs text-slate-500">
                        {test.duration_minutes} mins
                      </p>
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-700">
                      <p className="font-semibold">
                        {test.curricula?.exams?.name ?? "—"}
                      </p>
                      <p className="text-slate-500">
                        {test.curricula?.name ?? ""}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-xs font-medium">
                      {test.test_type}
                    </td>
                    <td className="px-5 py-4">
                      {test.total_questions} Qs · {test.total_marks} marks
                    </td>
                    <td className="px-5 py-4">
                      {test.submitted_count} / {test.attempt_count}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          test.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {test.is_active ? "Published" : "Draft"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex gap-2">
                        <Link
                          href={`/admin/tests/${test.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100"
                        >
                          <Eye size={13} /> Details
                        </Link>
                        <button
                          type="button"
                          onClick={() => void togglePublish(test)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100"
                        >
                          <Power size={13} />
                          {test.is_active ? "Unpublish" : "Publish"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(test)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
