"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Megaphone, CheckCircle2, Clock, Users, Wallet, TrendingUp, ChevronRight,
  ArrowUpRight, Boxes, Lock, Globe, ArrowRight, type LucideIcon,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartLegend, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import {
  listCampaigns, listSpaces, getBudgetOverview,
  type Campaign, type Space, type BudgetOverview,
} from "@/lib/api";

// ─────────────────────────────────────────────────────────────────────
// Demo data (marked dummy so the layout can be evaluated).
// ─────────────────────────────────────────────────────────────────────

type Status = "active" | "pending" | "completed" | "blocked";
type Priority = "high" | "medium" | "low";

type Accent = "blue" | "emerald" | "amber" | "sky";
const ACCENT: Record<Accent, { chip: string; text: string; stroke: string }> = {
  blue:    { chip: "bg-blue-50 text-blue-600",      text: "text-blue-600",    stroke: "#2563eb" },
  emerald: { chip: "bg-emerald-50 text-emerald-600", text: "text-emerald-600", stroke: "#059669" },
  amber:   { chip: "bg-amber-50 text-amber-600",   text: "text-amber-600",   stroke: "#d97706" },
  sky:     { chip: "bg-sky-50 text-sky-600",       text: "text-sky-600",     stroke: "#0284c7" },
};

const KPIS: { label: string; value: number; icon: LucideIcon; accent: Accent; delta: string; series: number[] }[] = [
  { label: "Total Projects", value: 12, icon: Megaphone, accent: "blue", delta: "+3 this week", series: [4, 5, 5, 7, 8, 10, 12] },
  { label: "Active", value: 7, icon: TrendingUp, accent: "emerald", delta: "+2", series: [3, 4, 4, 5, 6, 6, 7] },
  { label: "Pending Approval", value: 3, icon: Clock, accent: "amber", delta: "2 urgent", series: [1, 2, 1, 3, 2, 3, 3] },
  { label: "Completed", value: 2, icon: CheckCircle2, accent: "sky", delta: "+1 today", series: [0, 0, 1, 1, 1, 2, 2] },
];

