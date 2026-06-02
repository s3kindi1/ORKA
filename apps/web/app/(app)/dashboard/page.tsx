"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  Megaphone,
  DollarSign,
  Users,
  Bell,
  TrendingUp,
  ArrowRight,
  Clock,
} from "lucide-react";
import {
  listCampaigns,
  listNotifications,
  listInfluencers,
  type Campaign,
  type Notification,
} from "@/lib/api";

function StatCard({
  label,
  value,
  icon: Icon,
  color,
  sub,
}: {
  label: string;
  value: string | number;
  icon: React.ElementType;
  color: string;
  sub?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            {label}
          </p>
          <p className="mt-2 text-3xl font-bold text-white">{value}</p>
          {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
        </div>
        <div className={`rounded-lg p-2.5 ${color}`}>
          <Icon size={18} className="text-white" />
        </div>
      </div>
    </div>
  );
}

const STATUS_COLORS: Record<Campaign["status"], string> = {
  draft: "bg-slate-700 text-slate-300",
  pending_approval: "bg-amber-500/20 text-amber-300",
  approved: "bg-violet-500/20 text-violet-300",
  live: "bg-emerald-500/20 text-emerald-300",
  completed: "bg-slate-600 text-slate-400",
};

function CampaignRow({ c }: { c: Campaign }) {
  return (
    <Link
      href={`/campaigns/${c.id}`}
      className="flex items-center justify-between rounded-lg px-4 py-3 transition-colors hover:bg-slate-800"
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-white">{c.name}</p>
        {c.objective && (
          <p className="mt-0.5 truncate text-xs text-slate-400">{c.objective}</p>
        )}
      </div>
      <span
        className={`ml-4 shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[c.status]}`}
      >
        {c.status.replace("_", " ")}
      </span>
    </Link>
  );
}

function NotifRow({ n }: { n: Notification }) {
  const priorityDot =
    n.priority === "critical"
      ? "bg-rose-500"
      : n.priority === "high"
        ? "bg-amber-500"
        : "bg-slate-600";
  return (
    <div className="flex items-start gap-3 rounded-lg px-4 py-3 hover:bg-slate-800">
      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${priorityDot}`} />
      <div className="min-w-0">
        <p
          className={`text-sm font-medium ${n.is_read ? "text-slate-400" : "text-white"}`}
        >
          {n.title}
        </p>
        <p className="mt-0.5 text-xs text-slate-500">
          {new Date(n.created_at).toLocaleString()}
        </p>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const campaigns = useQuery({ queryKey: ["campaigns"], queryFn: listCampaigns });
  const notifications = useQuery({
    queryKey: ["notifications"],
    queryFn: listNotifications,
  });
  const influencers = useQuery({
    queryKey: ["influencers"],
    queryFn: () => listInfluencers({ limit: 5 }),
  });

  const live = campaigns.data?.filter((c) => c.status === "live").length ?? 0;
  const pending =
    campaigns.data?.filter((c) => c.status === "pending_approval").length ?? 0;
  const unread = notifications.data?.filter((n) => !n.is_read).length ?? 0;

  return (
    <div className="space-y-8">
      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Campaigns"
          value={campaigns.data?.length ?? "—"}
          icon={Megaphone}
          color="bg-violet-600"
          sub={`${live} live`}
        />
        <StatCard
          label="Pending Approval"
          value={pending}
          icon={Clock}
          color="bg-amber-600"
        />
        <StatCard
          label="Influencers"
          value={influencers.data?.length ?? "—"}
          icon={Users}
          color="bg-sky-600"
        />
        <StatCard
          label="Notifications"
          value={unread}
          icon={Bell}
          color="bg-rose-600"
          sub="unread"
        />
      </div>

      {/* Two-col */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent campaigns */}
        <div className="rounded-xl border border-slate-800 bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <div className="flex items-center gap-2">
              <Megaphone size={15} className="text-slate-400" />
              <h2 className="text-sm font-semibold text-white">
                Recent Campaigns
              </h2>
            </div>
            <Link
              href="/campaigns"
              className="flex items-center gap-1 text-xs text-violet-400 hover:underline"
            >
              View all <ArrowRight size={12} />
            </Link>
          </div>
          <div className="divide-y divide-slate-800/60">
            {campaigns.isLoading && (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                Loading…
              </p>
            )}
            {campaigns.data?.length === 0 && (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                No campaigns yet.{" "}
                <Link href="/campaigns" className="text-violet-400 hover:underline">
                  Create one
                </Link>
              </p>
            )}
            {campaigns.data?.slice(0, 5).map((c) => (
              <CampaignRow key={c.id} c={c} />
            ))}
          </div>
        </div>

        {/* Recent notifications */}
        <div className="rounded-xl border border-slate-800 bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <div className="flex items-center gap-2">
              <Bell size={15} className="text-slate-400" />
              <h2 className="text-sm font-semibold text-white">
                Notifications
              </h2>
            </div>
            <Link
              href="/notifications"
              className="flex items-center gap-1 text-xs text-violet-400 hover:underline"
            >
              View all <ArrowRight size={12} />
            </Link>
          </div>
          <div className="divide-y divide-slate-800/60">
            {notifications.isLoading && (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                Loading…
              </p>
            )}
            {notifications.data?.length === 0 && (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                No notifications yet.
              </p>
            )}
            {notifications.data?.slice(0, 5).map((n) => (
              <NotifRow key={n.id} n={n} />
            ))}
          </div>
        </div>
      </div>

      {/* Influencer quick stats */}
      {influencers.data && influencers.data.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <div className="flex items-center gap-2">
              <TrendingUp size={15} className="text-slate-400" />
              <h2 className="text-sm font-semibold text-white">
                Top Influencers
              </h2>
            </div>
            <Link
              href="/influencers"
              className="flex items-center gap-1 text-xs text-violet-400 hover:underline"
            >
              View all <ArrowRight size={12} />
            </Link>
          </div>
          <div className="divide-y divide-slate-800/60">
            {influencers.data.map((inf) => (
              <div
                key={inf.id}
                className="flex items-center gap-4 px-5 py-3"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-600/20 text-xs font-bold text-violet-300 uppercase">
                  {inf.platform[0]}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white">
                    @{inf.handle}
                  </p>
                  <p className="text-xs text-slate-400">
                    {inf.follower_count.toLocaleString()} followers ·{" "}
                    {inf.avg_engagement_rate}% ER
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-xs capitalize text-slate-300">
                  {inf.tier}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
