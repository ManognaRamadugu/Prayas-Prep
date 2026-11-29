"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  RefreshCw,
  Users,
  ClipboardCheck,
  Award,
  TrendingUp,
  Download,
  ChevronRight,
  ChevronDown,
  Search,
  FileSpreadsheet,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

type StudentAttemptItem = {
  attemptId: string;
  testName: string;
  testType: string;
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  score: number;
  percentage: number;
  submittedAt: string | null;
};

type StudentReport = {
  studentId: string;
  fullName: string;
  rollNumber: string;
  className: string;
  section: string;
  status: string;
  isActivated: boolean;
  attemptsCount: number;
  averageScore: number;
  averagePercentage: number;
  bestPercentage: number;
  lastSubmittedAt: string | null;
  attempts: StudentAttemptItem[];
};

type ClassBreakdownRow = {
  className: string;
  students: number;
  activatedStudents?: number;
  attempts: number;
  averagePercentage: number;
  highestPercentage?: number;
};

type SchoolReport = {
  summary: {
    totalStudents: number;
    activeStudents: number;
    activatedStudents: number;
    totalTests: number;
    publishedTests: number;
    submittedAttempts: number;
    averagePercentage: number;
  };
  classBreakdown: ClassBreakdownRow[];
  recentAttempts: Array<{
    attemptId: string;
    studentName: string;
    rollNumber: string;
    className: string;
    section: string;
    testName: string;
    score: number;
    percentage: number;
    submittedAt: string | null;
  }>;
  studentReports?: StudentReport[];
};