const BUDGET = { total: 145000, spent: 98600, currency: "OMR" };
const SPEND_TREND = [
  { date: "2024-04-01", paid: 222, organic: 150 },
  { date: "2024-04-02", paid: 97, organic: 180 },
  { date: "2024-04-03", paid: 167, organic: 120 },
  { date: "2024-04-04", paid: 242, organic: 260 },
  { date: "2024-04-05", paid: 373, organic: 290 },
  { date: "2024-04-06", paid: 301, organic: 340 },
  { date: "2024-04-07", paid: 245, organic: 180 },
  { date: "2024-04-08", paid: 409, organic: 320 },
  { date: "2024-04-09", paid: 59, organic: 110 },
  { date: "2024-04-10", paid: 261, organic: 190 },
  { date: "2024-04-11", paid: 327, organic: 350 },
  { date: "2024-04-12", paid: 292, organic: 210 },
  { date: "2024-04-13", paid: 342, organic: 380 },
  { date: "2024-04-14", paid: 137, organic: 220 },
  { date: "2024-04-15", paid: 120, organic: 170 },
  { date: "2024-04-16", paid: 138, organic: 190 },
  { date: "2024-04-17", paid: 446, organic: 360 },
  { date: "2024-04-18", paid: 364, organic: 410 },
  { date: "2024-04-19", paid: 243, organic: 180 },
  { date: "2024-04-20", paid: 89, organic: 150 },
  { date: "2024-04-21", paid: 137, organic: 200 },
  { date: "2024-04-22", paid: 224, organic: 170 },
  { date: "2024-04-23", paid: 138, organic: 230 },
  { date: "2024-04-24", paid: 387, organic: 290 },
  { date: "2024-04-25", paid: 215, organic: 250 },
  { date: "2024-04-26", paid: 75, organic: 130 },
  { date: "2024-04-27", paid: 383, organic: 420 },
  { date: "2024-04-28", paid: 122, organic: 180 },
  { date: "2024-04-29", paid: 315, organic: 240 },
  { date: "2024-04-30", paid: 454, organic: 380 },
  { date: "2024-05-01", paid: 165, organic: 220 },
  { date: "2024-05-02", paid: 293, organic: 310 },
  { date: "2024-05-03", paid: 247, organic: 190 },
  { date: "2024-05-04", paid: 385, organic: 420 },
  { date: "2024-05-05", paid: 481, organic: 390 },
  { date: "2024-05-06", paid: 498, organic: 520 },
  { date: "2024-05-07", paid: 388, organic: 300 },
  { date: "2024-05-08", paid: 149, organic: 210 },
  { date: "2024-05-09", paid: 227, organic: 180 },
  { date: "2024-05-10", paid: 293, organic: 330 },
  { date: "2024-05-11", paid: 335, organic: 270 },
  { date: "2024-05-12", paid: 197, organic: 240 },
  { date: "2024-05-13", paid: 197, organic: 160 },
  { date: "2024-05-14", paid: 448, organic: 490 },
  { date: "2024-05-15", paid: 473, organic: 380 },
  { date: "2024-05-16", paid: 338, organic: 400 },
  { date: "2024-05-17", paid: 499, organic: 420 },
  { date: "2024-05-18", paid: 315, organic: 350 },
  { date: "2024-05-19", paid: 235, organic: 180 },
  { date: "2024-05-20", paid: 177, organic: 230 },
  { date: "2024-05-21", paid: 82, organic: 140 },
  { date: "2024-05-22", paid: 81, organic: 120 },
  { date: "2024-05-23", paid: 252, organic: 290 },
  { date: "2024-05-24", paid: 294, organic: 220 },
  { date: "2024-05-25", paid: 201, organic: 250 },
  { date: "2024-05-26", paid: 213, organic: 170 },
  { date: "2024-05-27", paid: 420, organic: 460 },
  { date: "2024-05-28", paid: 233, organic: 190 },
  { date: "2024-05-29", paid: 78, organic: 130 },
  { date: "2024-05-30", paid: 340, organic: 280 },
  { date: "2024-05-31", paid: 178, organic: 230 },
  { date: "2024-06-01", paid: 178, organic: 200 },
  { date: "2024-06-02", paid: 470, organic: 410 },
  { date: "2024-06-03", paid: 103, organic: 160 },
  { date: "2024-06-04", paid: 439, organic: 380 },
  { date: "2024-06-05", paid: 88, organic: 140 },
  { date: "2024-06-06", paid: 294, organic: 250 },
  { date: "2024-06-07", paid: 323, organic: 370 },
  { date: "2024-06-08", paid: 385, organic: 320 },
  { date: "2024-06-09", paid: 438, organic: 480 },
  { date: "2024-06-10", paid: 155, organic: 200 },
  { date: "2024-06-11", paid: 92, organic: 150 },
  { date: "2024-06-12", paid: 492, organic: 420 },
  { date: "2024-06-13", paid: 81, organic: 130 },
  { date: "2024-06-14", paid: 426, organic: 380 },
  { date: "2024-06-15", paid: 307, organic: 350 },
  { date: "2024-06-16", paid: 371, organic: 310 },
  { date: "2024-06-17", paid: 475, organic: 520 },
  { date: "2024-06-18", paid: 107, organic: 170 },
  { date: "2024-06-19", paid: 341, organic: 290 },
  { date: "2024-06-20", paid: 408, organic: 450 },
  { date: "2024-06-21", paid: 169, organic: 210 },
  { date: "2024-06-22", paid: 317, organic: 270 },
  { date: "2024-06-23", paid: 480, organic: 530 },
  { date: "2024-06-24", paid: 132, organic: 180 },
  { date: "2024-06-25", paid: 141, organic: 190 },
  { date: "2024-06-26", paid: 434, organic: 380 },
  { date: "2024-06-27", paid: 448, organic: 490 },
  { date: "2024-06-28", paid: 149, organic: 200 },
  { date: "2024-06-29", paid: 103, organic: 160 },
  { date: "2024-06-30", paid: 446, organic: 400 },
];

