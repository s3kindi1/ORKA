"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Megaphone, DollarSign, Users, Bell, Clock, ArrowRight, TrendingUp } from "lucide-react";
import { listCampaigns, listNotifications, listInfluencers, type Campaign, type Notification } from "@/lib/api";

// ── Shared light-mode helpers ─────────────────────────────────────────

const card = "rounded-xl border border-gray-200 bg-white shadow-sm";
const sectionHeader = "flex items-center justify-between border-b border-gray-100 px-5 py-3.5";

// ── Stat card ─────────────────────────────────────────────────────────

function StatCard({ label, value, icon: Icon, color, sub }: {
  label: string; value: string | number; icon: React.ElementType; color: string; sub?: string;
}) {
  return (
    <div className={`${card} p-5`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-gray-400">{label}</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">{value}</p>
          {sub && <p className="mt-0.5 text-xs text-gray-400">{sub}</p>}
        </div>
        <div className={`rounded-lg p-2.5 ${color}`}>
          <Icon size={17} className="text-white" />
        </div>
      </div>
    </div>
  );
}

// ── Campaign status badge ─────────────────────────────────────────────

const STATUS: Record<Campaign["status"], string> = {
  draft:            "bg-gray-100 text-gray-600",
  pending_approval: "bg-amber-100 text-amber-700",
  approved:         "bg-violet-100 text-violet-700",
  live:             "bg-emerald-100 text-emerald-700",
  completed:        "bg-gray-100 text-gray-500",
};

// ── Rows ──────────────────────────────────────────────────────────────

function CampaignRow({ c }: { c: Campaign }) {
  return (
    <Link href={`/campaigns/${c.id}`}
      className="flex items-center justify-between px-5 py-3 hover:bg-gray-50 transition-colors">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-gray-900">{c.name}</p>
        {c.objective && <p className="mt-0.5 truncate text-xs text-gray-400">{c.objective}</p>}
      </div>
      <span className={`ml-4 shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS[c.status]}`}>
        {c.status.replace("_", " ")}
      </span>
    </Link>
  );
}

const PRIORITY_DOT: Record<string, string> = {
  critical: "bg-red-500", high: "bg-amber-500", medium: "bg-blue-400", low: "bg-gray-300",
};

function NotifRow({ n }: { n: Notification }) {
  return (
    <div className="flex items-start gap-3 px-5 py-3 hover:bg-gray-50">
      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${PRIORITY_DOT[n.priority] ?? "bg-gray-300"}`} />
      <div className="min-w-0">
        <p className={`text-sm font-medium ${n.is_read ? "text-gray-400" : "text-gray-800"}`}>{n.title}</p>
        <p className="mt-0.5 text-xs text-gray-400">{new Date(n.created_at).toLocaleString()}</p>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const campaigns    = useQuery({ queryKey: ["campaigns"],    queryFn: listCampaigns });
  const notifications = useQuery({ queryKey: ["notifications"], queryFn: listNotifications });
  const influencers  = useQuery({ queryKey: ["influencers"],  queryFn: () => listInfluencers({ limit: 5 }) });

  const live    = campaigns.data?.filter((c) => c.status === "live").length ?? 0;
  const pending = campaigns.data?.filter((c) => c.status === "pending_approval").length ?? 0;
  const unread  = notifications.data?.filter((n) => !n.is_read).length ?? 0;

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Campaigns" value={campaigns.data?.length ?? "—"} icon={Megaphone} color="bg-violet-500" sub={`${live} live`} />
        <StatCard label="Pending Approval" value={pending} icon={Clock} color="bg-amber-500" />
        <StatCard label="Influencers" value={influencers.data?.length ?? "—"} icon={Users} color="bg-sky-500" />
        <StatCard label="Unread Alerts" value={unread} icon={Bell} color="bg-rose-500" />
      </div>

      {/* Two-col */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Campaigns */}
        <div className={card}>
          <div className={sectionHeader}>
            <div className="flex items-center gap-2">
              <Megaphone size={14} className="text-gray-400" />
              <h2 className="text-sm font-semibold text-gray-800">Recent Campaigns</h2>
            </div>
            <Link href="/campaigns" className="flex items-center gap-1 text-xs font-medium text-violet-600 hover:underline">
              View all <ArrowRight size={11} />
            </Link>
          </div>
          <div className="divide-y divide-gray-50">
            {campaigns.isLoading && <p className="px-5 py-8 text-center text-sm text-gray-400">Loading…</p>}
            {campaigns.data?.length === 0 && (
              <p className="px-5 py-8 text-center text-sm text-gray-400">
                No campaigns yet.{" "}
                <Link href="/campaigns" className="text-violet-600 hover:underline">Create one</Link>
              </p>
            )}
            {campaigns.data?.slice(0, 5).map((c) => <CampaignRow key={c.id} c={c} />)}
          </div>
        </div>

        {/* Notifications */}
        <div className={card}>
          <div className={sectionHeader}>
            <div className="flex items-center gap-2">
              <Bell size={14} className="text-gray-400" />
              <h2 className="text-sm font-semibold text-gray-800">Notifications</h2>
            </div>
            <Link href="/notifications" className="flex items-center gap-1 text-xs font-medium text-violet-600 hover:underline">
              View all <ArrowRight size={11} />
            </Link>
          </div>
          <div className="divide-y divide-gray-50">
            {notifications.isLoading && <p className="px-5 py-8 text-center text-sm text-gray-400">Loading…</p>}
            {notifications.data?.length === 0 && <p className="px-5 py-8 text-center text-sm text-gray-400">No notifications yet.</p>}
            {notifications.data?.slice(0, 5).map((n) => <NotifRow key={n.id} n={n} />)}
          </div>
        </div>
      </div>

      {/* Influencers */}
      {influencers.data && influencers.data.length > 0 && (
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
            {influencers.data.map((inf) => (
              <div key={inf.id} className="flex items-center gap-4 px-5 py-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xs font-bold uppercase text-violet-600">
                  {inf.platform[0]}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-gray-900">@{inf.handle}</p>
                  <p className="text-xs text-gray-400">{inf.follower_count.toLocaleString()} followers · {inf.avg_engagement_rate}% ER</p>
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
