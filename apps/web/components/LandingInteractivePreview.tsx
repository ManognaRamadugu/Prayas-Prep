"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Atom,
  Dna,
  FlaskConical,
  Calculator,
  ChevronRight,
  CheckCircle2,
  BookOpen,
  Target,
  Shield,
  Building2,
  GraduationCap,
  ArrowRight,
  Sparkles,
} from "lucide-react";

const examPaths = [
  {
    id: "JEE",
    name: "JEE Main & Advanced",
    tag: "Engineering",
    grades: "Class 11 – Class 12",
    subjects: ["Physics", "Chemistry", "Mathematics"],
    sampleChapter: "Laws of Motion · Rotational Mechanics · Electrostatics",
    practiceMode: "Auto-generated numerical & multi-concept drills",
    icon: Atom,
    badgeClass: "bg-blue-50 text-blue-700",
  },
  {
    id: "NEET",
    name: "NEET UG",
    tag: "Medical",
    grades: "Class 11 – Class 12",
    subjects: ["Physics", "Chemistry", "Biology"],
    sampleChapter: "Cell Biology · Human Physiology · Organic Chemistry",
    practiceMode: "High-accuracy NCERT & assertion drills",
    icon: Dna,
    badgeClass: "bg-emerald-50 text-emerald-700",
  },
  {
    id: "EAMCET",
    name: "TS / AP EAMCET",
    tag: "State Entrance",
    grades: "Class 11 – Class 12",
    subjects: ["Physics", "Chemistry", "Mathematics / Biology"],
    sampleChapter: "Vectors & 3D Geometry · Chemical Bonding · Optics",
    practiceMode: "Speed & time-bound MCQ practice",
    icon: FlaskConical,
    badgeClass: "bg-violet-50 text-violet-700",
  },
  {
    id: "FOUNDATION",
    name: "IIT Foundation",
    tag: "School Foundation",
    grades: "Class 6 – Class 10",
    subjects: ["Physics", "Chemistry", "Mathematics", "Reasoning"],
    sampleChapter: "Force & Pressure · Light · Number Systems",
    practiceMode: "Grade-layered conceptual mastery",
    icon: Calculator,
    badgeClass: "bg-amber-50 text-amber-700",
  },
];

