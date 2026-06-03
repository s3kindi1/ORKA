"use client";

import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { getUnreadCount, getMe, subscribeNotifications } from "@/lib/api";

export function TopNav({ title }: { title: string }) {
  const qc = useQueryClient();
  const [pulse, setPulse] = useState(false);
  const [toast, setToast] = useState<{ title: string; body: string | null } | null>(null);

  // Polling fallback: refreshes the badge every 30s even if SSE drops.
  const { data: count } = useQuery({
    queryKey: ["notifications", "unread"],
    queryFn: getUnreadCount,
    refetchInterval: 30_000,
  });

  const { data: user } = useQuery({
    queryKey: ["me"],
    queryFn: getMe,
    staleTime: 5 * 60_000,
  });

  // Real-time stream: on each new notification, refresh the badge + feed
  // instantly and surface a toast. Auto-reconnects via the effect cleanup.
  useEffect(() => {
    const unsubscribe = subscribeNotifications((data) => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["notifications", "unread"] });

      const n = data as { title?: string; body?: string } | null;
      if (n && typeof n === "object" && n.title) {
        setToast({ title: n.title, body: n.body ?? null });
      }
      setPulse(true);
    });
    return unsubscribe;
  }, [qc]);

  // Clear the pulse + toast after a beat.
  useEffect(() => {
    if (!pulse) return;
    const t = setTimeout(() => setPulse(false), 1200);
    return () => clearTimeout(t);
  }, [pulse]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const initials = user?.full_name
    ? user.full_name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
    : "?";

  return (
    <header className="glass sticky top-0 z-30 flex h-14 shrink-0 items-center gap-4 border-b border-black/[0.06] px-7">
      <h1 className="flex-1 text-[19px] font-semibold tracking-tight text-gray-900">{title}</h1>

      <Link
        href="/notifications"
        className="relative rounded-full p-1.5 text-gray-400 transition-colors hover:bg-black/[0.05] hover:text-gray-700"
      >
        <Bell size={17} className={pulse ? "animate-[wiggle_0.4s_ease-in-out]" : ""} />
        {count != null && count > 0 && (
          <span
            className={`absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-violet-600 px-1 text-[10px] font-bold text-white ${pulse ? "ring-2 ring-violet-200" : ""}`}
          >
            {count > 9 ? "9+" : count}
          </span>
        )}
      </Link>

      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-xs font-semibold text-white shadow-sm">
        {initials}
      </div>

      {/* Real-time toast (slides in from top-right) */}
      {toast && (
        <Link
          href="/notifications"
          className="fixed right-6 top-16 z-50 flex max-w-xs items-start gap-2.5 rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-lg animate-[slidein_0.25s_ease-out]"
        >
          <span className="mt-0.5 shrink-0 rounded-md bg-violet-50 p-1.5 text-violet-600">
            <Bell size={13} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-gray-900">{toast.title}</p>
            {toast.body && <p className="mt-0.5 line-clamp-2 text-xs text-gray-400">{toast.body}</p>}
          </div>
        </Link>
      )}
    </header>
  );
}
