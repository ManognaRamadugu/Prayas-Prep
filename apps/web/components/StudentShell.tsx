"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  BookOpen,
  PenTool,
  ClipboardList,
  BarChart3,
  History,
  User,
  Settings,
  ChevronRight,
  Award,
  Crown,
  Lock,
  Sparkles,
  BookMarked,
} from "lucide-react";
import LogoutButton from "@/components/LogoutButton";
import SubscriptionModal from "@/components/SubscriptionModal";
import NotificationBell from "@/components/NotificationBell";
import { apiFetch } from "@/lib/api";

const lockedFeaturePaths = new Set([
  "/learn",
  "/practice",
  "/pyq",
  "/tests",
  "/performance",
  "/history",
  "/rewards",
]);

const baseNavItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/learn", label: "Syllabus & Learn", icon: BookOpen },
  { href: "/practice", label: "Topic Practice", icon: PenTool },
  { href: "/pyq", label: "Previous Year Qs", icon: BookMarked },
  { href: "/tests", label: "Mock & School Tests", icon: ClipboardList },
  { href: "/performance", label: "Performance", icon: BarChart3 },
  { href: "/history", label: "History", icon: History },
];

const rewardsNavItem = {
  href: "/rewards",
  label: "Rewards & Badges",
  icon: Award,
};

const accountItems = [
  { href: "/profile", label: "My Profile", icon: User },
  { href: "/settings", label: "Settings", icon: Settings },
];

type StudentAccess = {
  hasFullAccess: boolean;
  accessType: "SCHOOL" | "DEV_FREE" | "SUBSCRIBED" | "DEMO_ONLY";
  demoTestsUsed: number;
  demoTestsLimit: number;
  demoTestsRemaining: number;
};