export function HeroGoalExplorer() {
  const [selectedId, setSelectedId] = useState("JEE");
  const active = examPaths.find((e) => e.id === selectedId) ?? examPaths[0];

  return (
    <div className="rounded-[2rem] border border-white/15 bg-white/10 p-5 shadow-2xl backdrop-blur-xl sm:p-7">
      <div className="flex items-center justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-200">
            <Sparkles size={13} /> Interactive Preview
          </p>
          <h2 className="mt-1 text-2xl font-bold text-white">
            Explore Study Paths
          </h2>
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-400/20 text-blue-200">
          <GraduationCap size={24} />
        </div>
      </div>

      <div className="mt-6 rounded-2xl bg-white p-5 text-slate-900 shadow-lg">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Select Goal to Preview
          </p>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            {active.grades}
          </span>
        </div>

        <div className="mt-4 space-y-2">
          {examPaths.map((exam) => {
            const Icon = exam.icon;
            const isSelected = exam.id === selectedId;
            return (
              <button
                key={exam.id}
                type="button"
                onClick={() => setSelectedId(exam.id)}
                className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${
                  isSelected
                    ? "border-blue-500 bg-blue-50/70 shadow-sm"
                    : "border-slate-100 hover:border-slate-200 hover:bg-slate-50"
                }`}
              >
                <div className={`rounded-lg p-2 ${exam.badgeClass}`}>
                  <Icon size={19} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900">{exam.name}</p>
                  <p className="text-xs text-slate-500">{exam.tag}</p>
                </div>
                <ChevronRight
                  size={17}
                  className={isSelected ? "text-blue-600" : "text-slate-400"}
                />
              </button>
            );
          })}
        </div>

        <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-3.5 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {active.subjects.map((sub) => (
              <span
                key={sub}
                className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 border border-slate-200"
              >
                {sub}
              </span>
            ))}
          </div>
          <p className="text-xs text-slate-600">
            <span className="font-semibold text-slate-800">Topics:</span>{" "}
            {active.sampleChapter}
          </p>
          <p className="text-xs text-blue-700 font-medium">
            {active.practiceMode}
          </p>
        </div>

        <Link
          href={`/demo-test?exam=${active.id}`}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#073568] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-blue-900"
        >
          Start {active.id} Demo Test <ArrowRight size={14} />
        </Link>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-white/10 p-3.5">
          <BookOpen className="mb-1.5 text-blue-200" size={20} />
          <p className="text-sm font-bold text-white">Grade-Layered</p>
          <p className="mt-0.5 text-xs text-blue-100/75">
            Class 6 to 12 depth
          </p>
        </div>
        <div className="rounded-xl bg-white/10 p-3.5">
          <Target className="mb-1.5 text-emerald-200" size={20} />
          <p className="text-sm font-bold text-white">Auto Practice</p>
          <p className="mt-0.5 text-xs text-blue-100/75">
            Instant topic &amp; mix drills
          </p>
        </div>
      </div>
    </div>
  );
}

const rolesInfo = [
  {
    id: "STUDENT",
    title: "Student Portal",
    icon: GraduationCap,
    summary:
      "Self-paced grade-wise learning, instant practice test generation, school mock assessments, and deep analytics.",
    highlights: [
      "Onboarding picks target Exam (JEE, NEET, EAMCET, Foundation) & Class",
      "Auto-generated Practice Tests by Topic, Chapter, Subject, or Full Mix",
      "Timed School Mock & Weekly Tests with detailed solution review",
      "Personal Performance Dashboard, History, Profile & Study Preferences",
    ],
    ctaLabel: "Activate / Sign In as Student",
    ctaHref: "/login",
  },
  {
    id: "SCHOOL_ADMIN",
    title: "School Admin Portal",
    icon: Building2,
    summary:
      "Complete workspace isolated to your school: manage students, author school questions, run mock tests, and download reports.",
    highlights: [
      "Student roster CRUD, Excel bulk upload & activation code generation",
      "Browse read-only Master Question Bank + add/bulk-upload school questions",
      "Create Mock, Weekly & Chapter Tests targeted to specific classes & sections",
      "Click any class in Reports to view and download Class & Student Excel reports",
    ],
    ctaLabel: "Sign In to School Workspace",
    ctaHref: "/login",
  },
  {
    id: "SUPER_ADMIN",
    title: "Super Admin Portal",
    icon: Shield,
    summary:
      "Platform-wide governance over schools, subscriptions, centralized syllabus trees, and the shared Master Question Bank.",
    highlights: [
      "Onboard schools, assign School Admins & configure class exam permissions",
      "Manage School Subscriptions, seat quotas, billing cycles & renewals",
      "Build or bulk-upload grade-layered Syllabi (.xlsx / .docx / .csv)",
      "Multi-grade, multi-format Bulk Question Import, Review & Publishing workflow",
    ],
    ctaLabel: "Open Super Admin Console",
    ctaHref: "/login",
  },
];

export function RoleArchitectureExplorer() {
  const [activeRole, setActiveRole] = useState("STUDENT");
  const current = rolesInfo.find((r) => r.id === activeRole) ?? rolesInfo[0];
  const Icon = current.icon;

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap gap-2 border-b border-slate-100 pb-5">
        {rolesInfo.map((role) => {
          const RIcon = role.icon;
          const active = role.id === activeRole;
          return (
            <button
              key={role.id}
              type="button"
              onClick={() => setActiveRole(role.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                active
                  ? "bg-[#073568] text-white shadow-md"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              <RIcon size={16} />
              {role.title}
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_1.15fr] lg:items-center">
        <div>
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
            <Icon size={25} />
          </div>
          <h3 className="mt-4 text-2xl font-black text-[#082b50]">
            {current.title}
          </h3>
          <p className="mt-3 text-sm leading-7 text-slate-600">
            {current.summary}
          </p>
          <Link
            href={current.ctaHref}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#073568] px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-800"
          >
            {current.ctaLabel} <ArrowRight size={16} />
          </Link>
        </div>

        <div className="grid gap-3">
          {current.highlights.map((item) => (
            <div
              key={item}
              className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 p-4"
            >
              <CheckCircle2
                size={18}
                className="mt-0.5 shrink-0 text-emerald-600"
              />
              <p className="text-sm font-medium text-slate-700">{item}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