const TEAM = [
  { name: "Layla Al-Habsi", role: "Brand Manager", project: "Ramadan Campaign", online: true },
  { name: "Omar Al-Rashdi", role: "Campaign Manager", project: "Summer Sale Launch", online: true },
  { name: "Fatima Said", role: "Analyst", project: "Influencer Push Q3", online: false },
  { name: "Khalid Nasser", role: "Finance", project: "Budget Review", online: true },
  { name: "Aisha Balushi", role: "Content Lead", project: "Always-On Social", online: false },
  { name: "Yousuf Kindi", role: "Media Buyer", project: "Summer Sale Launch", online: true },
];

const PROJECTS: { name: string; status: Status; priority: Priority; assignee: string; spent: number; budget: number; progress: number }[] = [
  { name: "Ramadan Campaign 2026", status: "active", priority: "high", assignee: "Layla Al-Habsi", spent: 38500, budget: 50000, progress: 77 },
  { name: "Summer Sale Launch", status: "active", priority: "high", assignee: "Omar Al-Rashdi", spent: 22000, budget: 40000, progress: 55 },
  { name: "Influencer Push Q3", status: "pending", priority: "medium", assignee: "Fatima Said", spent: 5900, budget: 18000, progress: 33 },
  { name: "Always-On Social", status: "active", priority: "medium", assignee: "Aisha Balushi", spent: 12400, budget: 15000, progress: 83 },
  { name: "Brand Refresh", status: "completed", priority: "low", assignee: "Layla Al-Habsi", spent: 11500, budget: 12000, progress: 100 },
  { name: "GCC Expansion Plan", status: "blocked", priority: "high", assignee: "Khalid Nasser", spent: 8300, budget: 10000, progress: 40 },
];

const STATUS_BADGE: Record<Status, { cls: string; label: string }> = {
  active: { cls: "bg-emerald-50 text-emerald-700", label: "In Progress" },
  pending: { cls: "bg-amber-50 text-amber-700", label: "Pending" },
  completed: { cls: "bg-sky-50 text-sky-700", label: "Done" },
  blocked: { cls: "bg-rose-50 text-rose-700", label: "Blocked" },
};
const PRIORITY_BADGE: Record<Priority, { cls: string; label: string }> = {
  high: { cls: "bg-rose-50 text-rose-600", label: "High" },
  medium: { cls: "bg-amber-50 text-amber-600", label: "Medium" },
  low: { cls: "bg-gray-100 text-gray-500", label: "Low" },
};
const PRIORITY_BAR: Record<Priority, string> = { high: "bg-rose-400", medium: "bg-amber-400", low: "bg-gray-300" };
// Flat, muted avatar tints (no gradients).
const AVATAR_TINT = ["bg-blue-100 text-blue-700", "bg-emerald-100 text-emerald-700", "bg-sky-100 text-sky-700", "bg-amber-100 text-amber-700", "bg-rose-100 text-rose-700", "bg-gray-100 text-gray-700"];

const money = (n: number, c = "OMR") => `${c} ${n.toLocaleString()}`;
const initials = (name: string) => name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const card = "rounded-xl border border-gray-200 bg-white shadow-apple";
const headRow = "flex items-center gap-2 px-5 py-3.5 border-b border-gray-100";
const headTitle = "text-sm font-semibold text-gray-800";

// ── Sparkline (single colour) ─────────────────────────────────────────

function Spark({ data, stroke }: { data: number[]; stroke: string }) {
  const w = 110, h = 30, max = Math.max(...data), min = Math.min(...data), range = max - min || 1;
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - 3 - ((v - min) / range) * (h - 6)] as const);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-[30px] w-full">
      <polyline points={line} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
    </svg>
  );
}

// ── Stacked bar chart: campaign paid-media per day ───────────────────
// Dummy: each day lists the campaigns running paid media (0–3). Days with no
// paid media are skipped; days with 2–3 campaigns split into stacked sections.

const PAID_CAMPAIGNS = [
  { key: "ramadan", label: "Ramadan Campaign", color: "#2563eb" },
  { key: "summer", label: "Summer Sale", color: "#0ea5e9" },
  { key: "influencer", label: "Influencer Push", color: "#7c3aed" },
] as const;

