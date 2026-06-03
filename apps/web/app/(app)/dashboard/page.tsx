"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Megaphone, Users, Bell, Clock, ArrowRight, TrendingUp } from "lucide-react";
import {
  listCampaigns, listNotifications, listInfluencers,
  type Campaign, type Notification, type Influencer,
} from "@/lib/api";
import { dailyCounts, cumulative } from "@/lib/format";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { NotificationsPanel } from "@/components/dashboard/notifications-panel";
import { RecentCampaigns } from "@/components/dashboard/recent-campaigns";
import { OnboardingCard } from "@/components/onboarding/checklist";

const card = "rounded-xl border border-gray-200 bg-white shadow-sm";
const sectionHeader = "flex items-center justify-between border-b border-gray-100 px-5 py-3.5";

// "created in the last 7 days" delta from a list of timestamped records.
function weekDelta(items: { created_at: string }[]): number {
  const cutoff = Date.now() - 7 * 86_400_000;
  return items.filter((i) => new Date(i.created_at).getTime() >= cutoff).length;
}

export default function DashboardPage() {
  // All three queries auto-refresh every 30s — KPI cards stay live without a reload.
  const campaigns = useQuery({
    queryKey: ["campaigns"],
    queryFn: () => listCampaigns(),
    refetchInterval: 30_000,
  });
  const notifications = useQuery({
    queryKey: ["notifications"],
    queryFn: () => listNotifications({ limit: 25 }),
    refetchInterval: 30_000,
  });
  const influencers = useQuery({
    queryKey: ["influencers"],
    queryFn: () => listInfluencers({ limit: 50 }),
    refetchInterval: 30_000,
  });

  const camps: Campaign[] = campaigns.data ?? [];
  const notifs: Notification[] = notifications.data ?? [];
  const infs: Influencer[] = influencers.data ?? [];

  const live = camps.filter((c) => c.status === "live").length;
  const pending = camps.filter((c) => c.status === "pending_approval").length;
  const unread = notifs.filter((n) => !n.is_read).length;

  // Real sparkline series derived from actual record timestamps (last 7 days).
  const campaignSeries = cumulative(dailyCounts(camps.map((c) => c.created_at)), 0);
  const influencerSeries = cumulative(dailyCounts(infs.map((i) => i.created_at)), 0);
  const unreadSeries = dailyCounts(notifs.filter((n) => !n.is_read).map((n) => n.created_at));

  return (
    <div className="space-y-6">
      {/* Getting-started nudge — hides itself once onboarding is done */}
      <OnboardingCard />

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total Campaigns"
          value={campaigns.isLoading ? "—" : camps.length}
          icon={Megaphone}
          color="bg-violet-500"
          delta={camps.length ? { value: weekDelta(camps), label: "this week" } : null}
          series={campaignSeries}
          href="/campaigns"
          loading={campaigns.isLoading}
        />
        <KpiCard
          label="Pending Approval"
          value={campaigns.isLoading ? "—" : pending}
          icon={Clock}
          color="bg-amber-500"
          threshold={{ warn: 3, alert: 6 }}
          href="/campaigns?status=pending_approval"
          loading={campaigns.isLoading}
        />
        <KpiCard
          label="Influencers"
          value={influencers.isLoading ? "—" : infs.length}
          icon={Users}
          color="bg-sky-500"
          delta={infs.length ? { value: weekDelta(infs), label: "this week" } : null}
          series={influencerSeries}
          href="/influencers"
          loading={influencers.isLoading}
        />
        <KpiCard
          label="Unread Alerts"
          value={notifications.isLoading ? "—" : unread}
          icon={Bell}
          color="bg-rose-500"
          threshold={{ warn: 5, alert: 10 }}
          series={unreadSeries}
          href="/notifications"
          loading={notifications.isLoading}
        />
      </div>

      {/* Two-col: campaigns + notifications */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <RecentCampaigns limit={5} />
        <NotificationsPanel limit={6} />
      </div>

      {/* Top influencers */}
      {infs.length > 0 && (
        <div className={card}>
          <div className={sectionHeader}>
            <div className="flex items-center gap-2">
              <TrendingUp size={14} className="text-gray-400" />
              <h2 className="text-sm font-semibold text-gray-800">Top Influencers</h2>
            </div>
            <Link href="/influencers" className="flex items-center gap-1 text-xs font-medium text-violet-600 hover:underline">
              View all <ArrowRight size={11} />
            </Link>
          </div>
          <div className="divide-y divide-gray-50">
            {infs.slice(0, 5).map((inf) => (
              <div key={inf.id} className="flex items-center gap-4 px-5 py-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xs font-bold uppercase text-violet-600">
                  {inf.platform[0]}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-gray-900">@{inf.handle}</p>
                  <p className="text-xs text-gray-400">
                    {inf.follower_count.toLocaleString()} followers · {inf.avg_engagement_rate}% ER
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs capitalize text-gray-600">{inf.tier}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
