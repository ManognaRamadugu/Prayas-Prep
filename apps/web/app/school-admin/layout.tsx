import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import LogoutButton from "@/components/LogoutButton";
import NotificationBell from "@/components/NotificationBell";
import PortalSidebarNav from "@/components/PortalSidebarNav";

export default async function SchoolAdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: assignments, error } = await supabase
    .from("user_roles")
    .select("role_id")
    .eq("user_id", user.id);

  if (error || !assignments?.length) redirect("/unauthorized");

  const { data: roles } = await supabase
    .from("roles")
    .select("name")
    .in(
      "id",
      assignments.map((r) => r.role_id)
    );

  if (!roles?.some((r) => r.name === "SCHOOL_ADMIN")) redirect("/unauthorized");

  const { data: memberships, error: membershipError } = await supabase
    .from("school_memberships")
    .select("id")
    .eq("user_id", user.id)
    .eq("membership_role", "SCHOOL_ADMIN")
    .eq("status", "ACTIVE");

  if (membershipError || memberships?.length !== 1) redirect("/unauthorized");

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="sticky top-0 z-40 flex h-[72px] items-center justify-between border-b border-white/10 bg-[#073568]/95 px-6 text-white backdrop-blur">
        <Link href="/school-admin" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500 text-sm font-black shadow-sm">
            PP
          </span>
          <span className="text-xl font-extrabold tracking-tight">
            PRAYAS PREP
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <NotificationBell />
          <span className="hidden rounded-full border border-blue-300/30 bg-blue-500/20 px-3 py-1 text-xs font-bold tracking-wider text-blue-100 sm:inline">
            SCHOOL ADMIN
          </span>
          <LogoutButton />
        </div>
      </header>
      <div className="flex min-h-[calc(100vh-72px)] flex-col md:flex-row">
        <div className="bg-[#082b50]">
          <PortalSidebarNav
            title="SCHOOL WORKSPACE"
            items={[
              { href: "/school-admin", label: "Dashboard", icon: "dashboard", exact: true },
              { href: "/school-admin/students", label: "Students", icon: "students" },
              { href: "/school-admin/question-bank", label: "Question Bank", icon: "questions" },
              { href: "/school-admin/tests", label: "Tests & Assessments", icon: "tests" },
              { href: "/school-admin/reports", label: "Reports & Analytics", icon: "reports" },
            ]}
            accountItems={[
              { href: "/school-admin/profile", label: "Profile", icon: "profile" },
              { href: "/school-admin/settings", label: "Settings", icon: "settings" },
            ]}
          />
        </div>
        <main className="min-w-0 flex-1 p-5 md:p-8">{children}</main>
      </div>
    </div>
  );
}
