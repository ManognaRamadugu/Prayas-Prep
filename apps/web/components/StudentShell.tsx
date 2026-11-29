"use client";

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
} from "lucide-react";
import LogoutButton from "@/components/LogoutButton";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/learn", label: "Syllabus & Learn", icon: BookOpen },
  { href: "/practice", label: "Topic Practice", icon: PenTool },
  { href: "/tests", label: "Mock & School Tests", icon: ClipboardList },
  { href: "/performance", label: "Performance", icon: BarChart3 },
  { href: "/history", label: "History", icon: History },
];

const accountItems = [
  { href: "/profile", label: "My Profile", icon: User },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function StudentShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  const renderItem = (item: {
    href: string;
    label: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
  }) => {
    const Icon = item.icon;
    const active =
      pathname === item.href ||
      (item.href !== "/dashboard" && pathname.startsWith(item.href));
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
            </nav>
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
    </div>
  );
}
