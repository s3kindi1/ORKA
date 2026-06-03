"use client";

import { useState } from "react";
import {
  Megaphone, CheckCircle2, Clock, AlertTriangle, Users, Wallet,
  TrendingUp, ChevronRight, type LucideIcon,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────
// Demo data — replace with live queries once Spaces/budget data is rich.
// (Marked dummy on purpose so the ClickUp-style layout can be evaluated.)
// ─────────────────────────────────────────────────────────────────────

type Status = "active" | "pending" | "completed" | "blocked";
type Priority = "high" | "medium" | "low";

const KPIS: { label: string; value: number; icon: LucideIcon; tint: string; sub: string }[] = [
  { label: "Total Projects", value: 12, icon: Megaphone, tint: "bg-violet-100 text-violet-600", sub: "across 4 spaces" },
  { label: "Active", value: 7, icon: TrendingUp, tint: "bg-emerald-100 text-emerald-600", sub: "58% of all work" },
  { label: "Pending Approval", value: 3, icon: Clock, tint: "bg-amber-100 text-amber-600", sub: "awaiting sign-off" },
  { label: "Completed", value: 2, icon: CheckCircle2, tint: "bg-sky-100 text-sky-600", sub: "this quarter" },
];

const BUDGET = { total: 145000, spent: 98600, currency: "OMR" };

const TEAM = [
  { name: "Layla Al-Habsi", role: "Brand Manager", project: "Ramadan Campaign", online: true },
  { name: "Omar Al-Rashdi", role: "Campaign Manager", project: "Summer Sale Launch", online: true },
  { name: "Fatima Said", role: "Analyst", project: "Influencer Push Q3", online: false },
  { name: "Khalid Nasser", role: "Finance", project: "Budget Review", online: true },
  { name: "Aisha Balushi", role: "Content Lead", project: "Always-On Social", online: false },
  { name: "Yousuf Kindi", role: "Media Buyer", project: "Summer Sale Launch", online: true },
];

const PROJECTS: {
  name: string; status: Status; priority: Priority; assignee: string;
  spent: number; budget: number; progress: number;
}[] = [
  { name: "Ramadan Campaign 2026", status: "active", priority: "high", assignee: "Layla Al-Habsi", spent: 38500, budget: 50000, progress: 77 },
  { name: "Summer Sale Launch", status: "active", priority: "high", assignee: "Omar Al-Rashdi", spent: 22000, budget: 40000, progress: 55 },
  { name: "Influencer Push Q3", status: "pending", priority: "medium", assignee: "Fatima Said", spent: 5900, budget: 18000, progress: 33 },
  { name: "Always-On Social", status: "active", priority: "medium", assignee: "Aisha Balushi", spent: 12400, budget: 15000, progress: 83 },
  { name: "Brand Refresh", status: "completed", priority: "low", assignee: "Layla Al-Habsi", spent: 11500, budget: 12000, progress: 100 },
  { name: "GCC Expansion Plan", status: "blocked", priority: "high", assignee: "Khalid Nasser", spent: 8300, budget: 10000, progress: 40 },
];

// ── Styling maps ──────────────────────────────────────────────────────

const STATUS_BADGE: Record<Status, { cls: string; label: string }> = {
  active: { cls: "bg-emerald-100 text-emerald-700", label: "In Progress" },
  pending: { cls: "bg-amber-100 text-amber-700", label: "Pending" },
  completed: { cls: "bg-sky-100 text-sky-700", label: "Done" },
  blocked: { cls: "bg-rose-100 text-rose-700", label: "Blocked" },
};
const PRIORITY_BADGE: Record<Priority, { cls: string; label: string }> = {
  high: { cls: "bg-rose-50 text-rose-600 ring-1 ring-rose-100", label: "High" },
  medium: { cls: "bg-amber-50 text-amber-600 ring-1 ring-amber-100", label: "Medium" },
  low: { cls: "bg-gray-100 text-gray-500", label: "Low" },
};
const PRIORITY_BORDER: Record<Priority, string> = {
  high: "border-l-rose-400", medium: "border-l-amber-400", low: "border-l-gray-300",
};
const AVATAR_TINT = ["bg-violet-100 text-violet-700", "bg-emerald-100 text-emerald-700", "bg-sky-100 text-sky-700", "bg-amber-100 text-amber-700", "bg-rose-100 text-rose-700", "bg-fuchsia-100 text-fuchsia-700"];

const money = (n: number, c = "OMR") => `${c} ${n.toLocaleString()}`;
const initials = (name: string) => name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
function spendColor(pct: number) { return pct > 90 ? "bg-rose-500" : pct >= 70 ? "bg-amber-400" : "bg-emerald-500"; }

const card = "rounded-xl border border-gray-200 bg-white shadow-sm";
const cardTitle = "flex items-center gap-2 px-5 py-3.5 border-b border-gray-100";
const titleText = "text-[11px] font-semibold uppercase tracking-wider text-gray-500";

// ── Filters ───────────────────────────────────────────────────────────

const FILTERS: { key: Status | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "pending", label: "Pending" },
  { key: "completed", label: "Completed" },
  { key: "blocked", label: "Blocked" },
];

