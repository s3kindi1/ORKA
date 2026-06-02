"use client";

import { Bell } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { getUnreadCount, getMe } from "@/lib/api";

export function TopNav({ title }: { title: string }) {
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

  const initials = user?.full_name
    ? user.full_name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "?";

  return (
    <header className="flex h-14 shrink-0 items-center gap-4 border-b border-slate-800 bg-slate-900 px-6">
      <h1 className="flex-1 text-sm font-semibold text-white">{title}</h1>

      <Link href="/notifications" className="relative text-slate-400 hover:text-white">
        <Bell size={18} />
        {count != null && count > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-violet-600 text-[10px] font-bold text-white">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </Link>

      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-violet-600 text-xs font-semibold text-white">
        {initials}
      </div>
    </header>
  );
}
