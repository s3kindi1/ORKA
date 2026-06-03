"use client";

import { useState } from "react";
import {
  Megaphone, CheckCircle2, Clock, Users, Wallet, TrendingUp, ChevronRight,
  Sparkles, ArrowUpRight, Zap, type LucideIcon,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────
// Demo data (marked dummy so the layout can be evaluated).
// ─────────────────────────────────────────────────────────────────────

type Status = "active" | "pending" | "completed" | "blocked";
type Priority = "high" | "medium" | "low";

type Accent = "violet" | "emerald" | "amber" | "sky";
const ACCENT: Record<Accent, { grad: string; ring: string; text: string; chip: string; stroke: string; soft: string }> = {
  violet:  { grad: "from-violet-500 to-fuchsia-500",  ring: "ring-violet-100",  text: "text-violet-600",  chip: "bg-violet-500",  stroke: "#8b5cf6", soft: "from-violet-50" },
  emerald: { grad: "from-emerald-500 to-teal-500",    ring: "ring-emerald-100", text: "text-emerald-600", chip: "bg-emerald-500", stroke: "#10b981", soft: "from-emerald-50" },
  amber:   { grad: "from-amber-500 to-orange-500",    ring: "ring-amber-100",   text: "text-amber-600",   chip: "bg-amber-500",   stroke: "#f59e0b", soft: "from-amber-50" },
  sky:     { grad: "from-sky-500 to-blue-500",        ring: "ring-sky-100",     text: "text-sky-600",     chip: "bg-sky-500",     stroke: "#0ea5e9", soft: "from-sky-50" },
};

const KPIS: { label: string; value: number; icon: LucideIcon; accent: Accent; delta: string; series: number[] }[] = [
  { label: "Total Projects", value: 12, icon: Megaphone, accent: "violet", delta: "+3 this week", series: [4, 5, 5, 7, 8, 10, 12] },
  { label: "Active", value: 7, icon: TrendingUp, accent: "emerald", delta: "+2", series: [3, 4, 4, 5, 6, 6, 7] },
  { label: "Pending Approval", value: 3, icon: Clock, accent: "amber", delta: "2 urgent", series: [1, 2, 1, 3, 2, 3, 3] },
  { label: "Completed", value: 2, icon: CheckCircle2, accent: "sky", delta: "+1 today", series: [0, 0, 1, 1, 1, 2, 2] },
];

const BUDGET = { total: 145000, spent: 98600, currency: "OMR" };
const SPEND_TREND = [12, 19, 16, 24, 22, 31, 28, 35, 33, 41, 38, 47]; // weekly, k OMR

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
const PRIORITY_BAR: Record<Priority, string> = { high: "bg-rose-400", medium: "bg-amber-400", low: "bg-gray-300" };
const AVATAR_GRAD = ["from-violet-500 to-fuchsia-500", "from-emerald-500 to-teal-500", "from-sky-500 to-blue-500", "from-amber-500 to-orange-500", "from-rose-500 to-pink-500", "from-indigo-500 to-violet-500"];

const money = (n: number, c = "OMR") => `${c} ${n.toLocaleString()}`;
const initials = (name: string) => name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const card = "rounded-2xl border border-black/[0.05] bg-white shadow-apple";

// ── Sparkline ─────────────────────────────────────────────────────────

function Spark({ data, stroke }: { data: number[]; stroke: string }) {
  const w = 110, h = 32, max = Math.max(...data), min = Math.min(...data), range = max - min || 1;
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - 3 - ((v - min) / range) * (h - 6)] as const);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const id = `sp-${stroke.replace("#", "")}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-8 w-full">
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={stroke} stopOpacity="0.25" /><stop offset="100%" stopColor={stroke} stopOpacity="0" /></linearGradient></defs>
      <polygon points={`0,${h} ${line} ${w},${h}`} fill={`url(#${id})`} />
      <polyline points={line} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ── Spend-trend area chart ────────────────────────────────────────────

function AreaChart({ data }: { data: number[] }) {
  const w = 480, h = 150, pad = 8;
  const max = Math.max(...data), min = 0, range = max - min || 1;
  const pts = data.map((v, i) => [pad + (i / (data.length - 1)) * (w - pad * 2), h - pad - ((v - min) / range) * (h - pad * 2)] as const);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-40 w-full">
      <defs>
        <linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.35" /><stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" /></linearGradient>
        <linearGradient id="aline" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#8b5cf6" /><stop offset="100%" stopColor="#d946ef" /></linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((g) => <line key={g} x1={pad} x2={w - pad} y1={pad + g * (h - pad * 2)} y2={pad + g * (h - pad * 2)} stroke="#f1f5f9" strokeWidth="1" />)}
      <polygon points={`${pad},${h - pad} ${line} ${w - pad},${h - pad}`} fill="url(#area)" />
      <polyline points={line} fill="none" stroke="url(#aline)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {pts.filter((_, i) => i === pts.length - 1).map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4" fill="#d946ef" stroke="white" strokeWidth="2" />)}
    </svg>
  );
}