// ─────────────────────────────────────────────────────────────────────

export function ClickUpDashboard() {
  const [filter, setFilter] = useState<Status | "all">("all");
  const projects = filter === "all" ? PROJECTS : PROJECTS.filter((p) => p.status === filter);

  const pct = Math.round((BUDGET.spent / BUDGET.total) * 100);
  const remaining = BUDGET.total - BUDGET.spent;

  // Status breakdown for the donut.
  const counts = PROJECTS.reduce<Record<Status, number>>((a, p) => { a[p.status] = (a[p.status] ?? 0) + 1; return a; }, { active: 0, pending: 0, completed: 0, blocked: 0 });
  const donut = [
    { k: "active", c: counts.active, color: "#10b981" },
    { k: "pending", c: counts.pending, color: "#f59e0b" },
    { k: "completed", c: counts.completed, color: "#0ea5e9" },
    { k: "blocked", c: counts.blocked, color: "#f43f5e" },
  ];
  const donutTotal = PROJECTS.length || 1;
  let acc = 0;
  const conic = donut.map((d) => { const start = (acc / donutTotal) * 100; acc += d.c; const end = (acc / donutTotal) * 100; return `${d.color} ${start}% ${end}%`; }).join(", ");

  return (
    <div className="space-y-3.5">
      {/* Filter bar */}
      <div className="flex items-center gap-3 overflow-x-auto pb-0.5">
        <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-gray-400">Filter by</span>
        {FILTERS.map((f) => (
          <button key={f.key} onClick={() => setFilter(f.key)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              filter === f.key ? "border-violet-600 bg-violet-600 text-white" : "border-gray-200 bg-white text-gray-500 hover:border-gray-300 hover:text-gray-700"
            }`}>
            {f.label}
          </button>
        ))}
      </div>

      {/* SECTION 1 — KPI grid */}
      <div className={card}>
        <div className={cardTitle}><TrendingUp size={14} className="text-gray-400" /><span className={titleText}>Summary</span></div>
        <div className="grid gap-2.5 p-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}>
          {KPIS.map((k) => (
            <div key={k.label} className="rounded-[10px] border border-gray-100 bg-white p-4">
              <div className="flex items-start justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">{k.label}</p>
                <span className={`flex h-[30px] w-[30px] items-center justify-center rounded-lg ${k.tint}`}><k.icon size={15} /></span>
              </div>
              <p className="mt-1 text-[26px] font-light tabular-nums tracking-tight text-gray-900">{k.value}</p>
              <p className="text-[11px] text-gray-400">{k.sub}</p>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 2 — Budget tracker + status donut */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
        <div className={`${card} lg:col-span-2`}>
          <div className="p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Budget allocation</p>
                <p className="mt-1 text-[44px] font-semibold leading-none tracking-tight text-gray-900">
                  {BUDGET.total.toLocaleString()}<span className="ml-1.5 align-top text-lg font-normal text-gray-400">{BUDGET.currency}</span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-medium tracking-tight text-gray-900">{pct}<span className="text-base text-gray-400">%</span></p>
                <p className="text-[11px] text-gray-400">spent</p>
              </div>
            </div>

            <div className="mt-5 h-2.5 w-full overflow-hidden rounded-full border border-gray-100 bg-gray-100">
              <div className={`h-full rounded-full transition-all duration-700 ${spendColor(pct)}`} style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-gray-400">
              <span>{money(BUDGET.spent)} spent</span><span>{money(remaining)} remaining</span>
            </div>

            <div className="mt-4 grid grid-cols-3 border-t border-gray-100 pt-4">
              {[["Spent", BUDGET.spent], ["Total", BUDGET.total], ["Remaining", remaining]].map(([label, val], i) => (
                <div key={label as string} className={i < 2 ? "border-r border-gray-100 px-4" : "px-4"}>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">{label as string}</p>
                  <p className="mt-0.5 text-[17px] text-gray-800">{(val as number).toLocaleString()}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Status donut */}
        <div className={card}>
          <div className={cardTitle}><CheckCircle2 size={14} className="text-gray-400" /><span className={titleText}>Status</span></div>
          <div className="flex items-center gap-5 p-5">
            <div className="relative h-28 w-28 shrink-0">
              <div className="h-28 w-28 rounded-full" style={{ background: `conic-gradient(${conic})` }} />
              <div className="absolute inset-[14px] flex flex-col items-center justify-center rounded-full bg-white">
                <span className="text-xl font-semibold text-gray-900">{PROJECTS.length}</span>
                <span className="text-[10px] text-gray-400">projects</span>
              </div>
            </div>
            <div className="space-y-1.5">
              {donut.map((d) => (
                <div key={d.k} className="flex items-center gap-2 text-xs">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />
                  <span className="capitalize text-gray-600">{d.k}</span>
                  <span className="ml-auto font-medium text-gray-800">{d.c}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 3 — People assigned */}
      <div className={card}>
        <div className={cardTitle}>
          <Users size={14} className="text-gray-400" /><span className={titleText}>People assigned</span>
          <span className="ml-auto text-xs text-gray-400">{TEAM.length} members</span>
        </div>
        <div className="grid gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {TEAM.map((m, i) => (
            <div key={m.name} className="flex items-center gap-3 rounded-[10px] border border-gray-100 p-3">
              <div className="relative shrink-0">
                <span className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold ${AVATAR_TINT[i % AVATAR_TINT.length]}`}>{initials(m.name)}</span>
                <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white ${m.online ? "bg-emerald-500" : "bg-gray-300"}`} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-gray-900">{m.name}</p>
                <p className="truncate text-xs text-gray-400">{m.role} · {m.project}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 4 — Recent projects */}
      <div className={card}>
        <div className={cardTitle}>
          <Megaphone size={14} className="text-gray-400" /><span className={titleText}>Recent projects</span>
          <span className="ml-auto text-xs text-gray-400">{projects.length} shown</span>
        </div>
        <div className="divide-y divide-gray-50">
          {projects.map((p) => (
            <div key={p.name} className={`flex items-start gap-4 border-l-[3px] ${PRIORITY_BORDER[p.priority]} px-5 py-3.5 transition-colors hover:bg-gray-50`}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_BADGE[p.status].cls}`}>{STATUS_BADGE[p.status].label}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${PRIORITY_BADGE[p.priority].cls}`}>{PRIORITY_BADGE[p.priority].label}</span>
                  <span className="ml-1 inline-flex items-center gap-1.5 text-[11px] text-gray-400">
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-gray-100 text-[8px] font-bold text-gray-500">{initials(p.assignee)}</span>
                    {p.assignee}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-medium text-gray-900">{p.name}</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-gray-400"><Wallet size={11} /> {money(p.spent)} / {money(p.budget)}</p>
              </div>
              <div className="w-20 shrink-0 text-right">
                <p className="text-[18px] font-semibold text-gray-900">{p.progress}%</p>
                <div className="ml-auto mt-1 h-1 w-16 overflow-hidden rounded-full bg-gray-100">
                  <div className="h-full rounded-full bg-violet-500" style={{ width: `${p.progress}%` }} />
                </div>
              </div>
              <ChevronRight size={15} className="mt-1 shrink-0 text-gray-300" />
            </div>
          ))}
          {projects.length === 0 && <p className="px-5 py-10 text-center text-sm text-gray-400">No projects in this filter.</p>}
        </div>
      </div>
    </div>
  );
}