type DayStack = { date: string; segs: { key: string; value: number }[] };
type TimeRange = "90d" | "30d" | "7d";

const chartConfig = {
  ramadan: { label: "Ramadan Campaign", color: "#2563eb" },
  summer: { label: "Summer Sale", color: "#0ea5e9" },
  influencer: { label: "Influencer Push", color: "#7c3aed" },
} satisfies ChartConfig;
const CAMP_COLOR: Record<string, string> = Object.fromEntries(PAID_CAMPAIGNS.map((c) => [c.key, c.color]));
const CAMP_LABEL: Record<string, string> = Object.fromEntries(PAID_CAMPAIGNS.map((c) => [c.key, c.label]));

const _pad = (n: number) => String(n).padStart(2, "0");
const _rand = (i: number) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

// 90 deterministic days ending 2024-06-30.
const PAID_BY_DAY: DayStack[] = (() => {
  const out: DayStack[] = [];
  const end = new Date("2024-06-30T00:00:00");
  for (let d = 89; d >= 0; d--) {
    const day = new Date(end); day.setDate(end.getDate() - d);
    const iso = `${day.getFullYear()}-${_pad(day.getMonth() + 1)}-${_pad(day.getDate())}`;
    const segs: { key: string; value: number }[] = [];
    PAID_CAMPAIGNS.forEach((c, ci) => {
      if (_rand(d * 3 + ci) > 0.42) segs.push({ key: c.key, value: 30 + Math.round(_rand(d * 3 + ci + 100) * 170) });
    });
    out.push({ date: iso, segs });
  }
  return out;
})();

