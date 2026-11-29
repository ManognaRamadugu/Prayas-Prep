"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  Trash2,
  Pencil,
  CheckCircle2,
  XCircle,
  CreditCard,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

type School = {
  id: string;
  name: string;
  code: string;
  status: "ACTIVE" | "INACTIVE";
  city?: string | null;
  state?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  student_count: number;
  active_student_count: number;
  admin_count: number;
  test_count: number;
  subscription?: {
    plan_name: string;
    status: string;
    ends_at: string;
    max_students: number;
  } | null;
};

type SchoolAdmin = {
  id: string;
  user_id: string;
  status: "ACTIVE" | "INACTIVE";
  email: string | null;
  full_name: string | null;
  created_at: string;
};

type Exam = {
  id: string;
  name: string;
  code: string;
  is_active: boolean;
};

type ExamRule = {
  id: string;
  class_name: string;
  section: string;
  exam_id: string;
};

export default function AdminSchoolsPage() {
  const [schools, setSchools] = useState<School[]>([]);
  const [selectedSchool, setSelectedSchool] = useState<School | null>(null);
  const [admins, setAdmins] = useState<SchoolAdmin[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [rules, setRules] = useState<ExamRule[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Create/Edit school form
  const [editingSchoolId, setEditingSchoolId] = useState<string | null>(null);
  const [schoolName, setSchoolName] = useState("");
  const [schoolCode, setSchoolCode] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");

  // Assign School Admin form
  const [adminEmail, setAdminEmail] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminPassword, setAdminPassword] = useState("");

  // Exam access rule form
  const [ruleClass, setRuleClass] = useState("Class 11");
  const [ruleSection, setRuleSection] = useState("ALL");
  const [ruleExamId, setRuleExamId] = useState("");

  async function loadSchools(keepSelectedId?: string) {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<School[]>("/platform/schools");
      setSchools(data);
      const targetId = keepSelectedId ?? selectedSchool?.id;
      if (targetId) {
        const match = data.find((s) => s.id === targetId) ?? null;
        setSelectedSchool(match);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load schools.");
    } finally {
      setLoading(false);
    }
  }

  async function loadSchoolDetails(schoolId: string) {
    try {
      const [adminsData, accessData] = await Promise.all([
        apiFetch<SchoolAdmin[]>(`/platform/schools/${schoolId}/admins`),
        apiFetch<{ exams: Exam[]; rules: ExamRule[] }>(
          `/platform/schools/${schoolId}/exam-access`
        ),
      ]);
      setAdmins(adminsData);
      setExams(accessData.exams);
      setRules(accessData.rules);
      if (!ruleExamId && accessData.exams.length > 0) {
        setRuleExamId(accessData.exams[0].id);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load school details."
      );
    }
  }

  useEffect(() => {
    void loadSchools();
  }, []);

  useEffect(() => {
    if (selectedSchool) {
      void loadSchoolDetails(selectedSchool.id);
    } else {
      setAdmins([]);
      setRules([]);
    }
  }, [selectedSchool?.id]);

  function resetSchoolForm() {
    setEditingSchoolId(null);
    setSchoolName("");
    setSchoolCode("");
    setCity("");
    setStateName("");
    setContactEmail("");
    setContactPhone("");
  }

  function startEditSchool(school: School) {
    setEditingSchoolId(school.id);
    setSchoolName(school.name ?? "");
    setSchoolCode(school.code ?? "");
    setCity(school.city ?? "");
    setStateName(school.state ?? "");
    setContactEmail(school.contact_email ?? "");
    setContactPhone(school.contact_phone ?? "");
  }

  async function handleSaveSchool(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const payload = {
        name: schoolName.trim(),
        code: schoolCode.trim().toUpperCase(),
        city: city.trim() || undefined,
        state: stateName.trim() || undefined,
        contact_email: contactEmail.trim() || undefined,
        contact_phone: contactPhone.trim() || undefined,
      };

      if (editingSchoolId) {
        await apiFetch(`/platform/schools/${editingSchoolId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setMessage("School updated successfully.");
        await loadSchools(editingSchoolId);
      } else {
        const created = await apiFetch<School>("/platform/schools", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setMessage("School created successfully.");
        await loadSchools(created.id);
      }
      resetSchoolForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save school.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleSchoolStatus(school: School) {
    const next = school.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setError("");
    setMessage("");
    try {
      await apiFetch(`/platform/schools/${school.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      setMessage(`School marked ${next}.`);
      await loadSchools(school.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update status.");
    }
  }

  async function handleAssignAdmin(e: FormEvent) {
    e.preventDefault();
    if (!selectedSchool) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await apiFetch(`/platform/schools/${selectedSchool.id}/admins`, {
        method: "POST",
        body: JSON.stringify({
          email: adminEmail.trim(),
          full_name: adminName.trim() || undefined,
          password: adminPassword || undefined,
        }),
      });
      setAdminEmail("");
      setAdminName("");
      setAdminPassword("");
      setMessage("School Admin assigned successfully.");
      await Promise.all([
        loadSchoolDetails(selectedSchool.id),
        loadSchools(selectedSchool.id),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to assign admin.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleAdminStatus(admin: SchoolAdmin) {
    if (!selectedSchool) return;
    const next = admin.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setError("");
    setMessage("");
    try {
      await apiFetch(
        `/platform/schools/${selectedSchool.id}/admins/${admin.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status: next }),
        }
      );
      setMessage(`School Admin ${next === "ACTIVE" ? "activated" : "deactivated"}.`);
      await Promise.all([
        loadSchoolDetails(selectedSchool.id),
        loadSchools(selectedSchool.id),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update admin.");
    }
  }

  async function handleAddRule(e: FormEvent) {
    e.preventDefault();
    if (!selectedSchool || !ruleExamId) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await apiFetch(`/platform/schools/${selectedSchool.id}/exam-access`, {
        method: "POST",
        body: JSON.stringify({
          class_name: ruleClass,
          section: ruleSection,
          exam_id: ruleExamId,
        }),
      });
      setMessage("Class exam access rule added.");
      await loadSchoolDetails(selectedSchool.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add rule.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRule(ruleId: string) {
    if (!selectedSchool) return;
    setError("");
    setMessage("");
    try {
      await apiFetch(
        `/platform/schools/${selectedSchool.id}/exam-access/${ruleId}`,
        { method: "DELETE" }
      );
      setMessage("Exam access rule removed.");
      await loadSchoolDetails(selectedSchool.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to remove rule.");
    }
  }

  const inputClass =
    "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-blue-700">
            SUPER ADMIN / PLATFORM MANAGEMENT
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Schools &amp; Access Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Onboard schools, assign School Admins, and configure default class
            exam permissions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadSchools()}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-100"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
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

      {/* Create / Edit School */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-50 p-2.5 text-blue-700">
              <Building2 size={20} />
            </div>
            <h2 className="text-lg font-bold text-slate-900">
              {editingSchoolId ? "Edit School" : "Add New School"}
            </h2>
          </div>
          {editingSchoolId && (
            <button
              type="button"
              onClick={resetSchoolForm}
              className="text-sm font-semibold text-slate-500 hover:text-slate-800"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSaveSchool} className="grid gap-4 md:grid-cols-3">
          <label className="text-xs font-semibold uppercase text-slate-600">
            School Name *
            <input
              required
              className={inputClass}
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="e.g. Narayana Junior College"
            />
          </label>
          <label className="text-xs font-semibold uppercase text-slate-600">
            School Code *
            <input
              required
              className={inputClass}
              value={schoolCode}
              onChange={(e) => setSchoolCode(e.target.value)}
              placeholder="e.g. NJC-HYD"
            />
          </label>
          <label className="text-xs font-semibold uppercase text-slate-600">
            Contact Email
            <input
              type="email"
              className={inputClass}
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="principal@school.edu"
            />
          </label>
          <label className="text-xs font-semibold uppercase text-slate-600">
            Contact Phone
            <input
              className={inputClass}
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+91 ..."
            />
          </label>
          <label className="text-xs font-semibold uppercase text-slate-600">
            City
            <input
              className={inputClass}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Hyderabad"
            />
          </label>
          <label className="text-xs font-semibold uppercase text-slate-600">
            State
            <input
              className={inputClass}
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              placeholder="Telangana"
            />
          </label>

          <div className="md:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#101d40] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
            >
              <Plus size={17} />
              {editingSchoolId ? "Save Changes" : "Create School"}
            </button>
          </div>
        </form>
      </section>

      {/* Schools table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-5">
          <h2 className="text-lg font-bold text-slate-900">
            Registered Schools ({schools.length})
          </h2>
          <p className="text-xs text-slate-500">
            Select a school row to manage its School Admins and exam access
            rules.
          </p>
        </div>

        {loading ? (
          <p className="p-8 text-center text-sm text-slate-500">
            Loading schools...
          </p>
        ) : schools.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            No schools registered yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">School</th>
                  <th className="px-5 py-3">Code</th>
                  <th className="px-5 py-3">Students</th>
                  <th className="px-5 py-3">Subscription</th>
                  <th className="px-5 py-3">Admins</th>
                  <th className="px-5 py-3">Tests</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schools.map((school) => {
                  const isSelected = selectedSchool?.id === school.id;
                  return (
                    <tr
                      key={school.id}
                      onClick={() => setSelectedSchool(school)}
                      className={`cursor-pointer transition ${
                        isSelected ? "bg-blue-50/60" : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900">
                          {school.name}
                        </p>
                        {(school.city || school.state) && (
                          <p className="text-xs text-slate-500">
                            {[school.city, school.state]
                              .filter(Boolean)
                              .join(", ")}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-slate-700">
                        {school.code}
                      </td>
                      <td className="px-5 py-4">
                        {school.active_student_count} / {school.student_count}
                      </td>
                      <td className="px-5 py-4">
                        {school.subscription ? (
                          <div>
                            <span className="rounded bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-700">
                              {school.subscription.plan_name}
                            </span>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              Ends {school.subscription.ends_at}
                            </p>
                          </div>
                        ) : (
                          <Link
                            href="/admin/subscriptions"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <CreditCard size={12} /> Configure
                          </Link>
                        )}
                      </td>
                      <td className="px-5 py-4">{school.admin_count}</td>
                      <td className="px-5 py-4">{school.test_count}</td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                            school.status === "ACTIVE"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {school.status}
                        </span>
                      </td>
                      <td
                        className="px-5 py-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => startEditSchool(school)}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100"
                          >
                            <Pencil size={13} className="mr-1 inline" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleSchoolStatus(school)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                              school.status === "ACTIVE"
                                ? "bg-red-50 text-red-600 hover:bg-red-100"
                                : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            }`}
                          >
                            {school.status === "ACTIVE"
                              ? "Deactivate"
                              : "Activate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Selected School Details: Admins & Exam Access */}
      {selectedSchool && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* School Admins */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-700">
                <UserPlus size={20} />
              </div>
              <div>
                <h3 className="font-bold text-slate-900">
                  School Admins — {selectedSchool.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Assign an existing account or create a new School Admin user.
                </p>
              </div>
            </div>

            <form onSubmit={handleAssignAdmin} className="space-y-3">
              <input
                required
                type="email"
                className={inputClass}
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="Admin email *"
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  className={inputClass}
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  placeholder="Full name (for new user)"
                />
                <input
                  type="password"
                  className={inputClass}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Password (min 8 chars if new)"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                <UserPlus size={16} />
                Assign School Admin
              </button>
            </form>

            <div className="space-y-2 border-t border-slate-100 pt-4">
              {admins.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No School Admins assigned yet.
                </p>
              ) : (
                admins.map((admin) => (
                  <div
                    key={admin.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 p-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-800">
                        {admin.full_name || admin.email || admin.user_id}
                      </p>
                      <p className="text-xs text-slate-500">{admin.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleAdminStatus(admin)}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        admin.status === "ACTIVE"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {admin.status === "ACTIVE" ? (
                        <CheckCircle2 size={14} />
                      ) : (
                        <XCircle size={14} />
                      )}
                      {admin.status}
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Class Exam Access */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700">
                <ShieldCheck size={20} />
              </div>
              <div>
                <h3 className="font-bold text-slate-900">
                  Default Class Exam Access
                </h3>
                <p className="text-xs text-slate-500">
                  Allow specific exams for classes &amp; sections in this
                  school.
                </p>
              </div>
            </div>

            <form onSubmit={handleAddRule} className="grid gap-3 sm:grid-cols-3">
              <select
                className={inputClass}
                value={ruleClass}
                onChange={(e) => setRuleClass(e.target.value)}
              >
                {Array.from({ length: 12 }, (_, i) => `Class ${i + 1}`).map(
                  (cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  )
                )}
              </select>

              <select
                className={inputClass}
                value={ruleSection}
                onChange={(e) => setRuleSection(e.target.value)}
              >
                <option value="ALL">All Sections</option>
                {["A", "B", "C", "D", "E"].map((sec) => (
                  <option key={sec} value={sec}>
                    Section {sec}
                  </option>
                ))}
              </select>

              <select
                className={inputClass}
                value={ruleExamId}
                onChange={(e) => setRuleExamId(e.target.value)}
              >
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>

              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={saving || !ruleExamId}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <Plus size={16} />
                  Allow Exam for Class
                </button>
              </div>
            </form>

            <div className="space-y-2 border-t border-slate-100 pt-4">
              {rules.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No class exam access rules configured yet.
                </p>
              ) : (
                rules.map((rule) => {
                  const exam = exams.find((e) => e.id === rule.exam_id);
                  return (
                    <div
                      key={rule.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 p-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          {rule.class_name} · Section {rule.section}
                        </p>
                        <p className="text-xs text-blue-700">
                          {exam ? `${exam.name} (${exam.code})` : rule.exam_id}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteRule(rule.id)}
                        className="rounded-lg p-2 text-red-500 hover:bg-red-50"
                        aria-label="Remove access rule"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
