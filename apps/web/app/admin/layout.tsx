import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import LogoutButton from "@/components/LogoutButton";
import NotificationBell from "@/components/NotificationBell";
import PortalSidebarNav from "@/components/PortalSidebarNav";

export default async function AdminLayout({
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

  if (!roles?.some((r) => r.name === "SUPER_ADMIN")) redirect("/unauthorized");

  const cookieStore = await cookies();
  const secondFactorToken = cookieStore.get("pp_sa_2fa")?.value;
  if (!secondFactorToken) {
    redirect("/admin-verify");
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    redirect("/login");
  }

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";
  const verifyRes = await fetch(
    `${apiUrl}/account/super-admin-2fa/check-token?token=${encodeURIComponent(
      secondFactorToken
    )}`,
    {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: "no-store",
    }
  ).catch(() => null);

  const verifyJson = await verifyRes?.json().catch(() => null);
  if (!verifyRes?.ok || !verifyJson?.verified) {
    redirect("/admin-verify");
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="sticky top-0 z-40 flex h-[72px] items-center justify-between border-b border-white/10 bg-[#101d40]/95 px-6 text-white backdrop-blur">
        <Link href="/admin" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-sm font-black shadow-sm">
            PP
          </span>
          <span className="text-xl font-extrabold tracking-tight">
            PRAYAS PREP
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <NotificationBell />
          <span className="hidden rounded-full border border-blue-400/30 bg-blue-500/15 px-3 py-1 text-xs font-bold tracking-wider text-blue-200 sm:inline">
            SUPER ADMIN
          </span>
          <LogoutButton />
        </div>
      </header>
      <div className="flex min-h-[calc(100vh-72px)] flex-col md:flex-row">
        <div className="bg-[#172b45]">
          <PortalSidebarNav
            title="PLATFORM MANAGEMENT"
            items={[
              { href: "/admin", label: "Dashboard", icon: "dashboard", exact: true },
              { href: "/admin/schools", label: "Schools & Access", icon: "schools" },
              { href: "/admin/subscriptions", label: "Subscriptions", icon: "subscriptions" },
              { href: "/admin/syllabus", label: "Syllabus Management", icon: "syllabus" },
              { href: "/admin/question-bank", label: "Master Question Bank", icon: "questions" },
              { href: "/admin/pyqs", label: "PYQ Papers", icon: "pyq" },
              { href: "/admin/tests", label: "Platform Tests", icon: "tests" },
              { href: "/admin/rewards", label: "Rewards & Badges", icon: "rewards" },
              { href: "/admin/notifications", label: "Notifications", icon: "notifications" },
              { href: "/admin/reports", label: "Platform Reports", icon: "reports" },
            ]}
            accountItems={[
              { href: "/admin/profile", label: "Profile", icon: "profile" },
              { href: "/admin/settings", label: "Settings", icon: "settings" },
            ]}
          />
        </div>
        <main className="min-w-0 flex-1 p-5 md:p-8">{children}</main>
      </div>
    </div>
  );
}