// ── Filters ───────────────────────────────────────────────────────────

const FILTERS: { key: Status | "all"; label: string }[] = [
  { key: "all", label: "All" }, { key: "active", label: "Active" }, { key: "pending", label: "Pending" },
  { key: "completed", label: "Completed" }, { key: "blocked", label: "Blocked" },
];

// ─────────────────────────────────────────────────────────────────────

export function ClickUpDashboard() {
  const [filter, setFilter] = useState<Status | "all">("all");
  const projects = filter === "all" ? PROJECTS : PROJECTS.filter((p) => p.status === filter);
  const pct = Math.round((BUDGET.spent / BUDGET.total) * 100);
  const remaining = BUDGET.total - BUDGET.spent;
  const greeting = (() => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; })();
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  const counts = PROJECTS.reduce<Record<Status, number>>((a, p) => { a[p.status] = (a[p.status] ?? 0) + 1; return a; }, { active: 0, pending: 0, completed: 0, blocked: 0 });
  const donut = [
    { k: "active", c: counts.active, color: "#10b981" }, { k: "pending", c: counts.pending, color: "#f59e0b" },
    { k: "completed", c: counts.completed, color: "#0ea5e9" }, { k: "blocked", c: counts.blocked, color: "#f43f5e" },
  ];
  let acc = 0;
  const conic = donut.map((d) => { const s = (acc / PROJECTS.length) * 100; acc += d.c; return `${d.color} ${s}% ${(acc / PROJECTS.length) * 100}%`; }).join(", ");

  return (
    <div className="space-y-4">
      {/* HERO */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-500 via-violet-500 to-fuchsia-500 p-7 text-white shadow-apple-lg">
        <div className="absolute -right-8 -top-10 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-12 right-24 h-40 w-40 rounded-full bg-fuchsia-300/20 blur-2xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-white/70"><Sparkles size={13} /> {today}</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">{greeting}</h1>
            <p className="mt-1 text-sm text-white/80">Here's what's moving across your spaces today.</p>
          </div>
          <div className="flex gap-6">
            {[["Active", "7"], ["Pending", "3"], ["Budget used", `${pct}%`]].map(([l, v]) => (
              <div key={l}>
                <p className="text-[11px] uppercase tracking-wider text-white/60">{l}</p>
                <p className="text-2xl font-bold">{v}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Filter pills */}
      <div className="flex items-center gap-2.5 overflow-x-auto pb-0.5">
        <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-gray-400">Filter</span>
        {FILTERS.map((f) => (
          <button key={f.key} onClick={() => setFilter(f.key)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
              filter === f.key ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-sm" : "border border-gray-200 bg-white text-gray-500 hover:border-gray-300 hover:text-gray-700"
            }`}>{f.label}</button>
        ))}
      </div>

      {/* KPI grid */}
      <div className="grid gap-3.5" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
        {KPIS.map((k) => {
          const a = ACCENT[k.accent];
          return (
            <div key={k.label} className={`group relative overflow-hidden rounded-2xl border border-gray-200/70 bg-gradient-to-br ${a.soft} to-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md`}>
              <div className="flex items-start justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">{k.label}</p>
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${a.grad} text-white shadow-sm`}><k.icon size={16} /></span>
              </div>
              <p className="mt-1.5 text-3xl font-bold tabular-nums text-gray-900">{k.value}</p>
              <p className={`flex items-center gap-1 text-xs font-medium ${a.text}`}><ArrowUpRight size={12} /> {k.delta}</p>
              <div className="-mx-1 mt-1.5"><Spark data={k.series} stroke={a.stroke} /></div>
            </div>
          );
        })}
      </div>

      {/* Spend trend + status donut */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
        <div className={`${card} lg:col-span-2`}>
          <div className="flex items-center justify-between px-5 py-3.5">
            <div className="flex items-center gap-2"><Zap size={14} className="text-violet-500" /><h3 className="text-sm font-semibold text-gray-800">Spend trend</h3></div>
            <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-medium text-violet-600">last 12 weeks</span>
          </div>
          <div className="px-3 pb-3"><AreaChart data={SPEND_TREND} /></div>
        </div>

        <div className={card}>
          <div className="flex items-center gap-2 px-5 py-3.5"><CheckCircle2 size={14} className="text-gray-400" /><h3 className="text-sm font-semibold text-gray-800">Status</h3></div>
          <div className="flex items-center gap-5 px-5 pb-5">
            <div className="relative h-28 w-28 shrink-0">
              <div className="h-28 w-28 rounded-full" style={{ background: `conic-gradient(${conic})` }} />
              <div className="absolute inset-[13px] flex flex-col items-center justify-center rounded-full bg-white shadow-inner">
                <span className="text-xl font-bold text-gray-900">{PROJECTS.length}</span>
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

      {/* Budget tracker */}
      <div className="relative overflow-hidden rounded-2xl border border-gray-200/80 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Budget allocation</p>
            <p className="mt-1 bg-gradient-to-r from-violet-600 to-fuchsia-600 bg-clip-text text-[40px] font-bold leading-none tracking-tight text-transparent">
              {BUDGET.total.toLocaleString()}<span className="ml-1.5 align-top text-base font-semibold text-gray-300">{BUDGET.currency}</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold tracking-tight text-gray-900">{pct}<span className="text-base text-gray-400">%</span></p>
            <p className="text-[11px] text-gray-400">spent</p>
          </div>
        </div>
        <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-gray-100">
          <div className="h-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-pink-500 transition-all duration-700" style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3">
          {[["Spent", BUDGET.spent, "text-rose-600"], ["Total", BUDGET.total, "text-gray-900"], ["Remaining", remaining, "text-emerald-600"]].map(([label, val, col]) => (
            <div key={label as string} className="rounded-xl bg-gray-50 px-4 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">{label as string}</p>
              <p className={`mt-0.5 text-lg font-bold ${col as string}`}>{(val as number).toLocaleString()}</p>
            </div>
          ))}
        </div>
      </div>

      {/* People assigned */}
      <div className={card}>
        <div className="flex items-center gap-2 px-5 py-3.5">
          <Users size={14} className="text-gray-400" /><h3 className="text-sm font-semibold text-gray-800">People assigned</h3>
          <span className="ml-auto flex -space-x-2">{TEAM.slice(0, 4).map((m, i) => (
            <span key={m.name} className={`flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br text-[9px] font-bold text-white ring-2 ring-white ${AVATAR_GRAD[i % AVATAR_GRAD.length]}`}>{initials(m.name)}</span>
          ))}<span className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-[9px] font-bold text-gray-500 ring-2 ring-white">+{TEAM.length - 4}</span></span>
        </div>
        <div className="grid gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {TEAM.map((m, i) => (
            <div key={m.name} className="flex items-center gap-3 rounded-xl border border-gray-100 p-3 transition-colors hover:bg-gray-50">
              <div className="relative shrink-0">
                <span className={`flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white shadow-sm ${AVATAR_GRAD[i % AVATAR_GRAD.length]}`}>{initials(m.name)}</span>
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

      {/* Recent projects */}
      <div className={card}>
        <div className="flex items-center gap-2 px-5 py-3.5">
          <Megaphone size={14} className="text-gray-400" /><h3 className="text-sm font-semibold text-gray-800">Recent projects</h3>
          <span className="ml-auto text-xs text-gray-400">{projects.length} shown</span>
        </div>
        <div className="divide-y divide-gray-50">
          {projects.map((p) => (
            <div key={p.name} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-violet-50/40">
              <span className={`h-9 w-1 shrink-0 rounded-full ${PRIORITY_BAR[p.priority]}`} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_BADGE[p.status].cls}`}>{STATUS_BADGE[p.status].label}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${PRIORITY_BADGE[p.priority].cls}`}>{PRIORITY_BADGE[p.priority].label}</span>
                  <span className="ml-1 inline-flex items-center gap-1 text-[11px] text-gray-400">
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-[8px] font-bold text-white">{initials(p.assignee)}</span>{p.assignee}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-gray-900">{p.name}</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-gray-400"><Wallet size={11} /> {money(p.spent)} / {money(p.budget)}</p>
              </div>
              <div className="w-20 shrink-0 text-right">
                <p className="text-lg font-bold text-gray-900">{p.progress}%</p>
                <div className="ml-auto mt-1 h-1.5 w-16 overflow-hidden rounded-full bg-gray-100">
                  <div className={`h-full rounded-full ${p.progress === 100 ? "bg-emerald-500" : "bg-gradient-to-r from-violet-500 to-fuchsia-500"}`} style={{ width: `${p.progress}%` }} />
                </div>
              </div>
              <ChevronRight size={15} className="shrink-0 text-gray-300" />
            </div>
          ))}
          {projects.length === 0 && <p className="px-5 py-10 text-center text-sm text-gray-400">No projects in this filter.</p>}
        </div>
      </div>
    </div>
  );
}
