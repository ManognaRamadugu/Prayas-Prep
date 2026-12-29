"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  Bell,
  BellRing,
  CheckCheck,
  ClipboardList,
  Crown,
  Flame,
  Megaphone,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

export type UserNotification = {
  id: string;
  role_target: string;
  category: string;
  title: string;
  body: string;
  action_url: string | null;
  metadata?: Record<string, any>;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
};

function formatTimeAgo(iso: string) {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function getCategoryVisual(category: string) {
  switch (category) {
    case "BADGE_EARNED":
      return { icon: Award, bg: "bg-amber-50 text-amber-600" };
    case "TEST_ASSIGNED":
    case "MOCK_TEST":
      return { icon: ClipboardList, bg: "bg-blue-50 text-blue-600" };
    case "TEST_RESULT":
      return { icon: Sparkles, bg: "bg-emerald-50 text-emerald-600" };
    case "SUBSCRIPTION_UPDATE":
    case "SUBSCRIPTION_ALERT":
      return { icon: Crown, bg: "bg-purple-50 text-purple-600" };
    case "CAPACITY_ALERT":
      return { icon: ShieldAlert, bg: "bg-rose-50 text-rose-600" };
    case "STUDENT_ACTIVATED":
      return { icon: UserCheck, bg: "bg-teal-50 text-teal-600" };
    case "STREAK_REMINDER":
      return { icon: Flame, bg: "bg-orange-50 text-orange-600" };
    case "ANNOUNCEMENT":
      return { icon: Megaphone, bg: "bg-indigo-50 text-indigo-600" };
    default:
      return { icon: Bell, bg: "bg-slate-100 text-slate-600" };
  }
}

export default function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<UserNotification[]>([]);
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | "unsupported">("default");
  const containerRef = useRef<HTMLDivElement>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setBrowserPerm(window.Notification.permission);
    } else {
      setBrowserPerm("unsupported");
    }
  }, []);

  const loadNotifications = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await apiFetch<{ unreadCount: number; notifications: UserNotification[] }>(
        "/notifications/mine?limit=25"
      );
      const list = data.notifications ?? [];

      if (initializedRef.current) {
        const newlyArrived = list.filter(
          (n) => !n.is_read && !seenIdsRef.current.has(n.id)
        );
        if (
          newlyArrived.length > 0 &&
          typeof window !== "undefined" &&
          "Notification" in window &&
          window.Notification.permission === "granted"
        ) {
          const latest = newlyArrived[0];
          try {
            new window.Notification(latest.title, { body: latest.body });
          } catch {
            // Browser popup blocked/unsupported in context
          }
        }
      } else {
        initializedRef.current = true;
      }

      for (const n of list) seenIdsRef.current.add(n.id);
      setItems(list);
      setUnreadCount(Number(data.unreadCount ?? 0));
    } catch {
      // Ignore transient auth/network errors in header polling
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications(true);
    const id = setInterval(() => loadNotifications(true), 45_000);
    return () => clearInterval(id);
  }, [loadNotifications]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  async function handleEnableBrowserAlerts() {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    try {
      const perm = await window.Notification.requestPermission();
      setBrowserPerm(perm);
      if (perm === "granted") {
        new window.Notification("Prayas Prep Notifications Enabled", {
          body: "You will receive important test, milestone, and account alerts here.",
        });
      }
    } catch {
      // Ignore
    }
  }

  async function handleMarkAllRead() {
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    try {
      await apiFetch("/notifications/read-all", { method: "PATCH" });
    } catch {
      loadNotifications(true);
    }
  }

  async function handleOpenItem(item: UserNotification) {
    if (!item.is_read) {
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      apiFetch(`/notifications/${item.id}/read`, { method: "PATCH" }).catch(() => {});
    }
    setOpen(false);
    if (item.action_url) {
      router.push(item.action_url);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) loadNotifications(true);
        }}
        aria-label="Open notifications"
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-blue-100 transition hover:bg-white/20 hover:text-white"
      >
        <Bell size={17} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-extrabold text-[#061f40] shadow">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2.5 w-[340px] sm:w-[380px] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl z-50">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/90 px-4 py-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Notifications</h3>
              <p className="text-[11px] text-slate-500">
                {unreadCount > 0 ? `${unreadCount} unread update${unreadCount === 1 ? "" : "s"}` : "You are all caught up"}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50"
              >
                <CheckCheck size={14} /> Mark all read
              </button>
            )}
          </div>

          {browserPerm === "default" && (
            <div className="flex items-center justify-between gap-2 border-b border-blue-100 bg-blue-50/70 px-4 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-medium text-blue-900">
                <BellRing size={14} className="text-blue-600 shrink-0" />
                Enable desktop push popups?
              </span>
              <button
                type="button"
                onClick={handleEnableBrowserAlerts}
                className="rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-700"
              >
                Allow
              </button>
            </div>
          )}

          <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100">
            {loading && items.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">Loading alerts...</div>
            ) : items.length === 0 ? (
              <div className="p-8 text-center">
                <Bell size={24} className="mx-auto mb-2 text-slate-300" />
                <p className="text-sm font-semibold text-slate-700">No notifications yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Important test updates, milestones, and account alerts appear here.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const { icon: Icon, bg } = getCategoryVisual(item.category);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleOpenItem(item)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${
                      !item.is_read ? "bg-blue-50/35" : "bg-white"
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${bg}`}
                    >
                      <Icon size={16} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold text-slate-900">
                          {item.title}
                        </p>
                        {!item.is_read && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                        {item.body}
                      </p>
                      <p className="mt-1 text-[10px] font-medium text-slate-400">
                        {formatTimeAgo(item.created_at)}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