function dateLabel(value: string) {
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function SpendBarChart({ data }: { data: DayStack[] }) {
  const [timeRange, setTimeRange] = useState<TimeRange>("90d");
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const days = timeRange === "7d" ? 7 : timeRange === "30d" ? 30 : 90;
  const referenceDate = new Date(data[data.length - 1]?.date ?? "2024-06-30");
  const startDate = new Date(referenceDate);
  startDate.setDate(startDate.getDate() - days);
  // Only days with at least one paid-media campaign.
  const filtered = data.filter((d) => new Date(d.date) >= startDate && d.segs.length > 0);

  const w = 760, h = 250, padX = 24, padTop = 18, padBottom = 34;
  const chartH = h - padTop - padBottom;
  const total = (d: DayStack) => d.segs.reduce((s, x) => s + x.value, 0);
  const max = Math.max(...filtered.map(total), 1);
  const slot = (w - padX * 2) / Math.max(1, filtered.length);
  const barW = Math.max(2, slot * 0.64);
  const x = (i: number) => padX + i * slot + slot / 2; // slot centre
  const baseline = padTop + chartH;
  const ticks = [0, Math.floor((filtered.length - 1) / 2), filtered.length - 1].filter((v, i, a) => v >= 0 && a.indexOf(v) === i);
  const hover = hoverIndex == null ? null : filtered[hoverIndex];
  const hoverX = hoverIndex == null ? null : x(hoverIndex);

  return (
    <>
      <CardHeader className="flex-row items-center justify-between gap-3 space-y-0 border-b border-gray-100 py-4">
        <div>
          <CardTitle>Campaign paid media</CardTitle>
          <CardDescription>Daily paid spend, split by campaign</CardDescription>
        </div>
        <Select value={timeRange} onValueChange={(value) => setTimeRange(value as TimeRange)} ariaLabel="Select time range">
          <SelectTrigger className="w-[160px]">
            <SelectContent>
              <SelectItem value="90d">Last 3 months</SelectItem>
              <SelectItem value="30d">Last 30 days</SelectItem>
              <SelectItem value="7d">Last 7 days</SelectItem>
            </SelectContent>
          </SelectTrigger>
        </Select>
      </CardHeader>
      <CardContent className="relative px-3 pb-4 pt-3">
        <ChartContainer config={chartConfig} className="h-[250px] w-full">
          <svg
            viewBox={`0 0 ${w} ${h}`}
            preserveAspectRatio="none"
            className="h-full w-full"
            onMouseLeave={() => setHoverIndex(null)}
          >
            {[0.25, 0.5, 0.75].map((g) => (
              <line key={g} x1={padX} x2={w - padX} y1={padTop + g * chartH} y2={padTop + g * chartH} stroke="#f1f5f9" strokeWidth="1" />
            ))}
            {/* Stacked bars — one section per campaign with paid media that day */}
            {filtered.map((d, i) => {
              let yTop = baseline;
              return (
                <g key={i} opacity={hoverIndex == null || hoverIndex === i ? 1 : 0.4}>
                  {d.segs.map((seg, si) => {
                    const segH = Math.max(0.5, (seg.value / max) * chartH);
                    yTop -= segH;
                    const isTop = si === d.segs.length - 1;
                    return (
                      <rect key={si} x={x(i) - barW / 2} y={yTop} width={barW} height={segH}
                        rx={isTop ? Math.min(2.5, barW / 2) : 0} fill={CAMP_COLOR[seg.key]} />
                    );
                  })}
                </g>
              );
            })}
            {ticks.map((i) => (
              <text key={i} x={x(i)} y={h - 8} textAnchor={i === 0 ? "start" : i === filtered.length - 1 ? "end" : "middle"} fill="#9ca3af" fontSize="11">
                {dateLabel(filtered[i]!.date)}
              </text>
            ))}
            {/* Hover hit-areas (one per slot) */}
            {filtered.map((_, i) => (
              <rect key={`h${i}`} x={padX + i * slot} y={0} width={slot} height={h}
                fill="transparent" onMouseEnter={() => setHoverIndex(i)} />
            ))}
          </svg>
        </ChartContainer>
        <ChartLegend config={chartConfig} keys={["ramadan", "summer", "influencer"]} className="mt-2 px-2" />
      {hover && hoverX != null && (
        <ChartTooltip
          className="top-16"
          style={{ left: `min(calc(${(hoverX / w) * 100}% + 8px), calc(100% - 170px))` }}
        >
          <p className="font-medium text-gray-900">{dateLabel(hover.date)}</p>
          {hover.segs.map((seg) => (
            <p key={seg.key} className="mt-0.5 flex items-center gap-1.5 text-gray-600">
              <span className="h-2 w-2 rounded-full" style={{ background: CAMP_COLOR[seg.key] }} />
              {CAMP_LABEL[seg.key]}: {seg.value}
            </p>
          ))}
          <p className="mt-1 border-t border-gray-100 pt-1 font-medium text-gray-900">Total: {total(hover)}</p>
        </ChartTooltip>
      )}
      </CardContent>
    </>
  );
}

const FILTERS: { key: Status | "all"; label: string }[] = [
  { key: "all", label: "All" }, { key: "active", label: "Active" }, { key: "pending", label: "Pending" },
  { key: "completed", label: "Completed" }, { key: "blocked", label: "Blocked" },
];

// ─────────────────────────────────────────────────────────────────────

export function ClickUpDashboard() {
  // Real data — spaces, budget split, and campaigns.
  const { data: spaces } = useQuery({ queryKey: ["spaces"], queryFn: listSpaces });
  const { data: overview } = useQuery({ queryKey: ["budget-overview"], queryFn: getBudgetOverview });
  const { data: campaigns } = useQuery({ queryKey: ["campaigns"], queryFn: () => listCampaigns() });

  const liveCount = (campaigns ?? []).filter((c) => c.status === "live").length;
  const pendingCount = (campaigns ?? []).filter((c) => c.status === "pending_approval").length;
  const greeting = (() => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; })();
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  const counts = PROJECTS.reduce<Record<Status, number>>((a, p) => { a[p.status] = (a[p.status] ?? 0) + 1; return a; }, { active: 0, pending: 0, completed: 0, blocked: 0 });
  const donut = [
    { k: "active", c: counts.active, color: "#10b981" }, { k: "pending", c: counts.pending, color: "#f59e0b" },
    { k: "completed", c: counts.completed, color: "#0ea5e9" }, { k: "blocked", c: counts.blocked, color: "#f43f5e" },
  ];
  let acc = 0;
  const conic = donut.map((d) => { const s = (acc / PROJECTS.length) * 100; acc += d.c; return `${d.color} ${s}% ${(acc / PROJECTS.length) * 100}%`; }).join(", ");

  // Real budget split across spaces.
  const orgTotal = Number(overview?.org_total ?? 0);
  const orgSpent = Number(overview?.org_spent ?? 0);
  const budgetPct = orgTotal ? Math.round((orgSpent / orgTotal) * 100) : 0;
  const spaceBudgets = (overview?.spaces ?? []).filter((s) => Number(s.total_amount) > 0);
  const SPACE_COLORS = ["#2563eb", "#0f766e", "#d97706", "#7c3aed", "#db2777", "#0891b2", "#65a30d"];
  const recentCampaigns = [...(campaigns ?? [])]
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .slice(0, 6);

  // Projects (campaigns) per section/space — for the clickable bar chart.
  const SECTION_COLORS = ["#2563eb", "#0ea5e9", "#7c3aed", "#0f766e", "#d97706", "#db2777", "#65a30d"];
  const sectionData = (spaces ?? []).map((s, i) => ({
    id: s.id,
    name: s.name,
    count: (campaigns ?? []).filter((c) => c.space_id === s.id).length,
    color: SECTION_COLORS[i % SECTION_COLORS.length]!,
  }));
  const sectionMax = Math.max(1, ...sectionData.map((d) => d.count));

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-1">
        <div>
          <p className="text-xs font-medium text-gray-400">{today}</p>
          <h1 className="mt-0.5 text-3xl font-semibold tracking-tight text-gray-900">{greeting}</h1>
        </div>
        <div className="flex gap-7">
          {[["Active", String(liveCount)], ["Pending", String(pendingCount)], ["Budget used", `${budgetPct}%`]].map(([l, v]) => (
            <div key={l} className="text-right">
              <p className="text-[11px] uppercase tracking-wider text-gray-400">{l}</p>
              <p className="text-2xl font-semibold text-gray-900">{v}</p>
            </div>
          ))}
        </div>
      </div>

      {/* KPI grid */}
      <div className="grid gap-3.5" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
        {KPIS.map((k) => {
          const a = ACCENT[k.accent];
          return (
            <div key={k.label} className={`${card} p-4 transition-shadow hover:shadow-apple-lg`}>
              <div className="flex items-start justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">{k.label}</p>
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${a.chip}`}><k.icon size={16} /></span>
              </div>
              <p className="mt-1.5 text-3xl font-semibold tabular-nums tracking-tight text-gray-900">{k.value}</p>
              <p className={`flex items-center gap-1 text-xs font-medium ${a.text}`}><ArrowUpRight size={12} /> {k.delta}</p>
              <div className="-mx-1 mt-1.5"><Spark data={k.series} stroke={a.stroke} /></div>
            </div>
          );
        })}
      </div>

      {/* Spend trend + status donut */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="border-b border-gray-100 py-4">
            <CardTitle>Projects by section</CardTitle>
            <CardDescription>Projects per section — click a bar to open its space &amp; team</CardDescription>
          </CardHeader>
          <CardContent className="px-5 pb-5 pt-7">
            {sectionData.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-12">
                <p className="text-sm text-gray-400">No sections yet.</p>
                <Link href="/spaces" className="rounded-lg bg-gray-900 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-gray-800">Create a space</Link>
              </div>
            ) : (
              <>
                <div className="relative" style={{ height: 196 }}>
                  {[0, 0.25, 0.5, 0.75, 1].map((g) => (
                    <div key={g} className="pointer-events-none absolute inset-x-0 border-t border-gray-100" style={{ bottom: `${g * 100}%` }} />
                  ))}
                  <div className="absolute inset-0 flex items-end gap-3">
                    {sectionData.map((d) => {
                      const hPct = (d.count / sectionMax) * 100;
                      return (
                        <Link key={d.id} href={`/spaces/${d.id}`} title={`${d.name}: ${d.count} projects`}
                          className="group flex flex-1 items-end justify-center">
                          <div className="relative w-full max-w-[54px] rounded-t-lg transition-all duration-300 group-hover:brightness-110"
                            style={{ height: `${hPct}%`, minHeight: 6, background: d.color }}>
                            <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-sm font-semibold text-gray-900">{d.count}</span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
                <div className="mt-2 flex gap-3">
                  {sectionData.map((d) => (
                    <Link key={d.id} href={`/spaces/${d.id}`}
                      className="flex flex-1 items-center justify-center gap-1.5 truncate text-center text-[11px] font-medium text-gray-500 transition-colors hover:text-gray-900">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: d.color }} />{d.name}
                    </Link>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <div className={card}>
          <div className={headRow}><CheckCircle2 size={14} className="text-gray-400" /><h3 className={headTitle}>Status</h3></div>
          <div className="flex items-center gap-5 px-5 py-5">
            <div className="relative h-28 w-28 shrink-0">
              <div className="h-28 w-28 rounded-full" style={{ background: `conic-gradient(${conic})` }} />
              <div className="absolute inset-[13px] flex flex-col items-center justify-center rounded-full bg-white">
                <span className="text-xl font-semibold text-gray-900">{PROJECTS.length}</span>
                <span className="text-[10px] text-gray-400">projects</span>
              </div>
            </div>
            <div className="space-y-1.5">
              {donut.map((d) => (
                <div key={d.k} className="flex items-center gap-2 text-xs">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />
                  <span className="capitalize text-gray-600">{d.k}</span>
                  <span className="ml-auto font-semibold text-gray-800">{d.c}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Budget allocation — split across spaces (real data) */}
      <div className={`${card} p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Budget allocation</p>
            <p className="mt-1 text-[40px] font-semibold leading-none tracking-tight text-gray-900">
              {orgTotal.toLocaleString()}<span className="ml-1.5 align-top text-base font-medium text-gray-300">OMR</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-semibold tracking-tight text-gray-900">{budgetPct}<span className="text-base text-gray-400">%</span></p>
            <p className="text-[11px] text-gray-400">spent</p>
          </div>
        </div>

        {spaceBudgets.length > 0 ? (
          <>
            {/* Split bar — each space's share of the org budget */}
            <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-gray-100">
              {spaceBudgets.map((s, i) => (
                <div key={s.space_id} className="h-full first:rounded-l-full last:rounded-r-full"
                  style={{ width: `${(Number(s.total_amount) / orgTotal) * 100}%`, background: SPACE_COLORS[i % SPACE_COLORS.length] }}
                  title={`${s.name}: ${money(Number(s.total_amount))}`} />
              ))}
            </div>
            {/* Per-space allocation rows (click to manage) */}
            <div className="mt-4 space-y-1.5">
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">Split by space</p>
              {spaceBudgets.map((s, i) => {
                const total = Number(s.total_amount), spent = Number(s.spent_amount);
                const color = SPACE_COLORS[i % SPACE_COLORS.length];
                return (
                  <Link key={s.space_id} href={`/spaces/${s.space_id}`}
                    className="group flex items-center gap-3 rounded-xl border border-gray-100 px-3 py-2.5 transition-colors hover:bg-gray-50">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
                    <span className="w-36 shrink-0 truncate text-sm font-medium text-gray-800">{s.name}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                      <div className="h-full rounded-full" style={{ width: `${Math.min(100, s.utilization_pct)}%`, background: color }} />
                    </div>
                    <span className="hidden w-36 shrink-0 text-right text-xs text-gray-400 sm:block">{money(spent)} / {money(total)}</span>
                    <ChevronRight size={14} className="shrink-0 text-gray-300 group-hover:text-gray-500" />
                  </Link>
                );
              })}
            </div>
          </>
        ) : (
          <div className="mt-4 flex flex-col items-center gap-2 rounded-xl border border-dashed border-gray-200 py-8">
            <Wallet size={22} className="text-gray-300" />
            <p className="text-sm text-gray-400">No space budgets yet — split your budget across spaces.</p>
            <Link href="/spaces" className="rounded-lg bg-gray-900 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-gray-800">Go to Spaces</Link>
          </div>
        )}
      </div>

      {/* Your spaces */}
      <div className={card}>
        <div className={headRow}>
          <Boxes size={14} className="text-gray-400" /><h3 className={headTitle}>Your spaces</h3>
          <Link href="/spaces" className="ml-auto flex items-center gap-0.5 text-xs font-medium text-blue-600 hover:underline">View all <ArrowRight size={11} /></Link>
        </div>
        {!spaces?.length ? (
          <div className="flex flex-col items-center gap-2 py-8">
            <p className="text-sm text-gray-400">You're not in any spaces yet.</p>
            <Link href="/spaces" className="rounded-lg bg-gray-900 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-gray-800">Create a space</Link>
          </div>
        ) : (
          <div className="grid gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {spaces.slice(0, 6).map((s: Space) => (
              <Link key={s.id} href={`/spaces/${s.id}`}
                className="group rounded-xl border border-gray-100 p-3.5 transition-colors hover:bg-gray-50">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><Boxes size={16} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-900 group-hover:text-blue-600">{s.name}</p>
                    <p className="flex items-center gap-1 text-xs capitalize text-gray-400">
                      {s.visibility === "private" ? <Lock size={9} /> : <Globe size={9} />} {s.visibility} · {s.member_count} member{s.member_count === 1 ? "" : "s"}
                    </p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* People assigned */}
      <div className={card}>
        <div className={headRow}>
          <Users size={14} className="text-gray-400" /><h3 className={headTitle}>People assigned</h3>
          <span className="ml-auto text-xs text-gray-400">{TEAM.length} members</span>
        </div>
        <div className="grid gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {TEAM.map((m, i) => (
            <div key={m.name} className="flex items-center gap-3 rounded-xl border border-gray-100 p-3 transition-colors hover:bg-gray-50">
              <div className="relative shrink-0">
                <span className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold ${AVATAR_TINT[i % AVATAR_TINT.length]}`}>{initials(m.name)}</span>
                {m.online && <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-gray-900">{m.name}</p>
                <p className="truncate text-xs text-gray-400">{m.role} · {m.project}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent campaigns (real, click to view details) */}
      <div className={card}>
        <div className={headRow}>
          <Megaphone size={14} className="text-gray-400" /><h3 className={headTitle}>Recent campaigns</h3>
          <Link href="/campaigns" className="ml-auto flex items-center gap-0.5 text-xs font-medium text-blue-600 hover:underline">View all <ArrowRight size={11} /></Link>
        </div>
        <div className="divide-y divide-gray-50">
          {recentCampaigns.map((c: Campaign) => {
            const b = CAMPAIGN_BADGE[c.status] ?? CAMPAIGN_BADGE.draft!;
            return (
              <Link key={c.id} href={`/campaigns/${c.id}`}
                className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-gray-50">
                <span className={`h-9 w-1 shrink-0 rounded-full ${b.bar}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${b.cls}`}>{c.status.replace("_", " ")}</span>
                    {c.objective && <span className="truncate text-[11px] text-gray-400">{c.objective}</span>}
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-gray-900">{c.name}</p>
                  {c.budget_total && <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-gray-400"><Wallet size={11} /> OMR {Number(c.budget_total).toLocaleString()}</p>}
                </div>
                <span className="hidden shrink-0 text-[11px] text-gray-400 sm:block">{new Date(c.updated_at).toLocaleDateString()}</span>
                <ChevronRight size={15} className="shrink-0 text-gray-300" />
              </Link>
            );
          })}
          {recentCampaigns.length === 0 && (
            <div className="flex flex-col items-center gap-2 px-5 py-10">
              <p className="text-sm text-gray-400">No campaigns yet.</p>
              <Link href="/campaigns" className="rounded-lg bg-gray-900 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-gray-800">Create a campaign</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const CAMPAIGN_BADGE: Record<string, { cls: string; bar: string }> = {
  draft: { cls: "bg-gray-100 text-gray-600", bar: "bg-gray-300" },
  pending_approval: { cls: "bg-amber-50 text-amber-700", bar: "bg-amber-400" },
  approved: { cls: "bg-blue-50 text-blue-700", bar: "bg-blue-400" },
  live: { cls: "bg-emerald-50 text-emerald-700", bar: "bg-emerald-500" },
  completed: { cls: "bg-sky-50 text-sky-700", bar: "bg-sky-400" },
};
