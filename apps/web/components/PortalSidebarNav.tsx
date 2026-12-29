"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  CreditCard,
  BookOpen,
  FileQuestion,
  BarChart3,
  Users,
  ClipboardList,
  User,
  Settings,
  Menu,
  X,
  ChevronRight,
  Award,
  Bell,
  BookMarked,
} from "lucide-react";

const iconMap = {
  dashboard: LayoutDashboard,
  schools: Building2,
  subscriptions: CreditCard,
  syllabus: BookOpen,
  questions: FileQuestion,
  pyq: BookMarked,
  reports: BarChart3,
  students: Users,
  tests: ClipboardList,
  rewards: Award,
  notifications: Bell,
  profile: User,
  settings: Settings,
};

export type NavLinkItem = {
  href: string;
  label: string;
  icon: keyof typeof iconMap;
  exact?: boolean;
};

export default function PortalSidebarNav({
  title,
  items,
  accountItems,
}: {
  title: string;
  items: NavLinkItem[];
  accountItems: NavLinkItem[];
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const renderLink = (item: NavLinkItem, onSelect?: () => void) => {
    const Icon = iconMap[item.icon];
    const active = item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`);

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onSelect}
        className={`group flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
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
          <span>{item.label}</span>
        </span>
        {active && <ChevronRight size={14} className="text-blue-100" />}
      </Link>
    );
  };

  return (
    <>
      {/* Mobile compact navigation bar */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-white md:hidden">
        <span className="text-xs font-bold tracking-widest text-blue-300">
          {title}
        </span>
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-semibold"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X size={15} /> : <Menu size={15} />}
          {mobileOpen ? "Close" : "Menu"}
        </button>
      </div>

      {/* Mobile slide-down drawer */}
      {mobileOpen && (
        <div className="border-b border-white/10 px-4 pb-4 pt-2 text-white md:hidden">
          <nav className="space-y-1.5">
            {items.map((item) => renderLink(item, () => setMobileOpen(false)))}
          </nav>
          <div className="mt-4 border-t border-white/10 pt-3">
            <p className="mb-2 text-[11px] font-bold tracking-widest text-blue-300/80">
              ACCOUNT
            </p>
            <nav className="space-y-1.5">
              {accountItems.map((item) =>
                renderLink(item, () => setMobileOpen(false))
              )}
            </nav>
          </div>
        </div>
      )}

      {/* Desktop persistent sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between p-5 text-white md:flex">
        <div>
          <p className="mb-4 px-2 text-[11px] font-bold tracking-widest text-blue-300/90">
            {title}
          </p>
          <nav className="space-y-1.5">{items.map((item) => renderLink(item))}</nav>
        </div>

        <div className="mt-8 border-t border-white/10 pt-4">
          <p className="mb-2 px-2 text-[11px] font-bold tracking-widest text-blue-300/80">
            ACCOUNT
          </p>
          <nav className="space-y-1.5">
            {accountItems.map((item) => renderLink(item))}
          </nav>
        </div>
      </aside>
    </>
  );
}
