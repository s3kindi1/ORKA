"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, CheckCheck } from "lucide-react";
import {
  listNotifications,
  markRead,
  markAllRead,
  type Notification,
} from "@/lib/api";

const PRIORITY_DOT: Record<string, string> = {
  critical: "bg-rose-500",
  high: "bg-amber-400",
  medium: "bg-sky-400",
  low: "bg-slate-500",
};

const CATEGORY_BADGE: Record<string, string> = {
  campaign: "bg-violet-500/20 text-violet-300",
  budget: "bg-emerald-500/20 text-emerald-300",
  social: "bg-sky-500/20 text-sky-300",
  ai: "bg-amber-500/20 text-amber-300",
  system: "bg-slate-700 text-slate-300",
};

function NotifCard({
  n,
  onRead,
}: {
  n: Notification;
  onRead: (id: string) => void;
}) {
  return (
    <div
      className={`flex items-start gap-4 rounded-xl border p-4 transition-colors ${
        n.is_read
          ? "border-slate-800 bg-slate-900/50"
          : "border-slate-700 bg-slate-900"
      }`}
    >
      <span
        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${PRIORITY_DOT[n.priority] ?? "bg-slate-500"}`}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p
            className={`text-sm font-medium ${n.is_read ? "text-slate-400" : "text-white"}`}
          >
            {n.title}
          </p>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${CATEGORY_BADGE[n.category] ?? "bg-slate-700 text-slate-300"}`}
          >
            {n.category}
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-400">{n.body}</p>
        <p className="mt-2 text-[10px] text-slate-600">
          {new Date(n.created_at).toLocaleString()}
        </p>
      </div>
      {!n.is_read && (
        <button
          onClick={() => onRead(n.id)}
          className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-white"
          title="Mark as read"
        >
          <Check size={14} />
        </button>
      )}
    </div>
  );
}

export default function NotificationsPage() {
  const qc = useQueryClient();

  const { data: notifications, isLoading } = useQuery({
    queryKey: ["notifications"],
    queryFn: listNotifications,
    refetchInterval: 30_000,
  });

  const markOneMut = useMutation({
    mutationFn: markRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const markAllMut = useMutation({
    mutationFn: markAllRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const unread = notifications?.filter((n) => !n.is_read).length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white">Notifications</h2>
          <p className="mt-0.5 text-sm text-slate-400">
            {unread > 0 ? `${unread} unread` : "All caught up"}
          </p>
        </div>
        {unread > 0 && (
          <button
            onClick={() => markAllMut.mutate()}
            disabled={markAllMut.isPending}
            className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
          >
            <CheckCheck size={13} />
            Mark all read
          </button>
        )}
      </div>

      {isLoading && (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-800" />
          ))}
        </div>
      )}

      {!isLoading && notifications?.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-800 py-20">
          <Bell size={32} className="text-slate-700" />
          <p className="text-sm text-slate-500">No notifications yet.</p>
        </div>
      )}

      {notifications && notifications.length > 0 && (
        <div className="space-y-3">
          {notifications.map((n) => (
            <NotifCard
              key={n.id}
              n={n}
              onRead={(id) => markOneMut.mutate(id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