function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows
    .map((line) =>
      line.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")
    )
    .join("\n");
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function SchoolReportsPage() {
  const [report, setReport] = useState<SchoolReport | null>(null);
  const [selectedClass, setSelectedClass] = useState<string>("");
  const [sectionFilter, setSectionFilter] = useState<string>("");
  const [studentSearch, setStudentSearch] = useState<string>("");
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<SchoolReport>("/school-admin/reports");
      setReport(res);
      if (
        res.classBreakdown?.length > 0 &&
        (!selectedClass ||
          !res.classBreakdown.some((c) => c.className === selectedClass))
      ) {
        setSelectedClass(res.classBreakdown[0].className);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load reports.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const classStudents = useMemo(() => {
    const all = report?.studentReports ?? [];
    if (!selectedClass) return [];
    const term = studentSearch.trim().toLowerCase();
    return all.filter((s) => {
      if (s.className !== selectedClass) return false;
      if (sectionFilter && s.section !== sectionFilter) return false;
      if (
        term &&
        !s.fullName.toLowerCase().includes(term) &&
        !s.rollNumber.toLowerCase().includes(term)
      ) {
        return false;
      }
      return true;
    });
  }, [report, selectedClass, sectionFilter, studentSearch]);

  const classSections = useMemo(() => {
    const all = report?.studentReports ?? [];
    return Array.from(
      new Set(
        all
          .filter((s) => s.className === selectedClass)
          .map((s) => s.section)
          .filter(Boolean)
      )
    ).sort();
  }, [report, selectedClass]);

  function downloadClassExcel(className: string) {
    const students = (report?.studentReports ?? []).filter(
      (s) => s.className === className
    );
    const summaryRows = students.map((s) => ({
      "Roll Number": s.rollNumber,
      "Student Name": s.fullName,
      Class: s.className,
      Section: s.section,
      Status: s.status,
      Activated: s.isActivated ? "Yes" : "No",
      "Attempts Completed": s.attemptsCount,
      "Average Score": s.averageScore,
      "Average Percentage": `${s.averagePercentage}%`,
      "Best Percentage": `${s.bestPercentage}%`,
      "Last Attempt": s.lastSubmittedAt
        ? new Date(s.lastSubmittedAt).toLocaleString()
        : "—",
    }));

    const attemptRows = students.flatMap((s) =>
      s.attempts.map((a) => ({
        "Roll Number": s.rollNumber,
        "Student Name": s.fullName,
        Section: s.section,
        "Assessment / Practice": a.testName,
        Type: a.testType,
        "Total Questions": a.totalQuestions,
        Correct: a.correctAnswers,
        Incorrect: a.incorrectAnswers,
        Score: a.score,
        Percentage: `${a.percentage}%`,
        "Submitted At": a.submittedAt
          ? new Date(a.submittedAt).toLocaleString()
          : "—",
      }))
    );

    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet(summaryRows);
    ws1["!cols"] = Array(11).fill({ wch: 18 });
    XLSX.utils.book_append_sheet(wb, ws1, "Class Summary");

    if (attemptRows.length > 0) {
      const ws2 = XLSX.utils.json_to_sheet(attemptRows);
      ws2["!cols"] = Array(11).fill({ wch: 18 });
      XLSX.utils.book_append_sheet(wb, ws2, "Attempt Details");
    }

    const safeName = className.replace(/[^a-zA-Z0-9_-]+/g, "_");
    XLSX.writeFile(wb, `Class_Report_${safeName}.xlsx`);
  }

  function downloadClassCsv(className: string) {
    const students = (report?.studentReports ?? []).filter(
      (s) => s.className === className
    );
    const rows: string[][] = [
      [
        "Roll Number",
        "Student Name",
        "Class",
        "Section",
        "Status",
        "Activated",
        "Attempts",
        "Avg Score",
        "Avg %",
        "Best %",
        "Last Attempt",
      ],
      ...students.map((s) => [
        s.rollNumber,
        s.fullName,
        s.className,
        s.section,
        s.status,
        s.isActivated ? "Yes" : "No",
        String(s.attemptsCount),
        String(s.averageScore),
        `${s.averagePercentage}%`,
        `${s.bestPercentage}%`,
        s.lastSubmittedAt
          ? new Date(s.lastSubmittedAt).toLocaleString()
          : "—",
      ]),
    ];
    const safeName = className.replace(/[^a-zA-Z0-9_-]+/g, "_");
    downloadCsv(`Class_Report_${safeName}.csv`, rows);
  }

  function downloadStudentExcel(student: StudentReport) {
    const overview = [
      { Field: "Student Name", Value: student.fullName },
      { Field: "Roll Number", Value: student.rollNumber },
      { Field: "Class & Section", Value: `${student.className} - ${student.section}` },
      { Field: "Account Status", Value: `${student.status} (${student.isActivated ? "Activated" : "Pending Activation"})` },
      { Field: "Total Completed Attempts", Value: String(student.attemptsCount) },
      { Field: "Average Percentage", Value: `${student.averagePercentage}%` },
      { Field: "Best Percentage", Value: `${student.bestPercentage}%` },
    ];

    const attempts = student.attempts.map((a) => ({
      Assessment: a.testName,
      Type: a.testType,
      "Total Questions": a.totalQuestions,
      Correct: a.correctAnswers,
      Incorrect: a.incorrectAnswers,
      Score: a.score,
      Percentage: `${a.percentage}%`,
      "Submitted At": a.submittedAt
        ? new Date(a.submittedAt).toLocaleString()
        : "—",
    }));

    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet(overview);
    ws1["!cols"] = [{ wch: 26 }, { wch: 36 }];
    XLSX.utils.book_append_sheet(wb, ws1, "Student Profile");

    const ws2 = XLSX.utils.json_to_sheet(
      attempts.length
        ? attempts
        : [{ Assessment: "No completed attempts recorded yet." }]
    );
    ws2["!cols"] = Array(8).fill({ wch: 18 });
    XLSX.utils.book_append_sheet(wb, ws2, "Attempts");

    const safeRoll = (student.rollNumber || student.fullName).replace(
      /[^a-zA-Z0-9_-]+/g,
      "_"
    );
    XLSX.writeFile(wb, `Student_Report_${safeRoll}.xlsx`);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-blue-700">
            SCHOOL WORKSPACE / ANALYTICS
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            School Reports &amp; Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Click any class to inspect and download class-wide and individual
            student performance reports.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-100"
        >
          <RefreshCw size={16} /> Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading || !report ? (
        <p className="py-10 text-center text-sm text-slate-500">
          Loading school analytics...
        </p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card
              title="Active / Total Students"
              value={`${report.summary.activeStudents} / ${report.summary.totalStudents}`}
              icon={Users}
            />
            <Card
              title="Activated Accounts"
              value={String(report.summary.activatedStudents)}
              icon={ClipboardCheck}
            />
            <Card
              title="Submitted Attempts"
              value={String(report.summary.submittedAttempts)}
              icon={TrendingUp}
            />
            <Card
              title="School Average Score"
              value={`${report.summary.averagePercentage}%`}
              icon={Award}
            />
          </div>

          {/* Class Summary Table (click a class to open student breakdown + download) */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Class Performance Summary
                </h2>
                <p className="text-xs text-slate-500">
                  Select a class below to view individual student reports and
                  download spreadsheets.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Class</th>
                    <th className="px-5 py-3">Students (Activated)</th>
                    <th className="px-5 py-3">Submitted Attempts</th>
                    <th className="px-5 py-3">Avg %</th>
                    <th className="px-5 py-3">Highest %</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.classBreakdown.map((row) => {
                    const active = selectedClass === row.className;
                    return (
                      <tr
                        key={row.className}
                        onClick={() => {
                          setSelectedClass(row.className);
                          setSectionFilter("");
                          setStudentSearch("");
                          setExpandedStudentId(null);
                        }}
                        className={`cursor-pointer transition ${
                          active ? "bg-blue-50/70" : "hover:bg-slate-50"
                        }`}
                      >
                        <td className="px-5 py-4 font-semibold text-slate-900">
                          <span className="inline-flex items-center gap-2">
                            {row.className}
                            {active && (
                              <span className="rounded bg-blue-700 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                                Selected
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          {row.students}{" "}
                          {row.activatedStudents !== undefined && (
                            <span className="text-xs text-slate-500">
                              ({row.activatedStudents} activated)
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-4">{row.attempts}</td>
                        <td className="px-5 py-4 font-bold text-blue-700">
                          {row.averagePercentage}%
                        </td>
                        <td className="px-5 py-4 text-emerald-700 font-semibold">
                          {row.highestPercentage ?? 0}%
                        </td>
                        <td
                          className="px-5 py-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedClass(row.className);
                                setSectionFilter("");
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              Students <ChevronRight size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadClassExcel(row.className)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#073568] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-900"
                            >
                              <Download size={13} /> Download Class Report
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Selected Class -> Student-by-Student Reports */}
          {selectedClass && (
            <section className="overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 bg-blue-50/40 p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                    CLASS STUDENT REPORTS
                  </p>
                  <h2 className="mt-0.5 text-xl font-bold text-slate-900">
                    {selectedClass} — {classStudents.length} Student
                    {classStudents.length === 1 ? "" : "s"}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadClassCsv(selectedClass)}
                    disabled={!classStudents.length}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    <Download size={14} /> Class CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadClassExcel(selectedClass)}
                    disabled={!classStudents.length}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                  >
                    <FileSpreadsheet size={14} /> Download Class Report (.xlsx)
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row">
                <div className="relative flex-1">
                  <Search
                    size={16}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder={`Search student name or roll no. in ${selectedClass}...`}
                    className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                {classSections.length > 0 && (
                  <select
                    value={sectionFilter}
                    onChange={(e) => setSectionFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="">All Sections</option>
                    {classSections.map((sec) => (
                      <option key={sec} value={sec}>
                        Section {sec}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {classStudents.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  No students match your filter in {selectedClass}.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Student</th>
                        <th className="px-5 py-3">Section</th>
                        <th className="px-5 py-3">Account</th>
                        <th className="px-5 py-3">Attempts</th>
                        <th className="px-5 py-3">Avg %</th>
                        <th className="px-5 py-3">Best %</th>
                        <th className="px-5 py-3 text-right">Student Report</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {classStudents.map((st) => {
                        const expanded = expandedStudentId === st.studentId;
                        return (
                          <Fragment key={st.studentId}>
                            <tr className="hover:bg-slate-50">
                              <td className="px-5 py-4">
                                <p className="font-semibold text-slate-900">
                                  {st.fullName}
                                </p>
                                <p className="text-xs text-slate-500">
                                  Roll No: {st.rollNumber}
                                </p>
                              </td>
                              <td className="px-5 py-4">{st.section}</td>
                              <td className="px-5 py-4">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                    st.isActivated
                                      ? "bg-emerald-50 text-emerald-700"
                                      : "bg-amber-50 text-amber-700"
                                  }`}
                                >
                                  {st.isActivated ? "Activated" : "Pending"}
                                </span>
                              </td>
                              <td className="px-5 py-4">{st.attemptsCount}</td>
                              <td className="px-5 py-4 font-bold text-blue-700">
                                {st.averagePercentage}%
                              </td>
                              <td className="px-5 py-4 font-semibold text-emerald-700">
                                {st.bestPercentage}%
                              </td>
                              <td className="px-5 py-4 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedStudentId(
                                        expanded ? null : st.studentId
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                  >
                                    {expanded ? (
                                      <ChevronDown size={13} />
                                    ) : (
                                      <ChevronRight size={13} />
                                    )}
                                    Tests ({st.attempts.length})
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => downloadStudentExcel(st)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                                  >
                                    <Download size={13} /> Download Report
                                  </button>
                                </div>
                              </td>
                            </tr>

                            {expanded && (
                              <tr key={`${st.studentId}-details`}>
                                <td colSpan={7} className="bg-slate-50/90 px-6 py-4">
                                  {st.attempts.length === 0 ? (
                                    <p className="text-xs text-slate-500">
                                      This student has not completed any tests or
                                      practice sessions yet.
                                    </p>
                                  ) : (
                                    <div className="space-y-2">
                                      <p className="text-xs font-bold uppercase text-slate-600">
                                        Attempt Breakdown — {st.fullName}
                                      </p>
                                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                        {st.attempts.map((a) => (
                                          <div
                                            key={a.attemptId}
                                            className="rounded-xl border border-slate-200 bg-white p-3 text-xs"
                                          >
                                            <div className="flex items-start justify-between gap-2">
                                              <p className="font-semibold text-slate-800">
                                                {a.testName}
                                              </p>
                                              <span className="font-bold text-blue-700">
                                                {a.percentage}%
                                              </span>
                                            </div>
                                            <p className="mt-1 text-slate-500">
                                              {a.testType} · Score {a.score} ·{" "}
                                              {a.correctAnswers}/
                                              {a.totalQuestions} correct
                                            </p>
                                            {a.submittedAt && (
                                              <p className="mt-0.5 text-[11px] text-slate-400">
                                                {new Date(
                                                  a.submittedAt
                                                ).toLocaleString()}
                                              </p>
                                            )}
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Recent Submissions overview */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-5">
              <h2 className="text-lg font-bold text-slate-900">
                Recent Student Submissions
              </h2>
            </div>
            {report.recentAttempts.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No completed student attempts recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Student</th>
                      <th className="px-5 py-3">Class</th>
                      <th className="px-5 py-3">Assessment</th>
                      <th className="px-5 py-3">Score</th>
                      <th className="px-5 py-3">Percentage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.recentAttempts.map((item) => (
                      <tr key={item.attemptId}>
                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-900">
                            {item.studentName}
                          </p>
                          <p className="text-xs text-slate-500">
                            {item.rollNumber}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          {item.className} - {item.section}
                        </td>
                        <td className="px-5 py-4">{item.testName}</td>
                        <td className="px-5 py-4 font-semibold">{item.score}</td>
                        <td className="px-5 py-4 font-bold text-blue-700">
                          {item.percentage}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Card({
  title,
  value,
  icon: Icon,
}: {
  title: string;
  value: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase text-slate-500">{title}</p>
        <Icon size={18} className="text-blue-600" />
      </div>
      <p className="mt-3 text-2xl font-bold text-slate-900">{value}</p>
    </div>
  );
}
