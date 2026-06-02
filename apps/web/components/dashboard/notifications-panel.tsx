"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight, Bell, Check, CheckCheck, Megaphone, DollarSign,
  Sparkles, Radio, Settings2, Plug, type LucideIcon,
} from "lucide-react";
import { listNotifications, markRead, markAllRead, type Notification } from "@/lib/api";
import { timeAgo } from "@/lib/format";

// ── Category presentation ─────────────────────────────────────────────

const CATEGORY_ICON: Record<string, LucideIcon> = {
  campaign: Megaphone,
  budget: DollarSign,
  ai: Sparkles,
  social: Radio,
  system: Settings2,
  report: Plug,
};

const CATEGORY_CHIP: Record<string, string> = {
  campaign: "bg-violet-50 text-violet-600",
  budget: "bg-emerald-50 text-emerald-600",
  ai: "bg-fuchsia-50 text-fuchsia-600",
  social: "bg-sky-50 text-sky-600",
  system: "bg-gray-100 text-gray-500",
  report: "bg-amber-50 text-amber-600",
};

const PRIORITY_BORDER: Record<string, string> = {
  critical: "border-l-red-500",
  high: "border-l-amber-500",
  medium: "border-l-violet-500",
  low: "border-l-gray-300",
};

// Filter pills — "All" plus the categories users care about on the dashboard.
const FILTERS = [
  { key: "all", label: "All" },
  { key: "campaign", label: "Campaigns" },
  { key: "budget", label: "Budgets" },
  { key: "ai", label: "AI" },
  { key: "social", label: "Social" },
] as const;
type FilterKey = (typeof FILTERS)[number]["key"];

// ── Row ───────────────────────────────────────────────────────────────

function NotifRow({
  n,
  onRead,
}: {
  n: Notification;
  onRead: (id: string) => void;
}) {
  const Icon = CATEGORY_ICON[n.category] ?? Bell;
  const chip = CATEGORY_CHIP[n.category] ?? "bg-gray-100 text-gray-500";
  const border = n.is_read ? "border-l-transparent" : PRIORITY_BORDER[n.priority] ?? "border-l-violet-500";

  const inner = (
    <div
      className={`flex items-start gap-3 border-l-2 ${border} ${n.is_read ? "bg-white" : "bg-violet-50/30"} px-4 py-3 transition-colors hover:bg-gray-50`}
    >
      <span className={`mt-0.5 shrink-0 rounded-md p-1.5 ${chip}`}>
        <Icon size={13} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className={`truncate text-sm font-medium ${n.is_read ? "text-gray-500" : "text-gray-900"}`}>
            {n.title}
          </p>
          {!n.is_read && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" />}
        </div>
        {n.body && <p className="mt-0.5 line-clamp-2 text-xs text-gray-400">{n.body}</p>}
        <p className="mt-1 text-[11px] text-gray-300">{timeAgo(n.created_at)}</p>
      </div>
      {!n.is_read && (
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onRead(n.id);
          }}
          title="Mark as read"
          className="shrink-0 rounded p-1 text-gray-300 opacity-0 transition-opacity hover:bg-gray-100 hover:text-violet-600 group-hover:opacity-100"
        >
          <Check size={13} />
        </button>
      )}
    </div>
  );

  // Deep-link the whole row if the notification carries an action_url.
  return n.action_url ? (
    <Link href={n.action_url} className="group block">
      {inner}
    </Link>
  ) : (
    <div className="group">{inner}</div>
  );
}

// ── Panel ─────────────────────────────────────────────────────────────

export function NotificationsPanel({ limit = 6 }: { limit?: number }) {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<FilterKey>("all");

  // Auto-refreshes every 30s; SSE in the top-nav invalidates this query for
  // instant updates when a notification arrives.
  const { data, isLoading } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => listNotifications({ limit: 25 }),
    refetchInterval: 30_000,
  });

  const read = useMutation({
    mutationFn: markRead,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["notifications", "unread"] });
    },
  });

  const readAll = useMutation({
    mutationFn: markAllRead,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["notifications", "unread"] });
    },
  });

  const filtered = (data ?? []).filter(
    (n) => filter === "all" || n.category === filter,
  );
  const shown = filtered.slice(0, limit);
  const hasUnread = (data ?? []).some((n) => !n.is_read);

  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Bell size={14} className="text-gray-400" />
          <h2 className="text-sm font-semibold text-gray-800">Notifications</h2>
        </div>
        <div className="flex items-center gap-3">
          {hasUnread && (
            <button
              onClick={() => readAll.mutate()}
              disabled={readAll.isPending}
              className="flex items-center gap-1 text-xs font-medium text-gray-400 hover:text-violet-600 disabled:opacity-50"
            >
              <CheckCheck size={12} /> Mark all read
            </button>
          )}
          <Link href="/notifications" className="flex items-center gap-1 text-xs font-medium text-violet-600 hover:underline">
            View all <ArrowRight size={11} />
          </Link>
        </div>
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap gap-1.5 border-b border-gray-50 px-4 py-2.5">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
              filter === f.key
                ? "bg-violet-600 text-white"
                : "bg-gray-100 text-gray-500 hover:bg-gray-200"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="divide-y divide-gray-50">
        {isLoading && <p className="px-5 py-8 text-center text-sm text-gray-400">Loading…</p>}
        {!isLoading && shown.length === 0 && (
          <p className="px-5 py-10 text-center text-sm text-gray-400">
            {filter === "all" ? "No notifications yet." : `No ${filter} notifications.`}
          </p>
        )}
        {shown.map((n) => (
          <NotifRow key={n.id} n={n} onRead={(id) => read.mutate(id)} />
        ))}
      </div>
    </div>
  );
}