export default function StudentShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [isIndividual, setIsIndividual] = useState(false);
  const [access, setAccess] = useState<StudentAccess | null>(null);
  const [showSubModal, setShowSubModal] = useState(false);
  const [subReason, setSubReason] = useState("");

  async function loadAccess() {
    let res = await apiFetch<{
      learnerType?: string;
      schoolStudent?: any;
      access?: StudentAccess;
    }>("/student/profile").catch(() => null);

    if (!res) {
      const roleRes = await apiFetch<{ roles?: string[] }>(
        "/student/ensure-b2c-role",
        { method: "POST" }
      ).catch(() => null);
      if (roleRes?.roles?.includes("STUDENT")) {
        res = await apiFetch<{
          learnerType?: string;
          schoolStudent?: any;
          access?: StudentAccess;
        }>("/student/profile").catch(() => null);
      }
    }

    if (!res) return;
    setIsIndividual(res.learnerType === "INDIVIDUAL" || !res.schoolStudent);
    if (res.access) {
      setAccess(res.access);
      if (
        !res.access.hasFullAccess &&
        Array.from(lockedFeaturePaths).some((p) => pathname.startsWith(p))
      ) {
        setSubReason(
          "Subscribe to unlock full access to syllabus, unlimited practice, timed mock tests, analytics, and badges."
        );
        setShowSubModal(true);
      }
    }
  }

  useEffect(() => {
    setMounted(true);
    void loadAccess();
  }, [pathname]);

  const navItems = isIndividual ? [...baseNavItems, rewardsNavItem] : baseNavItems;
  const isLockedMode = Boolean(access && !access.hasFullAccess);

  const renderItem = (item: {
    href: string;
    label: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
  }) => {
    const Icon = item.icon;
    const active =
      mounted &&
      (pathname === item.href ||
        (item.href !== "/dashboard" && pathname.startsWith(item.href)));
    const itemLocked = isLockedMode && lockedFeaturePaths.has(item.href);

    if (itemLocked) {
      return (
        <button
          key={item.href}
          type="button"
          onClick={() => {
            setSubReason(
              `Subscribe to unlock ${item.label}. ${
                access && access.demoTestsRemaining > 0
                  ? `You still have ${access.demoTestsRemaining} of ${access.demoTestsLimit} free demo tests left.`
                  : "You have completed all 3 free demo tests."
              }`
            );
            setShowSubModal(true);
          }}
          className="group flex shrink-0 items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-blue-100/60 transition-all hover:bg-white/10 hover:text-white"
        >
          <span className="flex items-center gap-2.5">
            <Icon size={17} className="text-blue-300/60" />
            {item.label}
          </span>
          <Lock size={13} className="text-blue-300/75" />
        </button>
      );
    }

    return (
      <Link
        key={item.href}
        href={item.href}
        className={`group flex shrink-0 items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
          active
            ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-950/25"
            : "text-blue-100/85 hover:bg-white/10 hover:text-white"
        }`}
      >
        <span className="flex items-center gap-2.5">
          <Icon
            size={17}
            className={
              active ? "text-white" : "text-blue-300/80 group-hover:text-white"
            }
          />
          {item.label}
        </span>
        {active && (
          <ChevronRight size={14} className="hidden text-blue-100 md:inline" />
        )}
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="sticky top-0 z-40 flex h-[72px] items-center justify-between border-b border-white/10 bg-[#061f40]/95 px-6 text-white backdrop-blur">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-sm font-black shadow-sm">
            PP
          </span>
          <span className="text-xl font-extrabold tracking-tight">
            PRAYAS PREP
          </span>
        </Link>
        <div className="flex items-center gap-3">
          {isLockedMode && (
            <button
              type="button"
              onClick={() => {
                setSubReason("");
                setShowSubModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/40 bg-blue-600 px-3 py-1 text-xs font-bold text-white shadow-sm transition hover:bg-blue-500"
            >
              <Crown size={13} /> Subscribe
            </button>
          )}
          <NotificationBell />
          <span className="hidden rounded-full border border-blue-400/30 bg-blue-500/15 px-3 py-1 text-xs font-bold tracking-wider text-blue-200 sm:inline">
            STUDENT PORTAL
          </span>
          <LogoutButton />
        </div>
      </header>

      <div className="flex min-h-[calc(100vh-72px)] flex-col md:flex-row">
        <aside className="flex w-full shrink-0 flex-col justify-between bg-[#082b50] p-4 text-white md:w-64 md:p-5">
          <div>
            <p className="mb-3 hidden px-2 text-[11px] font-bold tracking-widest text-blue-300 md:block">
              MY PREPARATION
            </p>
            <nav className="flex gap-2 overflow-x-auto pb-1 md:flex-col md:pb-0">
              {navItems.map(renderItem)}
              {isLockedMode && (
                <Link
                  href="/demo-test"
                  className="group flex shrink-0 items-center justify-between gap-2.5 rounded-xl border border-blue-400/30 bg-blue-500/15 px-3 py-2.5 text-sm font-semibold text-blue-100 hover:bg-blue-500/25"
                >
                  <span className="flex items-center gap-2.5">
                    <Sparkles size={17} className="text-sky-300" />
                    Demo Tests ({access?.demoTestsRemaining ?? 0}/
                    {access?.demoTestsLimit ?? 3})
                  </span>
                </Link>
              )}
            </nav>

            {isLockedMode && (
              <button
                type="button"
                onClick={() => {
                  setSubReason("");
                  setShowSubModal(true);
                }}
                className="mt-4 hidden w-full items-center justify-center gap-2 rounded-xl border border-blue-400/30 bg-gradient-to-r from-blue-600 to-indigo-500 px-3.5 py-2.5 text-xs font-extrabold text-white shadow-md transition hover:from-blue-500 hover:to-indigo-400 md:flex"
              >
                <Crown size={15} /> Unlock Full Access
              </button>
            )}
          </div>

          <div className="mt-3 border-t border-white/10 pt-3 md:mt-8 md:pt-4">
            <p className="mb-2 hidden px-2 text-[11px] font-bold tracking-widest text-blue-300/80 md:block">
              ACCOUNT
            </p>
            <nav className="flex gap-2 overflow-x-auto md:flex-col">
              {accountItems.map(renderItem)}
            </nav>
          </div>
        </aside>

        <main className="min-w-0 flex-1 p-5 md:p-8">{children}</main>
      </div>

      <SubscriptionModal
        open={showSubModal}
        onClose={() => setShowSubModal(false)}
        reason={subReason}
        onUpdated={() => void loadAccess()}
      />
    </div>
  );
}
